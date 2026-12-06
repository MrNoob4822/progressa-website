(function () {
  const states = new WeakMap();
  let outsidePointerListenerAdded = false;

  function localDateKey(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }

  function getValue(input) {
    return input.dataset.isoDate || "";
  }

  function setValue(input, value) {
    input.dataset.isoDate = value || "";
    input.value = value
      ? new Intl.DateTimeFormat(undefined, {
        weekday: "short",
        month: "short",
        day: "numeric",
        year: "numeric",
      }).format(new Date(`${value}T12:00:00`))
      : "";
    input.setCustomValidity("");
    const state = states.get(input);
    if (state) state.month = null;
  }

  function createDatePicker(input) {
    if (states.has(input)) return;
    const picker = input.closest(".date-picker");
    if (!picker) return;

    const popover = document.createElement("div");
    popover.className = "date-picker-popover";
    popover.id = `${input.id}-calendar`;
    popover.setAttribute("role", "dialog");
    popover.setAttribute("aria-label", "Choose a date");
    popover.hidden = true;
    picker.appendChild(popover);
    input.setAttribute("aria-controls", popover.id);

    const state = { month: null, render: null, close: null, position: null, picker };
    states.set(input, state);

    function positionPopover() {
      if (popover.hidden) return;
      const anchor = input.getBoundingClientRect();
      const bounds = popover.getBoundingClientRect();
      const margin = 12;
      const gap = 8;
      let left = anchor.left;
      if (left + bounds.width > window.innerWidth - margin) {
        left = window.innerWidth - bounds.width - margin;
      }
      left = Math.max(margin, left);

      const spaceBelow = window.innerHeight - anchor.bottom - margin;
      const spaceAbove = anchor.top - margin;
      let top = spaceBelow >= bounds.height || spaceBelow >= spaceAbove
        ? anchor.bottom + gap
        : anchor.top - bounds.height - gap;
      top = Math.max(margin, Math.min(top, window.innerHeight - bounds.height - margin));
      popover.style.left = `${left}px`;
      popover.style.top = `${top}px`;
    }

    function close() {
      popover.hidden = true;
      input.setAttribute("aria-expanded", "false");
    }

    function render(focusSelector = "") {
      const selectedDate = getValue(input);
      const minimum = input.dataset.minDate || "";
      const initialDate = minimum && (!selectedDate || selectedDate < minimum)
        ? minimum
        : selectedDate || localDateKey(new Date());
      const initialMonth = new Date(`${initialDate}T12:00:00`);
      const minimumDate = minimum ? new Date(`${minimum}T12:00:00`) : null;
      const minimumMonth = minimumDate
        ? new Date(minimumDate.getFullYear(), minimumDate.getMonth(), 1)
        : null;
      const month = state.month && (!minimumMonth || state.month >= minimumMonth)
        ? state.month
        : new Date(initialMonth.getFullYear(), initialMonth.getMonth(), 1);
      state.month = month;
      const previousMonth = new Date(month.getFullYear(), month.getMonth() - 1, 1);
      const lastPreviousDay = new Date(month.getFullYear(), month.getMonth(), 0);
      const header = document.createElement("div");
      header.className = "date-picker-header";

      const previous = document.createElement("button");
      previous.type = "button";
      previous.className = "date-picker-nav date-picker-prev";
      previous.setAttribute("aria-label", "Previous month");
      previous.textContent = "‹";
      previous.disabled = Boolean(minimumDate && lastPreviousDay < minimumDate);
      previous.addEventListener("click", () => {
        state.month = previousMonth;
        render(".date-picker-prev");
      });

      const monthLabel = document.createElement("strong");
      monthLabel.className = "date-picker-month";
      monthLabel.setAttribute("aria-live", "polite");
      monthLabel.textContent = new Intl.DateTimeFormat(undefined, {
        month: "long",
        year: "numeric",
      }).format(month);

      const next = document.createElement("button");
      next.type = "button";
      next.className = "date-picker-nav date-picker-next";
      next.setAttribute("aria-label", "Next month");
      next.textContent = "›";
      next.addEventListener("click", () => {
        state.month = new Date(month.getFullYear(), month.getMonth() + 1, 1);
        render(".date-picker-next");
      });
      header.append(previous, monthLabel, next);

      const weekdayRow = document.createElement("div");
      weekdayRow.className = "date-picker-weekdays";
      ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].forEach((weekday) => {
        const label = document.createElement("span");
        label.textContent = weekday;
        weekdayRow.appendChild(label);
      });

      const days = document.createElement("div");
      days.className = "date-picker-days";
      const firstOfMonth = new Date(month.getFullYear(), month.getMonth(), 1);
      const firstVisible = new Date(month.getFullYear(), month.getMonth(), 1 - firstOfMonth.getDay());
      for (let index = 0; index < 42; index += 1) {
        const date = new Date(firstVisible);
        date.setDate(firstVisible.getDate() + index);
        const dateKey = localDateKey(date);
        const button = document.createElement("button");
        button.type = "button";
        button.className = "date-picker-day";
        button.textContent = String(date.getDate());
        button.setAttribute("aria-label", new Intl.DateTimeFormat(undefined, {
          weekday: "long",
          month: "long",
          day: "numeric",
          year: "numeric",
        }).format(date));
        if (date.getMonth() !== month.getMonth()) button.classList.add("is-outside-month");
        if (dateKey === localDateKey(new Date())) button.classList.add("is-today");
        if (dateKey === selectedDate) button.classList.add("is-selected");
        button.disabled = Boolean(minimum && dateKey < minimum);
        button.addEventListener("click", () => {
          setValue(input, dateKey);
          close();
          input.dispatchEvent(new Event("input", { bubbles: true }));
          input.dispatchEvent(new Event("change", { bubbles: true }));
          input.focus();
        });
        days.appendChild(button);
      }

      const footer = document.createElement("div");
      footer.className = "date-picker-footer";
      const today = document.createElement("button");
      today.type = "button";
      today.className = "date-picker-today";
      today.textContent = "Today";
      today.disabled = Boolean(minimum && localDateKey(new Date()) < minimum);
      today.addEventListener("click", () => {
        setValue(input, localDateKey(new Date()));
        close();
        input.dispatchEvent(new Event("input", { bubbles: true }));
        input.dispatchEvent(new Event("change", { bubbles: true }));
        input.focus();
      });

      const clear = document.createElement("button");
      clear.type = "button";
      clear.className = "date-picker-clear";
      clear.textContent = "Clear";
      clear.addEventListener("click", () => {
        setValue(input, "");
        if (input.id === "task-due-date" && window.ProgressaTimePicker) {
          window.ProgressaTimePicker.setValue(document.getElementById("task-due-time"), "");
        }
        close();
        input.dispatchEvent(new Event("input", { bubbles: true }));
        input.dispatchEvent(new Event("change", { bubbles: true }));
        input.focus();
      });
      footer.append(today, clear);
      popover.replaceChildren(header, weekdayRow, days, footer);
      positionPopover();
      if (focusSelector) popover.querySelector(focusSelector)?.focus();
    }

    function open() {
      state.month = null;
      render();
      popover.hidden = false;
      input.setAttribute("aria-expanded", "true");
      positionPopover();
      popover.querySelector(".date-picker-day:not(:disabled)")?.focus();
    }

    input.addEventListener("click", open);
    input.addEventListener("keydown", (event) => {
      if (["Enter", " ", "ArrowDown"].includes(event.key)) {
        event.preventDefault();
        if (popover.hidden) open();
      } else if (event.key === "Escape" && !popover.hidden) {
        close();
      }
    });
    popover.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        close();
        input.focus();
      }
    });
    state.render = render;
    state.close = close;
    state.position = positionPopover;
  }

  function repositionOpenPickers() {
    document.querySelectorAll(".date-picker-input").forEach((input) => {
      const state = states.get(input);
      if (state && !state.picker.querySelector(".date-picker-popover").hidden) state.position();
    });
  }

  function initialize(root = document) {
    root.querySelectorAll(".date-picker-input").forEach(createDatePicker);
    if (outsidePointerListenerAdded) return;
    outsidePointerListenerAdded = true;
    window.addEventListener("resize", repositionOpenPickers);
    document.addEventListener("scroll", repositionOpenPickers, true);
    document.addEventListener("pointerdown", (event) => {
      document.querySelectorAll(".date-picker-input").forEach((input) => {
        const state = states.get(input);
        if (state && !state.picker.contains(event.target)) state.close();
      });
    });
  }

  function refresh(input) {
    states.get(input)?.render();
  }

  function refreshAll(root = document) {
    root.querySelectorAll(".date-picker-input").forEach(refresh);
  }

  window.ProgressaDatePicker = { getValue, initialize, refresh, refreshAll, setValue };
})();
