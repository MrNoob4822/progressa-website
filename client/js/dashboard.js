(function () {
  const today = new Date();
  const taskList = document.getElementById("today-task-list");
  const priorityList = document.getElementById("priority-task-list");
  const studyDrillBody = document.getElementById("study-drill-body");
  let drillQuestions = [];
  let drillIndex = 0;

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
      const dateValue = toDateKey(date);
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.date = dateValue;
      button.setAttribute(
        "aria-label",
        `Open calendar on ${new Intl.DateTimeFormat([], { weekday: "long", month: "short", day: "numeric" }).format(date)}`
      );
      button.className = date.toDateString() === today.toDateString() ? "is-today" : "";
      button.innerHTML =
        `<span>${new Intl.DateTimeFormat([], { weekday: "narrow" }).format(date)}</span>` +
        `<strong>${date.getDate()}</strong>`;
      container.appendChild(button);
    }

    const weekStrip = document.querySelector(".week-strip");
    if (weekStrip && !weekStrip.dataset.calendarLinkBound) {
      weekStrip.dataset.calendarLinkBound = "true";
      weekStrip.addEventListener("click", (event) => {
        if (event.target.closest("a")) return;
        const dayButton = event.target.closest("button[data-date]");
        const targetUrl = dayButton?.dataset.date
          ? `calendar.html?date=${encodeURIComponent(dayButton.dataset.date)}`
          : "calendar.html";
        window.location.href = targetUrl;
      });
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
    const petVisualEl = document.getElementById("pet-visual");
    if (typeof renderStreakPetVisual === "function") {
      renderStreakPetVisual(petVisualEl, pet);
    } else {
      petVisualEl.textContent = pet.emoji || "🥚";
    }

    const milestones = [3, 7, 14, 30];
    const streak = pet.currentStreak || 0;
    const next = milestones.find((target) => streak < target) || 30;
    document.getElementById("pet-progress").style.width =
      `${Math.min(100, (streak / next) * 100)}%`;

    if (typeof cachePetBadge === "function") {
      cachePetBadge(pet);
    } else {
      localStorage.setItem(
        "progressa_pet_badge",
        JSON.stringify({
          emoji: pet.emoji || "🥚",
          petName: pet.petName || "Eggy",
          currentStreak: streak,
          stage: pet.stage || 1,
          stageName: pet.stageName || "Mystery Egg",
        })
      );
      window.dispatchEvent(new CustomEvent("progressa:pet-updated"));
    }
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
        <a class="dashboard-task-link" href="tasks.html#task-${encodeURIComponent(task.id)}">
          <div>
            <strong>${escapeHtml(task.title)}</strong>
            ${details ? `<span>${escapeHtml(details)}</span>` : ""}
          </div>
          <span class="dashboard-priority priority-${escapeHtml(task.priority || "medium")}">${escapeHtml(task.priority || "medium")}</span>
        </a>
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

  function getTaskDueMs(task) {
    if (task.due_at) {
      const ms = new Date(task.due_at).getTime();
      if (!Number.isNaN(ms)) return ms;
    }
    if (task.scheduled_date) {
      const ms = new Date(`${task.scheduled_date}T23:59:59`).getTime();
      if (!Number.isNaN(ms)) return ms;
    }
    return Number.POSITIVE_INFINITY;
  }

  function formatUrgencyBadge(task) {
    const dueMs = getTaskDueMs(task);
    if (!Number.isFinite(dueMs)) return "";
    const diffDays = Math.ceil((dueMs - Date.now()) / 86400000);
    if (diffDays < 0) return `${Math.abs(diffDays)}d overdue`;
    if (diffDays === 0) return "Due today";
    if (diffDays === 1) return "Due tomorrow";
    return `Due in ${diffDays}d`;
  }

  function renderStudyDrillEmpty(message) {
    if (!studyDrillBody) return;
    studyDrillBody.replaceChildren();
    const text = document.createElement("p");
    text.className = "study-drill-empty";
    text.textContent = message;
    const cta = document.createElement("a");
    cta.className = "primary-button study-drill-cta";
    cta.href = "ai.html";
    cta.textContent = "Start a Reviewer →";
    studyDrillBody.append(text, cta);
  }

  function renderActiveDrillQuestion() {
    if (!studyDrillBody) return;
    if (!drillQuestions.length) {
      renderStudyDrillEmpty(
        "Upload notes or a PDF in Study Reviewer to practice quick quiz questions here before upcoming exams."
      );
      return;
    }

    const current = drillQuestions[drillIndex % drillQuestions.length];
    studyDrillBody.replaceChildren();

    const meta = document.createElement("div");
    meta.className = "study-drill-meta";
    const sourceBadge = document.createElement("span");
    sourceBadge.className = "study-drill-badge";
    if (current.linkedTask) {
      const urgency = formatUrgencyBadge(current.linkedTask);
      sourceBadge.textContent = urgency
        ? `${current.linkedTask.title} · ${urgency}`
        : current.linkedTask.title;
    } else {
      sourceBadge.textContent = current.convTitle || "Study Reviewer";
    }
    const counter = document.createElement("span");
    counter.className = "study-drill-counter";
    counter.textContent = `${(drillIndex % drillQuestions.length) + 1} / ${drillQuestions.length}`;
    meta.append(sourceBadge, counter);

    const questionEl = document.createElement("p");
    questionEl.className = "study-drill-question";
    questionEl.textContent = current.question || "";

    const optsWrap = document.createElement("div");
    optsWrap.className = "study-drill-options";

    const expEl = document.createElement("p");
    expEl.className = "study-drill-exp";
    expEl.hidden = true;
    expEl.textContent = current.explanation || "";

    (current.options || []).forEach((option) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "study-drill-opt";
      btn.textContent = option;
      btn.addEventListener("click", () => {
        applyQuizOptionSelection(optsWrap, expEl, current.correctAnswer, option);
        saveQuizAnswer(current.conversationId, current.question, option);
        saveDrillQuestionId(current.conversationId, current.question);
      });
      optsWrap.appendChild(btn);
    });

    const savedChoice = getSavedQuizAnswer(current.conversationId, current.question);
    if (savedChoice) {
      applyQuizOptionSelection(optsWrap, expEl, current.correctAnswer, savedChoice);
    }

    const footer = document.createElement("div");
    footer.className = "study-drill-footer";
    const reviewLink = document.createElement("a");
    reviewLink.className = "section-link";
    reviewLink.href = `ai.html?conversationId=${encodeURIComponent(current.conversationId)}`;
    reviewLink.textContent = "Ask in Reviewer →";
    footer.appendChild(reviewLink);

    if (drillQuestions.length > 1) {
      const nextBtn = document.createElement("button");
      nextBtn.type = "button";
      nextBtn.className = "secondary-button study-drill-next";
      nextBtn.textContent = "Next question →";
      nextBtn.addEventListener("click", () => {
        drillIndex = (drillIndex + 1) % drillQuestions.length;
        const nextItem = drillQuestions[drillIndex];
        if (nextItem) saveDrillQuestionId(nextItem.conversationId, nextItem.question);
        renderActiveDrillQuestion();
      });
      footer.appendChild(nextBtn);
    }

    studyDrillBody.append(meta, questionEl, optsWrap, expEl, footer);
  }

  async function loadStudyDrill(taskListData, conversationsData) {
    if (!studyDrillBody) return;
    const activeTasks = Array.isArray(taskListData)
      ? taskListData
          .filter((t) => t.status !== "completed" && t.status !== "cancelled")
          .sort((a, b) => getTaskDueMs(a) - getTaskDueMs(b))
      : [];
    const taskMap = new Map(activeTasks.map((t, index) => [String(t.id), { task: t, rank: index }]));

    const reviewConvs = (Array.isArray(conversationsData) ? conversationsData : [])
      .filter((c) => c.feature === "review" || /review/i.test(c.title || ""))
      .sort((a, b) => {
        const aTask = a.task_id ? taskMap.get(String(a.task_id)) : null;
        const bTask = b.task_id ? taskMap.get(String(b.task_id)) : null;
        if (aTask && !bTask) return -1;
        if (!aTask && bTask) return 1;
        if (aTask && bTask && aTask.rank !== bTask.rank) return aTask.rank - bTask.rank;
        return new Date(b.updated_at || 0) - new Date(a.updated_at || 0);
      })
      .slice(0, 5);

    if (!reviewConvs.length) {
      drillQuestions = [];
      renderActiveDrillQuestion();
      return;
    }

    const details = await Promise.allSettled(reviewConvs.map((conv) => fetchAiConversation(conv.id)));
    const collected = [];

    details.forEach((result, idx) => {
      if (result.status !== "fulfilled") return;
      const conv = reviewConvs[idx];
      const linkedTask = conv.task_id ? taskMap.get(String(conv.task_id))?.task || null : null;
      const messages = Array.isArray(result.value?.messages) ? result.value.messages : [];
      messages.forEach((msg) => {
        const quiz = ["review", "review-quiz"].includes(msg.structured_output?.kind)
          ? msg.structured_output?.data?.practiceQuiz
          : null;
        if (!Array.isArray(quiz)) return;
        quiz.forEach((item) => {
          if (!item?.question || !Array.isArray(item.options) || !item.options.length) return;
          collected.push({
            ...item,
            conversationId: conv.id,
            convTitle: conv.title || "Study Reviewer",
            linkedTask,
          });
        });
      });
    });

    drillQuestions = collected;
    const savedDrillId = getSavedDrillQuestionId();
    const savedIdx = savedDrillId
      ? drillQuestions.findIndex((q) => buildQuizQuestionId(q.conversationId, q.question) === savedDrillId)
      : -1;
    drillIndex = savedIdx >= 0 ? savedIdx : 0;
    renderActiveDrillQuestion();
  }

  async function loadDashboard() {
    const [tasksResult, petResult, convsResult] = await Promise.allSettled([
      fetchTasks(),
      fetchPet(),
      fetchAiConversations(),
    ]);
    const loadedTasks = tasksResult.status === "fulfilled" ? tasksResult.value : [];
    if (tasksResult.status === "fulfilled") renderTaskGroups(loadedTasks);
    else renderTaskLoadError(tasksResult.reason);
    if (petResult.status === "fulfilled") renderPet(petResult.value);
    else renderPetLoadError(petResult.reason);
    if (convsResult.status === "fulfilled") {
      await loadStudyDrill(loadedTasks, convsResult.value);
    } else {
      renderStudyDrillEmpty("Could not load Study Reviewer questions right now.");
    }
  }

  window.addEventListener("progressa:task-created", loadDashboard);

  renderWeek();
  setGreeting();
  loadDashboard();
})();
