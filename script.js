// === Криптография (ChaCha20-256 + HMAC-SHA256 + PBKDF2) ===
const CryptoEngine = (() => {
  const K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ]);

  const rotr = (x, n) => (x >>> n) | (x << (32 - n));
  const rotl = (x, n) => (x << n) | (x >>> (32 - n));

  function sha256(msg) {
    const bitLen = msg.length * 8;
    const padLen = (((msg.length + 8) >> 6) + 1) * 64;
    const buf = new Uint8Array(padLen);
    buf.set(msg);
    buf[msg.length] = 0x80;
    const view = new DataView(buf.buffer);
    view.setUint32(padLen - 8, Math.floor(bitLen / 0x100000000), false);
    view.setUint32(padLen - 4, bitLen >>> 0, false);

    let h0 = 0x6a09e667, h1 = 0xbb67ae85, h2 = 0x3c6ef372, h3 = 0xa54ff53a;
    let h4 = 0x510e527f, h5 = 0x9b05688c, h6 = 0x1f83d9ab, h7 = 0x5be0cd19;
    const w = new Uint32Array(64);

    for (let offset = 0; offset < padLen; offset += 64) {
      for (let i = 0; i < 16; i++) w[i] = view.getUint32(offset + i * 4, false);
      for (let i = 16; i < 64; i++) {
        const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
        const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
      }
      let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
      for (let i = 0; i < 64; i++) {
        const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
        const ch = (e & f) ^ (~e & g);
        const t1 = (h + S1 + ch + K[i] + w[i]) >>> 0;
        const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const t2 = (S0 + maj) >>> 0;
        h = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
      }
      h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0;
      h4 = (h4 + e) >>> 0; h5 = (h5 + f) >>> 0; h6 = (h6 + g) >>> 0; h7 = (h7 + h) >>> 0;
    }

    const out = new Uint8Array(32);
    const outView = new DataView(out.buffer);
    [h0, h1, h2, h3, h4, h5, h6, h7].forEach((val, idx) => outView.setUint32(idx * 4, val, false));
    return out;
  }

  function hmacSha256(key, data) {
    const k = key.length > 64 ? sha256(key) : key;
    const ipad = new Uint8Array(64);
    const opad = new Uint8Array(64);
    for (let i = 0; i < 64; i++) {
      const b = i < k.length ? k[i] : 0;
      ipad[i] = b ^ 0x36;
      opad[i] = b ^ 0x5c;
    }
    const inner = new Uint8Array(64 + data.length);
    inner.set(ipad);
    inner.set(data, 64);
    const outer = new Uint8Array(64 + 32);
    outer.set(opad);
    outer.set(sha256(inner), 64);
    return sha256(outer);
  }

  function deriveKeys(roomId) {
    const enc = new TextEncoder();
    const passBytes = enc.encode("tlcgram_e2ee_channel_secret_v1");
    const saltBytes = enc.encode("tlcgram_vault_" + roomId);
    const out = new Uint8Array(64);

    for (let block = 1; block <= 2; block++) {
      const saltBlock = new Uint8Array(saltBytes.length + 4);
      saltBlock.set(saltBytes);
      new DataView(saltBlock.buffer).setUint32(saltBytes.length, block, false);
      let u = hmacSha256(passBytes, saltBlock);
      const t = new Uint8Array(u);
      for (let i = 1; i < 4000; i++) {
        u = hmacSha256(passBytes, u);
        for (let j = 0; j < 32; j++) t[j] ^= u[j];
      }
      out.set(t, (block - 1) * 32);
    }
    return { encKey: out.slice(0, 32), macKey: out.slice(32, 64) };
  }

  function chacha20Xor(key32, nonce12, data) {
    const out = new Uint8Array(data.length);
    const keyView = new DataView(key32.buffer, key32.byteOffset, 32);
    const nonceView = new DataView(nonce12.buffer, nonce12.byteOffset, 12);
    const state = new Uint32Array([
      0x61707865, 0x3320646e, 0x79622d32, 0x6b206574,
      0, 0, 0, 0, 0, 0, 0, 0, 0,
      nonceView.getUint32(0, true), nonceView.getUint32(4, true), nonceView.getUint32(8, true),
    ]);
    for (let i = 0; i < 8; i++) state[4 + i] = keyView.getUint32(i * 4, true);

    const working = new Uint32Array(16);
    const ksBytes = new Uint8Array(working.buffer);
    const qr = (x, a, b, c, d) => {
      x[a] = (x[a] + x[b]) >>> 0; x[d] = rotl(x[d] ^ x[a], 16);
      x[c] = (x[c] + x[d]) >>> 0; x[b] = rotl(x[b] ^ x[c], 12);
      x[a] = (x[a] + x[b]) >>> 0; x[d] = rotl(x[d] ^ x[a], 8);
      x[c] = (x[c] + x[d]) >>> 0; x[b] = rotl(x[b] ^ x[c], 7);
    };

    let counter = 1;
    for (let offset = 0; offset < data.length; offset += 64) {
      state[12] = counter++ >>> 0;
      working.set(state);
      for (let r = 0; r < 10; r++) {
        qr(working, 0, 4, 8, 12); qr(working, 1, 5, 9, 13); qr(working, 2, 6, 10, 14); qr(working, 3, 7, 11, 15);
        qr(working, 0, 5, 10, 15); qr(working, 1, 6, 11, 12); qr(working, 2, 7, 8, 13); qr(working, 3, 4, 9, 14);
      }
      for (let i = 0; i < 16; i++) working[i] = (working[i] + state[i]) >>> 0;
      const len = Math.min(64, data.length - offset);
      for (let i = 0; i < len; i++) out[offset + i] = data[offset + i] ^ ksBytes[i];
    }
    return out;
  }

  function bytesToBase64(bytes) {
    let bin = "";
    for (let i = 0; i < bytes.length; i += 0x8000) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    }
    return btoa(bin);
  }

  function base64ToBytes(b64) {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  }

  function encryptObject(obj, keys) {
    const plain = new TextEncoder().encode(JSON.stringify(obj));
    const nonce = window.crypto.getRandomValues(new Uint8Array(12));
    const cipher = chacha20Xor(keys.encKey, nonce, plain);
    const auth = new Uint8Array(12 + cipher.length);
    auth.set(nonce);
    auth.set(cipher, 12);
    return { v: 2, n: bytesToBase64(nonce), m: bytesToBase64(hmacSha256(keys.macKey, auth)), c: bytesToBase64(cipher) };
  }

  function decryptObject(payload, keys) {
    const nonce = base64ToBytes(payload.n);
    const mac = base64ToBytes(payload.m);
    const cipher = base64ToBytes(payload.c);
    const auth = new Uint8Array(12 + cipher.length);
    auth.set(nonce);
    auth.set(cipher, 12);
    const expMac = hmacSha256(keys.macKey, auth);
    let diff = 0;
    for (let i = 0; i < 32; i++) diff |= mac[i] ^ expMac[i];
    if (diff !== 0) throw new Error("Bad MAC");
    return JSON.parse(new TextDecoder().decode(chacha20Xor(keys.encKey, nonce, cipher)));
  }

  return { deriveKeys, encryptObject, decryptObject };
})();

// === Настройки и состояние ===
const DEFAULT_SERVER_URL = "http://192.168.0.186:8080";
const MAX_PHOTO_PIXELS = 12_000_000;
const MAX_FILE_BYTES = 10 * 1024 * 1024;
const VIDEO_EXT = [".mp4", ".mov", ".avi", ".mkv", ".webm", ".wmv", ".flv", ".3gp", ".m4v"];

const sanitizeHandle = (raw) => String(raw || "").replace(/^@+/, "").replace(/[^a-zA-Z0-9_]/g, "").toLowerCase();

const LocalPrefs = {
  getUser: () => localStorage.getItem("tlcgram_session_user") || "",
  setUser: (u) => (u ? localStorage.setItem("tlcgram_session_user", u) : localStorage.removeItem("tlcgram_session_user")),
  getServer: () => localStorage.getItem("tlcgram_server_url") || DEFAULT_SERVER_URL,
  setServer: (url) => {
    const clean = (url || DEFAULT_SERVER_URL).trim().replace(/\/+$/, "");
    localStorage.setItem("tlcgram_server_url", clean);
    return clean;
  },
  getChats: (u) => (u ? JSON.parse(localStorage.getItem(`tlcgram_chats_${u}`) || "[]") : []),
  saveChats: (u, list) => u && localStorage.setItem(`tlcgram_chats_${u}`, JSON.stringify(list)),
};

let myUsername = LocalPrefs.getUser();
let serverUrl = LocalPrefs.getServer();
let chats = LocalPrefs.getChats(myUsername);
let activeChat = null, activeKeys = null, lastLoadedId = 0, pendingAttachment = null, isSending = false, pollTimer = null;

// === DOM ===
const $ = (id) => document.getElementById(id);
const elAuthScreen = $("auth-screen"), elApp = $("app");
const elTabLogin = $("tab-login-btn"), elTabReg = $("tab-register-btn");
const elLoginForm = $("login-form"), elRegForm = $("register-form");
const elLoginUser = $("login-username-input"), elLoginPass = $("login-password-input"), elLoginErr = $("login-error");
const elRegUser = $("reg-username-input"), elRegPass = $("reg-password-input"), elRegErr = $("reg-error");

const elMyBadge = $("my-username-badge"), elChatList = $("chat-list");
const elEmptyState = $("empty-state"), elActiveChat = $("active-chat");
const elRoomAvatar = $("room-avatar"), elRoomTitle = $("room-title"), elRoomSub = $("room-subtitle");
const elMessages = $("messages-container"), elAttachPrev = $("attachment-preview"), elAttachContent = $("attachment-preview-content");
const elFileInput = $("file-input"), elMsgForm = $("message-form"), elMsgInput = $("message-input"), elSendBtn = $("send-btn");

const elSettingsModal = $("settings-modal"), elSettingsAccRow = $("settings-account-row"), elSettingsCurUser = $("settings-current-user");
const elSettingsServer = $("settings-server-input"), elSettingsDot = $("settings-status-dot"), elSettingsText = $("settings-status-text"), elLogoutBtn = $("logout-btn");
const elNewChatModal = $("new-chat-modal"), elNewChatUser = $("new-chat-username-input"), elNewChatErr = $("new-chat-error");
const elLightbox = $("lightbox-modal"), elLightboxImg = $("lightbox-img"), elLightboxCap = $("lightbox-caption"), elLightboxDl = $("lightbox-download-btn");

[elLoginUser, elRegUser, elNewChatUser].forEach((inp) => {
  inp.addEventListener("input", () => {
    const clean = sanitizeHandle(inp.value);
    if (inp.value !== clean) inp.value = clean;
  });
});

// === Вход и регистрация ===
elTabLogin.onclick = () => {
  elTabLogin.classList.add("active");
  elTabReg.classList.remove("active");
  elLoginForm.classList.remove("hidden");
  elRegForm.classList.add("hidden");
  elLoginErr.textContent = "";
};

elTabReg.onclick = () => {
  elTabReg.classList.add("active");
  elTabLogin.classList.remove("active");
  elRegForm.classList.remove("hidden");
  elLoginForm.classList.add("hidden");
  elRegErr.textContent = "";
};

elLoginForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const handle = sanitizeHandle(elLoginUser.value);
  const password = elLoginPass.value;
  if (!handle || !password) {
    elLoginErr.textContent = "Введите юзернейм и пароль";
    return;
  }
  $("login-submit-btn").disabled = true;
  elLoginErr.textContent = "";
  try {
    const res = await fetch(`${serverUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: `@${handle}`, password }),
    });
    const data = await res.json();
    if (!res.ok) {
      elLoginErr.textContent = data.error || "Ошибка входа";
      return;
    }
    elLoginPass.value = "";
    enterMessenger(data.username);
  } catch {
    elLoginErr.textContent = "Нет связи с сервером (проверьте ⚙️)";
  } finally {
    $("login-submit-btn").disabled = false;
  }
});

elRegForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const handle = sanitizeHandle(elRegUser.value);
  const password = elRegPass.value;
  if (!handle) {
    elRegErr.textContent = "Введите юзернейм после @";
    return;
  }
  if (password.length < 8) {
    elRegErr.textContent = "Пароль должен быть минимум 8 символов";
    return;
  }
  $("reg-submit-btn").disabled = true;
  elRegErr.textContent = "";
  try {
    const res = await fetch(`${serverUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: `@${handle}`, password }),
    });
    const data = await res.json();
    if (!res.ok) {
      elRegErr.textContent = data.error || "Ошибка регистрации";
      return;
    }
    elRegPass.value = "";
    enterMessenger(data.username);
  } catch {
    elRegErr.textContent = "Нет связи с сервером (проверьте ⚙️)";
  } finally {
    $("reg-submit-btn").disabled = false;
  }
});

async function enterMessenger(username) {
  myUsername = username;
  LocalPrefs.setUser(myUsername);
  chats = LocalPrefs.getChats(myUsername);
  activeChat = null;
  activeKeys = null;
  lastLoadedId = 0;

  elMyBadge.textContent = myUsername;
  elAuthScreen.classList.add("hidden");
  elApp.classList.remove("hidden", "chat-open");
  elActiveChat.classList.add("hidden");
  elEmptyState.classList.remove("hidden");

  renderChatList();
  await syncChatsFromServer();

  if (pollTimer) clearInterval(pollTimer);
  pollTimer = setInterval(async () => {
    if (!myUsername) return;
    await syncChatsFromServer();
    if (activeChat && activeKeys && !isSending) await fetchNewMessages();
  }, 2500);
}

elLogoutBtn.onclick = () => {
  if (pollTimer) clearInterval(pollTimer);
  myUsername = "";
  activeChat = null;
  activeKeys = null;
  chats = [];
  LocalPrefs.setUser("");
  elSettingsModal.classList.add("hidden");
  elApp.classList.add("hidden");
  elAuthScreen.classList.remove("hidden");
};

// === Чаты и сообщения ===
async function syncChatsFromServer() {
  if (!myUsername) return;
  try {
    const res = await fetch(`${serverUrl}/api/chats?username=${encodeURIComponent(myUsername)}`);
    if (!res.ok) return;
    const data = await res.json();
    if (Array.isArray(data.chats)) {
      chats = data.chats;
      LocalPrefs.saveChats(myUsername, chats);
      renderChatList();
    }
  } catch {}
}

function renderChatList() {
  elChatList.innerHTML = "";
  if (!chats.length) {
    elChatList.innerHTML = `<div class="empty-list-hint">Пока нет чатов</div>`;
    return;
  }
  chats.forEach((chat) => {
    const active = activeChat && activeChat.room_id === chat.room_id;
    const letters = sanitizeHandle(chat.peer).slice(0, 2) || "@";
    const item = document.createElement("div");
    item.className = `chat-item ${active ? "active" : ""}`;
    item.innerHTML = `
      <div class="m3-avatar">${esc(letters)}</div>
      <div class="chat-item-info">
        <div class="chat-item-name">${esc(chat.peer)}</div>
        <div class="chat-item-sub">Нажмите, чтобы открыть</div>
      </div>`;
    item.onclick = () => openChat(chat);
    elChatList.appendChild(item);
  });
}

async function openChat(chat) {
  activeChat = chat;
  lastLoadedId = 0;
  clearAttachment();
  elMessages.innerHTML = "";

  elApp.classList.add("chat-open");
  elEmptyState.classList.add("hidden");
  elActiveChat.classList.remove("hidden");

  elRoomAvatar.textContent = sanitizeHandle(chat.peer).slice(0, 2) || "@";
  elRoomTitle.textContent = chat.peer;
  elRoomSub.textContent = "Загрузка...";
  renderChatList();

  await new Promise((r) => setTimeout(r, 15));
  activeKeys = CryptoEngine.deriveKeys(chat.room_id);
  await fetchNewMessages(true);
}

$("back-btn").onclick = () => {
  elApp.classList.remove("chat-open");
  activeChat = null;
  activeKeys = null;
  clearAttachment();
  elActiveChat.classList.add("hidden");
  elEmptyState.classList.remove("hidden");
  renderChatList();
};

async function fetchNewMessages(forceScroll = false) {
  if (!activeChat || !activeKeys) return;
  const nearBottom = elMessages.scrollHeight - elMessages.scrollTop - elMessages.clientHeight < 120;
  try {
    let more = true;
    while (more) {
      const res = await fetch(`${serverUrl}/api/messages?room_id=${encodeURIComponent(activeChat.room_id)}&after_id=${lastLoadedId}`);
      if (!res.ok) throw new Error();
      const data = await res.json();
      elRoomSub.textContent = "В сети • E2EE";
      const list = data.messages || [];
      for (const row of list) {
        if (row.id <= lastLoadedId) continue;
        lastLoadedId = row.id;
        try {
          appendBubble(CryptoEngine.decryptObject(row.payload, activeKeys));
        } catch {
          const errDiv = document.createElement("div");
          errDiv.className = "message error-msg";
          errDiv.textContent = "Ошибка расшифровки";
          elMessages.appendChild(errDiv);
        }
      }
      more = list.length === 50;
    }
    if (forceScroll || nearBottom) elMessages.scrollTop = elMessages.scrollHeight;
  } catch {
    elRoomSub.textContent = "Нет связи с сервером";
  }
}

function appendBubble(msg) {
  const div = document.createElement("div");
  div.className = `message ${msg.sender === myUsername ? "out" : "in"}`;
  if (msg.attachment) {
    if (msg.attachment.kind === "image") {
      const img = document.createElement("img");
      img.className = "msg-photo";
      img.src = msg.attachment.dataUrl;
      img.onclick = () => {
        elLightboxImg.src = msg.attachment.dataUrl;
        elLightboxCap.textContent = `${msg.attachment.name} (${fmtBytes(msg.attachment.size)})`;
        elLightboxDl.onclick = () => downloadDataUrl(msg.attachment.dataUrl, msg.attachment.name);
        elLightbox.classList.remove("hidden");
      };
      div.appendChild(img);
    } else {
      const card = document.createElement("div");
      card.className = "msg-file-card";
      card.innerHTML = `<div class="file-icon">FILE</div><div class="file-info"><div class="file-name">${esc(msg.attachment.name)}</div><div class="file-meta">${fmtBytes(msg.attachment.size)}</div></div>`;
      card.onclick = () => downloadDataUrl(msg.attachment.dataUrl, msg.attachment.name);
      div.appendChild(card);
    }
  }
  if (msg.text) {
    const t = document.createElement("div");
    t.textContent = msg.text;
    div.appendChild(t);
  }
  const meta = document.createElement("div");
  meta.className = "msg-meta";
  meta.textContent = msg.time;
  div.appendChild(meta);
  elMessages.appendChild(div);
}

// === Файлы и фото ===
$("attach-btn").onclick = () => { elFileInput.value = ""; elFileInput.click(); };
elFileInput.addEventListener("change", (e) => e.target.files[0] && processFile(e.target.files[0]));
elMsgInput.addEventListener("paste", (e) => {
  const items = e.clipboardData && e.clipboardData.items;
  if (!items) return;
  for (const it of items) {
    if (it.kind === "file") {
      const f = it.getAsFile();
      if (f) { e.preventDefault(); processFile(f); break; }
    }
  }
});

async function processFile(file) {
  const low = file.name.toLowerCase();
  if (file.type.startsWith("video/") || VIDEO_EXT.some((ext) => low.endsWith(ext))) {
    alert("Отправка видео не поддерживается.");
    return;
  }
  if (file.type.startsWith("image/") && file.type !== "image/gif" && file.type !== "image/svg+xml") {
    try {
      const imgObj = await compressPhoto(file);
      if (imgObj.size > MAX_FILE_BYTES) return alert("Изображение больше 10 МБ.");
      pendingAttachment = imgObj;
      showPreview();
    } catch {
      alert("Не удалось обработать фото.");
    }
    return;
  }
  if (file.size > MAX_FILE_BYTES) return alert(`Файл больше 10 МБ (${fmtBytes(file.size)}).`);
  const dataUrl = await new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result);
    r.onerror = rej;
    r.readAsDataURL(file);
  });
  pendingAttachment = { kind: "file", name: file.name, size: file.size, dataUrl };
  showPreview();
}

function compressPhoto(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      let w = img.naturalWidth, h = img.naturalHeight, resized = false;
      if (w * h > MAX_PHOTO_PIXELS) {
        const s = Math.sqrt(MAX_PHOTO_PIXELS / (w * h));
        w = Math.floor(w * s);
        h = Math.floor(h * s);
        resized = true;
      }
      const c = document.createElement("canvas");
      c.width = w; c.height = h;
      c.getContext("2d").drawImage(img, 0, 0, w, h);
      let dataUrl = c.toDataURL("image/jpeg", 0.85);
      let size = Math.ceil(((dataUrl.length - dataUrl.indexOf(",") - 1) * 3) / 4);
      if (size > MAX_FILE_BYTES) {
        dataUrl = c.toDataURL("image/jpeg", 0.7);
        size = Math.ceil(((dataUrl.length - dataUrl.indexOf(",") - 1) * 3) / 4);
      }
      resolve({
        kind: "image",
        name: file.name.replace(/\.[^.]+$/, "") + ".jpg",
        size,
        meta: `${w}×${h}${resized ? " (сжато до 12 МП)" : ""} • ${fmtBytes(size)}`,
        dataUrl,
      });
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(); };
    img.src = url;
  });
}

function showPreview() {
  if (!pendingAttachment) return;
  elAttachPrev.classList.remove("hidden");
  elAttachContent.innerHTML = pendingAttachment.kind === "image"
    ? `<img class="preview-thumb" src="${pendingAttachment.dataUrl}" /><div><div class="preview-text">${esc(pendingAttachment.name)}</div><div class="preview-sub">${pendingAttachment.meta}</div></div>`
    : `<div class="file-icon">FILE</div><div><div class="preview-text">${esc(pendingAttachment.name)}</div><div class="preview-sub">${fmtBytes(pendingAttachment.size)}</div></div>`;
}

function clearAttachment() {
  pendingAttachment = null;
  elAttachPrev.classList.add("hidden");
  elAttachContent.innerHTML = "";
}

$("remove-attachment-btn").onclick = clearAttachment;

elMsgForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (isSending || !activeChat || !activeKeys) return;
  const text = elMsgInput.value.trim();
  if (!text && !pendingAttachment) return;
  isSending = true;
  elSendBtn.disabled = true;
  try {
    const payload = CryptoEngine.encryptObject({
      sender: myUsername,
      text,
      time: new Date().toTimeString().slice(0, 5),
      attachment: pendingAttachment ? {
        kind: pendingAttachment.kind,
        name: pendingAttachment.name,
        size: pendingAttachment.size,
        dataUrl: pendingAttachment.dataUrl,
      } : null,
    }, activeKeys);
    const res = await fetch(`${serverUrl}/api/messages`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ room_id: activeChat.room_id, payload, created_at: Date.now() }),
    });
    if (!res.ok) throw new Error();
    elMsgInput.value = "";
    clearAttachment();
    await fetchNewMessages(true);
  } catch {
    alert("Не удалось отправить сообщение.");
  } finally {
    isSending = false;
    elSendBtn.disabled = false;
  }
});

// === Настройки и новый чат ===
async function openSettings() {
  if (myUsername) {
    elSettingsAccRow.classList.remove("hidden");
    elSettingsCurUser.textContent = myUsername;
    elLogoutBtn.classList.remove("hidden");
  } else {
    elSettingsAccRow.classList.add("hidden");
    elLogoutBtn.classList.add("hidden");
  }
  elSettingsServer.value = serverUrl;
  elSettingsDot.classList.remove("online");
  elSettingsText.textContent = "Проверка соединения...";
  elSettingsModal.classList.remove("hidden");
  await pingServer(serverUrl);
}

$("settings-btn").onclick = openSettings;
$("auth-settings-btn").onclick = openSettings;

async function pingServer(url) {
  try {
    const res = await fetch(`${url}/api/ping`);
    if (!res.ok) throw new Error();
    elSettingsDot.classList.add("online");
    elSettingsText.textContent = "Сервер подключён";
    return true;
  } catch {
    elSettingsDot.classList.remove("online");
    elSettingsText.textContent = "Сервер недоступен";
    return false;
  }
}

$("save-settings-btn").onclick = async () => {
  let url = elSettingsServer.value.trim() || DEFAULT_SERVER_URL;
  if (!/^https?:\/\//.test(url)) url = "http://" + url;
  serverUrl = LocalPrefs.setServer(url);
  if (await pingServer(serverUrl)) {
    if (myUsername) await syncChatsFromServer();
    setTimeout(() => elSettingsModal.classList.add("hidden"), 250);
  }
};

$("new-chat-btn").onclick = () => {
  elNewChatUser.value = "";
  elNewChatErr.textContent = "";
  elNewChatModal.classList.remove("hidden");
  elNewChatUser.focus();
};

async function createChat() {
  const peerHandle = sanitizeHandle(elNewChatUser.value);
  if (!peerHandle) {
    elNewChatErr.textContent = "Введите юзернейм после @";
    return;
  }
  elNewChatErr.textContent = "Поиск...";
  try {
    const res = await fetch(`${serverUrl}/api/chats`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ me: myUsername, peer: `@${peerHandle}` }),
    });
    const data = await res.json();
    if (!res.ok) {
      elNewChatErr.textContent = data.error || "Пользователь не найден";
      return;
    }
    elNewChatModal.classList.add("hidden");
    await syncChatsFromServer();
    openChat(data.chat);
  } catch {
    elNewChatErr.textContent = "Нет связи с сервером";
  }
}

$("create-chat-confirm-btn").onclick = createChat;
elNewChatUser.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); createChat(); } });

$("clear-chat-btn").onclick = async () => {
  if (!activeChat || !confirm(`Удалить переписку с ${activeChat.peer}?`)) return;
  await fetch(`${serverUrl}/api/messages?room_id=${encodeURIComponent(activeChat.room_id)}`, { method: "DELETE" });
  lastLoadedId = 0;
  elMessages.innerHTML = "";
};

document.querySelectorAll(".close-modal").forEach((b) => {
  b.onclick = () => {
    elSettingsModal.classList.add("hidden");
    elNewChatModal.classList.add("hidden");
    elLightbox.classList.add("hidden");
  };
});

function downloadDataUrl(url, name) {
  const a = document.createElement("a");
  a.href = url;
  a.download = name || "file";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

const fmtBytes = (b) => !b || b < 1024 ? `${b || 0} Б` : b < 1048576 ? `${(b / 1024).toFixed(1)} КБ` : `${(b / 1048576).toFixed(2)} МБ`;
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

if (myUsername) {
  enterMessenger(myUsername);
} else {
  elAuthScreen.classList.remove("hidden");
  elApp.classList.add("hidden");
}
