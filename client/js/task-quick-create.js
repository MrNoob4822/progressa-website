(function () {
  const toggle = document.getElementById("sidebar-task-create-toggle");
  if (!toggle) return;

  const menu = document.getElementById("sidebar-task-create-menu");
  if (!menu) return;
  document.body.appendChild(menu);
  const dialog = document.createElement("dialog");
  dialog.className = "task-dialog";
  dialog.id = "quick-task-dialog";
  dialog.setAttribute("aria-labelledby", "quick-task-dialog-title");
  dialog.innerHTML = `
    <form class="task-form" id="quick-task-form">
      <div class="dialog-header">
        <div>
          <p class="eyebrow">A LITTLE PROGRESS GOES A LONG WAY</p>
          <h2 id="quick-task-dialog-title">Create a task</h2>
          <p class="dialog-description">Plan a task here without leaving this page.</p>
        </div>
        <button class="icon-button" id="quick-task-close" type="button" aria-label="Close dialog">×</button>
      </div>
      <div class="form-fields">
        <div class="field" id="quick-task-ai-field" hidden>
          <label for="quick-task-ai-prompt">Plan this task with AI</label>
          <div class="task-ai-assist">
            <div class="task-ai-messages" id="quick-task-ai-messages" role="log" aria-live="polite" aria-relevant="additions">
              <p class="task-ai-message assistant">Tell me what you need to do. I’ll ask for more detail if I need it, or save the task for you.</p>
            </div>
            <div class="task-ai-compose">
              <textarea id="quick-task-ai-prompt" rows="2" maxlength="2000" placeholder="Describe the task or ask for help breaking it into steps..."></textarea>
              <div class="task-ai-actions">
                <button class="secondary-button task-voice-button" id="quick-task-record-audio" type="button" aria-label="Record a task request" aria-pressed="false" title="Record a task request">
                  <svg class="task-voice-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                    <path d="M12 15a3 3 0 0 0 3-3V5a3 3 0 0 0-6 0v7a3 3 0 0 0 3 3Z"></path>
                    <path d="M19 11a7 7 0 0 1-14 0M12 18v4m-4 0h8"></path>
                  </svg>
                </button>
                <button class="secondary-button" id="quick-task-ask-ai" type="button">Send <span aria-hidden="true">→</span></button>
              </div>
            </div>
          </div>
        </div>
        <div id="quick-task-manual-fields" class="task-manual-fields">
        <div class="field">
          <label for="quick-task-title">Task name <span class="required-mark" aria-hidden="true">*</span></label>
          <input id="quick-task-title" maxlength="200" required>
        </div>
        <div class="field">
          <label for="quick-task-type">Task type</label>
          <select id="quick-task-type">
            <option value="one_time">One time</option>
            <option value="daily">Daily</option>
          </select>
          <p class="field-hint">Weekly schedules and progressive goals are available in the <a href="tasks.html">full task form</a>.</p>
        </div>
        <div class="field">
          <label for="quick-task-description">Description <span class="optional-label">OPTIONAL</span></label>
          <textarea id="quick-task-description" rows="3" maxlength="4000" placeholder="Add a few details to help you get started..."></textarea>
        </div>
        <div class="field-row task-classification-fields">
          <div class="field">
            <label for="quick-task-category">Category</label>
            <select id="quick-task-category"><option value="">No category</option></select>
          </div>
          <div class="field">
            <label for="quick-task-priority">Priority</label>
            <select id="quick-task-priority">
              <option value="low">Low</option>
              <option value="medium" selected>Medium</option>
              <option value="high">High</option>
            </select>
          </div>
          <div class="field">
            <label for="quick-task-difficulty">Difficulty</label>
            <select id="quick-task-difficulty">
              <option value="easy">Easy</option>
              <option value="moderate" selected>Moderate</option>
              <option value="hard">Hard</option>
            </select>
          </div>
        </div>
        <div class="field">
          <div class="field-label-row">
            <label id="quick-task-schedule-label" for="quick-task-date">Due date and time</label>
            <span class="optional-label" id="quick-task-schedule-optional">OPTIONAL</span>
          </div>
          <div class="due-date-time-fields">
            <div class="date-picker" data-date-picker>
              <input class="date-picker-input" id="quick-task-date" type="text" placeholder="Choose a date" autocomplete="off" readonly aria-haspopup="dialog" aria-expanded="false">
              <span class="date-picker-icon" aria-hidden="true">▦</span>
            </div>
            <div class="time-picker" data-time-picker>
              <input class="time-picker-value" id="quick-task-time" type="hidden">
              <button class="time-picker-trigger" id="quick-task-time-trigger" type="button" aria-label="Choose task time" aria-haspopup="dialog" aria-expanded="false" aria-controls="quick-task-time-options">
                <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                  <circle cx="12" cy="12" r="8"></circle>
                  <path d="M12 7v5l3 2"></path>
                </svg>
                <span class="time-picker-label">Choose a time</span>
                <span class="time-picker-chevron" aria-hidden="true">▾</span>
              </button>
              <div class="time-picker-popover" id="quick-task-time-options" role="dialog" aria-label="Choose task time" hidden>
                <div class="time-picker-controls"></div>
                <p class="time-picker-message" role="status" hidden></p>
                <div class="time-picker-footer">
                  <button class="time-picker-clear" type="button" data-time-clear>Clear</button>
                  <button class="time-picker-apply" type="button" data-time-apply>Done</button>
                </div>
              </div>
            </div>
          </div>
        </div>
        <div class="field">
          <label for="quick-task-estimate">Estimated duration <span class="optional-label">OPTIONAL</span></label>
          <div class="input-with-suffix">
            <input id="quick-task-estimate" type="number" min="1" step="1" inputmode="numeric" placeholder="30">
            <span>minutes</span>
          </div>
        </div>
        <section class="quick-notification-section" aria-labelledby="quick-task-notification-title">
          <div>
            <h3 id="quick-task-notification-title">Notifications</h3>
            <p>Date-only tasks use 8:00 AM in your timezone. Daily tasks need a time for individual reminders. Enable push notifications in <a href="settings.html#notifications-title">Settings</a> to receive them.</p>
          </div>
          <div class="field">
            <label for="quick-task-reminder">Reminder</label>
            <select id="quick-task-reminder">
              <option value="0">None</option>
              <option value="at_time" selected>At due time</option>
              <option value="10">10 minutes before</option>
              <option value="60">1 hour before</option>
              <option value="1440">1 day before</option>
            </select>
          </div>
        </section>
        <div class="field">
          <div class="steps-heading">
            <label for="quick-task-step-input">Subtasks / steps <span class="optional-label">OPTIONAL</span></label>
            <p class="field-hint">Add chapters, milestones, or actions in the order you plan to complete them.</p>
          </div>
          <div class="step-compose">
            <input id="quick-task-step-input" type="text" maxlength="200" placeholder="Chapter, milestone, or action">
            <button class="secondary-button" id="quick-task-add-step" type="button">Add</button>
          </div>
          <div class="step-list" id="quick-task-step-list"></div>
        </div>
        </div>
      </div>
      <div class="dialog-footer">
        <p><span class="required-mark" aria-hidden="true">*</span> Required</p>
        <div class="footer-actions">
          <button class="secondary-button" id="quick-task-cancel" type="button">Cancel</button>
          <button class="primary-button" id="quick-task-save" type="submit">Add task <span aria-hidden="true">→</span></button>
        </div>
      </div>
      <p class="settings-feedback" id="quick-task-error" role="status" aria-live="polite"></p>
    </form>`;
  document.body.appendChild(dialog);
  if (menu) document.body.appendChild(menu);
  ProgressaDatePicker.initialize(dialog);
  ProgressaTimePicker.initialize(dialog);

  const form = document.getElementById("quick-task-form");
  const aiField = document.getElementById("quick-task-ai-field");
  const manualFields = document.getElementById("quick-task-manual-fields");
  const aiPrompt = document.getElementById("quick-task-ai-prompt");
  const aiMessages = document.getElementById("quick-task-ai-messages");
  const errorOutput = document.getElementById("quick-task-error");
  const categorySelect = document.getElementById("quick-task-category");
  const saveButton = document.getElementById("quick-task-save");
  const dateInput = document.getElementById("quick-task-date");
  const taskTypeSelect = document.getElementById("quick-task-type");
  const scheduleLabel = document.getElementById("quick-task-schedule-label");
  const timeInput = document.getElementById("quick-task-time");
  const stepInput = document.getElementById("quick-task-step-input");
  const stepList = document.getElementById("quick-task-step-list");
  let aiInteractionId = null;
  let menuAnchor = toggle;
  let stopVoiceRecording = () => {};
  let quickTaskSteps = [];

  function localDateKey(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }

  function localDateTimeValue(date) {
    const rounded = new Date(date);
    if (rounded.getSeconds() || rounded.getMilliseconds()) rounded.setMinutes(rounded.getMinutes() + 1);
    rounded.setSeconds(0, 0);
    const localDate = new Date(rounded.getTime() - rounded.getTimezoneOffset() * 60000);
    return localDate.toISOString().slice(0, 16);
  }

  function updateScheduleFields() {
    const isDaily = taskTypeSelect.value === "daily";
    scheduleLabel.textContent = isDaily ? "Start date and time" : "Due date and time";
    dateInput.setAttribute("aria-required", String(isDaily));
    const scheduledDate = ProgressaDatePicker.getValue(dateInput);
    timeInput.min = scheduledDate === localDateKey(new Date())
      ? localDateTimeValue(new Date()).slice(11)
      : "";
    ProgressaTimePicker.refresh(timeInput);
  }

  function renderQuickTaskSteps() {
    stepList.replaceChildren();
    quickTaskSteps.forEach((text, index) => {
      const row = document.createElement("div");
      row.className = "step-row";
      const number = document.createElement("span");
      number.className = "step-number";
      number.textContent = String(index + 1);

      const input = document.createElement("input");
      input.type = "text";
      input.maxLength = 200;
      input.placeholder = "Chapter, milestone, or action";
      input.value = text;
      input.addEventListener("input", () => {
        quickTaskSteps[index] = input.value;
      });

      const actions = document.createElement("div");
      actions.className = "step-row-actions";
      const moveUp = document.createElement("button");
      moveUp.type = "button";
      moveUp.textContent = "↑";
      moveUp.setAttribute("aria-label", `Move step ${index + 1} up`);
      moveUp.disabled = index === 0;
      moveUp.addEventListener("click", () => {
        if (index === 0) return;
        [quickTaskSteps[index - 1], quickTaskSteps[index]] = [quickTaskSteps[index], quickTaskSteps[index - 1]];
        renderQuickTaskSteps();
      });

      const moveDown = document.createElement("button");
      moveDown.type = "button";
      moveDown.textContent = "↓";
      moveDown.setAttribute("aria-label", `Move step ${index + 1} down`);
      moveDown.disabled = index === quickTaskSteps.length - 1;
      moveDown.addEventListener("click", () => {
        if (index === quickTaskSteps.length - 1) return;
        [quickTaskSteps[index + 1], quickTaskSteps[index]] = [quickTaskSteps[index], quickTaskSteps[index + 1]];
        renderQuickTaskSteps();
      });

      const remove = document.createElement("button");
      remove.type = "button";
      remove.textContent = "×";
      remove.setAttribute("aria-label", `Remove step ${index + 1}`);
      remove.addEventListener("click", () => {
        quickTaskSteps.splice(index, 1);
        renderQuickTaskSteps();
      });
      actions.append(moveUp, moveDown, remove);
      row.append(number, input, actions);
      stepList.appendChild(row);
    });
  }

  function addQuickTaskStep() {
    const text = stepInput.value.trim();
    if (!text) return;
    quickTaskSteps.push(text);
    stepInput.value = "";
    renderQuickTaskSteps();
    stepInput.focus();
  }

  function closeMenu() {
    menu.hidden = true;
    toggle.setAttribute("aria-expanded", "false");
    if (menuAnchor !== toggle) menuAnchor.setAttribute("aria-expanded", "false");
  }

  function positionMenu(anchorElement) {
    if (menu.hidden) return;
    const anchor = anchorElement.getBoundingClientRect();
    const bounds = menu.getBoundingClientRect();
    const margin = 12;
    const gap = 12;
    const fitsRight = anchor.right + gap + bounds.width <= window.innerWidth - margin;
    const fitsLeft = anchor.left - bounds.width - gap >= margin;
    let left;
    let top;
    if (fitsRight) {
      left = anchor.right + gap;
      top = Math.max(margin, Math.min(anchor.top - 13, window.innerHeight - bounds.height - margin));
    } else if (fitsLeft) {
      left = anchor.left - bounds.width - gap;
      top = Math.max(margin, Math.min(anchor.top - 13, window.innerHeight - bounds.height - margin));
    } else {
      left = Math.max(margin, Math.min(anchor.left, window.innerWidth - bounds.width - margin));
      top = anchor.bottom + 8;
      if (top + bounds.height > window.innerHeight - margin) {
        top = Math.max(margin, anchor.top - bounds.height - 8);
      }
    }
    menu.style.left = `${left}px`;
    menu.style.top = `${top}px`;
  }

  function openMenu(anchor) {
    if (menuAnchor !== toggle && menuAnchor !== anchor) menuAnchor.setAttribute("aria-expanded", "false");
    menuAnchor = anchor;
    menu.hidden = false;
    toggle.setAttribute("aria-expanded", "true");
    if (anchor !== toggle) anchor.setAttribute("aria-expanded", "true");
    positionMenu(anchor);
  }

  function resetForm(mode) {
    stopVoiceRecording();
    form.reset();
    aiInteractionId = null;
    aiField.hidden = mode !== "ai";
    manualFields.hidden = mode === "ai";
    saveButton.hidden = mode === "ai";
    aiMessages.replaceChildren();
    appendAiMessage("Tell me what you need to do. I’ll ask for more detail if I need it, or save the task for you.", "assistant");
    errorOutput.textContent = "";
    dateInput.dataset.minDate = localDateKey(new Date());
    ProgressaDatePicker.setValue(dateInput, "");
    ProgressaDatePicker.refresh(dateInput);
    ProgressaTimePicker.setValue(timeInput, "");
    quickTaskSteps = [];
    renderQuickTaskSteps();
    updateScheduleFields();
  }

  function appendAiMessage(text, kind) {
    const message = document.createElement("p");
    message.className = `task-ai-message ${kind}`;
    message.textContent = text;
    aiMessages.appendChild(message);
    aiMessages.scrollTop = aiMessages.scrollHeight;
    return message;
  }

  function handleAiResult(result, pending) {
    aiInteractionId = result.interactionId || aiInteractionId;
    pending.textContent = getTaskAssistantResponse(result);
    const createdTasks = Array.isArray(result.tasks)
      ? result.tasks
      : result.taskCreated && result.task
        ? [result.task]
        : [];
    if (createdTasks.length) {
      window.dispatchEvent(new CustomEvent("progressa:task-created", {
        detail: { task: createdTasks[0], tasks: createdTasks },
      }));
    }
  }

  function openDialog(mode) {
    resetForm(mode);
    dialog.showModal();
    const fieldsContainer = form.querySelector(".form-fields");
    if (fieldsContainer) fieldsContainer.scrollTop = 0;
    (mode === "ai" ? aiPrompt : document.getElementById("quick-task-title")).focus();
    if (fieldsContainer) fieldsContainer.scrollTop = 0;
  }

  toggle.addEventListener("click", () => {
    if (menu.hidden) openMenu(toggle);
    else closeMenu();
  });
  menu.addEventListener("click", (event) => {
    const choice = event.target.closest("[data-create-mode]");
    if (!choice) return;
    closeMenu();
    openDialog(choice.dataset.createMode);
  });
  document.addEventListener("click", (event) => {
    if (menu.hidden || menu.contains(event.target) || toggle.contains(event.target) ||
        event.target.closest("#quick-create-task")) return;
    closeMenu();
  });
  window.addEventListener("resize", () => {
    if (!menu.hidden) positionMenu(menuAnchor);
  });
  document.addEventListener("scroll", () => {
    if (!menu.hidden) positionMenu(menuAnchor);
  }, true);
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !menu.hidden) {
      closeMenu();
      toggle.focus();
    }
  });
  document.getElementById("quick-create-task")?.addEventListener("click", (event) => {
    openMenu(event.currentTarget);
  });
  window.addEventListener("progressa:open-task-composer", (event) => {
    openDialog(event.detail?.mode === "ai" ? "ai" : "manual");
    const scheduledDate = event.detail?.scheduledDate || "";
    if (scheduledDate) {
      if (scheduledDate < localDateKey(new Date())) {
        errorOutput.textContent = "Choose today or a future date for this task.";
      } else {
        ProgressaDatePicker.setValue(dateInput, scheduledDate);
        updateScheduleFields();
      }
    }
  });
  taskTypeSelect.addEventListener("change", updateScheduleFields);
  dateInput.addEventListener("change", updateScheduleFields);
  document.getElementById("quick-task-add-step").addEventListener("click", addQuickTaskStep);
  stepInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      addQuickTaskStep();
    }
  });
  document.getElementById("quick-task-close").addEventListener("click", () => dialog.close());
  document.getElementById("quick-task-cancel").addEventListener("click", () => dialog.close());
  dialog.addEventListener("close", () => resetForm("manual"));

  fetchCategories().then((categories) => {
    categories.forEach((category) => categorySelect.add(new Option(category.name, String(category.id))));
  }).catch((error) => {
    errorOutput.textContent = `Could not load categories: ${error.message}`;
  });

  document.getElementById("quick-task-ask-ai").addEventListener("click", async () => {
    const userInput = aiPrompt.value.trim();
    if (!userInput) {
      appendAiMessage("Add a few details about what you need to do before sending.", "assistant");
      return;
    }
    const button = document.getElementById("quick-task-ask-ai");
    button.disabled = true;
    appendAiMessage(userInput, "user");
    aiPrompt.value = "";
    const pending = appendAiMessage("Thinking…", "assistant");
    try {
      const result = await chatTaskAssistant(userInput, aiInteractionId, true);
      handleAiResult(result, pending);
    } catch (error) {
      pending.textContent = `The AI assistant couldn't respond: ${error.message}`;
    } finally {
      button.disabled = false;
    }
  });

  stopVoiceRecording = connectTaskVoiceRecorder(
    document.getElementById("quick-task-record-audio"),
    async (recording) => {
      appendAiMessage("🎙 Voice request", "user");
      const pending = appendAiMessage("Listening…", "assistant");
      handleAiResult(await voiceTaskAssistant(recording, aiInteractionId), pending);
    },
    (error) => appendAiMessage(`Microphone input failed: ${error.message}`, "assistant")
  );

  const dashboardVoiceButton = document.getElementById("dashboard-voice-task");
  const voiceToast = document.getElementById("voice-task-toast");
  let stopDashboardVoice = () => {};
  let voiceToastTimer = null;

  function hideVoiceToast() {
    if (voiceToastTimer) {
      window.clearTimeout(voiceToastTimer);
      voiceToastTimer = null;
    }
    if (!voiceToast) return;
    voiceToast.hidden = true;
    voiceToast.replaceChildren();
  }

  function formatVoiceDate(dateKey) {
    if (!dateKey) return "";
    const d = new Date(`${dateKey}T12:00:00`);
    if (Number.isNaN(d.getTime())) return dateKey;
    return new Intl.DateTimeFormat([], { weekday: "short", month: "short", day: "numeric" }).format(d);
  }

  function formatVoiceTime(timeStr) {
    if (!timeStr) return "";
    const parts = timeStr.split(":").map(Number);
    if (parts.length !== 2 || Number.isNaN(parts[0]) || Number.isNaN(parts[1])) return timeStr;
    const d = new Date(2026, 0, 1, parts[0], parts[1]);
    return new Intl.DateTimeFormat([], { hour: "numeric", minute: "2-digit" }).format(d);
  }

  function createToastHeader(kickerText, onClose = hideVoiceToast) {
    const header = document.createElement("div");
    header.className = "voice-toast-header";
    const kicker = document.createElement("span");
    kicker.className = "voice-toast-kicker";
    kicker.textContent = kickerText;
    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "icon-button";
    closeBtn.setAttribute("aria-label", "Close voice notification");
    closeBtn.textContent = "×";
    closeBtn.addEventListener("click", onClose);
    header.append(kicker, closeBtn);
    return header;
  }

  function showVoiceToastStatus(kickerText, titleText, bodyText, isError = false, actionsList = []) {
    if (!voiceToast) return;
    if (voiceToastTimer) {
      window.clearTimeout(voiceToastTimer);
      voiceToastTimer = null;
    }
    voiceToast.replaceChildren();
    voiceToast.appendChild(createToastHeader(kickerText));

    if (titleText) {
      const title = document.createElement("p");
      title.className = "voice-toast-title";
      title.textContent = titleText;
      voiceToast.appendChild(title);
    }
    if (bodyText) {
      const body = document.createElement("p");
      body.className = `voice-toast-text${isError ? " is-error" : ""}`;
      body.textContent = bodyText;
      voiceToast.appendChild(body);
    }
    if (actionsList.length) {
      const actions = document.createElement("div");
      actions.className = "voice-toast-actions";
      actionsList.forEach(({ label, className, onClick }) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = className;
        btn.textContent = label;
        btn.addEventListener("click", onClick);
        actions.appendChild(btn);
      });
      voiceToast.appendChild(actions);
    }
    voiceToast.hidden = false;
  }

  function showVoiceDraftToast(result) {
    if (!voiceToast) return;
    if (voiceToastTimer) {
      window.clearTimeout(voiceToastTimer);
      voiceToastTimer = null;
    }
    const draft = result.taskDraft;
    voiceToast.replaceChildren();
    voiceToast.appendChild(createToastHeader("Gemini Voice Draft"));

    const titleEl = document.createElement("p");
    titleEl.className = "voice-toast-title";
    titleEl.textContent = draft.title;
    voiceToast.appendChild(titleEl);

    if (draft.description) {
      const desc = document.createElement("p");
      desc.className = "voice-toast-text";
      desc.textContent = draft.description;
      voiceToast.appendChild(desc);
    }

    const chips = [
      draft.scheduledDate ? formatVoiceDate(draft.scheduledDate) : "No date",
      draft.dueTime ? formatVoiceTime(draft.dueTime) : null,
      draft.categoryName || null,
      `Priority: ${draft.priority || "medium"}`,
      `Difficulty: ${draft.difficulty || "moderate"}`,
      draft.estimatedMinutes ? `${draft.estimatedMinutes} min` : null,
      draft.taskType && draft.taskType !== "one_time" ? draft.taskType.replace("_", " ") : "One time",
    ].filter(Boolean);

    const meta = document.createElement("div");
    meta.className = "voice-toast-meta";
    chips.forEach((text) => {
      const chip = document.createElement("span");
      chip.className = "voice-toast-chip";
      chip.textContent = text;
      meta.appendChild(chip);
    });
    voiceToast.appendChild(meta);

    if (Array.isArray(draft.subtasks) && draft.subtasks.length) {
      const ul = document.createElement("ul");
      ul.className = "voice-toast-steps";
      draft.subtasks.slice(0, 4).forEach((step) => {
        const li = document.createElement("li");
        li.textContent = step;
        ul.appendChild(li);
      });
      if (draft.subtasks.length > 4) {
        const more = document.createElement("li");
        more.textContent = `+ ${draft.subtasks.length - 4} more step(s)`;
        ul.appendChild(more);
      }
      voiceToast.appendChild(ul);
    }

    if (result.response) {
      const note = document.createElement("p");
      note.className = "voice-toast-text";
      note.textContent = result.response;
      voiceToast.appendChild(note);
    }

    const errorLine = document.createElement("p");
    errorLine.className = "voice-toast-text is-error";
    errorLine.hidden = true;
    voiceToast.appendChild(errorLine);

    const actions = document.createElement("div");
    actions.className = "voice-toast-actions";
    const rejectBtn = document.createElement("button");
    rejectBtn.type = "button";
    rejectBtn.className = "secondary-button";
    rejectBtn.textContent = "Reject";
    rejectBtn.addEventListener("click", hideVoiceToast);

    const acceptBtn = document.createElement("button");
    acceptBtn.type = "button";
    acceptBtn.className = "primary-button";
    acceptBtn.textContent = "Accept";
    acceptBtn.addEventListener("click", async () => {
      acceptBtn.disabled = true;
      rejectBtn.disabled = true;
      acceptBtn.textContent = "Saving…";
      errorLine.hidden = true;
      try {
        const taskType = draft.taskType || "one_time";
        const dueAt = draft.dueAt || (draft.scheduledDate && draft.dueTime
          ? new Date(`${draft.scheduledDate}T${draft.dueTime}`).toISOString()
          : null);
        const created = await createTask({
          title: draft.title,
          description: draft.description,
          categoryId: draft.categoryId || null,
          taskType,
          priority: draft.priority || "medium",
          difficulty: draft.difficulty || "moderate",
          scheduledDate: taskType === "one_time" || taskType === "progressive" ? (draft.scheduledDate || null) : null,
          dueAt,
          startDate: draft.startDate || (taskType === "daily" || taskType === "weekly" ? (draft.scheduledDate || null) : null),
          endDate: draft.endDate || null,
          repeatDays: draft.repeatDays || null,
          estimatedMinutes: draft.estimatedMinutes || null,
          targetProgress: draft.targetProgress || null,
          progressUnit: draft.progressUnit || null,
          subtasks: Array.isArray(draft.subtasks) ? draft.subtasks : [],
        });
        window.dispatchEvent(new CustomEvent("progressa:task-created", { detail: { task: created.task || created } }));
        showVoiceToastStatus("Task Saved", draft.title, "Added to your tasks.");
        voiceToastTimer = window.setTimeout(hideVoiceToast, 2600);
      } catch (err) {
        acceptBtn.disabled = false;
        rejectBtn.disabled = false;
        acceptBtn.textContent = "Accept";
        errorLine.textContent = `Could not save task: ${err.message}`;
        errorLine.hidden = false;
      }
    });

    actions.append(rejectBtn, acceptBtn);
    voiceToast.appendChild(actions);
    voiceToast.hidden = false;
  }

  if (dashboardVoiceButton) {
    stopDashboardVoice = connectTaskVoiceRecorder(
      dashboardVoiceButton,
      async (recording) => {
        showVoiceToastStatus(
          "Gemini Voice",
          "Understanding your task…",
          "Transcribing audio and extracting task details."
        );
        try {
          const result = await voiceTaskAssistant(recording, null, false);
          if (result.taskDraft && !result.needsClarification) {
            showVoiceDraftToast(result);
            return;
          }
          showVoiceToastStatus(
            "Gemini Voice",
            result.needsClarification ? "Need a quick detail" : "Voice response",
            getTaskAssistantResponse(result),
            false,
            [
              { label: "Dismiss", className: "secondary-button", onClick: hideVoiceToast },
              {
                label: "Try again",
                className: "primary-button",
                onClick: () => {
                  hideVoiceToast();
                  dashboardVoiceButton.click();
                },
              },
            ]
          );
        } catch (error) {
          showVoiceToastStatus(
            "Gemini Voice",
            "Could not process voice",
            error.message,
            true,
            [
              { label: "Dismiss", className: "secondary-button", onClick: hideVoiceToast },
              {
                label: "Try again",
                className: "primary-button",
                onClick: () => {
                  hideVoiceToast();
                  dashboardVoiceButton.click();
                },
              },
            ]
          );
        }
      },
      (error) => {
        showVoiceToastStatus(
          "Gemini Voice",
          "Microphone unavailable",
          error.message,
          true,
          [{ label: "Dismiss", className: "secondary-button", onClick: hideVoiceToast }]
        );
      },
      () => {
        showVoiceToastStatus(
          "Gemini Voice",
          "Listening…",
          "Speak your task (title, date, time), then click ■ to stop.",
          false,
          [
            {
              label: "Cancel",
              className: "secondary-button",
              onClick: () => {
                stopDashboardVoice();
                hideVoiceToast();
              },
            },
          ]
        );
      }
    );
  }

  aiPrompt.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      document.getElementById("quick-task-ask-ai").click();
    }
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    dateInput.dataset.minDate = localDateKey(new Date());
    updateScheduleFields();
    ProgressaDatePicker.refresh(dateInput);
    const scheduledDate = ProgressaDatePicker.getValue(dateInput);
    const taskType = taskTypeSelect.value;
    const dueTime = timeInput.value;
    if (scheduledDate && scheduledDate < localDateKey(new Date())) {
      errorOutput.textContent = "Choose today or a future date for this task.";
      dateInput.focus();
      return;
    }
    if (taskType === "daily" && !scheduledDate) {
      errorOutput.textContent = "Choose a start date for a daily task.";
      dateInput.focus();
      return;
    }
    if (dueTime && !scheduledDate) {
      errorOutput.textContent = "Choose a date before setting a task time.";
      dateInput.focus();
      return;
    }
    if (scheduledDate === localDateKey(new Date()) && dueTime && dueTime < timeInput.min) {
      errorOutput.textContent = "Choose a time later than now.";
      timeInput.focus();
      return;
    }
    if (!form.reportValidity()) return;
    const button = document.getElementById("quick-task-save");
    button.disabled = true;
    errorOutput.textContent = "Saving task to your account…";
    const estimate = document.getElementById("quick-task-estimate").value;
    const dueAt = scheduledDate && dueTime
      ? new Date(`${scheduledDate}T${dueTime}`).toISOString()
      : null;
    const reminderValue = document.getElementById("quick-task-reminder").value;
    const canSetReminder = Boolean(scheduledDate) && (taskType !== "daily" || Boolean(dueTime));
    const reminderMinutes = canSetReminder
      ? reminderValue === "at_time" ? 0 : (Number(reminderValue) || null)
      : null;
    try {
      const result = await createTask({
        title: document.getElementById("quick-task-title").value.trim(),
        description: document.getElementById("quick-task-description").value,
        categoryId: categorySelect.value || null,
        taskType,
        priority: document.getElementById("quick-task-priority").value,
        difficulty: document.getElementById("quick-task-difficulty").value,
        scheduledDate: taskType === "one_time" ? scheduledDate || null : null,
        dueAt,
        startDate: taskType === "daily" ? scheduledDate || null : null,
        reminderMinutes,
        estimatedMinutes: estimate || null,
        subtasks: quickTaskSteps.map((step) => step.trim()).filter(Boolean),
      });
      dialog.close();
      window.dispatchEvent(new CustomEvent("progressa:task-created", { detail: { task: result.task } }));
    } catch (error) {
      errorOutput.textContent = `Could not save task: ${error.message}`;
    } finally {
      button.disabled = false;
    }
  });
})();
