(function () {
  let displayedMonth = new Date();
  let selectedDate = new Date();
  let tasks = [];
  let taskLoadError = "";
  let scheduleDraft = null;
  const rescheduleTaskSelect = document.getElementById("reschedule-task");
  const rescheduleDateInput = document.getElementById("reschedule-date");
  const rescheduleOverview = document.getElementById("schedule-overview");
  const rescheduleBox = document.getElementById("schedule-suggestion");
  const previewManualBtn = document.getElementById("preview-manual-schedule");
  const aiSuggestBtn = document.getElementById("ai-suggest-schedule");

  function dateKey(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, "0");
    const d = String(date.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  function isValidDateKey(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const parsed = new Date(`${value}T12:00:00`);
    return !Number.isNaN(parsed.getTime()) && dateKey(parsed) === value;
  }

  function sameDate(a, b) {
    return dateKey(a) === dateKey(b);
  }

  function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, (character) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    })[character]);
  }

  function taskOccursOn(task, date) {
    const key = dateKey(date);
    if (task.task_type === "daily") {
      return (!task.start_date || key >= task.start_date) && (!task.end_date || key <= task.end_date);
    }
    if (task.task_type === "weekly") {
      return (!task.start_date || key >= task.start_date) &&
        (!task.end_date || key <= task.end_date) &&
        (task.repeat_days || []).includes(date.getDay());
    }
    return task.scheduled_date === key || task.due_at?.slice(0, 10) === key;
  }

  function renderCalendar() {
    const year = displayedMonth.getFullYear();
    const month = displayedMonth.getMonth();
    document.getElementById("calendar-month").textContent =
      new Intl.DateTimeFormat([], { month: "long", year: "numeric" }).format(displayedMonth);

    const first = new Date(year, month, 1);
    const start = new Date(year, month, 1 - first.getDay());
    const grid = document.getElementById("calendar-grid");
    grid.innerHTML = "";

    for (let index = 0; index < 42; index += 1) {
      const date = new Date(start);
      date.setDate(start.getDate() + index);
      const key = dateKey(date);
      const dayTasks = tasks.filter((task) => taskOccursOn(task, date));
      const button = document.createElement("button");
      button.type = "button";
      button.className = "calendar-day";
      button.disabled = key < dateKey(new Date());
      button.setAttribute("aria-label", new Intl.DateTimeFormat([], {
        weekday: "long",
        month: "long",
        day: "numeric",
        year: "numeric",
      }).format(date));
      if (date.getMonth() !== month) button.classList.add("outside-month");
      if (sameDate(date, new Date())) button.classList.add("is-today");
      if (sameDate(date, selectedDate)) button.classList.add("is-selected");
      button.setAttribute("role", "gridcell");
      button.innerHTML =
        `<strong>${date.getDate()}</strong>` +
        (typeof renderCalendarPriorityDotsHtml === "function"
          ? renderCalendarPriorityDotsHtml(dayTasks)
          : (dayTasks.length ? `<span class="calendar-dots">${dayTasks.slice(0, 3).map(() => '<i></i>').join("")}</span>` : ""));
      button.addEventListener("click", () => {
        selectedDate = date;
        renderCalendar();
        renderAgenda();
        if (!scheduleDraft) {
          const dayMatch = getReschedulableTasks().find((t) => taskOccursOn(t, selectedDate));
          if (dayMatch && rescheduleTaskSelect) {
            rescheduleTaskSelect.value = String(dayMatch.id);
            renderScheduleOverview();
          }
        }
      });
      grid.appendChild(button);
    }
  }

  function renderAgenda() {
    document.getElementById("agenda-date").textContent =
      new Intl.DateTimeFormat([], { weekday: "long", month: "long", day: "numeric" }).format(selectedDate);
    const dayTasks = tasks.filter((task) => taskOccursOn(task, selectedDate));
    const list = document.getElementById("agenda-list");
    if (taskLoadError) {
      const item = document.createElement("li");
      item.className = "agenda-empty agenda-error";
      item.setAttribute("role", "status");
      const icon = document.createElement("span");
      icon.textContent = "!";
      const message = document.createElement("div");
      const title = document.createElement("strong");
      title.textContent = "Could not load calendar tasks";
      const detail = document.createElement("span");
      detail.textContent = taskLoadError;
      message.append(title, detail);
      item.append(icon, message);
      list.replaceChildren(item);
      return;
    }
    list.innerHTML = dayTasks.length
      ? dayTasks.map((task) => `
          <li class="${task.status === "completed" ? "is-completed" : ""}">
            <a class="agenda-task-link" href="tasks_test.html#task-${encodeURIComponent(task.id)}">
              <div><strong>${escapeHtml(task.title)}</strong><span>${escapeHtml(task.category_name || "Task")} · ${escapeHtml(task.priority || "medium")}</span></div>
              <span class="agenda-task-arrow" aria-hidden="true">→</span>
            </a>
          </li>
        `).join("")
      : '<li class="agenda-empty"><span>○</span><div><strong>Nothing planned</strong><span>Add a task for this day.</span></div></li>';
  }

  function formatReadableDate(key) {
    if (!key || !isValidDateKey(key)) return "Unscheduled";
    return new Intl.DateTimeFormat([], {
      weekday: "short",
      month: "short",
      day: "numeric",
    }).format(new Date(`${key}T12:00:00`));
  }

  function getReschedulableTasks() {
    return tasks.filter(
      (task) => task.status !== "completed" && task.task_type !== "daily" && task.task_type !== "weekly"
    );
  }

  function getSelectedRescheduleTask() {
    const id = rescheduleTaskSelect?.value;
    return getReschedulableTasks().find((task) => String(task.id) === String(id)) || null;
  }

  function getDayWorkload(key, excludeTaskId = null) {
    const parsedDate = new Date(`${key}T12:00:00`);
    const dayTasks = tasks.filter(
      (task) =>
        task.status !== "completed" &&
        String(task.id) !== String(excludeTaskId) &&
        taskOccursOn(task, parsedDate)
    );
    const totalMinutes = dayTasks.reduce((sum, task) => sum + (Number(task.estimated_minutes) || 0), 0);
    return {
      date: key,
      taskCount: dayTasks.length,
      totalMinutes,
    };
  }

  function buildUpcomingDaysSummary(excludeTaskId = null, count = 14) {
    const start = new Date();
    const list = [];
    for (let i = 0; i < count; i += 1) {
      const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
      const key = dateKey(d);
      const load = getDayWorkload(key, excludeTaskId);
      list.push({
        ...load,
        weekday: new Intl.DateTimeFormat([], { weekday: "short" }).format(d),
      });
    }
    return list;
  }

  function getBestOpenDays(task, daysCount = 14) {
    const upcoming = buildUpcomingDaysSummary(task?.id, daysCount);
    const dueKey = task?.due_at ? String(task.due_at).slice(0, 10) : "";
    const today = dateKey(new Date());
    const hasFutureDeadline = Boolean(dueKey && isValidDateKey(dueKey) && dueKey >= today);
    const currentKey = task?.scheduled_date || "";

    return [...upcoming]
      .sort((a, b) => {
        const aAfterDue = hasFutureDeadline && a.date > dueKey ? 1 : 0;
        const bAfterDue = hasFutureDeadline && b.date > dueKey ? 1 : 0;
        if (aAfterDue !== bAfterDue) return aAfterDue - bAfterDue;
        const aSameDay = currentKey && a.date === currentKey ? 1 : 0;
        const bSameDay = currentKey && b.date === currentKey ? 1 : 0;
        if (aSameDay !== bSameDay) return aSameDay - bSameDay;
        if (a.taskCount !== b.taskCount) return a.taskCount - b.taskCount;
        if (a.totalMinutes !== b.totalMinutes) return a.totalMinutes - b.totalMinutes;
        return a.date.localeCompare(b.date);
      })
      .slice(0, 3);
  }

  function formatWorkloadLabel(load) {
    if (!load) return "";
    if (!load.taskCount) return "Open (0 tasks)";
    const taskWord = load.taskCount === 1 ? "task" : "tasks";
    return load.totalMinutes
      ? `${load.taskCount} ${taskWord} · ${load.totalMinutes} min`
      : `${load.taskCount} ${taskWord}`;
  }

  function renderScheduleOverview() {
    if (!rescheduleOverview) return;
    rescheduleOverview.replaceChildren();
    const task = getSelectedRescheduleTask();
    if (!task) {
      const empty = document.createElement("span");
      empty.textContent = "No pending one-off tasks to reschedule.";
      rescheduleOverview.appendChild(empty);
      return;
    }

    const metaParts = [
      `Priority: ${task.priority || "medium"}`,
      `Difficulty: ${task.difficulty || "moderate"}`,
      task.estimated_minutes ? `${task.estimated_minutes} min` : null,
      `Current: ${formatReadableDate(task.scheduled_date)}`,
      task.due_at ? `Due: ${formatReadableDate(String(task.due_at).slice(0, 10))}` : null,
    ].filter(Boolean);

    const metaLine = document.createElement("span");
    metaLine.textContent = metaParts.join(" · ");

    const bestLabel = document.createElement("strong");
    bestLabel.textContent = "Best open days:";

    const chipsWrap = document.createElement("div");
    chipsWrap.className = "schedule-overview-chips";
    const pickedDate = window.ProgressaDatePicker ? window.ProgressaDatePicker.getValue(rescheduleDateInput) : "";

    getBestOpenDays(task).forEach((day) => {
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = "overview-day-chip";
      if (pickedDate === day.date) chip.classList.add("is-active");
      chip.dataset.overviewDate = day.date;
      chip.textContent = `${formatReadableDate(day.date)} (${day.taskCount === 0 ? "Free" : `${day.taskCount} task${day.taskCount > 1 ? "s" : ""}`})`;
      chipsWrap.appendChild(chip);
    });

    rescheduleOverview.append(metaLine, bestLabel, chipsWrap);
  }

  function renderScheduleDraft(statusMessage = "", isError = false) {
    if (!rescheduleBox) return;
    rescheduleBox.replaceChildren();

    if (!scheduleDraft) {
      if (statusMessage) {
        rescheduleBox.hidden = false;
        const msg = document.createElement("span");
        msg.textContent = statusMessage;
        if (isError) msg.style.color = "var(--red-deep)";
        rescheduleBox.appendChild(msg);
      } else {
        rescheduleBox.hidden = true;
      }
      return;
    }

    const task = tasks.find((t) => String(t.id) === String(scheduleDraft.taskId));
    if (!task) {
      scheduleDraft = null;
      rescheduleBox.hidden = true;
      return;
    }

    rescheduleBox.hidden = false;
    const today = dateKey(new Date());
    const validFuture = isValidDateKey(scheduleDraft.targetDate) && scheduleDraft.targetDate >= today;

    const badge = document.createElement("strong");
    const modeLabel =
      scheduleDraft.source === "ai_accepted"
        ? "AI suggestion — review before saving"
        : scheduleDraft.aiSuggestedDate
          ? "Edited schedule — review before saving"
          : "Manual reschedule — review before saving";
    badge.textContent = modeLabel;

    const moveLine = document.createElement("span");
    moveLine.textContent = `Move "${task.title}": ${formatReadableDate(task.scheduled_date)} → ${validFuture ? formatReadableDate(scheduleDraft.targetDate) : scheduleDraft.targetDate || "Invalid date"}`;
    rescheduleBox.append(badge, moveLine);

    if (scheduleDraft.reason) {
      const reasonEl = document.createElement("span");
      reasonEl.textContent = scheduleDraft.reason;
      rescheduleBox.appendChild(reasonEl);
    }

    if (validFuture) {
      const load = getDayWorkload(scheduleDraft.targetDate, task.id);
      const loadEl = document.createElement("span");
      loadEl.textContent = `${formatReadableDate(scheduleDraft.targetDate)} workload: ${formatWorkloadLabel(load)}.`;
      rescheduleBox.appendChild(loadEl);

      const dueKey = task.due_at ? String(task.due_at).slice(0, 10) : "";
      if (dueKey && isValidDateKey(dueKey) && scheduleDraft.targetDate > dueKey) {
        const dueWarn = document.createElement("span");
        dueWarn.textContent = `Note: This is after the task deadline (${formatReadableDate(dueKey)}).`;
        rescheduleBox.appendChild(dueWarn);
      }
    } else if (scheduleDraft.targetDate) {
      const warn = document.createElement("span");
      warn.textContent = "Choose today or a future date in New date above before confirming.";
      rescheduleBox.appendChild(warn);
    }

    const editHint = document.createElement("span");
    editHint.textContent = "Change New date above to adjust, or confirm below to save.";
    rescheduleBox.appendChild(editHint);

    if (statusMessage) {
      const errEl = document.createElement("span");
      errEl.textContent = statusMessage;
      rescheduleBox.appendChild(errEl);
    }

    const actions = document.createElement("div");
    actions.className = "schedule-confirm-actions";

    if (validFuture) {
      const confirmBtn = document.createElement("button");
      confirmBtn.type = "button";
      confirmBtn.id = "confirm-schedule";
      confirmBtn.className = "schedule-confirm-btn";
      confirmBtn.textContent = "Confirm reschedule";
      actions.appendChild(confirmBtn);
    }

    const cancelBtn = document.createElement("button");
    cancelBtn.type = "button";
    cancelBtn.id = "cancel-schedule";
    cancelBtn.className = "schedule-cancel-btn";
    cancelBtn.textContent = "Cancel";
    actions.appendChild(cancelBtn);

    rescheduleBox.appendChild(actions);
  }

  function populateRescheduleTasks() {
    if (!rescheduleTaskSelect) return;
    const previousValue = rescheduleTaskSelect.value;
    const eligible = getReschedulableTasks();
    rescheduleTaskSelect.replaceChildren();

    if (!eligible.length) {
      rescheduleTaskSelect.add(new Option("No reschedulable tasks", ""));
      rescheduleTaskSelect.disabled = true;
      if (previewManualBtn) previewManualBtn.disabled = true;
      if (aiSuggestBtn) aiSuggestBtn.disabled = true;
      renderScheduleOverview();
      return;
    }

    rescheduleTaskSelect.disabled = false;
    if (previewManualBtn) previewManualBtn.disabled = false;
    if (aiSuggestBtn) aiSuggestBtn.disabled = false;

    eligible.forEach((task) => {
      const label = `${task.title}${task.scheduled_date ? ` (${formatReadableDate(task.scheduled_date)})` : " (Unscheduled)"}`;
      rescheduleTaskSelect.add(new Option(label, String(task.id)));
    });

    if (previousValue && eligible.some((t) => String(t.id) === String(previousValue))) {
      rescheduleTaskSelect.value = previousValue;
    } else {
      const dayMatch = eligible.find((t) => taskOccursOn(t, selectedDate));
      rescheduleTaskSelect.value = String((dayMatch || eligible[0]).id);
    }

    const currentTask = getSelectedRescheduleTask();
    if (currentTask && rescheduleDateInput && window.ProgressaDatePicker) {
      const existingVal = window.ProgressaDatePicker.getValue(rescheduleDateInput);
      if (!existingVal) {
        const best = getBestOpenDays(currentTask)[0];
        if (best) window.ProgressaDatePicker.setValue(rescheduleDateInput, best.date);
      }
    }
    renderScheduleOverview();
  }

  async function loadTasks() {
    try {
      tasks = await fetchTasks();
      taskLoadError = "";
    } catch (error) {
      taskLoadError = error.message || "Please try again.";
    }
    renderCalendar();
    renderAgenda();
    populateRescheduleTasks();
  }

  window.addEventListener("progressa:task-created", loadTasks);

  document.getElementById("previous-month").addEventListener("click", () => {
    displayedMonth = new Date(displayedMonth.getFullYear(), displayedMonth.getMonth() - 1, 1);
    renderCalendar();
  });
  document.getElementById("next-month").addEventListener("click", () => {
    displayedMonth = new Date(displayedMonth.getFullYear(), displayedMonth.getMonth() + 1, 1);
    renderCalendar();
  });
  document.getElementById("agenda-add-task").addEventListener("click", () => {
    if (dateKey(selectedDate) < dateKey(new Date())) {
      selectedDate = new Date();
      displayedMonth = new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1);
      renderCalendar();
      renderAgenda();
    }
    window.dispatchEvent(new CustomEvent("progressa:open-task-composer", {
      detail: { mode: "manual", scheduledDate: dateKey(selectedDate) },
    }));
  });
  if (rescheduleTaskSelect) {
    rescheduleTaskSelect.addEventListener("change", () => {
      scheduleDraft = null;
      renderScheduleDraft();
      const task = getSelectedRescheduleTask();
      if (task && rescheduleDateInput && window.ProgressaDatePicker) {
        const best = getBestOpenDays(task)[0];
        if (best) window.ProgressaDatePicker.setValue(rescheduleDateInput, best.date);
      }
      renderScheduleOverview();
    });
  }

  if (rescheduleDateInput) {
    rescheduleDateInput.addEventListener("change", () => {
      renderScheduleOverview();
      if (scheduleDraft) {
        const picked = window.ProgressaDatePicker.getValue(rescheduleDateInput);
        scheduleDraft.targetDate = picked;
        scheduleDraft.source =
          scheduleDraft.aiSuggestedDate && picked === scheduleDraft.aiSuggestedDate
            ? "ai_accepted"
            : "manual";
        renderScheduleDraft();
      }
    });
  }

  if (rescheduleOverview) {
    rescheduleOverview.addEventListener("click", (event) => {
      const chip = event.target.closest("[data-overview-date]");
      if (!chip) return;
      const task = getSelectedRescheduleTask();
      const chosenDate = chip.dataset.overviewDate;
      if (!task || !chosenDate) return;
      if (rescheduleDateInput && window.ProgressaDatePicker) {
        window.ProgressaDatePicker.setValue(rescheduleDateInput, chosenDate);
      }
      renderScheduleOverview();
      const load = getDayWorkload(chosenDate, task.id);
      scheduleDraft = {
        taskId: task.id,
        targetDate: chosenDate,
        source: "manual",
        aiSuggestedDate: null,
        reason: `Selected from open-day overview (${formatWorkloadLabel(load)}).`,
      };
      renderScheduleDraft();
    });
  }

  if (previewManualBtn) {
    previewManualBtn.addEventListener("click", () => {
      const task = getSelectedRescheduleTask();
      if (!task) return;
      const picked = window.ProgressaDatePicker ? window.ProgressaDatePicker.getValue(rescheduleDateInput) : "";
      if (!picked || !isValidDateKey(picked) || picked < dateKey(new Date())) {
        scheduleDraft = null;
        renderScheduleDraft("Choose today or a future date in New date first.", true);
        return;
      }
      const load = getDayWorkload(picked, task.id);
      scheduleDraft = {
        taskId: task.id,
        targetDate: picked,
        source: "manual",
        aiSuggestedDate: null,
        reason: `Manual date selection (${formatWorkloadLabel(load)}).`,
      };
      renderScheduleDraft();
    });
  }

  document.getElementById("schedule-ai-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const task = getSelectedRescheduleTask();
    if (!task) {
      renderScheduleDraft("Select a task to reschedule first.", true);
      return;
    }

    const input = document.getElementById("free-time");
    const freeText = input.value.trim();
    const upcomingDays = buildUpcomingDaysSummary(task.id, 14);
    const today = dateKey(new Date());

    if (aiSuggestBtn) aiSuggestBtn.disabled = true;
    rescheduleBox.hidden = false;
    rescheduleBox.textContent = "Checking your task info & open days with AI…";

    try {
      const result = await fetchScheduleAI(
        freeText || "Suggest the best open future date based on this task's details and my existing workload.",
        {
          today,
          task: {
            id: task.id,
            title: task.title,
            priority: task.priority,
            difficulty: task.difficulty,
            estimatedMinutes: task.estimated_minutes,
            scheduledDate: task.scheduled_date,
            dueAt: task.due_at,
          },
          upcomingDays,
        }
      );

      const recommendedDate = String(result.recommendedDate || "").trim().slice(0, 10);
      const validFuture = isValidDateKey(recommendedDate) && recommendedDate >= today;

      if (validFuture && rescheduleDateInput && window.ProgressaDatePicker) {
        window.ProgressaDatePicker.setValue(rescheduleDateInput, recommendedDate);
        renderScheduleOverview();
      }

      scheduleDraft = {
        taskId: task.id,
        targetDate: validFuture
          ? recommendedDate
          : (window.ProgressaDatePicker ? window.ProgressaDatePicker.getValue(rescheduleDateInput) : ""),
        source: validFuture ? "ai_accepted" : "manual",
        aiSuggestedDate: validFuture ? recommendedDate : null,
        reason: result.reason || "",
      };

      const warnMsg = !recommendedDate
        ? "AI did not return a date — choose a date manually above."
        : !isValidDateKey(recommendedDate)
          ? `AI returned an invalid date ("${recommendedDate}") — adjust New date above.`
          : recommendedDate < today
            ? `AI suggested a past date (${recommendedDate}) — adjust New date above.`
            : "";

      renderScheduleDraft(warnMsg, Boolean(warnMsg));
    } catch (error) {
      scheduleDraft = null;
      renderScheduleDraft(
        `AI suggestion unavailable (${error.message}). You can still pick an open day or date manually above.`,
        true
      );
    } finally {
      if (aiSuggestBtn) aiSuggestBtn.disabled = false;
    }
  });

  rescheduleBox.addEventListener("click", async (event) => {
    if (event.target.id === "cancel-schedule") {
      scheduleDraft = null;
      renderScheduleDraft();
      return;
    }
    if (event.target.id !== "confirm-schedule" || !scheduleDraft) return;
    const draft = scheduleDraft;
    const today = dateKey(new Date());
    if (!isValidDateKey(draft.targetDate) || draft.targetDate < today) {
      renderScheduleDraft("Choose today or a future date before confirming.", true);
      return;
    }
    const task = tasks.find((t) => String(t.id) === String(draft.taskId));
    event.target.disabled = true;
    try {
      await updateTask(draft.taskId, {
        scheduledDate: draft.targetDate,
        changeSource: draft.source,
        reason: draft.reason || (draft.source === "ai_accepted"
          ? "Confirmed AI schedule recommendation"
          : "Confirmed manual reschedule from Calendar"),
      });
      const movedLabel = formatReadableDate(draft.targetDate);
      scheduleDraft = null;
      await loadTasks();
      renderScheduleDraft(`Saved: "${task?.title || "Task"}" moved to ${movedLabel}.`);
    } catch (error) {
      event.target.disabled = false;
      renderScheduleDraft(`Could not apply the schedule: ${error.message}`, true);
    }
  });

  loadTasks();
})();
