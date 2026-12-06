const TOKEN_KEY = "progressa_token";

let chatInteractionId = null;
let voiceInteractionId = null;
let mediaRecorder = null;
let activeStream = null;
let recordedChunks = [];
let pendingAudioBase64 = null;
let pendingAudioMime = null;

const globalStatus = document.getElementById("global-status");
const announcer = document.getElementById("live-announcer");
const loginForm = document.getElementById("login-form");
const registerForm = document.getElementById("register-form");
const chatTaskForm = document.getElementById("chat-task-form");
const voiceTaskForm = document.getElementById("voice-task-form");

const loginEmailInput = document.getElementById("login-email");
const loginPasswordInput = document.getElementById("login-password");
const loginBtn = document.getElementById("login-btn");
const logoutBtn = document.getElementById("logout-btn");

const registerNameInput = document.getElementById("register-name");
const registerEmailInput = document.getElementById("register-email");
const registerPasswordInput = document.getElementById("register-password");
const registerBtn = document.getElementById("register-btn");

const chatInput = document.getElementById("chat-input");
const chatAutosave = document.getElementById("chat-autosave");
const chatSubmitBtn = document.getElementById("chat-submit-btn");
const chatResetBtn = document.getElementById("chat-reset-btn");
const chatResult = document.getElementById("chat-result");
const chatBadge = document.getElementById("chat-badge");
const chatReplyText = document.getElementById("chat-reply-text");
const chatTaskPreview = document.getElementById("chat-task-preview");
const chatRawJson = document.getElementById("chat-raw-json");

const recordBtn = document.getElementById("record-btn");
const recordStatus = document.getElementById("record-status");
const voiceFileInput = document.getElementById("voice-file");
const voiceNameSelect = document.getElementById("voice-name");
const voiceReplyToggle = document.getElementById("voice-reply-toggle");
const voiceAutosave = document.getElementById("voice-autosave");
const voiceSubmitBtn = document.getElementById("voice-submit-btn");
const voiceResetBtn = document.getElementById("voice-reset-btn");
const voiceResult = document.getElementById("voice-result");
const voiceBadge = document.getElementById("voice-badge");
const voiceAudioPlayer = document.getElementById("voice-audio-player");
const voiceReplyText = document.getElementById("voice-reply-text");
const voiceTaskPreview = document.getElementById("voice-task-preview");
const voiceRawJson = document.getElementById("voice-raw-json");

const refreshTasksBtn = document.getElementById("refresh-tasks-btn");
const savedTasksList = document.getElementById("saved-tasks-list");
const savedTasksEmpty = document.getElementById("saved-tasks-empty");

function setGlobalStatus(message, kind = "") {
  globalStatus.textContent = message;
  globalStatus.className = kind ? `status-banner ${kind}` : "status-banner";
}

function getToken() {
  return localStorage.getItem(TOKEN_KEY) || "";
}

async function apiRequest(endpoint, method = "GET", body = null) {
  const headers = {};
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== null) headers["Content-Type"] = "application/json";

  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    method,
    headers,
    body: body !== null ? JSON.stringify(body) : undefined,
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || `Request failed (${response.status})`);
  }
  return data;
}

function renderTaskCard(container, taskObj, badgeEl, createdFlag) {
  container.replaceChildren();
  if (createdFlag) {
    badgeEl.textContent = "Saved to Supabase";
    badgeEl.className = "badge created";
  } else if (taskObj) {
    badgeEl.textContent = "Preview Draft (Not Saved)";
    badgeEl.className = "badge";
  } else {
    badgeEl.textContent = "Chat Reply (No Task)";
    badgeEl.className = "badge";
  }

  if (!taskObj) return;

  const box = document.createElement("div");
  box.className = "task-item";

  const left = document.createElement("div");
  const titleEl = document.createElement("strong");
  titleEl.textContent = taskObj.title || "Untitled task";
  left.appendChild(titleEl);

  const metaParts = [];
  if (taskObj.priority) metaParts.push(`Priority: ${taskObj.priority}`);
  if (taskObj.difficulty) metaParts.push(`Difficulty: ${taskObj.difficulty}`);
  if (taskObj.scheduled_date || taskObj.scheduledDate) {
    metaParts.push(`Date: ${taskObj.scheduled_date || taskObj.scheduledDate}`);
  }
  if (taskObj.category_name) metaParts.push(`Category: ${taskObj.category_name}`);
  if (taskObj.estimated_minutes || taskObj.estimatedMinutes) {
    metaParts.push(`Est: ${taskObj.estimated_minutes || taskObj.estimatedMinutes} min`);
  }

  if (metaParts.length) {
    const meta = document.createElement("div");
    meta.className = "task-meta";
    meta.textContent = metaParts.join(" · ");
    left.appendChild(meta);
  }

  if (taskObj.description) {
    const desc = document.createElement("p");
    desc.style.margin = "0.4rem 0 0";
    desc.textContent = taskObj.description;
    left.appendChild(desc);
  }

  if (Array.isArray(taskObj.subtasks) && taskObj.subtasks.length > 0) {
    const subList = document.createElement("ul");
    subList.className = "subtask-list";
    for (const sub of taskObj.subtasks) {
      const li = document.createElement("li");
      li.textContent = typeof sub === "string" ? sub : sub.title;
      subList.appendChild(li);
    }
    left.appendChild(subList);
  }

  box.appendChild(left);
  container.appendChild(box);
}

async function loadSavedTasks() {
  if (!getToken()) {
    savedTasksList.replaceChildren();
    savedTasksEmpty.textContent = "Log in above to view tasks saved in Supabase.";
    savedTasksEmpty.hidden = false;
    return;
  }

  try {
    const data = await apiRequest("/api/tasks", "GET");
    const tasks = data.tasks || [];
    savedTasksList.replaceChildren();

    if (tasks.length === 0) {
      savedTasksEmpty.textContent = "No tasks in Supabase yet. Try creating one via chat or voice above.";
      savedTasksEmpty.hidden = false;
      return;
    }

    savedTasksEmpty.hidden = true;
    for (const t of tasks) {
      const li = document.createElement("li");
      li.className = "task-item";

      const info = document.createElement("div");
      const title = document.createElement("strong");
      title.textContent = t.title;
      info.appendChild(title);

      const meta = document.createElement("div");
      meta.className = "task-meta";
      meta.textContent = [
        `Status: ${t.status}`,
        `Priority: ${t.priority}`,
        t.scheduled_date ? `Date: ${t.scheduled_date}` : null,
        t.category_name ? `Category: ${t.category_name}` : null,
      ].filter(Boolean).join(" · ");
      info.appendChild(meta);

      if (Array.isArray(t.subtasks) && t.subtasks.length > 0) {
        const subUl = document.createElement("ul");
        subUl.className = "subtask-list";
        for (const s of t.subtasks) {
          const subLi = document.createElement("li");
          subLi.textContent = s.title;
          subUl.appendChild(subLi);
        }
        info.appendChild(subUl);
      }

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "danger";
      delBtn.textContent = "Delete";
      delBtn.setAttribute("aria-label", `Delete task ${t.title}`);
      delBtn.addEventListener("click", async () => {
        delBtn.disabled = true;
        try {
          await apiRequest(`/api/tasks/${t.id}`, "DELETE");
          setGlobalStatus(`Deleted task "${t.title}".`, "ok");
          await loadSavedTasks();
        } catch (err) {
          setGlobalStatus(err.message, "err");
          delBtn.disabled = false;
        }
      });

      li.appendChild(info);
      li.appendChild(delBtn);
      savedTasksList.appendChild(li);
    }
  } catch (err) {
    setGlobalStatus(`Could not load tasks: ${err.message}`, "err");
  }
}

async function checkAuthStatus() {
  if (!getToken()) {
    setGlobalStatus(`Backend: ${API_BASE_URL} — Not logged in yet. Enter your email to log in.`);
    await loadSavedTasks();
    return;
  }

  try {
    const data = await apiRequest("/api/auth/me", "GET");
    setGlobalStatus(`Logged in as ${data.user.email} (${data.user.timezone}) · Backend: ${API_BASE_URL}`, "ok");
    await loadSavedTasks();
  } catch {
    localStorage.removeItem(TOKEN_KEY);
    setGlobalStatus("Session expired. Please log in again.", "err");
    await loadSavedTasks();
  }
}

document.querySelectorAll(".toggle-pw").forEach((btn) => {
  btn.addEventListener("click", () => {
    const input = document.getElementById(btn.dataset.target);
    if (!input) return;
    const showing = input.type === "text";
    input.type = showing ? "password" : "text";
    btn.textContent = showing ? "Show" : "Hide";
    btn.setAttribute("aria-pressed", String(!showing));
    btn.setAttribute("aria-label", showing ? "Show password" : "Hide password");
  });
});

loginForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!loginForm.checkValidity()) {
    loginForm.querySelector(":invalid")?.focus();
    return;
  }

  loginBtn.disabled = true;
  try {
    const res = await apiRequest("/api/auth/login", "POST", {
      email: loginEmailInput.value.trim(),
      password: loginPasswordInput.value,
    });
    localStorage.setItem(TOKEN_KEY, res.token);
    loginPasswordInput.value = "";
    setGlobalStatus(`Logged in as ${res.user.email}!`, "ok");
    await loadSavedTasks();
  } catch (err) {
    setGlobalStatus(err.message, "err");
  } finally {
    loginBtn.disabled = false;
  }
});

registerForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!registerForm.checkValidity()) {
    registerForm.querySelector(":invalid")?.focus();
    return;
  }

  registerBtn.disabled = true;
  try {
    const res = await apiRequest("/api/auth/register", "POST", {
      displayName: registerNameInput.value.trim(),
      email: registerEmailInput.value.trim(),
      password: registerPasswordInput.value,
    });
    localStorage.setItem(TOKEN_KEY, res.token);
    registerPasswordInput.value = "";
    setGlobalStatus(`Account ready! Logged in as ${res.user.email}.`, "ok");
    await loadSavedTasks();
  } catch (err) {
    setGlobalStatus(err.message, "err");
  } finally {
    registerBtn.disabled = false;
  }
});

logoutBtn.addEventListener("click", async () => {
  localStorage.removeItem(TOKEN_KEY);
  chatInteractionId = null;
  voiceInteractionId = null;
  setGlobalStatus("Logged out.");
  await loadSavedTasks();
});

chatTaskForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!chatTaskForm.checkValidity()) {
    chatTaskForm.querySelector(":invalid")?.focus();
    return;
  }

  chatSubmitBtn.disabled = true;
  setGlobalStatus("Sending message to Gemini chat assistant…");
  try {
    const data = await apiRequest("/api/ai/chat-task", "POST", {
      userInput: chatInput.value.trim(),
      previousInteractionId: chatInteractionId,
      autoSave: chatAutosave.checked,
    });

    chatInteractionId = data.interactionId || null;
    chatReplyText.textContent = data.response || "";
    renderTaskCard(chatTaskPreview, data.task || data.taskDraft, chatBadge, data.taskCreated);
    chatRawJson.textContent = JSON.stringify(data, null, 2);
    chatResult.hidden = false;

    setGlobalStatus(
      data.taskCreated ? `Created task "${data.task.title}" in Supabase!` : "Chat response received.",
      "ok"
    );
    if (data.taskCreated) await loadSavedTasks();
  } catch (err) {
    setGlobalStatus(err.message, "err");
  } finally {
    chatSubmitBtn.disabled = false;
  }
});

chatResetBtn.addEventListener("click", () => {
  chatInteractionId = null;
  chatInput.value = "";
  chatResult.hidden = true;
  setGlobalStatus("Started a fresh chat thread.");
});

function blobToBase64DataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || "");
      const commaIdx = result.indexOf(",");
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error("Could not read audio data."));
    reader.readAsDataURL(blob);
  });
}

function getSupportedRecorderMime() {
  const candidates = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg"];
  if (typeof MediaRecorder === "undefined") return "";
  return candidates.find((type) => MediaRecorder.isTypeSupported(type)) || "";
}

recordBtn.addEventListener("click", async () => {
  if (mediaRecorder && mediaRecorder.state === "recording") {
    mediaRecorder.stop();
    recordBtn.textContent = "Start recording";
    recordBtn.classList.remove("recording");
    recordBtn.setAttribute("aria-pressed", "false");
    recordStatus.textContent = "Processing audio…";
    return;
  }

  if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
    setGlobalStatus("Microphone recording is not supported in this browser. Choose an audio file instead.", "err");
    return;
  }

  try {
    activeStream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const chosenMime = getSupportedRecorderMime();
    mediaRecorder = chosenMime
      ? new MediaRecorder(activeStream, { mimeType: chosenMime })
      : new MediaRecorder(activeStream);

    recordedChunks = [];
    mediaRecorder.addEventListener("dataavailable", (evt) => {
      if (evt.data && evt.data.size > 0) recordedChunks.push(evt.data);
    });

    mediaRecorder.addEventListener("stop", async () => {
      activeStream?.getTracks().forEach((track) => track.stop());
      activeStream = null;

      const mimeType = (mediaRecorder.mimeType || chosenMime || "audio/webm").split(";")[0];
      const audioBlob = new Blob(recordedChunks, { type: mimeType });
      pendingAudioBase64 = await blobToBase64DataUrl(audioBlob);
      pendingAudioMime = mimeType;

      recordStatus.textContent = `Ready (${Math.round(audioBlob.size / 1024)} KB · ${mimeType})`;
      voiceSubmitBtn.disabled = false;
    });

    mediaRecorder.start();
    recordBtn.textContent = "Stop recording";
    recordBtn.classList.add("recording");
    recordBtn.setAttribute("aria-pressed", "true");
    recordStatus.textContent = "Recording… speak your task request";
    voiceSubmitBtn.disabled = true;
  } catch (err) {
    setGlobalStatus(`Microphone access error: ${err.message}`, "err");
  }
});

voiceFileInput.addEventListener("change", async () => {
  const file = voiceFileInput.files?.[0];
  if (!file) return;
  pendingAudioBase64 = await blobToBase64DataUrl(file);
  pendingAudioMime = file.type || "audio/wav";
  recordStatus.textContent = `File ready (${file.name})`;
  voiceSubmitBtn.disabled = false;
});

voiceTaskForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!pendingAudioBase64 || !pendingAudioMime) {
    setGlobalStatus("Record or select an audio clip first.", "err");
    recordBtn.focus();
    return;
  }

  voiceSubmitBtn.disabled = true;
  setGlobalStatus("Sending audio to Gemini and generating voice reply…");
  try {
    const data = await apiRequest("/api/ai/voice-task", "POST", {
      audioBase64: pendingAudioBase64,
      mimeType: pendingAudioMime,
      previousInteractionId: voiceInteractionId,
      autoSave: voiceAutosave.checked,
      voiceReply: voiceReplyToggle.checked,
      voiceName: voiceNameSelect.value,
    });

    voiceInteractionId = data.interactionId || null;
    voiceReplyText.textContent = data.response || "";
    renderTaskCard(voiceTaskPreview, data.task || data.taskDraft, voiceBadge, data.taskCreated);

    if (data.audioBase64 && data.audioMimeType) {
      voiceAudioPlayer.src = `data:${data.audioMimeType};base64,${data.audioBase64}`;
      voiceAudioPlayer.hidden = false;
      voiceAudioPlayer.play().catch(() => {});
    } else {
      voiceAudioPlayer.hidden = true;
      voiceAudioPlayer.removeAttribute("src");
    }

    const debugCopy = {
      ...data,
      audioBase64: data.audioBase64 ? `[${data.audioBase64.length} base64 chars omitted]` : null,
    };
    voiceRawJson.textContent = JSON.stringify(debugCopy, null, 2);
    voiceResult.hidden = false;

    setGlobalStatus(
      data.taskCreated ? `Voice created task "${data.task.title}"!` : "Voice response received.",
      "ok"
    );
    if (data.taskCreated) await loadSavedTasks();
  } catch (err) {
    setGlobalStatus(err.message, "err");
  } finally {
    voiceSubmitBtn.disabled = false;
  }
});

voiceResetBtn.addEventListener("click", () => {
  voiceInteractionId = null;
  pendingAudioBase64 = null;
  pendingAudioMime = null;
  voiceFileInput.value = "";
  recordStatus.textContent = "Idle";
  voiceResult.hidden = true;
  setGlobalStatus("Started a fresh voice thread.");
});

refreshTasksBtn.addEventListener("click", loadSavedTasks);

(() => {
  const supportsUserInvalid = CSS.supports("selector(:user-invalid)");
  const dirtyState = new WeakMap();
  const flagged = new WeakSet();
  const announced = new WeakSet();
  let announceTimer;
  let announcedField;

  const linkError = (el, shown) => {
    const errorId = el.dataset?.error;
    if (!errorId) return;
    const ids = (el.getAttribute("aria-describedby") || "").split(/\s+/).filter((id) => id && id !== errorId);
    if (shown) ids.push(errorId);
    if (ids.length) el.setAttribute("aria-describedby", ids.join(" "));
    else el.removeAttribute("aria-describedby");
  };

  const announceError = (el) => {
    const errEl = document.getElementById(el.dataset.error);
    if (!errEl) return;
    const label = el.labels?.[0]?.textContent?.trim();
    clearTimeout(announceTimer);
    announcer.textContent = "";
    announcedField = el;
    announceTimer = setTimeout(() => {
      announcer.textContent = `${label ? `${label}: ` : ""}${errEl.textContent.trim()}`;
    }, 400);
  };

  const syncAria = (el, announce = false) => {
    if (!el.matches?.("input, select, textarea")) return;
    const st = dirtyState.get(el);
    const invalid = supportsUserInvalid
      ? el.matches(":user-invalid")
      : (Boolean(st?.hasBlurred && st?.hasInteracted) && !el.validity.valid);

    if (!supportsUserInvalid && st?.hasBlurred && st?.hasInteracted) {
      el.classList.toggle("user-invalid-fallback", !el.validity.valid);
    }

    if (invalid) {
      if (announce && !announced.has(el)) {
        announceError(el);
        announced.add(el);
      }
      el.setAttribute("aria-invalid", "true");
      linkError(el, true);
      flagged.add(el);
    } else if (flagged.has(el) || el.getAttribute("aria-invalid") !== "true") {
      el.setAttribute("aria-invalid", "false");
      linkError(el, false);
      flagged.delete(el);
      announced.delete(el);
      if (announcedField === el) {
        clearTimeout(announceTimer);
        announcer.textContent = "";
      }
    }
  };

  document.querySelectorAll("input, select, textarea").forEach((el) => {
    if (el.type !== "checkbox" && el.type !== "file") syncAria(el);
  });

  document.addEventListener("blur", (e) => {
    if (!supportsUserInvalid && e.target.checkValidity) {
      const state = dirtyState.get(e.target) || { hasInteracted: false, hasBlurred: false };
      state.hasBlurred = true;
      dirtyState.set(e.target, state);
    }
    syncAria(e.target, true);
  }, true);

  document.addEventListener("input", (e) => {
    if (!supportsUserInvalid && e.target.checkValidity) {
      const state = dirtyState.get(e.target) || { hasInteracted: false, hasBlurred: false };
      state.hasInteracted = true;
      dirtyState.set(e.target, state);
    }
    if (e.target.hasAttribute("aria-invalid")) syncAria(e.target);
  });

  document.addEventListener("invalid", (e) => {
    if (!supportsUserInvalid) {
      dirtyState.set(e.target, { hasInteracted: true, hasBlurred: true });
    }
    announced.add(e.target);
    syncAria(e.target);
  }, true);
})();

checkAuthStatus();
