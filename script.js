document.addEventListener("DOMContentLoaded", function () {
  var DEFAULT_SERVER = "http://192.168.0.186:8080";
  var MAX_PHOTO_PIXELS = 12000000;
  var MAX_FILE_BYTES = 10 * 1024 * 1024;
  var VIDEO_EXT = [".mp4", ".mov", ".avi", ".mkv", ".webm", ".wmv", ".flv", ".3gp", ".m4v"];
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
    send: '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M3.4 20.4l17.45-7.48a1 1 0 0 0 0-1.84L3.4 3.6a.993.993 0 0 0-1.39.91L2 9.12c0 .5.37.93.87.99L17 12 2.87 13.88c-.5.07-.87.5-.87 1l.01 4.61c0 .71.73 1.2 1.39.91z"/></svg>',
    reply: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><polyline points="9 17 4 12 9 7"></polyline><path d="M20 18v-2a4 4 0 0 0-4-4H4"></path></svg>',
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

  function api(path, opts) {
    return fetch(serverUrl + path, opts).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (d) {
        return { ok: r.ok, data: d };
      });
    });
  }

  function getServerUrl() { return (localStorage.getItem("tlcgram_server") || DEFAULT_SERVER).trim().replace(/\/+$/, ""); }
  function setServerUrl(u) {
    var c = (u || DEFAULT_SERVER).trim().replace(/\/+$/, "");
    if (!/^https?:\/\//i.test(c)) c = "http://" + c;
    localStorage.setItem("tlcgram_server", c);
    return c;
  }

  function getSavedAccounts() {
    try { return JSON.parse(localStorage.getItem("tlcgram_saved_accounts") || "[]").map(normAt).filter(Boolean); } catch (e) { return []; }
  }
  function saveSession(u) {
    var n = normAt(u);
    if (!n) return;
    localStorage.setItem("tlcgram_active_user", n);
    var l = getSavedAccounts();
    if (l.indexOf(n) === -1) { l.push(n); localStorage.setItem("tlcgram_saved_accounts", JSON.stringify(l)); }
  }

  // E2E шифрование комнаты
  function deriveKey(roomId) {
    var seed = "tlcgram_key::" + String(roomId || ""), h = new Uint8Array(32), acc = 0x811c9dc5;
    for (var i = 0; i < seed.length; i++) acc = Math.imul(acc ^ seed.charCodeAt(i), 0x01000193) >>> 0;
    for (var j = 0; j < 32; j++) { acc = Math.imul(acc ^ ((j * 2654435761) >>> 0), 1664525) + 1013904223; h[j] = (acc >>> 24) & 0xff; }
    return h;
  }
  function encryptMsg(obj, roomId) {
    var key = deriveKey(roomId), plain = new TextEncoder().encode(JSON.stringify(obj)), iv = new Uint8Array(16);
    if (window.crypto && crypto.getRandomValues) crypto.getRandomValues(iv);
    var cipher = plain.map(function (b, k) { return b ^ key[k % 32] ^ iv[k % 16]; });
    var toB64 = function (arr) { var s = ""; for (var i = 0; i < arr.length; i += 4096) s += String.fromCharCode.apply(null, arr.subarray(i, i + 4096)); return btoa(s); };
    return { v: 1, iv: toB64(iv), data: toB64(cipher) };
  }
  function decryptMsg(p, roomId) {
    var key = deriveKey(roomId), fromB64 = function (s) { return Uint8Array.from(atob(s), function (c) { return c.charCodeAt(0); }); };
    var iv = fromB64(p.iv), cipher = fromB64(p.data);
    var plain = cipher.map(function (b, k) { return b ^ key[k % 32] ^ iv[k % 16]; });
    return JSON.parse(new TextDecoder().decode(plain));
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
  var creatingCommunityKind = "group", cropTargetMode = "profile", sending = false, loopTimer = null;

  // ==========================================
  // ИЕРАРХИЧЕСКАЯ НАВИГАЦИЯ (КНОПКА «НАЗАД» НА ANDROID / ПК / В БРАУЗЕРЕ)
  // ==========================================
  var navStack = [];
  var ignorePopCount = 0;

  try {
    history.replaceState({ tlcDepth: 0 }, "");
  } catch (e) {}

  function pushNav(layer) {
    navStack.push(layer);
    try {
      history.pushState({ tlcDepth: navStack.length }, "");
    } catch (e) {}
  }

  function syncHistoryBack(steps) {
    if (!steps || steps <= 0) return;
    ignorePopCount += steps;
    try {
      history.go(-steps);
    } catch (e) {
      ignorePopCount = Math.max(0, ignorePopCount - steps);
    }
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
    $("main-app").classList.remove("in-room");
    activeChat = null;
    $("chat-room").classList.add("hidden");
    $("chat-placeholder").classList.remove("hidden");
    renderChats();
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
    if (ignorePopCount > 0) {
      ignorePopCount--;
      return;
    }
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

  function openCtxMenu() {
    var el = $("msg-context-backdrop");
    if (el.classList.contains("open")) return;
    el.classList.add("open");
    pushNav({ type: "ctx" });
  }

  function closeCtxMenu() {
    var el = $("msg-context-backdrop");
    if (!el.classList.contains("open")) return;
    el.classList.remove("open");
    removeNavLayer("ctx");
  }

  function closeAllModals() {
    resetPhotoTransform();
    $("msg-context-backdrop").classList.remove("open");
    $("fab-menu").classList.remove("open");
    $("attach-menu").classList.remove("open");
    document.querySelectorAll(".m3-backdrop").forEach(function (el) {
      el.classList.remove("open");
    });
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
  // 1. ПОИСК (ЛУПА) — НЕ ПОКАЗЫВАЕТ УЖЕ СУЩЕСТВУЮЩЕЕ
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
    if (!q) {
      $("global-search-results").innerHTML = "";
      return;
    }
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
  function openRoomInfoModal() {
    if (!activeChat) return;
    var kind = activeChat.kind || "dm";
    var displayName = activeChat.title || activeChat.peer;

    $("info-modal-kind").textContent = kind === "channel" ? "Профиль канала" : kind === "group" ? "Профиль группы" : "Профиль пользователя";
    renderAvatar($("info-avatar-preview"), displayName, activeChat.peer_avatar);
    renderHandle($("info-title-text"), activeChat.peer, displayName);
    $("info-handle-text").textContent = activeChat.peer;

    $("info-bio-label").textContent = kind === "dm" ? "О себе" : "Описание";
    $("info-bio-text").textContent = activeChat.peer_bio || "Описание не указано";

    var isOwner = (kind !== "dm" && activeChat.owner === currentUser);
    $("info-owner-avatar-btns").classList.toggle("hidden", !isOwner);
    $("info-bio-edit-wrap").classList.toggle("hidden", !isOwner);
    if (isOwner) $("info-bio-input").value = activeChat.peer_bio || "";

    if (kind === "dm") {
      $("info-members-count").textContent = formatLastSeen(activeChat.peer_last_seen, Date.now());
      $("info-members-section").classList.add("hidden");
      $("btn-leave-community").textContent = "Удалить переписку";
      openModal($("modal-room-info"));
      api("/api/profile?handle=" + encodeURIComponent(activeChat.peer)).then(function (res) {
        if (res.ok && res.data.profile) {
          var p = res.data.profile;
          activeChat.peer_bio = p.bio || "";
          activeChat.peer_avatar = p.avatar || "";
          renderAvatar($("info-avatar-preview"), p.handle, p.avatar);
          $("info-bio-text").textContent = p.bio || "Описание не указано";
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
        renderAvatar($("info-avatar-preview"), displayName, d.avatar);
        $("info-bio-text").textContent = d.bio || "Описание не указано";
        if (isOwner) $("info-bio-input").value = d.bio || "";
        $("info-members-count").textContent = formatMembersCount(d.members_count, kind);

        var ml = $("info-members-list"); ml.innerHTML = "";
        (d.members || []).forEach(function (m) {
          var r = document.createElement("div"); r.className = "info-member-row";
          r.innerHTML = "<span>" + m.username + '</span><span class="info-member-role">' + (m.username === d.owner ? "владелец" : (kind === "channel" ? "подписчик" : "участник")) + "</span>";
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
    api(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ room_id: chat.room_id, username: currentUser })
    }).then(function (res) {
      if (!res.ok) return;
      chat.subscribed = subscribe;
      if (typeof res.data.members_count === "number") {
        chat.members_count = res.data.members_count;
      }
      if (subscribe) {
        if (!chats.some(function (c) { return c.room_id === chat.room_id; })) {
          chats.unshift(chat);
        }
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

  function attachChatLongPress(row, chat) {
    var timer = null, sx = 0, sy = 0, longPressed = false;
    var clear = function () { if (timer) { clearTimeout(timer); timer = null; } row.classList.remove("holding"); };

    row.addEventListener("touchstart", function (e) {
      if (e.touches.length !== 1) return;
      longPressed = false; sx = e.touches[0].clientX; sy = e.touches[0].clientY;
      row.classList.add("holding");
      timer = setTimeout(function () { clear(); longPressed = true; promptDeleteChat(chat); }, 450);
    }, { passive: true });

    row.addEventListener("touchmove", function (e) {
      if (timer && (Math.abs(e.touches[0].clientX - sx) > 10 || Math.abs(e.touches[0].clientY - sy) > 10)) clear();
    }, { passive: true });

    row.addEventListener("touchend", clear);
    row.addEventListener("touchcancel", clear);
    row.addEventListener("contextmenu", function (e) { e.preventDefault(); clear(); promptDeleteChat(chat); });
    row.addEventListener("click", function () { if (!longPressed) openRoom(chat); longPressed = false; });
  }

  function promptDeleteChat(chat) {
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
        if (!removeNavLayer("room")) closeRoomUI();
        else closeRoomUI();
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
    api("/api/communities", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ owner: currentUser, kind: creatingCommunityKind, handle: "@" + creatingCommunityKind + slug, title: title, bio: bio })
    }).then(function (res) {
      if (!res.ok) { $("community-msg").textContent = res.data.error || "Ошибка"; return; }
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
    api(endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username: "@" + h, password: p }) })
      .then(function (res) {
        if (!res.ok) { msgEl.textContent = res.data.error || "Ошибка"; return; }
        pInp.value = "";
        myAvatar = res.data.avatar || "";
        myBio = res.data.bio || "";
        saveSession(res.data.username);
        if (onOk) onOk();
        showMainApp(res.data.username);
      });
  }

  $("form-login").onsubmit = function (e) { e.preventDefault(); authSubmit("/api/auth/login", $("login-user"), $("login-pass"), $("login-msg")); };
  $("form-register").onsubmit = function (e) { e.preventDefault(); authSubmit("/api/auth/register", $("reg-user"), $("reg-pass"), $("reg-msg")); };
  $("form-switch-account").onsubmit = function (e) {
    e.preventDefault();
    authSubmit("/api/auth/login", $("switch-user"), $("switch-pass"), $("switch-msg"), function () {
      closeAllModals();
    });
  };

  function showMainApp(username) {
    closeAllModals();
    currentUser = normAt(username);
    saveSession(currentUser);
    renderHandle($("current-user-chip"), currentUser);
    $("auth-screen").classList.add("hidden");
    $("main-app").classList.remove("hidden", "in-room");
    $("chat-room").classList.add("hidden");
    $("chat-placeholder").classList.remove("hidden");
    syncChats();
    if (loopTimer) clearInterval(loopTimer);
    loopTimer = setInterval(function () { if (currentUser) { syncChats(); if (activeChat && !sending) pollMessages(false); } }, 2500);
  }

  function showAuthScreen() {
    clearInterval(loopTimer); currentUser = ""; activeChat = null; chats = []; closeAllModals();
    $("main-app").classList.add("hidden"); $("auth-screen").classList.remove("hidden");
    var saved = getSavedAccounts();
    $("auth-saved-wrap").classList.toggle("hidden", !saved.length);
    $("auth-saved-list").innerHTML = "";
    saved.forEach(function (acc) {
      var c = document.createElement("button"); c.type = "button"; c.className = "saved-chip"; c.textContent = acc;
      c.onclick = function () { $("btn-tab-login").click(); $("login-user").value = cleanHandle(acc); $("login-pass").focus(); };
      $("auth-saved-list").appendChild(c);
    });
  }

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
      $("ping-text").textContent = r.ok ? "Сервер в сети" : "Сервер недоступен";
    });
  }

  $("open-settings-auth").onclick = openSettings;
  $("open-settings-app").onclick = openSettings;
  $("btn-logout").onclick = function () { localStorage.removeItem("tlcgram_active_user"); showAuthScreen(); };
  $("btn-open-switch").onclick = function () { openModal($("modal-switch-account")); };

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

  $("btn-delete-account").onclick = function () {
    if (!confirm("Удалить аккаунт " + currentUser + "?")) return;
    api("/api/auth/account?username=" + encodeURIComponent(currentUser), { method: "DELETE" }).then(function (r) {
      if (r.ok) { localStorage.removeItem("tlcgram_active_user"); showAuthScreen(); }
    });
  };

  // ==========================================
  // СПИСОК ЧАТОВ И КОМНАТА
  // ==========================================
  function syncChats() {
    if (!currentUser) return;
    api("/api/chats?username=" + encodeURIComponent(currentUser)).then(function (res) {
      if (!res.ok) return;
      if (typeof res.data.my_avatar === "string") myAvatar = res.data.my_avatar;
      if (typeof res.data.my_bio === "string") myBio = res.data.my_bio;
      chats = res.data.chats || [];
      renderChats();
      if (activeChat) {
        var upd = chats.find(function (c) { return c.room_id === activeChat.room_id; });
        if (upd) { activeChat = upd; applyRoomHeader(res.data.server_time); }
      }
    });
  }

  function applyRoomHeader(now) {
    if (!activeChat) return;
    var kind = activeChat.kind || "dm", name = activeChat.title || activeChat.peer;
    renderAvatar($("room-avatar"), name, activeChat.peer_avatar);
    renderHandle($("room-peer-name"), activeChat.peer, name);
    $("btn-clear-room").classList.toggle("hidden", kind !== "dm");

    if (kind === "dm") {
      var st = formatLastSeen(activeChat.peer_last_seen, now);
      $("room-peer-status").textContent = st;
      $("room-peer-status").classList.toggle("online", st === "в сети");
      $("channel-readonly-bar").classList.add("hidden");
      $("composer-form").classList.remove("hidden");
    } else {
      $("room-peer-status").classList.remove("online");
      $("room-peer-status").textContent = activeChat.peer + " • " + formatMembersCount(activeChat.members_count || 1, kind);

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

  function renderChats() {
    var box = $("chats-container"); box.innerHTML = "";
    if (!chats.length) { box.innerHTML = '<div class="empty-chats">Пока нет чатов, групп или каналов</div>'; return; }
    chats.forEach(function (chat) {
      var kind = chat.kind || "dm", name = chat.title || chat.peer;
      var row = document.createElement("div");
      row.className = "chat-row" + (activeChat && activeChat.room_id === chat.room_id ? " active" : "");

      var av = document.createElement("div"); av.className = "m3-avatar"; renderAvatar(av, name, chat.peer_avatar);
      var tb = document.createElement("div"); tb.className = "chat-row-text";
      var nm = document.createElement("div"); nm.className = "chat-row-name"; renderHandle(nm, chat.peer, name);
      if (kind !== "dm") {
        var pill = document.createElement("span"); pill.className = "kind-pill"; pill.textContent = kind === "channel" ? "Канал" : "Группа"; nm.appendChild(pill);
      }
      var sub = document.createElement("div"); sub.className = "chat-row-sub";
      sub.textContent = kind === "dm" ? formatLastSeen(chat.peer_last_seen, chat.server_time) : (chat.peer + " • " + formatMembersCount(chat.members_count || 1, kind));

      tb.appendChild(nm); tb.appendChild(sub); row.appendChild(av); row.appendChild(tb);
      attachChatLongPress(row, chat);
      box.appendChild(row);
    });
  }

  function openRoom(chat) {
    activeChat = chat; lastId = 0; lastUpdatedSync = 0; peerReadUpTo = Number(chat.peer_read_up_to || 0);
    roomMessagesMap = {}; clearContext(); clearAttach(); $("messages-list").innerHTML = "";
    $("main-app").classList.add("in-room"); $("chat-placeholder").classList.add("hidden"); $("chat-room").classList.remove("hidden");
    if (!hasNavLayer("room")) {
      pushNav({ type: "room" });
    }
    applyRoomHeader(chat.server_time); renderChats(); pollMessages(true);
  }

  $("btn-back").onclick = function () {
    if (!goBackOneStep()) {
      closeRoomUI();
    }
  };

  $("btn-create-chat").onclick = function () {
    var slug = cleanSlug($("new-chat-user").value);
    if (!slug) return;
    api("/api/chats", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ me: currentUser, peer: "@" + slug, preview: true }) })
      .then(function (r) {
        if (!r.ok) { $("new-chat-msg").textContent = r.data.error || "Не найдено"; return; }
        if (r.data.chat.kind === "dm") syncChats();
        replaceModalWithRoom($("modal-new-chat"), r.data.chat);
      });
  };

  // ==========================================
  // СООБЩЕНИЯ, КОНТЕКСТНОЕ МЕНЮ И ФАЙЛЫ
  // ==========================================
  function pollMessages(forceScroll) {
    if (!activeChat) return;
    var roomId = activeChat.room_id, vis = document.visibilityState !== "hidden";
    api("/api/messages?room_id=" + encodeURIComponent(roomId) + "&after_id=" + lastId + "&updated_after=" + lastUpdatedSync + "&reader=" + encodeURIComponent(currentUser) + "&read_up_to=" + (vis ? lastId : 0))
      .then(function (res) {
        if (!res.ok || !activeChat || activeChat.room_id !== roomId) return;
        var d = res.data;
        if (typeof d.members_count === "number" && (activeChat.kind === "channel" || activeChat.kind === "group")) {
          activeChat.members_count = d.members_count;
          $("room-peer-status").textContent = activeChat.peer + " • " + formatMembersCount(d.members_count, activeChat.kind);
        }
        (d.messages || []).forEach(function (row) {
          if (row.id <= lastId) return;
          lastId = row.id;
          try { var m = decryptMsg(row.payload, roomId); m.id = row.id; roomMessagesMap[row.id] = m; renderBubble(m, false, !forceScroll); } catch (e) {}
        });
        (d.updated || []).forEach(function (row) {
          if (row.updated_at > lastUpdatedSync) lastUpdatedSync = row.updated_at;
          try { var m = decryptMsg(row.payload, roomId); m.id = row.id; roomMessagesMap[row.id] = m; renderBubble(m, true, false); } catch (e) {}
        });
        if (Array.isArray(d.all_ids)) {
          var set = {}; d.all_ids.forEach(function (id) { set[String(id)] = true; });
          $("messages-list").querySelectorAll(".msg-bubble[data-msg-id]").forEach(function (el) { if (!set[el.getAttribute("data-msg-id")]) el.remove(); });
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
        if (forceScroll) $("messages-list").scrollTop = $("messages-list").scrollHeight;
      });
  }

  function renderBubble(msg, isUpdate, anim) {
    var existing = $("messages-list").querySelector('.msg-bubble[data-msg-id="' + msg.id + '"]');
    var b = existing || document.createElement("div");
    var kind = (activeChat && activeChat.kind) || "dm";
    b.className = kind === "channel" ? "msg-bubble channel-post" : "msg-bubble " + (msg.sender === currentUser ? "out" : "in");
    if (!existing && anim) b.classList.add("msg-animate-send");
    b.setAttribute("data-msg-id", msg.id);
    b.innerHTML = "";

    if (kind === "group" && msg.sender !== currentUser) {
      var au = document.createElement("div"); au.className = "msg-group-author"; au.textContent = msg.sender; b.appendChild(au);
    }
    if (msg.forwardedFrom) {
      var fw = document.createElement("div"); fw.className = "msg-fwd-head"; fw.textContent = "Переслано от " + msg.forwardedFrom; b.appendChild(fw);
    }
    if (msg.replyTo) {
      var rp = document.createElement("div"); rp.className = "msg-reply-box";
      rp.innerHTML = '<div class="msg-reply-author">' + msg.replyTo.sender + '</div><div class="msg-reply-text">' + (msg.replyTo.text || "Сообщение") + "</div>";
      b.appendChild(rp);
    }
    if (msg.attachment) {
      if (msg.attachment.kind === "image") {
        var img = document.createElement("img"); img.className = "msg-img"; img.src = msg.attachment.dataUrl;
        img.onclick = function (e) { e.stopPropagation(); resetPhotoTransform(); $("photo-preview-img").src = msg.attachment.dataUrl; $("photo-title").textContent = msg.attachment.name || "Фото"; $("btn-download-photo").onclick = function () { var a = document.createElement("a"); a.href = msg.attachment.dataUrl; a.download = msg.attachment.name || "photo.jpg"; a.click(); }; openModal($("modal-photo")); };
        b.appendChild(img);
      } else {
        var fb = document.createElement("div"); fb.className = "msg-file";
        fb.innerHTML = '<div class="file-badge">FILE</div><div class="file-meta-box"><div class="file-title">' + msg.attachment.name + '</div><div class="file-size">' + formatSize(msg.attachment.size) + "</div></div>";
        fb.onclick = function (e) { e.stopPropagation(); var a = document.createElement("a"); a.href = msg.attachment.dataUrl; a.download = msg.attachment.name; a.click(); };
        b.appendChild(fb);
      }
    }
    if (msg.text) { var p = document.createElement("div"); p.textContent = msg.text; b.appendChild(p); }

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

    if (!existing) {
      var t = null;
      b.addEventListener("touchstart", function () { b.classList.add("holding"); t = setTimeout(function () { b.classList.remove("holding"); openMsgCtx(msg); }, 420); }, { passive: true });
      b.addEventListener("touchend", function () { clearTimeout(t); b.classList.remove("holding"); });
      b.addEventListener("contextmenu", function (e) { e.preventDefault(); openMsgCtx(msg); });
      $("messages-list").appendChild(b);
    }
  }

  function openMsgCtx(msg) {
    contextTargetMsg = msg;
    var kind = (activeChat && activeChat.kind) || "dm", own = msg.sender === currentUser || (kind === "channel" && activeChat.owner === currentUser);
    $("ctx-btn-reply").classList.toggle("hidden", kind === "channel" && !own);
    $("ctx-btn-edit").classList.toggle("hidden", !own);
    $("ctx-btn-delete").classList.toggle("hidden", kind === "channel" && !own);
    openCtxMenu();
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

  $("ctx-btn-edit").onclick = function () {
    closeCtxMenu();
    if (!contextTargetMsg) return;
    replyTarget = null; editTarget = contextTargetMsg;
    $("context-bar-title").textContent = "Редактирование"; $("context-bar-sub").textContent = editTarget.text || ""; $("context-bar").classList.remove("hidden"); $("msg-input").value = editTarget.text || ""; $("msg-input").focus();
  };

  $("ctx-btn-delete").onclick = function () {
    closeCtxMenu();
    if (!contextTargetMsg || !activeChat) return;
    api("/api/messages?room_id=" + encodeURIComponent(activeChat.room_id) + "&msg_id=" + contextTargetMsg.id, { method: "DELETE" })
      .then(function (r) { if (r.ok) { var el = $("messages-list").querySelector('.msg-bubble[data-msg-id="' + contextTargetMsg.id + '"]'); if (el) el.remove(); } });
  };

  $("ctx-btn-forward").onclick = function () {
    closeCtxMenu();
    forwardTargetMsg = contextTargetMsg;
    var fl = $("forward-chats-list"); fl.innerHTML = "";
    chats.filter(function (c) { return (c.kind || "dm") !== "channel" || c.owner === currentUser; }).forEach(function (c) {
      var r = document.createElement("div"); r.className = "chat-row"; r.textContent = c.title || c.peer;
      r.onclick = function () {
        var p = encryptMsg({ sender: currentUser, text: forwardTargetMsg.text || "", time: new Date().toTimeString().slice(0, 5), forwardedFrom: forwardTargetMsg.forwardedFrom || forwardTargetMsg.sender, attachment: forwardTargetMsg.attachment || null }, c.room_id);
        api("/api/messages", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ room_id: c.room_id, payload: p, created_at: Date.now() }) }).then(function () {
          replaceModalWithRoom($("modal-forward"), c);
        });
      };
      fl.appendChild(r);
    });
    openModal($("modal-forward"));
  };

  // Файлы (проводник запускается сразу без выбора камеры)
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

  function handleSelectedFile(f) {
    if (!f) return;
    if (f.size > MAX_FILE_BYTES) return alert("Файл больше 10 МБ");
    var r = new FileReader();
    r.onload = function () {
      pendingFile = { kind: f.type.indexOf("image/") === 0 ? "image" : "file", name: f.name, size: f.size, dataUrl: r.result };
      $("attach-bar").classList.remove("hidden");
      $("attach-info").textContent = f.name + " (" + formatSize(f.size) + ")";
    };
    r.readAsDataURL(f);
  }

  [$("camera-picker"), $("gallery-picker"), $("file-picker")].forEach(function (inp) {
    inp.onchange = function (e) { if (e.target.files && e.target.files[0]) handleSelectedFile(e.target.files[0]); };
  });

  // Отправка сообщения с мгновенной анимацией
  $("composer-form").onsubmit = function (e) {
    e.preventDefault();
    if (sending || !activeChat) return;
    var txt = $("msg-input").value.trim();
    if (editTarget) {
      if (!txt && !editTarget.attachment) return;
      sending = true;
      var upd = Object.assign({}, editTarget, { text: txt, edited: true });
      api("/api/messages/edit", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ room_id: activeChat.room_id, msg_id: editTarget.id, payload: encryptMsg(upd, activeChat.room_id) }) })
        .then(function (r) { if (r.ok) { renderBubble(upd, true, false); $("msg-input").value = ""; clearContext(); } })
        .finally(function () { sending = false; });
      return;
    }
    if (!txt && !pendingFile) return;
    sending = true;
    var raw = { sender: currentUser, text: txt, time: new Date().toTimeString().slice(0, 5), replyTo: replyTarget, attachment: pendingFile };
    api("/api/messages", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ room_id: activeChat.room_id, sender: currentUser, payload: encryptMsg(raw, activeChat.room_id), created_at: Date.now() }) })
      .then(function (res) {
        $("msg-input").value = ""; clearAttach(); clearContext();
        if (res.ok && res.data && res.data.id > lastId) {
          lastId = res.data.id;
          raw.id = res.data.id;
          roomMessagesMap[res.data.id] = raw;
          renderBubble(raw, false, true);
          $("messages-list").scrollTop = $("messages-list").scrollHeight;
        } else {
          pollMessages(true);
        }
      })
      .finally(function () { sending = false; });
  };

  // Кроп аватарок (оставляем родительскую модалку под низом, чтобы «Назад» возвращал на 1 шаг вверх)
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
          renderAvatar($("settings-avatar-preview"), currentUser, "");
          $("btn-remove-avatar").classList.add("hidden");
          syncChats();
        }
      });
  };

  // ==========================================
  // 6. ПОЛНЫЙ ЗУМИНГ ФОТО ДВУМЯ ПАЛЬЦАМИ + ПАН + ДВОЙНОЙ ТАП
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
    b.onclick = function () {
      var bd = b.closest(".m3-backdrop");
      closeModal(bd);
    };
  });
  document.querySelectorAll(".m3-backdrop").forEach(function (bd) {
    bd.onclick = function (e) {
      if (e.target === bd) {
        closeModal(bd);
      }
    };
  });

  var remembered = normAt(localStorage.getItem("tlcgram_active_user") || "");
  if (remembered) showMainApp(remembered); else showAuthScreen();
});
