(function () {
  const loginTarget = window.location.pathname.includes("_test") ? "login_test.html" : "login.html";
  const token = localStorage.getItem("progressa_token");
  if (!token) {
    window.location.replace(loginTarget);
    return;
  }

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

  function initMobilePetPeek() {
    const page = window.location.pathname.split("/").pop() || "index.html";
    if (page.includes("_test") || page === "pet.html" || page === "login.html") return;
    if (sessionStorage.getItem("progressa_pet_peek_dismissed") === "1") return;
    if (document.querySelector(".pet-peek-dock")) return;

    const dock = document.createElement("aside");
    dock.className = "pet-peek-dock";
    dock.setAttribute("aria-label", "Streak Pet");

    const link = document.createElement("a");
    link.className = "pet-peek-pill";
    link.href = "pet.html";

    const emojiSpan = document.createElement("span");
    emojiSpan.className = "pet-peek-emoji";
    emojiSpan.setAttribute("aria-hidden", "true");

    const textSpan = document.createElement("span");
    textSpan.className = "pet-peek-text";

    link.append(emojiSpan, textSpan);

    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "pet-peek-close";
    closeBtn.setAttribute("aria-label", "Hide Streak Pet shortcut");
    closeBtn.textContent = "×";

    dock.append(link, closeBtn);
    document.body.appendChild(dock);

    const syncBadge = () => {
      const cached = readCachedPetBadge();
      emojiSpan.textContent = cached?.emoji || "🔥";
      const streakValue = Number.isFinite(Number(cached?.currentStreak)) ? Number(cached.currentStreak) : null;
      textSpan.textContent = streakValue !== null ? `${cached.petName || "Pet"} · ${streakValue}d` : "Streak Pet";
    };
    syncBadge();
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

  document.addEventListener("DOMContentLoaded", async () => {
    initMobileInputFocusGuard();
    initMobilePetPeek();
    const logoutButton = document.getElementById("logout-button");
    const updateProfileMenu = createProfileMenu(logoutButton);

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
          document.documentElement.lang = user.preferredLanguage;
          localStorage.setItem("progressa_language", user.preferredLanguage);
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
