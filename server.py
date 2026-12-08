import gc
import hashlib
import hmac
import json
import os
import re
import secrets
import signal
import sqlite3
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, HTTPServer
from socketserver import ThreadingMixIn
from urllib.parse import parse_qs, urlparse

HOST = "0.0.0.0"
PORT = 8080
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DB_FILE = os.path.join(BASE_DIR, "tlcgram.db")

# Лимиты под Galaxy J1 Mini (512 МБ RAM)
MAX_REQUEST_BYTES = 12 * 1024 * 1024
INITIAL_MESSAGES_LIMIT = 40
RESTART_INTERVAL_SEC = 300  # Автоперезапуск каждые 5 минут

# Защита от Replay-атак (хранилище использованных nonce в RAM)
_NONCE_LOCK = threading.Lock()
_USED_NONCES = {}  # nonce -> timestamp_sec


def _cleanup_nonces(now_sec):
    if len(_USED_NONCES) > 1500:
        cutoff = now_sec - 60
        expired = [k for k, ts in _USED_NONCES.items() if ts < cutoff]
        for k in expired:
            del _USED_NONCES[k]


def _check_and_store_nonce(nonce, ts_sec, now_sec):
    if not nonce or len(nonce) < 16 or len(nonce) > 64:
        return False
    if abs(now_sec - ts_sec) > 35:
        return False
    with _NONCE_LOCK:
        _cleanup_nonces(now_sec)
        if nonce in _USED_NONCES:
            return False
        _USED_NONCES[nonce] = ts_sec
        return True


def norm_user(raw):
    c = re.sub(r"[^a-zA-Z0-9_]", "", str(raw or "").lstrip("@")).lower()
    return f"@{c}" if c else ""


def norm_comm(raw):
    c = re.sub(r"[^a-zA-Z0-9_а-яА-ЯёЁ]", "", str(raw or "").lstrip("@"))
    return f"@{c}" if c else ""


def is_reserved(u):
    c = u.lstrip("@").lower()
    return c.startswith("channel") or c.startswith("group")


def hash_pw(pw, salt=None):
    salt = salt or secrets.token_hex(16)
    dk = hashlib.pbkdf2_hmac("sha256", pw.encode("utf-8"), bytes.fromhex(salt), 100_000)
    return salt, dk.hex()


def create_session(conn, username, now):
    session_id = secrets.token_hex(16)
    session_secret = secrets.token_hex(32)
    conn.execute(
        "INSERT INTO sessions (session_id, session_secret, username, created_at) VALUES (?, ?, ?, ?)",
        (session_id, session_secret, username, now),
    )
    return session_id, session_secret


def get_db():
    conn = sqlite3.connect(DB_FILE, timeout=15)
    conn.execute("PRAGMA cache_size = -2000;")  # Максимум 2 МБ кэша на соединение
    conn.execute("PRAGMA synchronous = NORMAL;")
    conn.execute("PRAGMA temp_store = MEMORY;")
    return conn


def init_db():
    conn = get_db()
    conn.execute("PRAGMA journal_mode=TRUNCATE;")
    conn.executescript("""
        CREATE TABLE IF NOT EXISTS users (
            username TEXT PRIMARY KEY,
            password_salt TEXT NOT NULL DEFAULT '',
            password_hash TEXT NOT NULL DEFAULT '',
            avatar TEXT NOT NULL DEFAULT '',
            bio TEXT NOT NULL DEFAULT '',
            pub_key TEXT NOT NULL DEFAULT '',
            enc_priv_key TEXT NOT NULL DEFAULT '',
            key_salt TEXT NOT NULL DEFAULT '',
            key_iv TEXT NOT NULL DEFAULT '',
            created_at INTEGER NOT NULL,
            last_seen INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS sessions (
            session_id TEXT PRIMARY KEY,
            session_secret TEXT NOT NULL,
            username TEXT NOT NULL,
            created_at INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS chats (
            room_id TEXT PRIMARY KEY,
            user_a TEXT NOT NULL,
            user_b TEXT NOT NULL,
            read_by_a INTEGER NOT NULL DEFAULT 0,
            read_by_b INTEGER NOT NULL DEFAULT 0,
            created_at INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS communities (
            room_id TEXT PRIMARY KEY,
            handle TEXT UNIQUE NOT NULL,
            handle_lower TEXT UNIQUE NOT NULL,
            kind TEXT NOT NULL,
            title TEXT NOT NULL,
            owner TEXT NOT NULL,
            avatar TEXT NOT NULL DEFAULT '',
            bio TEXT NOT NULL DEFAULT '',
            created_at INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS community_members (
            room_id TEXT NOT NULL,
            username TEXT NOT NULL,
            joined_at INTEGER NOT NULL,
            enc_room_key TEXT NOT NULL DEFAULT '',
            PRIMARY KEY (room_id, username)
        );
        CREATE TABLE IF NOT EXISTS messages (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            room_id TEXT NOT NULL,
            payload TEXT NOT NULL,
            created_at INTEGER NOT NULL,
            updated_at INTEGER NOT NULL DEFAULT 0
        );
        CREATE INDEX IF NOT EXISTS idx_room ON messages(room_id, id);
    """)
    migrations = [
        ("users", "bio"),
        ("users", "pub_key"),
        ("users", "enc_priv_key"),
        ("users", "key_salt"),
        ("users", "key_iv"),
        ("communities", "bio"),
        ("community_members", "enc_room_key"),
    ]
    for tbl, col in migrations:
        cols = [r[1] for r in conn.execute(f"PRAGMA table_info({tbl})").fetchall()]
        if col not in cols:
            conn.execute(f"ALTER TABLE {tbl} ADD COLUMN {col} TEXT NOT NULL DEFAULT ''")

    # Проверка новой схемы sessions (с session_id и session_secret)
    s_cols = [r[1] for r in conn.execute("PRAGMA table_info(sessions)").fetchall()]
    if "session_secret" not in s_cols:
        conn.execute("DROP TABLE IF EXISTS sessions")
        conn.execute("""
            CREATE TABLE sessions (
                session_id TEXT PRIMARY KEY,
                session_secret TEXT NOT NULL,
                username TEXT NOT NULL,
                created_at INTEGER NOT NULL
            )
        """)

    conn.commit()
    conn.close()
    gc.collect()


class ThreadingHTTPServer(ThreadingMixIn, HTTPServer):
    daemon_threads = True
    allow_reuse_address = True
    request_queue_size = 16


class TlcgramHandler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, fmt, *args):
        print(f"[tlcgram] {self.address_string()} -> {fmt % args}")

    def send_cors(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS")
        self.send_header(
            "Access-Control-Allow-Headers",
            "Content-Type, X-Session-Id, X-Timestamp, X-Nonce, X-Body-Hash, X-Signature",
        )
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Connection", "close")

    def send_json(self, code, data):
        body = json.dumps(data, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
        self.send_response(code)
        self.send_cors()
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def read_raw_body(self):
        length = int(self.headers.get("Content-Length", 0))
        if length > MAX_REQUEST_BYTES:
            raise ValueError("Payload too large")
        return self.rfile.read(length) if length > 0 else b""

    def verify_signed_request(self, conn, raw_body):
        sid = self.headers.get("X-Session-Id", "").strip()
        ts_str = self.headers.get("X-Timestamp", "").strip()
        nonce = self.headers.get("X-Nonce", "").strip()
        body_hash = self.headers.get("X-Body-Hash", "").strip().lower()
        sig = self.headers.get("X-Signature", "").strip().lower()

        if not sid or not ts_str or not nonce or not sig:
            return ""

        try:
            ts_sec = int(ts_str)
        except ValueError:
            return ""

        now_sec = int(time.time())
        if not _check_and_store_nonce(nonce, ts_sec, now_sec):
            return ""

        actual_body_hash = hashlib.sha256(raw_body).hexdigest()
        if not hmac.compare_digest(actual_body_hash, body_hash):
            return ""

        row = conn.execute(
            "SELECT username, session_secret FROM sessions WHERE session_id = ?",
            (sid,),
        ).fetchone()
        if not row:
            return ""

        username, secret_hex = row[0], row[1]
        canonical = f"{self.command}\n{self.path}\n{ts_str}\n{nonce}\n{actual_body_hash}".encode("utf-8")
        expected_sig = hmac.new(secret_hex.encode("utf-8"), canonical, hashlib.sha256).hexdigest()

        if not hmac.compare_digest(expected_sig, sig):
            return ""

        return username

    def can_access_room(self, conn, rid, user):
        if not rid or not user:
            return False
        c_row = conn.execute(
            "SELECT 1 FROM chats WHERE room_id = ? AND (user_a = ? OR user_b = ?)",
            (rid, user, user),
        ).fetchone()
        if c_row:
            return True
        m_row = conn.execute(
            "SELECT 1 FROM community_members WHERE room_id = ? AND username = ?",
            (rid, user),
        ).fetchone()
        return bool(m_row)

    def do_OPTIONS(self):
        self.send_response(204)
        self.send_cors()
        self.end_headers()

    def do_GET(self):
        parsed = urlparse(self.path)
        params = parse_qs(parsed.query)
        now = int(time.time() * 1000)

        if parsed.path in ("/", "/api/ping"):
            return self.send_json(200, {"status": "ok", "http_sec": "HMAC-SHA256+E2E", "port": PORT, "server_time": now})

        conn = get_db()
        try:
            auth_user = self.verify_signed_request(conn, b"")
            if not auth_user:
                return self.send_json(401, {"error": "Ошибка криптографической подписи или сессии"})

            if parsed.path == "/api/search":
                q = params.get("q", [""])[0].strip().lstrip("@").lower()
                me = auth_user
                if not q:
                    return self.send_json(200, {"results": []})
                results = []
                like = f"%{q}%"
                for u, av, bio, pk in conn.execute(
                    "SELECT username, avatar, bio, pub_key FROM users WHERE username != ? AND LOWER(username) LIKE ? LIMIT 15",
                    (me, like),
                ).fetchall():
                    results.append({"kind": "dm", "handle": u, "title": u, "avatar": av, "bio": bio, "pub_key": pk})

                for rid, h, k, t, av, bio in conn.execute(
                    "SELECT room_id, handle, kind, title, avatar, bio FROM communities WHERE handle_lower LIKE ? OR LOWER(title) LIKE ? LIMIT 15",
                    (like, like),
                ).fetchall():
                    cnt = conn.execute("SELECT COUNT(*) FROM community_members WHERE room_id = ?", (rid,)).fetchone()[0]
                    results.append({"kind": k, "handle": h, "title": t, "avatar": av, "bio": bio, "members_count": cnt})
                return self.send_json(200, {"results": results})

            if parsed.path == "/api/profile":
                h = norm_user(params.get("handle", [""])[0])
                row = conn.execute("SELECT username, avatar, bio, last_seen, pub_key FROM users WHERE username = ?", (h,)).fetchone()
                if not row:
                    return self.send_json(404, {"error": "Пользователь не найден"})
                return self.send_json(200, {"server_time": now, "profile": {"handle": row[0], "avatar": row[1], "bio": row[2], "last_seen": row[3], "pub_key": row[4]}})

            if parsed.path == "/api/chats":
                me = auth_user
                conn.execute("UPDATE users SET last_seen = ? WHERE username = ?", (now, me))
                conn.commit()
                me_row = conn.execute(
                    "SELECT avatar, bio, pub_key, enc_priv_key, key_salt, key_iv FROM users WHERE username = ?",
                    (me,),
                ).fetchone()
                chats = []

                for rid, ua, ub, ra, rb, ca in conn.execute(
                    "SELECT room_id, user_a, user_b, read_by_a, read_by_b, created_at FROM chats WHERE user_a = ? OR user_b = ? ORDER BY created_at DESC",
                    (me, me),
                ).fetchall():
                    peer = ub if ua == me else ua
                    peer_read = rb if ua == me else ra
                    p_row = conn.execute("SELECT avatar, bio, last_seen, pub_key FROM users WHERE username = ?", (peer,)).fetchone()
                    chats.append({
                        "room_id": rid, "kind": "dm", "peer": peer, "title": peer,
                        "peer_avatar": p_row[0] if p_row else "",
                        "peer_bio": p_row[1] if p_row else "",
                        "peer_last_seen": p_row[2] if p_row else 0,
                        "peer_pub_key": p_row[3] if p_row else "",
                        "peer_read_up_to": peer_read, "server_time": now,
                    })

                for rid, h, k, t, ow, av, bio, erk in conn.execute(
                    """SELECT c.room_id, c.handle, c.kind, c.title, c.owner, c.avatar, c.bio, m.enc_room_key
                       FROM communities c JOIN community_members m ON c.room_id = m.room_id
                       WHERE m.username = ? ORDER BY m.rowid DESC""",
                    (me,),
                ).fetchall():
                    cnt = conn.execute("SELECT COUNT(*) FROM community_members WHERE room_id = ?", (rid,)).fetchone()[0]
                    pending = []
                    if erk:
                        for mu, mpk in conn.execute(
                            """SELECT u.username, u.pub_key FROM community_members cm
                               JOIN users u ON cm.username = u.username
                               WHERE cm.room_id = ? AND cm.enc_room_key = '' AND u.pub_key != ''""",
                            (rid,),
                        ).fetchall():
                            pending.append({"username": mu, "pub_key": mpk})
                    chats.append({
                        "room_id": rid, "kind": k, "peer": h, "title": t, "owner": ow,
                        "subscribed": True, "peer_avatar": av, "peer_bio": bio,
                        "members_count": cnt, "enc_room_key": erk,
                        "pending_key_members": pending, "server_time": now,
                    })

                return self.send_json(200, {
                    "chats": chats,
                    "my_avatar": me_row[0] if me_row else "",
                    "my_bio": me_row[1] if me_row else "",
                    "my_pub_key": me_row[2] if me_row else "",
                    "my_enc_priv_key": me_row[3] if me_row else "",
                    "my_key_salt": me_row[4] if me_row else "",
                    "my_key_iv": me_row[5] if me_row else "",
                    "server_time": now,
                })

            if parsed.path == "/api/communities/info":
                rid = params.get("room_id", [""])[0]
                c = conn.execute("SELECT room_id, handle, kind, title, owner, avatar, bio FROM communities WHERE room_id = ?", (rid,)).fetchone()
                if not c:
                    return self.send_json(404, {"error": "Не найдено"})
                owner = c[4]
                rows = conn.execute(
                    "SELECT username FROM community_members WHERE room_id = ? ORDER BY (username = ?) DESC, rowid ASC",
                    (rid, owner),
                ).fetchall()
                members = [{"username": r[0]} for r in rows]
                return self.send_json(200, {
                    "room_id": c[0], "handle": c[1], "kind": c[2], "title": c[3],
                    "owner": owner, "avatar": c[5], "bio": c[6],
                    "members_count": len(members), "members": members,
                })

            if parsed.path == "/api/messages":
                rid = params.get("room_id", [""])[0]
                if not self.can_access_room(conn, rid, auth_user):
                    return self.send_json(403, {"error": "Нет доступа к комнате"})
                after_id = int(params.get("after_id", ["0"])[0])
                upd_after = int(params.get("updated_after", ["0"])[0])
                reader = auth_user
                read_up_to = int(params.get("read_up_to", ["0"])[0])

                conn.execute("UPDATE users SET last_seen = ? WHERE username = ?", (now, reader))
                if read_up_to > 0:
                    c_row = conn.execute("SELECT user_a, user_b FROM chats WHERE room_id = ?", (rid,)).fetchone()
                    if c_row:
                        col = "read_by_a" if c_row[0] == reader else "read_by_b"
                        conn.execute(f"UPDATE chats SET {col} = MAX({col}, ?) WHERE room_id = ?", (read_up_to, rid))
                conn.commit()

                if after_id == 0:
                    msg_rows = conn.execute(
                        "SELECT id, payload FROM (SELECT id, payload FROM messages WHERE room_id = ? ORDER BY id DESC LIMIT ?) ORDER BY id ASC",
                        (rid, INITIAL_MESSAGES_LIMIT),
                    ).fetchall()
                else:
                    msg_rows = conn.execute(
                        "SELECT id, payload FROM messages WHERE room_id = ? AND id > ? ORDER BY id ASC",
                        (rid, after_id),
                    ).fetchall()

                msgs = [{"id": r[0], "payload": json.loads(r[1])} for r in msg_rows]
                upds = [{"id": r[0], "payload": json.loads(r[1]), "updated_at": r[2]} for r in conn.execute(
                    "SELECT id, payload, updated_at FROM messages WHERE room_id = ? AND updated_at > ?", (rid, upd_after)
                ).fetchall()]
                all_ids = [r[0] for r in conn.execute("SELECT id FROM messages WHERE room_id = ?", (rid,)).fetchall()]

                peer_read = 0
                peer_pub_key = ""
                c_row = conn.execute("SELECT user_a, user_b, read_by_a, read_by_b FROM chats WHERE room_id = ?", (rid,)).fetchone()
                if c_row:
                    peer_read = c_row[3] if c_row[0] == reader else c_row[2]
                    peer_name = c_row[1] if c_row[0] == reader else c_row[0]
                    pk_row = conn.execute("SELECT pub_key FROM users WHERE username = ?", (peer_name,)).fetchone()
                    if pk_row:
                        peer_pub_key = pk_row[0]

                members_cnt = conn.execute("SELECT COUNT(*) FROM community_members WHERE room_id = ?", (rid,)).fetchone()[0]
                my_erk_row = conn.execute(
                    "SELECT enc_room_key FROM community_members WHERE room_id = ? AND username = ?",
                    (rid, reader),
                ).fetchone()
                my_erk = my_erk_row[0] if my_erk_row else ""
                pending = []
                if my_erk:
                    for mu, mpk in conn.execute(
                        """SELECT u.username, u.pub_key FROM community_members cm
                           JOIN users u ON cm.username = u.username
                           WHERE cm.room_id = ? AND cm.enc_room_key = '' AND u.pub_key != ''""",
                        (rid,),
                    ).fetchall():
                        pending.append({"username": mu, "pub_key": mpk})

                return self.send_json(200, {
                    "messages": msgs, "updated": upds, "all_ids": all_ids,
                    "peer_read_up_to": peer_read, "peer_pub_key": peer_pub_key,
                    "enc_room_key": my_erk, "pending_key_members": pending,
                    "members_count": members_cnt, "server_time": now,
                })

            self.send_json(404, {"error": "Not found"})
        finally:
            conn.close()

    def do_POST(self):
        parsed = urlparse(self.path)
        try:
            raw_body = self.read_raw_body()
            data = json.loads(raw_body.decode("utf-8")) if raw_body else {}
        except ValueError:
            return self.send_json(413, {"error": "Слишком большой размер запроса"})
        except Exception:
            return self.send_json(400, {"error": "Некорректный JSON"})

        now = int(time.time() * 1000)
        conn = get_db()

        try:
            if parsed.path == "/api/auth/register":
                u, pw = norm_user(data.get("username")), str(data.get("password") or "")
                if not u or is_reserved(u) or len(pw) < 8:
                    return self.send_json(400, {"error": "Некорректный логин или пароль < 8 символов"})
                if conn.execute("SELECT 1 FROM users WHERE username = ?", (u,)).fetchone():
                    return self.send_json(409, {"error": "Юзернейм уже занят"})
                salt, h = hash_pw(pw)
                pub_key = str(data.get("pub_key") or "")
                enc_priv_key = str(data.get("enc_priv_key") or "")
                key_salt = str(data.get("key_salt") or "")
                key_iv = str(data.get("key_iv") or "")
                conn.execute(
                    """INSERT INTO users (username, password_salt, password_hash, pub_key, enc_priv_key, key_salt, key_iv, created_at, last_seen)
                       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                    (u, salt, h, pub_key, enc_priv_key, key_salt, key_iv, now, now),
                )
                sid, ssec = create_session(conn, u, now)
                conn.commit()
                return self.send_json(200, {
                    "username": u, "avatar": "", "bio": "",
                    "session_id": sid, "session_secret": ssec,
                    "pub_key": pub_key, "enc_priv_key": enc_priv_key,
                    "key_salt": key_salt, "key_iv": key_iv,
                })

            if parsed.path == "/api/auth/login":
                u, pw = norm_user(data.get("username")), str(data.get("password") or "")
                row = conn.execute(
                    "SELECT password_salt, password_hash, avatar, bio, pub_key, enc_priv_key, key_salt, key_iv FROM users WHERE username = ?",
                    (u,),
                ).fetchone()
                if not row or not hmac.compare_digest(hash_pw(pw, row[0])[1], row[1]):
                    return self.send_json(401, {"error": "Неверный юзернейм или пароль"})
                conn.execute("UPDATE users SET last_seen = ? WHERE username = ?", (now, u))
                sid, ssec = create_session(conn, u, now)
                conn.commit()
                return self.send_json(200, {
                    "username": u, "avatar": row[2], "bio": row[3],
                    "session_id": sid, "session_secret": ssec,
                    "pub_key": row[4], "enc_priv_key": row[5],
                    "key_salt": row[6], "key_iv": row[7],
                })

            auth_user = self.verify_signed_request(conn, raw_body)
            if not auth_user:
                return self.send_json(401, {"error": "Ошибка криптографической подписи или сессии"})

            if parsed.path == "/api/auth/keys":
                pub_key = str(data.get("pub_key") or "")
                enc_priv_key = str(data.get("enc_priv_key") or "")
                key_salt = str(data.get("key_salt") or "")
                key_iv = str(data.get("key_iv") or "")
                if not pub_key:
                    return self.send_json(400, {"error": "Отсутствует публичный ключ"})
                conn.execute(
                    "UPDATE users SET pub_key = ?, enc_priv_key = ?, key_salt = ?, key_iv = ? WHERE username = ?",
                    (pub_key, enc_priv_key, key_salt, key_iv, auth_user),
                )
                conn.commit()
                return self.send_json(200, {"ok": True})

            if parsed.path == "/api/auth/logout":
                sid = self.headers.get("X-Session-Id", "").strip()
                if sid:
                    conn.execute("DELETE FROM sessions WHERE session_id = ?", (sid,))
                    conn.commit()
                return self.send_json(200, {"ok": True})

            if parsed.path == "/api/auth/avatar":
                conn.execute("UPDATE users SET avatar = ? WHERE username = ?", (str(data.get("avatar") or ""), auth_user))
                conn.commit()
                return self.send_json(200, {"ok": True})

            if parsed.path == "/api/auth/bio":
                conn.execute("UPDATE users SET bio = ? WHERE username = ?", (str(data.get("bio") or "")[:160], auth_user))
                conn.commit()
                return self.send_json(200, {"ok": True})

            if parsed.path == "/api/communities":
                ow = auth_user
                kind = "channel" if data.get("kind") == "channel" else "group"
                h = norm_comm(data.get("handle"))
                title = str(data.get("title") or "").strip()
                bio = str(data.get("bio") or "").strip()[:160]
                enc_room_key = str(data.get("enc_room_key") or "")
                if not ow or not h or not title:
                    return self.send_json(400, {"error": "Заполните все поля"})
                if conn.execute("SELECT 1 FROM communities WHERE handle_lower = ?", (h.lower(),)).fetchone():
                    return self.send_json(409, {"error": "Такой адрес уже занят"})
                rid = f"comm_{secrets.token_hex(8)}"
                conn.execute(
                    "INSERT INTO communities (room_id, handle, handle_lower, kind, title, owner, bio, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
                    (rid, h, h.lower(), kind, title, ow, bio, now),
                )
                conn.execute(
                    "INSERT INTO community_members (room_id, username, joined_at, enc_room_key) VALUES (?, ?, ?, ?)",
                    (rid, ow, now, enc_room_key),
                )
                conn.commit()
                return self.send_json(200, {"chat": {"room_id": rid, "kind": kind, "peer": h, "title": title, "owner": ow, "subscribed": True, "peer_avatar": "", "peer_bio": bio, "members_count": 1, "enc_room_key": enc_room_key}})

            if parsed.path == "/api/communities/keys":
                rid = str(data.get("room_id") or "")
                keys_map = data.get("keys") or {}
                sender_has_key = conn.execute(
                    "SELECT 1 FROM community_members WHERE room_id = ? AND username = ? AND enc_room_key != ''",
                    (rid, auth_user),
                ).fetchone()
                if not sender_has_key or not isinstance(keys_map, dict):
                    return self.send_json(403, {"error": "Нет доступа"})
                for target_u, wrapped_k in keys_map.items():
                    tu = norm_user(target_u)
                    if tu and wrapped_k:
                        conn.execute(
                            "UPDATE community_members SET enc_room_key = ? WHERE room_id = ? AND username = ? AND enc_room_key = ''",
                            (str(wrapped_k), rid, tu),
                        )
                conn.commit()
                return self.send_json(200, {"ok": True})

            if parsed.path == "/api/communities/avatar":
                rid = data.get("room_id")
                conn.execute("UPDATE communities SET avatar = ? WHERE room_id = ? AND owner = ?", (str(data.get("avatar") or ""), rid, auth_user))
                conn.commit()
                return self.send_json(200, {"ok": True})

            if parsed.path == "/api/communities/bio":
                rid = data.get("room_id")
                conn.execute("UPDATE communities SET bio = ? WHERE room_id = ? AND owner = ?", (str(data.get("bio") or "")[:160], rid, auth_user))
                conn.commit()
                return self.send_json(200, {"ok": True})

            if parsed.path == "/api/communities/join":
                rid = data.get("room_id")
                enc_room_key = str(data.get("enc_room_key") or "")
                if not rid:
                    return self.send_json(400, {"error": "Bad request"})
                conn.execute(
                    "INSERT OR IGNORE INTO community_members (room_id, username, joined_at, enc_room_key) VALUES (?, ?, ?, ?)",
                    (rid, auth_user, now, enc_room_key),
                )
                conn.commit()
                cnt = conn.execute("SELECT COUNT(*) FROM community_members WHERE room_id = ?", (rid,)).fetchone()[0]
                return self.send_json(200, {"ok": True, "members_count": cnt})

            if parsed.path == "/api/communities/leave":
                rid = data.get("room_id")
                conn.execute("DELETE FROM community_members WHERE room_id = ? AND username = ?", (rid, auth_user))
                cnt = conn.execute("SELECT COUNT(*) FROM community_members WHERE room_id = ?", (rid,)).fetchone()[0]
                if cnt == 0:
                    conn.execute("DELETE FROM communities WHERE room_id = ?", (rid,))
                    conn.execute("DELETE FROM messages WHERE room_id = ?", (rid,))
                conn.commit()
                return self.send_json(200, {"ok": True, "members_count": cnt})

            if parsed.path == "/api/chats":
                me = auth_user
                peer_raw = norm_comm(data.get("peer"))
                preview = bool(data.get("preview"))
                comm = conn.execute("SELECT room_id, handle, kind, title, owner, avatar, bio FROM communities WHERE handle_lower = ?", (peer_raw.lower(),)).fetchone()
                if comm:
                    m_row = conn.execute("SELECT enc_room_key FROM community_members WHERE room_id = ? AND username = ?", (comm[0], me)).fetchone()
                    is_sub = bool(m_row)
                    erk = m_row[0] if m_row else ""
                    if not preview and not is_sub:
                        conn.execute("INSERT OR IGNORE INTO community_members (room_id, username, joined_at) VALUES (?, ?, ?)", (comm[0], me, now))
                        conn.commit()
                        is_sub = True
                    cnt = conn.execute("SELECT COUNT(*) FROM community_members WHERE room_id = ?", (comm[0],)).fetchone()[0]
                    return self.send_json(200, {"chat": {"room_id": comm[0], "kind": comm[2], "peer": comm[1], "title": comm[3], "owner": comm[4], "subscribed": is_sub, "peer_avatar": comm[5], "peer_bio": comm[6], "members_count": cnt, "enc_room_key": erk}})

                peer = norm_user(peer_raw)
                if not peer or peer == me:
                    return self.send_json(400, {"error": "Некорректный получатель"})
                p_row = conn.execute("SELECT avatar, bio, last_seen, pub_key FROM users WHERE username = ?", (peer,)).fetchone()
                if not p_row:
                    return self.send_json(404, {"error": f"Пользователь {peer} не найден"})
                ua, ub = sorted([me, peer])
                rid = f"dm_{ua}_{ub}"
                conn.execute("INSERT OR IGNORE INTO chats (room_id, user_a, user_b, created_at) VALUES (?, ?, ?, ?)", (rid, ua, ub, now))
                conn.commit()
                return self.send_json(200, {"chat": {"room_id": rid, "kind": "dm", "peer": peer, "title": peer, "peer_avatar": p_row[0], "peer_bio": p_row[1], "peer_last_seen": p_row[2], "peer_pub_key": p_row[3], "server_time": now}})

            if parsed.path == "/api/messages":
                rid = data.get("room_id")
                if not self.can_access_room(conn, rid, auth_user):
                    return self.send_json(403, {"error": "Нет доступа к комнате"})
                comm_row = conn.execute("SELECT kind, owner FROM communities WHERE room_id = ?", (rid,)).fetchone()
                if comm_row and comm_row[0] == "channel" and comm_row[1] != auth_user:
                    return self.send_json(403, {"error": "Только владелец может публиковать в канале"})
                raw_payload = data.get("payload")
                if isinstance(raw_payload, dict) and raw_payload.get("v") == 2:
                    raw_payload["sender"] = auth_user
                payload = json.dumps(raw_payload, ensure_ascii=False, separators=(",", ":"))
                cur = conn.execute("INSERT INTO messages (room_id, payload, created_at) VALUES (?, ?, ?)", (rid, payload, now))
                conn.commit()
                return self.send_json(200, {"id": cur.lastrowid})

            if parsed.path == "/api/messages/edit":
                rid, mid = data.get("room_id"), int(data.get("msg_id", 0))
                if not self.can_access_room(conn, rid, auth_user):
                    return self.send_json(403, {"error": "Нет доступа к комнате"})
                old_row = conn.execute("SELECT payload FROM messages WHERE id = ? AND room_id = ?", (mid, rid)).fetchone()
                if not old_row:
                    return self.send_json(404, {"error": "Сообщение не найдено"})
                old_p = json.loads(old_row[0])
                if isinstance(old_p, dict) and old_p.get("sender") and old_p.get("sender") != auth_user:
                    return self.send_json(403, {"error": "Нельзя редактировать чужое сообщение"})
                raw_payload = data.get("payload")
                if isinstance(raw_payload, dict) and raw_payload.get("v") == 2:
                    raw_payload["sender"] = auth_user
                payload = json.dumps(raw_payload, ensure_ascii=False, separators=(",", ":"))
                conn.execute("UPDATE messages SET payload = ?, updated_at = ? WHERE id = ? AND room_id = ?", (payload, now, mid, rid))
                conn.commit()
                return self.send_json(200, {"ok": True})

            self.send_json(404, {"error": "Not found"})
        finally:
            conn.close()

    def do_DELETE(self):
        parsed = urlparse(self.path)
        params = parse_qs(parsed.query)
        conn = get_db()
        try:
            auth_user = self.verify_signed_request(conn, b"")
            if not auth_user:
                return self.send_json(401, {"error": "Ошибка криптографической подписи или сессии"})

            if parsed.path == "/api/chats":
                rid = params.get("room_id", [""])[0]
                c_row = conn.execute("SELECT 1 FROM chats WHERE room_id = ? AND (user_a = ? OR user_b = ?)", (rid, auth_user, auth_user)).fetchone()
                if not c_row:
                    return self.send_json(403, {"error": "Нет доступа к чату"})
                conn.execute("DELETE FROM messages WHERE room_id = ?", (rid,))
                conn.execute("DELETE FROM chats WHERE room_id = ?", (rid,))
                conn.commit()
                return self.send_json(200, {"ok": True})

            if parsed.path == "/api/messages":
                rid, mid = params.get("room_id", [""])[0], int(params.get("msg_id", ["0"])[0])
                if not self.can_access_room(conn, rid, auth_user):
                    return self.send_json(403, {"error": "Нет доступа к комнате"})
                old_row = conn.execute("SELECT payload FROM messages WHERE id = ? AND room_id = ?", (mid, rid)).fetchone()
                if old_row:
                    old_p = json.loads(old_row[0])
                    comm_row = conn.execute("SELECT kind, owner FROM communities WHERE room_id = ?", (rid,)).fetchone()
                    is_channel_owner = bool(comm_row and comm_row[0] == "channel" and comm_row[1] == auth_user)
                    if isinstance(old_p, dict) and old_p.get("sender") and old_p.get("sender") != auth_user and not is_channel_owner:
                        return self.send_json(403, {"error": "Нельзя удалить чужое сообщение"})
                conn.execute("DELETE FROM messages WHERE room_id = ? AND id = ?", (rid, mid))
                conn.commit()
                return self.send_json(200, {"ok": True})

            if parsed.path == "/api/auth/account":
                u = auth_user
                dm_rooms = [r[0] for r in conn.execute("SELECT room_id FROM chats WHERE user_a = ? OR user_b = ?", (u, u)).fetchall()]
                for dr in dm_rooms:
                    conn.execute("DELETE FROM messages WHERE room_id = ?", (dr,))
                conn.execute("DELETE FROM sessions WHERE username = ?", (u,))
                conn.execute("DELETE FROM users WHERE username = ?", (u,))
                conn.execute("DELETE FROM chats WHERE user_a = ? OR user_b = ?", (u, u))
                conn.execute("DELETE FROM community_members WHERE username = ?", (u,))
                conn.commit()
                return self.send_json(200, {"ok": True})

            self.send_json(404, {"error": "Not found"})
        finally:
            conn.close()


def _schedule_auto_restart(httpd):
    def _restart():
        print(f"[tlcgram] Плановый перезапуск каждые {RESTART_INTERVAL_SEC} сек (Galaxy J1 Mini watchdog)...")
        try:
            httpd.server_close()
        except Exception:
            pass
        gc.collect()
        os.execv(sys.executable, [sys.executable] + sys.argv)

    t = threading.Timer(RESTART_INTERVAL_SEC, _restart)
    t.daemon = True
    t.start()


if __name__ == "__main__":
    init_db()
    httpd = ThreadingHTTPServer((HOST, PORT), TlcgramHandler)
    _schedule_auto_restart(httpd)
    print(f"tlcgram Hardened HTTP server running on http://{HOST}:{PORT} (auto-restart every {RESTART_INTERVAL_SEC}s)")
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        httpd.server_close()
