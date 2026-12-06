(function () {
  const today = new Date();
  const taskList = document.getElementById("today-task-list");
  const priorityList = document.getElementById("priority-task-list");
  let previousInteractionId = null;

  function toDateKey(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }

  function formatTime(value) {
    if (!value) return "";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    return date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  }

  function escapeHtml(value) {
    const element = document.createElement("span");
    element.textContent = value == null ? "" : String(value);
    return element.innerHTML;
  }

  function renderWeek() {
    const start = new Date(today);
    start.setDate(today.getDate() - ((today.getDay() + 6) % 7));
    const end = new Date(start);
    end.setDate(start.getDate() + 6);

    const range = new Intl.DateTimeFormat([], { month: "short", day: "numeric" });
    document.getElementById("week-range").textContent =
      `${range.format(start)} – ${range.format(end)}`;

    const container = document.getElementById("week-days");
    container.innerHTML = "";
    for (let index = 0; index < 7; index += 1) {
      const date = new Date(start);
      date.setDate(start.getDate() + index);
      const button = document.createElement("button");
      button.type = "button";
      button.className = date.toDateString() === today.toDateString() ? "is-today" : "";
      button.innerHTML =
        `<span>${new Intl.DateTimeFormat([], { weekday: "narrow" }).format(date)}</span>` +
        `<strong>${date.getDate()}</strong>`;
      container.appendChild(button);
    }
  }

  function setGreeting() {
    const hour = today.getHours();
    const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
    document.getElementById("dashboard-title").childNodes[0].nodeValue = `${greeting} `;

    const dateLabel = new Intl.DateTimeFormat([], {
      weekday: "long",
      month: "long",
      day: "numeric",
    }).format(today);
    document.getElementById("today-label").textContent = dateLabel;
  }

  function renderPet(pet) {
    if (!pet) pet = { petName: "Eggy", currentStreak: 0, stageName: "Mystery Egg", stage: 1, totalStages: 5, emoji: "🥚", experiencePoints: 0 };
    document.getElementById("pet-title").textContent = pet.petName || "Eggy";
    document.getElementById("streak-count").textContent = pet.currentStreak || 0;
    document.getElementById("pet-stage").textContent =
      `Stage ${pet.stage || 1} of ${pet.totalStages || 5} · ${pet.stageName || "Mystery Egg"}`;
    document.getElementById("pet-visual").textContent = pet.emoji || "🥚";

    const milestones = [3, 7, 14, 30];
    const streak = pet.currentStreak || 0;
    const next = milestones.find((target) => streak < target) || 30;
    document.getElementById("pet-progress").style.width =
      `${Math.min(100, (streak / next) * 100)}%`;
  }

  function taskTemplate(task) {
    const completed = task.status === "completed";
    const details = [
      task.category_name,
      task.due_at ? formatTime(task.due_at) : "",
      task.estimated_minutes ? `${task.estimated_minutes} min` : "",
    ].filter(Boolean).join(" · ");

    return `
      <li class="dashboard-task ${completed ? "is-completed" : ""}" data-task-id="${escapeHtml(task.id)}">
        <button class="task-check ${completed ? "is-complete" : ""}" type="button" aria-label="${completed ? "Completed" : "Mark complete"}">
          ${completed ? "✓" : ""}
        </button>
        <div>
          <strong>${escapeHtml(task.title)}</strong>
          ${details ? `<span>${escapeHtml(details)}</span>` : ""}
        </div>
        <span class="dashboard-priority priority-${escapeHtml(task.priority || "medium")}">${escapeHtml(task.priority || "medium")}</span>
      </li>
    `;
  }

  function renderTaskGroups(tasks) {
    const todayKey = toDateKey(today);
    const todayTasks = tasks.filter((task) => {
      if (task.status === "cancelled") return false;
      if (task.task_type === "daily") {
        return (!task.start_date || todayKey >= task.start_date) &&
          (!task.end_date || todayKey <= task.end_date);
      }
      if (task.task_type === "weekly") {
        return (!task.start_date || todayKey >= task.start_date) &&
          (!task.end_date || todayKey <= task.end_date) &&
          (task.repeat_days || []).includes(today.getDay());
      }
      return task.scheduled_date === todayKey || task.due_at?.slice(0, 10) === todayKey;
    }).sort((a, b) => {
      const rank = { high: 0, medium: 1, low: 2 };
      return (rank[a.priority] ?? 1) - (rank[b.priority] ?? 1);
    });

    const priorityTasks = tasks.filter((task) =>
      task.priority === "high" &&
      task.status !== "completed" &&
      task.status !== "cancelled"
    ).slice(0, 4);

    taskList.innerHTML = todayTasks.length
      ? todayTasks.map(taskTemplate).join("")
      : `<li class="dashboard-empty"><span aria-hidden="true">○</span><div><strong>No tasks for today</strong><span>Choose one small step to begin.</span></div></li>`;

    priorityList.innerHTML = priorityTasks.length
      ? priorityTasks.map(taskTemplate).join("")
      : `<li class="dashboard-empty"><span aria-hidden="true">○</span><div><strong>Nothing urgent</strong><span>Your high-priority list is clear.</span></div></li>`;
  }

  function renderTaskLoadError(error) {
    const message = escapeHtml(error.message || "Please try again.");
    const content = `<li class="dashboard-empty is-error"><span aria-hidden="true">!</span><div><strong>Could not load tasks</strong><span>${message}</span></div></li>`;
    taskList.innerHTML = content;
    priorityList.innerHTML = content;
  }

  function renderPetLoadError(error) {
    document.getElementById("pet-title").textContent = "Pet unavailable";
    document.getElementById("streak-count").textContent = "—";
    document.getElementById("pet-stage").textContent = `Could not load streak data: ${error.message}`;
    document.getElementById("pet-visual").textContent = "!";
    document.getElementById("pet-progress").style.width = "0%";
  }

  async function completeTask(taskId) {
    window.location.assign(`tasks_test.html#task-${taskId}`);
  }

  async function loadDashboard() {
    const [tasksResult, petResult] = await Promise.allSettled([fetchTasks(), fetchPet()]);
    if (tasksResult.status === "fulfilled") renderTaskGroups(tasksResult.value);
    else renderTaskLoadError(tasksResult.reason);
    if (petResult.status === "fulfilled") renderPet(petResult.value);
    else renderPetLoadError(petResult.reason);
  }

  window.addEventListener("progressa:task-created", loadDashboard);

  document.addEventListener("click", (event) => {
    const check = event.target.closest(".task-check");
    if (!check) return;
    const item = check.closest("[data-task-id]");
    if (item) completeTask(item.dataset.taskId);
  });

  document.getElementById("chat-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const input = document.getElementById("chat-input");
    const messages = document.getElementById("chat-messages");
    const message = input.value.trim();
    if (!message) return;

    const userMessage = document.createElement("p");
    userMessage.className = "chat-message user";
    userMessage.textContent = message;
    messages.appendChild(userMessage);
    input.value = "";

    const thinking = document.createElement("p");
    thinking.className = "chat-message assistant";
    thinking.textContent = "Thinking…";
    messages.appendChild(thinking);
    messages.scrollTop = messages.scrollHeight;

    try {
      const result = await fetchChatAI(message, null, null, previousInteractionId);
      thinking.textContent = result.response || "I could not prepare a response.";
      previousInteractionId = result.interactionId || previousInteractionId;
    } catch (error) {
      thinking.textContent = "The AI coach is unavailable right now.";
    }
  });

  renderWeek();
  setGreeting();
  loadDashboard();
})();
