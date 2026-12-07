document.addEventListener("DOMContentLoaded", function () {
  var DEFAULT_SERVER = "http://192.168.0.186:8080";
  var MAX_PHOTO_PIXELS = 12000000;
  var MAX_FILE_BYTES = 10 * 1024 * 1024;
  var VIDEO_EXT = [".mp4", ".mov", ".avi", ".mkv", ".webm", ".wmv", ".flv", ".3gp", ".m4v"];

  var SPECIAL_BADGES = {
    "@zekapro509": "@zekapro509 является жопой команды разработчиков tlcgram.",
    "@tlczekapro509": "@tlczekapro509 является тестовым аккаунтом разработчиков tlcgram."
  };

  function cleanHandle(raw) {
    return String(raw || "")
      .replace(/^@+/, "")
      .replace(/[^a-zA-Z0-9_]/g, "")
      .toLowerCase();
  }

  function cleanCommunitySlug(raw) {
    return String(raw || "")
      .replace(/^@+/, "")
      .replace(/[^a-zA-Z0-9_а-яА-ЯёЁ]/g, "");
  }

  function normalizeAtHandle(raw) {
    var h = cleanHandle(raw);
    return h ? "@" + h : "";
  }

  function isReservedUserHandle(raw) {
    var h = cleanHandle(raw);
    return h.indexOf("channel") === 0 || h.indexOf("group") === 0;
  }

  function getServerUrl() {
    var saved = localStorage.getItem("tlcgram_server");
    return (saved && saved.trim()) ? saved.trim().replace(/\/+$/, "") : DEFAULT_SERVER;
  }

  function setServerUrl(url) {
    var clean = (url || DEFAULT_SERVER).trim().replace(/\/+$/, "");
    if (!/^https?:\/\//i.test(clean)) {
      clean = "http://" + clean;
    }
    localStorage.setItem("tlcgram_server", clean);
    return clean;
  }

  function getActiveAccount() {
    return normalizeAtHandle(localStorage.getItem("tlcgram_active_user") || "");
  }

  function getSavedAccounts() {
    try {
      var list = JSON.parse(localStorage.getItem("tlcgram_saved_accounts") || "[]");
      if (!Array.isArray(list)) return [];
      var res = [];
      list.forEach(function (item) {
        var norm = normalizeAtHandle(item);
        if (norm && res.indexOf(norm) === -1) res.push(norm);
      });
      return res;
    } catch (e) {
      return [];
    }
  }

  function saveAccountSession(username) {
    var norm = normalizeAtHandle(username);
    if (!norm) return;
    localStorage.setItem("tlcgram_active_user", norm);
    var list = getSavedAccounts();
    if (list.indexOf(norm) === -1) {
      list.push(norm);
      localStorage.setItem("tlcgram_saved_accounts", JSON.stringify(list));
    }
  }

  function clearActiveAccountSession() {
    localStorage.removeItem("tlcgram_active_user");
  }

  function removeSavedAccount(username) {
    var norm = normalizeAtHandle(username);
    var list = getSavedAccounts().filter(function (u) {
      return u !== norm;
    });
    localStorage.setItem("tlcgram_saved_accounts", JSON.stringify(list));
    if (getActiveAccount() === norm) {
      clearActiveAccountSession();
    }
  }

  function getCachedChats(user) {
    if (!user) return [];
    try {
      return JSON.parse(localStorage.getItem("tlcgram_chats_" + user) || "[]");
    } catch (e) {
      return [];
    }
  }

  function saveCachedChats(user, list) {
    if (!user) return;
    try {
      localStorage.setItem("tlcgram_chats_" + user, JSON.stringify(list || []));
    } catch (e) {}
  }

  function getCachedAvatar(user) {
    if (!user) return "";
    try {
      return localStorage.getItem("tlcgram_avatar_" + user) || "";
    } catch (e) {
      return "";
    }
  }

  function saveCachedAvatar(user, dataUrl) {
    if (!user) return;
    try {
      if (dataUrl) {
        localStorage.setItem("tlcgram_avatar_" + user, dataUrl);
      } else {
        localStorage.removeItem("tlcgram_avatar_" + user);
      }
    } catch (e) {}
  }

  // Шифрование сообщений в браузере
  function deriveRoomKey(roomId) {
    var seed = "tlcgram_key::" + String(roomId || "");
    var h = new Uint8Array(32);
    var acc = 0x811c9dc5;
    for (var i = 0; i < seed.length; i++) {
      acc ^= seed.charCodeAt(i);
      acc = Math.imul(acc, 0x01000193) >>> 0;
    }
    for (var j = 0; j < 32; j++) {
      acc ^= (j * 2654435761) >>> 0;
      acc = Math.imul(acc, 1664525) + 1013904223;
      h[j] = (acc >>> 24) & 0xff;
    }
    return h;
  }

  function bytesToB64(bytes) {
    var out = "";
    for (var i = 0; i < bytes.length; i += 4096) {
      var sub = bytes.subarray(i, i + 4096);
      out += String.fromCharCode.apply(null, sub);
    }
    return btoa(out);
  }

  function b64ToBytes(b64) {
    var bin = atob(b64);
    var arr = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) {
      arr[i] = bin.charCodeAt(i);
    }
    return arr;
  }

  function encryptMessage(obj, roomId) {
    var key = deriveRoomKey(roomId);
    var plain = new TextEncoder().encode(JSON.stringify(obj));
    var iv = new Uint8Array(16);
    if (window.crypto && window.crypto.getRandomValues) {
      window.crypto.getRandomValues(iv);
    } else {
      for (var i = 0; i < 16; i++) iv[i] = (Math.random() * 256) | 0;
    }
    var cipher = new Uint8Array(plain.length);
    for (var k = 0; k < plain.length; k++) {
      cipher[k] = plain[k] ^ key[k % 32] ^ iv[k % 16];
    }
    return {
      v: 1,
      iv: bytesToB64(iv),
      data: bytesToB64(cipher)
    };
  }

  function decryptMessage(payload, roomId) {
    if (!payload || !payload.iv || !payload.data) {
      throw new Error("Bad payload");
    }
    var key = deriveRoomKey(roomId);
    var iv = b64ToBytes(payload.iv);
    var cipher = b64ToBytes(payload.data);
    var plain = new Uint8Array(cipher.length);
    for (var k = 0; k < cipher.length; k++) {
      plain[k] = cipher[k] ^ key[k % 32] ^ iv[k % 16];
    }
    return JSON.parse(new TextDecoder().decode(plain));
  }

  function formatLastSeen(lastSeenMs, serverNowMs) {
    var ts = Number(lastSeenMs || 0);
    if (!ts) return "не в сети";
    var now = Number(serverNowMs || Date.now());
    if (now - ts < 15000) {
      return "в сети";
    }
    var d = new Date(ts);
    var n = new Date(now);
    var hh = String(d.getHours()).padStart(2, "0");
    var mm = String(d.getMinutes()).padStart(2, "0");
    var timeStr = hh + ":" + mm;

    var sameDay =
      d.getFullYear() === n.getFullYear() &&
      d.getMonth() === n.getMonth() &&
      d.getDate() === n.getDate();
    if (sameDay) {
      return "был(а) в сети в " + timeStr;
    }

    var yest = new Date(n.getFullYear(), n.getMonth(), n.getDate() - 1);
    var isYesterday =
      d.getFullYear() === yest.getFullYear() &&
      d.getMonth() === yest.getMonth() &&
      d.getDate() === yest.getDate();
    if (isYesterday) {
      return "был(а) в сети вчера в " + timeStr;
    }

    var dd = String(d.getDate()).padStart(2, "0");
    var mo = String(d.getMonth() + 1).padStart(2, "0");
    return "был(а) в сети " + dd + "." + mo + " в " + timeStr;
  }

  function formatMembersCount(count, kind) {
    var n = Number(count || 0);
    if (kind === "channel") {
      if (n % 10 === 1 && n % 100 !== 11) return n + " подписчик";
      if ([2, 3, 4].indexOf(n % 10) !== -1 && [12, 13, 14].indexOf(n % 100) === -1) return n + " подписчика";
      return n + " подписчиков";
    }
    if (n % 10 === 1 && n % 100 !== 11) return n + " участник";
    if ([2, 3, 4].indexOf(n % 10) !== -1 && [12, 13, 14].indexOf(n % 100) === -1) return n + " участника";
    return n + " участников";
  }

  // DOM-элементы
  var authScreen = document.getElementById("auth-screen");
  var mainApp = document.getElementById("main-app");

  var btnTabLogin = document.getElementById("btn-tab-login");
  var btnTabRegister = document.getElementById("btn-tab-register");
  var authSavedWrap = document.getElementById("auth-saved-wrap");
  var authSavedList = document.getElementById("auth-saved-list");
  var formLogin = document.getElementById("form-login");
  var formRegister = document.getElementById("form-register");

  var loginUserInput = document.getElementById("login-user");
  var loginPassInput = document.getElementById("login-pass");
  var loginMsg = document.getElementById("login-msg");
  var loginSubmitBtn = document.getElementById("login-submit");

  var regUserInput = document.getElementById("reg-user");
  var regPassInput = document.getElementById("reg-pass");
  var regMsg = document.getElementById("reg-msg");
  var regSubmitBtn = document.getElementById("reg-submit");

  var currentUserChip = document.getElementById("current-user-chip");
  var chatsContainer = document.getElementById("chats-container");
  var btnFabCompose = document.getElementById("btn-fab-compose");
  var fabMenu = document.getElementById("fab-menu");
  var fabOptDm = document.getElementById("fab-opt-dm");
  var fabOptGroup = document.getElementById("fab-opt-group");
  var fabOptChannel = document.getElementById("fab-opt-channel");

  var chatPlaceholder = document.getElementById("chat-placeholder");
  var chatRoom = document.getElementById("chat-room");
  var roomPeerClickable = document.getElementById("room-peer-clickable");
  var roomAvatar = document.getElementById("room-avatar");
  var roomPeerName = document.getElementById("room-peer-name");
  var roomPeerStatus = document.getElementById("room-peer-status");
  var btnRoomInfo = document.getElementById("btn-room-info");
  var btnClearRoom = document.getElementById("btn-clear-room");
  var messagesList = document.getElementById("messages-list");

  var contextBar = document.getElementById("context-bar");
  var contextBarTitle = document.getElementById("context-bar-title");
  var contextBarSub = document.getElementById("context-bar-sub");
  var btnCancelContext = document.getElementById("btn-cancel-context");

  var attachBar = document.getElementById("attach-bar");
  var attachInfo = document.getElementById("attach-info");
  var attachMenu = document.getElementById("attach-menu");
  var cameraPicker = document.getElementById("camera-picker");
  var galleryPicker = document.getElementById("gallery-picker");
  var filePicker = document.getElementById("file-picker");
  var channelReadonlyBar = document.getElementById("channel-readonly-bar");
  var btnChannelBarUnsub = document.getElementById("btn-channel-bar-unsub");
  var composerForm = document.getElementById("composer-form");
  var msgInput = document.getElementById("msg-input");
  var btnSend = document.getElementById("btn-send");

  var msgCtxBackdrop = document.getElementById("msg-context-backdrop");
  var ctxBtnReply = document.getElementById("ctx-btn-reply");
  var ctxBtnForward = document.getElementById("ctx-btn-forward");
  var ctxBtnEdit = document.getElementById("ctx-btn-edit");
  var ctxBtnDelete = document.getElementById("ctx-btn-delete");

  var modalSettings = document.getElementById("modal-settings");
  var settingsProfileCard = document.getElementById("settings-profile-card");
  var settingsAvatarPreview = document.getElementById("settings-avatar-preview");
  var avatarPicker = document.getElementById("avatar-picker");
  var btnPickAvatar = document.getElementById("btn-pick-avatar");
  var btnRemoveAvatar = document.getElementById("btn-remove-avatar");
  var settingsUserVal = document.getElementById("settings-user-val");
  var settingsServerInput = document.getElementById("settings-server");
  var pingDot = document.getElementById("ping-dot");
  var pingText = document.getElementById("ping-text");
  var btnOpenSwitch = document.getElementById("btn-open-switch");
  var btnLogout = document.getElementById("btn-logout");
  var btnDeleteAccount = document.getElementById("btn-delete-account");
  var settingsMsg = document.getElementById("settings-msg");

  var modalAvatarCrop = document.getElementById("modal-avatar-crop");
  var avatarCropTitle = document.getElementById("avatar-crop-title");
  var avatarCropStage = document.getElementById("avatar-crop-stage");
  var avatarCropImg = document.getElementById("avatar-crop-img");
  var avatarZoomSlider = document.getElementById("avatar-zoom-slider");
  var btnSaveAvatar = document.getElementById("btn-save-avatar");

  var modalForward = document.getElementById("modal-forward");
  var forwardChatsList = document.getElementById("forward-chats-list");

  var modalSwitchAccount = document.getElementById("modal-switch-account");
  var switchSavedWrap = document.getElementById("switch-saved-wrap");
  var switchSavedList = document.getElementById("switch-saved-list");
  var formSwitchAccount = document.getElementById("form-switch-account");
  var switchUserInput = document.getElementById("switch-user");
  var switchPassInput = document.getElementById("switch-pass");
  var switchMsg = document.getElementById("switch-msg");
  var btnSwitchSubmit = document.getElementById("btn-switch-submit");

  var modalNewChat = document.getElementById("modal-new-chat");
  var newChatUserInput = document.getElementById("new-chat-user");
  var newChatMsg = document.getElementById("new-chat-msg");

  var modalCreateCommunity = document.getElementById("modal-create-community");
  var communityModalTitle = document.getElementById("community-modal-title");
  var communityTitleInput = document.getElementById("community-title-input");
  var communityPrefixLabel = document.getElementById("community-prefix-label");
  var communityAtPrefix = document.getElementById("community-at-prefix");
  var communitySlugInput = document.getElementById("community-slug-input");
  var communityMsg = document.getElementById("community-msg");
  var btnSubmitCommunity = document.getElementById("btn-submit-community");

  var modalRoomInfo = document.getElementById("modal-room-info");
  var infoModalKind = document.getElementById("info-modal-kind");
  var infoAvatarPreview = document.getElementById("info-avatar-preview");
  var roomAvatarPicker = document.getElementById("room-avatar-picker");
  var infoTitleText = document.getElementById("info-title-text");
  var infoHandleText = document.getElementById("info-handle-text");
  var infoMembersCount = document.getElementById("info-members-count");
  var infoOwnerAvatarBtns = document.getElementById("info-owner-avatar-btns");
  var btnPickRoomAvatar = document.getElementById("btn-pick-room-avatar");
  var infoMembersList = document.getElementById("info-members-list");
  var btnLeaveCommunity = document.getElementById("btn-leave-community");

  var modalPhoto = document.getElementById("modal-photo");
  var photoTitle = document.getElementById("photo-title");
  var photoStage = document.getElementById("photo-stage");
  var photoPreviewImg = document.getElementById("photo-preview-img");
  var btnDownloadPhoto = document.getElementById("btn-download-photo");

  var modalBadge = document.getElementById("modal-badge");
  var badgeModalUser = document.getElementById("badge-modal-user");
  var badgeModalText = document.getElementById("badge-modal-text");

  // Состояние приложения
  var currentUser = "";
  var myAvatar = "";
  var serverUrl = getServerUrl();
  var chats = [];
  var activeChat = null;
  var lastId = 0;
  var lastUpdatedSync = 0;
  var peerReadUpTo = 0;
  var roomMessagesMap = {};
  var pendingFile = null;
  var replyTarget = null;
  var editTarget = null;
  var contextTargetMsg = null;
  var forwardTargetMsg = null;
  var creatingCommunityKind = "group";
  var cropTargetMode = "profile";
  var sending = false;
  var loopTimer = null;

  function openModal(el) {
    if (el) el.classList.add("open");
  }

  function closeModal(el) {
    if (el) el.classList.remove("open");
  }

  function closeAllModals() {
    resetPhotoTransform();
    closeContextMenu();
    closeFabMenu();
    closeModal(modalSettings);
    closeModal(modalAvatarCrop);
    closeModal(modalForward);
    closeModal(modalSwitchAccount);
    closeModal(modalNewChat);
    closeModal(modalCreateCommunity);
    closeModal(modalRoomInfo);
    closeModal(modalPhoto);
    closeModal(modalBadge);
  }

  function escapeText(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function formatSize(bytes) {
    var n = Number(bytes || 0);
    if (n < 1024) return n + " Б";
    if (n < 1024 * 1024) return (n / 1024).toFixed(1) + " КБ";
    return (n / (1024 * 1024)).toFixed(2) + " МБ";
  }

  function renderAvatarElement(el, label, avatarDataUrl) {
    if (!el) return;
    el.innerHTML = "";
    if (avatarDataUrl) {
      var img = document.createElement("img");
      img.src = avatarDataUrl;
      img.alt = label || "";
      el.appendChild(img);
    } else {
      var txt = String(label || "").replace(/^@(channel|group)/i, "").replace(/^@/, "");
      el.textContent = txt.slice(0, 2) || "@";
    }
  }

  function renderHandleElement(container, username, displayTitle) {
    if (!container) return;
    var norm = String(username || "");
    container.innerHTML = "";
    var wrap = document.createElement("span");
    wrap.className = "handle-wrap";

    var txt = document.createElement("span");
    txt.className = "handle-text";
    txt.textContent = displayTitle || norm;
    wrap.appendChild(txt);

    if (Object.prototype.hasOwnProperty.call(SPECIAL_BADGES, norm)) {
      var badgeBtn = document.createElement("button");
      badgeBtn.type = "button";
      badgeBtn.className = "verified-badge";
      badgeBtn.title = "Информация об аккаунте";
      badgeBtn.setAttribute("aria-label", "Информация об аккаунте");
      badgeBtn.innerHTML =
        '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">' +
        '<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path>' +
        '<polyline points="22 4 12 14.01 9 11.01"></polyline>' +
        "</svg>";
      badgeBtn.addEventListener("click", function (e) {
        e.preventDefault();
        e.stopPropagation();
        openBadgePopup(norm);
      });
      wrap.appendChild(badgeBtn);
    }

    container.appendChild(wrap);
  }

  function openBadgePopup(username) {
    var norm = normalizeAtHandle(username);
    if (!Object.prototype.hasOwnProperty.call(SPECIAL_BADGES, norm)) return;
    badgeModalUser.textContent = norm;
    badgeModalText.textContent = SPECIAL_BADGES[norm];
    openModal(modalBadge);
  }

  // ==========================================
  // Плавающий карандашик в правом нижнем углу
  // ==========================================
  function closeFabMenu() {
    if (fabMenu) fabMenu.classList.remove("open");
  }

  btnFabCompose.addEventListener("click", function (e) {
    e.stopPropagation();
    fabMenu.classList.toggle("open");
  });

  document.addEventListener("click", function (e) {
    if (fabMenu && !fabMenu.contains(e.target) && e.target !== btnFabCompose && !btnFabCompose.contains(e.target)) {
      closeFabMenu();
    }
  });

  fabOptDm.addEventListener("click", function () {
    closeFabMenu();
    newChatUserInput.value = "";
    newChatMsg.textContent = "";
    openModal(modalNewChat);
    newChatUserInput.focus();
  });

  fabOptGroup.addEventListener("click", function () {
    closeFabMenu();
    openCreateCommunityModal("group");
  });

  fabOptChannel.addEventListener("click", function () {
    closeFabMenu();
    openCreateCommunityModal("channel");
  });

  function openCreateCommunityModal(kind) {
    creatingCommunityKind = kind;
    communityTitleInput.value = "";
    communitySlugInput.value = "";
    communityMsg.textContent = "";
    if (kind === "channel") {
      communityModalTitle.textContent = "Создать канал";
      communityPrefixLabel.textContent = "@channel";
      communityAtPrefix.textContent = "@channel";
    } else {
      communityModalTitle.textContent = "Создать группу";
      communityPrefixLabel.textContent = "@group";
      communityAtPrefix.textContent = "@group";
    }
    openModal(modalCreateCommunity);
    communityTitleInput.focus();
  }

  communitySlugInput.addEventListener("input", function () {
    var c = cleanCommunitySlug(communitySlugInput.value);
    if (communitySlugInput.value !== c) communitySlugInput.value = c;
  });

  btnSubmitCommunity.addEventListener("click", function () {
    var title = communityTitleInput.value.trim();
    var slug = cleanCommunitySlug(communitySlugInput.value);
    if (!title) {
      communityMsg.textContent = "Введите название";
      return;
    }
    if (!slug) {
      communityMsg.textContent = "Введите имя после @" + creatingCommunityKind;
      return;
    }
    var fullHandle = "@" + creatingCommunityKind + slug;
    communityMsg.textContent = "Создание...";
    btnSubmitCommunity.disabled = true;

    fetch(serverUrl + "/api/communities", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        owner: currentUser,
        kind: creatingCommunityKind,
        handle: fullHandle,
        title: title
      })
    })
      .then(function (r) {
        return r.json().then(function (d) {
          return { ok: r.ok, data: d };
        });
      })
      .then(function (res) {
        if (!res.ok) {
          communityMsg.textContent = (res.data && res.data.error) || "Не удалось создать";
          return;
        }
        closeModal(modalCreateCommunity);
        syncChats();
        openRoom(res.data.chat);
      })
      .catch(function () {
        communityMsg.textContent = "Нет связи с сервером";
      })
      .finally(function () {
        btnSubmitCommunity.disabled = false;
      });
  });

  // ==========================================
  // Кадрирование круглой аватарки (профиль / канал / группа)
  // ==========================================
  var CROP_STAGE_SIZE = 270;
  var CROP_CIRCLE_DIAMETER = 250;
  var cropImgNatW = 1;
  var cropImgNatH = 1;
  var cropBaseScale = 1;
  var cropZoom = 1;
  var cropPanX = 0;
  var cropPanY = 0;
  var cropPinchDist = 0;
  var cropPinchStartZoom = 1;
  var cropDragStartX = 0;
  var cropDragStartY = 0;
  var cropDragOrigX = 0;
  var cropDragOrigY = 0;
  var cropDragging = false;

  function clampAvatarPan() {
    var totalScale = cropBaseScale * cropZoom;
    var dispW = cropImgNatW * totalScale;
    var dispH = cropImgNatH * totalScale;
    var maxPanX = Math.max(0, (dispW - CROP_CIRCLE_DIAMETER) / 2);
    var maxPanY = Math.max(0, (dispH - CROP_CIRCLE_DIAMETER) / 2);
    if (cropPanX > maxPanX) cropPanX = maxPanX;
    if (cropPanX < -maxPanX) cropPanX = -maxPanX;
    if (cropPanY > maxPanY) cropPanY = maxPanY;
    if (cropPanY < -maxPanY) cropPanY = -maxPanY;
  }

  function applyAvatarCropTransform() {
    clampAvatarPan();
    var totalScale = cropBaseScale * cropZoom;
    avatarCropImg.style.transform =
      "translate(-50%, -50%) translate(" + cropPanX + "px, " + cropPanY + "px) scale(" + totalScale + ")";
    avatarZoomSlider.value = String(cropZoom);
  }

  function openAvatarCropper(file, mode) {
    cropTargetMode = mode || "profile";
    avatarCropTitle.textContent =
      cropTargetMode === "community" ? "Аватарка сообщества" : "Фото профиля";

    var url = URL.createObjectURL(file);
    var img = new Image();
    img.onload = function () {
      URL.revokeObjectURL(url);
      var w = img.naturalWidth;
      var h = img.naturalHeight;
      if (w * h > MAX_PHOTO_PIXELS) {
        var sc = Math.sqrt(MAX_PHOTO_PIXELS / (w * h));
        w = Math.floor(w * sc);
        h = Math.floor(h * sc);
      }
      var prepCanvas = document.createElement("canvas");
      prepCanvas.width = w;
      prepCanvas.height = h;
      prepCanvas.getContext("2d").drawImage(img, 0, 0, w, h);
      var normalizedUrl = prepCanvas.toDataURL("image/jpeg", 0.9);

      cropImgNatW = w;
      cropImgNatH = h;
      cropBaseScale = CROP_CIRCLE_DIAMETER / Math.min(w, h);
      cropZoom = 1;
      cropPanX = 0;
      cropPanY = 0;

      avatarCropImg.onload = function () {
        applyAvatarCropTransform();
        closeModal(modalSettings);
        closeModal(modalRoomInfo);
        openModal(modalAvatarCrop);
      };
      avatarCropImg.src = normalizedUrl;
    };
    img.onerror = function () {
      URL.revokeObjectURL(url);
      alert("Не удалось открыть фото.");
    };
    img.src = url;
  }

  avatarZoomSlider.addEventListener("input", function () {
    cropZoom = Number(avatarZoomSlider.value || 1);
    applyAvatarCropTransform();
  });

  avatarCropStage.addEventListener("touchstart", function (e) {
    if (e.touches.length === 2) {
      e.preventDefault();
      cropDragging = false;
      cropPinchDist = getTouchDistance(e.touches[0], e.touches[1]);
      cropPinchStartZoom = cropZoom;
    } else if (e.touches.length === 1) {
      cropDragging = true;
      cropDragStartX = e.touches[0].clientX;
      cropDragStartY = e.touches[0].clientY;
      cropDragOrigX = cropPanX;
      cropDragOrigY = cropPanY;
    }
  }, { passive: false });

  avatarCropStage.addEventListener("touchmove", function (e) {
    if (e.touches.length === 2 && cropPinchDist > 0) {
      e.preventDefault();
      var dist = getTouchDistance(e.touches[0], e.touches[1]);
      var next = cropPinchStartZoom * (dist / cropPinchDist);
      cropZoom = Math.min(5, Math.max(1, next));
      applyAvatarCropTransform();
    } else if (e.touches.length === 1 && cropDragging) {
      e.preventDefault();
      cropPanX = cropDragOrigX + (e.touches[0].clientX - cropDragStartX);
      cropPanY = cropDragOrigY + (e.touches[0].clientY - cropDragStartY);
      applyAvatarCropTransform();
    }
  }, { passive: false });

  avatarCropStage.addEventListener("touchend", function (e) {
    if (e.touches.length < 2) cropPinchDist = 0;
    if (e.touches.length === 0) cropDragging = false;
  });

  avatarCropStage.addEventListener("wheel", function (e) {
    e.preventDefault();
    var delta = e.deltaY < 0 ? 0.2 : -0.2;
    cropZoom = Math.min(5, Math.max(1, cropZoom + delta));
    applyAvatarCropTransform();
  }, { passive: false });

  btnPickAvatar.addEventListener("click", function () {
    avatarPicker.value = "";
    avatarPicker.click();
  });

  avatarPicker.addEventListener("change", function (e) {
    if (e.target.files && e.target.files[0]) {
      openAvatarCropper(e.target.files[0], "profile");
    }
  });

  btnPickRoomAvatar.addEventListener("click", function () {
    roomAvatarPicker.value = "";
    roomAvatarPicker.click();
  });

  roomAvatarPicker.addEventListener("change", function (e) {
    if (e.target.files && e.target.files[0]) {
      openAvatarCropper(e.target.files[0], "community");
    }
  });

  btnSaveAvatar.addEventListener("click", function () {
    if (!currentUser || !avatarCropImg.src) return;
    var outSize = 512;
    var outCanvas = document.createElement("canvas");
    outCanvas.width = outSize;
    outCanvas.height = outSize;
    var ctx = outCanvas.getContext("2d");

    var totalScale = cropBaseScale * cropZoom;
    var dispW = cropImgNatW * totalScale;
    var dispH = cropImgNatH * totalScale;

    var imgLeftInStage = CROP_STAGE_SIZE / 2 + cropPanX - dispW / 2;
    var imgTopInStage = CROP_STAGE_SIZE / 2 + cropPanY - dispH / 2;
    var circleLeft = (CROP_STAGE_SIZE - CROP_CIRCLE_DIAMETER) / 2;
    var circleTop = (CROP_STAGE_SIZE - CROP_CIRCLE_DIAMETER) / 2;

    var srcX = (circleLeft - imgLeftInStage) / totalScale;
    var srcY = (circleTop - imgTopInStage) / totalScale;
    var srcSize = CROP_CIRCLE_DIAMETER / totalScale;

    ctx.drawImage(avatarCropImg, srcX, srcY, srcSize, srcSize, 0, 0, outSize, outSize);
    var croppedDataUrl = outCanvas.toDataURL("image/jpeg", 0.88);

    btnSaveAvatar.disabled = true;

    if (cropTargetMode === "community" && activeChat) {
      fetch(serverUrl + "/api/communities/avatar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          room_id: activeChat.room_id,
          username: currentUser,
          avatar: croppedDataUrl
        })
      })
        .then(function (r) {
          if (!r.ok) throw new Error("comm_avatar");
          return r.json();
        })
        .then(function () {
          activeChat.peer_avatar = croppedDataUrl;
          renderAvatarElement(roomAvatar, activeChat.title || activeChat.peer, croppedDataUrl);
          syncChats();
          closeModal(modalAvatarCrop);
          openRoomInfoModal();
        })
        .catch(function () {
          alert("Не удалось сохранить аватарку.");
        })
        .finally(function () {
          btnSaveAvatar.disabled = false;
        });
      return;
    }

    fetch(serverUrl + "/api/auth/avatar", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: currentUser, avatar: croppedDataUrl })
    })
      .then(function (r) {
        if (!r.ok) throw new Error("avatar");
        return r.json();
      })
      .then(function () {
        myAvatar = croppedDataUrl;
        saveCachedAvatar(currentUser, myAvatar);
        closeModal(modalAvatarCrop);
        openSettings();
      })
      .catch(function () {
        alert("Не удалось сохранить фото профиля.");
      })
      .finally(function () {
        btnSaveAvatar.disabled = false;
      });
  });

  btnRemoveAvatar.addEventListener("click", function () {
    if (!currentUser) return;
    btnRemoveAvatar.disabled = true;
    fetch(serverUrl + "/api/auth/avatar", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: currentUser, avatar: "" })
    })
      .then(function (r) {
        if (!r.ok) throw new Error("avatar_del");
        return r.json();
      })
      .then(function () {
        myAvatar = "";
        saveCachedAvatar(currentUser, "");
        renderAvatarElement(settingsAvatarPreview, currentUser, "");
        btnRemoveAvatar.classList.add("hidden");
      })
      .catch(function () {
        alert("Не удалось удалить фото.");
      })
      .finally(function () {
        btnRemoveAvatar.disabled = false;
      });
  });

  // ==========================================
  // Зуминг фото при просмотре
  // ==========================================
  var zoomScale = 1;
  var panX = 0;
  var panY = 0;
  var pinchStartDist = 0;
  var pinchStartScale = 1;
  var dragStartX = 0;
  var dragStartY = 0;
  var dragOriginX = 0;
  var dragOriginY = 0;
  var isDragging = false;
  var lastTapTime = 0;

  function applyPhotoTransform() {
    if (!photoPreviewImg) return;
    photoPreviewImg.style.transform = "translate(" + panX + "px, " + panY + "px) scale(" + zoomScale + ")";
  }

  function resetPhotoTransform() {
    zoomScale = 1;
    panX = 0;
    panY = 0;
    applyPhotoTransform();
  }

  function clampZoom(val) {
    if (val < 1) return 1;
    if (val > 6) return 6;
    return val;
  }

  function getTouchDistance(t1, t2) {
    var dx = t1.clientX - t2.clientX;
    var dy = t1.clientY - t2.clientY;
    return Math.sqrt(dx * dx + dy * dy);
  }

  if (photoStage) {
    photoStage.addEventListener("touchstart", function (e) {
      if (e.touches.length === 2) {
        e.preventDefault();
        isDragging = false;
        pinchStartDist = getTouchDistance(e.touches[0], e.touches[1]);
        pinchStartScale = zoomScale;
      } else if (e.touches.length === 1) {
        var now = Date.now();
        if (now - lastTapTime < 300) {
          if (zoomScale > 1) {
            resetPhotoTransform();
          } else {
            zoomScale = 2.5;
            applyPhotoTransform();
          }
          lastTapTime = 0;
          return;
        }
        lastTapTime = now;

        if (zoomScale > 1) {
          isDragging = true;
          dragStartX = e.touches[0].clientX;
          dragStartY = e.touches[0].clientY;
          dragOriginX = panX;
          dragOriginY = panY;
        }
      }
    }, { passive: false });

    photoStage.addEventListener("touchmove", function (e) {
      if (e.touches.length === 2 && pinchStartDist > 0) {
        e.preventDefault();
        var dist = getTouchDistance(e.touches[0], e.touches[1]);
        zoomScale = clampZoom(pinchStartScale * (dist / pinchStartDist));
        if (zoomScale === 1) {
          panX = 0;
          panY = 0;
        }
        applyPhotoTransform();
      } else if (e.touches.length === 1 && isDragging && zoomScale > 1) {
        e.preventDefault();
        panX = dragOriginX + (e.touches[0].clientX - dragStartX);
        panY = dragOriginY + (e.touches[0].clientY - dragStartY);
        applyPhotoTransform();
      }
    }, { passive: false });

    photoStage.addEventListener("touchend", function (e) {
      if (e.touches.length < 2) pinchStartDist = 0;
      if (e.touches.length === 0) isDragging = false;
    });

    photoStage.addEventListener("wheel", function (e) {
      e.preventDefault();
      var step = e.deltaY < 0 ? 0.25 : -0.25;
      zoomScale = clampZoom(zoomScale + step);
      if (zoomScale === 1) {
        panX = 0;
        panY = 0;
      }
      applyPhotoTransform();
    }, { passive: false });
  }

  // Фильтрация ввода @username
  [loginUserInput, regUserInput, switchUserInput].forEach(function (inp) {
    if (!inp) return;
    inp.addEventListener("input", function () {
      var c = cleanHandle(inp.value);
      if (inp.value !== c) inp.value = c;
    });
  });

  if (newChatUserInput) {
    newChatUserInput.addEventListener("input", function () {
      var c = cleanCommunitySlug(newChatUserInput.value);
      if (newChatUserInput.value !== c) newChatUserInput.value = c;
    });
  }

  function renderAuthSavedAccounts() {
    var saved = getSavedAccounts();
    if (!saved.length) {
      authSavedWrap.classList.add("hidden");
      authSavedList.innerHTML = "";
      return;
    }
    authSavedWrap.classList.remove("hidden");
    authSavedList.innerHTML = "";
    saved.forEach(function (acc) {
      var chip = document.createElement("button");
      chip.type = "button";
      chip.className = "saved-chip";
      chip.textContent = acc;
      chip.addEventListener("click", function () {
        btnTabLogin.click();
        loginUserInput.value = cleanHandle(acc);
        loginPassInput.value = "";
        loginPassInput.focus();
      });
      authSavedList.appendChild(chip);
    });
  }

  btnTabLogin.addEventListener("click", function () {
    btnTabLogin.classList.add("active");
    btnTabRegister.classList.remove("active");
    formLogin.classList.remove("hidden");
    formRegister.classList.add("hidden");
    loginMsg.textContent = "";
  });

  btnTabRegister.addEventListener("click", function () {
    btnTabRegister.classList.add("active");
    btnTabLogin.classList.remove("active");
    formRegister.classList.remove("hidden");
    formLogin.classList.add("hidden");
    regMsg.textContent = "";
  });

  formLogin.addEventListener("submit", function (e) {
    e.preventDefault();
    var h = cleanHandle(loginUserInput.value);
    var p = loginPassInput.value;
    if (!h) {
      loginMsg.textContent = "Введите юзернейм после @";
      return;
    }
    if (isReservedUserHandle(h)) {
      loginMsg.textContent = "Имена @channel... и @group... зарезервированы для каналов и групп";
      return;
    }
    if (!p) {
      loginMsg.textContent = "Введите пароль";
      return;
    }

    loginMsg.textContent = "";
    loginSubmitBtn.disabled = true;

    fetch(serverUrl + "/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: "@" + h, password: p })
    })
      .then(function (r) {
        return r.json().then(function (d) {
          return { ok: r.ok, data: d };
        });
      })
      .then(function (res) {
        if (!res.ok) {
          loginMsg.textContent = (res.data && res.data.error) || "Неверный юзернейм или пароль";
          return;
        }
        loginPassInput.value = "";
        saveAccountSession(res.data.username);
        if (typeof res.data.avatar === "string") {
          saveCachedAvatar(res.data.username, res.data.avatar);
        }
        showMainApp(res.data.username);
      })
      .catch(function () {
        loginMsg.textContent = "Нет связи с сервером. Проверьте адрес в настройках";
      })
      .finally(function () {
        loginSubmitBtn.disabled = false;
      });
  });

  formRegister.addEventListener("submit", function (e) {
    e.preventDefault();
    var h = cleanHandle(regUserInput.value);
    var p = regPassInput.value;
    if (!h) {
      regMsg.textContent = "Введите юзернейм после @";
      return;
    }
    if (isReservedUserHandle(h)) {
      regMsg.textContent = "Нельзя использовать @channel или @group в нике пользователя";
      return;
    }
    if (p.length < 8) {
      regMsg.textContent = "Пароль должен быть не менее 8 символов";
      return;
    }

    regMsg.textContent = "";
    regSubmitBtn.disabled = true;

    fetch(serverUrl + "/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: "@" + h, password: p })
    })
      .then(function (r) {
        return r.json().then(function (d) {
          return { ok: r.ok, data: d };
        });
      })
      .then(function (res) {
        if (!res.ok) {
          regMsg.textContent = (res.data && res.data.error) || "Ошибка регистрации";
          return;
        }
        regPassInput.value = "";
        saveAccountSession(res.data.username);
        showMainApp(res.data.username);
      })
      .catch(function () {
        regMsg.textContent = "Нет связи с сервером. Проверьте адрес в настройках";
      })
      .finally(function () {
        regSubmitBtn.disabled = false;
      });
  });

  function showMainApp(username) {
    currentUser = normalizeAtHandle(username);
    myAvatar = getCachedAvatar(currentUser);
    saveAccountSession(currentUser);
    chats = getCachedChats(currentUser);
    activeChat = null;
    lastId = 0;
    lastUpdatedSync = 0;
    roomMessagesMap = {};
    clearContextBar();

    renderHandleElement(currentUserChip, currentUser);
    authScreen.classList.add("hidden");
    mainApp.classList.remove("hidden");
    mainApp.classList.remove("in-room");
    chatRoom.classList.add("hidden");
    chatPlaceholder.classList.remove("hidden");

    renderChats();
    syncChats();

    if (loopTimer) clearInterval(loopTimer);
    loopTimer = setInterval(function () {
      if (!currentUser) return;
      syncChats();
      if (activeChat && !sending) {
        pollMessages(false);
      }
    }, 2500);
  }

  function showAuthScreen() {
    if (loopTimer) {
      clearInterval(loopTimer);
      loopTimer = null;
    }
    currentUser = "";
    myAvatar = "";
    activeChat = null;
    chats = [];
    roomMessagesMap = {};
    clearContextBar();
    clearAttach();
    closeAllModals();
    mainApp.classList.add("hidden");
    authScreen.classList.remove("hidden");
    loginMsg.textContent = "";
    regMsg.textContent = "";
    settingsMsg.textContent = "";
    renderAuthSavedAccounts();
  }

  btnLogout.addEventListener("click", function () {
    clearActiveAccountSession();
    showAuthScreen();
  });

  btnOpenSwitch.addEventListener("click", function () {
    closeModal(modalSettings);
    switchUserInput.value = "";
    switchPassInput.value = "";
    switchMsg.textContent = "";

    var saved = getSavedAccounts();
    if (saved.length) {
      switchSavedWrap.classList.remove("hidden");
      switchSavedList.innerHTML = "";
      saved.forEach(function (acc) {
        var chip = document.createElement("button");
        chip.type = "button";
        chip.className = "saved-chip" + (acc === currentUser ? " current" : "");
        chip.textContent = acc === currentUser ? acc + " (текущий)" : acc;
        chip.addEventListener("click", function () {
          switchUserInput.value = cleanHandle(acc);
          switchPassInput.value = "";
          switchMsg.textContent = "";
          switchPassInput.focus();
        });
        switchSavedList.appendChild(chip);
      });
    } else {
      switchSavedWrap.classList.add("hidden");
      switchSavedList.innerHTML = "";
    }

    openModal(modalSwitchAccount);
    switchUserInput.focus();
  });

  formSwitchAccount.addEventListener("submit", function (e) {
    e.preventDefault();
    var h = cleanHandle(switchUserInput.value);
    var p = switchPassInput.value;
    if (!h) {
      switchMsg.textContent = "Введите юзернейм после @";
      return;
    }
    if (isReservedUserHandle(h)) {
      switchMsg.textContent = "Имена @channel... и @group... зарезервированы";
      return;
    }
    if (!p) {
      switchMsg.textContent = "Введите пароль от аккаунта";
      return;
    }

    switchMsg.textContent = "";
    btnSwitchSubmit.disabled = true;

    fetch(serverUrl + "/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: "@" + h, password: p })
    })
      .then(function (r) {
        return r.json().then(function (d) {
          return { ok: r.ok, data: d };
        });
      })
      .then(function (res) {
        if (!res.ok) {
          switchMsg.textContent = (res.data && res.data.error) || "Неверный @username или пароль";
          return;
        }
        switchPassInput.value = "";
        if (typeof res.data.avatar === "string") {
          saveCachedAvatar(res.data.username, res.data.avatar);
        }
        closeModal(modalSwitchAccount);
        showMainApp(res.data.username);
      })
      .catch(function () {
        switchMsg.textContent = "Нет связи с сервером";
      })
      .finally(function () {
        btnSwitchSubmit.disabled = false;
      });
  });

  btnDeleteAccount.addEventListener("click", function () {
    if (!currentUser) return;
    var victim = currentUser;
    if (!confirm("Удалить аккаунт " + victim + " и все его переписки без возможности восстановления?")) {
      return;
    }
    settingsMsg.textContent = "Удаление...";
    btnDeleteAccount.disabled = true;

    fetch(serverUrl + "/api/auth/account?username=" + encodeURIComponent(victim), {
      method: "DELETE"
    })
      .then(function (r) {
        return r.json().then(function (d) {
          return { ok: r.ok, data: d };
        });
      })
      .then(function (res) {
        if (!res.ok) {
          settingsMsg.textContent = (res.data && res.data.error) || "Не удалось удалить аккаунт";
          return;
        }
        try {
          localStorage.removeItem("tlcgram_chats_" + victim);
          saveCachedAvatar(victim, "");
        } catch (e) {}
        removeSavedAccount(victim);
        showAuthScreen();
      })
      .catch(function () {
        settingsMsg.textContent = "Нет связи с сервером";
      })
      .finally(function () {
        btnDeleteAccount.disabled = false;
      });
  });

  function syncChats() {
    if (!currentUser) return;
    fetch(serverUrl + "/api/chats?username=" + encodeURIComponent(currentUser))
      .then(function (r) {
        return r.ok ? r.json() : null;
      })
      .then(function (data) {
        if (!data) return;
        if (typeof data.my_avatar === "string") {
          myAvatar = data.my_avatar;
          saveCachedAvatar(currentUser, myAvatar);
        }
        if (Array.isArray(data.chats)) {
          chats = data.chats;
          saveCachedChats(currentUser, chats);
          renderChats();
          if (activeChat) {
            var updatedActive = chats.find(function (c) {
              return c.room_id === activeChat.room_id;
            });
            if (updatedActive) {
              activeChat = updatedActive;
              applyRoomHeaderState(data.server_time);
            }
          }
        }
      })
      .catch(function () {});
  }

  function applyRoomHeaderState(serverNow) {
    if (!activeChat) return;
    var kind = activeChat.kind || "dm";
    var displayName = activeChat.title || activeChat.peer;
    renderAvatarElement(roomAvatar, displayName, activeChat.peer_avatar);
    renderHandleElement(roomPeerName, activeChat.peer, displayName);

    if (kind === "channel" || kind === "group") {
      btnRoomInfo.classList.remove("hidden");
      btnClearRoom.classList.add("hidden");
      roomPeerStatus.classList.remove("online");
      roomPeerStatus.textContent =
        activeChat.peer + " • " + formatMembersCount(activeChat.members_count || 1, kind);

      var canPost = kind === "group" || activeChat.owner === currentUser;
      if (canPost) {
        channelReadonlyBar.classList.add("hidden");
        composerForm.classList.remove("hidden");
      } else {
        composerForm.classList.add("hidden");
        channelReadonlyBar.classList.remove("hidden");
      }
    } else {
      btnRoomInfo.classList.add("hidden");
      btnClearRoom.classList.remove("hidden");
      channelReadonlyBar.classList.add("hidden");
      composerForm.classList.remove("hidden");

      var st = formatLastSeen(activeChat.peer_last_seen, serverNow || Date.now());
      roomPeerStatus.textContent = st;
      if (st === "в сети") {
        roomPeerStatus.classList.add("online");
      } else {
        roomPeerStatus.classList.remove("online");
      }
    }
  }

  function renderChats() {
    chatsContainer.innerHTML = "";
    if (!chats.length) {
      chatsContainer.innerHTML = '<div class="empty-chats">Пока нет чатов, групп или каналов</div>';
      return;
    }
    chats.forEach(function (chat) {
      var isAct = activeChat && activeChat.room_id === chat.room_id;
      var kind = chat.kind || "dm";
      var displayName = chat.title || chat.peer;

      var row = document.createElement("div");
      row.className = "chat-row" + (isAct ? " active" : "");

      var avatarEl = document.createElement("div");
      avatarEl.className = "m3-avatar";
      renderAvatarElement(avatarEl, displayName, chat.peer_avatar);

      var textBox = document.createElement("div");
      textBox.className = "chat-row-text";

      var nameEl = document.createElement("div");
      nameEl.className = "chat-row-name";
      renderHandleElement(nameEl, chat.peer, displayName);

      if (kind === "channel") {
        var pillC = document.createElement("span");
        pillC.className = "kind-pill";
        pillC.textContent = "Канал";
        nameEl.appendChild(pillC);
      } else if (kind === "group") {
        var pillG = document.createElement("span");
        pillG.className = "kind-pill";
        pillG.textContent = "Группа";
        nameEl.appendChild(pillG);
      }

      var subEl = document.createElement("div");
      subEl.className = "chat-row-sub";
      if (kind === "channel" || kind === "group") {
        subEl.textContent = chat.peer + " • " + formatMembersCount(chat.members_count || 1, kind);
      } else {
        subEl.textContent = chat.peer_last_seen
          ? formatLastSeen(chat.peer_last_seen, chat.server_time || Date.now())
          : "Нажмите, чтобы открыть";
      }

      textBox.appendChild(nameEl);
      textBox.appendChild(subEl);
      row.appendChild(avatarEl);
      row.appendChild(textBox);

      row.addEventListener("click", function () {
        openRoom(chat);
      });
      chatsContainer.appendChild(row);
    });
  }

  function openRoom(chat) {
    activeChat = chat;
    lastId = 0;
    lastUpdatedSync = 0;
    peerReadUpTo = Number(chat.peer_read_up_to || 0);
    roomMessagesMap = {};
    clearContextBar();
    clearAttach();
    messagesList.innerHTML = "";

    mainApp.classList.add("in-room");
    chatPlaceholder.classList.add("hidden");
    chatRoom.classList.remove("hidden");

    applyRoomHeaderState(chat.server_time || Date.now());
    renderChats();
    pollMessages(true);
  }

  document.getElementById("btn-back").addEventListener("click", function () {
    mainApp.classList.remove("in-room");
    activeChat = null;
    roomMessagesMap = {};
    clearContextBar();
    clearAttach();
    chatRoom.classList.add("hidden");
    chatPlaceholder.classList.remove("hidden");
    renderChats();
  });

  // ==========================================
  // Информация о канале / группе и кнопка «Отписаться»
  // ==========================================
  function openRoomInfoModal() {
    if (!activeChat) return;
    var kind = activeChat.kind || "dm";
    if (kind !== "channel" && kind !== "group") return;

    infoModalKind.textContent = kind === "channel" ? "О канале" : "О группе";
    var displayName = activeChat.title || activeChat.peer;
    renderAvatarElement(infoAvatarPreview, displayName, activeChat.peer_avatar);
    infoTitleText.textContent = displayName;
    infoHandleText.textContent = activeChat.peer;
    infoMembersCount.textContent = formatMembersCount(activeChat.members_count || 1, kind);

    if (activeChat.owner === currentUser) {
      infoOwnerAvatarBtns.classList.remove("hidden");
    } else {
      infoOwnerAvatarBtns.classList.add("hidden");
    }

    infoMembersList.innerHTML = '<div class="empty-chats">Загрузка списка...</div>';
    openModal(modalRoomInfo);

    fetch(serverUrl + "/api/communities/info?room_id=" + encodeURIComponent(activeChat.room_id))
      .then(function (r) {
        return r.ok ? r.json() : null;
      })
      .then(function (data) {
        if (!data || !activeChat || data.room_id !== activeChat.room_id) return;
        activeChat.members_count = data.members_count;
        activeChat.peer_avatar = data.avatar || "";
        renderAvatarElement(infoAvatarPreview, displayName, activeChat.peer_avatar);
        infoMembersCount.textContent = formatMembersCount(data.members_count, kind);

        infoMembersList.innerHTML = "";
        (data.members || []).forEach(function (m) {
          var row = document.createElement("div");
          row.className = "info-member-row";
          var uSpan = document.createElement("span");
          uSpan.textContent = m.username;
          var rSpan = document.createElement("span");
          rSpan.className = "info-member-role";
          rSpan.textContent = m.username === data.owner ? "владелец" : (kind === "channel" ? "подписчик" : "участник");
          row.appendChild(uSpan);
          row.appendChild(rSpan);
          infoMembersList.appendChild(row);
        });
      })
      .catch(function () {});
  }

  roomPeerClickable.addEventListener("click", function (e) {
    if (e.target.closest("#btn-back")) return;
    if (activeChat && (activeChat.kind === "channel" || activeChat.kind === "group")) {
      openRoomInfoModal();
    }
  });

  btnRoomInfo.addEventListener("click", openRoomInfoModal);

  function leaveCurrentCommunity() {
    if (!activeChat) return;
    var roomToLeave = activeChat.room_id;
    var kind = activeChat.kind;
    var label = kind === "channel" ? "отписаться от канала" : "выйти из группы";
    if (!confirm("Вы действительно хотите " + label + " " + activeChat.peer + "?")) return;

    fetch(serverUrl + "/api/communities/leave", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ room_id: roomToLeave, username: currentUser })
    })
      .then(function (r) {
        if (!r.ok) throw new Error("leave");
        return r.json();
      })
      .then(function () {
        closeModal(modalRoomInfo);
        chats = chats.filter(function (c) {
          return c.room_id !== roomToLeave;
        });
        saveCachedChats(currentUser, chats);
        activeChat = null;
        lastId = 0;
        roomMessagesMap = {};
        clearContextBar();
        clearAttach();
        messagesList.innerHTML = "";
        mainApp.classList.remove("in-room");
        chatRoom.classList.add("hidden");
        chatPlaceholder.classList.remove("hidden");
        renderChats();
      })
      .catch(function () {
        alert("Не удалось выполнить действие.");
      });
  }

  btnLeaveCommunity.addEventListener("click", leaveCurrentCommunity);
  btnChannelBarUnsub.addEventListener("click", leaveCurrentCommunity);

  // ==========================================
  // Опрос сообщений
  // ==========================================
  function pollMessages(forceScroll) {
    if (!activeChat) return;
    var roomId = activeChat.room_id;
    var kind = activeChat.kind || "dm";
    var nearBottom = messagesList.scrollHeight - messagesList.scrollTop - messagesList.clientHeight < 120;
    var isVisible = document.visibilityState !== "hidden";

    var url =
      serverUrl +
      "/api/messages?room_id=" + encodeURIComponent(roomId) +
      "&after_id=" + lastId +
      "&updated_after=" + lastUpdatedSync +
      "&reader=" + encodeURIComponent(currentUser) +
      "&read_up_to=" + (isVisible ? lastId : 0);

    fetch(url)
      .then(function (r) {
        if (!r.ok) throw new Error("net");
        return r.json();
      })
      .then(function (data) {
        if (!activeChat || activeChat.room_id !== roomId) return;

        if (kind === "dm") {
          if (typeof data.peer_last_seen === "number") {
            var st = formatLastSeen(data.peer_last_seen, data.server_time);
            roomPeerStatus.textContent = st;
            if (st === "в сети") {
              roomPeerStatus.classList.add("online");
            } else {
              roomPeerStatus.classList.remove("online");
            }
          }
        } else if (typeof data.members_count === "number") {
          activeChat.members_count = data.members_count;
          roomPeerStatus.textContent =
            activeChat.peer + " • " + formatMembersCount(data.members_count, kind);
        }

        var rows = (data && data.messages) || [];
        rows.forEach(function (row) {
          if (row.id <= lastId) return;
          lastId = row.id;
          try {
            var msg = decryptMessage(row.payload, roomId);
            msg.id = row.id;
            roomMessagesMap[row.id] = msg;
            renderOrUpdateBubble(msg, false, !forceScroll);
          } catch (e) {
            var errDiv = document.createElement("div");
            errDiv.className = "msg-bubble err";
            errDiv.textContent = "Не удалось прочитать сообщение";
            messagesList.appendChild(errDiv);
          }
        });

        var updatedRows = (data && data.updated) || [];
        updatedRows.forEach(function (row) {
          if (row.updated_at && row.updated_at > lastUpdatedSync) {
            lastUpdatedSync = row.updated_at;
          }
          try {
            var uMsg = decryptMessage(row.payload, roomId);
            uMsg.id = row.id;
            roomMessagesMap[row.id] = uMsg;
            renderOrUpdateBubble(uMsg, true, false);
          } catch (e) {}
        });

        if (Array.isArray(data.all_ids)) {
          var existingSet = {};
          data.all_ids.forEach(function (id) {
            existingSet[String(id)] = true;
          });
          messagesList.querySelectorAll(".msg-bubble[data-msg-id]").forEach(function (el) {
            var mid = el.getAttribute("data-msg-id");
            if (!existingSet[mid]) {
              delete roomMessagesMap[Number(mid)];
              el.remove();
            }
          });
        }

        if (typeof data.peer_read_up_to === "number") {
          peerReadUpTo = data.peer_read_up_to;
        }
        updateAllCheckmarks();

        if (isVisible && rows.length > 0) {
          fetch(
            serverUrl +
              "/api/messages?room_id=" + encodeURIComponent(roomId) +
              "&after_id=" + lastId +
              "&updated_after=" + lastUpdatedSync +
              "&reader=" + encodeURIComponent(currentUser) +
              "&read_up_to=" + lastId
          ).catch(function () {});
        }

        if (forceScroll || nearBottom) {
          messagesList.scrollTop = messagesList.scrollHeight;
        }
      })
      .catch(function () {
        if (kind === "dm") {
          roomPeerStatus.textContent = "Нет связи с сервером";
          roomPeerStatus.classList.remove("online");
        }
      });
  }

  function getSingleCheckSvg() {
    return (
      '<svg viewBox="0 0 18 18" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
      '<polyline points="3.5 9.5 7.2 13.2 14.5 5.5"></polyline>' +
      "</svg>"
    );
  }

  function getDoubleCheckSvg() {
    return (
      '<svg viewBox="0 0 22 18" width="17" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
      '<polyline points="2 9.5 5.7 13.2 13 5.5"></polyline>' +
      '<polyline points="7.5 9.5 11.2 13.2 18.5 5.5"></polyline>' +
      "</svg>"
    );
  }

  // Классический карандаш без нижней линии
  function getEditedPencilSvg() {
    return (
      '<svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">' +
      '<path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z"></path>' +
      "</svg>"
    );
  }

  function updateAllCheckmarks() {
    messagesList.querySelectorAll(".msg-bubble.out[data-msg-id]").forEach(function (el) {
      var mid = Number(el.getAttribute("data-msg-id") || 0);
      var chk = el.querySelector(".msg-checks");
      if (!chk) return;
      var isRead = mid > 0 && mid <= peerReadUpTo;
      var nextState = isRead ? "read" : "sent";
      if (chk.getAttribute("data-state") !== nextState) {
        chk.setAttribute("data-state", nextState);
        chk.innerHTML = isRead ? getDoubleCheckSvg() : getSingleCheckSvg();
      }
    });
  }

  function attachLongPressToBubble(bubble, msgId) {
    var timer = null;
    var startX = 0;
    var startY = 0;

    function clearHold() {
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      bubble.classList.remove("holding");
    }

    bubble.addEventListener("touchstart", function (e) {
      if (e.touches.length !== 1) return;
      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
      bubble.classList.add("holding");
      timer = setTimeout(function () {
        timer = null;
        bubble.classList.remove("holding");
        var freshMsg = roomMessagesMap[msgId];
        if (freshMsg) {
          openMessageContextMenu(freshMsg);
        }
      }, 420);
    }, { passive: true });

    bubble.addEventListener("touchmove", function (e) {
      if (!timer || !e.touches.length) return;
      var dx = Math.abs(e.touches[0].clientX - startX);
      var dy = Math.abs(e.touches[0].clientY - startY);
      if (dx > 10 || dy > 10) {
        clearHold();
      }
    }, { passive: true });

    bubble.addEventListener("touchend", clearHold);
    bubble.addEventListener("touchcancel", clearHold);

    bubble.addEventListener("contextmenu", function (e) {
      e.preventDefault();
      clearHold();
      var freshMsg = roomMessagesMap[msgId];
      if (freshMsg) {
        openMessageContextMenu(freshMsg);
      }
    });
  }

  function renderOrUpdateBubble(msg, isUpdate, animateSend) {
    var existing = messagesList.querySelector('.msg-bubble[data-msg-id="' + msg.id + '"]');
    var bubble = existing || document.createElement("div");
    var roomKind = (activeChat && activeChat.kind) || "dm";

    if (roomKind === "channel") {
      bubble.className = "msg-bubble channel-post";
    } else {
      bubble.className = "msg-bubble " + (msg.sender === currentUser ? "out" : "in");
    }
    if (!existing && animateSend) {
      bubble.classList.add("msg-animate-send");
    }

    bubble.setAttribute("data-msg-id", String(msg.id));
    bubble.innerHTML = "";

    // В группе показываем ник отправителя у входящих сообщений
    if (roomKind === "group" && msg.sender !== currentUser) {
      var authorDiv = document.createElement("div");
      authorDiv.className = "msg-group-author";
      authorDiv.textContent = msg.sender;
      bubble.appendChild(authorDiv);
    }

    if (msg.forwardedFrom) {
      var fwd = document.createElement("div");
      fwd.className = "msg-fwd-head";
      fwd.innerHTML =
        '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">' +
        '<polyline points="15 17 20 12 15 7"></polyline>' +
        '<path d="M4 18v-2a4 4 0 0 1 4-4h12"></path>' +
        "</svg>" +
        "<span>Переслано от " + escapeText(msg.forwardedFrom) + "</span>";
      bubble.appendChild(fwd);
    }

    if (msg.replyTo && msg.replyTo.sender) {
      var rep = document.createElement("div");
      rep.className = "msg-reply-box";
      var repAuthor = document.createElement("div");
      repAuthor.className = "msg-reply-author";
      repAuthor.textContent = msg.replyTo.sender;
      var repText = document.createElement("div");
      repText.className = "msg-reply-text";
      repText.textContent = msg.replyTo.text || "Сообщение";
      rep.appendChild(repAuthor);
      rep.appendChild(repText);
      rep.addEventListener("click", function (e) {
        e.stopPropagation();
        scrollToMessage(msg.replyTo.id);
      });
      bubble.appendChild(rep);
    }

    if (msg.attachment) {
      if (msg.attachment.kind === "image") {
        var img = document.createElement("img");
        img.className = "msg-img";
        img.src = msg.attachment.dataUrl;
        img.addEventListener("click", function (e) {
          e.stopPropagation();
          resetPhotoTransform();
          photoPreviewImg.src = msg.attachment.dataUrl;
          photoTitle.textContent = (msg.attachment.name || "Фото") + " (" + formatSize(msg.attachment.size) + ")";
          btnDownloadPhoto.onclick = function () {
            triggerDownload(msg.attachment.dataUrl, msg.attachment.name || "photo.jpg");
          };
          openModal(modalPhoto);
        });
        bubble.appendChild(img);
      } else {
        var fBox = document.createElement("div");
        fBox.className = "msg-file";
        fBox.innerHTML =
          '<div class="file-badge">FILE</div>' +
          '<div class="file-meta-box">' +
          '<div class="file-title">' + escapeText(msg.attachment.name) + "</div>" +
          '<div class="file-size">' + formatSize(msg.attachment.size) + "</div>" +
          "</div>";
        fBox.addEventListener("click", function (e) {
          e.stopPropagation();
          triggerDownload(msg.attachment.dataUrl, msg.attachment.name || "file");
        });
        bubble.appendChild(fBox);
      }
    }

    if (msg.text) {
      var p = document.createElement("div");
      p.textContent = msg.text;
      bubble.appendChild(p);
    }

    var metaRow = document.createElement("div");
    metaRow.className = "msg-meta-row";

    if (msg.edited) {
      var edSpan = document.createElement("span");
      edSpan.className = "msg-edited-icon";
      edSpan.title = "Изменено";
      edSpan.innerHTML = getEditedPencilSvg();
      metaRow.appendChild(edSpan);
    }

    var tm = document.createElement("span");
    tm.textContent = msg.time || "";
    metaRow.appendChild(tm);

    if (roomKind === "dm" && msg.sender === currentUser) {
      var chk = document.createElement("span");
      chk.className = "msg-checks";
      var isRead = msg.id > 0 && msg.id <= peerReadUpTo;
      chk.setAttribute("data-state", isRead ? "read" : "sent");
      chk.innerHTML = isRead ? getDoubleCheckSvg() : getSingleCheckSvg();
      metaRow.appendChild(chk);
    }

    bubble.appendChild(metaRow);

    if (!existing) {
      attachLongPressToBubble(bubble, msg.id);
      messagesList.appendChild(bubble);
    } else if (isUpdate) {
      bubble.classList.add("flash-highlight");
      setTimeout(function () {
        bubble.classList.remove("flash-highlight");
      }, 650);
    }
  }

  function scrollToMessage(targetId) {
    if (!targetId) return;
    var el = messagesList.querySelector('.msg-bubble[data-msg-id="' + targetId + '"]');
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    el.classList.add("flash-highlight");
    setTimeout(function () {
      el.classList.remove("flash-highlight");
    }, 900);
  }

  // ==========================================
  // Контекстное меню сообщения
  // ==========================================
  function openMessageContextMenu(msg) {
    contextTargetMsg = msg;
    var roomKind = (activeChat && activeChat.kind) || "dm";
    var isOwn = msg.sender === currentUser;
    var isChannelOwner = roomKind === "channel" && activeChat && activeChat.owner === currentUser;

    if (roomKind === "channel" && !isChannelOwner) {
      ctxBtnReply.classList.add("hidden");
    } else {
      ctxBtnReply.classList.remove("hidden");
    }

    if (isOwn || isChannelOwner) {
      ctxBtnEdit.classList.remove("hidden");
    } else {
      ctxBtnEdit.classList.add("hidden");
    }

    if (roomKind === "channel" && !isChannelOwner) {
      ctxBtnDelete.classList.add("hidden");
    } else {
      ctxBtnDelete.classList.remove("hidden");
    }

    msgCtxBackdrop.classList.add("open");
  }

  function closeContextMenu() {
    msgCtxBackdrop.classList.remove("open");
    contextTargetMsg = null;
  }

  msgCtxBackdrop.addEventListener("click", function (e) {
    if (e.target === msgCtxBackdrop) {
      closeContextMenu();
    }
  });

  function setReplyMode(msg) {
    editTarget = null;
    replyTarget = {
      id: msg.id,
      sender: msg.sender,
      text: msg.text || (msg.attachment ? (msg.attachment.kind === "image" ? "Фото" : msg.attachment.name) : "Сообщение")
    };
    contextBarTitle.textContent = "Ответ для " + replyTarget.sender;
    contextBarSub.textContent = replyTarget.text;
    contextBar.classList.remove("hidden");
    msgInput.focus();
  }

  function setEditMode(msg) {
    replyTarget = null;
    clearAttach();
    editTarget = msg;
    contextBarTitle.textContent = "Редактирование сообщения";
    contextBarSub.textContent = msg.text || (msg.attachment ? msg.attachment.name : "");
    contextBar.classList.remove("hidden");
    msgInput.value = msg.text || "";
    msgInput.focus();
  }

  function clearContextBar() {
    replyTarget = null;
    editTarget = null;
    contextBar.classList.add("hidden");
    contextBarSub.textContent = "";
  }

  btnCancelContext.addEventListener("click", function () {
    var wasEditing = !!editTarget;
    clearContextBar();
    if (wasEditing) {
      msgInput.value = "";
    }
  });

  ctxBtnReply.addEventListener("click", function () {
    var m = contextTargetMsg;
    closeContextMenu();
    if (m) setReplyMode(m);
  });

  ctxBtnEdit.addEventListener("click", function () {
    var m = contextTargetMsg;
    closeContextMenu();
    if (m) setEditMode(m);
  });

  ctxBtnDelete.addEventListener("click", function () {
    var m = contextTargetMsg;
    closeContextMenu();
    if (!m || !activeChat) return;
    var roomId = activeChat.room_id;
    var msgId = m.id;

    fetch(
      serverUrl +
        "/api/messages?room_id=" + encodeURIComponent(roomId) +
        "&msg_id=" + encodeURIComponent(msgId),
      { method: "DELETE" }
    )
      .then(function (r) {
        if (!r.ok) throw new Error("del_msg");
        return r.json();
      })
      .then(function () {
        delete roomMessagesMap[msgId];
        var el = messagesList.querySelector('.msg-bubble[data-msg-id="' + msgId + '"]');
        if (el) el.remove();
        if (editTarget && editTarget.id === msgId) {
          clearContextBar();
          msgInput.value = "";
        }
        if (replyTarget && replyTarget.id === msgId) {
          clearContextBar();
        }
      })
      .catch(function () {
        alert("Не удалось удалить сообщение.");
      });
  });

  ctxBtnForward.addEventListener("click", function () {
    var m = contextTargetMsg;
    closeContextMenu();
    if (!m) return;
    forwardTargetMsg = m;
    openForwardModal();
  });

  function openForwardModal() {
    forwardChatsList.innerHTML = "";
    var writableChats = chats.filter(function (c) {
      return (c.kind || "dm") !== "channel" || c.owner === currentUser;
    });
    if (!writableChats.length) {
      forwardChatsList.innerHTML = '<div class="empty-chats">Нет доступных чатов</div>';
      openModal(modalForward);
      return;
    }
    writableChats.forEach(function (chat) {
      var displayName = chat.title || chat.peer;
      var row = document.createElement("div");
      row.className = "chat-row";

      var avatarEl = document.createElement("div");
      avatarEl.className = "m3-avatar";
      renderAvatarElement(avatarEl, displayName, chat.peer_avatar);

      var textBox = document.createElement("div");
      textBox.className = "chat-row-text";

      var nameEl = document.createElement("div");
      nameEl.className = "chat-row-name";
      renderHandleElement(nameEl, chat.peer, displayName);

      textBox.appendChild(nameEl);
      row.appendChild(avatarEl);
      row.appendChild(textBox);

      row.addEventListener("click", function () {
        executeForwardToChat(chat);
      });
      forwardChatsList.appendChild(row);
    });
    openModal(modalForward);
  }

  function executeForwardToChat(targetChat) {
    if (!forwardTargetMsg || !targetChat) return;
    var orig = forwardTargetMsg;
    forwardTargetMsg = null;
    closeModal(modalForward);

    var author = orig.forwardedFrom || orig.sender;
    var payload = encryptMessage({
      sender: currentUser,
      text: orig.text || "",
      time: new Date().toTimeString().slice(0, 5),
      forwardedFrom: author,
      attachment: orig.attachment || null
    }, targetChat.room_id);

    fetch(serverUrl + "/api/messages", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        room_id: targetChat.room_id,
        payload: payload,
        created_at: Date.now()
      })
    })
      .then(function (r) {
        if (!r.ok) throw new Error("fwd");
        openRoom(targetChat);
      })
      .catch(function () {
        alert("Не удалось переслать сообщение.");
      });
  }

  // ==========================================
  // Меню скрепки: Камера / Галерея / Файл
  // ==========================================
  var btnPickFile = document.getElementById("btn-pick-file");
  var btnPickCamera = document.getElementById("btn-pick-camera");
  var btnPickGallery = document.getElementById("btn-pick-gallery");
  var btnPickDoc = document.getElementById("btn-pick-doc");

  function closeAttachMenu() {
    if (attachMenu) attachMenu.classList.remove("open");
  }

  btnPickFile.addEventListener("click", function (e) {
    e.stopPropagation();
    attachMenu.classList.toggle("open");
  });

  document.addEventListener("click", function (e) {
    if (attachMenu && !attachMenu.contains(e.target) && e.target !== btnPickFile && !btnPickFile.contains(e.target)) {
      closeAttachMenu();
    }
  });

  btnPickCamera.addEventListener("click", function () {
    closeAttachMenu();
    cameraPicker.value = "";
    cameraPicker.click();
  });

  btnPickGallery.addEventListener("click", function () {
    closeAttachMenu();
    galleryPicker.value = "";
    galleryPicker.click();
  });

  btnPickDoc.addEventListener("click", function () {
    closeAttachMenu();
    if (typeof window.showOpenFilePicker === "function") {
      window.showOpenFilePicker({
        multiple: false,
        startIn: "documents"
      })
        .then(function (handles) {
          if (handles && handles[0]) {
            return handles[0].getFile();
          }
          return null;
        })
        .then(function (file) {
          if (file) handleFile(file);
        })
        .catch(function (err) {
          if (err && err.name === "AbortError") return;
          filePicker.value = "";
          filePicker.click();
        });
    } else {
      filePicker.value = "";
      filePicker.click();
    }
  });

  [cameraPicker, galleryPicker, filePicker].forEach(function (inp) {
    inp.addEventListener("change", function (e) {
      if (e.target.files && e.target.files[0]) {
        handleFile(e.target.files[0]);
      }
    });
  });

  msgInput.addEventListener("paste", function (e) {
    var items = e.clipboardData && e.clipboardData.items;
    if (!items) return;
    for (var i = 0; i < items.length; i++) {
      if (items[i].kind === "file") {
        var f = items[i].getAsFile();
        if (f) {
          e.preventDefault();
          handleFile(f);
          return;
        }
      }
    }
  });

  function handleFile(file) {
    var low = String(file.name || "").toLowerCase();
    var isVid = String(file.type || "").indexOf("video/") === 0 || VIDEO_EXT.some(function (ext) {
      return low.indexOf(ext, low.length - ext.length) !== -1;
    });
    if (isVid) {
      alert("Видео не поддерживается.");
      return;
    }

    var isPhoto =
      String(file.type || "").indexOf("image/") === 0 &&
      file.type !== "image/gif" &&
      file.type !== "image/svg+xml";

    if (isPhoto) {
      compressPhotoFile(file).then(function (obj) {
        if (obj.size > MAX_FILE_BYTES) {
          alert("Фото больше 10 МБ.");
          return;
        }
        pendingFile = obj;
        renderAttachBar();
      }).catch(function () {
        alert("Не удалось обработать фото.");
      });
      return;
    }

    if (file.size > MAX_FILE_BYTES) {
      alert("Файл больше 10 МБ (" + formatSize(file.size) + ").");
      return;
    }

    var reader = new FileReader();
    reader.onload = function () {
      pendingFile = {
        kind: "file",
        name: file.name,
        size: file.size,
        dataUrl: reader.result
      };
      renderAttachBar();
    };
    reader.readAsDataURL(file);
  }

  function compressPhotoFile(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        URL.revokeObjectURL(url);
        var w = img.naturalWidth;
        var h = img.naturalHeight;
        var resized = false;
        if (w * h > MAX_PHOTO_PIXELS) {
          var scale = Math.sqrt(MAX_PHOTO_PIXELS / (w * h));
          w = Math.floor(w * scale);
          h = Math.floor(h * scale);
          resized = true;
        }
        var canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        canvas.getContext("2d").drawImage(img, 0, 0, w, h);
        var dataUrl = canvas.toDataURL("image/jpeg", 0.85);
        var comma = dataUrl.indexOf(",");
        var size = Math.ceil(((dataUrl.length - comma - 1) * 3) / 4);
        if (size > MAX_FILE_BYTES) {
          dataUrl = canvas.toDataURL("image/jpeg", 0.7);
          size = Math.ceil(((dataUrl.length - comma - 1) * 3) / 4);
        }
        resolve({
          kind: "image",
          name: String(file.name || "photo").replace(/\.[^.]+$/, "") + ".jpg",
          size: size,
          meta: w + "x" + h + (resized ? " (до 12 МП)" : "") + " • " + formatSize(size),
          dataUrl: dataUrl
        });
      };
      img.onerror = function () {
        URL.revokeObjectURL(url);
        reject(new Error("img"));
      };
      img.src = url;
    });
  }

  function renderAttachBar() {
    if (!pendingFile) return;
    attachBar.classList.remove("hidden");
    if (pendingFile.kind === "image") {
      attachInfo.innerHTML =
        '<img class="attach-thumb" src="' + pendingFile.dataUrl + '" />' +
        '<div><div class="attach-name">' + escapeText(pendingFile.name) + '</div>' +
        '<div class="attach-sub">' + escapeText(pendingFile.meta) + "</div></div>";
    } else {
      attachInfo.innerHTML =
        '<div class="file-badge">FILE</div>' +
        '<div><div class="attach-name">' + escapeText(pendingFile.name) + '</div>' +
        '<div class="attach-sub">' + formatSize(pendingFile.size) + "</div></div>";
    }
  }

  function clearAttach() {
    pendingFile = null;
    attachBar.classList.add("hidden");
    attachInfo.innerHTML = "";
  }

  document.getElementById("btn-clear-attach").addEventListener("click", clearAttach);

  // Отправка нового сообщения / поста ИЛИ сохранение редактирования
  composerForm.addEventListener("submit", function (e) {
    e.preventDefault();
    if (sending || !activeChat) return;
    var txt = msgInput.value.trim();

    if (editTarget) {
      if (!txt && !editTarget.attachment) return;
      sending = true;
      btnSend.disabled = true;

      var targetToEdit = editTarget;
      var updatedObj = {
        sender: targetToEdit.sender,
        text: txt,
        time: targetToEdit.time,
        edited: true,
        replyTo: targetToEdit.replyTo || null,
        forwardedFrom: targetToEdit.forwardedFrom || null,
        attachment: targetToEdit.attachment || null
      };
      var encryptedEdited = encryptMessage(updatedObj, activeChat.room_id);

      fetch(serverUrl + "/api/messages/edit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          room_id: activeChat.room_id,
          msg_id: targetToEdit.id,
          payload: encryptedEdited
        })
      })
        .then(function (r) {
          if (!r.ok) throw new Error("edit");
          return r.json();
        })
        .then(function () {
          updatedObj.id = targetToEdit.id;
          roomMessagesMap[targetToEdit.id] = updatedObj;
          renderOrUpdateBubble(updatedObj, true, false);
          msgInput.value = "";
          clearContextBar();
        })
        .catch(function () {
          alert("Не удалось отредактировать сообщение.");
        })
        .finally(function () {
          sending = false;
          btnSend.disabled = false;
        });
      return;
    }

    if (!txt && !pendingFile) return;
    sending = true;
    btnSend.disabled = true;

    var rawMsg = {
      sender: currentUser,
      text: txt,
      time: new Date().toTimeString().slice(0, 5),
      replyTo: replyTarget ? {
        id: replyTarget.id,
        sender: replyTarget.sender,
        text: replyTarget.text
      } : null,
      attachment: pendingFile ? {
        kind: pendingFile.kind,
        name: pendingFile.name,
        size: pendingFile.size,
        dataUrl: pendingFile.dataUrl
      } : null
    };
    var payload = encryptMessage(rawMsg, activeChat.room_id);

    fetch(serverUrl + "/api/messages", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        room_id: activeChat.room_id,
        sender: currentUser,
        payload: payload,
        created_at: Date.now()
      })
    })
      .then(function (r) {
        if (!r.ok) throw new Error("send");
        return r.json();
      })
      .then(function (resData) {
        msgInput.value = "";
        clearAttach();
        clearContextBar();
        if (resData && resData.id && resData.id > lastId) {
          lastId = resData.id;
          rawMsg.id = resData.id;
          roomMessagesMap[resData.id] = rawMsg;
          renderOrUpdateBubble(rawMsg, false, true);
          messagesList.scrollTop = messagesList.scrollHeight;
        } else {
          pollMessages(true);
        }
      })
      .catch(function () {
        alert("Не удалось отправить сообщение.");
      })
      .finally(function () {
        sending = false;
        btnSend.disabled = false;
      });
  });

  // Настройки
  function openSettings() {
    settingsMsg.textContent = "";
    if (currentUser) {
      settingsProfileCard.classList.remove("hidden");
      renderAvatarElement(settingsAvatarPreview, currentUser, myAvatar);
      renderHandleElement(settingsUserVal, currentUser);
      if (myAvatar) {
        btnRemoveAvatar.classList.remove("hidden");
      } else {
        btnRemoveAvatar.classList.add("hidden");
      }
      btnOpenSwitch.classList.remove("hidden");
      btnLogout.classList.remove("hidden");
      btnDeleteAccount.classList.remove("hidden");
    } else {
      settingsProfileCard.classList.add("hidden");
      btnOpenSwitch.classList.add("hidden");
      btnLogout.classList.add("hidden");
      btnDeleteAccount.classList.add("hidden");
    }
    settingsServerInput.value = serverUrl;
    pingDot.classList.remove("ok");
    pingText.textContent = "Проверка...";
    openModal(modalSettings);
    checkPing(serverUrl);
  }

  document.getElementById("open-settings-auth").addEventListener("click", openSettings);
  document.getElementById("open-settings-app").addEventListener("click", openSettings);

  function checkPing(url) {
    return fetch(url + "/api/ping")
      .then(function (r) {
        if (!r.ok) throw new Error();
        pingDot.classList.add("ok");
        pingText.textContent = "Сервер в сети";
        return true;
      })
      .catch(function () {
        pingDot.classList.remove("ok");
        pingText.textContent = "Сервер недоступен";
        return false;
      });
  }

  document.getElementById("btn-save-settings").addEventListener("click", function () {
    serverUrl = setServerUrl(settingsServerInput.value || DEFAULT_SERVER);
    settingsServerInput.value = serverUrl;
    checkPing(serverUrl).then(function (ok) {
      if (ok && currentUser) syncChats();
      setTimeout(function () {
        closeModal(modalSettings);
      }, 220);
    });
  });

  // Открытие чата / вступление в группу или канал по @имени
  function submitNewChat() {
    var peerSlug = cleanCommunitySlug(newChatUserInput.value);
    if (!peerSlug) {
      newChatMsg.textContent = "Введите имя после @";
      return;
    }
    newChatMsg.textContent = "Поиск...";

    fetch(serverUrl + "/api/chats", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        me: currentUser,
        peer: "@" + peerSlug
      })
    })
      .then(function (r) {
        return r.json().then(function (d) {
          return { ok: r.ok, data: d };
        });
      })
      .then(function (res) {
        if (!res.ok) {
          newChatMsg.textContent = (res.data && res.data.error) || "Не найдено";
          return;
        }
        closeModal(modalNewChat);
        syncChats();
        openRoom(res.data.chat);
      })
      .catch(function () {
        newChatMsg.textContent = "Нет связи с сервером";
      });
  }

  document.getElementById("btn-create-chat").addEventListener("click", submitNewChat);
  newChatUserInput.addEventListener("keydown", function (e) {
    if (e.key === "Enter") {
      e.preventDefault();
      submitNewChat();
    }
  });

  // Удаление личной переписки целиком
  btnClearRoom.addEventListener("click", function () {
    if (!activeChat || (activeChat.kind || "dm") !== "dm") return;
    var roomToDelete = activeChat.room_id;
    var peerName = activeChat.peer;
    if (!confirm("Удалить переписку с " + peerName + "?")) return;

    fetch(serverUrl + "/api/chats?room_id=" + encodeURIComponent(roomToDelete), {
      method: "DELETE"
    })
      .then(function (r) {
        if (!r.ok) throw new Error("delete_chat");
        return r.json();
      })
      .then(function () {
        chats = chats.filter(function (c) {
          return c.room_id !== roomToDelete;
        });
        saveCachedChats(currentUser, chats);
        activeChat = null;
        lastId = 0;
        roomMessagesMap = {};
        clearContextBar();
        clearAttach();
        messagesList.innerHTML = "";
        mainApp.classList.remove("in-room");
        chatRoom.classList.add("hidden");
        chatPlaceholder.classList.remove("hidden");
        renderChats();
      })
      .catch(function () {
        alert("Не удалось удалить переписку.");
      });
  });

  document.querySelectorAll(".btn-close-modal").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var backdrop = btn.closest(".m3-backdrop");
      if (backdrop === modalPhoto) {
        resetPhotoTransform();
      }
      closeModal(backdrop);
    });
  });

  document.querySelectorAll(".m3-backdrop").forEach(function (backdrop) {
    backdrop.addEventListener("click", function (e) {
      if (e.target === backdrop) {
        if (backdrop === modalPhoto) {
          resetPhotoTransform();
        }
        closeModal(backdrop);
      }
    });
  });

  function triggerDownload(dataUrl, name) {
    var a = document.createElement("a");
    a.href = dataUrl;
    a.download = name || "file";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }

  var rememberedUser = getActiveAccount();
  if (rememberedUser) {
    showMainApp(rememberedUser);
  } else {
    showAuthScreen();
  }
});
