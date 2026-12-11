document.addEventListener("DOMContentLoaded", async function () {
  try { await window.tlcgramMlKemReady; } catch (e) { console.error("ML-KEM module unavailable", e); }
  var isHttpOrigin = /^https?:$/i.test(window.location.protocol);
  var DEFAULT_SERVER = "https://zekapro509.pythonanywhere.com";

  // Баннер ошибок на экране (нажми на него, чтобы скрыть)
  function dbgShow(msg) {
    var el = document.getElementById("dbg-banner");
    if (!el) {
      el = document.createElement("div");
      el.id = "dbg-banner";
      el.style.cssText = "position:fixed;left:8px;right:8px;top:8px;z-index:99999;background:#93000a;color:#ffdad6;padding:10px 12px;border-radius:12px;font:12px/1.4 monospace;white-space:pre-wrap;word-break:break-all;max-height:40vh;overflow:auto;";
      el.onclick = function () { el.style.display = "none"; };
      document.body.appendChild(el);
    }
    el.style.display = "block";
    el.textContent = msg;
  }
  window.addEventListener("error", function (e) { dbgShow("JS: " + e.message + " (стр. " + e.lineno + ")"); });
  if (!window.tlcgramMlKem) dbgShow("Не загрузился ML-KEM-768. Новые сообщения не будут отправляться, пока постквантовый модуль недоступен. Проверьте подключение к интернету и обновите страницу.");
  var MAX_PHOTO_PIXELS = 12000000;
  var MAX_FILE_BYTES = 10 * 1024 * 1024;
  var SPECIAL_BADGES = {
    "@zekapro509": "@zekapro509 является жопой команды разработчиков tlcgram.",
    "@tlczekapro509": "@tlczekapro509 является тестовым аккаунтом разработчиков tlcgram.",
    "@channeltlcnews": "@channeltlcnews является официальным источником tlcgram."
  };

  var ICONS = {
    settings: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"></circle><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"></path></svg>',
    search: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>',
    pencil: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z"></path></svg>',
    user: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg>',
    users: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M23 21v-2a4 4 0 0 0-3-3.87"></path><path d="M16 3.13a4 4 0 0 1 0 7.75"></path></svg>',
    speaker: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path></svg>',
    back: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"><line x1="19" y1="12" x2="5" y2="12"></line><polyline points="12 19 5 12 12 5"></polyline></svg>',
    trash: '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"></path><path d="M10 11v6"></path><path d="M14 11v6"></path></svg>',
    close: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>',
    camera: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"></path><circle cx="12" cy="13" r="4"></circle></svg>',
    image: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2"></rect><circle cx="8.5" cy="8.5" r="1.5"></circle><polyline points="21 15 16 10 5 21"></polyline></svg>',
    file: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline></svg>',
    clip: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"><path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"></path></svg>',
    userX: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="8" r="4"></circle><path d="M3 21v-1a6 6 0 0 1 6-6h0a6 6 0 0 1 6 6v1"></path><line x1="16" y1="8" x2="22" y2="14"></line><line x1="22" y1="8" x2="16" y2="14"></line></svg>',
    pin: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 17v5"></path><path d="M9 3h6l-1 6 3 3H7l3-3z"></path></svg>',
    send: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="19" x2="12" y2="5"></line><polyline points="5 12 12 5 19 12"></polyline></svg>',
    reply: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><polyline points="9 17 4 12 9 7"></polyline><path d="M20 18v-2a4 4 0 0 0-4-4H4"></path></svg>',
    copy: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>',
    forward: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><polyline points="15 17 20 12 15 7"></polyline><path d="M4 18v-2a4 4 0 0 1 4-4h12"></path></svg>',
    checkCircle: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline></svg>',
    singleCheck: '<svg viewBox="0 0 16 14" width="14" height="12" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polyline points="2.5 7.5 6 11 13.5 3"></polyline></svg>',
    doubleCheck: '<svg viewBox="0 0 20 14" width="17" height="12" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polyline points="1.5 7.5 5 11 12.5 3"></polyline><polyline points="6 7.5 9.5 11 17 3"></polyline></svg>'
  };

  document.querySelectorAll("[data-icon]").forEach(function (el) {
    var k = el.getAttribute("data-icon");
    if (ICONS[k]) el.innerHTML = ICONS[k];
  });

  var $ = function (id) { return document.getElementById(id); };
  var cleanHandle = function (r) { return String(r || "").replace(/^@+/, "").replace(/[^a-zA-Z0-9_]/g, "").toLowerCase(); };
  var cleanSlug = function (r) { return String(r || "").replace(/^@+/, "").replace(/[^a-zA-Z0-9_а-яА-ЯёЁ]/g, ""); };
  var normAt = function (r) { var h = cleanHandle(r); return h ? "@" + h : ""; };
  var isReserved = function (r) { var h = cleanHandle(r); return h.indexOf("channel") === 0 || h.indexOf("group") === 0; };

  function copyTextToClipboard(text) {
    var str = String(text || "");
    if (!str) return;
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(str).catch(function () { fallbackCopyText(str); });
    } else {
      fallbackCopyText(str);
    }
  }

  function fallbackCopyText(str) {
    var ta = document.createElement("textarea");
    ta.value = str;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    ta.style.left = "-9999px";
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand("copy"); } catch (e) {}
    document.body.removeChild(ta);
  }

  function toHex(arr) {
    var s = "";
    for (var i = 0; i < arr.length; i++) s += arr[i].toString(16).padStart(2, "0");
    return s;
  }

  function getServerUrl() {
    var saved = (localStorage.getItem("tlcgram_server") || "").trim().replace(/\/+$/, "");
    // Старые адреса (ngrok, локальные) сбрасываем на PythonAnywhere
    if (!saved || saved.indexOf("ngrok") !== -1 || saved.indexOf("192.168.") !== -1 || saved.indexOf("127.0.0.1") !== -1) {
      localStorage.setItem("tlcgram_server", DEFAULT_SERVER);
      return DEFAULT_SERVER;
    }
    return saved;
  }

  function setServerUrl(u) {
    var c = (u || DEFAULT_SERVER).trim().replace(/\/+$/, "");
    if (!/^https?:\/\//i.test(c)) {
      var isLocal = /^(localhost|127\.|192\.168\.|10\.)/.test(c);
      c = (isLocal ? "http://" : "https://") + c;
    }
    localStorage.setItem("tlcgram_server", c);
    return c;
  }

  function getSavedAccounts() {
    try { return JSON.parse(localStorage.getItem("tlcgram_saved_accounts") || "[]").map(normAt).filter(Boolean); } catch (e) { return []; }
  }

  function getSessionCreds(u) {
    var n = normAt(u);
    if (!n) return null;
    try {
      var obj = JSON.parse(localStorage.getItem("tlcgram_sess_" + n) || "null");
      if (obj && obj.session_id && obj.session_secret) return obj;
    } catch (e) {}
    return null;
  }

  function saveSession(u, sessionId, sessionSecret) {
    var n = normAt(u);
    if (!n) return;
    localStorage.setItem("tlcgram_active_user", n);
    if (sessionId && sessionSecret) {
      localStorage.setItem("tlcgram_sess_" + n, JSON.stringify({ session_id: sessionId, session_secret: sessionSecret }));
    }
    var l = getSavedAccounts();
    if (l.indexOf(n) === -1) { l.push(n); localStorage.setItem("tlcgram_saved_accounts", JSON.stringify(l)); }
  }

  function clearSessionCreds(u) {
    var n = normAt(u);
    if (!n) return;
    localStorage.removeItem("tlcgram_sess_" + n);
    localStorage.removeItem("tlcgram_token_" + n);
  }

  // =========================================================================
  // E2E: ML-KEM-768 (FIPS 203) for new key establishment; X25519 retained for legacy history; HKDF-SHA256 + ChaCha20-Poly1305 (RFC 8439).
  // =========================================================================
  var textEnc = new TextEncoder();
  var textDec = new TextDecoder();

  function randBytes(n) {
    var b = new Uint8Array(n);
    if (window.crypto && crypto.getRandomValues) {
      crypto.getRandomValues(b);
    } else {
      throw new Error("Нет crypto.getRandomValues: ключи создать нельзя");
    }
    return b;
  }

  function toB64(arr) {
    var s = "";
    for (var i = 0; i < arr.length; i += 4096) {
      s += String.fromCharCode.apply(null, arr.subarray(i, i + 4096));
    }
    return btoa(s);
  }

  function fromB64(str) {
    var bin = atob(String(str || ""));
    var out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function concatBytes(a, b) {
    var out = new Uint8Array(a.length + b.length);
    out.set(a, 0);
    out.set(b, a.length);
    return out;
  }

  // SHA-256
  var SHA256_K = new Uint32Array([
    0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,
    0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
    0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,
    0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
    0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,
    0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
    0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,
    0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2
  ]);

  function sha256(msg) {
    var len = msg.length;
    var bitLen = len * 8;
    var padLen = ((len + 8) >> 6) * 64 + 64;
    var buf = new Uint8Array(padLen);
    buf.set(msg);
    buf[len] = 0x80;
    var dv = new DataView(buf.buffer);
    dv.setUint32(padLen - 8, Math.floor(bitLen / 0x100000000), false);
    dv.setUint32(padLen - 4, bitLen >>> 0, false);

    var h0 = 0x6a09e667, h1 = 0xbb67ae85, h2 = 0x3c6ef372, h3 = 0xa54ff53a;
    var h4 = 0x510e527f, h5 = 0x9b05688c, h6 = 0x1f83d9ab, h7 = 0x5be0cd19;
    var w = new Uint32Array(64);
    var rotr = function (x, n) { return (x >>> n) | (x << (32 - n)); };

    for (var off = 0; off < padLen; off += 64) {
      for (var i = 0; i < 16; i++) w[i] = dv.getUint32(off + i * 4, false);
      for (var j = 16; j < 64; j++) {
        var s0 = rotr(w[j - 15], 7) ^ rotr(w[j - 15], 18) ^ (w[j - 15] >>> 3);
        var s1 = rotr(w[j - 2], 17) ^ rotr(w[j - 2], 19) ^ (w[j - 2] >>> 10);
        w[j] = (w[j - 16] + s0 + w[j - 7] + s1) >>> 0;
      }
      var a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
      for (var k = 0; k < 64; k++) {
        var S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
        var ch = (e & f) ^ (~e & g);
        var t1 = (h + S1 + ch + SHA256_K[k] + w[k]) >>> 0;
        var S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
        var maj = (a & b) ^ (a & c) ^ (b & c);
        var t2 = (S0 + maj) >>> 0;
        h = g; g = f; f = e; e = (d + t1) >>> 0;
        d = c; c = b; b = a; a = (t1 + t2) >>> 0;
      }
      h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0;
      h4 = (h4 + e) >>> 0; h5 = (h5 + f) >>> 0; h6 = (h6 + g) >>> 0; h7 = (h7 + h) >>> 0;
    }
    var out = new Uint8Array(32);
    var odv = new DataView(out.buffer);
    [h0, h1, h2, h3, h4, h5, h6, h7].forEach(function (v, idx) { odv.setUint32(idx * 4, v, false); });
    return out;
  }

  function hmacSha256(key, data) {
    var k = key.length > 64 ? sha256(key) : key;
    var ipad = new Uint8Array(64), opad = new Uint8Array(64);
    for (var i = 0; i < 64; i++) {
      var b = i < k.length ? k[i] : 0;
      ipad[i] = b ^ 0x36;
      opad[i] = b ^ 0x5c;
    }
    var inner = new Uint8Array(64 + data.length);
    inner.set(ipad);
    inner.set(data, 64);
    var h1 = sha256(inner);
    var outer = new Uint8Array(96);
    outer.set(opad);
    outer.set(h1, 64);
    return sha256(outer);
  }

  // Защищённый HTTP-транспорт (HMAC-SHA256 подпись каждого запроса + Nonce + Timestamp + BodyHash)
  function api(path, opts) {
    opts = opts || {};
    var method = String(opts.method || "GET").toUpperCase();
    var headers = Object.assign({ "ngrok-skip-browser-warning": "true" }, opts.headers || {});
    var bodyStr = typeof opts.body === "string" ? opts.body : "";
    var creds = getSessionCreds(currentUser);

    if (creds && path !== "/api/ping" && path !== "/") {
      var ts = String(Math.floor(Date.now() / 1000));
      var nonce = toHex(randBytes(16));
      var bodyHash = toHex(sha256(textEnc.encode(bodyStr)));
      var canonical = method + "\n" + path + "\n" + ts + "\n" + nonce + "\n" + bodyHash;
      var sig = toHex(hmacSha256(textEnc.encode(creds.session_secret), textEnc.encode(canonical)));

      headers["X-Session-Id"] = creds.session_id;
      headers["X-Timestamp"] = ts;
      headers["X-Nonce"] = nonce;
      headers["X-Body-Hash"] = bodyHash;
      headers["X-Signature"] = sig;
    }

    var reqOpts = Object.assign({}, opts, { method: method, headers: headers });
    return fetch(serverUrl + path, reqOpts).then(function (r) {
      if (!r.ok && path !== "/api/ping") {
        r.clone().text().then(function (t) {
          dbgShow("Ошибка " + r.status + ": " + method + " " + path + "\n" + t.slice(0, 300) + (r.status === 401 ? "\n(401: проверь время на устройстве и войди заново)" : ""));
        });
      }
      return r.json().catch(function () { return {}; }).then(function (d) {
        if (r.status === 401 && currentUser && path.indexOf("/api/auth/") !== 0) {
          var expiredUser = currentUser;
          localStorage.removeItem("tlcgram_active_user");
          clearSessionCreds(expiredUser);
          showAuthScreen();
          $("login-user").value = cleanHandle(expiredUser);
          $("login-msg").textContent = "Войдите заново для активации защищённой HTTP-сессии";
        }
        return { ok: r.ok, status: r.status, data: d };
      });
    });
  }

  function hkdfSha256(ikm, salt, info, len) {
    var prk = hmacSha256(salt && salt.length ? salt : new Uint8Array(32), ikm);
    var out = new Uint8Array(len);
    var prev = new Uint8Array(0), offset = 0, counter = 1;
    while (offset < len) {
      var inp = new Uint8Array(prev.length + info.length + 1);
      inp.set(prev);
      inp.set(info, prev.length);
      inp[inp.length - 1] = counter++;
      prev = hmacSha256(prk, inp);
      var take = Math.min(32, len - offset);
      out.set(prev.subarray(0, take), offset);
      offset += take;
    }
    return out;
  }

  function pbkdf2Sha256(passwordStr, salt, iterations, dkLen) {
    var pwBytes = textEnc.encode(String(passwordStr || ""));
    var blocks = Math.ceil(dkLen / 32);
    var out = new Uint8Array(blocks * 32);
    for (var b = 1; b <= blocks; b++) {
      var sb = new Uint8Array(salt.length + 4);
      sb.set(salt);
      new DataView(sb.buffer).setUint32(salt.length, b, false);
      var u = hmacSha256(pwBytes, sb);
      var t = new Uint8Array(u);
      for (var i = 1; i < iterations; i++) {
        u = hmacSha256(pwBytes, u);
        for (var j = 0; j < 32; j++) t[j] ^= u[j];
      }
      out.set(t, (b - 1) * 32);
    }
    return out.subarray(0, dkLen);
  }

  // X25519 (RFC 7748)
  var P25519 = (1n << 255n) - 19n;
  function modP(x) { var r = x % P25519; return r >= 0n ? r : r + P25519; }
  function powP(base, exp) {
    var res = 1n, b = modP(base), e = exp;
    while (e > 0n) {
      if (e & 1n) res = (res * b) % P25519;
      b = (b * b) % P25519;
      e >>= 1n;
    }
    return res;
  }
  function bytesToBigIntLE(b) {
    var n = 0n;
    for (var i = b.length - 1; i >= 0; i--) n = (n << 8n) | BigInt(b[i]);
    return n;
  }
  function bigIntToBytesLE(n, len) {
    var out = new Uint8Array(len), x = n;
    for (var i = 0; i < len; i++) { out[i] = Number(x & 0xffn); x >>= 8n; }
    return out;
  }
  function x25519(scalarBytes, uBytes) {
    var kArr = new Uint8Array(scalarBytes);
    kArr[0] &= 248; kArr[31] &= 127; kArr[31] |= 64;
    var uArr = new Uint8Array(uBytes);
    uArr[31] &= 127;
    var k = bytesToBigIntLE(kArr);
    var x1 = modP(bytesToBigIntLE(uArr));
    var x2 = 1n, z2 = 0n, x3 = x1, z3 = 1n, swap = 0n;
    for (var t = 254n; t >= 0n; t--) {
      var kt = (k >> t) & 1n;
      swap ^= kt;
      if (swap) { var tx = x2; x2 = x3; x3 = tx; var tz = z2; z2 = z3; z3 = tz; }
      swap = kt;
      var A = modP(x2 + z2);
      var AA = modP(A * A);
      var B = modP(x2 - z2);
      var BB = modP(B * B);
      var E = modP(AA - BB);
      var C = modP(x3 + z3);
      var D = modP(x3 - z3);
      var DA = modP(D * A);
      var CB = modP(C * B);
      x3 = modP((DA + CB) * (DA + CB));
      z3 = modP(x1 * modP((DA - CB) * (DA - CB)));
      x2 = modP(AA * BB);
      z2 = modP(E * modP(AA + 121665n * E));
    }
    if (swap) { var tx2 = x2; x2 = x3; x3 = tx2; var tz2 = z2; z2 = z3; z3 = tz2; }
    var res = modP(x2 * powP(z2, P25519 - 2n));
    var out = bigIntToBytesLE(res, 32);
    var nonZero = 0;
    for (var i = 0; i < 32; i++) nonZero |= out[i];
    if (!nonZero) throw new Error("Invalid X25519 point");
    return out;
  }
  function x25519PublicKey(privBytes) {
    var base = new Uint8Array(32);
    base[0] = 9;
    return x25519(privBytes, base);
  }
  function generateX25519Keypair() {
    var priv = randBytes(32);
    priv[0] &= 248; priv[31] &= 127; priv[31] |= 64;
    var pub = x25519PublicKey(priv);
    return { priv: priv, pub: pub };
  }

  // ChaCha20-Poly1305 AEAD (RFC 8439)
  function chacha20Block(key, counter, nonce) {
    var s = new Uint32Array(16);
    s[0] = 0x61707865; s[1] = 0x3320646e; s[2] = 0x79622d32; s[3] = 0x6b206574;
    var kdv = new DataView(key.buffer, key.byteOffset, 32);
    for (var i = 0; i < 8; i++) s[4 + i] = kdv.getUint32(i * 4, true);
    s[12] = counter >>> 0;
    var ndv = new DataView(nonce.buffer, nonce.byteOffset, 12);
    for (var j = 0; j < 3; j++) s[13 + j] = ndv.getUint32(j * 4, true);

    var w = new Uint32Array(s);
    var rotl = function (v, n) { return (v << n) | (v >>> (32 - n)); };
    var qr = function (a, b, c, d) {
      w[a] = (w[a] + w[b]) >>> 0; w[d] = rotl(w[d] ^ w[a], 16);
      w[c] = (w[c] + w[d]) >>> 0; w[b] = rotl(w[b] ^ w[c], 12);
      w[a] = (w[a] + w[b]) >>> 0; w[d] = rotl(w[d] ^ w[a], 8);
      w[c] = (w[c] + w[d]) >>> 0; w[b] = rotl(w[b] ^ w[c], 7);
    };
    for (var r = 0; r < 10; r++) {
      qr(0, 4, 8, 12); qr(1, 5, 9, 13); qr(2, 6, 10, 14); qr(3, 7, 11, 15);
      qr(0, 5, 10, 15); qr(1, 6, 11, 12); qr(2, 7, 8, 13); qr(3, 4, 9, 14);
    }
    var out = new Uint8Array(64);
    var odv = new DataView(out.buffer);
    for (var m = 0; m < 16; m++) odv.setUint32(m * 4, (w[m] + s[m]) >>> 0, true);
    return out;
  }

  function chacha20Xor(key, counter, nonce, data) {
    var out = new Uint8Array(data.length);
    for (var off = 0, blk = counter; off < data.length; off += 64, blk++) {
      var ks = chacha20Block(key, blk, nonce);
      var n = Math.min(64, data.length - off);
      for (var i = 0; i < n; i++) out[off + i] = data[off + i] ^ ks[i];
    }
    return out;
  }

  var P1305 = (1n << 130n) - 5n;
  function poly1305Tag(otk, aad, ciphertext) {
    var rArr = new Uint8Array(otk.subarray(0, 16));
    rArr[3] &= 15; rArr[7] &= 15; rArr[11] &= 15; rArr[15] &= 15;
    rArr[4] &= 252; rArr[8] &= 252; rArr[12] &= 252;
    var r = bytesToBigIntLE(rArr);
    var s = bytesToBigIntLE(otk.subarray(16, 32));
    var acc = 0n;

    function procPadded16(buf) {
      for (var off = 0; off < buf.length; off += 16) {
        var chunk = buf.subarray(off, Math.min(off + 16, buf.length));
        if (chunk.length < 16) {
          var padded = new Uint8Array(16);
          padded.set(chunk);
          chunk = padded;
        }
        var n = bytesToBigIntLE(chunk) + (1n << 128n);
        acc = ((acc + n) * r) % P1305;
      }
    }
    procPadded16(aad);
    procPadded16(ciphertext);
    var lens = new Uint8Array(16);
    var ldv = new DataView(lens.buffer);
    ldv.setUint32(0, aad.length >>> 0, true);
    ldv.setUint32(4, Math.floor(aad.length / 0x100000000), true);
    ldv.setUint32(8, ciphertext.length >>> 0, true);
    ldv.setUint32(12, Math.floor(ciphertext.length / 0x100000000), true);
    procPadded16(lens);
    var tag = (acc + s) & ((1n << 128n) - 1n);
    return bigIntToBytesLE(tag, 16);
  }

  function aeadEncrypt(key, nonce, plaintext, aad) {
    var otk = chacha20Block(key, 0, nonce).subarray(0, 32);
    var ct = chacha20Xor(key, 1, nonce, plaintext);
    var tag = poly1305Tag(otk, aad, ct);
    var out = new Uint8Array(ct.length + 16);
    out.set(ct);
    out.set(tag, ct.length);
    return out;
  }

  function aeadDecrypt(key, nonce, sealed, aad) {
    if (sealed.length < 16) throw new Error("Ciphertext too short");
    var ct = sealed.subarray(0, sealed.length - 16);
    var tag = sealed.subarray(sealed.length - 16);
    var otk = chacha20Block(key, 0, nonce).subarray(0, 32);
    var expTag = poly1305Tag(otk, aad, ct);
    var diff = 0;
    for (var i = 0; i < 16; i++) diff |= tag[i] ^ expTag[i];
    if (diff !== 0) throw new Error("AEAD tag mismatch");
    return chacha20Xor(key, 1, nonce, ct);
  }

  function poly1305TagV4(otk, aad, ciphertext) {
    return poly1305Tag(otk, aad, ciphertext);
  }
  function aeadEncryptPQ(key, nonce, plaintext, aad) {
    var otk = chacha20Block(key, 0, nonce).subarray(0, 32);
    var ct = chacha20Xor(key, 1, nonce, plaintext);
    var tag = poly1305TagV4(otk, aad, ct);
    var out = new Uint8Array(ct.length + 16);
    out.set(ct); out.set(tag, ct.length);
    return out;
  }
  function aeadDecryptPQ(key, nonce, sealed, aad) {
    if (sealed.length < 16) throw new Error("Ciphertext too short");
    var ct = sealed.subarray(0, sealed.length - 16);
    var tag = sealed.subarray(sealed.length - 16);
    var otk = chacha20Block(key, 0, nonce).subarray(0, 32);
    var expected = poly1305TagV4(otk, aad, ct);
    var diff = 0;
    for (var i = 0; i < 16; i++) diff |= tag[i] ^ expected[i];
    if (diff) throw new Error("AEAD tag mismatch");
    return chacha20Xor(key, 1, nonce, ct);
  }

  // Управление ключами пользователя и комнат
  var myPrivKey = null;
  var myPubKey = null;
  var myPqPrivKey = null;
  var myPqPubKey = null;
  var peerPqPubKeys = {};
  var mlKem = window.tlcgramMlKem || null;
  var peerPubKeys = {};
  var roomKeysCache = {};

  function saveLocalPrivKey(username, privBytes) {
    var u = normAt(username);
    if (!u || !privBytes) return;
    localStorage.setItem("tlcgram_privkey_" + u, toB64(privBytes));
  }

  function loadLocalPrivKey(username) {
    var u = normAt(username);
    var b64 = u ? localStorage.getItem("tlcgram_privkey_" + u) : "";
    if (!b64) return null;
    try {
      var arr = fromB64(b64);
      return arr.length === 32 ? arr : null;
    } catch (e) {
      return null;
    }
  }

  function saveLocalPqPrivKey(username, privBytes) {
    var u = normAt(username);
    if (u && privBytes) localStorage.setItem("tlcgram_pq_privkey_" + u, toB64(privBytes));
  }
  function loadLocalPqPrivKey(username) {
    try { var b = localStorage.getItem("tlcgram_pq_privkey_" + normAt(username)) || ""; return b ? fromB64(b) : null; }
    catch (e) { return null; }
  }
  function cachePeerPqPubKey(handle, keyB64) {
    var h = normAt(handle);
    if (h && keyB64) { peerPqPubKeys[h] = keyB64; try { localStorage.setItem("tlcgram_pq_pub_" + h, keyB64); } catch (e) {} }
  }
  function getPeerPqPubKeyBytes(handle) {
    var h = normAt(handle);
    if (h === currentUser && myPqPubKey) return myPqPubKey;
    var b = peerPqPubKeys[h] || localStorage.getItem("tlcgram_pq_pub_" + h) || "";
    try { var a = b ? fromB64(b) : null; return a && a.length === 1184 ? a : null; } catch (e) { return null; }
  }
  function buildEncryptedPqKeyBundle(password) {
    if (!mlKem) throw new Error("Не загрузилась библиотека ML-KEM-768. Обновите страницу при подключённом интернете.");
    var kp = mlKem.keygen();
    var salt = randBytes(16), iv = randBytes(12);
    var kek = pbkdf2Sha256(password, salt, 310000, 32);
    var sealed = aeadEncryptPQ(kek, iv, kp.secretKey, textEnc.encode("tlcgram-mlkem768-private-v1"));
    return { priv: kp.secretKey, pub: kp.publicKey, pq_pub_key: toB64(kp.publicKey), pq_enc_priv_key: toB64(sealed), pq_key_salt: toB64(salt), pq_key_iv: toB64(iv) };
  }
  function unlockOrProvisionPqKeys(username, password, serverData) {
    if (!mlKem) return Promise.reject(new Error("ML-KEM-768 недоступен; отправка новых сообщений заблокирована."));
    var u = normAt(username);
    if (serverData && serverData.pq_pub_key && serverData.pq_enc_priv_key && serverData.pq_key_salt && serverData.pq_key_iv && password) {
      var kek = pbkdf2Sha256(password, fromB64(serverData.pq_key_salt), 310000, 32);
      myPqPrivKey = aeadDecryptPQ(kek, fromB64(serverData.pq_key_iv), fromB64(serverData.pq_enc_priv_key), textEnc.encode("tlcgram-mlkem768-private-v1"));
      myPqPubKey = mlKem.getPublicKey(myPqPrivKey);
      saveLocalPqPrivKey(u, myPqPrivKey);
      return Promise.resolve();
    }
    var local = loadLocalPqPrivKey(u);
    if (local) { myPqPrivKey = local; myPqPubKey = mlKem.getPublicKey(local); }
    if (myPqPrivKey && serverData && serverData.pq_pub_key) return Promise.resolve();
    if (!password) return Promise.reject(new Error("Для создания постквантового ключа требуется пароль."));
    var bundle = buildEncryptedPqKeyBundle(password);
    myPqPrivKey = bundle.priv; myPqPubKey = bundle.pub; saveLocalPqPrivKey(u, bundle.priv);
    return api("/api/auth/keys", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ pq_pub_key: bundle.pq_pub_key, pq_enc_priv_key: bundle.pq_enc_priv_key, pq_key_salt: bundle.pq_key_salt, pq_key_iv: bundle.pq_key_iv }) }).then(function (r) {
      if (!r.ok) throw new Error(r.data.error || "Не удалось сохранить ML-KEM ключ");
    });
  }

  function buildEncryptedKeyBundle(password) {
    var kp = generateX25519Keypair();
    var salt = randBytes(16);
    var iv = randBytes(12);
    var kek = pbkdf2Sha256(password, salt, 100000, 32);
    var sealedPriv = aeadEncrypt(kek, iv, kp.priv, textEnc.encode("tlcgram-privkey-v2"));
    return {
      priv: kp.priv,
      pub: kp.pub,
      pub_key: toB64(kp.pub),
      enc_priv_key: toB64(sealedPriv),
      key_salt: toB64(salt),
      key_iv: toB64(iv)
    };
  }

  function unlockOrProvisionUserKeys(username, password, serverData) {
    var u = normAt(username);
    if (serverData && serverData.pub_key && serverData.enc_priv_key && serverData.key_salt && serverData.key_iv && password) {
      var kek = pbkdf2Sha256(password, fromB64(serverData.key_salt), 100000, 32);
      var priv = aeadDecrypt(kek, fromB64(serverData.key_iv), fromB64(serverData.enc_priv_key), textEnc.encode("tlcgram-privkey-v2"));
      myPrivKey = priv;
      myPubKey = x25519PublicKey(priv);
      saveLocalPrivKey(u, priv);
      return Promise.resolve();
    }
    var localPriv = loadLocalPrivKey(u);
    if (localPriv && serverData && serverData.pub_key) {
      myPrivKey = localPriv;
      myPubKey = x25519PublicKey(localPriv);
      return Promise.resolve();
    }
    if (password) {
      var bundle = buildEncryptedKeyBundle(password);
      myPrivKey = bundle.priv;
      myPubKey = bundle.pub;
      saveLocalPrivKey(u, bundle.priv);
      return api("/api/auth/keys", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pub_key: bundle.pub_key,
          enc_priv_key: bundle.enc_priv_key,
          key_salt: bundle.key_salt,
          key_iv: bundle.key_iv
        })
      });
    }
    return Promise.resolve();
  }

  function cachePeerPubKey(peerHandle, pubKeyB64) {
    var h = normAt(peerHandle);
    if (h && pubKeyB64) {
      peerPubKeys[h] = pubKeyB64;
      try { localStorage.setItem("tlcgram_pub_" + h, pubKeyB64); } catch (e) {}
    }
  }

  function getPeerPubKeyBytes(peerHandle) {
    var h = normAt(peerHandle);
    if (!h) return null;
    if (h === currentUser && myPubKey) return myPubKey;
    var b64 = peerPubKeys[h] || localStorage.getItem("tlcgram_pub_" + h) || "";
    if (!b64) return null;
    try {
      var arr = fromB64(b64);
      return arr.length === 32 ? arr : null;
    } catch (e) {
      return null;
    }
  }

  function wrapRoomKeyForRecipient(roomKeyBytes, recipientPubBytes) {
    var eph = generateX25519Keypair();
    var iv = randBytes(12);
    var shared = x25519(eph.priv, recipientPubBytes);
    var wrapKey = hkdfSha256(shared, iv, textEnc.encode("tlcgram-roomkey-wrap-v2"), 32);
    var sealed = aeadEncrypt(wrapKey, iv, roomKeyBytes, eph.pub);
    return JSON.stringify({ v: 2, epk: toB64(eph.pub), iv: toB64(iv), data: toB64(sealed) });
  }

  function wrapRoomKeyForPqRecipient(roomKeyBytes, recipientPubBytes) {
    if (!mlKem || !myPqPrivKey || !recipientPubBytes || recipientPubBytes.length !== 1184) throw new Error("Нет ML-KEM ключа участника");
    var enc = mlKem.encapsulate(recipientPubBytes);
    var iv = randBytes(12);
    var wrapKey = hkdfSha256(enc.sharedSecret, iv, textEnc.encode("tlcgram-roomkey-wrap-mlkem768-v1"), 32);
    var sealed = aeadEncryptPQ(wrapKey, iv, roomKeyBytes, enc.cipherText);
    return JSON.stringify({ v: 3, kem: toB64(enc.cipherText), iv: toB64(iv), data: toB64(sealed) });
  }

  function unwrapRoomKey(wrappedStr) {
    if (!wrappedStr) return null;
    try {
      var obj = typeof wrappedStr === "string" ? JSON.parse(wrappedStr) : wrappedStr;
      var iv = fromB64(obj.iv);
      var sealed = fromB64(obj.data);
      var rk;
      if (obj.v === 3) {
        if (!mlKem || !myPqPrivKey) return null;
        var kemCt = fromB64(obj.kem);
        var pqShared = mlKem.decapsulate(kemCt, myPqPrivKey);
        var pqWrapKey = hkdfSha256(pqShared, iv, textEnc.encode("tlcgram-roomkey-wrap-mlkem768-v1"), 32);
        rk = aeadDecryptPQ(pqWrapKey, iv, sealed, kemCt);
      } else {
        if (!myPrivKey) return null;
        var epk = fromB64(obj.epk);
        var shared = x25519(myPrivKey, epk);
        var wrapKey = hkdfSha256(shared, iv, textEnc.encode("tlcgram-roomkey-wrap-v2"), 32);
        rk = aeadDecrypt(wrapKey, iv, sealed, epk);
      }
      return rk.length === 32 ? rk : null;
    } catch (e) {
      return null;
    }
  }

  function getRoomKey(roomId) {
    if (!roomId) return null;
    if (roomKeysCache[roomId]) return roomKeysCache[roomId];
    var chatObj = (activeChat && activeChat.room_id === roomId) ? activeChat : chats.find(function (c) { return c.room_id === roomId; });
    if (chatObj && chatObj.enc_room_key) {
      var rk = unwrapRoomKey(chatObj.enc_room_key);
      if (rk) {
        roomKeysCache[roomId] = rk;
        try { localStorage.setItem("tlcgram_rk_" + currentUser + "_" + roomId, toB64(rk)); } catch (e) {}
        return rk;
      }
    }
    var saved = localStorage.getItem("tlcgram_rk_" + currentUser + "_" + roomId);
    if (saved) {
      try {
        var arr = fromB64(saved);
        if (arr.length === 32) {
          roomKeysCache[roomId] = arr;
          return arr;
        }
      } catch (e) {}
    }
    return null;
  }

  function distributePendingCommunityKeys(roomId, pendingMembers) {
    if (!roomId || !Array.isArray(pendingMembers) || !pendingMembers.length) return;
    var rk = getRoomKey(roomId);
    if (!rk) return;
    var keysPayload = {};
    var count = 0;
    pendingMembers.forEach(function (m) {
      if (m && m.username && m.pq_pub_key) {
        try {
          var pubBytes = fromB64(m.pq_pub_key);
          if (pubBytes.length === 1184) {
            keysPayload[m.username] = wrapRoomKeyForPqRecipient(rk, pubBytes);
            count++;
          }
        } catch (e) {}
      }
    });
    if (count > 0) {
      api("/api/communities/keys", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ room_id: roomId, keys: keysPayload })
      });
    }
  }

  function deriveLegacyKey(roomId) {
    var seed = "tlcgram_key::" + String(roomId || ""), h = new Uint8Array(32), acc = 0x811c9dc5;
    for (var i = 0; i < seed.length; i++) acc = Math.imul(acc ^ seed.charCodeAt(i), 0x01000193) >>> 0;
    for (var j = 0; j < 32; j++) { acc = Math.imul(acc ^ ((j * 2654435761) >>> 0), 1664525) + 1013904223; h[j] = (acc >>> 24) & 0xff; }
    return h;
  }

  function encryptMsg(obj, roomId) {
    if (!mlKem || !myPqPrivKey || !myPqPubKey) throw new Error("Постквантовый ключ ML-KEM-768 не разблокирован");
    var targetChat = (activeChat && activeChat.room_id === roomId) ? activeChat : chats.find(function (c) { return c.room_id === roomId; });
    var isCommunity = String(roomId || "").indexOf("comm_") === 0 || (targetChat && targetChat.kind !== "dm");
    var iv = randBytes(12);
    var plain = textEnc.encode(JSON.stringify(obj));

    if (isCommunity) {
      var rk = getRoomKey(roomId);
      if (!rk) throw new Error("Отсутствует ключ комнаты");
      var aadComm = textEnc.encode("v2|comm|" + roomId + "|" + currentUser);
      var sealedComm = aeadEncryptPQ(rk, iv, plain, aadComm);
      return { v: 4, t: "comm", sender: currentUser, iv: toB64(iv), data: toB64(sealedComm) };
    }

    var peerHandle = targetChat ? targetChat.peer : "";
    if (!peerHandle && String(roomId || "").indexOf("dm_") === 0) {
      var parts = String(roomId).slice(3).split("_@");
      if (parts.length === 2) {
        var u1 = normAt(parts[0]), u2 = normAt("@" + parts[1]);
        peerHandle = (u1 === currentUser) ? u2 : u1;
      }
    }
    var pqPeerPub = getPeerPqPubKeyBytes(peerHandle);
    if (!pqPeerPub) throw new Error("У собеседника " + peerHandle + " ещё не активирован постквантовый ключ. Попросите его перезайти в аккаунт.");
    var aad = textEnc.encode("v4|dm|" + roomId + "|" + currentUser);
    var saltR = randBytes(16), ivR = randBytes(12);
    var encR = mlKem.encapsulate(pqPeerPub);
    var keyR = hkdfSha256(encR.sharedSecret, saltR, textEnc.encode("tlcgram-dm-msg-v4|" + roomId), 32);
    var dataR = aeadEncryptPQ(keyR, ivR, plain, aad);
    var saltS = randBytes(16), ivS = randBytes(12);
    var encS = mlKem.encapsulate(myPqPubKey);
    var keyS = hkdfSha256(encS.sharedSecret, saltS, textEnc.encode("tlcgram-dm-msg-v4|" + roomId), 32);
    var dataS = aeadEncryptPQ(keyS, ivS, plain, aad);
    return { v: 4, t: "dm", sender: currentUser, kem: toB64(encR.cipherText), salt: toB64(saltR), iv: toB64(ivR), data: toB64(dataR), skem: toB64(encS.cipherText), ssalt: toB64(saltS), siv: toB64(ivS), sdata: toB64(dataS) };
  }

  function decryptMsg(p, roomId) {
    if (!p || typeof p !== "object") throw new Error("Invalid payload");
    if (p.v === 1) {
      var lkey = deriveLegacyKey(roomId);
      var liv = fromB64(p.iv), lcipher = fromB64(p.data);
      var lplain = lcipher.map(function (b, k) { return b ^ lkey[k % 32] ^ liv[k % 16]; });
      return JSON.parse(textDec.decode(lplain));
    }
    if (p.v === 4) {
      if (p.t === "comm") {
        var crk = getRoomKey(roomId);
        if (!crk) return { sender: p.sender || "", text: "Ожидание ключа шифрования...", time: "", _pendingKey: true };
        var cplain = aeadDecryptPQ(crk, fromB64(p.iv), fromB64(p.data), textEnc.encode("v2|comm|" + roomId + "|" + String(p.sender || "")));
        var cobj = JSON.parse(textDec.decode(cplain)); cobj.sender = p.sender || cobj.sender; return cobj;
      }
      if (!mlKem || !myPqPrivKey) throw new Error("Постквантовый ключ не разблокирован");
      var mine = p.sender === currentUser;
      var kemCipher = fromB64(mine ? p.skem : p.kem);
      var kemShared = mlKem.decapsulate(kemCipher, myPqPrivKey);
      var kemSalt = fromB64(mine ? p.ssalt : p.salt);
      var kemKey = hkdfSha256(kemShared, kemSalt, textEnc.encode("tlcgram-dm-msg-v4|" + roomId), 32);
      var kemPlain = aeadDecryptPQ(kemKey, fromB64(mine ? p.siv : p.iv), fromB64(mine ? p.sdata : p.data), textEnc.encode("v4|dm|" + roomId + "|" + String(p.sender || "")));
      var kemObj = JSON.parse(textDec.decode(kemPlain)); kemObj.sender = p.sender || kemObj.sender; return kemObj;
    }
    if ((p.v !== 2 && p.v !== 3) || !myPrivKey) throw new Error("Unsupported version or locked key");

    var iv = fromB64(p.iv);
    var sealed = fromB64(p.data);

    if (p.t === "comm") {
      var rk = getRoomKey(roomId);
      if (!rk) {
        return { sender: p.sender || "", text: "Ожидание ключа шифрования...", time: "", _pendingKey: true };
      }
      var aadComm = textEnc.encode("v2|comm|" + roomId + "|" + String(p.sender || ""));
      var plainComm = aeadDecrypt(rk, iv, sealed, aadComm);
      var objComm = JSON.parse(textDec.decode(plainComm));
      objComm.sender = p.sender || objComm.sender;
      return objComm;
    }

    var targetChat = (activeChat && activeChat.room_id === roomId) ? activeChat : chats.find(function (c) { return c.room_id === roomId; });
    var peerHandle = (p.sender === currentUser) ? (targetChat ? targetChat.peer : "") : p.sender;
    if (!peerHandle && String(roomId || "").indexOf("dm_") === 0) {
      var parts = String(roomId).slice(3).split("_@");
      if (parts.length === 2) {
        var u1 = normAt(parts[0]), u2 = normAt("@" + parts[1]);
        peerHandle = (u1 === currentUser) ? u2 : u1;
      }
    }
    var peerPub = getPeerPubKeyBytes(peerHandle);
    if (!peerPub) throw new Error("Нет публичного ключа собеседника");

    if (p.v === 3) {
      var isMine3 = p.sender === currentUser;
      var ss3 = x25519(myPrivKey, fromB64(isMine3 ? p.sepk : p.epk));
      var key3 = hkdfSha256(ss3, fromB64(isMine3 ? p.ssalt : p.salt), textEnc.encode("tlcgram-dm-msg-v3|" + roomId), 32);
      var plain3 = aeadDecrypt(key3, fromB64(isMine3 ? p.siv : p.iv), fromB64(isMine3 ? p.sdata : p.data),
        textEnc.encode("v3|dm|" + roomId + "|" + String(p.sender || "")));
      var obj3 = JSON.parse(textDec.decode(plain3));
      obj3.sender = p.sender || obj3.sender;
      return obj3;
    }

    var salt = fromB64(p.salt);
    var staticShared = x25519(myPrivKey, peerPub);
    var ephShared;
    if (p.sender === currentUser) {
      var ephPriv = hkdfSha256(myPrivKey, salt, textEnc.encode("tlcgram-eph-v2"), 32);
      ephPriv[0] &= 248; ephPriv[31] &= 127; ephPriv[31] |= 64;
      ephShared = x25519(ephPriv, peerPub);
    } else {
      ephShared = x25519(myPrivKey, fromB64(p.epk));
    }

    var msgKey = hkdfSha256(concatBytes(staticShared, ephShared), salt, textEnc.encode("tlcgram-dm-msg-v2|" + roomId), 32);
    var aadDm = textEnc.encode("v2|dm|" + roomId + "|" + String(p.sender || ""));
    var plainDm = aeadDecrypt(msgKey, iv, sealed, aadDm);
    var objDm = JSON.parse(textDec.decode(plainDm));
    objDm.sender = p.sender || objDm.sender;
    return objDm;
  }

  function formatLastSeen(ms, nowMs) {
    var ts = Number(ms || 0);
    if (!ts) return "не в сети";
    if (Number(nowMs || Date.now()) - ts < 15000) return "в сети";
    var d = new Date(ts), n = new Date(nowMs || Date.now());
    var t = String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
    if (d.toDateString() === n.toDateString()) return "был(а) в сети в " + t;
    return "был(а) в сети " + String(d.getDate()).padStart(2, "0") + "." + String(d.getMonth() + 1).padStart(2, "0") + " в " + t;
  }

  function formatMembersCount(n, kind) {
    n = Number(n || 0);
    var w = kind === "channel" ? ["подписчик", "подписчика", "подписчиков"] : ["участник", "участника", "участников"];
    var idx = (n % 10 === 1 && n % 100 !== 11) ? 0 : ([2, 3, 4].indexOf(n % 10) !== -1 && [12, 13, 14].indexOf(n % 100) === -1) ? 1 : 2;
    return n + " " + w[idx];
  }

  function formatSize(b) {
    b = Number(b || 0);
    return b < 1024 ? b + " Б" : b < 1048576 ? (b / 1024).toFixed(1) + " КБ" : (b / 1048576).toFixed(2) + " МБ";
  }

  // Состояние
  var currentUser = "", myAvatar = "", myBio = "", serverUrl = getServerUrl();
  var chats = [], activeChat = null, lastId = 0, lastUpdatedSync = 0, peerReadUpTo = 0;
  var roomMessagesMap = {}, pendingFile = null, replyTarget = null, editTarget = null;
  var contextTargetMsg = null, forwardTargetMsg = null, chatToDeleteTarget = null;
  var creatingCommunityKind = "group", cropTargetMode = "profile", sending = false, polling = false, loopTimer = null;
  var closeRoomTimer = null;

  // ==========================================
  // ИЕРАРХИЧЕСКАЯ НАВИГАЦИЯ (КНОПКА «НАЗАД» НА ANDROID / ПК / В БРАУЗЕРЕ)
  // ==========================================
  var navStack = [];
  var ignorePopCount = 0;

  try { history.replaceState({ tlcDepth: 0 }, ""); } catch (e) {}

  function pushNav(layer) {
    navStack.push(layer);
    try { history.pushState({ tlcDepth: navStack.length }, ""); } catch (e) {}
  }

  function syncHistoryBack(steps) {
    if (!steps || steps <= 0) return;
    ignorePopCount += steps;
    try { history.go(-steps); } catch (e) { ignorePopCount = Math.max(0, ignorePopCount - steps); }
  }

  function hasNavLayer(type, id) {
    return navStack.some(function (item) {
      return item.type === type && (!id || item.id === id);
    });
  }

  function removeNavLayer(type, id) {
    for (var i = navStack.length - 1; i >= 0; i--) {
      if (navStack[i].type === type && (!id || navStack[i].id === id)) {
        navStack.splice(i, 1);
        syncHistoryBack(1);
        return true;
      }
    }
    return false;
  }

  function closeRoomUI() {
    var roomEl = $("chat-room");
    activeChat = null;
    if (closeRoomTimer) { clearTimeout(closeRoomTimer); closeRoomTimer = null; }
    if (roomEl.classList.contains("hidden")) {
      $("main-app").classList.remove("in-room");
      $("chat-placeholder").classList.remove("hidden");
      renderChats();
      return;
    }
    roomEl.classList.add("closing");
    renderChats();
    closeRoomTimer = setTimeout(function () {
      closeRoomTimer = null;
      roomEl.classList.remove("closing");
      roomEl.classList.add("hidden");
      $("main-app").classList.remove("in-room");
      $("chat-placeholder").classList.remove("hidden");
    }, 200);
  }

  function applyCloseLayerUI(layer) {
    if (!layer) return;
    if (layer.type === "menu") {
      var m = $(layer.id);
      if (m) m.classList.remove("open");
    } else if (layer.type === "ctx") {
      $("msg-context-backdrop").classList.remove("open");
    } else if (layer.type === "modal") {
      var bd = $(layer.id);
      if (bd) {
        if (bd === $("modal-photo")) resetPhotoTransform();
        bd.classList.remove("open");
      }
    } else if (layer.type === "room") {
      closeRoomUI();
    }
  }

  function goBackOneStep() {
    if (navStack.length === 0) return false;
    var top = navStack.pop();
    applyCloseLayerUI(top);
    syncHistoryBack(1);
    return true;
  }

  window.addEventListener("popstate", function () {
    if (ignorePopCount > 0) { ignorePopCount--; return; }
    if (navStack.length > 0) {
      var top = navStack.pop();
      applyCloseLayerUI(top);
    }
  });

  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && navStack.length > 0) {
      e.preventDefault();
      goBackOneStep();
    }
  });

  function openModal(el) {
    if (!el) return;
    if (!el.classList.contains("open")) {
      el.classList.add("open");
      pushNav({ type: "modal", id: el.id });
    }
  }

  function closeModal(el) {
    if (!el) return;
    if (el.classList.contains("open")) {
      if (el === $("modal-photo")) resetPhotoTransform();
      el.classList.remove("open");
      removeNavLayer("modal", el.id);
    }
  }

  function replaceModalWithRoom(modalEl, chat) {
    if (modalEl && modalEl.classList.contains("open")) {
      modalEl.classList.remove("open");
      var top = navStack[navStack.length - 1];
      if (top && top.type === "modal" && top.id === modalEl.id) {
        if (hasNavLayer("room")) {
          navStack.pop();
          syncHistoryBack(1);
        } else {
          navStack[navStack.length - 1] = { type: "room" };
        }
      }
    }
    openRoom(chat);
  }

  function openMenu(id) {
    var el = $(id);
    if (!el || el.classList.contains("open")) return;
    el.classList.add("open");
    pushNav({ type: "menu", id: id });
  }

  function closeMenu(id) {
    var el = $(id);
    if (!el || !el.classList.contains("open")) return;
    el.classList.remove("open");
    removeNavLayer("menu", id);
  }

  function openCtxMenu(clientX, clientY) {
    var bd = $("msg-context-backdrop");
    var menu = $("msg-context-menu");
    if (!bd.classList.contains("open")) {
      bd.classList.add("open");
      pushNav({ type: "ctx" });
    }
    var menuW = menu.offsetWidth || 220;
    var menuH = menu.offsetHeight || 220;
    var x = typeof clientX === "number" ? clientX : Math.round(window.innerWidth / 2 + menuW / 2);
    var y = typeof clientY === "number" ? clientY : Math.round(window.innerHeight / 2 + menuH / 2);

    var left = Math.max(8, Math.min(x - menuW, window.innerWidth - menuW - 8));
    var top = Math.max(8, Math.min(y - menuH, window.innerHeight - menuH - 8));

    menu.style.left = left + "px";
    menu.style.top = top + "px";
  }

  function closeCtxMenu() {
    var el = $("msg-context-backdrop");
    if (!el.classList.contains("open") || el.classList.contains("closing")) return;
    el.classList.add("closing");
    removeNavLayer("ctx");
    setTimeout(function () { el.classList.remove("open", "closing"); }, 160);
  }

  function closeAllModals() {
    resetPhotoTransform();
    $("msg-context-backdrop").classList.remove("open");
    $("fab-menu").classList.remove("open");
    $("attach-menu").classList.remove("open");
    document.querySelectorAll(".m3-backdrop").forEach(function (el) { el.classList.remove("open"); });
    if (navStack.length > 0) {
      var steps = navStack.length;
      navStack = [];
      syncHistoryBack(steps);
    }
  }

  function renderAvatar(el, label, url) {
    if (!el) return;
    el.innerHTML = "";
    if (url) {
      var img = document.createElement("img"); img.src = url; el.appendChild(img);
    } else {
      el.textContent = String(label || "").replace(/^@(channel|group)/i, "").replace(/^@/, "").slice(0, 2) || "@";
    }
  }

  function renderHandle(container, username, title) {
    if (!container) return;
    container.innerHTML = "";
    var wrap = document.createElement("span"); wrap.className = "handle-wrap";
    var txt = document.createElement("span"); txt.className = "handle-text"; txt.textContent = title || username;
    wrap.appendChild(txt);
    var normalizedKey = String(username || "").toLowerCase();
    if (SPECIAL_BADGES[normalizedKey]) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "verified-badge";
      btn.innerHTML = ICONS.checkCircle;
      btn.onclick = function (e) {
        e.preventDefault();
        e.stopPropagation();
        $("badge-modal-user").textContent = username;
        $("badge-modal-text").textContent = SPECIAL_BADGES[normalizedKey];
        openModal($("modal-badge"));
      };
      wrap.appendChild(btn);
    }
    container.appendChild(wrap);
  }

  // ==========================================
  // 1. ПОИСК (ЛУПА)
  // ==========================================
  var searchTimer = null;
  $("btn-fab-search").onclick = function () {
    closeMenu("fab-menu");
    $("global-search-input").value = "";
    $("global-search-results").innerHTML = "";
    openModal($("modal-search"));
    $("global-search-input").focus();
  };

  $("global-search-input").oninput = function () {
    clearTimeout(searchTimer);
    var q = $("global-search-input").value.trim();
    if (!q) { $("global-search-results").innerHTML = ""; return; }
    searchTimer = setTimeout(function () { runGlobalSearch(q); }, 200);
  };

  function runGlobalSearch(q) {
    if (!q) return;
    api("/api/search?q=" + encodeURIComponent(q) + "&me=" + encodeURIComponent(currentUser)).then(function (res) {
      var list = $("global-search-results");
      list.innerHTML = "";
      var existingPeers = {};
      chats.forEach(function (c) { existingPeers[c.peer.toLowerCase()] = true; });

      var items = ((res.ok && res.data.results) || []).filter(function (item) {
        if (item.kind === "dm") { if (item.pub_key) cachePeerPubKey(item.handle, item.pub_key); if (item.pq_pub_key) cachePeerPqPubKey(item.handle, item.pq_pub_key); }
        return !existingPeers[item.handle.toLowerCase()];
      });

      if (!items.length) {
        list.innerHTML = '<div class="empty-chats">Ничего не найдено</div>';
        return;
      }

      items.forEach(function (item) {
        var row = document.createElement("div"); row.className = "chat-row";
        var av = document.createElement("div"); av.className = "m3-avatar";
        renderAvatar(av, item.title || item.handle, item.avatar);

        var box = document.createElement("div"); box.className = "chat-row-text";
        var name = document.createElement("div"); name.className = "chat-row-name";
        renderHandle(name, item.handle, item.title || item.handle);

        if (item.kind !== "dm") {
          var pill = document.createElement("span"); pill.className = "kind-pill";
          pill.textContent = item.kind === "channel" ? "Канал" : "Группа";
          name.appendChild(pill);
        }

        var sub = document.createElement("div"); sub.className = "chat-row-sub";
        sub.textContent = item.bio ? (item.handle + " • " + item.bio) : (item.kind === "dm" ? "Пользователь" : item.handle + " • " + formatMembersCount(item.members_count, item.kind));

        box.appendChild(name); box.appendChild(sub);
        row.appendChild(av); row.appendChild(box);

        row.onclick = function () {
          api("/api/chats", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ me: currentUser, peer: item.handle, preview: true })
          }).then(function (r) {
            if (r.ok && r.data.chat) {
              if (r.data.chat.peer_pub_key) cachePeerPubKey(r.data.chat.peer, r.data.chat.peer_pub_key);
              if (r.data.chat.peer_pq_pub_key) cachePeerPqPubKey(r.data.chat.peer, r.data.chat.peer_pq_pub_key);
              if (r.data.chat.kind === "dm") syncChats();
              replaceModalWithRoom($("modal-search"), r.data.chat);
            }
          });
        };
        list.appendChild(row);
      });
    });
  }

  // ==========================================
  // 2. ПРОФИЛЬ ПО КЛИКУ НА ЮЗЕРНЕЙМ / ШАПКУ
  // ==========================================
  var memberMenuEl = null;
  var memberMenuRow = null;
  function closeMemberMenu() {
    if (memberMenuRow) { memberMenuRow.classList.remove("menu-open"); memberMenuRow = null; }
    if (!memberMenuEl) return;
    var el = memberMenuEl;
    memberMenuEl = null;
    if (chatsRenderPending) setTimeout(function () { if (!memberMenuEl) renderChats(); }, 180);
    el.classList.add("closing");
    setTimeout(function () { el.remove(); }, 160);
  }
  document.addEventListener("click", closeMemberMenu);

  function writeToMember(username) {
    api("/api/chats", { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ me: currentUser, peer: username, preview: false }) }).then(function (res) {
      if (!res.ok || !res.data || !res.data.chat) return;
      closeAllModals();
      openRoom(res.data.chat);
    });
  }

  function kickMember(username) {
    if (!activeChat) return;
    api("/api/communities/kick", { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ room_id: activeChat.room_id, username: username }) }).then(function (res) {
      if (res.ok) openRoomInfoModal();
    });
  }

  function openMemberMenu(x, y, username, canKick) {
    closeMemberMenu();
    var m = document.createElement("div");
    m.className = "member-menu";
    var bWrite = document.createElement("button");
    bWrite.type = "button";
    bWrite.innerHTML = '<span class="mi">' + ICONS.pencil + '</span><span>Написать</span>';
    bWrite.onclick = function (e) { e.stopPropagation(); closeMemberMenu(); writeToMember(username); };
    m.appendChild(bWrite);
    if (canKick) {
      var bKick = document.createElement("button");
      bKick.type = "button";
      bKick.className = "danger";
      bKick.innerHTML = '<span class="mi">' + ICONS.userX + '</span><span>Выгнать</span>';
      bKick.onclick = function (e) { e.stopPropagation(); closeMemberMenu(); kickMember(username); };
      m.appendChild(bKick);
    }
    m.addEventListener("click", function (e) { e.stopPropagation(); });
    document.body.appendChild(m);
    var mw = m.offsetWidth, mh = m.offsetHeight;
    m.style.left = Math.max(8, x - mw) + "px";
    m.style.top = Math.max(8, y - mh) + "px";
    memberMenuEl = m;
  }

  function openRoomInfoModal() {
    if (!activeChat) return;
    var kind = activeChat.kind || "dm";
    var displayName = activeChat.title || activeChat.peer;

    $("info-modal-kind").textContent = isFavorites(activeChat) ? "Информация" : (kind === "channel" ? "Профиль канала" : kind === "group" ? "Профиль группы" : "Профиль пользователя");
    applyChatAvatar($("info-avatar-preview"), activeChat);
    if (isFavorites(activeChat)) $("info-title-text").textContent = displayChatName(activeChat); else renderHandle($("info-title-text"), activeChat.peer, displayName);
    $("info-handle-text").textContent = (isFavorites(activeChat) || kind === "dm") ? "" : activeChat.peer;
    document.querySelector("#modal-room-info .settings-profile-card").classList.toggle("fav-card", isFavorites(activeChat));
    var fpEl = $("info-fingerprint");
    if (fpEl) fpEl.textContent = "";

    $("info-bio-label").textContent = kind === "dm" ? "О себе" : "Описание";
    $("info-bio-text").textContent = isFavorites(activeChat) ? "" : (activeChat.peer_bio || "Описание не указано");
    $("info-bio-box").classList.toggle("hidden", isFavorites(activeChat));
    $("info-footer-box").classList.toggle("hidden", isFavorites(activeChat));

    var isOwner = (kind !== "dm" && activeChat.owner === currentUser);
    $("info-owner-avatar-btns").classList.toggle("hidden", !isOwner);
    $("info-bio-edit-wrap").classList.toggle("hidden", !isOwner);
    if (isOwner) $("info-bio-input").value = activeChat.peer_bio || "";

    if (kind === "dm") {
      $("info-members-count").textContent = isFavorites(activeChat) ? "" : formatLastSeen(activeChat.peer_last_seen, Date.now());
      $("info-members-section").classList.add("hidden");
      $("btn-leave-community").textContent = "Удалить переписку";
      openModal($("modal-room-info"));
      if (isFavorites(activeChat)) {} else api("/api/profile?handle=" + encodeURIComponent(activeChat.peer)).then(function (res) {
        if (res.ok && res.data.profile) {
          var p = res.data.profile;
          if (p.pub_key) cachePeerPubKey(p.handle, p.pub_key);
          if (p.pq_pub_key) cachePeerPqPubKey(p.handle, p.pq_pub_key);
          activeChat.peer_bio = p.bio || "";
          activeChat.peer_avatar = p.avatar || "";
          if (!isFavorites(activeChat)) renderAvatar($("info-avatar-preview"), p.handle, p.avatar);
          if (!isFavorites(activeChat)) $("info-bio-text").textContent = p.bio || "Описание не указано";
          $("info-members-count").textContent = formatLastSeen(p.last_seen, res.data.server_time);
        }
      });
    } else {
      $("info-members-count").textContent = formatMembersCount(activeChat.members_count || 1, kind);
      $("info-members-section").classList.remove("hidden");
      $("btn-leave-community").classList.toggle("hidden", !activeChat.subscribed);
      $("btn-leave-community").textContent = kind === "channel" ? "Отписаться" : "Выйти из группы";
      $("info-members-list").innerHTML = '<div class="empty-chats">Загрузка...</div>';
      openModal($("modal-room-info"));

      api("/api/communities/info?room_id=" + encodeURIComponent(activeChat.room_id)).then(function (res) {
        if (!res.ok || !activeChat || res.data.room_id !== activeChat.room_id) return;
        var d = res.data;
        activeChat.members_count = d.members_count;
        activeChat.peer_avatar = d.avatar || "";
        activeChat.peer_bio = d.bio || "";
        if (!isFavorites(activeChat)) renderAvatar($("info-avatar-preview"), displayName, d.avatar);
        if (!isFavorites(activeChat)) $("info-bio-text").textContent = d.bio || "Описание не указано";
        if (isOwner) $("info-bio-input").value = d.bio || "";
        $("info-members-count").textContent = formatMembersCount(d.members_count, kind);

        var ml = $("info-members-list"); ml.innerHTML = "";
        (d.members || []).forEach(function (m) {
          var r = document.createElement("div");
          r.className = "info-member-row";
          var uSpan = document.createElement("span");
          uSpan.textContent = m.username || "";
          var roleSpan = document.createElement("span");
          roleSpan.className = "info-member-role";
          roleSpan.textContent = m.username === d.owner ? "владелец" : (kind === "channel" ? "подписчик" : "участник");
          r.appendChild(uSpan);
          r.appendChild(roleSpan);
          if (m.username !== currentUser) {
            var canKick = (activeChat && activeChat.owner === currentUser) && m.username !== d.owner;
            var more = document.createElement("button");
            more.type = "button";
            more.className = "row-more";
            more.innerHTML = MORE_ICON;
            more.onclick = function (e) {
              e.stopPropagation();
              var rr = more.getBoundingClientRect();
              openMemberMenu(rr.right, rr.bottom, m.username, canKick);
            };
            r.appendChild(more);
          }
          ml.appendChild(r);
        });
      });
    }
  }

  $("room-peer-clickable").onclick = function (e) {
    if (e.target.closest("#btn-back") || e.target.closest(".verified-badge")) return;
    openRoomInfoModal();
  };

  $("btn-save-room-bio").onclick = function () {
    if (!activeChat) return;
    var bio = $("info-bio-input").value.trim();
    api("/api/communities/bio", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ room_id: activeChat.room_id, username: currentUser, bio: bio })
    }).then(function (res) {
      if (res.ok) {
        activeChat.peer_bio = bio;
        $("info-bio-text").textContent = bio || "Описание не указано";
        syncChats();
      }
    });
  };

  // ==========================================
  // 3. ПОДПИСКА / ОТПИСКА И ЗАЖАТИЕ ЧАТА
  // ==========================================
  function toggleCommunitySubscription(chat, subscribe) {
    if (!chat) return;
    var endpoint = subscribe ? "/api/communities/join" : "/api/communities/leave";
    var bodyObj = { room_id: chat.room_id, username: currentUser };
    if (subscribe && myPqPubKey) {
      var existingRk = getRoomKey(chat.room_id);
      if (existingRk) bodyObj.enc_room_key = wrapRoomKeyForPqRecipient(existingRk, myPqPubKey);
    }
    api(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(bodyObj)
    }).then(function (res) {
      if (!res.ok) return;
      chat.subscribed = subscribe;
      if (typeof res.data.members_count === "number") chat.members_count = res.data.members_count;
      if (subscribe) {
        if (!chats.some(function (c) { return c.room_id === chat.room_id; })) chats.unshift(chat);
      } else {
        chats = chats.filter(function (c) { return c.room_id !== chat.room_id; });
      }
      renderChats();
      if (activeChat && activeChat.room_id === chat.room_id) {
        activeChat = chat;
        applyRoomHeader(Date.now());
      }
      syncChats();
    });
  }

  $("btn-channel-bar-action").onclick = function () {
    if (!activeChat) return;
    toggleCommunitySubscription(activeChat, !activeChat.subscribed);
  };

  function getPins() {
    try { return JSON.parse(localStorage.getItem("tlcgram_pins_" + currentUser) || "[]"); } catch (e) { return []; }
  }
  function isPinned(chat) { return getPins().indexOf(chat.room_id) !== -1; }
  function togglePin(chat) {
    var pins = getPins(), i = pins.indexOf(chat.room_id);
    if (i === -1) pins.unshift(chat.room_id); else pins.splice(i, 1);
    localStorage.setItem("tlcgram_pins_" + currentUser, JSON.stringify(pins));
    renderChats();
  }
  function orderedChats() {
    var pins = getPins();
    var pinned = pins.map(function (id) { return chats.find(function (c) { return c.room_id === id; }); }).filter(Boolean);
    var rest = chats.filter(function (c) { return pins.indexOf(c.room_id) === -1; });
    return pinned.concat(rest);
  }

  function openChatMenu(x, y, chat, row) {
    closeMemberMenu();
    memberMenuRow = row || null;
    var m = document.createElement("div");
    m.className = "member-menu";
    var bPin = document.createElement("button");
    bPin.type = "button";
    bPin.innerHTML = '<span class="mi">' + ICONS.pin + '</span><span>' + (isPinned(chat) ? "Открепить" : "Закрепить") + '</span>';
    bPin.onclick = function (e) { e.stopPropagation(); closeMemberMenu(); togglePin(chat); };
    m.appendChild(bPin);
    if (!isFavorites(chat)) {
      var bDel = document.createElement("button");
      bDel.type = "button";
      bDel.className = "danger";
      bDel.innerHTML = '<span class="mi">' + ICONS.trash + '</span><span>Удалить</span>';
      bDel.onclick = function (e) { e.stopPropagation(); closeMemberMenu(); promptDeleteChat(chat); };
      m.appendChild(bDel);
    }
    m.addEventListener("click", function (e) { e.stopPropagation(); });
    document.body.appendChild(m);
    var mw = m.offsetWidth, mh = m.offsetHeight;
    m.style.left = Math.max(8, x - mw) + "px";
    m.style.top = Math.max(8, y - mh) + "px";
    memberMenuEl = m;
  }

  var MORE_ICON = '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><circle cx="5" cy="12" r="2"></circle><circle cx="12" cy="12" r="2"></circle><circle cx="19" cy="12" r="2"></circle></svg>';

  function attachChatLongPress(row, chat) {
    row.addEventListener("click", function () { openRoom(chat); });
    var more = document.createElement("button");
    more.type = "button";
    more.className = "row-more";
    more.innerHTML = MORE_ICON;
    more.onclick = function (e) {
      e.stopPropagation();
      var r = more.getBoundingClientRect();
      openChatMenu(r.right, r.bottom, chat, row);
    };
    row.appendChild(more);
  }

  function promptDeleteChat(chat) {
    if (isFavorites(chat)) return;
    chatToDeleteTarget = chat;
    var kind = chat.kind || "dm";
    var name = chat.title || chat.peer;
    if (kind === "channel") {
      $("del-chat-title").textContent = "Отписаться от канала?";
      $("del-chat-desc").textContent = "Отписаться от канала «" + name + "» и убрать его из списка чатов?";
      $("btn-confirm-delete-chat").textContent = "Отписаться";
    } else if (kind === "group") {
      $("del-chat-title").textContent = "Покинуть группу?";
      $("del-chat-desc").textContent = "Выйти из группы «" + name + "» и убрать её из списка чатов?";
      $("btn-confirm-delete-chat").textContent = "Выйти";
    } else {
      $("del-chat-title").textContent = "Удалить чат?";
      $("del-chat-desc").textContent = "Удалить переписку с " + name + " без возможности восстановления?";
      $("btn-confirm-delete-chat").textContent = "Удалить";
    }
    openModal($("modal-delete-chat"));
  }

  function executeDeleteOrLeaveChat(chat) {
    if (!chat) return;
    var kind = chat.kind || "dm";
    if (kind !== "dm") {
      closeModal($("modal-delete-chat"));
      closeModal($("modal-room-info"));
      toggleCommunitySubscription(chat, false);
      if (activeChat && activeChat.room_id === chat.room_id) {
        lastId = 0; roomMessagesMap = {};
        removeNavLayer("room");
        closeRoomUI();
      }
      return;
    }

    api("/api/chats?room_id=" + encodeURIComponent(chat.room_id), { method: "DELETE" }).then(function (res) {
      if (!res.ok) return alert("Не удалось удалить чат.");
      closeModal($("modal-delete-chat"));
      closeModal($("modal-room-info"));
      chats = chats.filter(function (c) { return c.room_id !== chat.room_id; });
      if (activeChat && activeChat.room_id === chat.room_id) {
        lastId = 0; roomMessagesMap = {};
        removeNavLayer("room");
        closeRoomUI();
      }
      renderChats();
    });
  }

  $("btn-confirm-delete-chat").onclick = function () {
    var target = chatToDeleteTarget;
    chatToDeleteTarget = null;
    executeDeleteOrLeaveChat(target);
  };
  $("btn-leave-community").onclick = function () { executeDeleteOrLeaveChat(activeChat); };
  $("btn-clear-room").onclick = function () { if (activeChat) promptDeleteChat(activeChat); };

  // ==========================================
  // КАРАНДАШ И СОЗДАНИЕ СООБЩЕСТВ
  // ==========================================
  $("btn-fab-compose").onclick = function (e) {
    e.stopPropagation();
    if ($("fab-menu").classList.contains("open")) closeMenu("fab-menu");
    else openMenu("fab-menu");
  };
  document.addEventListener("click", function (e) {
    if ($("fab-menu").classList.contains("open") && !$("fab-menu").contains(e.target) && e.target !== $("btn-fab-compose")) closeMenu("fab-menu");
    if ($("attach-menu").classList.contains("open") && !$("attach-menu").contains(e.target) && e.target !== $("btn-pick-file")) closeMenu("attach-menu");
  });

  $("fab-opt-dm").onclick = function () { closeMenu("fab-menu"); $("new-chat-user").value = ""; $("new-chat-msg").textContent = ""; openModal($("modal-new-chat")); $("new-chat-user").focus(); };
  $("fab-opt-group").onclick = function () { closeMenu("fab-menu"); openCommunityModal("group"); };
  $("fab-opt-channel").onclick = function () { closeMenu("fab-menu"); openCommunityModal("channel"); };

  function openCommunityModal(kind) {
    creatingCommunityKind = kind;
    $("community-title-input").value = ""; $("community-slug-input").value = ""; $("community-bio-input").value = ""; $("community-msg").textContent = "";
    $("community-modal-title").textContent = kind === "channel" ? "Создать канал" : "Создать группу";
    $("community-prefix-label").textContent = "@" + kind;
    $("community-at-prefix").textContent = "@" + kind;
    openModal($("modal-create-community"));
  }

  $("btn-submit-community").onclick = function () {
    var title = $("community-title-input").value.trim(), slug = cleanSlug($("community-slug-input").value), bio = $("community-bio-input").value.trim();
    if (!title || !slug) { $("community-msg").textContent = "Заполните название и адрес"; return; }
    if (!myPqPubKey) { $("community-msg").textContent = "Постквантовый ключ не готов, перезайдите в аккаунт"; return; }
    var rk = randBytes(32);
    var wrappedForOwner = wrapRoomKeyForPqRecipient(rk, myPqPubKey);
    api("/api/communities", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        owner: currentUser,
        kind: creatingCommunityKind,
        handle: "@" + creatingCommunityKind + slug,
        title: title,
        bio: bio,
        enc_room_key: wrappedForOwner
      })
    }).then(function (res) {
      if (!res.ok) { $("community-msg").textContent = res.data.error || "Ошибка"; return; }
      var rid = res.data.chat.room_id;
      roomKeysCache[rid] = rk;
      try { localStorage.setItem("tlcgram_rk_" + currentUser + "_" + rid, toB64(rk)); } catch (e) {}
      chats.unshift(res.data.chat);
      renderChats();
      replaceModalWithRoom($("modal-create-community"), res.data.chat);
    });
  };

  // ==========================================
  // АВТОРИЗАЦИЯ И НАСТРОЙКИ
  // ==========================================
  $("btn-tab-login").onclick = function () { $("btn-tab-login").classList.add("active"); $("btn-tab-register").classList.remove("active"); $("form-login").classList.remove("hidden"); $("form-register").classList.add("hidden"); };
  $("btn-tab-register").onclick = function () { $("btn-tab-register").classList.add("active"); $("btn-tab-login").classList.remove("active"); $("form-register").classList.remove("hidden"); $("form-login").classList.add("hidden"); };

  function authSubmit(endpoint, uInp, pInp, msgEl, onOk) {
    var h = cleanHandle(uInp.value), p = pInp.value;
    if (!h || isReserved(h) || !p) { msgEl.textContent = "Проверьте логин и пароль"; return; }
    var bodyPayload = { username: "@" + h, password: p };
    var regBundle = null;
    var pqBundle = null;
    if (endpoint === "/api/auth/register") {
      if (p.length < 8) { msgEl.textContent = "Пароль должен быть не короче 8 символов"; return; }
      regBundle = buildEncryptedKeyBundle(p);
      pqBundle = buildEncryptedPqKeyBundle(p);
      bodyPayload.pq_pub_key = pqBundle.pq_pub_key;
      bodyPayload.pq_enc_priv_key = pqBundle.pq_enc_priv_key;
      bodyPayload.pq_key_salt = pqBundle.pq_key_salt;
      bodyPayload.pq_key_iv = pqBundle.pq_key_iv;
      bodyPayload.pub_key = regBundle.pub_key;
      bodyPayload.enc_priv_key = regBundle.enc_priv_key;
      bodyPayload.key_salt = regBundle.key_salt;
      bodyPayload.key_iv = regBundle.key_iv;
    }
    api(endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(bodyPayload) })
      .then(function (res) {
        if (!res.ok) { msgEl.textContent = res.data.error || "Ошибка"; return; }
        saveSession(res.data.username, res.data.session_id || "", res.data.session_secret || "");
        currentUser = normAt(res.data.username);
        var promise;
        if (regBundle && pqBundle) {
          myPrivKey = regBundle.priv;
          myPubKey = regBundle.pub;
          saveLocalPrivKey(currentUser, regBundle.priv);
          myPqPrivKey = pqBundle.priv; myPqPubKey = pqBundle.pub; saveLocalPqPrivKey(currentUser, pqBundle.priv);
          promise = Promise.resolve();
        } else {
          promise = unlockOrProvisionUserKeys(res.data.username, p, res.data).then(function () { return unlockOrProvisionPqKeys(res.data.username, p, res.data); });
        }
        return promise.then(function () {
          pInp.value = "";
          myAvatar = res.data.avatar || "";
          saveAvatarLocal(res.data.username, myAvatar);
          myBio = res.data.bio || "";
          if (onOk) onOk();
          showMainApp(res.data.username);
        }).catch(function () {
          msgEl.textContent = "Не удалось расшифровать ключ аккаунта";
        });
      });
  }

  $("form-login").onsubmit = function (e) { e.preventDefault(); authSubmit("/api/auth/login", $("login-user"), $("login-pass"), $("login-msg")); };
  $("form-register").onsubmit = function (e) { e.preventDefault(); authSubmit("/api/auth/register", $("reg-user"), $("reg-pass"), $("reg-msg")); };

  function showMainApp(username) {
    closeAllModals();
    if (closeRoomTimer) { clearTimeout(closeRoomTimer); closeRoomTimer = null; }
    currentUser = normAt(username);
    saveSession(currentUser);
    if (!myPrivKey) {
      var lp = loadLocalPrivKey(currentUser);
      if (lp) {
        myPrivKey = lp;
        myPubKey = x25519PublicKey(lp);
      } else {
        localStorage.removeItem("tlcgram_active_user");
        showAuthScreen();
        $("login-user").value = cleanHandle(currentUser);
        $("login-msg").textContent = "Введите пароль для разблокировки ключей";
        return;
      }
    }
    if (!myPqPrivKey) {
      var pqLocal = loadLocalPqPrivKey(currentUser);
      if (pqLocal && mlKem) {
        try { myPqPrivKey = pqLocal; myPqPubKey = mlKem.getPublicKey(pqLocal); }
        catch (pqErr) { myPqPrivKey = null; myPqPubKey = null; }
      }
    }
    if (!myPqPrivKey || !myPqPubKey) {
      var pqUser = currentUser;
      localStorage.removeItem("tlcgram_active_user");
      showAuthScreen();
      $("login-user").value = cleanHandle(pqUser);
      $("login-msg").textContent = "Для разблокировки постквантового ключа войдите ещё раз с паролем.";
      return;
    }
    renderHandle($("current-user-chip"), currentUser);
    $("auth-screen").classList.add("hidden");
    $("main-app").classList.remove("hidden", "in-room");
    $("chat-room").classList.remove("closing");
    $("chat-room").classList.add("hidden");
    $("chat-placeholder").classList.remove("hidden");
    syncChats();
    if (loopTimer) clearInterval(loopTimer);
    loopTimer = setInterval(function () { if (currentUser) { syncChats(); if (activeChat && !sending && !polling) pollMessages(false); } }, 2500);
  }

  function showAuthScreen() {
    clearInterval(loopTimer);
    if (closeRoomTimer) { clearTimeout(closeRoomTimer); closeRoomTimer = null; }
    currentUser = ""; myPrivKey = null; myPubKey = null; myPqPrivKey = null; myPqPubKey = null; peerPqPubKeys = {}; roomKeysCache = {}; activeChat = null; chats = []; closeAllModals();
    $("chat-room").classList.remove("closing");
    $("main-app").classList.add("hidden"); $("auth-screen").classList.remove("hidden");
    $("btn-back-to-app").classList.add("hidden");
  }

  function isFavorites(chat) {
    return !!chat && (chat.kind || "dm") === "dm" && chat.peer === currentUser;
  }

  function favAvatarSvg() {
    return '<svg viewBox="0 0 554 554" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg"><rect width="554" height="554" fill="#63a9dd"/><g transform="translate(277 277) scale(0.72) translate(-277 -277)"><path d="M165 115 H389 Q402 115 402 128 V425 L276 345 L150 425 V128 Q150 115 165 115 Z" fill="none" stroke="#ffffff" stroke-width="30" stroke-linejoin="round" stroke-linecap="round"/></g></svg>';
  }

  function applyChatAvatar(el, chat) {
    if (!el) return;
    if (isFavorites(chat)) { el.innerHTML = favAvatarSvg(); return; }
    renderAvatar(el, displayChatName(chat), chat.peer_avatar);
  }

  function fingerprintText(a, b) {
    var cmp = 0;
    for (var i = 0; i < 32; i++) { if (a[i] !== b[i]) { cmp = a[i] < b[i] ? -1 : 1; break; } }
    var both = cmp <= 0 ? concatBytes(a, b) : concatBytes(b, a);
    return toHex(sha256(both)).slice(0, 32).match(/.{1,4}/g).join(" ");
  }

  function displayChatName(chat) {
    return isFavorites(chat) ? "Избранное" : (chat.title || chat.peer);
  }

  function saveAvatarLocal(username, url) {
    var n = normAt(username);
    if (n) localStorage.setItem("tlcgram_avatar_" + n, url || "");
  }

  function accountColor(name) {
    var h = 0;
    for (var i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
    return "hsl(" + (h % 360) + " 45% 42%)";
  }

  function readySwitchAccounts() {
    return getSavedAccounts().filter(function (n) { return getSessionCreds(n) && loadLocalPrivKey(n); });
  }

  function renderSwitchList() {
    var list = $("switch-accounts-list");
    list.innerHTML = "";
    var accs = readySwitchAccounts();
    if (!accs.length) {
      list.innerHTML = '<div class="empty-chats">На этом устройстве пока нет аккаунтов</div>';
      return;
    }
    accs.forEach(function (n) {
      var url = n === currentUser ? myAvatar : (localStorage.getItem("tlcgram_avatar_" + n) || "");
      var row = document.createElement("button");
      row.type = "button";
      row.className = "acc-row" + (n === currentUser ? " current" : "");
      var av = document.createElement("span");
      av.className = "acc-avatar";
      renderAvatar(av, n, url);
      if (!url) av.style.background = accountColor(n);
      var name = document.createElement("span");
      name.className = "acc-name";
      name.textContent = n;
      row.appendChild(av);
      row.appendChild(name);
      if (n === currentUser) {
        var mark = document.createElement("span");
        mark.className = "acc-mark";
        mark.textContent = "●";
        row.appendChild(mark);
      }
      row.onclick = function () { switchToAccount(n); };
      list.appendChild(row);
    });
  }

  function switchToAccount(n) {
    closeAllModals();
    if (n === currentUser) return;
    $("auth-screen").classList.add("hidden");
    $("btn-back-to-app").classList.add("hidden");
    activeChat = null;
    roomKeysCache = {};
    peerPubKeys = {};
    myPrivKey = null;
    myPubKey = null;
    myPqPrivKey = null;
    myPqPubKey = null;
    $("messages-list").innerHTML = "";
    localStorage.setItem("tlcgram_active_user", n);
    showMainApp(n);
  }

  function openAddAccount() {
    closeAllModals();
    $("main-app").classList.add("hidden");
    $("auth-screen").classList.remove("hidden");
    $("btn-back-to-app").classList.remove("hidden");
    $("btn-tab-login").click();
  }

  $("btn-add-account").onclick = openAddAccount;
  $("btn-back-to-app").onclick = function () {
    $("auth-screen").classList.add("hidden");
    $("btn-back-to-app").classList.add("hidden");
    $("main-app").classList.remove("hidden");
  };

  function openSettings() {
    var logged = !!currentUser;
    ["settings-profile-card", "settings-bio-wrap", "btn-open-switch", "btn-logout", "btn-delete-account"].forEach(function (id) {
      $(id).classList.toggle("hidden", !logged);
    });
    if (logged) {
      renderAvatar($("settings-avatar-preview"), currentUser, myAvatar);
      renderHandle($("settings-user-val"), currentUser);
      $("btn-remove-avatar").classList.toggle("hidden", !myAvatar);
      $("settings-bio").value = myBio;
    }
    $("settings-server").value = serverUrl;
    openModal($("modal-settings"));
    api("/api/ping").then(function (r) {
      $("ping-dot").classList.toggle("ok", r.ok);
      $("ping-text").textContent = r.ok ? "Подключение выполнено (защищено)" : "Сервер недоступен";
    });
  }

  $("open-settings-auth").onclick = openSettings;
  $("open-settings-app").onclick = openSettings;
  $("btn-logout").onclick = function () {
    var u = currentUser;
    api("/api/auth/logout", { method: "POST" }).catch(function () {});
    localStorage.removeItem("tlcgram_active_user");
    if (u) {
      clearSessionCreds(u);
      localStorage.removeItem("tlcgram_privkey_" + u);
      localStorage.removeItem("tlcgram_pq_privkey_" + u);
    }
    showAuthScreen();
  };
  $("btn-open-switch").onclick = function () { renderSwitchList(); openModal($("modal-switch-account")); };

  $("btn-save-settings").onclick = function () {
    serverUrl = setServerUrl($("settings-server").value);
    if (currentUser) {
      var bio = $("settings-bio").value.trim();
      api("/api/auth/bio", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username: currentUser, bio: bio }) })
        .then(function (r) { if (r.ok) myBio = bio; });
      syncChats();
    }
    closeModal($("modal-settings"));
  };

  if ($("btn-reset-server")) {
    $("btn-reset-server").onclick = function () {
      $("settings-server").value = DEFAULT_SERVER;
    };
  }

  $("btn-delete-account").onclick = function () {
    if (!confirm("Удалить аккаунт " + currentUser + "?")) return;
    var u = currentUser;
    api("/api/auth/account?username=" + encodeURIComponent(u), { method: "DELETE" }).then(function (r) {
      if (r.ok) {
        localStorage.removeItem("tlcgram_active_user");
        clearSessionCreds(u);
        localStorage.removeItem("tlcgram_privkey_" + u);
        localStorage.removeItem("tlcgram_pq_privkey_" + u);
        showAuthScreen();
      }
    });
  };

  // ==========================================
  // СПИСОК ЧАТОВ И КОМНАТА
  // ==========================================
  function syncChats() {
    if (!currentUser) return;
    api("/api/chats?username=" + encodeURIComponent(currentUser)).then(function (res) {
      if (!res.ok) return;
      if (typeof res.data.my_avatar === "string") { myAvatar = res.data.my_avatar; saveAvatarLocal(currentUser, myAvatar); }
      if (typeof res.data.my_bio === "string") myBio = res.data.my_bio;
      chats = res.data.chats || [];
      chats.forEach(function (c) {
        if (c.kind === "dm") {
          if (c.peer_pub_key) cachePeerPubKey(c.peer, c.peer_pub_key);
          if (c.peer_pq_pub_key) cachePeerPqPubKey(c.peer, c.peer_pq_pub_key);
        } else if (c.kind !== "dm") {
          if (c.enc_room_key) getRoomKey(c.room_id);
          if (Array.isArray(c.pending_key_members) && c.pending_key_members.length) {
            distributePendingCommunityKeys(c.room_id, c.pending_key_members);
          }
        }
      });
      renderChats();
      if (activeChat) {
        var upd = chats.find(function (c) { return c.room_id === activeChat.room_id; });
        if (upd) { activeChat = upd; applyRoomHeader(res.data.server_time); }
      }
    });
  }

  function applyRoomHeader(now) {
    if (!activeChat) return;
    var kind = activeChat.kind || "dm", name = displayChatName(activeChat);
    applyChatAvatar($("room-avatar"), activeChat);
    if (isFavorites(activeChat)) $("room-peer-name").textContent = name; else renderHandle($("room-peer-name"), activeChat.peer, name);
    $("btn-clear-room").classList.toggle("hidden", kind !== "dm" || isFavorites(activeChat));
    $("room-peer-status").classList.toggle("hidden", isFavorites(activeChat));

    if (kind === "dm") {
      var st = formatLastSeen(activeChat.peer_last_seen, now);
      if (!isFavorites(activeChat)) $("room-peer-status").textContent = st;
      $("room-peer-status").classList.toggle("online", st === "в сети");
      $("channel-readonly-bar").classList.add("hidden");
      $("composer-form").classList.remove("hidden");
    } else {
      $("room-peer-status").classList.remove("online");
      if (!isFavorites(activeChat)) $("room-peer-status").textContent = activeChat.peer + " • " + formatMembersCount(activeChat.members_count || 1, kind);

      var actionBtn = $("btn-channel-bar-action");
      if (!activeChat.subscribed) {
        $("composer-form").classList.add("hidden");
        $("channel-readonly-bar").classList.remove("hidden");
        actionBtn.textContent = kind === "channel" ? "Подписаться" : "Вступить в группу";
        actionBtn.classList.add("subscribe-mode");
      } else if (kind === "channel" && activeChat.owner !== currentUser) {
        $("composer-form").classList.add("hidden");
        $("channel-readonly-bar").classList.remove("hidden");
        actionBtn.textContent = "Отписаться";
        actionBtn.classList.remove("subscribe-mode");
      } else {
        $("channel-readonly-bar").classList.add("hidden");
        $("composer-form").classList.remove("hidden");
      }
    }
  }

  var chatsRenderPending = false;
  function renderChats() {
    if (memberMenuEl) { chatsRenderPending = true; return; }
    chatsRenderPending = false;
    var box = $("chats-container"); box.innerHTML = "";
    if (!chats.length) { box.innerHTML = '<div class="empty-chats">Пока нет чатов, групп или каналов</div>'; return; }
    orderedChats().forEach(function (chat) {
      var kind = chat.kind || "dm", name = displayChatName(chat);
      var row = document.createElement("div");
      row.className = "chat-row" + (activeChat && activeChat.room_id === chat.room_id ? " active" : "");

      var av = document.createElement("div"); av.className = "m3-avatar"; applyChatAvatar(av, chat);
      var tb = document.createElement("div"); tb.className = "chat-row-text";
      var nm = document.createElement("div"); nm.className = "chat-row-name"; if (isFavorites(chat)) nm.textContent = name; else renderHandle(nm, chat.peer, name);
      if (kind !== "dm") {
        var pill = document.createElement("span"); pill.className = "kind-pill"; pill.textContent = kind === "channel" ? "Канал" : "Группа"; nm.appendChild(pill);
      }
      var sub = document.createElement("div"); sub.className = "chat-row-sub";
      sub.textContent = isFavorites(chat) ? "" : (kind === "dm" ? formatLastSeen(chat.peer_last_seen, chat.server_time) : (chat.peer + " • " + formatMembersCount(chat.members_count || 1, kind)));

      tb.appendChild(nm); tb.appendChild(sub); row.appendChild(av); row.appendChild(tb);
      if (isPinned(chat)) {
        var pinMark = document.createElement("span");
        pinMark.className = "chat-pin-mark";
        pinMark.innerHTML = ICONS.pin;
        var nameEl = row.querySelector(".chat-row-name");
        if (nameEl) nameEl.appendChild(pinMark);
      }
      attachChatLongPress(row, chat);
      box.appendChild(row);
    });
  }

  function openRoom(chat) {
    if (closeRoomTimer) { clearTimeout(closeRoomTimer); closeRoomTimer = null; }
    $("chat-room").classList.remove("closing");
    activeChat = chat; lastId = 0; lastUpdatedSync = 0; peerReadUpTo = Number(chat.peer_read_up_to || 0);
    if (chat.kind === "dm") { if (chat.peer_pub_key) cachePeerPubKey(chat.peer, chat.peer_pub_key); if (chat.peer_pq_pub_key) cachePeerPqPubKey(chat.peer, chat.peer_pq_pub_key); }
    if (chat.kind !== "dm" && chat.enc_room_key) getRoomKey(chat.room_id);
    roomMessagesMap = {}; clearContext(); clearAttach(); $("messages-list").innerHTML = "";
    $("main-app").classList.add("in-room"); $("chat-placeholder").classList.add("hidden"); $("chat-room").classList.remove("hidden");
    if (!hasNavLayer("room")) pushNav({ type: "room" });
    applyRoomHeader(chat.server_time); renderChats(); pollMessages(true);
  }

  $("btn-back").onclick = function () {
    if (!goBackOneStep()) closeRoomUI();
  };

  $("btn-create-chat").onclick = function () {
    var slug = cleanSlug($("new-chat-user").value);
    if (!slug) return;
    api("/api/chats", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ me: currentUser, peer: "@" + slug, preview: true }) })
      .then(function (r) {
        if (!r.ok) { $("new-chat-msg").textContent = r.data.error || "Не найдено"; return; }
        if (r.data.chat.peer_pub_key) cachePeerPubKey(r.data.chat.peer, r.data.chat.peer_pub_key);
        if (r.data.chat.peer_pq_pub_key) cachePeerPqPubKey(r.data.chat.peer, r.data.chat.peer_pq_pub_key);
        if (r.data.chat.kind === "dm") syncChats();
        replaceModalWithRoom($("modal-new-chat"), r.data.chat);
      });
  };

  // ==========================================
  // СООБЩЕНИЯ, КОНТЕКСТНОЕ МЕНЮ И ФАЙЛЫ
  // ==========================================
  function pollMessages(forceScroll) {
    if (!activeChat || polling) return;
    polling = true;
    var roomId = activeChat.room_id, vis = document.visibilityState !== "hidden";
    api("/api/messages?room_id=" + encodeURIComponent(roomId) + "&after_id=" + lastId + "&updated_after=" + lastUpdatedSync + "&reader=" + encodeURIComponent(currentUser) + "&read_up_to=" + (vis ? lastId : 0))
      .then(function (res) {
        if (!res.ok || !activeChat || activeChat.room_id !== roomId) return;
        var d = res.data;
        if (d.peer_pub_key && activeChat.kind === "dm") { activeChat.peer_pub_key = d.peer_pub_key; cachePeerPubKey(activeChat.peer, d.peer_pub_key); }
        if (d.peer_pq_pub_key && activeChat.kind === "dm") { activeChat.peer_pq_pub_key = d.peer_pq_pub_key; cachePeerPqPubKey(activeChat.peer, d.peer_pq_pub_key); }
        var hadRoomKey = !!getRoomKey(roomId);
        if (d.enc_room_key && activeChat.kind !== "dm") {
          activeChat.enc_room_key = d.enc_room_key;
          getRoomKey(roomId);
        }
        if (!hadRoomKey && getRoomKey(roomId)) {
          lastId = 0;
          roomMessagesMap = {};
          $("messages-list").innerHTML = "";
          polling = false;
          pollMessages(true);
          return;
        }
        if (Array.isArray(d.pending_key_members) && d.pending_key_members.length) {
          distributePendingCommunityKeys(roomId, d.pending_key_members);
        }
        if (typeof d.members_count === "number" && (activeChat.kind === "channel" || activeChat.kind === "group")) {
          activeChat.members_count = d.members_count;
          if (!isFavorites(activeChat)) $("room-peer-status").textContent = activeChat.peer + " • " + formatMembersCount(d.members_count, activeChat.kind);
        }
        var addedAny = false;
        (d.messages || []).forEach(function (row) {
          if (row.id > lastId) lastId = row.id;
          if (roomMessagesMap[row.id]) return;
          try {
            var m = decryptMsg(row.payload, roomId);
            m.id = row.id;
            roomMessagesMap[row.id] = m;
            renderBubble(m, false, !forceScroll);
            addedAny = true;
          } catch (e) {
            console.error("Decrypt error msg #" + row.id, e);
            var errMsg = {
              id: row.id,
              sender: (row.payload && row.payload.sender) || "",
              text: "⚠️ Не удалось расшифровать сообщение (" + (e.message || "несовпадение ключей") + ")",
              time: "",
              _decryptError: true
            };
            roomMessagesMap[row.id] = errMsg;
            renderBubble(errMsg, false, false);
            addedAny = true;
          }
        });
        (d.updated || []).forEach(function (row) {
          if (row.updated_at > lastUpdatedSync) lastUpdatedSync = row.updated_at;
          try {
            var m = decryptMsg(row.payload, roomId);
            m.id = row.id;
            roomMessagesMap[row.id] = m;
            renderBubble(m, true, false);
          } catch (e) {
            console.error("Decrypt error updated msg #" + row.id, e);
          }
        });
        if (Array.isArray(d.all_ids)) {
          var set = {}; d.all_ids.forEach(function (id) { set[String(id)] = true; });
          $("messages-list").querySelectorAll(".msg-bubble[data-msg-id]").forEach(function (el) {
            var mid = el.getAttribute("data-msg-id");
            if (!set[mid]) {
              delete roomMessagesMap[mid];
              el.remove();
            }
          });
        }
        if (typeof d.peer_read_up_to === "number") peerReadUpTo = d.peer_read_up_to;
        $("messages-list").querySelectorAll(".msg-bubble.out[data-msg-id]").forEach(function (el) {
          var chk = el.querySelector(".msg-checks");
          if (chk) {
            var isRead = Number(el.getAttribute("data-msg-id")) <= peerReadUpTo;
            var st = isRead ? "read" : "sent";
            if (chk.getAttribute("data-state") !== st) {
              chk.setAttribute("data-state", st);
              chk.innerHTML = isRead ? ICONS.doubleCheck : ICONS.singleCheck;
            }
          }
        });
        if (forceScroll || addedAny) {
          var ml = $("messages-list");
          if (forceScroll || (ml.scrollHeight - ml.scrollTop - ml.clientHeight < 140)) {
            ml.scrollTop = ml.scrollHeight;
          }
        }
      })
      .finally(function () {
        polling = false;
      });
  }

  var animatedMsgIds = {};

  function renderBubble(msg, isUpdate, anim) {
    var existing = $("messages-list").querySelector('.msg-bubble[data-msg-id="' + msg.id + '"]');
    var b = existing || document.createElement("div");
    var kind = (activeChat && activeChat.kind) || "dm";
    if (msg._decryptError) {
      b.className = "msg-bubble err";
    } else {
      b.className = kind === "channel" ? "msg-bubble channel-post" : "msg-bubble " + (msg.sender === currentUser ? "out" : "in");
    }
    if (!existing && anim && !animatedMsgIds[msg.id]) {
      b.classList.add("msg-animate-send");
      animatedMsgIds[msg.id] = true;
      b.addEventListener("animationend", function () { b.classList.remove("msg-animate-send"); }, { once: true });
    }
    b.setAttribute("data-msg-id", msg.id);
    b.innerHTML = "";

    if (kind === "group" && msg.sender !== currentUser && !msg._decryptError) {
      var au = document.createElement("div"); au.className = "msg-group-author"; au.textContent = msg.sender; b.appendChild(au);
    }
    if (msg.forwardedFrom) {
      var fw = document.createElement("div"); fw.className = "msg-fwd-head"; fw.textContent = "Переслано от " + msg.forwardedFrom; b.appendChild(fw);
    }
    if (msg.replyTo) {
      var rp = document.createElement("div");
      rp.className = "msg-reply-box";
      var rpa = document.createElement("div");
      rpa.className = "msg-reply-author";
      rpa.textContent = msg.replyTo.sender || "";
      var rpt = document.createElement("div");
      rpt.className = "msg-reply-text";
      rpt.textContent = msg.replyTo.text || "Сообщение";
      rp.appendChild(rpa);
      rp.appendChild(rpt);
      b.appendChild(rp);
    }
    if (msg.attachment) {
      if (msg.attachment.kind === "image") {
        var img = document.createElement("img"); img.className = "msg-img"; img.src = msg.attachment.dataUrl;
        img.onclick = function (e) { e.stopPropagation(); resetPhotoTransform(); $("photo-preview-img").src = msg.attachment.dataUrl; $("photo-title").textContent = msg.attachment.name || "Фото"; $("btn-download-photo").onclick = function () { var a = document.createElement("a"); a.href = msg.attachment.dataUrl; a.download = msg.attachment.name || "photo.jpg"; a.click(); }; openModal($("modal-photo")); };
        b.appendChild(img);
      } else {
        var fb = document.createElement("div");
        fb.className = "msg-file";
        var fBadge = document.createElement("div");
        fBadge.className = "file-badge";
        fBadge.textContent = "FILE";
        var fMeta = document.createElement("div");
        fMeta.className = "file-meta-box";
        var fTitle = document.createElement("div");
        fTitle.className = "file-title";
        fTitle.textContent = msg.attachment.name || "Файл";
        var fSize = document.createElement("div");
        fSize.className = "file-size";
        fSize.textContent = formatSize(msg.attachment.size);
        fMeta.appendChild(fTitle);
        fMeta.appendChild(fSize);
        fb.appendChild(fBadge);
        fb.appendChild(fMeta);
        fb.onclick = function (e) { e.stopPropagation(); var a = document.createElement("a"); a.href = msg.attachment.dataUrl; a.download = msg.attachment.name; a.click(); };
        b.appendChild(fb);
      }
    }
    if (msg.text) { var p = document.createElement("div"); p.textContent = msg.text; b.appendChild(p); }

    if (!msg._decryptError) {
      var meta = document.createElement("div"); meta.className = "msg-meta-row";
      var tm = document.createElement("span");
      tm.textContent = (msg.edited ? "ред. " : "") + (msg.time || "");
      meta.appendChild(tm);

      if (kind === "dm" && msg.sender === currentUser) {
        var chk = document.createElement("span");
        chk.className = "msg-checks";
        var isRead = msg.id > 0 && msg.id <= peerReadUpTo;
        chk.setAttribute("data-state", isRead ? "read" : "sent");
        chk.innerHTML = isRead ? ICONS.doubleCheck : ICONS.singleCheck;
        meta.appendChild(chk);
      }
      b.appendChild(meta);
    }

    if (!existing) {
      var t = null, touchX = 0, touchY = 0;
      b.addEventListener("touchstart", function (e) {
        if (e.touches && e.touches[0]) {
          touchX = e.touches[0].clientX;
          touchY = e.touches[0].clientY;
        }
        b.classList.add("holding");
        t = setTimeout(function () {
          b.classList.remove("holding");
          openMsgCtx(msg, touchX, touchY);
        }, 420);
      }, { passive: true });
      b.addEventListener("touchmove", function (e) {
        if (t && e.touches && e.touches[0]) {
          if (Math.abs(e.touches[0].clientX - touchX) > 10 || Math.abs(e.touches[0].clientY - touchY) > 10) {
            clearTimeout(t);
            t = null;
            b.classList.remove("holding");
          }
        }
      }, { passive: true });
      b.addEventListener("touchend", function () { clearTimeout(t); b.classList.remove("holding"); });
      b.addEventListener("touchcancel", function () { clearTimeout(t); b.classList.remove("holding"); });
      b.addEventListener("contextmenu", function (e) {
        e.preventDefault();
        openMsgCtx(msg, e.clientX, e.clientY);
      });
      $("messages-list").appendChild(b);
    }
  }

  function openMsgCtx(msg, clientX, clientY) {
    contextTargetMsg = msg;
    var kind = (activeChat && activeChat.kind) || "dm", own = msg.sender === currentUser || (kind === "channel" && activeChat.owner === currentUser);
    $("ctx-btn-reply").classList.toggle("hidden", kind === "channel" && !own);
    $("ctx-btn-copy").classList.toggle("hidden", !msg.text);
    $("ctx-btn-edit").classList.toggle("hidden", !own);
    $("ctx-btn-delete").classList.toggle("hidden", kind === "channel" && !own);
    openCtxMenu(clientX, clientY);
  }

  $("msg-context-backdrop").onclick = function (e) { if (e.target === $("msg-context-backdrop")) closeCtxMenu(); };
  function clearContext() { replyTarget = null; editTarget = null; $("context-bar").classList.add("hidden"); }
  $("btn-cancel-context").onclick = function () { if (editTarget) $("msg-input").value = ""; clearContext(); };

  $("ctx-btn-reply").onclick = function () {
    closeCtxMenu();
    if (!contextTargetMsg) return;
    editTarget = null; replyTarget = { id: contextTargetMsg.id, sender: contextTargetMsg.sender, text: contextTargetMsg.text || "Вложение" };
    $("context-bar-title").textContent = "Ответ для " + replyTarget.sender; $("context-bar-sub").textContent = replyTarget.text; $("context-bar").classList.remove("hidden"); $("msg-input").focus();
  };

  $("ctx-btn-copy").onclick = function () {
    closeCtxMenu();
    if (!contextTargetMsg || !contextTargetMsg.text) return;
    copyTextToClipboard(contextTargetMsg.text);
  };

  $("ctx-btn-edit").onclick = function () {
    closeCtxMenu();
    if (!contextTargetMsg) return;
    replyTarget = null; editTarget = contextTargetMsg;
    $("context-bar-title").textContent = "Редактирование"; $("context-bar-sub").textContent = editTarget.text || ""; $("context-bar").classList.remove("hidden"); $("msg-input").value = editTarget.text || ""; setTimeout(function () { $("msg-input").focus(); }, 220);
  };

  $("ctx-btn-delete").onclick = function () {
    closeCtxMenu();
    if (!contextTargetMsg || !activeChat) return;
    api("/api/messages?room_id=" + encodeURIComponent(activeChat.room_id) + "&msg_id=" + contextTargetMsg.id, { method: "DELETE" })
      .then(function (r) { if (r.ok) { delete roomMessagesMap[contextTargetMsg.id]; var el = $("messages-list").querySelector('.msg-bubble[data-msg-id="' + contextTargetMsg.id + '"]'); if (el) el.remove(); } });
  };

  $("ctx-btn-forward").onclick = function () {
    closeCtxMenu();
    forwardTargetMsg = contextTargetMsg;
    var fl = $("forward-chats-list"); fl.innerHTML = "";
    chats.filter(function (c) { return (c.kind || "dm") !== "channel" || c.owner === currentUser; }).forEach(function (c) {
      var r = document.createElement("div"); r.className = "chat-row"; r.textContent = c.title || c.peer;
      r.onclick = async function () {
        try {
          if ((c.kind || "dm") === "dm" && !getPeerPqPubKeyBytes(c.peer)) {
            var profRes = await api("/api/profile?handle=" + encodeURIComponent(c.peer));
            if (profRes.ok && profRes.data && profRes.data.profile) {
              var pr = profRes.data.profile;
              if (pr.pub_key) cachePeerPubKey(pr.handle, pr.pub_key);
              if (pr.pq_pub_key) cachePeerPqPubKey(pr.handle, pr.pq_pub_key);
            }
          }
          var p = encryptMsg({ sender: currentUser, text: forwardTargetMsg.text || "", time: new Date().toTimeString().slice(0, 5), forwardedFrom: forwardTargetMsg.forwardedFrom || forwardTargetMsg.sender, attachment: forwardTargetMsg.attachment || null }, c.room_id);
          await api("/api/messages", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ room_id: c.room_id, payload: p, created_at: Date.now() }) });
          replaceModalWithRoom($("modal-forward"), c);
        } catch (err) {
          alert(err.message || "Ошибка шифрования");
        }
      };
      fl.appendChild(r);
    });
    openModal($("modal-forward"));
  };

  // Файлы
  $("btn-pick-file").onclick = function (e) {
    e.stopPropagation();
    if ($("attach-menu").classList.contains("open")) closeMenu("attach-menu");
    else openMenu("attach-menu");
  };
  $("btn-pick-camera").onclick = function () { closeMenu("attach-menu"); $("camera-picker").value = ""; $("camera-picker").click(); };
  $("btn-pick-gallery").onclick = function () { closeMenu("attach-menu"); $("gallery-picker").value = ""; $("gallery-picker").click(); };
  $("btn-pick-doc").onclick = function () {
    closeMenu("attach-menu");
    if (typeof window.showOpenFilePicker === "function") {
      window.showOpenFilePicker({ multiple: false, startIn: "documents" })
        .then(function (h) { return h && h[0] ? h[0].getFile() : null; })
        .then(function (f) { if (f) handleSelectedFile(f); })
        .catch(function (err) {
          if (err && err.name === "AbortError") return;
          $("file-picker").value = "";
          $("file-picker").click();
        });
    } else {
      $("file-picker").value = "";
      $("file-picker").click();
    }
  };

  function clearAttach() { pendingFile = null; $("attach-bar").classList.add("hidden"); }
  $("btn-clear-attach").onclick = clearAttach;

  function readRawFileAsAttach(f, kind) {
    if (f.size > MAX_FILE_BYTES) return alert("Файл больше 10 МБ");
    var r = new FileReader();
    r.onload = function () {
      pendingFile = { kind: kind, name: f.name, size: f.size, dataUrl: r.result };
      $("attach-bar").classList.remove("hidden");
      $("attach-info").textContent = f.name + " (" + formatSize(f.size) + ")";
    };
    r.readAsDataURL(f);
  }

  function handleSelectedFile(f) {
    if (!f) return;
    if (f.type.indexOf("image/") === 0) {
      var url = URL.createObjectURL(f);
      var img = new Image();
      img.onload = function () {
        URL.revokeObjectURL(url);
        var w = img.naturalWidth, h = img.naturalHeight, px = w * h;
        if (px <= MAX_PHOTO_PIXELS && f.size <= MAX_FILE_BYTES) {
          readRawFileAsAttach(f, "image");
          return;
        }
        var scale = px > MAX_PHOTO_PIXELS ? Math.sqrt(MAX_PHOTO_PIXELS / px) : 1;
        var c = document.createElement("canvas");
        c.width = Math.max(1, Math.round(w * scale));
        c.height = Math.max(1, Math.round(h * scale));
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        var dataUrl = c.toDataURL("image/jpeg", 0.85);
        var approxSize = Math.round((dataUrl.length - 23) * 0.75);
        if (approxSize > MAX_FILE_BYTES) return alert("Фото даже после сжатия больше 10 МБ");
        var outName = f.name.replace(/\.[^.]+$/, "") + ".jpg";
        pendingFile = { kind: "image", name: outName, size: approxSize, dataUrl: dataUrl };
        $("attach-bar").classList.remove("hidden");
        $("attach-info").textContent = outName + " (" + formatSize(approxSize) + ")";
      };
      img.onerror = function () {
        URL.revokeObjectURL(url);
        readRawFileAsAttach(f, "image");
      };
      img.src = url;
      return;
    }
    readRawFileAsAttach(f, "file");
  }

  [$("camera-picker"), $("gallery-picker"), $("file-picker")].forEach(function (inp) {
    inp.onchange = function (e) { if (e.target.files && e.target.files[0]) handleSelectedFile(e.target.files[0]); };
  });

  // Отправка сообщения (без гонки lastId и с автоподгрузкой ключа собеседника)
  $("composer-form").onsubmit = async function (e) {
    e.preventDefault();
    if (sending || !activeChat) return;
    var txt = $("msg-input").value.trim();

    if (!editTarget && !txt && !pendingFile) return;
    if (editTarget && !txt && !editTarget.attachment) return;

    sending = true;
    try {
      if ((activeChat.kind || "dm") === "dm") {
        var profRes = await api("/api/profile?handle=" + encodeURIComponent(activeChat.peer));
        if (profRes.ok && profRes.data && profRes.data.profile) {
          var p = profRes.data.profile;
          if (p.pub_key) cachePeerPubKey(p.handle, p.pub_key);
          if (p.pq_pub_key) cachePeerPqPubKey(p.handle, p.pq_pub_key);
        }
      }

      if (editTarget) {
        var upd = Object.assign({}, editTarget, { text: txt, edited: true });
        var encUpd = encryptMsg(upd, activeChat.room_id);
        var rEdit = await api("/api/messages/edit", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ room_id: activeChat.room_id, msg_id: editTarget.id, payload: encUpd })
        });
        if (rEdit.ok) {
          roomMessagesMap[editTarget.id] = upd;
          renderBubble(upd, true, false);
          $("msg-input").value = "";
          clearContext();
        }
        return;
      }

      var raw = {
        sender: currentUser,
        text: txt,
        time: new Date().toTimeString().slice(0, 5),
        replyTo: replyTarget,
        attachment: pendingFile
      };
      var encRaw = encryptMsg(raw, activeChat.room_id);
      var res = await api("/api/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ room_id: activeChat.room_id, sender: currentUser, payload: encRaw, created_at: Date.now() })
      });

      if (res.ok && res.data && res.data.id) {
        $("msg-input").value = "";
        clearAttach();
        clearContext();
        raw.id = res.data.id;
        if (!roomMessagesMap[raw.id]) {
          roomMessagesMap[raw.id] = raw;
          renderBubble(raw, false, true);
          $("messages-list").scrollTop = $("messages-list").scrollHeight;
        }
        pollMessages(false);
      } else {
        dbgShow("Не удалось отправить сообщение: " + ((res.data && res.data.error) || res.status));
      }
    } catch (err) {
      dbgShow("Ошибка отправки: " + (err.message || err));
    } finally {
      sending = false;
    }
  };

  // Кроп аватарок
  var cropZoom = 1, cropW = 1, cropH = 1, cropBase = 1;
  function openCropper(file, mode) {
    cropTargetMode = mode;
    var url = URL.createObjectURL(file), img = new Image();
    img.onload = function () {
      cropW = img.naturalWidth; cropH = img.naturalHeight; cropBase = 250 / Math.min(cropW, cropH); cropZoom = 1;
      $("avatar-crop-img").src = url;
      $("avatar-crop-img").style.transform = "translate(-50%, -50%) scale(" + cropBase + ")";
      openModal($("modal-avatar-crop"));
    };
    img.src = url;
  }
  $("avatar-zoom-slider").oninput = function () {
    cropZoom = Number($("avatar-zoom-slider").value);
    $("avatar-crop-img").style.transform = "translate(-50%, -50%) scale(" + (cropBase * cropZoom) + ")";
  };
  $("btn-pick-avatar").onclick = function () { $("avatar-picker").click(); };
  $("avatar-picker").onchange = function (e) { if (e.target.files[0]) openCropper(e.target.files[0], "profile"); };
  $("btn-pick-room-avatar").onclick = function () { $("room-avatar-picker").click(); };
  $("room-avatar-picker").onchange = function (e) { if (e.target.files[0]) openCropper(e.target.files[0], "community"); };

  $("btn-save-avatar").onclick = function () {
    var c = document.createElement("canvas"); c.width = 256; c.height = 256;
    var s = 250 / (cropBase * cropZoom);
    c.getContext("2d").drawImage($("avatar-crop-img"), (cropW - s) / 2, (cropH - s) / 2, s, s, 0, 0, 256, 256);
    var dataUrl = c.toDataURL("image/jpeg", 0.85);
    var url = cropTargetMode === "community" ? "/api/communities/avatar" : "/api/auth/avatar";
    var body = cropTargetMode === "community" ? { room_id: activeChat.room_id, username: currentUser, avatar: dataUrl } : { username: currentUser, avatar: dataUrl };
    api(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).then(function (r) {
      if (r.ok) {
        if (cropTargetMode === "profile") {
          myAvatar = dataUrl;
          saveAvatarLocal(currentUser, dataUrl);
          renderAvatar($("settings-avatar-preview"), currentUser, myAvatar);
          $("btn-remove-avatar").classList.remove("hidden");
        } else if (activeChat) {
          activeChat.peer_avatar = dataUrl;
          renderAvatar($("info-avatar-preview"), activeChat.title || activeChat.peer, dataUrl);
        }
        closeModal($("modal-avatar-crop"));
        syncChats();
      }
    });
  };

  $("btn-remove-avatar").onclick = function () {
    api("/api/auth/avatar", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username: currentUser, avatar: "" }) })
      .then(function (r) {
        if (r.ok) {
          myAvatar = "";
          saveAvatarLocal(currentUser, "");
          renderAvatar($("settings-avatar-preview"), currentUser, "");
          $("btn-remove-avatar").classList.add("hidden");
          syncChats();
        }
      });
  };

  // ==========================================
  // 6. ЗУМИНГ ФОТО ДВУМЯ ПАЛЬЦАМИ + ПАН + ДВОЙНОЙ ТАП
  // ==========================================
  var zoomScale = 1, panX = 0, panY = 0, pinchDist = 0, pinchScale = 1;
  var dragX = 0, dragY = 0, origX = 0, origY = 0, isPanning = false, lastTap = 0;

  function applyPhotoTransform() {
    $("photo-preview-img").style.transform = "translate(" + panX + "px, " + panY + "px) scale(" + zoomScale + ")";
  }
  function resetPhotoTransform() {
    zoomScale = 1; panX = 0; panY = 0; applyPhotoTransform();
  }
  function touchDist(t1, t2) {
    return Math.hypot(t1.clientX - t2.clientX, t1.clientY - t2.clientY);
  }

  var stage = $("photo-stage");
  stage.addEventListener("touchstart", function (e) {
    if (e.touches.length === 2) {
      e.preventDefault();
      isPanning = false;
      pinchDist = touchDist(e.touches[0], e.touches[1]);
      pinchScale = zoomScale;
    } else if (e.touches.length === 1) {
      var now = Date.now();
      if (now - lastTap < 300) {
        if (zoomScale > 1) resetPhotoTransform();
        else { zoomScale = 2.5; applyPhotoTransform(); }
        lastTap = 0;
        return;
      }
      lastTap = now;
      if (zoomScale > 1) {
        isPanning = true;
        dragX = e.touches[0].clientX;
        dragY = e.touches[0].clientY;
        origX = panX;
        origY = panY;
      }
    }
  }, { passive: false });

  stage.addEventListener("touchmove", function (e) {
    if (e.touches.length === 2 && pinchDist > 0) {
      e.preventDefault();
      zoomScale = Math.min(6, Math.max(1, pinchScale * (touchDist(e.touches[0], e.touches[1]) / pinchDist)));
      if (zoomScale === 1) { panX = 0; panY = 0; }
      applyPhotoTransform();
    } else if (e.touches.length === 1 && isPanning && zoomScale > 1) {
      e.preventDefault();
      panX = origX + (e.touches[0].clientX - dragX);
      panY = origY + (e.touches[0].clientY - dragY);
      applyPhotoTransform();
    }
  }, { passive: false });

  stage.addEventListener("touchend", function (e) {
    if (e.touches.length < 2) pinchDist = 0;
    if (e.touches.length === 0) isPanning = false;
  });

  stage.addEventListener("wheel", function (e) {
    e.preventDefault();
    zoomScale = Math.min(6, Math.max(1, zoomScale + (e.deltaY < 0 ? 0.25 : -0.25)));
    if (zoomScale === 1) { panX = 0; panY = 0; }
    applyPhotoTransform();
  }, { passive: false });

  document.querySelectorAll(".btn-close-modal").forEach(function (b) {
    b.onclick = function () { closeModal(b.closest(".m3-backdrop")); };
  });
  document.querySelectorAll(".m3-backdrop").forEach(function (bd) {
    bd.onclick = function (e) { if (e.target === bd) closeModal(bd); };
  });

  var remembered = normAt(localStorage.getItem("tlcgram_active_user") || "");
  if (remembered && getSessionCreds(remembered) && loadLocalPrivKey(remembered)) showMainApp(remembered); else showAuthScreen();
});
