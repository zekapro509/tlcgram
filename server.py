import os

# Фикс DNS для Android (Termux / Pydroid 3), где отсутствует /etc/resolv.conf
os.environ.setdefault("GODEBUG", "netdns=cgo")

import atexit
import hashlib
import hmac
import json
import platform
import re
import secrets
import shutil
import sqlite3
import threading
import time
from flask import Flask, jsonify, request, make_response, send_from_directory
from werkzeug.middleware.proxy_fix import ProxyFix

app = Flask(__name__)
# PythonAnywhere стоит за прокси, ProxyFix даёт правильные HTTPS и IP
app.wsgi_app = ProxyFix(app.wsgi_app, x_for=1, x_proto=1, x_host=1, x_prefix=1)

BASE_DIR = os.path.dirname(os.path.abspath(__file__))

DB_FILE = os.path.join(BASE_DIR, "tlcgram.db")
PORT = int(os.environ.get("PORT", "8080"))

# Разрешённые файлы фронтенда (защита, чтобы никто не скачал .db или .py)
ALLOWED_STATIC_FILES = {"index.html", "style.css", "script.js", "ml-kem.js", "favicon.ico", "manifest.json"}

MAX_REQUEST_BYTES = 12 * 1024 * 1024
INITIAL_MESSAGES_LIMIT = 40

# Защита от Replay-атак (хранилище использованных nonce в RAM)
_NONCE_LOCK = threading.Lock()
_USED_NONCES = {}


def _cleanup_nonces(now_sec):
    if len(_USED_NONCES) > 1500:
        cutoff = now_sec - 600
        expired = [k for k, ts in _USED_NONCES.items() if ts < cutoff]
        for k in expired:
            del _USED_NONCES[k]


def _check_and_store_nonce(conn, nonce, ts_sec, now_sec):
    if not nonce or len(nonce) < 16 or len(nonce) > 64:
        return False
    if abs(now_sec - ts_sec) > 300:
        return False
    conn.execute("DELETE FROM nonces WHERE ts < ?", (now_sec - 600,))
    try:
        conn.execute("INSERT INTO nonces (nonce, ts) VALUES (?, ?)", (nonce, now_sec))
        conn.commit()
    except sqlite3.IntegrityError:
        return False
    return True


# Срок жизни сессии и ограничение попыток входа
SESSION_TTL_MS = 30 * 24 * 3600 * 1000
LOGIN_MAX_FAILS = 5
LOGIN_WINDOW_SEC = 15 * 60
_LOGIN_LOCK = threading.Lock()
_LOGIN_FAILS = {}


def _login_blocked(conn, key, now_s):
    conn.execute("DELETE FROM login_fails WHERE ts < ?", (now_s - LOGIN_WINDOW_SEC,))
    n = conn.execute("SELECT COUNT(*) FROM login_fails WHERE key = ?", (key,)).fetchone()[0]
    return n >= LOGIN_MAX_FAILS


def _login_fail(conn, key, now_s):
    conn.execute("INSERT INTO login_fails (key, ts) VALUES (?, ?)", (key, now_s))


def _login_reset(conn, key):
    conn.execute("DELETE FROM login_fails WHERE key = ?", (key,))


def _safe_int(v, default=0):
    try:
        return int(v)
    except (TypeError, ValueError):
        return default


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


DEFAULT_CHANNEL = "@channeltlcnews"


def ensure_default_chats(conn, username, now):
    """«Избранное» (чат с самим собой) и подписка на официальный канал. Идемпотентно."""
    fav = f"dm_{username}_{username}"
    conn.execute(
        "INSERT OR IGNORE INTO chats (room_id, user_a, user_b, created_at) VALUES (?, ?, ?, ?)",
        (fav, username, username, now),
    )
    ch = conn.execute("SELECT room_id FROM communities WHERE handle_lower = ?", (DEFAULT_CHANNEL.lower(),)).fetchone()
    if ch:
        conn.execute(
            "INSERT OR IGNORE INTO community_members (room_id, username, joined_at) VALUES (?, ?, ?)",
            (ch[0], username, now),
        )


def get_db():
    conn = sqlite3.connect(DB_FILE, timeout=20)
    conn.execute("PRAGMA busy_timeout = 10000;")
    conn.execute("PRAGMA cache_size = -2000;")
    conn.execute("PRAGMA synchronous = NORMAL;")
    conn.execute("PRAGMA temp_store = MEMORY;")
    return conn


def init_db():
    conn = get_db()
    conn.execute("PRAGMA journal_mode=WAL;")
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
            pq_pub_key TEXT NOT NULL DEFAULT '',
            pq_enc_priv_key TEXT NOT NULL DEFAULT '',
            pq_key_salt TEXT NOT NULL DEFAULT '',
            pq_key_iv TEXT NOT NULL DEFAULT '',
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
        CREATE TABLE IF NOT EXISTS nonces (nonce TEXT PRIMARY KEY, ts INTEGER NOT NULL);
        CREATE TABLE IF NOT EXISTS login_fails (key TEXT NOT NULL, ts INTEGER NOT NULL);
        CREATE INDEX IF NOT EXISTS idx_fails_key ON login_fails(key);
    """)
    migrations = [
        ("users", "bio"),
        ("users", "pub_key"),
        ("users", "enc_priv_key"),
        ("users", "key_salt"),
        ("users", "key_iv"),
        ("users", "pq_pub_key"),
        ("users", "pq_enc_priv_key"),
        ("users", "pq_key_salt"),
        ("users", "pq_key_iv"),
        ("communities", "bio"),
        ("community_members", "enc_room_key"),
    ]
    for tbl, col in migrations:
        cols = [r[1] for r in conn.execute(f"PRAGMA table_info({tbl})").fetchall()]
        if col not in cols:
            conn.execute(f"ALTER TABLE {tbl} ADD COLUMN {col} TEXT NOT NULL DEFAULT ''")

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


init_db()


def add_cors_headers(resp):
    resp.headers["Access-Control-Allow-Origin"] = "*"
    resp.headers["Access-Control-Allow-Methods"] = "GET, POST, DELETE, OPTIONS"
    resp.headers["Access-Control-Allow-Headers"] = (
        "Content-Type, X-Session-Id, X-Timestamp, X-Nonce, X-Body-Hash, X-Signature, ngrok-skip-browser-warning"
    )
    resp.headers["X-Content-Type-Options"] = "nosniff"
    resp.headers["Cache-Control"] = "no-store"
    return resp


app.after_request(add_cors_headers)


def json_resp(code, data):
    resp = make_response(json.dumps(data, ensure_ascii=False, separators=(",", ":")), code)
    resp.headers["Content-Type"] = "application/json; charset=utf-8"
    return add_cors_headers(resp)


def get_full_path():
    qs = request.query_string.decode("utf-8", errors="ignore")
    return f"{request.path}?{qs}" if qs else request.path


def verify_signed_request(conn, raw_body):
    sid = request.headers.get("X-Session-Id", "").strip()
    ts_str = request.headers.get("X-Timestamp", "").strip()
    nonce = request.headers.get("X-Nonce", "").strip()
    body_hash = request.headers.get("X-Body-Hash", "").strip().lower()
    sig = request.headers.get("X-Signature", "").strip().lower()

    if not sid or not ts_str or not nonce or not sig:
        return ""

    try:
        ts_sec = int(ts_str)
    except ValueError:
        return ""

    now_sec = int(time.time())
    if not _check_and_store_nonce(conn, nonce, ts_sec, now_sec):
        return ""

    actual_body_hash = hashlib.sha256(raw_body).hexdigest()
    if not hmac.compare_digest(actual_body_hash, body_hash):
        return ""

    row = conn.execute(
        "SELECT username, session_secret, created_at FROM sessions WHERE session_id = ?",
        (sid,),
    ).fetchone()
    if not row:
        return ""
    if int(time.time() * 1000) - int(row[2]) > SESSION_TTL_MS:
        conn.execute("DELETE FROM sessions WHERE session_id = ?", (sid,))
        conn.commit()
        return ""

    username, secret_hex = row[0], row[1]
    full_path = get_full_path()
    canonical = f"{request.method}\n{full_path}\n{ts_str}\n{nonce}\n{actual_body_hash}".encode("utf-8")
    expected_sig = hmac.new(secret_hex.encode("utf-8"), canonical, hashlib.sha256).hexdigest()

    if not hmac.compare_digest(expected_sig, sig):
        return ""

    return username


def can_access_room(conn, rid, user):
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


# =========================================================================
# РАЗДАЧА ВЕБ-ИНТЕРФЕЙСА (index.html, style.css, script.js) И PING
# =========================================================================
@app.route("/", methods=["GET", "OPTIONS"])
def serve_index():
    if request.method == "OPTIONS":
        return add_cors_headers(make_response("", 204))
    if os.path.exists(os.path.join(BASE_DIR, "index.html")):
        return send_from_directory(BASE_DIR, "index.html")
    now = int(time.time() * 1000)
    return json_resp(200, {"status": "ok", "http_sec": "HMAC-SHA256+E2E", "server_time": now})


@app.route("/<path:filename>", methods=["GET", "OPTIONS"])
def serve_static(filename):
    if request.method == "OPTIONS":
        return add_cors_headers(make_response("", 204))
    if filename in ALLOWED_STATIC_FILES and os.path.exists(os.path.join(BASE_DIR, filename)):
        return send_from_directory(BASE_DIR, filename)
    return json_resp(404, {"error": "Не найдено"})


@app.route("/api/ping", methods=["GET", "OPTIONS"])
def ping():
    if request.method == "OPTIONS":
        return add_cors_headers(make_response("", 204))
    now = int(time.time() * 1000)
    return json_resp(200, {"status": "ok", "http_sec": "HMAC-SHA256+E2E", "server_time": now})


@app.route("/api/<path:subpath>", methods=["OPTIONS"])
def handle_options(subpath):
    return add_cors_headers(make_response("", 204))


@app.route("/api/auth/register", methods=["POST"])
def auth_register():
    raw_body = request.get_data()
    if len(raw_body) > MAX_REQUEST_BYTES:
        return json_resp(413, {"error": "Слишком большой размер запроса"})
    try:
        data = json.loads(raw_body.decode("utf-8")) if raw_body else {}
    except Exception:
        return json_resp(400, {"error": "Некорректный JSON"})

    now = int(time.time() * 1000)
    u, pw = norm_user(data.get("username")), str(data.get("password") or "")
    if not u or is_reserved(u) or len(pw) < 8:
        return json_resp(400, {"error": "Некорректный логин или пароль < 8 символов"})

    conn = get_db()
    try:
        if conn.execute("SELECT 1 FROM users WHERE username = ?", (u,)).fetchone():
            return json_resp(409, {"error": "Юзернейм уже занят"})
        salt, h = hash_pw(pw)
        pub_key = str(data.get("pub_key") or "")
        enc_priv_key = str(data.get("enc_priv_key") or "")
        key_salt = str(data.get("key_salt") or "")
        key_iv = str(data.get("key_iv") or "")
        pq_pub_key = str(data.get("pq_pub_key") or "")
        pq_enc_priv_key = str(data.get("pq_enc_priv_key") or "")
        pq_key_salt = str(data.get("pq_key_salt") or "")
        pq_key_iv = str(data.get("pq_key_iv") or "")
        conn.execute(
            """INSERT INTO users (username, password_salt, password_hash, pub_key, enc_priv_key, key_salt, key_iv, pq_pub_key, pq_enc_priv_key, pq_key_salt, pq_key_iv, created_at, last_seen)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (u, salt, h, pub_key, enc_priv_key, key_salt, key_iv, pq_pub_key, pq_enc_priv_key, pq_key_salt, pq_key_iv, now, now),
        )
        sid, ssec = create_session(conn, u, now)
        ensure_default_chats(conn, u, now)
        conn.commit()
        return json_resp(200, {
            "username": u, "avatar": "", "bio": "",
            "session_id": sid, "session_secret": ssec,
            "pub_key": pub_key, "enc_priv_key": enc_priv_key,
            "key_salt": key_salt, "key_iv": key_iv,
            "pq_pub_key": pq_pub_key, "pq_enc_priv_key": pq_enc_priv_key,
            "pq_key_salt": pq_key_salt, "pq_key_iv": pq_key_iv,
        })
    finally:
        conn.close()


@app.route("/api/auth/login", methods=["POST"])
def auth_login():
    raw_body = request.get_data()
    if len(raw_body) > MAX_REQUEST_BYTES:
        return json_resp(413, {"error": "Слишком большой размер запроса"})
    try:
        data = json.loads(raw_body.decode("utf-8")) if raw_body else {}
    except Exception:
        return json_resp(400, {"error": "Некорректный JSON"})

    now = int(time.time() * 1000)
    u, pw = norm_user(data.get("username")), str(data.get("password") or "")
    conn = get_db()
    try:
        now_s = int(time.time())
        keys = [f"ip:{request.remote_addr or ''}", f"user:{u}"]
        if any(_login_blocked(conn, k, now_s) for k in keys):
            return json_resp(429, {"error": "Слишком много попыток входа. Подождите 15 минут"})
        row = conn.execute(
            "SELECT password_salt, password_hash, avatar, bio, pub_key, enc_priv_key, key_salt, key_iv, pq_pub_key, pq_enc_priv_key, pq_key_salt, pq_key_iv FROM users WHERE username = ?",
            (u,),
        ).fetchone()
        if not row or not hmac.compare_digest(hash_pw(pw, row[0])[1], row[1]):
            for k in keys:
                _login_fail(conn, k, now_s)
            conn.commit()
            return json_resp(401, {"error": "Неверный юзернейм или пароль"})
        for k in keys:
            _login_reset(conn, k)
        # Чистим истёкшие сессии при каждом входе
        conn.execute("DELETE FROM sessions WHERE created_at < ?", (now - SESSION_TTL_MS,))
        conn.execute("UPDATE users SET last_seen = ? WHERE username = ?", (now, u))
        sid, ssec = create_session(conn, u, now)
        ensure_default_chats(conn, u, now)
        conn.commit()
        return json_resp(200, {
            "username": u, "avatar": row[2], "bio": row[3],
            "session_id": sid, "session_secret": ssec,
            "pub_key": row[4], "enc_priv_key": row[5],
            "key_salt": row[6], "key_iv": row[7],
            "pq_pub_key": row[8], "pq_enc_priv_key": row[9],
            "pq_key_salt": row[10], "pq_key_iv": row[11],
        })
    finally:
        conn.close()


@app.route("/api/auth/keys", methods=["POST"])
def auth_keys():
    raw_body = request.get_data()
    data = json.loads(raw_body.decode("utf-8")) if raw_body else {}
    conn = get_db()
    try:
        auth_user = verify_signed_request(conn, raw_body)
        if not auth_user:
            return json_resp(401, {"error": "Ошибка криптографической подписи или сессии"})
        pub_key = str(data.get("pub_key") or "")
        enc_priv_key = str(data.get("enc_priv_key") or "")
        key_salt = str(data.get("key_salt") or "")
        key_iv = str(data.get("key_iv") or "")
        pq_pub_key = str(data.get("pq_pub_key") or "")
        pq_enc_priv_key = str(data.get("pq_enc_priv_key") or "")
        pq_key_salt = str(data.get("pq_key_salt") or "")
        pq_key_iv = str(data.get("pq_key_iv") or "")
        if not pub_key and not pq_pub_key:
            return json_resp(400, {"error": "Отсутствует публичный ключ"})
        conn.execute(
            "UPDATE users SET pub_key = CASE WHEN ? != '' THEN ? ELSE pub_key END, enc_priv_key = CASE WHEN ? != '' THEN ? ELSE enc_priv_key END, key_salt = CASE WHEN ? != '' THEN ? ELSE key_salt END, key_iv = CASE WHEN ? != '' THEN ? ELSE key_iv END, pq_pub_key = CASE WHEN ? != '' THEN ? ELSE pq_pub_key END, pq_enc_priv_key = CASE WHEN ? != '' THEN ? ELSE pq_enc_priv_key END, pq_key_salt = CASE WHEN ? != '' THEN ? ELSE pq_key_salt END, pq_key_iv = CASE WHEN ? != '' THEN ? ELSE pq_key_iv END WHERE username = ?",
            (pub_key,pub_key,enc_priv_key,enc_priv_key,key_salt,key_salt,key_iv,key_iv,pq_pub_key,pq_pub_key,pq_enc_priv_key,pq_enc_priv_key,pq_key_salt,pq_key_salt,pq_key_iv,pq_key_iv,auth_user),
        )
        conn.commit()
        return json_resp(200, {"ok": True})
    finally:
        conn.close()


@app.route("/api/auth/logout", methods=["POST"])
def auth_logout():
    raw_body = request.get_data()
    conn = get_db()
    try:
        auth_user = verify_signed_request(conn, raw_body)
        if not auth_user:
            return json_resp(401, {"error": "Ошибка криптографической подписи или сессии"})
        sid = request.headers.get("X-Session-Id", "").strip()
        if sid:
            conn.execute("DELETE FROM sessions WHERE session_id = ?", (sid,))
            conn.commit()
        return json_resp(200, {"ok": True})
    finally:
        conn.close()


@app.route("/api/auth/avatar", methods=["POST"])
def auth_avatar():
    raw_body = request.get_data()
    if len(raw_body) > MAX_REQUEST_BYTES:
        return json_resp(413, {"error": "Слишком большой размер запроса"})
    data = json.loads(raw_body.decode("utf-8")) if raw_body else {}
    conn = get_db()
    try:
        auth_user = verify_signed_request(conn, raw_body)
        if not auth_user:
            return json_resp(401, {"error": "Ошибка криптографической подписи или сессии"})
        conn.execute("UPDATE users SET avatar = ? WHERE username = ?", (str(data.get("avatar") or ""), auth_user))
        conn.commit()
        return json_resp(200, {"ok": True})
    finally:
        conn.close()


@app.route("/api/auth/bio", methods=["POST"])
def auth_bio():
    raw_body = request.get_data()
    data = json.loads(raw_body.decode("utf-8")) if raw_body else {}
    conn = get_db()
    try:
        auth_user = verify_signed_request(conn, raw_body)
        if not auth_user:
            return json_resp(401, {"error": "Ошибка криптографической подписи или сессии"})
        conn.execute("UPDATE users SET bio = ? WHERE username = ?", (str(data.get("bio") or "")[:160], auth_user))
        conn.commit()
        return json_resp(200, {"ok": True})
    finally:
        conn.close()


@app.route("/api/auth/account", methods=["DELETE"])
def auth_account_delete():
    conn = get_db()
    try:
        auth_user = verify_signed_request(conn, b"")
        if not auth_user:
            return json_resp(401, {"error": "Ошибка криптографической подписи или сессии"})
        u = auth_user
        dm_rooms = [r[0] for r in conn.execute("SELECT room_id FROM chats WHERE user_a = ? OR user_b = ?", (u, u)).fetchall()]
        for dr in dm_rooms:
            conn.execute("DELETE FROM messages WHERE room_id = ?", (dr,))
        conn.execute("DELETE FROM sessions WHERE username = ?", (u,))
        conn.execute("DELETE FROM users WHERE username = ?", (u,))
        conn.execute("DELETE FROM chats WHERE user_a = ? OR user_b = ?", (u, u))
        conn.execute("DELETE FROM community_members WHERE username = ?", (u,))
        conn.commit()
        return json_resp(200, {"ok": True})
    finally:
        conn.close()


@app.route("/api/search", methods=["GET"])
def search():
    conn = get_db()
    try:
        auth_user = verify_signed_request(conn, b"")
        if not auth_user:
            return json_resp(401, {"error": "Ошибка криптографической подписи или сессии"})
        q = request.args.get("q", "").strip().lstrip("@").lower()
        if not q:
            return json_resp(200, {"results": []})
        results = []
        like = f"%{q}%"
        for u, av, bio, pk, pqpk in conn.execute(
            "SELECT username, avatar, bio, pub_key, pq_pub_key FROM users WHERE username != ? AND LOWER(username) LIKE ? LIMIT 15",
            (auth_user, like),
        ).fetchall():
            results.append({"kind": "dm", "handle": u, "title": u, "avatar": av, "bio": bio, "pub_key": pk, "pq_pub_key": pqpk})

        for rid, h, k, t, av, bio in conn.execute(
            "SELECT room_id, handle, kind, title, avatar, bio FROM communities WHERE handle_lower LIKE ? OR LOWER(title) LIKE ? LIMIT 15",
            (like, like),
        ).fetchall():
            cnt = conn.execute("SELECT COUNT(*) FROM community_members WHERE room_id = ?", (rid,)).fetchone()[0]
            results.append({"kind": k, "handle": h, "title": t, "avatar": av, "bio": bio, "members_count": cnt})
        return json_resp(200, {"results": results})
    finally:
        conn.close()


@app.route("/api/profile", methods=["GET"])
def profile():
    now = int(time.time() * 1000)
    conn = get_db()
    try:
        auth_user = verify_signed_request(conn, b"")
        if not auth_user:
            return json_resp(401, {"error": "Ошибка криптографической подписи или сессии"})
        h = norm_user(request.args.get("handle", ""))
        row = conn.execute("SELECT username, avatar, bio, last_seen, pub_key, pq_pub_key FROM users WHERE username = ?", (h,)).fetchone()
        if not row:
            return json_resp(404, {"error": "Пользователь не найден"})
        return json_resp(200, {"server_time": now, "profile": {"handle": row[0], "avatar": row[1], "bio": row[2], "last_seen": row[3], "pub_key": row[4], "pq_pub_key": row[5]}})
    finally:
        conn.close()


@app.route("/api/chats", methods=["GET", "POST", "DELETE"])
def chats_endpoint():
    now = int(time.time() * 1000)
    conn = get_db()
    try:
        if request.method == "GET":
            auth_user = verify_signed_request(conn, b"")
            if not auth_user:
                return json_resp(401, {"error": "Ошибка криптографической подписи или сессии"})
            me = auth_user
            conn.execute("UPDATE users SET last_seen = ? WHERE username = ? AND last_seen < ?", (now, me, now - 10000))
            ensure_default_chats(conn, me, now)
            conn.commit()
            me_row = conn.execute(
                "SELECT avatar, bio, pub_key, enc_priv_key, key_salt, key_iv, pq_pub_key, pq_enc_priv_key, pq_key_salt, pq_key_iv FROM users WHERE username = ?",
                (me,),
            ).fetchone()
            chats = []

            for rid, ua, ub, ra, rb, ca in conn.execute(
                "SELECT room_id, user_a, user_b, read_by_a, read_by_b, created_at FROM chats WHERE user_a = ? OR user_b = ? ORDER BY created_at DESC",
                (me, me),
            ).fetchall():
                peer = ub if ua == me else ua
                peer_read = rb if ua == me else ra
                p_row = conn.execute("SELECT avatar, bio, last_seen, pub_key, pq_pub_key FROM users WHERE username = ?", (peer,)).fetchone()
                chats.append({
                    "room_id": rid, "kind": "dm", "peer": peer, "title": peer,
                    "peer_avatar": p_row[0] if p_row else "",
                    "peer_bio": p_row[1] if p_row else "",
                    "peer_last_seen": p_row[2] if p_row else 0,
                    "peer_pub_key": p_row[3] if p_row else "",
                    "peer_pq_pub_key": p_row[4] if p_row else "",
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
                        """SELECT u.username, u.pq_pub_key FROM community_members cm
                           JOIN users u ON cm.username = u.username
                           WHERE cm.room_id = ? AND cm.enc_room_key = '' AND u.pq_pub_key != ''""",
                        (rid,),
                    ).fetchall():
                        pending.append({"username": mu, "pq_pub_key": mpk})
                chats.append({
                    "room_id": rid, "kind": k, "peer": h, "title": t, "owner": ow,
                    "subscribed": True, "peer_avatar": av, "peer_bio": bio,
                    "members_count": cnt, "enc_room_key": erk,
                    "pending_key_members": pending, "server_time": now,
                })

            return json_resp(200, {
                "chats": chats,
                "my_avatar": me_row[0] if me_row else "",
                "my_bio": me_row[1] if me_row else "",
                "my_pub_key": me_row[2] if me_row else "",
                "my_enc_priv_key": me_row[3] if me_row else "",
                "my_key_salt": me_row[4] if me_row else "",
                "my_key_iv": me_row[5] if me_row else "",
                "my_pq_pub_key": me_row[6] if me_row else "",
                "my_pq_enc_priv_key": me_row[7] if me_row else "",
                "my_pq_key_salt": me_row[8] if me_row else "",
                "my_pq_key_iv": me_row[9] if me_row else "",
                "server_time": now,
            })

        if request.method == "POST":
            raw_body = request.get_data()
            auth_user = verify_signed_request(conn, raw_body)
            if not auth_user:
                return json_resp(401, {"error": "Ошибка криптографической подписи или сессии"})
            data = json.loads(raw_body.decode("utf-8")) if raw_body else {}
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
                return json_resp(200, {"chat": {"room_id": comm[0], "kind": comm[2], "peer": comm[1], "title": comm[3], "owner": comm[4], "subscribed": is_sub, "peer_avatar": comm[5], "peer_bio": comm[6], "members_count": cnt, "enc_room_key": erk}})

            peer = norm_user(peer_raw)
            if not peer or peer == me:
                return json_resp(400, {"error": "Некорректный получатель"})
            p_row = conn.execute("SELECT avatar, bio, last_seen, pub_key, pq_pub_key FROM users WHERE username = ?", (peer,)).fetchone()
            if not p_row:
                return json_resp(404, {"error": f"Пользователь {peer} не найден"})
            ua, ub = sorted([me, peer])
            rid = f"dm_{ua}_{ub}"
            conn.execute("INSERT OR IGNORE INTO chats (room_id, user_a, user_b, created_at) VALUES (?, ?, ?, ?)", (rid, ua, ub, now))
            conn.commit()
            return json_resp(200, {"chat": {"room_id": rid, "kind": "dm", "peer": peer, "title": peer, "peer_avatar": p_row[0], "peer_bio": p_row[1], "peer_last_seen": p_row[2], "peer_pub_key": p_row[3], "peer_pq_pub_key": p_row[4], "server_time": now}})

        if request.method == "DELETE":
            auth_user = verify_signed_request(conn, b"")
            if not auth_user:
                return json_resp(401, {"error": "Ошибка криптографической подписи или сессии"})
            rid = request.args.get("room_id", "")
            c_row = conn.execute("SELECT 1 FROM chats WHERE room_id = ? AND (user_a = ? OR user_b = ?)", (rid, auth_user, auth_user)).fetchone()
            if not c_row:
                return json_resp(403, {"error": "Нет доступа к чату"})
            if rid == f"dm_{auth_user}_{auth_user}":
                return json_resp(403, {"error": "Избранное нельзя удалить"})
            conn.execute("DELETE FROM messages WHERE room_id = ?", (rid,))
            conn.execute("DELETE FROM chats WHERE room_id = ?", (rid,))
            conn.commit()
            return json_resp(200, {"ok": True})
    finally:
        conn.close()


@app.route("/api/communities", methods=["POST"])
def communities_create():
    raw_body = request.get_data()
    data = json.loads(raw_body.decode("utf-8")) if raw_body else {}
    now = int(time.time() * 1000)
    conn = get_db()
    try:
        auth_user = verify_signed_request(conn, raw_body)
        if not auth_user:
            return json_resp(401, {"error": "Ошибка криптографической подписи или сессии"})
        ow = auth_user
        kind = "channel" if data.get("kind") == "channel" else "group"
        h = norm_comm(data.get("handle"))
        title = str(data.get("title") or "").strip()
        bio = str(data.get("bio") or "").strip()[:160]
        enc_room_key = str(data.get("enc_room_key") or "")
        if not ow or not h or not title:
            return json_resp(400, {"error": "Заполните все поля"})
        if conn.execute("SELECT 1 FROM communities WHERE handle_lower = ?", (h.lower(),)).fetchone():
            return json_resp(409, {"error": "Такой адрес уже занят"})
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
        return json_resp(200, {"chat": {"room_id": rid, "kind": kind, "peer": h, "title": title, "owner": ow, "subscribed": True, "peer_avatar": "", "peer_bio": bio, "members_count": 1, "enc_room_key": enc_room_key}})
    finally:
        conn.close()


@app.route("/api/communities/info", methods=["GET"])
def communities_info():
    conn = get_db()
    try:
        auth_user = verify_signed_request(conn, b"")
        if not auth_user:
            return json_resp(401, {"error": "Ошибка криптографической подписи или сессии"})
        rid = request.args.get("room_id", "")
        c = conn.execute("SELECT room_id, handle, kind, title, owner, avatar, bio FROM communities WHERE room_id = ?", (rid,)).fetchone()
        if not c:
            return json_resp(404, {"error": "Не найдено"})
        owner = c[4]
        rows = conn.execute(
            "SELECT username FROM community_members WHERE room_id = ? ORDER BY (username = ?) DESC, rowid ASC",
            (rid, owner),
        ).fetchall()
        members = [{"username": r[0]} for r in rows]
        return json_resp(200, {
            "room_id": c[0], "handle": c[1], "kind": c[2], "title": c[3],
            "owner": owner, "avatar": c[5], "bio": c[6],
            "members_count": len(members), "members": members,
        })
    finally:
        conn.close()


@app.route("/api/communities/keys", methods=["POST"])
def communities_keys():
    raw_body = request.get_data()
    data = json.loads(raw_body.decode("utf-8")) if raw_body else {}
    conn = get_db()
    try:
        auth_user = verify_signed_request(conn, raw_body)
        if not auth_user:
            return json_resp(401, {"error": "Ошибка криптографической подписи или сессии"})
        rid = str(data.get("room_id") or "")
        keys_map = data.get("keys") or {}
        sender_has_key = conn.execute(
            "SELECT 1 FROM community_members WHERE room_id = ? AND username = ? AND enc_room_key != ''",
            (rid, auth_user),
        ).fetchone()
        if not sender_has_key or not isinstance(keys_map, dict):
            return json_resp(403, {"error": "Нет доступа"})
        for target_u, wrapped_k in keys_map.items():
            tu = norm_user(target_u)
            if tu and wrapped_k:
                conn.execute(
                    "UPDATE community_members SET enc_room_key = ? WHERE room_id = ? AND username = ? AND enc_room_key = ''",
                    (str(wrapped_k), rid, tu),
                )
        conn.commit()
        return json_resp(200, {"ok": True})
    finally:
        conn.close()


@app.route("/api/communities/avatar", methods=["POST"])
def communities_avatar():
    raw_body = request.get_data()
    if len(raw_body) > MAX_REQUEST_BYTES:
        return json_resp(413, {"error": "Слишком большой размер запроса"})
    data = json.loads(raw_body.decode("utf-8")) if raw_body else {}
    conn = get_db()
    try:
        auth_user = verify_signed_request(conn, raw_body)
        if not auth_user:
            return json_resp(401, {"error": "Ошибка криптографической подписи или сессии"})
        rid = data.get("room_id")
        conn.execute("UPDATE communities SET avatar = ? WHERE room_id = ? AND owner = ?", (str(data.get("avatar") or ""), rid, auth_user))
        conn.commit()
        return json_resp(200, {"ok": True})
    finally:
        conn.close()


@app.route("/api/communities/bio", methods=["POST"])
def communities_bio():
    raw_body = request.get_data()
    data = json.loads(raw_body.decode("utf-8")) if raw_body else {}
    conn = get_db()
    try:
        auth_user = verify_signed_request(conn, raw_body)
        if not auth_user:
            return json_resp(401, {"error": "Ошибка криптографической подписи или сессии"})
        rid = data.get("room_id")
        conn.execute("UPDATE communities SET bio = ? WHERE room_id = ? AND owner = ?", (str(data.get("bio") or "")[:160], rid, auth_user))
        conn.commit()
        return json_resp(200, {"ok": True})
    finally:
        conn.close()


@app.route("/api/communities/join", methods=["POST"])
def communities_join():
    raw_body = request.get_data()
    data = json.loads(raw_body.decode("utf-8")) if raw_body else {}
    now = int(time.time() * 1000)
    conn = get_db()
    try:
        auth_user = verify_signed_request(conn, raw_body)
        if not auth_user:
            return json_resp(401, {"error": "Ошибка криптографической подписи или сессии"})
        rid = data.get("room_id")
        enc_room_key = str(data.get("enc_room_key") or "")
        if not rid:
            return json_resp(400, {"error": "Bad request"})
        conn.execute(
            "INSERT OR IGNORE INTO community_members (room_id, username, joined_at, enc_room_key) VALUES (?, ?, ?, ?)",
            (rid, auth_user, now, enc_room_key),
        )
        conn.commit()
        cnt = conn.execute("SELECT COUNT(*) FROM community_members WHERE room_id = ?", (rid,)).fetchone()[0]
        return json_resp(200, {"ok": True, "members_count": cnt})
    finally:
        conn.close()


@app.route("/api/communities/kick", methods=["POST"])
def communities_kick():
    raw_body = request.get_data()
    data = json.loads(raw_body.decode("utf-8")) if raw_body else {}
    conn = get_db()
    try:
        auth_user = verify_signed_request(conn, raw_body)
        if not auth_user:
            return json_resp(401, {"error": "Ошибка криптографической подписи или сессии"})
        rid = str(data.get("room_id") or "")
        target = norm_user(data.get("username"))
        owner_row = conn.execute("SELECT owner FROM communities WHERE room_id = ?", (rid,)).fetchone()
        if not owner_row or owner_row[0] != auth_user:
            return json_resp(403, {"error": "Выгонять может только владелец"})
        if not target or target == auth_user:
            return json_resp(400, {"error": "Некорректный участник"})
        conn.execute("DELETE FROM community_members WHERE room_id = ? AND username = ?", (rid, target))
        conn.commit()
        return json_resp(200, {"ok": True})
    finally:
        conn.close()


@app.route("/api/communities/leave", methods=["POST"])
def communities_leave():
    raw_body = request.get_data()
    data = json.loads(raw_body.decode("utf-8")) if raw_body else {}
    conn = get_db()
    try:
        auth_user = verify_signed_request(conn, raw_body)
        if not auth_user:
            return json_resp(401, {"error": "Ошибка криптографической подписи или сессии"})
        rid = data.get("room_id")
        conn.execute("DELETE FROM community_members WHERE room_id = ? AND username = ?", (rid, auth_user))
        cnt = conn.execute("SELECT COUNT(*) FROM community_members WHERE room_id = ?", (rid,)).fetchone()[0]
        if cnt == 0:
            conn.execute("DELETE FROM communities WHERE room_id = ?", (rid,))
            conn.execute("DELETE FROM messages WHERE room_id = ?", (rid,))
        conn.commit()
        return json_resp(200, {"ok": True, "members_count": cnt})
    finally:
        conn.close()


@app.route("/api/messages", methods=["GET", "POST", "DELETE"])
def messages_endpoint():
    now = int(time.time() * 1000)
    conn = get_db()
    try:
        if request.method == "GET":
            auth_user = verify_signed_request(conn, b"")
            if not auth_user:
                return json_resp(401, {"error": "Ошибка криптографической подписи или сессии"})
            rid = request.args.get("room_id", "")
            if not can_access_room(conn, rid, auth_user):
                return json_resp(403, {"error": "Нет доступа к комнате"})
            after_id = _safe_int(request.args.get("after_id", "0"))
            upd_after = _safe_int(request.args.get("updated_after", "0"))
            reader = auth_user
            read_up_to = _safe_int(request.args.get("read_up_to", "0"))

            conn.execute("UPDATE users SET last_seen = ? WHERE username = ? AND last_seen < ?", (now, reader, now - 10000))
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
            peer_pq_pub_key = ""
            c_row = conn.execute("SELECT user_a, user_b, read_by_a, read_by_b FROM chats WHERE room_id = ?", (rid,)).fetchone()
            if c_row:
                peer_read = c_row[3] if c_row[0] == reader else c_row[2]
                peer_name = c_row[1] if c_row[0] == reader else c_row[0]
                pk_row = conn.execute("SELECT pub_key, pq_pub_key FROM users WHERE username = ?", (peer_name,)).fetchone()
                if pk_row:
                    peer_pub_key = pk_row[0]
                    peer_pq_pub_key = pk_row[1]

            members_cnt = conn.execute("SELECT COUNT(*) FROM community_members WHERE room_id = ?", (rid,)).fetchone()[0]
            my_erk_row = conn.execute(
                "SELECT enc_room_key FROM community_members WHERE room_id = ? AND username = ?",
                (rid, reader),
            ).fetchone()
            my_erk = my_erk_row[0] if my_erk_row else ""
            pending = []
            if my_erk:
                for mu, mpk in conn.execute(
                    """SELECT u.username, u.pq_pub_key FROM community_members cm
                       JOIN users u ON cm.username = u.username
                       WHERE cm.room_id = ? AND cm.enc_room_key = '' AND u.pq_pub_key != ''""",
                    (rid,),
                ).fetchall():
                    pending.append({"username": mu, "pq_pub_key": mpk})

            return json_resp(200, {
                "messages": msgs, "updated": upds, "all_ids": all_ids,
                "peer_read_up_to": peer_read, "peer_pub_key": peer_pub_key, "peer_pq_pub_key": peer_pq_pub_key,
                "enc_room_key": my_erk, "pending_key_members": pending,
                "members_count": members_cnt, "server_time": now,
            })

        if request.method == "POST":
            raw_body = request.get_data()
            if len(raw_body) > MAX_REQUEST_BYTES:
                return json_resp(413, {"error": "Слишком большой размер запроса"})
            auth_user = verify_signed_request(conn, raw_body)
            if not auth_user:
                return json_resp(401, {"error": "Ошибка криптографической подписи или сессии"})
            data = json.loads(raw_body.decode("utf-8")) if raw_body else {}
            rid = data.get("room_id")
            if not can_access_room(conn, rid, auth_user):
                return json_resp(403, {"error": "Нет доступа к комнате"})
            comm_row = conn.execute("SELECT kind, owner FROM communities WHERE room_id = ?", (rid,)).fetchone()
            if comm_row and comm_row[0] == "channel" and comm_row[1] != auth_user:
                return json_resp(403, {"error": "Только владелец может публиковать в канале"})
            raw_payload = data.get("payload")
            if isinstance(raw_payload, dict) and raw_payload.get("v") in (2, 3, 4):
                raw_payload["sender"] = auth_user
            payload = json.dumps(raw_payload, ensure_ascii=False, separators=(",", ":"))
            cur = conn.execute("INSERT INTO messages (room_id, payload, created_at) VALUES (?, ?, ?)", (rid, payload, now))
            conn.commit()
            return json_resp(200, {"id": cur.lastrowid})

        if request.method == "DELETE":
            auth_user = verify_signed_request(conn, b"")
            if not auth_user:
                return json_resp(401, {"error": "Ошибка криптографической подписи или сессии"})
            rid, mid = request.args.get("room_id", ""), _safe_int(request.args.get("msg_id", "0"))
            if not can_access_room(conn, rid, auth_user):
                return json_resp(403, {"error": "Нет доступа к комнате"})
            old_row = conn.execute("SELECT payload FROM messages WHERE id = ? AND room_id = ?", (mid, rid)).fetchone()
            if old_row:
                old_p = json.loads(old_row[0])
                comm_row = conn.execute("SELECT kind, owner FROM communities WHERE room_id = ?", (rid,)).fetchone()
                is_channel_owner = bool(comm_row and comm_row[0] == "channel" and comm_row[1] == auth_user)
                if isinstance(old_p, dict) and old_p.get("sender") and old_p.get("sender") != auth_user and not is_channel_owner:
                    return json_resp(403, {"error": "Нельзя удалить чужое сообщение"})
            conn.execute("DELETE FROM messages WHERE room_id = ? AND id = ?", (rid, mid))
            conn.commit()
            return json_resp(200, {"ok": True})
    finally:
        conn.close()


@app.route("/api/messages/edit", methods=["POST"])
def messages_edit():
    raw_body = request.get_data()
    if len(raw_body) > MAX_REQUEST_BYTES:
        return json_resp(413, {"error": "Слишком большой размер запроса"})
    now = int(time.time() * 1000)
    conn = get_db()
    try:
        auth_user = verify_signed_request(conn, raw_body)
        if not auth_user:
            return json_resp(401, {"error": "Ошибка криптографической подписи или сессии"})
        data = json.loads(raw_body.decode("utf-8")) if raw_body else {}
        rid, mid = data.get("room_id"), _safe_int(data.get("msg_id", 0))
        if not can_access_room(conn, rid, auth_user):
            return json_resp(403, {"error": "Нет доступа к комнате"})
        old_row = conn.execute("SELECT payload FROM messages WHERE id = ? AND room_id = ?", (mid, rid)).fetchone()
        if not old_row:
            return json_resp(404, {"error": "Сообщение не найдено"})
        old_p = json.loads(old_row[0])
        if isinstance(old_p, dict) and old_p.get("sender") and old_p.get("sender") != auth_user:
            return json_resp(403, {"error": "Нельзя редактировать чужое сообщение"})
        raw_payload = data.get("payload")
        if isinstance(raw_payload, dict) and raw_payload.get("v") in (2, 3, 4):
            raw_payload["sender"] = auth_user
        payload = json.dumps(raw_payload, ensure_ascii=False, separators=(",", ":"))
        conn.execute("UPDATE messages SET payload = ?, updated_at = ? WHERE id = ? AND room_id = ?", (payload, now, mid, rid))
        conn.commit()
        return json_resp(200, {"ok": True})
    finally:
        conn.close()
