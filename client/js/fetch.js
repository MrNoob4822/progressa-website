const API_BASE_URL =
  window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1"
    ? "http://localhost:3000"
    : "https://progressa-appdev.onrender.com";

async function sendRequest(endpoint, method = "GET", bodyData = null) {
  const url = `${API_BASE_URL}${endpoint}`;
  const headers = {
    "Content-Type": "application/json",
  };

  const token = localStorage.getItem("progressa_token");
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const options = {
    method,
    headers,
  };

  if (bodyData !== null) {
    options.body = JSON.stringify(bodyData);
  }

  const loadingBar = document.getElementById("loading-bar");
  if (loadingBar) loadingBar.style.display = "block";

  try {
    const response = await fetch(url, options);
    const contentType = response.headers.get("content-type") || "";
    if (!contentType.toLowerCase().includes("application/json")) {
      await response.text();
      throw new Error(
        `The API returned a non-JSON response (${response.status}). Verify that the API URL is correct and the latest server is deployed.`
      );
    }

    let data;
    try {
      data = await response.json();
    } catch {
      throw new Error(`The API returned invalid JSON (${response.status}).`);
    }

    if (response.status === 401) {
      const currentPage = window.location.pathname.split("/").pop() || "index.html";
      if (currentPage !== "login.html" && currentPage !== "login" && currentPage !== "login_test.html" && currentPage !== "login_test") {
        clearAuthSession();
        window.location.href = currentPage.includes("_test") ? "login_test.html" : "login.html";
      }
    }

    if (!response.ok) {
      throw new Error(data.error || data.message || `Request failed (${response.status})`);
    }

    return data;
  } catch (error) {
    console.error(`Error fetching ${endpoint}:`, error);
    throw error;
  } finally {
    if (loadingBar) loadingBar.style.display = "none";
  }
}

function apiGet(endpoint) {
  return sendRequest(endpoint, "GET");
}

function apiPost(endpoint, data) {
  return sendRequest(endpoint, "POST", data);
}

function apiPut(endpoint, data) {
  return sendRequest(endpoint, "PUT", data);
}

function apiPatch(endpoint, data) {
  return sendRequest(endpoint, "PATCH", data);
}

function fetchNotifications() {
  return apiGet("/api/notifications").then((data) => {
    if (!Array.isArray(data.notifications)) {
      throw new Error("The server returned an invalid notifications response.");
    }
    return data.notifications;
  });
}

function markNotificationRead(notificationId) {
  return apiPatch(`/api/notifications/${encodeURIComponent(notificationId)}/read`, {});
}

function apiDelete(endpoint, data = null) {
  return sendRequest(endpoint, "DELETE", data);
}

function saveAuthSession(authResponse) {
  if (!authResponse || !authResponse.token || !authResponse.user) {
    throw new Error("The server returned an invalid sign-in response.");
  }
  localStorage.setItem("progressa_token", authResponse.token);
  localStorage.setItem("progressa_user", JSON.stringify(authResponse.user));
  if (authResponse.user.theme) localStorage.setItem("progressa_theme", authResponse.user.theme);
  if (authResponse.user.preferredLanguage) {
    localStorage.setItem("progressa_language", authResponse.user.preferredLanguage);
  }
}

function clearAuthSession() {
  localStorage.removeItem("progressa_token");
  localStorage.removeItem("progressa_user");
  localStorage.removeItem("progressa_theme");
  localStorage.removeItem("progressa_language");
}

function requestVerificationCode(email) {
  return apiPost("/api/auth/request-code", { email });
}

function requestLoginCode(email) {
  return requestVerificationCode(email);
}

function requestResetCode(email) {
  return requestVerificationCode(email);
}

function verifyEmailCode(email, code, displayName = "", password = "") {
  const payload = { email, code };
  if (displayName && displayName.trim()) payload.displayName = displayName.trim();
  if (password && password.trim()) payload.password = password.trim();
  return apiPost("/api/auth/verify-code", payload);
}

function verifyLoginCode(email, code, displayName = "") {
  return verifyEmailCode(email, code, displayName);
}

function registerWithPassword(email, password, code = "", displayName = "") {
  const payload = { email, password };
  if (code && code.trim()) payload.code = code.trim();
  if (displayName && displayName.trim()) payload.displayName = displayName.trim();
  return apiPost("/api/auth/register", payload);
}

function resetPassword(email, code, newPassword) {
  return apiPost("/api/auth/reset-password", { email, code, newPassword });
}

function loginWithPassword(email, password) {
  return apiPost("/api/auth/login", { email, password });
}

function fetchCurrentUser() {
  return apiGet("/api/auth/me");
}

function updateProfile(data) {
  return apiPatch("/api/auth/me", data);
}

function fetchUserAvatar() {
  return apiGet("/api/auth/avatar");
}

function updateUserAvatar(avatarDataUrl) {
  return apiPut("/api/auth/avatar", { avatarDataUrl });
}

function removeUserAvatar() {
  return apiDelete("/api/auth/avatar");
}

function resetPasswordWithCode(email, code, password) {
  return apiPost("/api/auth/reset-password", { email, code, password });
}

function deleteAccount() {
  return apiDelete("/api/auth/account");
}

function resetAccountData() {
  return apiDelete("/api/auth/data");
}

// Categories and tasks
function fetchCategories() {
  return apiGet("/api/categories").then((data) => (Array.isArray(data) ? data : data.categories || []));
}

function createCategory(data) {
  return apiPost("/api/categories", data).then((res) => res.category || res);
}

function fetchTasks(params = {}) {
  const query = new URLSearchParams();
  Object.entries(params || {}).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") {
      query.append(key, value);
    }
  });
  const queryString = query.toString();
  return apiGet(queryString ? `/api/tasks?${queryString}` : "/api/tasks").then((data) =>
    Array.isArray(data) ? data : data.tasks || []
  );
}

function createTask(data) {
  return apiPost("/api/tasks", data);
}

function updateTask(id, data) {
  return apiPatch(`/api/tasks/${id}`, data);
}

function deleteTask(id) {
  return apiDelete(`/api/tasks/${id}`);
}

function createSubtask(taskId, data) {
  return apiPost(`/api/tasks/${taskId}/subtasks`, data);
}

function toggleSubtask(id, isCompleted) {
  return apiPatch(`/api/subtasks/${id}`, { isCompleted });
}

function deleteSubtask(id) {
  return apiDelete(`/api/subtasks/${id}`);
}

// Journals
function fetchJournals(sort = "newest", taskId = null) {
  const query = new URLSearchParams();
  if (sort) query.set("sort", sort);
  if (taskId !== null && taskId !== undefined && taskId !== "") query.set("taskId", taskId);
  const qs = query.toString();
  return apiGet(qs ? `/api/journals?${qs}` : "/api/journals").then((data) =>
    Array.isArray(data) ? data : data.entries || []
  );
}

function createJournal(data) {
  return apiPost("/api/journals", data);
}

function updateJournal(id, data) {
  return apiPatch(`/api/journals/${id}`, data);
}

function deleteJournal(id) {
  return apiDelete(`/api/journals/${id}`);
}

function cachePetBadge(pet) {
  if (!pet || typeof pet !== "object") return pet;
  const streak = Number(pet.currentStreak ?? 0);
  const stage =
    Number(pet.stage) ||
    (streak >= 30 ? 5 : streak >= 14 ? 4 : streak >= 7 ? 3 : streak >= 3 ? 2 : 1);
  try {
    localStorage.setItem(
      "progressa_pet_badge",
      JSON.stringify({
        emoji: pet.emoji || "🥚",
        petName: pet.petName || "Eggy",
        currentStreak: streak,
        stage,
        stageName: pet.stageName || "",
      })
    );
    window.dispatchEvent(new CustomEvent("progressa:pet-updated"));
  } catch {
  }
  return pet;
}

function fetchPet() {
  return apiGet("/api/pet").then((data) => cachePetBadge(data && data.pet ? data.pet : data || {}));
}

function recordPetActivity(source) {
  return apiPost("/api/pet/activity", { source }).then((data) => {
    if (data && (data.pet || Number.isFinite(Number(data.currentStreak)))) {
      cachePetBadge(data.pet || data);
    }
    return data;
  });
}

function updatePet(data) {
  return apiPatch("/api/pet", data).then((res) => {
    if (res && (res.pet || Number.isFinite(Number(res.currentStreak)))) {
      cachePetBadge(res.pet || res);
    }
    return res;
  });
}

function fetchJournalAI(userInput, context = {}) {
  return apiPost("/api/ai/journal", { userInput, ...context });
}

function fetchEducAI(userInput) {
  return apiPost("/api/ai/educ", { userInput });
}

function fetchReviewAI(userInput, fileBase64 = null, mimeType = null, previousInteractionId = null) {
  const payload = { userInput };
  if (fileBase64) payload.fileBase64 = fileBase64;
  if (mimeType) payload.mimeType = mimeType;
  if (previousInteractionId) payload.previousInteractionId = previousInteractionId;
  return apiPost("/api/ai/review", payload);
}

function fetchSavingAI(userInput) {
  return apiPost("/api/ai/saving", { userInput });
}

function fetchScheduleAI(userInput, context = {}) {
  return apiPost("/api/ai/schedules", { userInput, ...context });
}

function fetchTaskAI(userInput) {
  return apiPost("/api/ai/task", { userInput });
}

function chatTaskAssistant(userInput, previousInteractionId = null, autoSave = false, taskId = null) {
  const payload = { userInput, autoSave };
  if (previousInteractionId) payload.previousInteractionId = previousInteractionId;
  if (taskId !== null && taskId !== undefined) payload.taskId = taskId;
  return apiPost("/api/ai/chat-task", payload);
}

function getTaskAssistantResponse(result) {
  const response = typeof result?.response === "string" ? result.response.trim() : "";
  if (response) return response;
  if (result?.needsClarification) {
    return "Could you add a little more detail about what you need to do? Name the specific assignment, goal, or action.";
  }
  const createdTasks = Array.isArray(result?.tasks)
    ? result.tasks
    : result?.taskCreated && result.task
      ? [result.task]
      : [];
  if (createdTasks.length) {
    const titles = createdTasks.map((task) => `"${task.title}"`).join(", ");
    return createdTasks.length === 1
      ? `Saved ${titles} to your account.`
      : `Saved ${createdTasks.length} tasks to your account: ${titles}.`;
  }
  const taskDrafts = Array.isArray(result?.taskDrafts)
    ? result.taskDrafts
    : result?.taskDraft
      ? [result.taskDraft]
      : [];
  if (taskDrafts.length > 1) return `I prepared ${taskDrafts.length} task drafts for review.`;
  if (taskDrafts.length === 1) return `I prepared a task draft for "${taskDrafts[0].title}".`;
  return "The AI returned an empty reply. Please try again; if this keeps happening, the latest API update may not be deployed.";
}

function encodePcmToWavBlob(audioBuffer) {
  const channels = 1;
  const sampleRate = audioBuffer.sampleRate;
  const samples = audioBuffer.getChannelData(0);
  const dataLength = samples.length * 2;
  const buffer = new ArrayBuffer(44 + dataLength);
  const view = new DataView(buffer);

  function writeStr(offset, str) {
    for (let i = 0; i < str.length; i += 1) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  }

  writeStr(0, "RIFF");
  view.setUint32(4, 36 + dataLength, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * channels * 2, true);
  view.setUint16(32, channels * 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, dataLength, true);

  let offset = 44;
  for (let i = 0; i < samples.length; i += 1) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    offset += 2;
  }
  return new Blob([buffer], { type: "audio/wav" });
}

async function normalizeVoiceBlob(audioBlob) {
  if ((audioBlob.type || "").toLowerCase().startsWith("audio/wav")) {
    return audioBlob;
  }
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return audioBlob;
  const ctx = new AudioCtx();
  try {
    const arrayBuffer = await audioBlob.arrayBuffer();
    const decoded = await ctx.decodeAudioData(arrayBuffer);
    const targetRate = 16000;
    const frameCount = Math.max(1, Math.ceil(decoded.duration * targetRate));
    if (typeof window.OfflineAudioContext === "function") {
      const offline = new window.OfflineAudioContext(1, frameCount, targetRate);
      const source = offline.createBufferSource();
      source.buffer = decoded;
      source.connect(offline.destination);
      source.start(0);
      const rendered = await offline.startRendering();
      return encodePcmToWavBlob(rendered);
    }
    return encodePcmToWavBlob(decoded);
  } catch {
    return audioBlob;
  } finally {
    if (typeof ctx.close === "function") {
      ctx.close().catch(() => {});
    }
  }
}

function readBlobAsDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.addEventListener("error", () => reject(new Error("Could not read the microphone recording.")));
    reader.addEventListener("load", () => resolve(reader.result));
    reader.readAsDataURL(blob);
  });
}

async function voiceTaskAssistant(audioBlob, previousInteractionId = null, autoSave = true) {
  const normalizedBlob = await normalizeVoiceBlob(audioBlob);
  const audioBase64 = await readBlobAsDataUrl(normalizedBlob);
  const mimeType = (normalizedBlob.type || "audio/webm").split(";")[0] || "audio/webm";
  return apiPost("/api/ai/voice-task", {
    audioBase64,
    mimeType,
    previousInteractionId,
    autoSave,
    voiceReply: false,
  });
}

function fetchChatAI(userInput, fileBase64 = null, mimeType = null, previousInteractionId = null) {
  const payload = {};
  if (userInput) payload.userInput = userInput;
  if (fileBase64) payload.fileBase64 = fileBase64;
  if (mimeType) payload.mimeType = mimeType;
  if (previousInteractionId) payload.previousInteractionId = previousInteractionId;
  return apiPost("/api/ai/chat", payload);
}

function fetchChatTaskAI(userInput, previousInteractionId = null, fileBase64 = null, mimeType = null) {
  const payload = { userInput };
  if (previousInteractionId) payload.previousInteractionId = previousInteractionId;
  if (fileBase64) payload.fileBase64 = fileBase64;
  if (mimeType) payload.mimeType = mimeType;
  return apiPost("/api/ai/chat-task", payload);
}

function fetchVoiceTaskAI(audioBase64, mimeType = "audio/webm") {
  return apiPost("/api/ai/voice-task", { audioBase64, mimeType });
}

function fetchAiConversations(taskId = null) {
  const query = taskId !== null && taskId !== undefined && taskId !== "" ? `?taskId=${encodeURIComponent(taskId)}` : "";
  return apiGet(`/api/ai/conversations${query}`).then((data) => data.conversations || []);
}

function fetchAiConversation(id) {
  return apiGet(`/api/ai/conversations/${id}`);
}

function createAiConversation(data) {
  return apiPost("/api/ai/conversations", data).then((res) => res.conversation);
}

function addAiMessage(conversationId, data) {
  return apiPost(`/api/ai/conversations/${conversationId}/messages`, data).then((res) => res.message);
}

function deleteAiConversation(id) {
  return apiDelete(`/api/ai/conversations/${id}`);
}

function getQuizStorageScope() {
  try {
    const raw = localStorage.getItem("progressa_user");
    const user = raw ? JSON.parse(raw) : null;
    return user?.id || user?.email || "default";
  } catch {
    return "default";
  }
}

function getQuizStorageKey() {
  return `progressa_quiz_answers:${getQuizStorageScope()}`;
}

function getDrillCursorStorageKey() {
  return `progressa_drill_cursor:${getQuizStorageScope()}`;
}

function buildQuizQuestionId(conversationId, question) {
  const normalized = String(question || "").trim().replace(/\s+/g, " ");
  return `${conversationId || "draft"}::${normalized}`;
}

function getSavedQuizAnswers() {
  try {
    const raw = localStorage.getItem(getQuizStorageKey());
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function getSavedQuizAnswer(conversationId, question) {
  if (!conversationId || !question) return null;
  const all = getSavedQuizAnswers();
  return all[buildQuizQuestionId(conversationId, question)]?.selectedOption || null;
}

function saveQuizAnswer(conversationId, question, selectedOption) {
  if (!conversationId || !question) return;
  try {
    const all = getSavedQuizAnswers();
    all[buildQuizQuestionId(conversationId, question)] = {
      selectedOption,
      answeredAt: Date.now(),
    };
    localStorage.setItem(getQuizStorageKey(), JSON.stringify(all));
  } catch {}
}

function clearConversationQuizAnswers(conversationId) {
  if (!conversationId) return;
  try {
    const prefix = `${conversationId}::`;
    const all = getSavedQuizAnswers();
    Object.keys(all).forEach((key) => {
      if (key.startsWith(prefix)) delete all[key];
    });
    localStorage.setItem(getQuizStorageKey(), JSON.stringify(all));
  } catch {}
}

function getSavedDrillQuestionId() {
  try {
    return localStorage.getItem(getDrillCursorStorageKey()) || "";
  } catch {
    return "";
  }
}

function saveDrillQuestionId(conversationId, question) {
  if (!conversationId || !question) return;
  try {
    localStorage.setItem(getDrillCursorStorageKey(), buildQuizQuestionId(conversationId, question));
  } catch {}
}

function applyQuizOptionSelection(optsWrap, expEl, correctAnswer, selectedOption) {
  if (!selectedOption) return;
  optsWrap.querySelectorAll("button").forEach((b) => {
    b.classList.remove("is-correct", "is-wrong");
    if (b.textContent === correctAnswer) {
      b.classList.add("is-correct");
    } else if (b.textContent === selectedOption) {
      b.classList.add("is-wrong");
    }
  });
  if (expEl) expEl.hidden = false;
}

const REVIEWER_EXT_MIME_MAP = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  txt: "text/plain",
  md: "text/markdown",
  markdown: "text/markdown",
  csv: "text/csv",
  tsv: "text/tab-separated-values",
  json: "application/json",
  html: "text/html",
  htm: "text/html",
  xml: "application/xml",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
  mp3: "audio/mpeg",
  wav: "audio/wav",
  m4a: "audio/m4a",
  ogg: "audio/ogg",
  webm: "audio/webm",
  aac: "audio/aac",
  flac: "audio/flac",
};

function resolveReviewerMimeType(file) {
  if (!file) return "";
  const rawType = String(file.type || "").split(";")[0].trim().toLowerCase();
  const ext = String(file.name || "").split(".").pop().toLowerCase();
  if (ext === "doc" || ext === "ppt") {
    return "";
  }
  if (rawType && rawType !== "application/octet-stream") {
    return rawType;
  }
  return REVIEWER_EXT_MIME_MAP[ext] || "";
}

function createPetFace(eyesTop, cheeksTop, beakTop) {
  const face = document.createDocumentFragment();
  const eyes = document.createElement("div");
  eyes.className = "css-pet-eyes";
  if (eyesTop) eyes.style.top = eyesTop;
  const eyeL = document.createElement("span");
  eyeL.className = "css-pet-eye";
  const eyeR = document.createElement("span");
  eyeR.className = "css-pet-eye";
  eyes.append(eyeL, eyeR);

  const cheeks = document.createElement("div");
  cheeks.className = "css-pet-cheeks";
  if (cheeksTop) cheeks.style.top = cheeksTop;
  const cheekL = document.createElement("span");
  cheekL.className = "css-pet-cheek";
  const cheekR = document.createElement("span");
  cheekR.className = "css-pet-cheek";
  cheeks.append(cheekL, cheekR);

  const beak = document.createElement("div");
  beak.className = "css-pet-beak";
  if (beakTop) beak.style.top = beakTop;

  face.append(eyes, cheeks, beak);
  return face;
}

function renderStreakPetVisual(container, pet) {
  if (!container) return;
  const stage = Math.min(5, Math.max(1, Number(pet?.stage) || 1));
  const stageName = pet?.stageName || "Streak pet";

  container.replaceChildren();
  container.setAttribute("aria-label", stageName);
  container.dataset.petStage = String(stage);
  const hostCard = container.closest(".pet-card, .pet-main-card");
  if (hostCard) {
    hostCard.dataset.petStage = String(stage);
  }
  container.classList.toggle("has-stage-blaze", stage === 4);
  container.classList.toggle("has-stage-fire", stage >= 5);

  const scene = document.createElement("div");
  scene.className = `css-pet css-pet-stage-${stage}`;
  scene.setAttribute("aria-hidden", "true");

  if (stage === 1) {
    const nest = document.createElement("div");
    nest.className = "css-pet-nest";
    const egg = document.createElement("div");
    egg.className = "css-pet-egg";
    const crack = document.createElement("div");
    crack.className = "css-pet-crack";
    egg.appendChild(crack);
    scene.append(nest, egg);
  } else if (stage === 2) {
    const hatchling = document.createElement("div");
    hatchling.className = "css-pet-hatchling";
    const head = document.createElement("div");
    head.className = "css-pet-hatchling-head";
    head.appendChild(createPetFace("16px", "23px", "22px"));
    const cup = document.createElement("div");
    cup.className = "css-pet-shell-cup";
    hatchling.append(head, cup);
    scene.appendChild(hatchling);
  } else {
    if (stage >= 4) {
      const aura = document.createElement("div");
      aura.className = `css-pet-aura ${stage >= 5 ? "css-pet-aura-legend" : "css-pet-aura-blaze"}`;
      scene.appendChild(aura);
    }
    if (stage >= 5) {
      const embers = document.createElement("div");
      embers.className = "css-pet-embers";
      for (let i = 0; i < 4; i += 1) {
        embers.appendChild(document.createElement("i"));
      }
      scene.appendChild(embers);
    }

    const chick = document.createElement("div");
    chick.className = `css-pet-chick${stage === 4 ? " is-blaze" : stage >= 5 ? " is-legend" : ""}`;
    if (stage >= 5) {
      const crown = document.createElement("div");
      crown.className = "css-pet-crown";
      chick.appendChild(crown);
    }
    const tuft = document.createElement("div");
    tuft.className = "css-pet-tuft";
    const wingL = document.createElement("div");
    wingL.className = "css-pet-wing is-left";
    const wingR = document.createElement("div");
    wingR.className = "css-pet-wing is-right";
    const body = document.createElement("div");
    body.className = "css-pet-body";
    body.appendChild(createPetFace());
    const feet = document.createElement("div");
    feet.className = "css-pet-feet";
    const footL = document.createElement("span");
    footL.className = "css-pet-foot";
    const footR = document.createElement("span");
    footR.className = "css-pet-foot";
    feet.append(footL, footR);
    chick.append(tuft, wingL, wingR, body, feet);
    scene.appendChild(chick);
  }

  container.appendChild(scene);
}

function normalizeTaskPriority(priority) {
  const value = String(priority || "medium").trim().toLowerCase();
  if (value === "high" || value === "medium" || value === "low") return value;
  return "medium";
}

function renderCalendarPriorityDotsHtml(dayTasks) {
  if (!Array.isArray(dayTasks) || !dayTasks.length) return "";
  const rank = { high: 0, medium: 1, low: 2 };
  const sorted = [...dayTasks].sort(
    (a, b) => rank[normalizeTaskPriority(a?.priority)] - rank[normalizeTaskPriority(b?.priority)]
  );
  return `<span class="calendar-dots">${sorted
    .slice(0, 3)
    .map((task) => {
      const level = normalizeTaskPriority(task?.priority);
      const label = `${level.charAt(0).toUpperCase()}${level.slice(1)} priority`;
      return `<i class="calendar-priority-dot is-${level}" title="${label}"></i>`;
    })
    .join("")}</span>`;
}

async function ensureActiveServiceWorker() {
  if (typeof window === "undefined" || !("serviceWorker" in navigator) || !window.isSecureContext) {
    throw new Error("Push notifications require a supported secure browser context.");
  }
  const registration = await navigator.serviceWorker.register(
    new URL("service-worker.js", document.baseURI)
  );
  if (registration?.active) return registration;
  const pending = registration?.installing || registration?.waiting;
  if (pending && pending.state !== "activated") {
    await new Promise((resolve, reject) => {
      const onStateChange = () => {
        if (pending.state === "activated") {
          pending.removeEventListener("statechange", onStateChange);
          resolve();
        } else if (pending.state === "redundant") {
          pending.removeEventListener("statechange", onStateChange);
          reject(new Error("Service worker failed to activate."));
        }
      };
      pending.addEventListener("statechange", onStateChange);
      if (pending.state === "activated" || pending.state === "redundant") onStateChange();
    });
  }
  const ready = await navigator.serviceWorker.ready;
  if (ready?.active) return ready;
  if (registration?.active) return registration;
  throw new Error("Service worker is not active yet.");
}

if (typeof window !== "undefined" && "serviceWorker" in navigator && window.isSecureContext) {
  window.addEventListener("load", () => {
    navigator.serviceWorker
      .register(new URL("service-worker.js", document.baseURI))
      .catch(() => {});
  });
}
