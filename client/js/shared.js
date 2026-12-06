const NAV_ITEMS = [
  { href: "index.html", icon: "🏠", label: "Home" },
  { href: "tasks.html", icon: "✅", label: "Tasks" },
  { href: "calendar.html", icon: "📅", label: "Calendar" },
  { href: "journal.html", icon: "📓", label: "Journal" },
  { href: "pet.html", icon: "🥚", label: "Pet" },
  { href: "ai.html", icon: "🤖", label: "Reviewer" },
  { href: "stats.html", icon: "📊", label: "Stats" },
];

function getCurrentPageName() {
  return window.location.pathname.split("/").pop() || "index.html";
}

function enforceAuthGuard() {
  const currentPage = getCurrentPageName();
  const token = localStorage.getItem("progressa_token");
  if (currentPage !== "login.html" && !token) {
    window.location.replace("login.html");
    return false;
  }
  return true;
}

function logoutUser() {
  localStorage.removeItem("progressa_token");
  localStorage.removeItem("progressa_user");
  window.location.href = "login.html";
}

function loadSharedUI(pageTitle = "Progressa", pageSubtitle = "Student Productivity Tracker") {
  if (!enforceAuthGuard()) return;

  const loadingBar = document.createElement("div");
  loadingBar.id = "loading-bar";
  document.body.prepend(loadingBar);

  const headerSlot = document.getElementById("header-slot");
  if (headerSlot) {
    headerSlot.textContent = "";

    const header = document.createElement("header");
    header.className = "top-header";

    const titleWrap = document.createElement("div");
    const h1 = document.createElement("h1");
    h1.textContent = pageTitle;
    const p = document.createElement("p");
    p.textContent = pageSubtitle;
    titleWrap.appendChild(h1);
    titleWrap.appendChild(p);

    const actionsWrap = document.createElement("div");
    actionsWrap.className = "header-actions";

    const badgeGroup = document.createElement("div");
    badgeGroup.className = "badge-group";

    const streakBadge = document.createElement("span");
    streakBadge.className = "badge streak";
    streakBadge.id = "badge-streak";
    streakBadge.textContent = "🔥 0d Streak";

    const xpBadge = document.createElement("span");
    xpBadge.className = "badge";
    xpBadge.id = "badge-xp";
    xpBadge.textContent = "⚡ 0 XP";

    const tasksBadge = document.createElement("span");
    tasksBadge.className = "badge done";
    tasksBadge.id = "badge-tasks";
    tasksBadge.textContent = "✅ 0/0";

    badgeGroup.appendChild(streakBadge);
    badgeGroup.appendChild(xpBadge);
    badgeGroup.appendChild(tasksBadge);

    const logoutBtn = document.createElement("button");
    logoutBtn.type = "button";
    logoutBtn.className = "btn-logout";
    logoutBtn.textContent = "Logout";
    logoutBtn.addEventListener("click", () => {
      openModal("Log Out", "Are you sure you want to log out of Progressa?", logoutUser);
    });

    actionsWrap.appendChild(badgeGroup);
    actionsWrap.appendChild(logoutBtn);

    header.appendChild(titleWrap);
    header.appendChild(actionsWrap);
    headerSlot.appendChild(header);
  }

  const currentPage = getCurrentPageName();
  const nav = document.createElement("nav");
  nav.className = "bottom-nav";

  NAV_ITEMS.forEach((item) => {
    const link = document.createElement("a");
    link.href = item.href;
    if (currentPage === item.href) {
      link.className = "active";
    }

    const iconSpan = document.createElement("span");
    iconSpan.textContent = item.icon;
    const labelSpan = document.createElement("span");
    labelSpan.textContent = item.label;

    link.appendChild(iconSpan);
    link.appendChild(labelSpan);
    nav.appendChild(link);
  });

  document.body.appendChild(nav);

  const modalOverlay = document.createElement("div");
  modalOverlay.id = "global-modal";
  modalOverlay.className = "modal-overlay";

  const modalBox = document.createElement("div");
  modalBox.className = "modal-box";

  const modalTitle = document.createElement("h3");
  modalTitle.id = "modal-title";
  modalTitle.textContent = "Notice";

  const modalMessage = document.createElement("p");
  modalMessage.id = "modal-message";
  modalMessage.textContent = "";

  const modalButtons = document.createElement("div");
  modalButtons.className = "modal-buttons";

  const cancelBtn = document.createElement("button");
  cancelBtn.type = "button";
  cancelBtn.className = "btn btn-secondary";
  cancelBtn.id = "modal-cancel-btn";
  cancelBtn.textContent = "Cancel";

  const confirmBtn = document.createElement("button");
  confirmBtn.type = "button";
  confirmBtn.className = "btn btn-primary";
  confirmBtn.id = "modal-confirm-btn";
  confirmBtn.textContent = "OK";

  modalButtons.appendChild(cancelBtn);
  modalButtons.appendChild(confirmBtn);
  modalBox.appendChild(modalTitle);
  modalBox.appendChild(modalMessage);
  modalBox.appendChild(modalButtons);
  modalOverlay.appendChild(modalBox);
  document.body.appendChild(modalOverlay);

  modalOverlay.addEventListener("click", (event) => {
    if (event.target === modalOverlay) closeModal();
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeModal();
  });

  syncHeaderFromAPI();
}

async function syncHeaderFromAPI() {
  if (!localStorage.getItem("progressa_token")) return;

  const [petResult, tasksResult] = await Promise.allSettled([fetchPet(), fetchTasks()]);

  const petData = petResult.status === "fulfilled" ? petResult.value : {};
  const pet = petData?.pet || petData || {};
  const streak = Number(pet.currentStreak || 0);
  const xp = Number(pet.experiencePoints || 0);

  const tasksData = tasksResult.status === "fulfilled" ? tasksResult.value : [];
  const tasks = Array.isArray(tasksData) ? tasksData : tasksData?.tasks || [];
  const completed = tasks.filter((task) => task.status === "completed").length;

  updateHeaderBadges(streak, xp, completed, tasks.length);
}

function updateHeaderBadges(streak, xp, completed, total) {
  const streakBadge = document.getElementById("badge-streak");
  const xpBadge = document.getElementById("badge-xp");
  const tasksBadge = document.getElementById("badge-tasks");

  if (streakBadge) streakBadge.textContent = `🔥 ${streak}d Streak`;
  if (xpBadge) xpBadge.textContent = `⚡ ${xp} XP`;
  if (tasksBadge) tasksBadge.textContent = `✅ ${completed}/${total}`;
}

function openModal(title, message, onConfirm = null) {
  const modal = document.getElementById("global-modal");
  const titleEl = document.getElementById("modal-title");
  const messageEl = document.getElementById("modal-message");
  const cancelBtn = document.getElementById("modal-cancel-btn");
  const confirmBtn = document.getElementById("modal-confirm-btn");

  if (!modal || !titleEl || !messageEl || !cancelBtn || !confirmBtn) {
    window.alert(`${title}\n\n${message}`);
    return;
  }

  titleEl.textContent = title;
  messageEl.textContent = message;

  cancelBtn.style.display = onConfirm ? "inline-block" : "none";
  cancelBtn.onclick = closeModal;

  confirmBtn.onclick = () => {
    closeModal();
    if (onConfirm) onConfirm();
  };

  modal.classList.add("show");
}

function closeModal() {
  const modal = document.getElementById("global-modal");
  if (modal) modal.classList.remove("show");
}

function renderStreakPetVisual(container, pet) {
  if (!container) return;
  const stage = Math.max(1, Number(pet?.stage) || 1);
  const emoji = pet?.emoji || "🥚";
  const stageName = pet?.stageName || "Streak pet";
  const gifUrl = pet?.gifUrl || `/assets/streak/chick_stage${Math.min(4, stage)}.gif`;

  container.replaceChildren();
  container.dataset.petStage = String(stage);
  container.classList.toggle("has-stage-fire", stage >= 5);

  if (stage >= 5) {
    const aura = document.createElement("span");
    aura.className = "pet-fire-aura";
    aura.setAttribute("aria-hidden", "true");
    const flames = document.createElement("span");
    flames.className = "pet-fire-flames";
    flames.setAttribute("aria-hidden", "true");
    for (let i = 0; i < 6; i += 1) {
      flames.appendChild(document.createElement("i"));
    }
    container.append(aura, flames);
  }

  const img = document.createElement("img");
  img.className = "streak-pet-gif";
  img.src = gifUrl;
  img.alt = stageName;
  img.addEventListener("error", () => {
    img.remove();
    const fallback = document.createElement("span");
    fallback.className = "pet-visual-fallback";
    fallback.textContent = emoji;
    container.appendChild(fallback);
  });
  container.appendChild(img);
}
