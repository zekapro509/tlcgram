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

  function rotr(x, n) {
    return (x >>> n) | (x << (32 - n));
  }

  function rotl(x, n) {
    return (x << n) | (x >>> (32 - n));
  }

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
      for (let i = 0; i < 16; i++) {
        w[i] = view.getUint32(offset + i * 4, false);
      }
      for (let i = 16; i < 64; i++) {
        const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
        const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
      }

      let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
      for (let i = 0; i < 64; i++) {
        const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
        const ch = (e & f) ^ (~e & g);
        const temp1 = (h + S1 + ch + K[i] + w[i]) >>> 0;
        const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const temp2 = (S0 + maj) >>> 0;

        h = g; g = f; f = e; e = (d + temp1) >>> 0;
        d = c; c = b; b = a; a = (temp1 + temp2) >>> 0;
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
    let k = key.length > 64 ? sha256(key) : key;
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
    const innerHash = sha256(inner);

    const outer = new Uint8Array(64 + 32);
    outer.set(opad);
    outer.set(innerHash, 64);
    return sha256(outer);
  }

  function deriveKeys(password, roomId) {
    const enc = new TextEncoder();
    const passBytes = enc.encode(password);
    const saltBytes = enc.encode("tlcgram_vault_" + roomId);
    const out = new Uint8Array(64);

    for (let block = 1; block <= 2; block++) {
      const saltBlock = new Uint8Array(saltBytes.length + 4);
      saltBlock.set(saltBytes);
      new DataView(saltBlock.buffer).setUint32(saltBytes.length, block, false);

      let u = hmacSha256(passBytes, saltBlock);
      const t = new Uint8Array(u);
      for (let i = 1; i < 8000; i++) {
        u = hmacSha256(passBytes, u);
        for (let j = 0; j < 32; j++) t[j] ^= u[j];
      }
      out.set(t, (block - 1) * 32);
    }

    return {
      encKey: out.slice(0, 32),
      macKey: out.slice(32, 64),
    };
  }

  function chacha20Xor(key32, nonce12, data) {
    const out = new Uint8Array(data.length);
    const keyView = new DataView(key32.buffer, key32.byteOffset, 32);
    const nonceView = new DataView(nonce12.buffer, nonce12.byteOffset, 12);

    const state = new Uint32Array(16);
    state[0] = 0x61707865;
    state[1] = 0x3320646e;
    state[2] = 0x79622d32;
    state[3] = 0x6b206574;
    for (let i = 0; i < 8; i++) state[4 + i] = keyView.getUint32(i * 4, true);
    state[13] = nonceView.getUint32(0, true);
    state[14] = nonceView.getUint32(4, true);
    state[15] = nonceView.getUint32(8, true);

    const working = new Uint32Array(16);
    const keystreamBytes = new Uint8Array(working.buffer);

    function qr(x, a, b, c, d) {
      x[a] = (x[a] + x[b]) >>> 0; x[d] = rotl(x[d] ^ x[a], 16);
      x[c] = (x[c] + x[d]) >>> 0; x[b] = rotl(x[b] ^ x[c], 12);
      x[a] = (x[a] + x[b]) >>> 0; x[d] = rotl(x[d] ^ x[a], 8);
      x[c] = (x[c] + x[d]) >>> 0; x[b] = rotl(x[b] ^ x[c], 7);
    }

    let counter = 1;
    for (let offset = 0; offset < data.length; offset += 64) {
      state[12] = counter >>> 0;
      counter++;
      working.set(state);

      for (let r = 0; r < 10; r++) {
        qr(working, 0, 4, 8, 12);
        qr(working, 1, 5, 9, 13);
        qr(working, 2, 6, 10, 14);
        qr(working, 3, 7, 11, 15);
        qr(working, 0, 5, 10, 15);
        qr(working, 1, 6, 11, 12);
        qr(working, 2, 7, 8, 13);
        qr(working, 3, 4, 9, 14);
      }

      for (let i = 0; i < 16; i++) working[i] = (working[i] + state[i]) >>> 0;

      const blockLen = Math.min(64, data.length - offset);
      for (let i = 0; i < blockLen; i++) {
        out[offset + i] = data[offset + i] ^ keystreamBytes[i];
      }
    }
    return out;
  }

  function bytesToBase64(bytes) {
    let binary = "";
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
      const slice = bytes.subarray(i, i + chunkSize);
      binary += String.fromCharCode.apply(null, slice);
    }
    return btoa(binary);
  }

  function base64ToBytes(b64) {
    const binary = atob(b64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
  }

  function encryptObject(obj, keys) {
    const plainBytes = new TextEncoder().encode(JSON.stringify(obj));
    const nonce = window.crypto.getRandomValues(new Uint8Array(12));
    const cipherBytes = chacha20Xor(keys.encKey, nonce, plainBytes);

    const authInput = new Uint8Array(12 + cipherBytes.length);
    authInput.set(nonce);
    authInput.set(cipherBytes, 12);
    const mac = hmacSha256(keys.macKey, authInput);

    return {
      v: 2,
      n: bytesToBase64(nonce),
      m: bytesToBase64(mac),
      c: bytesToBase64(cipherBytes),
    };
  }

  function decryptObject(payload, keys) {
    const nonce = base64ToBytes(payload.n);
    const mac = base64ToBytes(payload.m);
    const cipherBytes = base64ToBytes(payload.c);

    const authInput = new Uint8Array(12 + cipherBytes.length);
    authInput.set(nonce);
    authInput.set(cipherBytes, 12);
    const expectedMac = hmacSha256(keys.macKey, authInput);

    let diff = 0;
    for (let i = 0; i < 32; i++) diff |= mac[i] ^ expectedMac[i];
    if (diff !== 0) throw new Error("Неверный ключ расшифровки");

    const plainBytes = chacha20Xor(keys.encKey, nonce, cipherBytes);
    return JSON.parse(new TextDecoder().decode(plainBytes));
  }

  return { deriveKeys, encryptObject, decryptObject };
})();

// === Константы ограничений вложений ===
const MAX_PHOTO_PIXELS = 12_000_000; // 12 мегапикселей
const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 МБ
const VIDEO_EXTENSIONS = [".mp4", ".mov", ".avi", ".mkv", ".webm", ".wmv", ".flv", ".3gp", ".m4v"];

// === Локальные настройки браузера ===
const LocalPrefs = {
  getNickname() {
    return localStorage.getItem("tlcgram_nick") || "tlc zekapro509";
  },
  setNickname(nick) {
    localStorage.setItem("tlcgram_nick", nick);
  },
  getServerUrl() {
    return localStorage.getItem("tlcgram_server_url") || "";
  },
  setServerUrl(url) {
    localStorage.setItem("tlcgram_server_url", url.replace(/\/+$/, ""));
  },
  getRooms() {
    return JSON.parse(localStorage.getItem("tlcgram_rooms") || "[]");
  },
  saveRooms(rooms) {
    localStorage.setItem("tlcgram_rooms", JSON.stringify(rooms));
  },
};

// === Состояние приложения ===
let myNickname = LocalPrefs.getNickname();
let serverUrl = LocalPrefs.getServerUrl();
let rooms = LocalPrefs.getRooms();

let activeRoom = null;
let activeKeys = null;
let lastLoadedId = 0;
let pendingAttachment = null;
let isSending = false;

// === DOM-элементы ===
const elMyNick = document.getElementById("my-nickname");
const elServerDot = document.getElementById("server-dot");
const elServerLabel = document.getElementById("server-status-label");
const elChatList = document.getElementById("chat-list");
const elEmptyState = document.getElementById("empty-state");
const elActiveChat = document.getElementById("active-chat");
const elRoomAvatar = document.getElementById("room-avatar");
const elRoomTitle = document.getElementById("room-title");
const elRoomIdBadge = document.getElementById("room-id-badge");
const elRoomSubtitle = document.getElementById("room-subtitle");
const elMessages = document.getElementById("messages-container");

const elAttachmentPreview = document.getElementById("attachment-preview");
const elAttachmentPreviewContent = document.getElementById("attachment-preview-content");
const elFileInput = document.getElementById("file-input");
const elMessageForm = document.getElementById("message-form");
const elMessageInput = document.getElementById("message-input");
const elSendBtn = document.getElementById("send-btn");

const elServerModal = document.getElementById("server-modal");
const elServerUrlInput = document.getElementById("server-url-input");
const elServerModalStatus = document.getElementById("server-modal-status");

const elRoomModal = document.getElementById("room-modal");
const elRoomNameInput = document.getElementById("room-name-input");
const elRoomIdInput = document.getElementById("room-id-input");
const elRoomSecretInput = document.getElementById("room-secret-input");
const elRoomModalStatus = document.getElementById("room-modal-status");

const elLightboxModal = document.getElementById("lightbox-modal");
const elLightboxImg = document.getElementById("lightbox-img");
const elLightboxCaption = document.getElementById("lightbox-caption");
const elLightboxDownloadBtn = document.getElementById("lightbox-download-btn");

// === Запуск ===
async function init() {
  elMyNick.textContent = myNickname;
  renderRoomList();

  if (!serverUrl) {
    elServerDot.classList.remove("online");
    elServerLabel.textContent = "Нажми ⚙️ и укажи IP сервера J1 Mini";
    openServerModal();
  } else {
    await checkServerPing();
  }

  setInterval(() => {
    if (serverUrl && activeRoom && activeKeys && !isSending) {
      fetchNewMessages();
    }
  }, 2000);
}

async function checkServerPing() {
  if (!serverUrl) return false;
  try {
    const res = await fetch(`${serverUrl}/api/ping`);
    if (!res.ok) throw new Error();
    elServerDot.classList.add("online");
    elServerLabel.textContent = `Сервер онлайн: ${serverUrl}`;
    return true;
  } catch (e) {
    elServerDot.classList.remove("online");
    elServerLabel.textContent = `Нет связи: ${serverUrl}`;
    return false;
  }
}

function renderRoomList() {
  elChatList.innerHTML = "";
  if (rooms.length === 0) {
    elChatList.innerHTML = `<div style="padding:20px;color:#7f91a4;font-size:13px;text-align:center;">Нет сохранённых чатов</div>`;
    return;
  }

  rooms.forEach((room) => {
    const isSelected = activeRoom && activeRoom.id === room.id;
    const item = document.createElement("div");
    item.className = `chat-item ${isSelected ? "active" : ""}`;
    item.innerHTML = `
      <div class="avatar">${escapeHtml(room.name.slice(0, 2))}</div>
      <div class="chat-item-info">
        <div class="chat-item-top">
          <span class="chat-item-name">${escapeHtml(room.name)}</span>
          <span class="chat-item-id">#${escapeHtml(room.id)}</span>
        </div>
        <div class="chat-item-preview">Сервер J1 Mini • E2EE</div>
      </div>
    `;
    item.onclick = () => openRoom(room);
    elChatList.appendChild(item);
  });
}

async function openRoom(room) {
  if (!serverUrl) {
    openServerModal();
    return;
  }

  activeRoom = room;
  lastLoadedId = 0;
  clearAttachment();
  elMessages.innerHTML = "";

  elEmptyState.classList.add("hidden");
  elActiveChat.classList.remove("hidden");

  elRoomAvatar.textContent = room.name.slice(0, 2);
  elRoomTitle.textContent = room.name;
  elRoomIdBadge.textContent = `ID: ${room.id}`;
  elRoomSubtitle.textContent = "Расшифровка сообщений...";

  renderRoomList();

  await new Promise((r) => setTimeout(r, 20));
  activeKeys = CryptoEngine.deriveKeys(room.secret, room.id);
  await fetchNewMessages(true);
}

async function fetchNewMessages(forceScroll = false) {
  if (!serverUrl || !activeRoom || !activeKeys) return;

  const wasNearBottom =
    elMessages.scrollHeight - elMessages.scrollTop - elMessages.clientHeight < 120;

  try {
    let keepFetching = true;
    while (keepFetching) {
      const url = `${serverUrl}/api/messages?room_id=${encodeURIComponent(activeRoom.id)}&after_id=${lastLoadedId}`;
      const res = await fetch(url);
      if (!res.ok) throw new Error();

      const data = await res.json();
      elServerDot.classList.add("online");
      elRoomSubtitle.textContent = "Подключено к серверу J1 Mini • E2EE";

      const list = data.messages || [];
      if (list.length > 0) {
        for (const row of list) {
          if (row.id <= lastLoadedId) continue;
          lastLoadedId = row.id;

          try {
            const decrypted = CryptoEngine.decryptObject(row.payload, activeKeys);
            appendMessageBubble(decrypted);
          } catch (err) {
            appendErrorBubble("⚠️ Сообщение зашифровано другим секретным ключом");
          }
        }
      }

      keepFetching = list.length === 50;
    }

    if (forceScroll || wasNearBottom) {
      elMessages.scrollTop = elMessages.scrollHeight;
    }
  } catch (e) {
    elServerDot.classList.remove("online");
    elRoomSubtitle.textContent = "⚠️ Нет связи с сервером J1 Mini";
  }
}

function appendMessageBubble(msg) {
  const isMe = msg.sender === myNickname;
  const div = document.createElement("div");
  div.className = `message ${isMe ? "out" : "in"}`;

  if (!isMe) {
    const author = document.createElement("div");
    author.className = "msg-author";
    author.textContent = msg.sender;
    div.appendChild(author);
  }

  if (msg.attachment) {
    if (msg.attachment.kind === "image") {
      const img = document.createElement("img");
      img.className = "msg-photo";
      img.src = msg.attachment.dataUrl;
      img.alt = msg.attachment.name || "Фото";
      img.onclick = () => openLightbox(msg.attachment);
      div.appendChild(img);
    } else if (msg.attachment.kind === "file") {
      const card = document.createElement("div");
      card.className = "msg-file-card";
      card.title = "Нажми, чтобы скачать файл";
      card.innerHTML = `
        <div class="file-icon">📄</div>
        <div class="file-info">
          <div class="file-name">${escapeHtml(msg.attachment.name)}</div>
          <div class="file-meta">${formatBytes(msg.attachment.size)} • Нажми для скачивания</div>
        </div>
      `;
      card.onclick = () => downloadDataUrl(msg.attachment.dataUrl, msg.attachment.name);
      div.appendChild(card);
    }
  }

  if (msg.text) {
    const textDiv = document.createElement("div");
    textDiv.textContent = msg.text;
    div.appendChild(textDiv);
  }

  const meta = document.createElement("div");
  meta.className = "msg-meta";
  meta.innerHTML = `<span>🔒</span><span>${escapeHtml(msg.time)}</span>`;
  div.appendChild(meta);

  elMessages.appendChild(div);
}

function appendErrorBubble(text) {
  const div = document.createElement("div");
  div.className = "message error-msg";
  div.textContent = text;
  elMessages.appendChild(div);
}

// === Обработка фото (сжатие до 12 МП) и файлов (до 10 МБ, без видео) ===
document.getElementById("attach-btn").onclick = () => {
  elFileInput.value = "";
  elFileInput.click();
};

elFileInput.addEventListener("change", async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  await processSelectedFile(file);
});

elMessageInput.addEventListener("paste", async (e) => {
  const items = e.clipboardData && e.clipboardData.items;
  if (!items) return;
  for (const item of items) {
    if (item.kind === "file") {
      const file = item.getAsFile();
      if (file) {
        e.preventDefault();
        await processSelectedFile(file);
        return;
      }
    }
  }
});

async function processSelectedFile(file) {
  const lowerName = file.name.toLowerCase();

  const isVideo =
    file.type.startsWith("video/") ||
    VIDEO_EXTENSIONS.some((ext) => lowerName.endsWith(ext));

  if (isVideo) {
    alert("Отправка видео отключена. Можно отправлять только фото и обычные файлы до 10 МБ.");
    return;
  }

  const isCompressibleImage =
    file.type.startsWith("image/") && file.type !== "image/gif" && file.type !== "image/svg+xml";

  if (isCompressibleImage) {
    try {
      const compressed = await compressImageTo12MP(file);
      if (compressed.size > MAX_FILE_BYTES) {
        alert("Даже после сжатия фото весит больше 10 МБ. Выбери файл поменьше.");
        return;
      }
      pendingAttachment = compressed;
      showAttachmentPreview();
    } catch (err) {
      alert("Не удалось обработать изображение.");
    }
    return;
  }

  if (file.size > MAX_FILE_BYTES) {
    alert(`Файл слишком большой (${formatBytes(file.size)}). Максимальный размер — 10 МБ.`);
    return;
  }

  const dataUrl = await readFileAsDataUrl(file);
  pendingAttachment = {
    kind: "file",
    name: file.name,
    size: file.size,
    dataUrl,
  };
  showAttachmentPreview();
}

function compressImageTo12MP(file) {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();

    img.onload = () => {
      URL.revokeObjectURL(objectUrl);

      let width = img.naturalWidth;
      let height = img.naturalHeight;
      const totalPixels = width * height;
      let wasResized = false;

      if (totalPixels > MAX_PHOTO_PIXELS) {
        const scale = Math.sqrt(MAX_PHOTO_PIXELS / totalPixels);
        width = Math.floor(width * scale);
        height = Math.floor(height * scale);
        wasResized = true;
      }

      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(img, 0, 0, width, height);

      let quality = 0.85;
      let dataUrl = canvas.toDataURL("image/jpeg", quality);
      let byteSize = estimateDataUrlBytes(dataUrl);

      if (byteSize > MAX_FILE_BYTES) {
        quality = 0.7;
        dataUrl = canvas.toDataURL("image/jpeg", quality);
        byteSize = estimateDataUrlBytes(dataUrl);
      }

      const mp = ((width * height) / 1_000_000).toFixed(1);
      const cleanName = file.name.replace(/\.[^.]+$/, "") + ".jpg";

      resolve({
        kind: "image",
        name: cleanName,
        size: byteSize,
        width,
        height,
        mp,
        wasResized,
        dataUrl,
      });
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("Ошибка чтения фото"));
    };

    img.src = objectUrl;
  });
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function estimateDataUrlBytes(dataUrl) {
  const commaIdx = dataUrl.indexOf(",");
  if (commaIdx === -1) return dataUrl.length;
  return Math.ceil(((dataUrl.length - commaIdx - 1) * 3) / 4);
}

function showAttachmentPreview() {
  if (!pendingAttachment) return;
  elAttachmentPreview.classList.remove("hidden");

  if (pendingAttachment.kind === "image") {
    const resizeNote = pendingAttachment.wasResized ? "сжато до 12 МП" : `${pendingAttachment.mp} МП`;
    elAttachmentPreviewContent.innerHTML = `
      <img class="preview-thumb" src="${pendingAttachment.dataUrl}" alt="Превью" />
      <div>
        <div class="preview-text">${escapeHtml(pendingAttachment.name)}</div>
        <div class="preview-sub">${pendingAttachment.width}×${pendingAttachment.height} (${resizeNote}) • ${formatBytes(pendingAttachment.size)}</div>
      </div>
    `;
  } else {
    elAttachmentPreviewContent.innerHTML = `
      <div class="file-icon">📄</div>
      <div>
        <div class="preview-text">${escapeHtml(pendingAttachment.name)}</div>
        <div class="preview-sub">Файл • ${formatBytes(pendingAttachment.size)}</div>
      </div>
    `;
  }
}

function clearAttachment() {
  pendingAttachment = null;
  elAttachmentPreview.classList.add("hidden");
  elAttachmentPreviewContent.innerHTML = "";
}

document.getElementById("remove-attachment-btn").onclick = clearAttachment;

// === Отправка сообщения ===
elMessageForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (isSending || !activeRoom || !activeKeys || !serverUrl) return;

  const text = elMessageInput.value.trim();
  if (!text && !pendingAttachment) return;

  isSending = true;
  elSendBtn.disabled = true;

  const msgObj = {
    sender: myNickname,
    text,
    time: getCurrentTime(),
    attachment: pendingAttachment
      ? {
          kind: pendingAttachment.kind,
          name: pendingAttachment.name,
          size: pendingAttachment.size,
          dataUrl: pendingAttachment.dataUrl,
        }
      : null,
  };

  try {
    const encryptedPayload = CryptoEngine.encryptObject(msgObj, activeKeys);
    const res = await fetch(`${serverUrl}/api/messages`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        room_id: activeRoom.id,
        payload: encryptedPayload,
        created_at: Date.now(),
      }),
    });

    if (!res.ok) throw new Error();

    elMessageInput.value = "";
    clearAttachment();
    await fetchNewMessages(true);
  } catch (err) {
    alert("Ошибка отправки: проверь, что сервер на Galaxy J1 Mini запущен и в настройках сайта разрешён небезопасный контент.");
  } finally {
    isSending = false;
    elSendBtn.disabled = false;
  }
});

// === Лайтбокс и скачивание ===
function openLightbox(attachment) {
  elLightboxImg.src = attachment.dataUrl;
  elLightboxCaption.textContent = `${attachment.name} (${formatBytes(attachment.size)})`;
  elLightboxDownloadBtn.onclick = () => downloadDataUrl(attachment.dataUrl, attachment.name);
  elLightboxModal.classList.remove("hidden");
}

function downloadDataUrl(dataUrl, filename) {
  const link = document.createElement("a");
  link.href = dataUrl;
  link.download = filename || "file";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

// === Модальные окна и управление чатами ===
function openServerModal() {
  elServerUrlInput.value = serverUrl || "http://192.168.1.";
  elServerModalStatus.textContent = "";
  elServerModal.classList.remove("hidden");
}

document.getElementById("server-settings-btn").onclick = openServerModal;

async function handleSaveServer() {
  let val = elServerUrlInput.value.trim();
  if (!val) return;
  if (!val.startsWith("http://") && !val.startsWith("https://")) {
    val = "http://" + val;
  }
  serverUrl = val.replace(/\/+$/, "");
  LocalPrefs.setServerUrl(serverUrl);
  elServerModalStatus.textContent = "Проверка связи...";

  const ok = await checkServerPing();
  if (ok) {
    elServerModalStatus.textContent = "✅ Связь с сервером J1 Mini есть!";
    setTimeout(() => elServerModal.classList.add("hidden"), 600);
    if (activeRoom) openRoom(activeRoom);
  } else {
    const isHttpsPage = window.location.protocol === "https:" && serverUrl.startsWith("http://");
    elServerModalStatus.textContent = isHttpsPage
      ? "❌ Браузер заблокировал HTTP с HTTPS-страницы GitHub Pages. Разреши «Небезопасный контент» в настройках сайта (значок слева от адресной строки)."
      : "❌ Сервер не отвечает. Проверь IP, порт 8080 и Wi-Fi.";
  }
}

document.getElementById("save-server-btn").onclick = handleSaveServer;
elServerUrlInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    e.preventDefault();
    handleSaveServer();
  }
});

document.getElementById("new-room-btn").onclick = () => {
  elRoomNameInput.value = "";
  elRoomIdInput.value = "";
  elRoomSecretInput.value = "";
  elRoomModalStatus.textContent = "";
  elRoomModal.classList.remove("hidden");
};

document.getElementById("gen-room-id-btn").onclick = () => {
  const rand = Math.random().toString(36).substring(2, 8);
  elRoomIdInput.value = `tlc-${rand}`;
};

document.getElementById("join-room-btn").onclick = () => {
  const name = elRoomNameInput.value.trim() || "Чат tlcgram";
  const id = elRoomIdInput.value.trim();
  const secret = elRoomSecretInput.value.trim();

  if (!id || !secret) {
    elRoomModalStatus.textContent = "Заполни ID комнаты и секретный ключ!";
    return;
  }

  let existing = rooms.find((r) => r.id === id);
  if (existing) {
    existing.name = name;
    existing.secret = secret;
  } else {
    existing = { id, name, secret };
    rooms.unshift(existing);
  }

  LocalPrefs.saveRooms(rooms);
  elRoomModal.classList.add("hidden");
  openRoom(existing);
};

document.getElementById("share-room-btn").onclick = () => {
  if (!activeRoom) return;
  const info = `Вход в tlcgram (${window.location.href}):\nСервер: ${serverUrl}\nID комнаты: ${activeRoom.id}\nСекретный ключ: ${activeRoom.secret}`;
  navigator.clipboard.writeText(info);
  alert("Данные для входа в чат скопированы в буфер обмена!");
};

document.getElementById("clear-chat-btn").onclick = async () => {
  if (!activeRoom || !serverUrl) return;
  if (!confirm("Удалить всю переписку и файлы этой комнаты с сервера J1 Mini?")) return;

  await fetch(`${serverUrl}/api/messages?room_id=${encodeURIComponent(activeRoom.id)}`, {
    method: "DELETE",
  });
  lastLoadedId = 0;
  elMessages.innerHTML = "";
};

document.getElementById("edit-nick-btn").onclick = () => {
  const next = prompt("Введи свой никнейм:", myNickname);
  if (next && next.trim()) {
    myNickname = next.trim();
    LocalPrefs.setNickname(myNickname);
    elMyNick.textContent = myNickname;
  }
};

document.querySelectorAll(".close-modal").forEach((btn) => {
  btn.onclick = () => {
    elServerModal.classList.add("hidden");
    elRoomModal.classList.add("hidden");
    elLightboxModal.classList.add("hidden");
  };
});

function formatBytes(bytes) {
  if (!bytes || bytes < 1024) return `${bytes || 0} Б`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} КБ`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} МБ`;
}

function getCurrentTime() {
  return new Date().toTimeString().slice(0, 5);
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

init();
