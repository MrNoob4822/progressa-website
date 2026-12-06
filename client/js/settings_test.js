(function () {
  const profileName = document.getElementById("profile-name");
  const profileEmail = document.getElementById("profile-email");
  const resetEmail = document.getElementById("reset-email");
  const avatarInput = document.getElementById("avatar-file");
  const avatarPreview = document.getElementById("avatar-preview");
  const headerAvatar = document.getElementById("logout-button");
  let accountEmail = "";
  let currentAvatarDataUrl = null;

  function showFeedback(id, message, isError = false) {
    const element = document.getElementById(id);
    element.textContent = message;
    element.classList.toggle("is-error", isError);
  }

  function applyPreferences(theme, language, user = null) {
    document.documentElement.dataset.theme = theme;
    document.documentElement.lang = language;
    localStorage.setItem("progressa_theme", theme);
    localStorage.setItem("progressa_language", language);
    if (user) localStorage.setItem("progressa_user", JSON.stringify(user));
    if (typeof window.applyProgressaLanguage === "function") {
      window.applyProgressaLanguage(language);
    }
  }

  function renderAvatar(dataUrl) {
    currentAvatarDataUrl = dataUrl || null;
    avatarPreview.replaceChildren();
    headerAvatar.replaceChildren();
    const displayName = profileName.value || accountEmail;
    headerAvatar.setAttribute("aria-label", `Open profile menu, ${displayName}`);
    headerAvatar.title = `Profile and account settings (${accountEmail})`;
    if (dataUrl) {
      const previewImage = document.createElement("img");
      previewImage.src = dataUrl;
      previewImage.alt = "Your profile image";
      previewImage.className = "avatar-preview-image";
      avatarPreview.appendChild(previewImage);

      const headerImage = document.createElement("img");
      headerImage.src = dataUrl;
      headerImage.alt = "";
      headerAvatar.appendChild(headerImage);
      document.getElementById("remove-avatar").hidden = false;
      return;
    }

    const initial = (profileName.value || accountEmail || "P").trim().charAt(0).toUpperCase() || "P";
    avatarPreview.textContent = initial;
    headerAvatar.textContent = initial;
    document.getElementById("remove-avatar").hidden = true;
  }

  function createAvatarDataUrl(file) {
    return new Promise((resolve, reject) => {
      const source = URL.createObjectURL(file);
      const image = new Image();
      image.onload = () => {
        URL.revokeObjectURL(source);
        const canvas = document.createElement("canvas");
        const size = 256;
        canvas.width = size;
        canvas.height = size;
        const context = canvas.getContext("2d");
        if (!context) {
          reject(new Error("Image processing is unavailable in this browser."));
          return;
        }
        const cropSize = Math.min(image.naturalWidth, image.naturalHeight);
        const cropX = (image.naturalWidth - cropSize) / 2;
        const cropY = (image.naturalHeight - cropSize) / 2;
        context.drawImage(image, cropX, cropY, cropSize, cropSize, 0, 0, size, size);
        let dataUrl = canvas.toDataURL("image/jpeg", 0.82);
        if (dataUrl.length > 275000) dataUrl = canvas.toDataURL("image/jpeg", 0.65);
        if (dataUrl.length > 275000) {
          reject(new Error("This image is too large to save. Choose a smaller image."));
          return;
        }
        resolve(dataUrl);
      };
      image.onerror = () => {
        URL.revokeObjectURL(source);
        reject(new Error("The selected file could not be opened as an image."));
      };
      image.src = source;
    });
  }

  async function loadSettings() {
    let user;
    try {
      ({ user } = await fetchCurrentUser());
    } catch (error) {
      showFeedback("profile-feedback", `Could not load account settings: ${error.message}`, true);
      return;
    }

    accountEmail = user.email;
    profileName.value = user.displayName || "";
    profileEmail.textContent = user.email || "";
    resetEmail.textContent = user.email || "";
    document.getElementById("theme-choice").value = user.theme || "light";
    document.getElementById("language-choice").value = user.preferredLanguage || "en";
    applyPreferences(user.theme || "light", user.preferredLanguage || "en", user);

    try {
      const { avatarDataUrl } = await fetchUserAvatar();
      renderAvatar(avatarDataUrl);
    } catch (error) {
      showFeedback("avatar-feedback", `Could not load profile image: ${error.message}`, true);
      renderAvatar(null);
    }
    void loadNotificationSettings();
  }

  const TEST_NOTIFICATION_EMAIL = "wamport02@gmail.com";
  const notificationButton = document.getElementById("toggle-notifications");
  const testNotificationButton = document.getElementById("test-notification");
  let vapidPublicKey = "";

  function updateTestNotificationVisibility(enabledHere) {
    if (!testNotificationButton) return;
    const isTestAccount = accountEmail.trim().toLowerCase() === TEST_NOTIFICATION_EMAIL;
    testNotificationButton.hidden = !(isTestAccount && enabledHere);
  }

  function decodeVapidPublicKey(value) {
    const padded = value + "=".repeat((4 - value.length % 4) % 4);
    const binary = atob(padded.replace(/-/g, "+").replace(/_/g, "/"));
    return Uint8Array.from(binary, (character) => character.charCodeAt(0));
  }

  async function loadNotificationSettings() {
    notificationButton.disabled = true;
    if (!window.isSecureContext || !("serviceWorker" in navigator) ||
        !("PushManager" in window) || !("Notification" in window)) {
      notificationButton.disabled = true;
      showFeedback(
        "notifications-feedback",
        "Push notifications require a supported browser and a secure HTTPS connection.",
        true
      );
      return;
    }

    try {
      const pushConfig = await apiGet("/api/notifications/public-key");
      vapidPublicKey = pushConfig.publicKey || "";
      const { subscriptions } = await apiGet("/api/notifications/subscription");
      const registration = await navigator.serviceWorker.getRegistration();
      const currentSubscription = await registration?.pushManager.getSubscription();
      const enabledHere = currentSubscription &&
        subscriptions.some((item) => item.endpoint === currentSubscription.endpoint);
      notificationButton.dataset.enabled = enabledHere ? "true" : "false";
      notificationButton.disabled = !pushConfig.configured && !enabledHere;
      notificationButton.textContent = enabledHere
        ? "Turn off notifications on this device"
        : "Enable notifications";
      updateTestNotificationVisibility(Boolean(pushConfig.configured && enabledHere));

      if (!pushConfig.configured) {
        showFeedback(
          "notifications-feedback",
          "Push notifications are not configured on the server yet.",
          true
        );
        return;
      }

      if (Notification.permission === "denied") {
        showFeedback(
          "notifications-feedback",
          "Notifications are blocked in your browser. Allow them in browser site settings to enable reminders.",
          true
        );
      } else if (enabledHere) {
        showFeedback(
          "notifications-feedback",
          "Enabled on this device. Reminders use the selected time, or 8:00 AM for date-only deadlines; the daily summary is sent at 8:00 AM local time."
        );
      } else if (subscriptions.length) {
        showFeedback(
          "notifications-feedback",
          "Notifications are enabled on another device. Enable them here to receive reminders in this browser."
        );
      } else {
        showFeedback("notifications-feedback", "Notifications are currently off.");
      }
    } catch (error) {
      updateTestNotificationVisibility(false);
      showFeedback(
        "notifications-feedback",
        `Could not load notification settings: ${error.message}`,
        true
      );
    }
  }

  notificationButton.addEventListener("click", async () => {
    notificationButton.disabled = true;
    try {
      const disabling = notificationButton.dataset.enabled === "true";
      if (!disabling && !vapidPublicKey) {
        throw new Error("Push notifications are not configured on the server yet.");
      }
      if (!disabling && Notification.permission !== "granted") {
        const permission = await Notification.requestPermission();
        if (permission !== "granted") {
          throw new Error("Allow notifications in your browser to receive reminders.");
        }
      }

      const registration = await navigator.serviceWorker.getRegistration();
      const subscription = await registration?.pushManager.getSubscription();
      const { subscriptions } = await apiGet("/api/notifications/subscription");
      const alreadyEnabled = subscription &&
        subscriptions.some((item) => item.endpoint === subscription.endpoint);

      if (alreadyEnabled) {
        await apiDelete("/api/notifications/subscription", {
          endpoint: subscription.endpoint,
        });
        await subscription.unsubscribe();
        showFeedback("notifications-feedback", "Notifications are off on this device.");
      } else {
        const serviceWorker = typeof ensureActiveServiceWorker === "function"
          ? await ensureActiveServiceWorker()
          : await navigator.serviceWorker.register(
              new URL("service-worker.js", document.baseURI)
            ).then(() => navigator.serviceWorker.ready);
        const activeSubscription = await serviceWorker.pushManager.getSubscription() ||
          await serviceWorker.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: decodeVapidPublicKey(vapidPublicKey),
          });
        const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
        if (!timezone) throw new Error("Could not determine this device’s timezone.");
        await apiPost("/api/notifications/subscription", {
          subscription: activeSubscription.toJSON(),
          timezone,
        });
        showFeedback(
          "notifications-feedback",
          "Notifications are enabled. You’ll get task reminders and an 8:00 AM local summary of today’s tasks."
        );
      }
      await loadNotificationSettings();
    } catch (error) {
      showFeedback("notifications-feedback", `Could not update notifications: ${error.message}`, true);
    } finally {
      notificationButton.disabled =
        !vapidPublicKey && notificationButton.dataset.enabled !== "true";
    }
  });

  if (testNotificationButton) {
    testNotificationButton.addEventListener("click", async () => {
      testNotificationButton.disabled = true;
      showFeedback("notifications-feedback", "Sending test notification…");
      try {
        const result = await apiPost("/api/notifications/test", {});
        showFeedback("notifications-feedback", result.message || "Test notification sent.");
      } catch (error) {
        showFeedback("notifications-feedback", `Test notification failed: ${error.message}`, true);
      } finally {
        testNotificationButton.disabled = false;
      }
    });
  }

  document.getElementById("language-choice").addEventListener("change", (event) => {
    if (typeof window.applyProgressaLanguage === "function") {
      window.applyProgressaLanguage(event.target.value);
    }
  });

  document.getElementById("preferences-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const theme = document.getElementById("theme-choice").value;
    const language = document.getElementById("language-choice").value;
    const button = event.currentTarget.querySelector('button[type="submit"]');
    button.disabled = true;
    try {
      const { user } = await updateProfile({ theme, preferredLanguage: language });
      applyPreferences(user.theme || theme, user.preferredLanguage || language, user);
      showFeedback("preferences-feedback", "Preferences saved.");
    } catch (error) {
      showFeedback("preferences-feedback", `Could not save preferences: ${error.message}`, true);
    } finally {
      button.disabled = false;
    }
  });

  document.getElementById("profile-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const button = event.currentTarget.querySelector('button[type="submit"]');
    button.disabled = true;
    try {
      const { user } = await updateProfile({ displayName: profileName.value.trim() });
      localStorage.setItem("progressa_user", JSON.stringify(user));
      renderAvatar(currentAvatarDataUrl);
      showFeedback("profile-feedback", "Profile updated.");
    } catch (error) {
      showFeedback("profile-feedback", `Could not update profile: ${error.message}`, true);
    } finally {
      button.disabled = false;
    }
  });

  document.getElementById("choose-avatar").addEventListener("click", () => avatarInput.click());

  avatarInput.addEventListener("change", async () => {
    const file = avatarInput.files?.[0];
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      showFeedback("avatar-feedback", "Choose a JPEG, PNG, or WebP image.", true);
      avatarInput.value = "";
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      showFeedback("avatar-feedback", "Choose an image smaller than 5 MB.", true);
      avatarInput.value = "";
      return;
    }

    try {
      const avatarDataUrl = await createAvatarDataUrl(file);
      await updateUserAvatar(avatarDataUrl);
      renderAvatar(avatarDataUrl);
      showFeedback("avatar-feedback", "Profile image uploaded.");
    } catch (error) {
      showFeedback("avatar-feedback", `Could not upload profile image: ${error.message}`, true);
    } finally {
      avatarInput.value = "";
    }
  });

  document.getElementById("remove-avatar").addEventListener("click", async () => {
    try {
      await removeUserAvatar();
      renderAvatar(null);
      showFeedback("avatar-feedback", "Profile image removed.");
    } catch (error) {
      showFeedback("avatar-feedback", `Could not remove profile image: ${error.message}`, true);
    }
  });

  document.getElementById("request-reset-code").addEventListener("click", async (event) => {
    const button = event.currentTarget;
    button.disabled = true;
    try {
      await requestVerificationCode(accountEmail);
      document.getElementById("reset-code-field").hidden = false;
      document.getElementById("new-password-field").hidden = false;
      document.getElementById("reset-password-action").hidden = false;
      showFeedback("password-feedback", "Verification code sent. Check your email.");
    } catch (error) {
      showFeedback("password-feedback", `Could not send verification code: ${error.message}`, true);
    } finally {
      button.disabled = false;
    }
  });

  document.getElementById("password-reset-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const code = document.getElementById("reset-code").value.trim();
    const password = document.getElementById("new-password").value;
    const button = document.querySelector("#reset-password-action button");
    button.disabled = true;
    try {
      const result = await resetPasswordWithCode(accountEmail, code, password);
      showFeedback("password-feedback", result.message);
      document.getElementById("reset-code").value = "";
      document.getElementById("new-password").value = "";
      document.getElementById("reset-code-field").hidden = true;
      document.getElementById("new-password-field").hidden = true;
      document.getElementById("reset-password-action").hidden = true;
    } catch (error) {
      showFeedback("password-feedback", `Could not reset password: ${error.message}`, true);
    } finally {
      button.disabled = false;
    }
  });

  const resetDataForm = document.getElementById("reset-data-form");
  const resetDataConfirm = document.getElementById("reset-data-confirm");
  const resetDataWord = document.getElementById("reset-data-word");
  const resetDataButton = document.getElementById("reset-data-button");
  function updateResetDataAvailability() {
    resetDataButton.disabled =
      !resetDataConfirm.checked || resetDataWord.value.trim().toUpperCase() !== "RESET";
  }
  resetDataConfirm.addEventListener("change", updateResetDataAvailability);
  resetDataWord.addEventListener("input", updateResetDataAvailability);

  resetDataForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    updateResetDataAvailability();
    if (resetDataButton.disabled) return;
    if (!window.confirm("Final confirmation: permanently delete your tasks, journals, AI conversations, and streak progress? Your account will remain.")) return;
    resetDataButton.disabled = true;
    try {
      await resetAccountData();
      showFeedback("reset-data-feedback", "Personal data deleted. Your account and settings remain.");
      resetDataForm.reset();
    } catch (error) {
      showFeedback("reset-data-feedback", `Could not delete personal data: ${error.message}`, true);
    } finally {
      updateResetDataAvailability();
    }
  });

  const deleteWord = document.getElementById("delete-account-word");
  const deleteConfirm = document.getElementById("delete-account-confirm");
  const deleteButton = document.getElementById("delete-account-button");
  function updateDeleteAvailability() {
    deleteButton.disabled =
      deleteWord.value.trim().toUpperCase() !== "DELETE ACCOUNT" || !deleteConfirm.checked;
  }
  deleteWord.addEventListener("input", updateDeleteAvailability);
  deleteConfirm.addEventListener("change", updateDeleteAvailability);

  document.getElementById("delete-account-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    updateDeleteAvailability();
    if (deleteButton.disabled) return;
    if (!window.confirm("Final confirmation: permanently delete your Progressa account and all associated data?")) return;
    deleteButton.disabled = true;
    try {
      await deleteAccount();
      clearAuthSession();
      window.location.replace("login.html");
    } catch (error) {
      showFeedback("delete-account-feedback", `Account deletion failed: ${error.message}`, true);
      updateDeleteAvailability();
    }
  });

  document.getElementById("switch-account").addEventListener("click", () => {
    clearAuthSession();
    window.location.replace("login.html");
  });

  loadSettings();
})();
