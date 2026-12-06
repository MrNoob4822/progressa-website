(function () {
  const taskList = document.getElementById("task-list");
  const taskTemplate = document.getElementById("task-item-template");
  const taskDialog = document.getElementById("task-dialog");
  const taskDetailDialog = document.getElementById("task-detail-dialog");
  const taskForm = document.getElementById("task-form");
  const categorySelect = document.getElementById("task-category");
  const taskNotice = document.getElementById("save-notice");
  const aiPrompt = document.getElementById("task-ai-prompt");
  const aiMessages = document.getElementById("task-ai-messages");
  const aiField = document.getElementById("task-ai-field");
  const manualFields = document.getElementById("task-manual-fields");
  const saveButton = document.getElementById("save-task-button");
  const createMenuToggle = document.getElementById("task-creation-menu-toggle");
  const createMenu = document.getElementById("task-creation-menu");
  const emptyState = document.getElementById("empty-state");
  const selectedTaskIds = new Set();
  const expandedSections = new Set(["overdue", "today", "tomorrow", "this-week", "later", "no-date"]);
  const sectionDefinitions = [
    { id: "overdue", title: "Overdue", tone: "overdue" },
    { id: "today", title: "Due today", tone: "today" },
    { id: "tomorrow", title: "Due tomorrow", tone: "tomorrow" },
    { id: "this-week", title: "This week", tone: "week" },
    { id: "later", title: "Later", tone: "later" },
    { id: "no-date", title: "No due date", tone: "no-date" },
    { id: "completed", title: "Completed", tone: "completed" },
  ];
  let tasks = [];
  let categories = [];
  let activeFilter = "all";
  let editingTaskId = null;
  let aiInteractionId = null;
  let taskChatInteractionId = null;
  let taskChatSession = 0;
  let activeTask = null;
  let taskLoadError = "";
  let stopVoiceRecording = () => {};
  let selectedWeekdays = [];
  let formSteps = [];

  function showNotice(message, isError = false) {
    taskNotice.textContent = message;
    taskNotice.classList.toggle("is-error", isError);
  }

  function setTaskCategoryOptions() {
    categorySelect.replaceChildren(new Option("No category", ""));
    categories.forEach((category) => {
      categorySelect.add(new Option(category.name, String(category.id)));
    });
  }

  function localDateKey(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }

  function isRecurringVisible(task, date) {
    if (task.task_type === "daily") {
      const dateKey = localDateKey(date);
      if (task.start_date && dateKey < task.start_date) return false;
      if (task.end_date && dateKey > task.end_date) return false;
      return true;
    }
    if (task.task_type === "weekly") {
      const dateKey = localDateKey(date);
      if (task.start_date && dateKey < task.start_date) return false;
      if (task.end_date && dateKey > task.end_date) return false;
      return (task.repeat_days || []).includes(date.getDay());
    }
    return true;
  }

  function getDeadlineGroup(task, now) {
    if (task.status === "completed") return "completed";
    if (!task.due_at) return "no-date";

    const dueAt = new Date(task.due_at);
    if (Number.isNaN(dueAt.getTime())) return "no-date";
    if (dueAt.getTime() < now.getTime()) return "overdue";

    const todayKey = localDateKey(now);
    const tomorrow = new Date(now);
    tomorrow.setDate(tomorrow.getDate() + 1);
    const dueKey = localDateKey(dueAt);
    if (dueKey === todayKey) return "today";
    if (dueKey === localDateKey(tomorrow)) return "tomorrow";

    const mondayOffset = (now.getDay() + 6) % 7;
    const weekEnd = new Date(now);
    weekEnd.setDate(now.getDate() + (6 - mondayOffset));
    if (dueKey <= localDateKey(weekEnd)) return "this-week";
    return "later";
  }

  function getVisibleTasks() {
    return tasks.filter((task) => {
      if ((task.task_type === "daily" || task.task_type === "weekly") &&
          !isRecurringVisible(task, new Date())) return false;
      if (activeFilter === "planned") return Boolean(task.scheduled_date);
      if (activeFilter === "all") return true;
      return (task.category_name || "").toLowerCase() === activeFilter.toLowerCase();
    });
  }

  function sortTasks(items) {
    const sortBy = document.getElementById("task-sort").value;
    const priorityRank = { high: 0, medium: 1, low: 2 };
    return [...items].sort((a, b) => {
      if (sortBy === "priority") {
        return (priorityRank[a.priority] ?? 1) - (priorityRank[b.priority] ?? 1);
      }
      if (sortBy === "title") return a.title.localeCompare(b.title);
      if (sortBy === "created-date") {
        return new Date(b.created_at || 0) - new Date(a.created_at || 0);
      }
      const aDue = a.due_at ? new Date(a.due_at).getTime() : Number.POSITIVE_INFINITY;
      const bDue = b.due_at ? new Date(b.due_at).getTime() : Number.POSITIVE_INFINITY;
      return aDue - bDue;
    });
  }

  function formatTime(date) {
    return new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }).format(date);
  }

  function formatDueDate(date) {
    const options = { weekday: "short", month: "short", day: "numeric" };
    if (date.getFullYear() !== new Date().getFullYear()) options.year = "numeric";
    return new Intl.DateTimeFormat(undefined, options).format(date);
  }

  function formatTaskDetailDeadline(task) {
    if (!task.due_at) return "No deadline set.";
    const date = new Date(task.due_at);
    if (Number.isNaN(date.getTime())) return "Deadline information is unavailable.";
    return new Intl.DateTimeFormat(undefined, {
      weekday: "long",
      month: "long",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
    }).format(date);
  }

  function formatDeadline(task, group) {
    if (group === "completed") return { symbol: "✓", label: "Completed" };
    if (task.task_type === "daily") return { symbol: "↻", label: "Repeats daily" };
    if (task.task_type === "weekly") {
      const names = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
      return { symbol: "↻", label: (task.repeat_days || []).map((day) => names[day]).join(", ") };
    }
    if (group === "no-date") return { symbol: "—", label: "No due date" };

    const dueAt = new Date(task.due_at);
    if (group === "overdue") {
      const overdueMs = Date.now() - dueAt.getTime();
      if (overdueMs < 24 * 60 * 60 * 1000) {
        const hours = Math.max(1, Math.ceil(overdueMs / (60 * 60 * 1000)));
        return { symbol: "!", label: `Overdue by ${hours} ${hours === 1 ? "hour" : "hours"}` };
      }
      const days = Math.max(1, Math.floor(overdueMs / (24 * 60 * 60 * 1000)));
      return { symbol: "!", label: `Overdue by ${days} ${days === 1 ? "day" : "days"}` };
    }
    if (group === "today") return { symbol: "◷", label: `Due today, ${formatTime(dueAt)}` };
    if (group === "tomorrow") return { symbol: "↗", label: `Due tomorrow, ${formatTime(dueAt)}` };
    return { symbol: "◷", label: `Due ${formatDueDate(dueAt)}` };
  }

  function formatRelativeTime(task, group) {
    if (group === "no-date" || group === "completed") return "";
    const difference = new Date(task.due_at).getTime() - Date.now();
    if (difference < 0) {
      const overdueMs = Math.abs(difference);
      if (overdueMs < 24 * 60 * 60 * 1000) {
        const hours = Math.max(1, Math.ceil(overdueMs / (60 * 60 * 1000)));
        return `Overdue by ${hours} ${hours === 1 ? "hour" : "hours"}`;
      }
      const days = Math.max(1, Math.floor(overdueMs / (24 * 60 * 60 * 1000)));
      return `Overdue by ${days} ${days === 1 ? "day" : "days"}`;
    }
    if (difference < 24 * 60 * 60 * 1000) {
      const hours = Math.max(1, Math.ceil(difference / (60 * 60 * 1000)));
      return `Due in ${hours} ${hours === 1 ? "hour" : "hours"}`;
    }
    const days = Math.floor(difference / (24 * 60 * 60 * 1000));
    return `Due in ${days} ${days === 1 ? "day" : "days"}`;
  }

  function createMetaItem(text, className = "") {
    const item = document.createElement("span");
    item.className = `task-meta-item ${className}`.trim();
    item.textContent = text;
    return item;
  }

  function renderTaskCard(task, group) {
    const item = taskTemplate.content.firstElementChild.cloneNode(true);
    item.dataset.id = String(task.id);
    item.dataset.group = group;
    item.classList.add(`is-${group}`);
    item.classList.toggle("is-completed", task.status === "completed");
    item.querySelector(".task-item-title").textContent = task.title;

    const priority = item.querySelector(".priority-badge");
    priority.textContent = task.priority || "medium";
    priority.classList.add(`priority-${task.priority || "medium"}`);

    const details = item.querySelector(".task-item-details");
    const categoryDot = document.createElement("span");
    categoryDot.className = "task-category-dot";
    if (task.category_color) categoryDot.style.backgroundColor = task.category_color;
    const category = document.createElement("span");
    category.className = "task-category-meta";
    category.append(categoryDot, document.createTextNode(task.category_name || "No category"));
    details.appendChild(category);
    if (task.estimated_minutes) {
      details.appendChild(createMetaItem(`${task.estimated_minutes} min`));
    }

    const subtasks = Array.isArray(task.subtasks) ? task.subtasks : [];
    if (task.task_type === "progressive") {
      const entries = Array.isArray(task.progress_entries) ? task.progress_entries : [];
      const current = entries.reduce((sum, entry) => sum + Number(entry.amount || 0), 0);
      const percent = task.target_progress > 0
        ? Math.min(100, Math.round((current / Number(task.target_progress)) * 100))
        : 0;
      const progress = item.querySelector(".task-step-progress");
      progress.hidden = false;
      progress.querySelector(".task-progress-fill").style.width = `${percent}%`;
      progress.querySelector(".task-step-count").textContent = `${percent}%`;
      const track = progress.querySelector(".task-progress-track");
      track.setAttribute("role", "progressbar");
      track.setAttribute("aria-valuemin", "0");
      track.setAttribute("aria-valuemax", "100");
      track.setAttribute("aria-valuenow", String(percent));
    } else
    if (subtasks.length) {
      const completeCount = subtasks.filter((step) => step.isCompleted).length;
      const progress = item.querySelector(".task-step-progress");
      const fill = item.querySelector(".task-progress-fill");
      progress.hidden = false;
      const progressTrack = item.querySelector(".task-progress-track");
      progressTrack.setAttribute("role", "progressbar");
      progressTrack.setAttribute("aria-valuemin", "0");
      progressTrack.setAttribute("aria-valuemax", String(subtasks.length));
      progressTrack.setAttribute("aria-valuenow", String(completeCount));
      progressTrack.setAttribute("aria-label", "Completed steps");
      progress.setAttribute("aria-label", `${completeCount} of ${subtasks.length} steps complete`);
      fill.style.width = `${Math.round((completeCount / subtasks.length) * 100)}%`;
      item.querySelector(".task-step-count").textContent = `${completeCount}/${subtasks.length} steps`;
    }

    const deadline = formatDeadline(task, group);
    const deadlineChip = item.querySelector(".deadline-chip");
    deadlineChip.classList.add(`deadline-${group}`);
    item.querySelector(".deadline-symbol").textContent = deadline.symbol;
    item.querySelector(".deadline-text").textContent = deadline.label;
    const relativeTime = item.querySelector(".relative-time");
    relativeTime.textContent = formatRelativeTime(task, group);
    if (task.due_at) relativeTime.dateTime = new Date(task.due_at).toISOString();

    const completeCheckbox = item.querySelector(".task-complete-checkbox");
    const todayCompleted = ["daily", "weekly"].includes(task.task_type)
      ? (task.completion_dates || []).includes(localDateKey(new Date()))
      : task.status === "completed";
    completeCheckbox.checked = todayCompleted;
    completeCheckbox.setAttribute("aria-label", `${todayCompleted ? "Reopen" : "Open"} ${task.title}`);

    const selectionCheckbox = item.querySelector(".record-checkbox");
    selectionCheckbox.value = String(task.id);
    selectionCheckbox.checked = selectedTaskIds.has(String(task.id));
    selectionCheckbox.setAttribute("aria-label", `Select ${task.title} for bulk actions`);
    item.querySelector(".task-overflow summary").setAttribute("aria-label", `More actions for ${task.title}`);

    const startLink = item.querySelector(".task-start");
    startLink.hidden = group !== "overdue" && group !== "today";
    const coachUrl = new URL("ai_test.html", window.location.href);
    coachUrl.searchParams.set("taskId", String(task.id));
    startLink.href = coachUrl.toString();
    return item;
  }

  function createSection(definition, sectionTasks) {
    const section = document.createElement("details");
    section.className = `deadline-section deadline-section-${definition.tone}`;
    section.dataset.section = definition.id;
    section.open = expandedSections.has(definition.id);

    const summary = document.createElement("summary");
    const title = document.createElement("span");
    title.className = "deadline-section-title";
    title.textContent = definition.title;
    const count = document.createElement("span");
    count.className = "deadline-count";
    count.textContent = String(sectionTasks.length);
    count.setAttribute("aria-label", `${sectionTasks.length} ${sectionTasks.length === 1 ? "task" : "tasks"}`);
    summary.append(title, count);

    const list = document.createElement("div");
    list.className = "deadline-task-list";
    sectionTasks.forEach((task) => list.appendChild(renderTaskCard(task, definition.id)));
    section.append(summary, list);
    section.addEventListener("toggle", () => {
      if (definition.id === "overdue") {
        if (!section.open) section.open = true;
        return;
      }
      if (section.open) expandedSections.add(definition.id);
      else expandedSections.delete(definition.id);
    });
    return section;
  }

  function updateSummary(groups) {
    const overdueCount = groups.overdue.length;
    const todayCount = groups.today.length;
    const weekCount = groups.tomorrow.length + groups["this-week"].length;
    document.getElementById("summary-overdue-count").textContent = String(overdueCount);
    document.getElementById("summary-today-count").textContent = String(todayCount);
    document.getElementById("summary-week-count").textContent = String(weekCount);
    document.querySelectorAll(".task-summary-pill").forEach((pill) => {
      const count = pill.querySelector("strong").textContent;
      pill.disabled = count === "0";
    });

    const subtitle = document.getElementById("task-subtitle");
    if (overdueCount) {
      subtitle.textContent = `You have ${overdueCount} overdue ${overdueCount === 1 ? "task" : "tasks"}. Start with the oldest.`;
    } else if (todayCount) {
      subtitle.textContent = `${todayCount} ${todayCount === 1 ? "task is" : "tasks are"} due today. You've got this.`;
    } else {
      subtitle.textContent = "You're all caught up.";
    }
  }

  function renderTasks() {
    const visibleTasks = getVisibleTasks();
    const groups = Object.fromEntries(sectionDefinitions.map(({ id }) => [id, []]));
    const now = new Date();
    visibleTasks.forEach((task) => groups[getDeadlineGroup(task, now)].push(task));
    sectionDefinitions.forEach(({ id }) => {
      groups[id] = sortTasks(groups[id]);
    });

    document.getElementById("all-task-count").textContent = String(tasks.length);
    document.getElementById("task-count").textContent =
      `${visibleTasks.length} ${visibleTasks.length === 1 ? "task" : "tasks"}`;
    updateSummary(groups);
    taskList.replaceChildren();

    if (taskLoadError && !tasks.length) {
      const errorState = document.createElement("div");
      errorState.className = "empty-state";
      const title = document.createElement("span");
      title.className = "empty-title";
      title.textContent = "Your tasks couldn't be loaded.";
      const description = document.createElement("span");
      description.className = "empty-description";
      description.textContent = taskLoadError;
      const retry = document.createElement("button");
      retry.className = "empty-action";
      retry.type = "button";
      retry.dataset.retryTasks = "";
      retry.textContent = "Try again";
      errorState.append(title, description, retry);
      taskList.appendChild(errorState);
      updateSelectionControls();
      return;
    }

    if (!visibleTasks.length) {
      emptyState.querySelector(".empty-title").textContent =
        tasks.length ? "No tasks in this view" : "Nothing due. Add your first task.";
      emptyState.querySelector(".empty-description").textContent = tasks.length
        ? "Try another filter or add a new task."
        : "Your next task can start small. Add it here when you're ready.";
      taskList.appendChild(emptyState);
    } else {
      sectionDefinitions.forEach((definition) => {
        if (groups[definition.id].length) {
          taskList.appendChild(createSection(definition, groups[definition.id]));
        }
      });
    }
    updateSelectionControls();
  }

  function updateRelativeTimes() {
    const now = new Date();
    const visibleTasks = getVisibleTasks();
    const cardsById = new Map(
      [...taskList.querySelectorAll(".task-item")].map((card) => [card.dataset.id, card])
    );
    for (const task of visibleTasks) {
      const card = cardsById.get(String(task.id));
      if (!card) continue;
      const group = getDeadlineGroup(task, now);
      if (group !== card.dataset.group) {
        renderTasks();
        return;
      }
      const relativeTime = card.querySelector(".relative-time");
      relativeTime.textContent = formatRelativeTime(task, group);
    }
  }

  function updateSelectionControls() {
    const checkboxes = [...taskList.querySelectorAll(".record-checkbox")];
    checkboxes.forEach((checkbox) => {
      checkbox.checked = selectedTaskIds.has(checkbox.value);
    });
    const visibleIds = new Set(checkboxes.map((checkbox) => checkbox.value));
    const selectedVisible = [...visibleIds].filter((id) => selectedTaskIds.has(id)).length;
    document.querySelector(".selection-count").textContent = `${selectedTaskIds.size} selected`;
    document.querySelector(".bulk-delete").disabled = selectedTaskIds.size === 0;
    const selectAll = document.getElementById("select-all-tasks");
    selectAll.disabled = checkboxes.length === 0;
    selectAll.checked = checkboxes.length > 0 && selectedVisible === checkboxes.length;
    selectAll.indeterminate = selectedVisible > 0 && selectedVisible < checkboxes.length;
  }

  async function loadTasks() {
    try {
      tasks = await fetchTasks();
      tasks = tasks.map((task) => ({
        ...task,
        task_type: task.task_type === "weekly_routine"
          ? "weekly"
          : task.task_type === "objective"
            ? "progressive"
            : task.task_type || "one_time",
      }));
      taskLoadError = "";
      renderTasks();
      return true;
    } catch (error) {
      taskLoadError = error.message;
      renderTasks();
      showNotice(`Could not load tasks: ${error.message}`, true);
      return false;
    }
  }

  function getCurrentWeekDates() {
    const today = new Date();
    const sunday = new Date(today);
    sunday.setDate(today.getDate() - today.getDay());
    return Array.from({ length: 7 }, (_, index) => {
      const date = new Date(sunday);
      date.setDate(sunday.getDate() + index);
      return date;
    });
  }

  function renderWeekdayPicker() {
    const names = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
    const container = document.getElementById("weekday-buttons");
    container.replaceChildren();
    getCurrentWeekDates().forEach((date, index) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "weekday-button";
      button.classList.toggle("is-selected", selectedWeekdays.includes(index));
      button.innerHTML = `<span>${names[index]}</span><strong>${date.getDate()}</strong>`;
      button.setAttribute("aria-pressed", String(selectedWeekdays.includes(index)));
      button.addEventListener("click", () => {
        selectedWeekdays = selectedWeekdays.includes(index)
          ? selectedWeekdays.filter((day) => day !== index)
          : [...selectedWeekdays, index];
        renderWeekdayPicker();
        validateTaskForm();
      });
      container.appendChild(button);
    });
  }

  function renderFormSteps() {
    const list = document.getElementById("task-step-list");
    list.replaceChildren();
    formSteps.forEach((step, index) => {
      const row = document.createElement("div");
      row.className = "step-row";
      row.innerHTML = `<span>${index + 1}</span><input type="text" maxlength="200" value=""><button type="button" data-step-up aria-label="Move step up">↑</button><button type="button" data-step-down aria-label="Move step down">↓</button>`;
      const input = row.querySelector("input");
      input.value = step.text;
      input.addEventListener("input", () => { formSteps[index].text = input.value; validateTaskForm(); });
      row.querySelector("[data-step-up]").addEventListener("click", () => {
        if (index === 0) return;
        [formSteps[index - 1], formSteps[index]] = [formSteps[index], formSteps[index - 1]];
        renderFormSteps();
      });
      row.querySelector("[data-step-down]").addEventListener("click", () => {
        if (index === formSteps.length - 1) return;
        [formSteps[index + 1], formSteps[index]] = [formSteps[index], formSteps[index + 1]];
        renderFormSteps();
      });
      list.appendChild(row);
    });
  }

  function updateTaskTypeFields() {
    const type = document.getElementById("task-type").value;
    document.getElementById("weekly-picker").hidden = type !== "weekly";
    document.getElementById("start-date-field").hidden = !["daily", "weekly"].includes(type);
    document.getElementById("end-date-field").hidden = !["daily", "weekly"].includes(type);
    document.getElementById("optional-time-field").hidden = !["daily", "weekly"].includes(type);
    document.getElementById("due-date-field").hidden = type !== "one_time";
    document.getElementById("estimate-field").hidden = type !== "one_time";
    document.getElementById("progressive-fields").hidden = type !== "progressive";
    document.getElementById("priority-field").hidden = type === "progressive";
    document.getElementById("description-field").hidden = type === "progressive";
    document.getElementById("task-title-label").innerHTML =
      type === "progressive"
        ? 'Goal name <span class="required-mark" aria-hidden="true">*</span>'
        : 'Task name <span class="required-mark" aria-hidden="true">*</span>';
    document.getElementById("task-title").placeholder =
      type === "progressive" ? "e.g. Save for a new laptop" : "e.g. Review biology notes";
    validateTaskForm();
  }

  function validateTaskForm() {
    const type = document.getElementById("task-type").value;
    const title = document.getElementById("task-title").value.trim();
    let valid = title.length > 0;
    let error = "";
    if (type === "weekly" && selectedWeekdays.length === 0) {
      valid = false;
      error = "Pick at least one day";
    }
    if ((type === "daily" || type === "weekly") && !document.getElementById("task-start-date").value) {
      valid = false;
      if (!error) error = "Choose a start date";
    }
    if (type === "progressive") {
      const target = Number(document.getElementById("goal-target").value);
      if (!Number.isFinite(target) || target <= 0) {
        valid = false;
        if (!error) error = "Enter a target amount greater than 0";
      }
    }
    document.getElementById("save-task-button").disabled = !valid;
    const errorElement = document.getElementById("form-error");
    errorElement.textContent = error;
    errorElement.hidden = !error;
    const weeklyError = document.getElementById("weekly-error");
    weeklyError.hidden = type !== "weekly" || selectedWeekdays.length > 0;
  }

  function updateGoalHint() {
    const target = Number(document.getElementById("goal-target").value);
    const days = Number(document.getElementById("goal-days").value);
    const unitSelect = document.getElementById("goal-unit");
    const unit = unitSelect.value === "custom"
      ? document.getElementById("goal-custom-unit").value.trim()
      : unitSelect.value;
    const hint = document.getElementById("goal-hint");
    if (target > 0 && days > 0) {
      const prefix = unit === "₱" ? "₱" : "";
      const perDay = target / days;
      hint.textContent = `You need ${prefix}${perDay.toFixed(unit === "₱" ? 2 : 1)}${unit === "₱" ? "" : ` ${unit}`} per day to reach ${prefix}${target.toLocaleString(undefined, { maximumFractionDigits: 2 })}${unit === "₱" ? "" : ` ${unit}`} in ${days} days.`;
    } else {
      hint.textContent = "Set a target and deadline.";
    }
  }

  function resetTaskForm() {
    stopVoiceRecording();
    taskForm.reset();
    editingTaskId = null;
    aiInteractionId = null;
    document.getElementById("dialog-title").textContent = "Create a task";
    saveButton.innerHTML = 'Add task <span aria-hidden="true">→</span>';
    document.getElementById("cancel-task-edit").hidden = true;
    aiField.hidden = true;
    manualFields.hidden = false;
    saveButton.hidden = false;
    aiPrompt.value = "";
    aiMessages.replaceChildren();
    appendAiMessage("Tell me what you need to do. I’ll ask for more detail if I need it, or save the task for you.", "assistant");
    selectedWeekdays = [];
    formSteps = [];
    document.getElementById("task-type").value = "one_time";
    renderWeekdayPicker();
    renderFormSteps();
    updateTaskTypeFields();
    validateTaskForm();
  }

  function appendAiMessage(text, kind) {
    const message = document.createElement("p");
    message.className = `task-ai-message ${kind}`;
    message.textContent = text;
    aiMessages.appendChild(message);
    aiMessages.scrollTop = aiMessages.scrollHeight;
    return message;
  }

  function setTaskDetailStatus(element, message, isError = false) {
    element.textContent = message;
    element.classList.toggle("is-error", isError);
  }

  let attachedStudyFile = null;

  function appendTaskChatMessage(text, kind) {
    const message = document.createElement("p");
    message.className = `task-chat-message ${kind}`;
    message.textContent = text;
    document.getElementById("task-detail-chat-messages").appendChild(message);
    const messages = document.getElementById("task-detail-chat-messages");
    messages.scrollTop = messages.scrollHeight;
    return message;
  }

  function renderQuizList(parent, quizItems) {
    if (!Array.isArray(quizItems) || !quizItems.length) return;
    quizItems.forEach((item, index) => {
      const qBlock = document.createElement("div");
      qBlock.className = "ai-quiz-item";

      const qTitle = document.createElement("strong");
      qTitle.textContent = `Q${index + 1}: ${item.question}`;
      qBlock.appendChild(qTitle);

      const optsWrap = document.createElement("div");
      optsWrap.className = "ai-quiz-options";

      const expEl = document.createElement("p");
      expEl.className = "ai-quiz-exp";
      expEl.hidden = true;
      expEl.textContent = item.explanation || "";

      (item.options || []).forEach((option) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "ai-quiz-opt";
        btn.textContent = option;
        btn.addEventListener("click", () => {
          optsWrap.querySelectorAll("button").forEach((b) => {
            b.classList.remove("is-correct", "is-wrong");
            if (b.textContent === item.correctAnswer) {
              b.classList.add("is-correct");
            }
          });
          if (option !== item.correctAnswer) {
            btn.classList.add("is-wrong");
          }
          expEl.hidden = false;
        });
        optsWrap.appendChild(btn);
      });

      qBlock.appendChild(optsWrap);
      qBlock.appendChild(expEl);
      parent.appendChild(qBlock);
    });
  }

  function appendTaskChatEntry(entry) {
    const container = document.getElementById("task-detail-chat-messages");
    if (!entry.kind || entry.kind === "chat" || !entry.data) {
      return appendTaskChatMessage(entry.text || "", entry.role === "assistant" ? "assistant" : "user");
    }

    const wrapper = document.createElement("div");
    wrapper.className = `task-chat-message ${entry.role === "assistant" ? "assistant" : "user"}`;

    const card = document.createElement("div");
    card.className = "ai-rich-card";

    if (entry.kind === "educ" && entry.data) {
      const title = document.createElement("h4");
      title.textContent = "📚 Study Plan (Educ Tutor)";
      const p1 = document.createElement("p");
      p1.innerHTML = `<strong>Start Here:</strong> `;
      p1.appendChild(document.createTextNode(entry.data.lessonSuggestion || ""));
      const p2 = document.createElement("p");
      p2.innerHTML = `<strong>Priority Topic:</strong> `;
      p2.appendChild(document.createTextNode(entry.data.topicSuggestion || ""));
      const p3 = document.createElement("p");
      p3.innerHTML = `<strong>Strategy:</strong> `;
      p3.appendChild(document.createTextNode(entry.data.additionalRecommendation || ""));
      card.append(title, p1, p2, p3);
    } else if (entry.kind === "review" && entry.data) {
      const title = document.createElement("h4");
      title.textContent = `📖 Study Reviewer${entry.fileName ? ` (${entry.fileName})` : ""}`;
      const sum = document.createElement("p");
      sum.textContent = entry.data.summary || "";
      card.append(title, sum);

      if (Array.isArray(entry.data.importantPoints) && entry.data.importantPoints.length) {
        const ptLabel = document.createElement("strong");
        ptLabel.textContent = "Key Takeaways:";
        const ul = document.createElement("ul");
        entry.data.importantPoints.forEach((pt) => {
          const li = document.createElement("li");
          li.textContent = pt;
          ul.appendChild(li);
        });
        card.append(ptLabel, ul);
      }

      if (Array.isArray(entry.data.practiceQuiz) && entry.data.practiceQuiz.length) {
        const quizBox = document.createElement("div");
        if (entry.quizPref === "summary") {
          const revealBtn = document.createElement("button");
          revealBtn.type = "button";
          revealBtn.className = "ai-tool-btn";
          revealBtn.textContent = `📝 Show ${entry.data.practiceQuiz.length} Practice Quiz Questions`;
          const innerQuiz = document.createElement("div");
          innerQuiz.hidden = true;
          renderQuizList(innerQuiz, entry.data.practiceQuiz);
          revealBtn.addEventListener("click", () => {
            innerQuiz.hidden = !innerQuiz.hidden;
            revealBtn.textContent = innerQuiz.hidden
              ? `📝 Show ${entry.data.practiceQuiz.length} Practice Quiz Questions`
              : "Hide Practice Quiz";
          });
          quizBox.append(revealBtn, innerQuiz);
        } else {
          renderQuizList(quizBox, entry.data.practiceQuiz);
        }
        card.appendChild(quizBox);
      }
    } else if (entry.kind === "saving" && entry.data) {
      const title = document.createElement("h4");
      title.textContent = "💰 Savings Advisor";
      const guide = document.createElement("p");
      guide.textContent = entry.data.saveGuide || "";
      card.append(title, guide);
    } else if (entry.kind === "schedule" && entry.data) {
      const title = document.createElement("h4");
      title.textContent = "📅 Recommended Schedule";
      const recDate = document.createElement("p");
      recDate.innerHTML = `<strong>Suggested Date:</strong> `;
      recDate.appendChild(document.createTextNode(entry.data.recommendedDate || ""));
      const reason = document.createElement("p");
      reason.textContent = entry.data.reason || "";
      card.append(title, recDate, reason);

      if (entry.data.recommendedDate && activeTask) {
        const dateMatch = String(entry.data.recommendedDate).match(/^\d{4}-\d{2}-\d{2}/);
        if (dateMatch) {
          const applyBtn = document.createElement("button");
          applyBtn.type = "button";
          applyBtn.className = "ai-tool-btn";
          applyBtn.textContent = `Apply ${dateMatch[0]} to task`;
          applyBtn.addEventListener("click", async () => {
            applyBtn.disabled = true;
            try {
              await updateTask(activeTask.id, { scheduledDate: dateMatch[0] });
              await loadTasks();
              activeTask = tasks.find((t) => String(t.id) === String(activeTask.id)) || activeTask;
              applyBtn.textContent = `✓ Scheduled for ${dateMatch[0]}`;
              showNotice(`Task scheduled for ${dateMatch[0]}.`);
            } catch (err) {
              applyBtn.disabled = false;
              setTaskDetailStatus(document.getElementById("task-detail-chat-status"), err.message, true);
            }
          });
          card.appendChild(applyBtn);
        }
      }
    } else if (entry.kind === "task" && entry.data) {
      const title = document.createElement("h4");
      title.textContent = "💡 Task Starting Guide";
      const p = document.createElement("p");
      p.textContent = entry.data.response || "";
      card.append(title, p);
    }

    wrapper.appendChild(card);
    container.appendChild(wrapper);
    container.scrollTop = container.scrollHeight;
    return wrapper;
  }

  async function persistTaskChatEntries(task, newEntries) {
    const updatedChat = [...(Array.isArray(task.ai_chat) ? task.ai_chat : []), ...newEntries];
    await updateTask(task.id, { aiChat: updatedChat });
    task.ai_chat = updatedChat;
    const match = tasks.find((item) => String(item.id) === String(task.id));
    if (match) match.ai_chat = updatedChat;
  }

  async function loadTaskJournalEntries(task) {
    const list = document.getElementById("task-journal-list");
    const status = document.getElementById("task-journal-status");
    list.replaceChildren();
    setTaskDetailStatus(status, "Loading journal entries…");
    try {
      const entries = await fetchJournals("newest", task.id);
      if (activeTask?.id !== task.id) return false;
      list.replaceChildren();
      if (!entries.length) {
        const empty = document.createElement("p");
        empty.className = "task-journal-empty";
        empty.textContent = "No journal entries for this task yet.";
        list.appendChild(empty);
      } else {
        entries.forEach((entry) => {
          const article = document.createElement("article");
          article.className = "task-journal-entry";
          const heading = document.createElement("h4");
          heading.textContent = entry.title || "Task reflection";
          const date = document.createElement("time");
          date.dateTime = entry.entry_date || "";
          const entryDate = entry.entry_date ? new Date(`${entry.entry_date}T12:00:00`) : null;
          date.textContent = entryDate && !Number.isNaN(entryDate.getTime())
            ? new Intl.DateTimeFormat(undefined, {
                month: "short",
                day: "numeric",
                year: "numeric",
              }).format(entryDate)
            : entry.entry_date || "";
          const content = document.createElement("p");
          content.textContent = entry.content;

          let aiBox = null;
          if (entry.ai_reflection) {
            aiBox = document.createElement("div");
            aiBox.className = "journal-ai-box";
            const aiLabel = document.createElement("strong");
            aiLabel.textContent = "AI Reflection Coach";
            const aiText = document.createElement("p");
            aiText.textContent = entry.ai_reflection;
            aiBox.append(aiLabel, aiText);
          }

          const actions = document.createElement("div");
          if (!entry.ai_reflection) {
            const reflectBtn = document.createElement("button");
            reflectBtn.type = "button";
            reflectBtn.textContent = "Reflect with AI";
            reflectBtn.addEventListener("click", async () => {
              reflectBtn.disabled = true;
              reflectBtn.textContent = "Reflecting…";
              try {
                const aiRes = await fetchJournalAI(entry.content);
                await updateJournal(entry.id, { aiReflection: aiRes.response });
                await loadTaskJournalEntries(task);
              } catch (err) {
                setTaskDetailStatus(status, `AI reflection failed: ${err.message}`, true);
                reflectBtn.disabled = false;
                reflectBtn.textContent = "Reflect with AI";
              }
            });
            actions.appendChild(reflectBtn);
          }

          const edit = document.createElement("button");
          edit.type = "button";
          edit.textContent = "Edit";
          edit.addEventListener("click", async () => {
            const updated = window.prompt("Edit journal entry", entry.content);
            if (updated === null || !updated.trim()) return;
            await updateJournal(entry.id, { content: updated.trim() });
            await loadTaskJournalEntries(task);
          });
          const remove = document.createElement("button");
          remove.type = "button";
          remove.textContent = "Delete";
          remove.addEventListener("click", async () => {
            if (!window.confirm("Delete this journal entry?")) return;
            await deleteJournal(entry.id);
            await loadTaskJournalEntries(task);
          });
          actions.append(edit, remove);
          article.append(heading, date, content);
          if (aiBox) article.appendChild(aiBox);
          article.appendChild(actions);
          list.appendChild(article);
        });
      }
      setTaskDetailStatus(status, "");
      return true;
    } catch (error) {
      if (activeTask?.id !== task.id) return false;
      list.replaceChildren();
      setTaskDetailStatus(status, `Could not load journal entries: ${error.message}`, true);
      return false;
    }
  }

  function renderDetailSteps(task) {
    const container = document.getElementById("task-detail-steps");
    container.replaceChildren();
    const steps = task.subtasks || [];
    if (!steps.length) {
      const empty = document.createElement("p");
      empty.textContent = "No steps added.";
      container.appendChild(empty);
      return;
    }
    steps.forEach((step) => {
      const label = document.createElement("label");
      label.className = "detail-step";
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.checked = Boolean(step.isCompleted);
      checkbox.addEventListener("change", async () => {
        try {
          await toggleSubtask(step.id, checkbox.checked);
          await loadTasks();
          activeTask = tasks.find((item) => String(item.id) === String(task.id)) || task;
        } catch (error) {
          checkbox.checked = !checkbox.checked;
          showNotice(`Could not update step: ${error.message}`, true);
        }
      });
      const text = document.createElement("span");
      text.textContent = step.title;
      label.append(checkbox, text);
      container.appendChild(label);
    });
  }

  function formatMoney(unit, amount) {
    const value = Number(amount || 0);
    return unit === "₱"
      ? `₱${value.toFixed(2)}`
      : `${value.toFixed(2)} ${unit || ""}`.trim();
  }

  function renderProgressiveDetail(task) {
    const panel = document.getElementById("progressive-detail");
    panel.hidden = task.task_type !== "progressive";
    if (task.task_type !== "progressive") return;
    const unit = task.progress_unit || "₱";
    const target = Number(task.target_progress || 0);
    const entries = Array.isArray(task.progress_entries) ? task.progress_entries : [];
    const current = entries.reduce((sum, entry) => sum + Number(entry.amount || 0), 0);
    const percent = target > 0 ? Math.min(100, (current / target) * 100) : 0;
    document.getElementById("goal-progress-percent").textContent = `${Math.round(percent)}%`;
    document.getElementById("goal-progress-current").textContent =
      `${formatMoney(unit, current)} / ${formatMoney(unit, target)}`;
    const fill = document.getElementById("goal-progress-fill");
    fill.style.width = `${percent}%`;
    document.getElementById("goal-progress-track").setAttribute("aria-valuenow", String(Math.round(percent)));
    const deadline = task.end_date ? new Date(`${task.end_date}T23:59:59`) : null;
    const daysLeft = deadline ? Math.max(0, Math.ceil((deadline - new Date()) / 86400000)) : 0;
    const remaining = Math.max(0, target - current);
    const suggested = daysLeft > 0 ? remaining / daysLeft : 0;
    document.getElementById("goal-progress-summary").textContent =
      `${deadline && daysLeft === 0 && remaining > 0
        ? `Deadline passed. You have ${formatMoney(unit, remaining)} left.`
        : `Remaining: ${formatMoney(unit, remaining)} · ${daysLeft} days left · Suggested today: ${formatMoney(unit, suggested)}`}`;
    const history = document.getElementById("goal-history-list");
    history.replaceChildren();
    [...entries].reverse().forEach((entry) => {
      const row = document.createElement("div");
      row.className = "goal-history-item";
      row.innerHTML = `<span></span><strong></strong><button type="button">Delete</button>`;
      row.firstElementChild.textContent = entry.date || "";
      row.querySelector("strong").textContent = formatMoney(unit, entry.amount);
      row.querySelector("button").addEventListener("click", () => deleteProgressEntry(task, entry.id));
      history.appendChild(row);
    });
  }

  async function deleteProgressEntry(task, entryId) {
    const entries = (task.progress_entries || []).filter((entry) => String(entry.id) !== String(entryId));
    await updateTask(task.id, { currentProgress: entries.reduce((sum, entry) => sum + Number(entry.amount), 0), progressEntries: entries });
    await loadTasks();
    activeTask = tasks.find((item) => String(item.id) === String(task.id));
    renderProgressiveDetail(activeTask);
  }

  function getTaskAiCategory(task) {
    const cat = (task?.category_name || "").toLowerCase();
    if (cat.includes("educ") || cat.includes("academ") || cat.includes("school") || cat.includes("study")) {
      return "educ";
    }
    if (task?.task_type === "progressive" || cat.includes("saving") || cat.includes("financ") || cat.includes("budget")) {
      return "saving";
    }
    return "task";
  }

  function switchTaskDetailTab(tabName) {
    document.querySelectorAll("[data-detail-tab]").forEach((tab) => {
      tab.setAttribute("aria-selected", String(tab.dataset.detailTab === tabName));
    });
    document.querySelectorAll("[data-detail-panel]").forEach((panel) => {
      panel.hidden = panel.dataset.detailPanel !== tabName;
    });
  }

  function configureAiLauncher(task) {
    const mode = getTaskAiCategory(task);
    const savedChat = Array.isArray(task.ai_chat) ? task.ai_chat : [];
    const hasSavedEduc = savedChat.some((m) => m.kind === "educ");
    const hasSavedSaving = savedChat.some((m) => m.kind === "saving");
    const hasSavedTask = savedChat.some((m) => m.kind === "task" || m.role === "assistant");

    const titleEl = document.getElementById("ai-launcher-title");
    const descEl = document.getElementById("ai-launcher-desc");
    const studyBar = document.getElementById("ai-study-bar");
    const btn = document.getElementById("ai-primary-action-btn");
    const coachBtn = document.getElementById("ai-open-coach-btn");
    const chatForm = document.getElementById("task-detail-chat-form");
    const chatTab = document.getElementById("task-detail-chat-tab");
    const chatHeading = document.querySelector("[data-detail-panel='chat'] h3");
    const chatHint = document.querySelector("[data-detail-panel='chat'] .task-ai-hint");

    if (chatForm) chatForm.hidden = true;
    if (chatTab) chatTab.textContent = "AI Guide";

    if (mode === "educ") {
      titleEl.textContent = "📚 Study Plan & Reviewer";
      descEl.textContent = "Get a quick Study Plan here, or attach a file to review & chat inside AI Coach.";
      studyBar.hidden = false;
      if (chatHeading) chatHeading.textContent = "Saved Study Plan";
      if (chatHint) chatHint.textContent = "Your saved study plan for this task. For file reviews and ongoing tutor chat, use AI Coach.";
      btn.hidden = Boolean(attachedStudyFile);
      btn.textContent = hasSavedEduc ? "📚 View Saved Study Plan" : "📚 Get Study Plan";

      if (coachBtn) {
        coachBtn.hidden = false;
        if (attachedStudyFile) {
          coachBtn.textContent = "📖 Review File in AI Coach →";
          coachBtn.href = `ai_test.html?taskId=${encodeURIComponent(task.id)}`;
        } else if (task._savedCoachConvId) {
          coachBtn.textContent = "💬 Continue Review in AI Coach →";
          coachBtn.href = `ai_test.html?conversationId=${encodeURIComponent(task._savedCoachConvId)}`;
        } else {
          coachBtn.textContent = "💬 Open in AI Coach →";
          coachBtn.href = `ai_test.html?taskId=${encodeURIComponent(task.id)}`;
        }
      }
    } else if (mode === "saving") {
      titleEl.textContent = "💰 Savings Advisor";
      descEl.textContent = "Get daily or weekly saving recommendations tailored to reach this goal.";
      studyBar.hidden = true;
      btn.hidden = false;
      if (coachBtn) coachBtn.hidden = true;
      if (chatHeading) chatHeading.textContent = "Saved Savings Advice";
      if (chatHint) chatHint.textContent = "This one-time guide is saved with your task so you don't need to re-generate it.";
      btn.textContent = hasSavedSaving ? "💰 View Saved Savings Advice" : "💰 Get Savings Advice";
    } else {
      titleEl.textContent = "💡 AI Task Guide";
      descEl.textContent = "Get practical steps on how to start and finish this task.";
      studyBar.hidden = true;
      btn.hidden = false;
      if (coachBtn) coachBtn.hidden = true;
      if (chatHeading) chatHeading.textContent = "Saved Task Guide";
      if (chatHint) chatHint.textContent = "This one-time guide is saved with your task so you don't need to re-generate it.";
      btn.textContent = hasSavedTask ? "💡 View Saved Task Guide" : "💡 Get AI Task Guide";
    }
  }

  function clearAttachedStudyFile() {
    attachedStudyFile = null;
    const fileInput = document.getElementById("ai-study-file");
    if (fileInput) fileInput.value = "";
    const chip = document.getElementById("ai-file-chip");
    if (chip) chip.hidden = true;
    const modeBox = document.getElementById("ai-review-mode");
    if (modeBox) modeBox.hidden = true;
    if (activeTask) configureAiLauncher(activeTask);
  }

  function openTaskDetails(task) {
    activeTask = task;
    const savedChat = Array.isArray(task.ai_chat) ? task.ai_chat : [];
    const lastWithInteraction = [...savedChat].reverse().find((m) => m.interactionId);
    taskChatInteractionId = lastWithInteraction?.interactionId || null;
    taskChatSession += 1;
    clearAttachedStudyFile();
    document.getElementById("task-detail-title").textContent = task.title;
    document.getElementById("task-detail-description").textContent =
      task.description?.trim() || "No description added.";
    document.getElementById("task-detail-deadline").textContent = formatTaskDetailDeadline(task);
    document.getElementById("task-journal-content").value = "";
    document.getElementById("task-detail-chat-input").value = "";
    document.getElementById("task-detail-chat-messages").replaceChildren();
    if (savedChat.length) {
      savedChat.forEach((message) => appendTaskChatEntry(message));
    }
    const chatTab = document.getElementById("task-detail-chat-tab");
    if (chatTab) chatTab.hidden = true;
    switchTaskDetailTab("details");
    configureAiLauncher(task);

    if (getTaskAiCategory(task) === "educ" && typeof fetchAiConversations === "function") {
      fetchAiConversations(task.id)
        .then((convs) => {
          if (activeTask?.id !== task.id) return;
          task._savedCoachConvId = convs.length ? convs[0].id : null;
          configureAiLauncher(task);
        })
        .catch(() => {});
    }
    document.getElementById("task-detail-meta").textContent =
      `${task.category_name || "No category"} · ${task.task_type === "progressive" ? "Goal" : task.task_type.replace("_", " ")}`;
    const schedule = document.getElementById("task-detail-deadline");
    if (task.task_type === "weekly") {
      const names = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
      schedule.textContent = `Repeats ${task.repeat_days?.map((day) => names[day]).join(", ") || "—"} · ${task.start_date ? `From ${task.start_date}` : ""}${task.end_date ? ` until ${task.end_date}` : ""}`;
    } else if (task.task_type === "daily") {
      schedule.textContent = `Repeats daily · ${task.start_date ? `From ${task.start_date}` : ""}${task.end_date ? ` until ${task.end_date}` : " forever"}`;
    } else {
      schedule.textContent = formatTaskDetailDeadline(task);
    }
    renderDetailSteps(task);
    renderProgressiveDetail(task);
    setTaskDetailStatus(document.getElementById("task-detail-status"), "");
    setTaskDetailStatus(document.getElementById("task-detail-chat-status"), "");
    const finishButton = document.getElementById("task-finish-task");
    const todayCompleted = ["daily", "weekly"].includes(task.task_type)
      ? (task.completion_dates || []).includes(localDateKey(new Date()))
      : task.status === "completed";
    finishButton.disabled = false;
    finishButton.textContent = todayCompleted ? "Reopen task" : "Finish task";
    taskDetailDialog.showModal();
    loadTaskJournalEntries(task);
  }

  async function showAiResult(result, pending) {
    aiInteractionId = result.interactionId || aiInteractionId;
    pending.textContent = getTaskAssistantResponse(result);
    if (result.taskCreated && result.task) {
      pending.textContent += `${pending.textContent ? "\n\n" : ""}Saved to your account: ${result.task.title}`;
      const loaded = await loadTasks();
      showNotice(
        loaded
          ? `AI created and saved "${result.task.title}" to your account.`
          : `AI saved "${result.task.title}", but the task list could not be refreshed.`,
        !loaded
      );
    }
  }

  function toLocalDateTime(value) {
    if (!value) return "";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
    return localDate.toISOString().slice(0, 16);
  }

  function editTask(taskId) {
    const task = tasks.find((item) => String(item.id) === String(taskId));
    if (!task) return;
    resetTaskForm();
    editingTaskId = task.id;
    document.getElementById("dialog-title").textContent = "Edit task";
    saveButton.innerHTML = 'Save changes <span aria-hidden="true">→</span>';
    document.getElementById("cancel-task-edit").hidden = false;
    document.getElementById("task-title").value = task.title || "";
    document.getElementById("task-description").value = task.description || "";
    categorySelect.value = task.category_id ? String(task.category_id) : "";
    document.getElementById("task-type").value = task.task_type || "one_time";
    document.getElementById("task-priority").value = task.priority || "medium";
    document.getElementById("task-due").value = toLocalDateTime(task.due_at);
    document.getElementById("task-start-date").value = task.start_date || task.scheduled_date || "";
    document.getElementById("task-end-date").value = task.end_date || "";
    document.getElementById("task-time").value = task.due_at
      ? new Date(task.due_at).toTimeString().slice(0, 5)
      : "";
    document.getElementById("task-reminder").value =
      task.reminder_minutes === 0 ? "at_time" : String(task.reminder_minutes || 0);
    document.getElementById("task-estimate").value = task.estimated_minutes || "";
    selectedWeekdays = Array.isArray(task.repeat_days) ? task.repeat_days : [];
    formSteps = (task.subtasks || []).map((subtask) => ({ id: subtask.id, text: subtask.title, done: subtask.isCompleted }));
    renderWeekdayPicker();
    renderFormSteps();
    document.getElementById("goal-target").value = task.target_progress || "";
    document.getElementById("goal-deadline").value = task.end_date || "";
    if (["₱", "hours", "pages", "km"].includes(task.progress_unit)) {
      document.getElementById("goal-unit").value = task.progress_unit;
    } else if (task.progress_unit) {
      document.getElementById("goal-unit").value = "custom";
      document.getElementById("goal-custom-unit").value = task.progress_unit;
      document.getElementById("goal-custom-unit").hidden = false;
    }
    updateTaskTypeFields();
    taskDialog.showModal();
  }

  function formPayload() {
    const type = document.getElementById("task-type").value;
    const dueAt = document.getElementById("task-due").value;
    const time = document.getElementById("task-time").value;
    let dueAtValue = dueAt ? new Date(dueAt).toISOString() : null;
    if (!dueAtValue && ["daily", "weekly"].includes(type) &&
        document.getElementById("task-start-date").value && time) {
      dueAtValue = new Date(`${document.getElementById("task-start-date").value}T${time}`).toISOString();
    }
    const reminderValue = document.getElementById("task-reminder").value;
    const reminderMinutes = reminderValue === "at_time" ? 0 : (Number(reminderValue) || null);
    const unitSelect = document.getElementById("goal-unit");
    const unit = unitSelect.value === "custom"
      ? document.getElementById("goal-custom-unit").value.trim()
      : unitSelect.value;
    document.getElementById("task-subtasks").value = formSteps.map((step) => step.text).filter(Boolean).join("\n");
    return {
      title: document.getElementById("task-title").value.trim(),
      description: document.getElementById("task-description").value,
      categoryId: categorySelect.value || null,
      taskType: type,
      priority: document.getElementById("task-priority").value,
      difficulty: "moderate",
      scheduledDate: type === "one_time" && dueAtValue
        ? document.getElementById("task-due").value.slice(0, 10)
        : null,
      dueAt: dueAtValue,
      estimatedMinutes: document.getElementById("task-estimate").value || null,
      startDate: ["daily", "weekly"].includes(type) ? document.getElementById("task-start-date").value : null,
      endDate: ["daily", "weekly", "progressive"].includes(type)
        ? (type === "progressive" ? document.getElementById("goal-deadline").value : document.getElementById("task-end-date").value) || null
        : null,
      repeatDays: type === "weekly" ? selectedWeekdays : null,
      reminderMinutes,
      targetProgress: type === "progressive" ? Number(document.getElementById("goal-target").value) : null,
      progressUnit: type === "progressive" ? (unit || "₱") : null,
      subtasks: formSteps.map((step) => step.text).map((text) => text.trim()).filter(Boolean),
    };
  }

  taskForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!taskForm.reportValidity()) return;
    const wasEditing = Boolean(editingTaskId);
    saveButton.disabled = true;
    showNotice(wasEditing ? "Saving task changes…" : "Saving task to your account…");
    try {
      const payload = formPayload();
      if (editingTaskId) await updateTask(editingTaskId, payload);
      else await createTask(payload);
      taskDialog.close();
      resetTaskForm();
      const loaded = await loadTasks();
      if (loaded) showNotice(wasEditing ? "Task updated." : "Task saved to your account.");
    } catch (error) {
      showNotice(`Could not save task: ${error.message}`, true);
    } finally {
      saveButton.disabled = false;
    }
  });

  document.getElementById("generate-task-with-ai").addEventListener("click", async () => {
    const userInput = aiPrompt.value.trim();
    if (!userInput) {
      appendAiMessage("Add a few details about what you need to do before sending.", "assistant");
      return;
    }
    const button = document.getElementById("generate-task-with-ai");
    button.disabled = true;
    appendAiMessage(userInput, "user");
    aiPrompt.value = "";
    const pending = appendAiMessage("Thinking…", "assistant");
    try {
      await showAiResult(await chatTaskAssistant(userInput, aiInteractionId, true), pending);
    } catch (error) {
      pending.textContent = `The AI assistant couldn't respond: ${error.message}`;
    } finally {
      button.disabled = false;
    }
  });

  aiPrompt.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      document.getElementById("generate-task-with-ai").click();
    }
  });

  stopVoiceRecording = connectTaskVoiceRecorder(
    document.getElementById("record-task-audio"),
    async (recording) => {
      appendAiMessage("🎙 Voice request", "user");
      const pending = appendAiMessage("Listening and planning…", "assistant");
      await showAiResult(await voiceTaskAssistant(recording, aiInteractionId), pending);
    },
    (error) => appendAiMessage(`Microphone input failed: ${error.message}`, "assistant")
  );

  document.getElementById("task-type").addEventListener("change", updateTaskTypeFields);
  ["task-title", "task-start-date", "task-end-date", "goal-target", "goal-days", "goal-deadline"].forEach((id) => {
    document.getElementById(id)?.addEventListener("input", validateTaskForm);
  });
  document.getElementById("goal-unit").addEventListener("change", (event) => {
    document.getElementById("goal-custom-unit").hidden = event.target.value !== "custom";
    updateGoalHint();
  });
  document.getElementById("goal-target").addEventListener("input", updateGoalHint);
  document.getElementById("goal-days").addEventListener("input", () => {
    const days = Number(document.getElementById("goal-days").value);
    if (days > 0) {
      const date = new Date();
      date.setDate(date.getDate() + days);
      document.getElementById("goal-deadline").value = localDateKey(date);
    }
    updateGoalHint();
  });
  document.getElementById("goal-deadline").addEventListener("input", () => {
    const deadline = new Date(`${document.getElementById("goal-deadline").value}T12:00:00`);
    if (!Number.isNaN(deadline.getTime())) {
      document.getElementById("goal-days").value = Math.max(1, Math.ceil((deadline - new Date()) / 86400000));
    }
    updateGoalHint();
  });
  document.getElementById("add-task-step").addEventListener("click", () => {
    const input = document.getElementById("task-step-input");
    const text = input.value.trim();
    if (!text) return;
    formSteps.push({ text, done: false });
    input.value = "";
    renderFormSteps();
  });
  document.getElementById("task-step-input").addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      document.getElementById("add-task-step").click();
    }
  });
  document.getElementById("show-new-category").addEventListener("click", () => {
    const inline = document.getElementById("inline-category");
    inline.hidden = false;
    document.getElementById("new-category-name").focus();
  });
  document.getElementById("create-category-inline").addEventListener("click", async () => {
    const input = document.getElementById("new-category-name");
    const name = input.value.trim();
    if (!name) return;
    try {
      const category = await createCategory({ name });
      categories = await fetchCategories();
      setTaskCategoryOptions();
      categorySelect.value = String(category.id);
      input.value = "";
      document.getElementById("inline-category").hidden = true;
    } catch (error) {
      showNotice(`Could not create category: ${error.message}`, true);
    }
  });
  document.getElementById("cancel-task-edit").addEventListener("click", resetTaskForm);
  taskDialog.addEventListener("close", resetTaskForm);
  createMenuToggle.addEventListener("click", () => {
    const willOpen = createMenu.hidden;
    createMenu.hidden = !willOpen;
    createMenuToggle.setAttribute("aria-expanded", String(willOpen));
  });
  createMenu.addEventListener("click", (event) => {
    const choice = event.target.closest("[data-create-mode]");
    if (!choice) return;
    createMenu.hidden = true;
    createMenuToggle.setAttribute("aria-expanded", "false");
    resetTaskForm();
    const useAi = choice.dataset.createMode === "ai";
    aiField.hidden = !useAi;
    manualFields.hidden = useAi;
    saveButton.hidden = useAi;
    taskDialog.showModal();
    (useAi ? aiPrompt : document.getElementById("task-title")).focus();
  });
  document.addEventListener("click", (event) => {
    if (createMenu.hidden || createMenu.contains(event.target) || createMenuToggle.contains(event.target)) return;
    createMenu.hidden = true;
    createMenuToggle.setAttribute("aria-expanded", "false");
  });
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || createMenu.hidden) return;
    createMenu.hidden = true;
    createMenuToggle.setAttribute("aria-expanded", "false");
    createMenuToggle.focus();
  });

  document.getElementById("task-sort").addEventListener("change", renderTasks);
  document.querySelector(".filter-nav").addEventListener("click", (event) => {
    const button = event.target.closest("[data-filter]");
    if (!button) return;
    activeFilter = button.dataset.filter;
    document.querySelectorAll(".filter-nav [data-filter]").forEach((item) => {
      const isActive = item === button;
      item.classList.toggle("is-active", isActive);
      item.setAttribute("aria-pressed", String(isActive));
    });
    renderTasks();
  });

  document.querySelector(".task-summary-pills").addEventListener("click", (event) => {
    const button = event.target.closest("[data-section-target]");
    if (!button || button.disabled) return;
    const section = taskList.querySelector(`[data-section="${button.dataset.sectionTarget}"]`);
    if (!section) return;
    section.open = true;
    section.scrollIntoView({ behavior: "smooth", block: "start" });
    section.querySelector("summary").focus({ preventScroll: true });
  });

  taskList.addEventListener("click", async (event) => {
    if (event.target.closest("[data-retry-tasks]")) {
      await loadTasks();
      return;
    }
    const card = event.target.closest(".task-item");
    if (card && !event.target.closest("button, a, input, label, details, summary")) {
      const task = tasks.find((entry) => String(entry.id) === card.dataset.id);
      if (task) openTaskDetails(task);
      return;
    }
    const button = event.target.closest("[data-action]");
    if (!button) return;
    const item = button.closest("[data-id]");
    if (!item) return;
    const task = tasks.find((entry) => String(entry.id) === item.dataset.id);
    if (button.dataset.action === "open") {
      if (task) openTaskDetails(task);
      return;
    }
    if (button.dataset.action === "start") {
      event.preventDefault();
      if (task) {
        const coachUrl = new URL("ai_test.html", window.location.href);
        coachUrl.searchParams.set("taskId", String(task.id));
        window.location.assign(coachUrl.toString());
      }
      return;
    }
    if (button.dataset.action === "edit") {
      editTask(item.dataset.id);
      return;
    }
    if (button.dataset.action !== "delete" || !task || !window.confirm(`Delete "${task.title}"?`)) return;
    button.disabled = true;
    try {
      await deleteTask(task.id);
      selectedTaskIds.delete(String(task.id));
      if (await loadTasks()) showNotice("Task deleted.");
    } catch (error) {
      button.disabled = false;
      showNotice(`Could not delete task: ${error.message}`, true);
    }
  });

  document.querySelectorAll("[data-detail-tab]").forEach((tab) => {
    tab.addEventListener("click", () => {
      document.querySelectorAll("[data-detail-tab]").forEach((item) => {
        item.setAttribute("aria-selected", String(item === tab));
      });
      document.querySelectorAll("[data-detail-panel]").forEach((panel) => {
        panel.hidden = panel.dataset.detailPanel !== tab.dataset.detailTab;
      });
    });
  });

  document.getElementById("goal-progress-input").addEventListener("keydown", (event) => {
    if (["e", "E", "-", "+"].includes(event.key)) event.preventDefault();
  });
  document.getElementById("goal-progress-input").addEventListener("paste", (event) => {
    const text = event.clipboardData?.getData("text") || "";
    if (/[^0-9.]/.test(text)) event.preventDefault();
  });
  document.getElementById("goal-add-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const task = activeTask;
    if (!task) return;
    const input = document.getElementById("goal-progress-input");
    const error = document.getElementById("goal-progress-error");
    const raw = input.value.trim();
    const amount = Number(raw);
    if (!raw || !Number.isFinite(amount) || amount <= 0) {
      error.textContent = "Enter an amount greater than 0";
      error.hidden = false;
      input.focus();
      return;
    }
    const target = Number(task.target_progress || 0);
    const entries = Array.isArray(task.progress_entries) ? task.progress_entries : [];
    const current = entries.reduce((sum, entry) => sum + Number(entry.amount || 0), 0);
    let accepted = Math.round(amount * 100) / 100;
    const remaining = Math.max(0, target - current);
    if (accepted > remaining) {
      accepted = Math.round(remaining * 100) / 100;
      error.textContent = `Only ${formatMoney(task.progress_unit || "₱", remaining)} left to reach your goal.`;
      error.hidden = false;
    } else {
      error.hidden = true;
    }
    if (accepted <= 0) return;
    const entry = { id: `${Date.now()}-${Math.random().toString(16).slice(2)}`, date: localDateKey(new Date()), amount: accepted };
    const newEntries = [...entries, entry];
    const newCurrent = newEntries.reduce((sum, item) => sum + Number(item.amount || 0), 0);
    try {
      await updateTask(task.id, { currentProgress: newCurrent, progressEntries: newEntries });
      await loadTasks();
      activeTask = tasks.find((item) => String(item.id) === String(task.id));
      input.value = "";
      renderProgressiveDetail(activeTask);
      if (newCurrent >= target) celebrateGoal();
    } catch (submitError) {
      error.textContent = `Could not save progress: ${submitError.message}`;
      error.hidden = false;
    }
  });

  function celebrateGoal() {
    const celebration = document.getElementById("goal-celebration");
    celebration.hidden = false;
    const track = document.getElementById("goal-progress-track");
    track.classList.add("is-glowing");
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      for (let index = 0; index < 24; index += 1) {
        const confetti = document.createElement("i");
        confetti.className = "goal-confetti";
        confetti.style.left = `${45 + Math.random() * 10}%`;
        confetti.style.top = "45%";
        confetti.style.background = ["#b23040", "#e7a9a4", "#ffd45a", "#5ba37a"][index % 4];
        confetti.style.setProperty("--x", `${(Math.random() - 0.5) * 300}px`);
        confetti.style.setProperty("--y", `${80 + Math.random() * 180}px`);
        document.body.appendChild(confetti);
        window.setTimeout(() => confetti.remove(), 2100);
      }
    }
    recordPetActivity("task").catch(() => {});
  }

  document.getElementById("close-task-details").addEventListener("click", () => taskDetailDialog.close());
  taskDetailDialog.addEventListener("close", () => {
    activeTask = null;
    taskChatInteractionId = null;
    taskChatSession += 1;
  });

  document.getElementById("task-journal-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const task = activeTask;
    const contentInput = document.getElementById("task-journal-content");
    const aiToggle = document.getElementById("task-journal-ai-toggle");
    const saveButton = document.getElementById("save-task-journal");
    const content = contentInput.value.trim();
    const status = document.getElementById("task-journal-status");
    if (!task || !content) {
      setTaskDetailStatus(status, "Write a note before saving.", true);
      contentInput.focus();
      return;
    }

    saveButton.disabled = true;
    setTaskDetailStatus(status, aiToggle?.checked ? "Getting AI reflection and saving…" : "Saving journal entry…");
    try {
      let aiReflection = null;
      if (aiToggle?.checked) {
        try {
          const aiRes = await fetchJournalAI(content);
          aiReflection = aiRes?.response || null;
        } catch (aiErr) {
          console.warn("Journal AI reflection unavailable:", aiErr);
        }
      }

      await createJournal({
        title: task.title,
        content,
        entryDate: localDateKey(new Date()),
        taskId: task.id,
        aiReflection,
      });
      if (activeTask?.id !== task.id) return;
      contentInput.value = "";
      const loaded = await loadTaskJournalEntries(task);
      let message = loaded
        ? (aiReflection ? "Journal entry & AI reflection saved." : "Journal entry saved.")
        : "Journal entry saved, but the list could not be refreshed.";
      try {
        await recordPetActivity("journal");
      } catch (error) {
        message += ` Streak activity could not be recorded: ${error.message}`;
      }
      setTaskDetailStatus(status, message, !loaded || message.includes("could not be recorded"));
    } catch (error) {
      setTaskDetailStatus(status, `Could not save journal entry: ${error.message}`, true);
    } finally {
      saveButton.disabled = false;
    }
  });

  document.getElementById("ai-study-file").addEventListener("change", (event) => {
    const file = event.target.files?.[0];
    if (!file) {
      clearAttachedStudyFile();
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      setTaskDetailStatus(document.getElementById("task-detail-chat-status"), "File must be smaller than 15 MB.", true);
      clearAttachedStudyFile();
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      attachedStudyFile = {
        name: file.name,
        mimeType: file.type || "application/pdf",
        base64: reader.result,
      };
      document.getElementById("ai-file-name").textContent = file.name;
      document.getElementById("ai-file-chip").hidden = false;
      document.getElementById("ai-review-mode").hidden = false;
      if (activeTask) configureAiLauncher(activeTask);
    };
    reader.readAsDataURL(file);
  });

  document.getElementById("ai-file-clear").addEventListener("click", clearAttachedStudyFile);

  async function runSpecializedAiTool(kind, button, runner) {
    const task = activeTask;
    const session = taskChatSession;
    const status = document.getElementById("task-detail-chat-status");
    if (!task) return;

    const existingList = Array.isArray(task.ai_chat) ? task.ai_chat : [];
    const allowCached = kind !== "review" || !attachedStudyFile;
    if (allowCached) {
      const cached = existingList.find((item) => item.kind === kind || (kind === "task" && item.role === "assistant"));
      if (cached) {
        setTaskDetailStatus(status, "Loaded saved AI response from your task history (no extra AI call needed).");
        const container = document.getElementById("task-detail-chat-messages");
        container.scrollTop = container.scrollHeight;
        return;
      }
    }

    button.disabled = true;
    setTaskDetailStatus(status, "Generating AI response…");
    const pending = appendTaskChatMessage("Thinking…", "assistant");
    try {
      const entry = await runner(task);
      if (activeTask?.id !== task.id || taskChatSession !== session) return;
      pending.remove();
      appendTaskChatEntry(entry);
      try {
        await persistTaskChatEntries(task, [entry]);
        configureAiLauncher(task);
        setTaskDetailStatus(status, "Response saved to this task.");
      } catch (saveError) {
        setTaskDetailStatus(status, `Guide shown, but could not save to DB: ${saveError.message}`, true);
      }
    } catch (error) {
      if (activeTask?.id !== task.id || taskChatSession !== session) return;
      pending.textContent = `AI request failed: ${error.message}`;
      setTaskDetailStatus(status, error.message, true);
    } finally {
      button.disabled = false;
    }
  }

  const openCoachBtn = document.getElementById("ai-open-coach-btn");
  if (openCoachBtn) {
    openCoachBtn.addEventListener("click", (event) => {
      if (!activeTask || !attachedStudyFile) return;
      event.preventDefault();
      const pref = document.querySelector('input[name="aiReviewPref"]:checked')?.value || "quiz";
      try {
        sessionStorage.setItem(
          "progressa_staged_review",
          JSON.stringify({
            taskId: activeTask.id,
            fileName: attachedStudyFile.name,
            mimeType: attachedStudyFile.mimeType,
            base64: attachedStudyFile.base64,
            quizPref: pref,
            prompt: `Review this study material for task: ${activeTask.title}`,
          })
        );
      } catch (err) {
        setTaskDetailStatus(document.getElementById("task-detail-status"), "File is too large to pass between tabs. Please attach it directly inside AI Coach.", true);
        return;
      }
      window.location.href = `ai_test.html?taskId=${encodeURIComponent(activeTask.id)}`;
    });
  }

  document.getElementById("ai-primary-action-btn").addEventListener("click", (event) => {
    const task = activeTask;
    if (!task) return;

    const chatTab = document.getElementById("task-detail-chat-tab");
    if (chatTab) chatTab.hidden = false;
    switchTaskDetailTab("chat");

    const mode = getTaskAiCategory(task);
    const button = event.currentTarget;

    if (mode === "educ") {
      runSpecializedAiTool("educ", button, async (currentTask) => {
        const input = `Task: ${currentTask.title}${currentTask.description ? `. Details: ${currentTask.description}` : ""}${currentTask.category_name ? `. Subject/Category: ${currentTask.category_name}` : ""}`;
        const data = await fetchEducAI(input);
        return {
          role: "assistant",
          kind: "educ",
          text: `${data.lessonSuggestion} ${data.topicSuggestion}`,
          data,
          timestamp: new Date().toISOString(),
        };
      });
      return;
    }

    if (mode === "saving") {
      runSpecializedAiTool("saving", button, async (currentTask) => {
        const entries = Array.isArray(currentTask.progress_entries) ? currentTask.progress_entries : [];
        const current = entries.reduce((sum, entry) => sum + Number(entry.amount || 0), 0);
        const unit = currentTask.progress_unit || "₱";
        const input = `Goal: ${currentTask.title}. Current saved: ${unit}${current}. Target: ${unit}${currentTask.target_progress || 0}.${currentTask.end_date ? ` Target date: ${currentTask.end_date}.` : ""}`;
        const data = await fetchSavingAI(input);
        return {
          role: "assistant",
          kind: "saving",
          text: data.saveGuide,
          data,
          timestamp: new Date().toISOString(),
        };
      });
      return;
    }

    runSpecializedAiTool("task", button, async (currentTask) => {
      const input = `${currentTask.title}${currentTask.description ? `. Details: ${currentTask.description}` : ""}`;
      const data = await fetchTaskAI(input);
      return {
        role: "assistant",
        kind: "task",
        text: data.response,
        data,
        timestamp: new Date().toISOString(),
      };
    });
  });

  document.getElementById("task-detail-chat-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const task = activeTask;
    const session = taskChatSession;
    const input = document.getElementById("task-detail-chat-input");
    const sendButton = document.getElementById("task-detail-chat-send");
    const userInput = input.value.trim();
    const status = document.getElementById("task-detail-chat-status");
    if (!task || !userInput) {
      setTaskDetailStatus(status, "Write a message before sending.", true);
      input.focus();
      return;
    }

    if (attachedStudyFile) {
      const userEntry = { role: "user", kind: "chat", text: `${userInput} [Attached: ${attachedStudyFile.name}]`, timestamp: new Date().toISOString() };
      appendTaskChatEntry(userEntry);
      input.value = "";
      const pending = appendTaskChatMessage("Reviewing attached material…", "assistant");
      sendButton.disabled = true;
      setTaskDetailStatus(status, "");
      try {
        const pref = document.querySelector('input[name="aiReviewPref"]:checked')?.value || "quiz";
        const fileSnapshot = { ...attachedStudyFile };
        const data = await fetchReviewAI(userInput, fileSnapshot.base64, fileSnapshot.mimeType);
        if (activeTask?.id !== task.id || taskChatSession !== session) return;
        clearAttachedStudyFile();
        if (data.interactionId) taskChatInteractionId = data.interactionId;
        pending.remove();
        const aiEntry = {
          role: "assistant",
          kind: "review",
          fileName: fileSnapshot.name,
          quizPref: pref,
          interactionId: data.interactionId || null,
          text: data.summary,
          data,
          timestamp: new Date().toISOString(),
        };
        appendTaskChatEntry(aiEntry);
        await persistTaskChatEntries(task, [userEntry, aiEntry]);
        configureAiLauncher(task);
      } catch (error) {
        if (activeTask?.id !== task.id || taskChatSession !== session) return;
        pending.textContent = `Could not review file: ${error.message}`;
        setTaskDetailStatus(status, error.message, true);
      } finally {
        sendButton.disabled = false;
      }
      return;
    }

    appendTaskChatMessage(userInput, "user");
    input.value = "";
    const pending = appendTaskChatMessage("Thinking…", "assistant");
    const userEntry = { role: "user", kind: "chat", text: userInput, timestamp: new Date().toISOString() };
    sendButton.disabled = true;
    setTaskDetailStatus(status, "");
    try {
      const result = taskChatInteractionId
        ? await fetchChatAI(userInput, null, null, taskChatInteractionId)
        : await chatTaskAssistant(userInput, null, false, task.id);
      if (activeTask?.id !== task.id || taskChatSession !== session) return;
      taskChatInteractionId = result.interactionId || taskChatInteractionId;
      const responseText = result.response || getTaskAssistantResponse(result);
      pending.textContent = responseText;
      const aiEntry = {
        role: "assistant",
        kind: "chat",
        interactionId: result.interactionId || null,
        text: responseText,
        timestamp: new Date().toISOString(),
      };
      await persistTaskChatEntries(task, [userEntry, aiEntry]);
    } catch (error) {
      if (activeTask?.id !== task.id || taskChatSession !== session) return;
      pending.textContent = `I couldn't send that message: ${error.message}`;
      setTaskDetailStatus(status, "The AI assistant could not respond. Please try again.", true);
    } finally {
      sendButton.disabled = false;
    }
  });

  document.getElementById("task-detail-chat-input").addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      document.getElementById("task-detail-chat-form").requestSubmit();
    }
  });

  document.getElementById("task-finish-task").addEventListener("click", async (event) => {
    const task = activeTask;
    const button = event.currentTarget;
    if (!task) return;
    const today = localDateKey(new Date());
    const todayCompleted = ["daily", "weekly"].includes(task.task_type)
      ? (task.completion_dates || []).includes(today)
      : task.status === "completed";
    if (todayCompleted) {
      button.disabled = true;
      try {
        const completionDates = ["daily", "weekly"].includes(task.task_type)
          ? (task.completion_dates || []).filter((date) => date !== today)
          : [];
        await updateTask(task.id, { status: "pending", completionDates });
        await loadTasks();
        taskDetailDialog.close();
        showNotice("Task reopened.");
      } catch (error) {
        setTaskDetailStatus(document.getElementById("task-detail-status"), `Could not reopen task: ${error.message}`, true);
        button.disabled = false;
      }
      return;
    }
    const unchecked = (task.subtasks || []).filter((step) => !step.isCompleted).length;
    if (unchecked > 0 && !window.confirm(`${unchecked} ${unchecked === 1 ? "step isn't" : "steps aren't"} done. Finish anyway?`)) return;
    button.disabled = true;
    setTaskDetailStatus(document.getElementById("task-detail-status"), "Marking task finished…");
    try {
      const today = localDateKey(new Date());
      const completionDates = ["daily", "weekly"].includes(task.task_type)
        ? [...new Set([...(task.completion_dates || []), today])]
        : task.completion_dates || [];
      await updateTask(task.id, {
        status: ["daily", "weekly"].includes(task.task_type) ? "pending" : "completed",
        completionDates,
      });
      task.status = "completed";
      let activityError = null;
      try {
        await recordPetActivity("task");
      } catch (error) {
        activityError = error;
      }
      if (activeTask?.id === task.id) taskDetailDialog.close();
      const loaded = await loadTasks();
      if (!loaded) return;
      showNotice(
        activityError
          ? `Task finished, but streak activity could not be recorded: ${activityError.message}`
          : `Task "${task.title}" finished.`,
        Boolean(activityError)
      );
    } catch (error) {
      setTaskDetailStatus(
        document.getElementById("task-detail-status"),
        `Could not finish task: ${error.message}`,
        true
      );
      button.disabled = false;
    }
  });

  document.getElementById("task-edit-task").addEventListener("click", () => {
    if (!activeTask) return;
    const taskId = activeTask.id;
    taskDetailDialog.close();
    editTask(taskId);
  });

  document.getElementById("task-delete-task").addEventListener("click", async (event) => {
    const task = activeTask;
    const button = event.currentTarget;
    if (!task || !window.confirm(`Delete "${task.title}"?`)) return;
    button.disabled = true;
    setTaskDetailStatus(document.getElementById("task-detail-status"), "Deleting task…");
    try {
      await deleteTask(task.id);
      selectedTaskIds.delete(String(task.id));
      tasks = tasks.filter((entry) => String(entry.id) !== String(task.id));
      if (activeTask?.id === task.id) taskDetailDialog.close();
      if (await loadTasks()) showNotice("Task deleted.");
    } catch (error) {
      setTaskDetailStatus(
        document.getElementById("task-detail-status"),
        `Could not delete task: ${error.message}`,
        true
      );
      button.disabled = false;
    }
  });

  taskList.addEventListener("change", async (event) => {
    if (event.target.matches(".record-checkbox")) {
      if (event.target.checked) selectedTaskIds.add(event.target.value);
      else selectedTaskIds.delete(event.target.value);
      updateSelectionControls();
      return;
    }
    if (!event.target.matches(".task-complete-checkbox")) return;
    const item = event.target.closest("[data-id]");
    const task = tasks.find((entry) => String(entry.id) === item?.dataset.id);
    if (task) openTaskDetails(task);
  });

  document.getElementById("select-all-tasks").addEventListener("change", (event) => {
    taskList.querySelectorAll(".record-checkbox").forEach((checkbox) => {
      if (event.target.checked) selectedTaskIds.add(checkbox.value);
      else selectedTaskIds.delete(checkbox.value);
    });
    updateSelectionControls();
  });

  document.querySelector(".bulk-delete").addEventListener("click", async () => {
    const selectedIds = [...selectedTaskIds];
    if (!selectedIds.length || !window.confirm(`Delete ${selectedIds.length} selected tasks?`)) return;
    const results = await Promise.allSettled(selectedIds.map((id) => deleteTask(id)));
    const deletedIds = selectedIds.filter((id, index) => results[index].status === "fulfilled");
    deletedIds.forEach((id) => selectedTaskIds.delete(id));
    const failedCount = results.length - deletedIds.length;
    const loaded = await loadTasks();
    showNotice(
      [
        failedCount ? `${deletedIds.length} tasks deleted. ${failedCount} could not be deleted.` : `${deletedIds.length} tasks deleted.`,
        loaded ? "" : "The task list could not be refreshed.",
      ].filter(Boolean).join(" "),
      Boolean(failedCount || !loaded)
    );
  });

  async function initialize() {
    try {
      categories = await fetchCategories();
      setTaskCategoryOptions();
    } catch (error) {
      categories = [];
      setTaskCategoryOptions();
      showNotice(`Could not load task categories: ${error.message}`, true);
    }
    await loadTasks();
    const hashId = window.location.hash.match(/task-(\d+)/)?.[1];
    if (hashId) {
      const task = tasks.find((item) => String(item.id) === hashId);
      if (task) openTaskDetails(task);
    }
  }

  initialize();
  window.setInterval(updateRelativeTimes, 60 * 1000);
})();
