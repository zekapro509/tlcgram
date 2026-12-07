document.addEventListener("DOMContentLoaded", function () {
  var DEFAULT_SERVER = "http://192.168.0.186:8080";
  var MAX_PHOTO_PIXELS = 12000000;
  var MAX_FILE_BYTES = 10 * 1024 * 1024;
  var VIDEO_EXT = [".mp4", ".mov", ".avi", ".mkv", ".webm", ".wmv", ".flv", ".3gp", ".m4v"];

  // Эксклюзивные галочки только для этих двух аккаунтов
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

  function normalizeAtHandle(raw) {
    var h = cleanHandle(raw);
    return h ? "@" + h : "";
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

  // Запоминание активного аккаунта и списка аккаунтов на устройстве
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
  var chatPlaceholder = document.getElementById("chat-placeholder");
  var chatRoom = document.getElementById("chat-room");
  var roomAvatar = document.getElementById("room-avatar");
  var roomPeerName = document.getElementById("room-peer-name");
  var roomPeerStatus = document.getElementById("room-peer-status");
  var messagesList = document.getElementById("messages-list");

  var attachBar = document.getElementById("attach-bar");
  var attachInfo = document.getElementById("attach-info");
  var attachMenu = document.getElementById("attach-menu");
  var cameraPicker = document.getElementById("camera-picker");
  var galleryPicker = document.getElementById("gallery-picker");
  var filePicker = document.getElementById("file-picker");
  var composerForm = document.getElementById("composer-form");
  var msgInput = document.getElementById("msg-input");
  var btnSend = document.getElementById("btn-send");

  var modalSettings = document.getElementById("modal-settings");
  var settingsUserBox = document.getElementById("settings-user-box");
  var settingsUserVal = document.getElementById("settings-user-val");
  var settingsServerInput = document.getElementById("settings-server");
  var pingDot = document.getElementById("ping-dot");
  var pingText = document.getElementById("ping-text");
  var btnOpenSwitch = document.getElementById("btn-open-switch");
  var btnLogout = document.getElementById("btn-logout");
  var btnDeleteAccount = document.getElementById("btn-delete-account");
  var settingsMsg = document.getElementById("settings-msg");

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
  var serverUrl = getServerUrl();
  var chats = [];
  var activeChat = null;
  var lastId = 0;
  var pendingFile = null;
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
    closeModal(modalSettings);
    closeModal(modalSwitchAccount);
    closeModal(modalNewChat);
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

  // Отрисовка @username с эксклюзивной галочкой (только для @zekapro509 и @tlczekapro509)
  function renderHandleElement(container, username) {
    if (!container) return;
    var norm = normalizeAtHandle(username);
    container.innerHTML = "";
    var wrap = document.createElement("span");
    wrap.className = "handle-wrap";

    var txt = document.createElement("span");
    txt.className = "handle-text";
    txt.textContent = norm;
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

  // Зуминг фото двумя пальцами + перетаскивание + двойной тап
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
      if (e.touches.length < 2) {
        pinchStartDist = 0;
      }
      if (e.touches.length === 0) {
        isDragging = false;
      }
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

  // Фильтрация ввода @username (никаких эмодзи и спецсимволов)
  [loginUserInput, regUserInput, newChatUserInput, switchUserInput].forEach(function (inp) {
    if (!inp) return;
    inp.addEventListener("input", function () {
      var c = cleanHandle(inp.value);
      if (inp.value !== c) inp.value = c;
    });
  });

  // Сохранённые аккаунты на экране входа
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

  // Переключение Войти / Зарегистрироваться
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

  // Вход
  formLogin.addEventListener("submit", function (e) {
    e.preventDefault();
    var h = cleanHandle(loginUserInput.value);
    var p = loginPassInput.value;
    if (!h) {
      loginMsg.textContent = "Введите юзернейм после @";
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
        showMainApp(res.data.username);
      })
      .catch(function () {
        loginMsg.textContent = "Нет связи с сервером. Проверьте адрес в настройках";
      })
      .finally(function () {
        loginSubmitBtn.disabled = false;
      });
  });

  // Регистрация
  formRegister.addEventListener("submit", function (e) {
    e.preventDefault();
    var h = cleanHandle(regUserInput.value);
    var p = regPassInput.value;
    if (!h) {
      regMsg.textContent = "Введите юзернейм после @";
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
    saveAccountSession(currentUser);
    chats = getCachedChats(currentUser);
    activeChat = null;
    lastId = 0;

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
    activeChat = null;
    chats = [];
    clearAttach();
    closeAllModals();
    mainApp.classList.add("hidden");
    authScreen.classList.remove("hidden");
    loginMsg.textContent = "";
    regMsg.textContent = "";
    settingsMsg.textContent = "";
    renderAuthSavedAccounts();
  }

  // Выйти из текущего аккаунта (оставляя сохранённый список для быстрого выбора)
  btnLogout.addEventListener("click", function () {
    clearActiveAccountSession();
    showAuthScreen();
  });

  // Свап аккаунтов с обязательным вводом пароля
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

  // Удаление аккаунта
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
        if (data && Array.isArray(data.chats)) {
          chats = data.chats;
          saveCachedChats(currentUser, chats);
          renderChats();
        }
      })
      .catch(function () {});
  }

  function renderChats() {
    chatsContainer.innerHTML = "";
    if (!chats.length) {
      chatsContainer.innerHTML = '<div class="empty-chats">Пока нет чатов</div>';
      return;
    }
    chats.forEach(function (chat) {
      var isAct = activeChat && activeChat.room_id === chat.room_id;
      var av = cleanHandle(chat.peer).slice(0, 2) || "@";
      var row = document.createElement("div");
      row.className = "chat-row" + (isAct ? " active" : "");

      var avatarEl = document.createElement("div");
      avatarEl.className = "m3-avatar";
      avatarEl.textContent = av;

      var textBox = document.createElement("div");
      textBox.className = "chat-row-text";

      var nameEl = document.createElement("div");
      nameEl.className = "chat-row-name";
      renderHandleElement(nameEl, chat.peer);

      var subEl = document.createElement("div");
      subEl.className = "chat-row-sub";
      subEl.textContent = "Нажмите, чтобы открыть";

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
    clearAttach();
    messagesList.innerHTML = "";

    mainApp.classList.add("in-room");
    chatPlaceholder.classList.add("hidden");
    chatRoom.classList.remove("hidden");

    roomAvatar.textContent = cleanHandle(chat.peer).slice(0, 2) || "@";
    renderHandleElement(roomPeerName, chat.peer);
    roomPeerStatus.textContent = "Загрузка...";
    renderChats();
    pollMessages(true);
  }

  document.getElementById("btn-back").addEventListener("click", function () {
    mainApp.classList.remove("in-room");
    activeChat = null;
    clearAttach();
    chatRoom.classList.add("hidden");
    chatPlaceholder.classList.remove("hidden");
    renderChats();
  });

  function pollMessages(forceScroll) {
    if (!activeChat) return;
    var nearBottom = messagesList.scrollHeight - messagesList.scrollTop - messagesList.clientHeight < 120;

    fetch(serverUrl + "/api/messages?room_id=" + encodeURIComponent(activeChat.room_id) + "&after_id=" + lastId)
      .then(function (r) {
        if (!r.ok) throw new Error("net");
        return r.json();
      })
      .then(function (data) {
        roomPeerStatus.textContent = "В сети";
        var rows = (data && data.messages) || [];
        rows.forEach(function (row) {
          if (row.id <= lastId) return;
          lastId = row.id;
          try {
            var msg = decryptMessage(row.payload, activeChat.room_id);
            renderBubble(msg);
          } catch (e) {
            var errDiv = document.createElement("div");
            errDiv.className = "msg-bubble err";
            errDiv.textContent = "Не удалось прочитать сообщение";
            messagesList.appendChild(errDiv);
          }
        });
        if (forceScroll || nearBottom) {
          messagesList.scrollTop = messagesList.scrollHeight;
        }
      })
      .catch(function () {
        roomPeerStatus.textContent = "Нет связи с сервером";
      });
  }

  function renderBubble(msg) {
    var bubble = document.createElement("div");
    bubble.className = "msg-bubble " + (msg.sender === currentUser ? "out" : "in");

    if (msg.attachment) {
      if (msg.attachment.kind === "image") {
        var img = document.createElement("img");
        img.className = "msg-img";
        img.src = msg.attachment.dataUrl;
        img.addEventListener("click", function () {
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
        fBox.addEventListener("click", function () {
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

    var tm = document.createElement("div");
    tm.className = "msg-time";
    tm.textContent = msg.time || "";
    bubble.appendChild(tm);

    messagesList.appendChild(bubble);
  }

  // Меню скрепки: Камера / Галерея / Файл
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
    filePicker.value = "";
    filePicker.click();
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

  composerForm.addEventListener("submit", function (e) {
    e.preventDefault();
    if (sending || !activeChat) return;
    var txt = msgInput.value.trim();
    if (!txt && !pendingFile) return;

    sending = true;
    btnSend.disabled = true;

    var payload = encryptMessage({
      sender: currentUser,
      text: txt,
      time: new Date().toTimeString().slice(0, 5),
      attachment: pendingFile ? {
        kind: pendingFile.kind,
        name: pendingFile.name,
        size: pendingFile.size,
        dataUrl: pendingFile.dataUrl
      } : null
    }, activeChat.room_id);

    fetch(serverUrl + "/api/messages", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        room_id: activeChat.room_id,
        payload: payload,
        created_at: Date.now()
      })
    })
      .then(function (r) {
        if (!r.ok) throw new Error("send");
        msgInput.value = "";
        clearAttach();
        pollMessages(true);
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
      settingsUserBox.classList.remove("hidden");
      renderHandleElement(settingsUserVal, currentUser);
      btnOpenSwitch.classList.remove("hidden");
      btnLogout.classList.remove("hidden");
      btnDeleteAccount.classList.remove("hidden");
    } else {
      settingsUserBox.classList.add("hidden");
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

  // Новый чат по @username
  document.getElementById("btn-new-chat").addEventListener("click", function () {
    newChatUserInput.value = "";
    newChatMsg.textContent = "";
    openModal(modalNewChat);
    newChatUserInput.focus();
  });

  function submitNewChat() {
    var peerHandle = cleanHandle(newChatUserInput.value);
    if (!peerHandle) {
      newChatMsg.textContent = "Введите юзернейм после @";
      return;
    }
    newChatMsg.textContent = "Поиск...";

    fetch(serverUrl + "/api/chats", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        me: currentUser,
        peer: "@" + peerHandle
      })
    })
      .then(function (r) {
        return r.json().then(function (d) {
          return { ok: r.ok, data: d };
        });
      })
      .then(function (res) {
        if (!res.ok) {
          newChatMsg.textContent = (res.data && res.data.error) || "Пользователь не найден";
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

  // Удаление переписки целиком
  document.getElementById("btn-clear-room").addEventListener("click", function () {
    if (!activeChat) return;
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

  // Закрытие модалки по клику на затемнённый фон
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

  // Старт: если браузер помнит активный аккаунт — сразу заходим в него
  var rememberedUser = getActiveAccount();
  if (rememberedUser) {
    showMainApp(rememberedUser);
  } else {
    showAuthScreen();
  }
});
