// === Утилиты кодирования (поддержка кириллицы в Base64) ===
function toBase64(str) {
  const bytes = new TextEncoder().encode(str);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function fromBase64(b64) {
  const binary = atob(b64.trim());
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

// === Модуль сквозного шифрования (ECDH P-256 + AES-GCM 256) ===
const CryptoEngine = {
  async generateKeyPair() {
    return await window.crypto.subtle.generateKey(
      { name: "ECDH", namedCurve: "P-256" },
      true,
      ["deriveKey"]
    );
  },

  async exportPublicKey(publicKey) {
    return await window.crypto.subtle.exportKey("jwk", publicKey);
  },

  async deriveSharedKey(privateKey, peerPublicKeyJwk) {
    const peerPublicKey = await window.crypto.subtle.importKey(
      "jwk",
      peerPublicKeyJwk,
      { name: "ECDH", namedCurve: "P-256" },
      false,
      []
    );

    return await window.crypto.subtle.deriveKey(
      { name: "ECDH", public: peerPublicKey },
      privateKey,
      { name: "AES-GCM", length: 256 },
      false,
      ["encrypt", "decrypt"]
    );
  },

  async computeFingerprint(myJwk, peerJwk) {
    // Сортируем ключи, чтобы отпечаток был одинаковым у обоих собеседников
    const pair = [JSON.stringify(myJwk), JSON.stringify(peerJwk)].sort().join("|");
    const hashBuffer = await window.crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(pair)
    );
    const hex = Array.from(new Uint8Array(hashBuffer))
      .slice(0, 8)
      .map((b) => b.toString(16).padStart(2, "0").toUpperCase())
      .join("");
    return `${hex.slice(0, 4)}-${hex.slice(4, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}`;
  },

  async encrypt(text, aesKey) {
    const iv = window.crypto.getRandomValues(new Uint8Array(12));
    const encoded = new TextEncoder().encode(text);
    const ciphertext = await window.crypto.subtle.encrypt(
      { name: "AES-GCM", iv },
      aesKey,
      encoded
    );
    return {
      iv: Array.from(iv),
      data: Array.from(new Uint8Array(ciphertext)),
    };
  },

  async decrypt(ivArr, dataArr, aesKey) {
    const iv = new Uint8Array(ivArr);
    const data = new Uint8Array(dataArr);
    const decrypted = await window.crypto.subtle.decrypt(
      { name: "AES-GCM", iv },
      aesKey,
      data
    );
    return new TextDecoder().decode(decrypted);
  },
};

// === Локальное хранилище в памяти устройства (localStorage) ===
const Storage = {
  getNickname() {
    return localStorage.getItem("tlcgram_nick") || "tlc zekapro509";
  },
  setNickname(nick) {
    localStorage.setItem("tlcgram_nick", nick);
  },
  getChats() {
    return JSON.parse(localStorage.getItem("tlcgram_chats") || "[]");
  },
  saveChats(chats) {
    localStorage.setItem("tlcgram_chats", JSON.stringify(chats));
  },
  getMessages(chatId) {
    return JSON.parse(localStorage.getItem(`tlcgram_msgs_${chatId}`) || "[]");
  },
  addMessage(chatId, msgObj) {
    const msgs = this.getMessages(chatId);
    msgs.push(msgObj);
    localStorage.setItem(`tlcgram_msgs_${chatId}`, JSON.stringify(msgs));
  },
  clearMessages(chatId) {
    localStorage.removeItem(`tlcgram_msgs_${chatId}`);
  },
};

// === Состояние приложения ===
let myNickname = Storage.getNickname();
let chats = Storage.getChats();
let activeChatId = null;
let reconnectingChatId = null;

let pc = null;
let dataChannel = null;
let myKeyPair = null;
let myPublicJwk = null;
let sharedAesKey = null;
let isConnected = false;

const rtcConfig = {
  iceServers: [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" },
  ],
};

// === DOM-элементы ===
const elMyNick = document.getElementById("my-nickname");
const elChatList = document.getElementById("chat-list");
const elEmptyState = document.getElementById("empty-state");
const elActiveChat = document.getElementById("active-chat");
const elPeerAvatar = document.getElementById("peer-avatar");
const elPeerName = document.getElementById("peer-name");
const elPeerStatus = document.getElementById("peer-status");
const elFingerprint = document.getElementById("key-fingerprint");
const elMessages = document.getElementById("messages-container");
const elMessageForm = document.getElementById("message-form");
const elMessageInput = document.getElementById("message-input");
const elSendBtn = document.getElementById("send-btn");

const elModal = document.getElementById("p2p-modal");
const elOfferOutput = document.getElementById("offer-output");
const elAnswerInput = document.getElementById("answer-input");
const elOfferInput = document.getElementById("offer-input");
const elAnswerOutputBox = document.getElementById("answer-output-box");
const elAnswerOutput = document.getElementById("answer-output");
const elModalStatus = document.getElementById("modal-status");

// === Инициализация ===
async function init() {
  elMyNick.textContent = myNickname;
  myKeyPair = await CryptoEngine.generateKeyPair();
  myPublicJwk = await CryptoEngine.exportPublicKey(myKeyPair.publicKey);
  renderChatList();
}

function renderChatList() {
  elChatList.innerHTML = "";
  if (chats.length === 0) {
    elChatList.innerHTML = `<div style="padding:20px;color:#7f91a4;font-size:13px;text-align:center;">Нет сохранённых чатов</div>`;
    return;
  }

  chats.forEach((chat) => {
    const msgs = Storage.getMessages(chat.id);
    const lastMsg = msgs[msgs.length - 1];
    const preview = lastMsg ? lastMsg.text : "Чат создан";
    const time = lastMsg ? lastMsg.time : "";

    const item = document.createElement("div");
    item.className = `chat-item ${chat.id === activeChatId ? "active" : ""}`;
    item.innerHTML = `
      <div class="avatar">${escapeHtml(chat.name.slice(0, 2))}</div>
      <div class="chat-item-info">
        <div class="chat-item-top">
          <span class="chat-item-name">${escapeHtml(chat.name)}</span>
          <span class="chat-item-time">${escapeHtml(time)}</span>
        </div>
        <div class="chat-item-preview">${escapeHtml(preview)}</div>
      </div>
    `;
    item.onclick = () => selectChat(chat.id);
    elChatList.appendChild(item);
  });
}

function selectChat(chatId) {
  activeChatId = chatId;
  const chat = chats.find((c) => c.id === chatId);
  if (!chat) return;

  elEmptyState.classList.add("hidden");
  elActiveChat.classList.remove("hidden");

  elPeerAvatar.textContent = chat.name.slice(0, 2);
  elPeerName.textContent = chat.name;

  updateConnectionUI();
  renderMessages();
  renderChatList();
}

function updateConnectionUI() {
  const onlineNow = isConnected && dataChannel && dataChannel.readyState === "open";
  if (onlineNow) {
    elPeerStatus.textContent = "Онлайн • Прямой P2P-канал (AES-256)";
    elPeerStatus.classList.add("online");
    elMessageInput.disabled = false;
    elSendBtn.disabled = false;
  } else {
    elPeerStatus.textContent = "Офлайн • Сообщения из памяти устройства";
    elPeerStatus.classList.remove("online");
    elFingerprint.textContent = "🔑 Нет активного туннеля";
    elFingerprint.classList.remove("verified");
    elMessageInput.disabled = true;
    elSendBtn.disabled = true;
  }
}

function renderMessages() {
  if (!activeChatId) return;
  const msgs = Storage.getMessages(activeChatId);
  elMessages.innerHTML = "";

  msgs.forEach((m) => {
    const div = document.createElement("div");
    if (m.sender === "system") {
      div.className = "message system";
      div.textContent = m.text;
    } else {
      div.className = `message ${m.sender === "me" ? "out" : "in"}`;
      div.innerHTML = `
        <div>${escapeHtml(m.text)}</div>
        <div class="msg-meta">
          <span>🔒</span>
          <span>${escapeHtml(m.time)}</span>
        </div>
      `;
    }
    elMessages.appendChild(div);
  });

  elMessages.scrollTop = elMessages.scrollHeight;
}

// === WebRTC P2P Логика ===
function waitForIceGathering(peerConn) {
  return new Promise((resolve) => {
    if (peerConn.iceGatheringState === "complete") {
      resolve();
      return;
    }
    const timeout = setTimeout(resolve, 2500);
    peerConn.onicegatheringstatechange = () => {
      if (peerConn.iceGatheringState === "complete") {
        clearTimeout(timeout);
        resolve();
      }
    };
  });
}

function createPeerConnection() {
  if (pc) {
    pc.close();
  }
  sharedAesKey = null;
  isConnected = false;
  pc = new RTCPeerConnection(rtcConfig);

  pc.onconnectionstatechange = () => {
    if (pc.connectionState === "disconnected" || pc.connectionState === "failed" || pc.connectionState === "closed") {
      isConnected = false;
      updateConnectionUI();
      if (activeChatId) {
        appendSystemMessage(activeChatId, "P2P-соединение разорвано");
      }
    }
  };
}

function setupDataChannel(channel) {
  dataChannel = channel;

  dataChannel.onopen = () => {
    elModalStatus.textContent = "✅ Соединение установлено! Обмен ключами шифрования...";
    // Отправляем свой ник и публичный ключ ECDH
    const handshake = {
      type: "handshake",
      nickname: myNickname,
      publicKey: myPublicJwk,
    };
    dataChannel.send(JSON.stringify(handshake));
  };

  dataChannel.onmessage = async (event) => {
    const packet = JSON.parse(event.data);

    // 1. Обработка обмена ключами E2EE
    if (packet.type === "handshake") {
      sharedAesKey = await CryptoEngine.deriveSharedKey(myKeyPair.privateKey, packet.publicKey);
      const fingerprint = await CryptoEngine.computeFingerprint(myPublicJwk, packet.publicKey);
      isConnected = true;

      // Привязываем к существующему чату или создаём новый
      let chatId = reconnectingChatId || `peer_${fingerprint}`;
      let existing = chats.find((c) => c.id === chatId);

      if (!existing) {
        existing = { id: chatId, name: packet.nickname || "Собеседник" };
        chats.unshift(existing);
      } else {
        existing.name = packet.nickname || existing.name;
      }

      Storage.saveChats(chats);
      reconnectingChatId = null;

      closeModal();
      selectChat(chatId);

      elFingerprint.textContent = `🔑 ${fingerprint}`;
      elFingerprint.classList.add("verified");
      appendSystemMessage(chatId, `Защищённый P2P-канал установлен (Ключ: ${fingerprint})`);
    }

    // 2. Обработка входящего зашифрованного сообщения
    if (packet.type === "encrypted_msg" && sharedAesKey) {
      try {
        const plainText = await CryptoEngine.decrypt(packet.iv, packet.data, sharedAesKey);
        const msgObj = {
          sender: "peer",
          text: plainText,
          time: getCurrentTime(),
        };
        Storage.addMessage(activeChatId, msgObj);
        renderMessages();
        renderChatList();
      } catch (err) {
        appendSystemMessage(activeChatId, "⚠️ Ошибка расшифровки пакета!");
      }
    }
  };
}

function appendSystemMessage(chatId, text) {
  Storage.addMessage(chatId, { sender: "system", text, time: getCurrentTime() });
  if (activeChatId === chatId) renderMessages();
}

// === Отправка сообщения ===
elMessageForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const text = elMessageInput.value.trim();
  if (!text || !isConnected || !sharedAesKey || !activeChatId) return;

  const encrypted = await CryptoEngine.encrypt(text, sharedAesKey);
  dataChannel.send(
    JSON.stringify({
      type: "encrypted_msg",
      iv: encrypted.iv,
      data: encrypted.data,
    })
  );

  Storage.addMessage(activeChatId, {
    sender: "me",
    text,
    time: getCurrentTime(),
  });

  elMessageInput.value = "";
  renderMessages();
  renderChatList();
});

// === Управление модальным окном ===
async function openModal(reconnectId = null) {
  reconnectingChatId = reconnectId;
  elModal.classList.remove("hidden");
  elModalStatus.textContent = "Подготовка P2P-параметров...";
  elAnswerInput.value = "";
  elOfferInput.value = "";
  elAnswerOutputBox.classList.add("hidden");

  switchTab("create");
  await startAsInitiator();
}

function closeModal() {
  elModal.classList.add("hidden");
  elModalStatus.textContent = "";
}

async function startAsInitiator() {
  elOfferOutput.value = "Генерация...";
  createPeerConnection();
  const channel = pc.createDataChannel("tlcgram-secure");
  setupDataChannel(channel);

  const offer = await pc.createOffer();
  await pc.setLocalDescription(offer);
  await waitForIceGathering(pc);

  const payload = JSON.stringify({ sdp: pc.localDescription });
  elOfferOutput.value = toBase64(payload);
  elModalStatus.textContent = "Код готов. Отправь его собеседнику!";
}

document.getElementById("connect-answer-btn").onclick = async () => {
  try {
    const raw = fromBase64(elAnswerInput.value);
    const parsed = JSON.parse(raw);
    elModalStatus.textContent = "Подключение к собеседнику...";
    await pc.setRemoteDescription(new RTCSessionDescription(parsed.sdp));
  } catch (e) {
    elModalStatus.textContent = "❌ Неверный формат ответного кода!";
  }
};

document.getElementById("generate-answer-btn").onclick = async () => {
  try {
    const raw = fromBase64(elOfferInput.value);
    const parsed = JSON.parse(raw);

    createPeerConnection();
    pc.ondatachannel = (event) => setupDataChannel(event.channel);

    await pc.setRemoteDescription(new RTCSessionDescription(parsed.sdp));
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    await waitForIceGathering(pc);

    const payload = JSON.stringify({ sdp: pc.localDescription });
    elAnswerOutput.value = toBase64(payload);
    elAnswerOutputBox.classList.remove("hidden");
    elModalStatus.textContent = "Ответный код создан! Отправь его обратно другу.";
  } catch (e) {
    elModalStatus.textContent = "❌ Ошибка: проверь правильность кода приглашения.";
  }
};

// === Вкладки и кнопки ===
function switchTab(tab) {
  const isCreate = tab === "create";
  document.getElementById("tab-create").classList.toggle("active", isCreate);
  document.getElementById("tab-join").classList.toggle("active", !isCreate);
  document.getElementById("panel-create").classList.toggle("hidden", !isCreate);
  document.getElementById("panel-join").classList.toggle("hidden", isCreate);
}

document.getElementById("tab-create").onclick = () => {
  switchTab("create");
  startAsInitiator();
};
document.getElementById("tab-join").onclick = () => {
  switchTab("join");
  elModalStatus.textContent = "";
};

document.getElementById("new-chat-btn").onclick = () => openModal(null);
document.getElementById("reconnect-btn").onclick = () => openModal(activeChatId);
document.getElementById("close-modal-btn").onclick = closeModal;

document.getElementById("copy-offer-btn").onclick = () => {
  navigator.clipboard.writeText(elOfferOutput.value);
  elModalStatus.textContent = "📋 Код приглашения скопирован!";
};

document.getElementById("copy-answer-btn").onclick = () => {
  navigator.clipboard.writeText(elAnswerOutput.value);
  elModalStatus.textContent = "📋 Ответный код скопирован!";
};

document.getElementById("edit-nick-btn").onclick = () => {
  const next = prompt("Введи свой никнейм:", myNickname);
  if (next && next.trim()) {
    myNickname = next.trim();
    Storage.setNickname(myNickname);
    elMyNick.textContent = myNickname;
  }
};

document.getElementById("clear-chat-btn").onclick = () => {
  if (!activeChatId) return;
  if (confirm("Удалить всю переписку этого чата из памяти устройства?")) {
    Storage.clearMessages(activeChatId);
    renderMessages();
    renderChatList();
  }
};

function getCurrentTime() {
  const now = new Date();
  return now.toTimeString().slice(0, 5);
}

function escapeHtml(str) {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

init();
