(function () {
  const loginForm = document.getElementById("login-form");
  const signupForm = document.getElementById("signup-form");
  const signupCodeForm = document.getElementById("signup-code-form");
  const loginCodeForm = document.getElementById("login-code-form");
  const status = document.getElementById("auth-status");
  let signupDetails = null;
  let loginCodeEmail = "";
  let activeMode = "login";

  function showStatus(message, isError) {
    status.textContent = message;
    status.classList.toggle("is-error", Boolean(isError));
    status.classList.toggle("is-success", !isError && Boolean(message));
  }

  function setBusy(form, busy, label) {
    const button = form.querySelector(".auth-submit");
    if (!button) return;
    if (busy) {
      button.dataset.originalLabel = button.textContent;
      button.textContent = label;
    } else {
      button.textContent = button.dataset.originalLabel || button.textContent;
    }
    button.disabled = busy;
  }

  function showForm(form) {
    [loginForm, signupForm, signupCodeForm, loginCodeForm].forEach((item) => {
      item.hidden = item !== form;
    });
  }

  function setMode(mode) {
    activeMode = mode;
    document.getElementById("show-login").classList.toggle("is-selected", mode === "login");
    document.getElementById("show-login").setAttribute("aria-selected", String(mode === "login"));
    document.getElementById("show-signup").classList.toggle("is-selected", mode === "signup");
    document.getElementById("show-signup").setAttribute("aria-selected", String(mode === "signup"));
    document.getElementById("auth-title").textContent = mode === "login" ? "Welcome back" : "Create your account";
    document.getElementById("auth-description").textContent =
      mode === "login" ? "Sign in to pick up where you left off." : "A little progress starts with one step.";
    showStatus("", false);
    showForm(mode === "login" ? loginForm : signupForm);
  }

  async function completeSignIn(response) {
    saveAuthSession(response);
    window.location.replace("index_test.html");
  }

  async function sendSignupCode() {
    const email = document.getElementById("signup-email").value.trim();
    await requestVerificationCode(email);
    signupDetails = {
      email,
      displayName: document.getElementById("signup-name").value.trim(),
      password: document.getElementById("signup-password").value,
    };
    document.getElementById("signup-code-email").textContent = email;
    showForm(signupCodeForm);
    showStatus("Verification code sent. Check your inbox.", false);
  }

  async function sendLoginCode() {
    const email = document.getElementById("code-login-email").value.trim();
    await requestVerificationCode(email);
    loginCodeEmail = email;
    document.getElementById("login-code-field").hidden = false;
    document.getElementById("verify-login-code").hidden = false;
    document.getElementById("resend-login-code").hidden = false;
    document.getElementById("login-code").required = true;
    showStatus("Sign-in code sent. Check your inbox.", false);
  }

  document.getElementById("show-login").addEventListener("click", () => setMode("login"));
  document.getElementById("show-signup").addEventListener("click", () => setMode("signup"));

  loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    showStatus("", false);
    setBusy(loginForm, true, "Signing in…");
    try {
      const response = await loginWithPassword(
        document.getElementById("login-email").value.trim(),
        document.getElementById("login-password").value
      );
      await completeSignIn(response);
    } catch (error) {
      showStatus(error.message, true);
    } finally {
      setBusy(loginForm, false);
    }
  });

  signupForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    showStatus("", false);
    setBusy(signupForm, true, "Sending code…");
    try {
      await sendSignupCode();
    } catch (error) {
      showStatus(error.message, true);
    } finally {
      setBusy(signupForm, false);
    }
  });

  signupCodeForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!signupDetails) return;
    showStatus("", false);
    setBusy(signupCodeForm, true, "Verifying…");
    try {
      const response = await verifyEmailCode(
        signupDetails.email,
        document.getElementById("signup-code").value.trim(),
        signupDetails.displayName,
        signupDetails.password
      );
      await completeSignIn(response);
    } catch (error) {
      showStatus(error.message, true);
    } finally {
      setBusy(signupCodeForm, false);
    }
  });

  document.getElementById("use-login-code").addEventListener("click", () => {
    document.getElementById("code-login-email").value = document.getElementById("login-email").value;
    document.getElementById("login-code-field").hidden = true;
    document.getElementById("verify-login-code").hidden = true;
    document.getElementById("resend-login-code").hidden = true;
    document.getElementById("login-code").required = false;
    showForm(loginCodeForm);
    showStatus("", false);
  });

  document.getElementById("request-login-code").addEventListener("click", async () => {
    showStatus("", false);
    try {
      await sendLoginCode();
    } catch (error) {
      showStatus(error.message, true);
    }
  });

  document.getElementById("verify-login-code").addEventListener("click", async () => {
    showStatus("", false);
    try {
      const response = await verifyEmailCode(
        loginCodeEmail,
        document.getElementById("login-code").value.trim()
      );
      await completeSignIn(response);
    } catch (error) {
      showStatus(error.message, true);
    }
  });

  document.getElementById("resend-login-code").addEventListener("click", async () => {
    try {
      await requestVerificationCode(loginCodeEmail);
      showStatus("A new sign-in code was sent.", false);
    } catch (error) {
      showStatus(error.message, true);
    }
  });

  document.getElementById("resend-signup-code").addEventListener("click", async () => {
    if (!signupDetails) return;
    try {
      await requestVerificationCode(signupDetails.email);
      showStatus("A new verification code was sent.", false);
    } catch (error) {
      showStatus(error.message, true);
    }
  });

  document.getElementById("back-to-signup").addEventListener("click", () => {
    showForm(signupForm);
    showStatus("", false);
  });
  document.getElementById("back-to-login").addEventListener("click", () => {
    setMode("login");
  });

  document.addEventListener("DOMContentLoaded", async () => {
    if (!localStorage.getItem("progressa_token")) return;
    try {
      await fetchCurrentUser();
      window.location.replace("index_test.html");
    } catch (error) {
      clearAuthSession();
    }
  });

  setMode(activeMode);
})();
