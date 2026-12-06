(function () {
  const loginTarget = window.location.pathname.includes("_test") ? "login_test.html" : "login.html";
  const token = localStorage.getItem("progressa_token");
  if (!token) {
    window.location.replace(loginTarget);
    return;
  }

  const FILIPINO_UI_MAP = {
    "calendar": "Kalendaryo",
    "create task": "Gumawa ng task",
    "+ create task": "+ Gumawa ng task",
    "create with ai": "Gumawa gamit ang AI",
    "own creation": "Sariling gawa",
    "small steps count. keep moving at your pace.": "Mahalaga ang maliliit na hakbang. Magpatuloy sa sarili mong bilis.",
    "small steps count.": "Mahalaga ang maliliit na hakbang.",
    "keep moving at your pace.": "Magpatuloy sa sarili mong bilis.",
    "save": "I-save",
    "save changes": "I-save ang mga pagbabago",
    "cancel": "Kanselahin",
    "dismiss": "Isara",
    "edit": "I-edit",
    "delete": "Burahin",
    "view": "Tingnan",
    "accept": "Tanggapin",
    "reject": "Tanggihan",
    "sign out": "Mag-sign out",
    "profile settings": "Mga setting ng profile",
    "good morning": "Magandang umaga",
    "good afternoon": "Magandang hapon",
    "good evening": "Magandang gabi",
    "here is what deserves your attention today.": "Ito ang mga kailangan mong unahin ngayong araw.",
    "new task": "Bagong task",
    "+ new task": "+ Bagong task",
    "this week": "Ngayong linggo",
    "your streak pet": "ANG STREAK PET MO",
    "day streak": "araw na streak",
    "day streak 🔥": "araw na streak 🔥",
    "meet your pet": "Tingnan ang pet mo",
    "priority": "Prayoridad",
    "today's tasks": "Mga task ngayon",
    "today": "Ngayon",
    "ask for a next step": "Magtanong para sa susunod na hakbang",
    "listening…": "Nakikinig…",
    "listening...": "Nakikinig…",
    "understanding your task…": "Pinoproseso ang task mo…",
    "understanding your task...": "Pinoproseso ang task mo…",
    "gemini voice draft": "Draft mula sa Gemini Voice",
    "sort by": "Ayusin ayon sa",
    "due date": "Due date / Deadline",
    "overdue": "Overdue",
    "due today": "Ngayon",
    "due tomorrow": "Bukas",
    "later": "Sa susunod",
    "no due date": "Walang deadline",
    "completed": "Tapos na",
    "select all": "Piliin lahat",
    "delete selected": "Burahin ang napili",
    "mark task complete": "Markahan bilang tapos na",
    "task name": "Pangalan ng task",
    "description": "Detalye",
    "difficulty": "Antas ng hirap",
    "low": "Mababa",
    "medium": "Katamtaman",
    "high": "Mataas",
    "easy": "Madali",
    "moderate": "Katamtaman",
    "hard": "Mahirap",
    "steps": "Mga hakbang",
    "no steps added.": "Walang nakalagay na hakbang.",
    "details": "Detalye",
    "ai guide": "Gabay ng AI",
    "selected day": "NAPILING ARAW",
    "nothing planned": "Walang nakaplanong task",
    "reschedule task": "I-RESCHEDULE ANG TASK",
    "reschedule a task": "I-reschedule ang task",
    "task to reschedule": "Task na ire-reschedule",
    "best open days (no ai needed)": "Pinakamaluluwag na araw (hindi kailangan ng AI)",
    "new date (manual or ai)": "Bagong petsa (manual o AI)",
    "new date": "Bagong petsa",
    "when are you free?": "Kailan ka bakante?",
    "preview date": "Silipin ang petsa",
    "ai suggest": "Magpa-suggest sa AI",
    "ask ai": "Magpa-suggest sa AI",
    "confirm reschedule": "Kumpirmahin ang paglipat",
    "a moment to reflect.": "Oras para mag-reflect.",
    "new entry": "Bagong entry",
    "+ new entry": "+ Bagong entry",
    "create entry": "Bagong entry",
    "recent entries": "Mga recent na entry",
    "what's on your mind?": "Ano ang nasa isip mo?",
    "focused": "Nakapokus",
    "hopeful": "Umaasa",
    "calm": "Kalmado",
    "tired": "Pagod",
    "get ai reflection coach feedback": "Kumuha ng feedback mula sa AI Reflection Coach",
    "reflect with ai": "Mag-reflect gamit ang AI",
    "grow a little every day.": "Mag-grow nang paunti-unti araw-araw.",
    "grow a little": "Mag-grow nang paunti-unti",
    "every day.": "araw-araw.",
    "milestones": "Mga Milestone",
    "unlocked": "Nabuksan",
    "personal ai & study reviewer.": "Personal na AI at Study Reviewer.",
    "personal ai &": "Personal na AI at",
    "study reviewer.": "Study Reviewer.",
    "+ new chat": "+ Bagong Chat",
    "+ new reviewer": "+ Bagong Chat",
    "attach pdf / image": "Mag-attach ng PDF / Image",
    "📎 attach file": "📎 Mag-attach ng File",
    "summary + practice quizzes": "Summary + Practice Quiz",
    "progress over time": "Progress mo sa paglipas ng panahon",
    "completed tasks": "Natapos na Tasks",
    "tasks completed": "Natapos na tasks",
    "goal updates": "Update sa Goal",
    "best day": "Pinakaaktibong araw",
    "most active day": "Pinakaaktibong araw",
    "best week": "Pinakaaktibong linggo",
    "accomplishments": "Mga Nagawa",
    "theme": "Tema",
    "light": "Maliwanag",
    "dark": "Madilim",
    "save preferences": "I-save ang preferences",
    "save profile": "I-save ang profile",
    "upload photo": "Mag-upload ng photo",
    "remove photo": "Alisin ang photo",
    "enable notifications": "I-on ang notifications",
    "turn off notifications": "I-off ang notifications",
    "turn off notifications on this device": "I-off ang notifications sa device na ito",
    "send test notification": "Magpadala ng test notification",
    "delete personal data": "Burahin ang personal data",
    "delete account permanently": "Tuluyang burahin ang account",
    "view all": "Tingnan lahat",
    "refresh": "I-refresh",
    "preferences saved.": "Na-save ang preferences.",
    "profile updated.": "Na-update ang profile.",
  };

  const UPPERCASE_PRESERVED_KEYS = new Set([
    "this week",
    "your streak pet",
    "selected day",
    "reschedule task",
    "milestones",
  ]);

  const ORIGINAL_TEXT_NODES = new WeakMap();
  const IGNORED_TAGS = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "CODE", "PRE", "TEXTAREA"]);
  const SKIPPED_USER_SELECTOR = "#user-name, #pet-name, #pet-title, #profile-email, .task-item-title, .dashboard-task-link strong, .journal-detail-full-content, .ai-file-chip span";
  let currentLanguage = localStorage.getItem("progressa_language") === "fil" ? "fil" : "en";
  let isApplyingTranslations = false;
  let translationObserver = null;

  function translateCorePhrase(rawCore) {
    if (!rawCore) return rawCore;
    const normalized = rawCore.replace(/\u2019/g, "'").replace(/\s+/g, " ").trim();
    if (!normalized) return rawCore;
    const lower = normalized.toLowerCase();

    if (Object.prototype.hasOwnProperty.call(FILIPINO_UI_MAP, lower)) {
      const mapped = FILIPINO_UI_MAP[lower];
      if (UPPERCASE_PRESERVED_KEYS.has(lower) && normalized === normalized.toUpperCase()) {
        return mapped.toUpperCase();
      }
      return mapped;
    }

    let match = normalized.match(/^Overdue by (\d+) days?$/i);
    if (match) return `Overdue nang ${match[1]} araw`;

    match = normalized.match(/^Overdue by (\d+) hours?$/i);
    if (match) return `Overdue nang ${match[1]} oras`;

    match = normalized.match(/^Overdue by (\d+) minutes?$/i);
    if (match) return `Overdue nang ${match[1]} minuto`;

    match = normalized.match(/^(\d+)\s+selected$/i);
    if (match) return `${match[1]} ang napili`;

    match = normalized.match(/^(\d+)\s+days?\s+left$/i);
    if (match) return `${match[1]} araw na lang`;

    if (normalized.includes(" · ")) {
      const parts = normalized.split(" · ");
      let changed = false;
      const translatedParts = parts.map((part) => {
        const next = translateCorePhrase(part);
        if (next !== part) changed = true;
        return next;
      });
      if (changed) return translatedParts.join(" · ");
    }

    return rawCore;
  }

  function translateTextString(raw) {
    const match = raw.match(/^(\s*)([\s\S]*?)(\s*)$/);
    if (!match) return raw;
    const [, leading, core, trailing] = match;
    const translated = translateCorePhrase(core);
    if (translated === core) return raw;
    return `${leading}${translated}${trailing}`;
  }

  function shouldSkipTextNode(node) {
    const parent = node.parentElement;
    if (!parent) return true;
    if (IGNORED_TAGS.has(parent.tagName)) return true;
    if (parent.closest("[data-no-i18n]")) return true;
    if (parent.closest(SKIPPED_USER_SELECTOR)) return true;
    return false;
  }

  function translateElementAttributes(element, lang) {
    if (!element || element.nodeType !== 1 || IGNORED_TAGS.has(element.tagName)) return;
    const attrs = [
      ["placeholder", "i18nOrigPlaceholder"],
      ["title", "i18nOrigTitle"],
      ["aria-label", "i18nOrigAriaLabel"],
    ];
    for (const [attr, dataKey] of attrs) {
      if (!element.hasAttribute(attr)) continue;
      if (element.dataset[dataKey] === undefined) {
        element.dataset[dataKey] = element.getAttribute(attr) || "";
      }
      const original = element.dataset[dataKey];
      const nextValue = lang === "fil" ? translateTextString(original) : original;
      if (element.getAttribute(attr) !== nextValue) {
        element.setAttribute(attr, nextValue);
      }
    }
  }

  function translateSubtree(root, lang) {
    if (!root) return;
    isApplyingTranslations = true;
    try {
      if (root.nodeType === 1) {
        translateElementAttributes(root, lang);
        const elements = root.querySelectorAll("[placeholder], [title], [aria-label]");
        for (const element of elements) {
          translateElementAttributes(element, lang);
        }
      }

      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      let current = walker.nextNode();
      while (current) {
        if (!shouldSkipTextNode(current)) {
          if (!ORIGINAL_TEXT_NODES.has(current)) {
            ORIGINAL_TEXT_NODES.set(current, current.nodeValue || "");
          }
          const original = ORIGINAL_TEXT_NODES.get(current);
          const nextValue = lang === "fil" ? translateTextString(original) : original;
          if (current.nodeValue !== nextValue) {
            current.nodeValue = nextValue;
          }
        }
        current = walker.nextNode();
      }
    } finally {
      isApplyingTranslations = false;
    }
  }

  function applyProgressaLanguage(language) {
    currentLanguage = language === "fil" ? "fil" : "en";
    document.documentElement.lang = currentLanguage;
    if (document.body) {
      translateSubtree(document.body, currentLanguage);
    }
  }

  function initLanguageObserver() {
    if (translationObserver || !document.body) return;
    translationObserver = new MutationObserver((mutations) => {
      if (isApplyingTranslations || currentLanguage !== "fil") return;
      isApplyingTranslations = true;
      try {
        for (const mutation of mutations) {
          if (mutation.type === "characterData") {
            const node = mutation.target;
            if (!shouldSkipTextNode(node)) {
              ORIGINAL_TEXT_NODES.set(node, node.nodeValue || "");
              const nextValue = translateTextString(node.nodeValue || "");
              if (node.nodeValue !== nextValue) {
                node.nodeValue = nextValue;
              }
            }
          } else if (mutation.type === "attributes" && mutation.target.nodeType === 1) {
            const el = mutation.target;
            const attrMap = {
              placeholder: "i18nOrigPlaceholder",
              title: "i18nOrigTitle",
              "aria-label": "i18nOrigAriaLabel",
            };
            const dataKey = attrMap[mutation.attributeName];
            if (dataKey) {
              el.dataset[dataKey] = el.getAttribute(mutation.attributeName) || "";
              const nextValue = translateTextString(el.dataset[dataKey]);
              if (el.getAttribute(mutation.attributeName) !== nextValue) {
                el.setAttribute(mutation.attributeName, nextValue);
              }
            }
          } else if (mutation.type === "childList") {
            for (const added of mutation.addedNodes) {
              if (added.nodeType === 1) {
                translateSubtree(added, currentLanguage);
              } else if (added.nodeType === 3 && !shouldSkipTextNode(added)) {
                ORIGINAL_TEXT_NODES.set(added, added.nodeValue || "");
                const nextValue = translateTextString(added.nodeValue || "");
                if (added.nodeValue !== nextValue) {
                  added.nodeValue = nextValue;
                }
              }
            }
          }
        }
      } finally {
        isApplyingTranslations = false;
      }
    });

    translationObserver.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ["placeholder", "title", "aria-label"],
    });
  }

  window.applyProgressaLanguage = applyProgressaLanguage;

  function createProfileMenu(button) {
    if (!button) return null;

    const wrapper = document.createElement("div");
    wrapper.className = "profile-menu";
    button.parentNode.insertBefore(wrapper, button);
    wrapper.appendChild(button);

    const panel = document.createElement("div");
    panel.className = "profile-menu-panel";
    panel.id = "profile-menu-panel";
    panel.hidden = true;

    const account = document.createElement("div");
    account.className = "profile-menu-account";
    const name = document.createElement("strong");
    name.textContent = "Your profile";
    const email = document.createElement("span");
    account.append(name, email);

    const isTestEnv = window.location.pathname.includes("_test");
    const settingsLink = document.createElement("a");
    settingsLink.href = isTestEnv ? "settings_test.html" : "settings.html";
    settingsLink.textContent = "Profile settings";

    const signOutButton = document.createElement("button");
    signOutButton.type = "button";
    signOutButton.className = "profile-menu-signout";
    signOutButton.textContent = "Sign out";

    panel.append(account, settingsLink, signOutButton);
    wrapper.appendChild(panel);
    button.setAttribute("aria-haspopup", "true");
    button.setAttribute("aria-expanded", "false");
    button.setAttribute("aria-controls", panel.id);
    button.setAttribute("aria-label", "Open profile menu");
    button.title = "Profile and account settings";

    function close() {
      panel.hidden = true;
      button.setAttribute("aria-expanded", "false");
    }

    button.addEventListener("click", () => {
      const open = panel.hidden;
      panel.hidden = !open;
      button.setAttribute("aria-expanded", String(open));
      if (open) settingsLink.focus();
    });
    signOutButton.addEventListener("click", () => {
      clearAuthSession();
      window.location.replace(loginTarget);
    });
    document.addEventListener("pointerdown", (event) => {
      if (!wrapper.contains(event.target)) close();
    });
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && !panel.hidden) {
        close();
        button.focus();
      }
    });

    return (user) => {
      name.textContent = user.displayName || user.email || "Your profile";
      email.textContent = user.email || "";
      email.hidden = !user.email;
    };
  }

  function initMobileInputFocusGuard() {
    const mobileQuery = window.matchMedia("(max-width: 980px)");
    const isTextEntry = (target) => {
      if (!target || target.readOnly || target.disabled) return false;
      if (target.tagName === "TEXTAREA") return true;
      if (target.tagName !== "INPUT") return false;
      return !["checkbox", "radio", "file", "button", "submit", "hidden", "range", "color"].includes(target.type);
    };

    document.addEventListener("focusin", (event) => {
      if (mobileQuery.matches && isTextEntry(event.target)) {
        document.body.classList.add("mobile-input-focused");
      }
    });

    document.addEventListener("focusout", () => {
      setTimeout(() => {
        const active = document.activeElement;
        if (!mobileQuery.matches || !isTextEntry(active)) {
          document.body.classList.remove("mobile-input-focused");
        }
      }, 80);
    });
  }

  function readCachedPetBadge() {
    try {
      const raw = localStorage.getItem("progressa_pet_badge");
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function resolvePetStage(pet) {
    const numericStage = Number(pet?.stage);
    if (Number.isFinite(numericStage) && numericStage >= 1) {
      return Math.min(5, Math.max(1, numericStage));
    }
    const streak = Number(pet?.currentStreak);
    if (!Number.isFinite(streak)) return 1;
    if (streak >= 30) return 5;
    if (streak >= 14) return 4;
    if (streak >= 7) return 3;
    if (streak >= 3) return 2;
    return 1;
  }

  function initMobilePetPeek() {
    const page = window.location.pathname.split("/").pop() || "index.html";
    if (page.includes("_test") || page === "pet.html" || page === "login.html") return;
    if (sessionStorage.getItem("progressa_pet_peek_dismissed") === "1") return;
    if (document.querySelector(".pet-peek-dock")) return;

    const dock = document.createElement("aside");
    dock.className = "pet-peek-dock";
    dock.setAttribute("aria-label", "Streak Pet");

    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "pet-peek-close";
    closeBtn.setAttribute("aria-label", "Hide Streak Pet shortcut");
    closeBtn.textContent = "×";

    const link = document.createElement("a");
    link.className = "pet-peek-pill";
    link.href = "pet.html";

    const textSpan = document.createElement("span");
    textSpan.className = "pet-peek-text";

    const avatarSpan = document.createElement("span");
    avatarSpan.className = "pet-peek-avatar";
    avatarSpan.setAttribute("aria-hidden", "true");

    link.append(textSpan, avatarSpan);
    dock.append(closeBtn, link);
    document.body.appendChild(dock);

    let renderedStage = null;
    const syncBadge = () => {
      const cached = readCachedPetBadge();
      const streakValue = Number.isFinite(Number(cached?.currentStreak)) ? Number(cached.currentStreak) : null;
      const stage = resolvePetStage(cached);
      dock.dataset.petStage = String(stage);
      textSpan.textContent = streakValue !== null ? `${cached?.petName || "Eggy"} · ${streakValue}d` : "Streak Pet";
      if (renderedStage !== stage || !avatarSpan.firstElementChild) {
        if (typeof renderStreakPetVisual === "function") {
          renderStreakPetVisual(avatarSpan, {
            stage,
            stageName: cached?.stageName || `Stage ${stage}`,
          });
        } else {
          avatarSpan.textContent = cached?.emoji || "🔥";
        }
        renderedStage = stage;
      }
    };
    syncBadge();
    if ((!readCachedPetBadge()?.stage || !readCachedPetBadge()?.petName) && typeof fetchPet === "function") {
      fetchPet().catch(() => null);
    }
    window.addEventListener("progressa:pet-updated", syncBadge);

    let hideTimer = null;
    let intervalId = null;
    const mobileQuery = window.matchMedia("(max-width: 980px)");

    const triggerPeek = () => {
      if (!mobileQuery.matches || document.body.classList.contains("mobile-input-focused")) return;
      if (sessionStorage.getItem("progressa_pet_peek_dismissed") === "1") return;
      dock.classList.add("is-visible");
      clearTimeout(hideTimer);
      hideTimer = setTimeout(() => {
        dock.classList.remove("is-visible");
      }, 5500);
    };

    const initialTimer = setTimeout(triggerPeek, 2200);
    intervalId = setInterval(triggerPeek, 28000);
    window.addEventListener("progressa:task-created", triggerPeek);

    closeBtn.addEventListener("click", () => {
      clearTimeout(initialTimer);
      clearTimeout(hideTimer);
      clearInterval(intervalId);
      sessionStorage.setItem("progressa_pet_peek_dismissed", "1");
      dock.classList.remove("is-visible");
      dock.hidden = true;
    });
  }

  function createNotificationCenter(container, profileMenu) {
    const wrapper = document.createElement("div");
    wrapper.className = "notification-center";

    const toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = "notification-toggle";
    toggle.setAttribute("aria-haspopup", "dialog");
    toggle.setAttribute("aria-expanded", "false");
    toggle.setAttribute("aria-label", "Notifications");
    toggle.title = "Notifications";
    toggle.innerHTML = `
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"></path>
        <path d="M10 21h4"></path>
      </svg>
      <span class="notification-count" hidden></span>
    `;
    const count = toggle.querySelector(".notification-count");

    const preview = document.createElement("section");
    preview.className = "notifications-preview";
    preview.id = "notifications-preview";
    preview.setAttribute("role", "dialog");
    preview.setAttribute("aria-labelledby", "notifications-preview-title");
    preview.hidden = true;
    preview.innerHTML = `
      <header class="notifications-panel-header">
        <h2 id="notifications-preview-title">Recent notifications</h2>
        <button class="notifications-maximize" type="button" aria-label="Maximize notifications" title="Maximize notifications">
          <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <path d="M8 3H3v5M16 3h5v5M3 16v5h5m8 0h5v-5"></path>
          </svg>
          <span>Maximize</span>
        </button>
      </header>
      <p class="notifications-status" role="status" aria-live="polite"></p>
      <ul class="notifications-list notifications-preview-list"></ul>
      <p class="notifications-preview-note"></p>
    `;

    const dialog = document.createElement("dialog");
    dialog.className = "notifications-dialog";
    dialog.setAttribute("aria-labelledby", "notifications-dialog-title");
    dialog.innerHTML = `
      <div class="notifications-dialog-shell">
        <header class="notifications-panel-header notifications-dialog-header">
          <div>
            <p class="eyebrow">YOUR UPDATES</p>
            <h2 id="notifications-dialog-title">All notifications</h2>
          </div>
          <button class="notifications-close" type="button" aria-label="Close notifications">×</button>
        </header>
        <p class="notifications-status" role="status" aria-live="polite"></p>
        <ul class="notifications-list notifications-full-list"></ul>
      </div>
    `;

    const previewStatus = preview.querySelector(".notifications-status");
    const previewList = preview.querySelector(".notifications-list");
    const previewNote = preview.querySelector(".notifications-preview-note");
    const fullStatus = dialog.querySelector(".notifications-status");
    const fullList = dialog.querySelector(".notifications-list");
    const maximizeButton = preview.querySelector(".notifications-maximize");
    const closeButton = dialog.querySelector(".notifications-close");
    let notifications = [];
    let loadError = "";
    let loading = false;
    let loadPromise = null;

    function formatTimestamp(value) {
      const date = new Date(value);
      return Number.isNaN(date.getTime())
        ? ""
        : new Intl.DateTimeFormat(undefined, {
          dateStyle: "medium",
          timeStyle: "short",
        }).format(date);
    }

    function renderList(list, status, entries) {
      list.replaceChildren();
      if (loadError) {
        status.textContent = loadError;
      } else if (loading && notifications.length === 0) {
        status.textContent = "Loading notifications…";
        return;
      } else {
        status.textContent = notifications.length === 0
          ? "You're all caught up."
          : "";
      }

      entries.forEach((notification) => {
        const item = document.createElement("li");
        const link = document.createElement("a");
        link.className = `notification-item${notification.readAt ? "" : " is-unread"}`;
        link.href = notification.url;

        const copy = document.createElement("span");
        copy.className = "notification-item-copy";
        const title = document.createElement("strong");
        title.textContent = notification.title;
        const body = document.createElement("span");
        body.textContent = notification.body;
        copy.append(title, body);

        const timestamp = document.createElement("time");
        timestamp.textContent = formatTimestamp(notification.createdAt);
        timestamp.dateTime = notification.createdAt;
        link.append(copy, timestamp);

        link.addEventListener("click", async (event) => {
          if (notification.readAt) return;
          event.preventDefault();
          try {
            await markNotificationRead(notification.id);
            notification.readAt = new Date().toISOString();
            render();
            window.location.assign(link.href);
          } catch (error) {
            loadError = `Could not mark notification as read: ${error.message}`;
            console.error("Could not mark notification as read:", error);
            render();
          }
        });

        item.appendChild(link);
        list.appendChild(item);
      });
    }

    function render() {
      const unreadCount = notifications.filter((notification) => !notification.readAt).length;
      count.hidden = unreadCount === 0;
      count.textContent = unreadCount > 99 ? "99+" : String(unreadCount);
      toggle.setAttribute(
        "aria-label",
        unreadCount ? `Notifications, ${unreadCount} unread` : "Notifications"
      );
      previewNote.hidden = notifications.length === 0;
      previewNote.textContent = notifications.length > 5
        ? `Showing 5 of ${notifications.length} notifications. Maximize to view all.`
        : "Maximize to open the full notification list.";
      renderList(previewList, previewStatus, notifications.slice(0, 5));
      renderList(fullList, fullStatus, notifications);
    }

    function loadNotifications() {
      if (loadPromise) return loadPromise;
      loading = true;
      loadError = "";
      render();
      loadPromise = fetchNotifications()
        .then((result) => {
          notifications = result;
        })
        .catch((error) => {
          loadError = `Could not load notifications: ${error.message}`;
          console.error("Could not load notifications:", error);
        })
        .finally(() => {
          loading = false;
          loadPromise = null;
          render();
        });
      return loadPromise;
    }

    toggle.setAttribute("aria-controls", preview.id);
    toggle.addEventListener("click", () => {
      const open = preview.hidden;
      preview.hidden = !open;
      toggle.setAttribute("aria-expanded", String(open));
      if (open) void loadNotifications();
    });
    maximizeButton.addEventListener("click", () => {
      preview.hidden = true;
      toggle.setAttribute("aria-expanded", "false");
      dialog.showModal();
      void loadNotifications();
    });
    closeButton.addEventListener("click", () => dialog.close());
    dialog.addEventListener("close", () => toggle.focus());
    dialog.addEventListener("click", (event) => {
      if (event.target === dialog) dialog.close();
    });
    document.addEventListener("pointerdown", (event) => {
      if (!wrapper.contains(event.target)) {
        preview.hidden = true;
        toggle.setAttribute("aria-expanded", "false");
      }
    });
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && !preview.hidden) {
        preview.hidden = true;
        toggle.setAttribute("aria-expanded", "false");
        toggle.focus();
      }
    });

    wrapper.append(toggle, preview);
    container.insertBefore(wrapper, profileMenu);
    container.appendChild(dialog);
    void loadNotifications();
    window.setInterval(() => {
      if (!document.hidden) void loadNotifications();
    }, 60_000);
  }

  document.addEventListener("DOMContentLoaded", async () => {
    applyProgressaLanguage(localStorage.getItem("progressa_language") || document.documentElement.lang || "en");
    initLanguageObserver();
    initMobileInputFocusGuard();
    initMobilePetPeek();
    const logoutButton = document.getElementById("logout-button");
    const updateProfileMenu = createProfileMenu(logoutButton);
    const profileMenu = logoutButton?.closest(".profile-menu");
    if (profileMenu) {
      const headerActions = document.createElement("div");
      headerActions.className = "topbar-actions";
      profileMenu.parentNode.insertBefore(headerActions, profileMenu);
      headerActions.appendChild(profileMenu);
      createNotificationCenter(headerActions, profileMenu);
    }

    try {
      const { user } = await fetchCurrentUser();
      if (user) {
        updateProfileMenu?.(user);
        localStorage.setItem("progressa_user", JSON.stringify(user));
        if (user.theme) {
          document.documentElement.dataset.theme = user.theme;
          localStorage.setItem("progressa_theme", user.theme);
        }
        if (user.preferredLanguage) {
          localStorage.setItem("progressa_language", user.preferredLanguage);
          applyProgressaLanguage(user.preferredLanguage);
        }
        if (logoutButton) {
          const initial = (user.displayName || user.email || "P").trim().charAt(0).toUpperCase();
          logoutButton.textContent = initial || "P";
          try {
            const { avatarDataUrl } = await fetchUserAvatar();
            if (avatarDataUrl) {
              const image = document.createElement("img");
              image.src = avatarDataUrl;
              image.alt = "";
              logoutButton.replaceChildren(image);
            }
          } catch (error) {
            console.error("Could not load profile image:", error);
          }
        }
      }
    } catch (error) {
      // 401 is already handled by fetch.js (clears session & redirects).
      // Do not wipe a valid session on transient 500 or offline errors.
      console.error("Could not refresh profile:", error);
    }
  });
})();
