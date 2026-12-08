import base64, hashlib, hmac, json, os, re, secrets, sqlite3, ssl, time
from http.server import BaseHTTPRequestHandler, HTTPServer
from socketserver import ThreadingMixIn
from urllib.parse import parse_qs, urlparse

HOST = "0.0.0.0"
PORT = 58443
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DB_FILE = os.path.join(BASE_DIR, "tlcgram.db")
CERT_FILE = os.path.join(BASE_DIR, "cert.pem")
KEY_FILE = os.path.join(BASE_DIR, "key.pem")
MAX_REQUEST_BYTES = 15 * 1024 * 1024
INITIAL_MESSAGES_LIMIT = 50


# =========================================================================
# Генератор SSL-сертификата (RSA-2048 + X.509 v3) на чистом Python
# =========================================================================
def _is_prime(n, k=20):
    if n < 2 or n % 2 == 0:
        return n == 2
    r, d = 0, n - 1
    while d % 2 == 0:
        r += 1
        d //= 2
    for _ in range(k):
        a = secrets.randbelow(n - 3) + 2
        x = pow(a, d, n)
        if x == 1 or x == n - 1:
            continue
        for _ in range(r - 1):
            x = pow(x, 2, n)
            if x == n - 1:
                break
        else:
            return False
    return True


def _gen_prime(bits=1024):
    while True:
        p = int.from_bytes(secrets.token_bytes(bits // 8), "big") | (1 << (bits - 1)) | 1
        if _is_prime(p):
            return p


def _modinv(a, m):
    x, y = 0, 1
    u, v = a % m, m
    while u != 0:
        q = v // u
        v, u = u, v - q * u
        x, y = y, x - q * y
    return x % m


def _der_len(n):
    if n < 0x80:
        return bytes([n])
    b = n.to_bytes((n.bit_length() + 7) // 8, "big")
    return bytes([0x80 | len(b)]) + b


def _der_tlv(tag, val):
    return bytes([tag]) + _der_len(len(val)) + val


def _der_int(n):
    if n == 0:
        b = b"\x00"
    else:
        b = n.to_bytes((n.bit_length() + 7) // 8, "big")
        if b[0] & 0x80:
            b = b"\x00" + b
    return _der_tlv(0x02, b)


def _der_seq(*items):
    return _der_tlv(0x30, b"".join(items))


def _der_set(*items):
    return _der_tlv(0x31, b"".join(items))


def _der_bit_string(val):
    return _der_tlv(0x03, b"\x00" + val)


def _der_octet_string(val):
    return _der_tlv(0x04, val)


def _to_pem(label, der_bytes):
    b64 = base64.b64encode(der_bytes).decode("ascii")
    lines = "\n".join(b64[i:i + 64] for i in range(0, len(b64), 64))
    return f"-----BEGIN {label}-----\n{lines}\n-----END {label}-----\n"


def ensure_ssl_certs():
    if os.path.exists(CERT_FILE) and os.path.exists(KEY_FILE):
        return True
    print("[tlcgram] Генерация RSA-2048 SSL-сертификата на чистом Python (подождите 1-3 сек)...")
    e = 65537
    while True:
        p = _gen_prime(1024)
        q = _gen_prime(1024)
        if p != q:
            phi = (p - 1) * (q - 1)
            if phi % e != 0:
                break
    n = p * q
    d = _modinv(e, phi)
    dp = d % (p - 1)
    dq = d % (q - 1)
    qinv = _modinv(q, p)

    priv_der = _der_seq(
        _der_int(0), _der_int(n), _der_int(e), _der_int(d),
        _der_int(p), _der_int(q), _der_int(dp), _der_int(dq), _der_int(qinv),
    )

    sha256_rsa_alg = _der_seq(b"\x06\x09\x2a\x86\x48\x86\xf7\x0d\x01\x01\x0b", b"\x05\x00")
    rsa_alg = _der_seq(b"\x06\x09\x2a\x86\x48\x86\xf7\x0d\x01\x01\x01", b"\x05\x00")
    subject = _der_seq(_der_set(_der_seq(b"\x06\x03\x55\x04\x03", _der_tlv(0x0C, b"tlcgram-server"))))
    validity = _der_seq(_der_tlv(0x17, b"250101000000Z"), _der_tlv(0x17, b"350101000000Z"))
    spki = _der_seq(rsa_alg, _der_bit_string(_der_seq(_der_int(n), _der_int(e))))

    san_val = _der_seq(
        _der_tlv(0x82, b"localhost"),
        _der_tlv(0x87, b"\xc0\xa8\x00\xba"),  # 192.168.0.186
        _der_tlv(0x87, b"\x7f\x00\x00\x01"),  # 127.0.0.1
    )
    san_ext = _der_seq(b"\x06\x03\x55\x1d\x11", _der_octet_string(san_val))
    bc_ext = _der_seq(b"\x06\x03\x55\x1d\x13", _der_octet_string(_der_seq()))
    exts = _der_tlv(0xA3, _der_seq(san_ext, bc_ext))

    serial = int.from_bytes(secrets.token_bytes(16), "big") | 1
    tbs = _der_seq(_der_tlv(0xA0, _der_int(2)), _der_int(serial), sha256_rsa_alg, subject, validity, subject, spki, exts)

    digest_info = b"\x30\x31\x30\x0d\x06\x09\x60\x86\x48\x01\x65\x03\x04\x02\x01\x05\x00\x04\x20" + hashlib.sha256(tbs).digest()
    ps = b"\xff" * (256 - len(digest_info) - 3)
    em = b"\x00\x01" + ps + b"\x00" + digest_info
    sig = pow(int.from_bytes(em, "big"), d, n).to_bytes(256, "big")

    cert_der = _der_seq(tbs, sha256_rsa_alg, _der_bit_string(sig))

    with open(KEY_FILE, "w", encoding="ascii") as fk:
        fk.write(_to_pem("RSA PRIVATE KEY", priv_der))
    with open(CERT_FILE, "w", encoding="ascii") as fc:
        fc.write(_to_pem("CERTIFICATE", cert_der))
    print("[tlcgram] SSL-сертификаты cert.pem и key.pem успешно созданы.")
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
    dk = hashlib.pbkdf2_hmac("sha256", pw.encode(), bytes.fromhex(salt), 100_000)
    return salt, dk.hex()


def hash_token(token):
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def create_session(conn, username, now):
    token = secrets.token_hex(32)
    conn.execute(
        "INSERT INTO sessions (token_hash, username, created_at) VALUES (?, ?, ?)",
        (hash_token(token), username, now),
    )
    return token


def init_db():
    conn = sqlite3.connect(DB_FILE)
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
            token_hash TEXT PRIMARY KEY,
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
    conn.commit()
    conn.close()


class ThreadingHTTPServer(ThreadingMixIn, HTTPServer):
    daemon_threads = True


class TlcgramHandler(BaseHTTPRequestHandler):
    def log_message(self, fmt, *args):
        print(f"[tlcgram] {self.address_string()} -> {fmt % args}")

    def send_cors(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization")
        self.send_header("Strict-Transport-Security", "max-age=31536000; includeSubDomains")

    def send_json(self, code, data):
        body = json.dumps(data, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_cors()
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def read_json(self):
        length = int(self.headers.get("Content-Length", 0))
        if length > MAX_REQUEST_BYTES:
            raise ValueError("Payload too large")
        return json.loads(self.rfile.read(length).decode("utf-8")) if length else {}

    def get_auth_user(self, conn):
        auth = self.headers.get("Authorization", "")
        if not auth.startswith("Bearer "):
            return ""
        token = auth[7:].strip()
        if not token:
            return ""
        row = conn.execute(
            "SELECT username FROM sessions WHERE token_hash = ?",
            (hash_token(token),),
        ).fetchone()
        return row[0] if row else ""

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
            return self.send_json(200, {"status": "ok", "https": True, "port": PORT, "server_time": now})

        conn = sqlite3.connect(DB_FILE, timeout=15)
        try:
            auth_user = self.get_auth_user(conn)
            if not auth_user:
                return self.send_json(401, {"error": "Требуется авторизация"})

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
            data = self.read_json()
        except ValueError:
            return self.send_json(413, {"error": "Слишком большой размер запроса"})
        except Exception:
            return self.send_json(400, {"error": "Некорректный JSON"})

        now = int(time.time() * 1000)
        conn = sqlite3.connect(DB_FILE, timeout=15)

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
                token = create_session(conn, u, now)
                conn.commit()
                return self.send_json(200, {
                    "username": u, "avatar": "", "bio": "", "token": token,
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
                token = create_session(conn, u, now)
                conn.commit()
                return self.send_json(200, {
                    "username": u, "avatar": row[2], "bio": row[3], "token": token,
                    "pub_key": row[4], "enc_priv_key": row[5],
                    "key_salt": row[6], "key_iv": row[7],
                })

            auth_user = self.get_auth_user(conn)
            if not auth_user:
                return self.send_json(401, {"error": "Требуется авторизация"})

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
                auth = self.headers.get("Authorization", "")
                if auth.startswith("Bearer "):
                    conn.execute("DELETE FROM sessions WHERE token_hash = ?", (hash_token(auth[7:].strip()),))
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
                payload = json.dumps(raw_payload, ensure_ascii=False)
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
                payload = json.dumps(raw_payload, ensure_ascii=False)
                conn.execute("UPDATE messages SET payload = ?, updated_at = ? WHERE id = ? AND room_id = ?", (payload, now, mid, rid))
                conn.commit()
                return self.send_json(200, {"ok": True})

            self.send_json(404, {"error": "Not found"})
        finally:
            conn.close()

    def do_DELETE(self):
        parsed = urlparse(self.path)
        params = parse_qs(parsed.query)
        conn = sqlite3.connect(DB_FILE, timeout=15)
        try:
            auth_user = self.get_auth_user(conn)
            if not auth_user:
                return self.send_json(401, {"error": "Требуется авторизация"})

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


if __name__ == "__main__":
    init_db()
    ensure_ssl_certs()
    httpd = ThreadingHTTPServer((HOST, PORT), TlcgramHandler)
    ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    if hasattr(ssl, "TLSVersion"):
        try:
            ctx.minimum_version = ssl.TLSVersion.TLSv1_2
        except Exception:
            pass
    ctx.load_cert_chain(certfile=CERT_FILE, keyfile=KEY_FILE)
    httpd.socket = ctx.wrap_socket(httpd.socket, server_side=True)
    print(f"tlcgram HTTPS server running on https://{HOST}:{PORT}")
    httpd.serve_forever()
