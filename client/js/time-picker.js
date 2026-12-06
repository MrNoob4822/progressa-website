(function () {
  const states = new WeakMap();
  let outsidePointerListenerAdded = false;

  function formatTime(value) {
    if (!value) return "Choose a time";
    const [hours, minutes] = value.split(":").map(Number);
    const date = new Date(2000, 0, 1, hours, minutes);
    return new Intl.DateTimeFormat(undefined, {
      hour: "numeric",
      minute: "2-digit",
    }).format(date);
  }

  function setValue(input, value) {
    if (!input) return;
    input.value = value || "";
    const state = states.get(input);
    if (!state) return;
    state.triggerLabel.textContent = formatTime(input.value);
    state.message.textContent = "";
    state.message.hidden = true;
    if (!input.value) {
      state.hour.value = "";
      state.minute.value = "";
      state.period.value = "";
      return;
    }

    const [hourValue, minuteValue] = input.value.split(":").map(Number);
    const period = hourValue >= 12 ? "PM" : "AM";
    const hour = hourValue % 12 || 12;
    state.hour.value = String(hour);
    state.minute.value = String(minuteValue).padStart(2, "0");
    state.period.value = period;
  }

  function createSelect(labelText, className) {
    const label = document.createElement("label");
    label.className = "time-picker-part";
    const caption = document.createElement("span");
    caption.textContent = labelText;
    const select = document.createElement("select");
    select.setAttribute("aria-label", labelText);
    select.className = className;
    label.append(caption, select);
    return { label, select };
  }

  function addOption(select, value, text) {
    select.add(new Option(text, value));
  }

  function initializePicker(picker) {
    const input = picker.querySelector(".time-picker-value");
    if (!input || states.has(input)) return;
    const trigger = picker.querySelector(".time-picker-trigger");
    const popover = picker.querySelector(".time-picker-popover");
    const triggerLabel = picker.querySelector(".time-picker-label");
    const message = picker.querySelector(".time-picker-message");
    const controls = picker.querySelector(".time-picker-controls");
    if (!trigger || !popover || !triggerLabel || !message || !controls) return;

    const { label: hourLabel, select: hour } = createSelect("Hour", "time-picker-hour");
    addOption(hour, "", "Hour");
    for (let value = 1; value <= 12; value += 1) addOption(hour, String(value), String(value));

    const { label: minuteLabel, select: minute } = createSelect("Minute", "time-picker-minute");
    addOption(minute, "", "Min");
    for (let value = 0; value < 60; value += 1) {
      const text = String(value).padStart(2, "0");
      addOption(minute, text, text);
    }

    const { label: periodLabel, select: period } = createSelect("AM or PM", "time-picker-period");
    addOption(period, "", "AM/PM");
    addOption(period, "AM", "AM");
    addOption(period, "PM", "PM");
    controls.replaceChildren(hourLabel, minuteLabel, periodLabel);

    const state = { picker, trigger, triggerLabel, popover, message, hour, minute, period };
    states.set(input, state);

    function positionPopover() {
      if (popover.hidden) return;
      const anchor = trigger.getBoundingClientRect();
      const bounds = popover.getBoundingClientRect();
      const margin = 12;
      const gap = 8;
      let left = anchor.right - bounds.width;
      left = Math.max(margin, Math.min(left, window.innerWidth - bounds.width - margin));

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
      trigger.setAttribute("aria-expanded", "false");
    }

    function showMessage(text) {
      message.textContent = text;
      message.hidden = false;
    }

    function open() {
      setValue(input, input.value);
      popover.hidden = false;
      trigger.setAttribute("aria-expanded", "true");
      positionPopover();
      hour.focus();
    }

    trigger.addEventListener("click", () => {
      if (popover.hidden) open();
      else close();
    });

    [hour, minute, period].forEach((select) => {
      select.addEventListener("change", () => {
        message.textContent = "";
        message.hidden = true;
      });
    });

    picker.querySelector("[data-time-clear]").addEventListener("click", () => {
      setValue(input, "");
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.dispatchEvent(new Event("change", { bubbles: true }));
      close();
      trigger.focus();
    });

    picker.querySelector("[data-time-apply]").addEventListener("click", () => {
      if (!hour.value || !minute.value || !period.value) {
        showMessage("Choose an hour, minute, and AM or PM.");
        (hour.value ? minute.value ? period : minute : hour).focus();
        return;
      }

      const hour24 = (Number(hour.value) % 12) + (period.value === "PM" ? 12 : 0);
      const value = `${String(hour24).padStart(2, "0")}:${minute.value}`;
      if (input.min && value < input.min) {
        showMessage("Choose a time later than now.");
        return;
      }

      setValue(input, value);
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.dispatchEvent(new Event("change", { bubbles: true }));
      close();
      trigger.focus();
    });

    popover.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        close();
        trigger.focus();
      }
    });
    state.position = positionPopover;
  }

  function repositionOpenPickers() {
    document.querySelectorAll("[data-time-picker] .time-picker-value").forEach((input) => {
      const state = states.get(input);
      if (state && !state.popover.hidden) state.position();
    });
  }

  function initialize(root = document) {
    root.querySelectorAll("[data-time-picker]").forEach(initializePicker);
    if (outsidePointerListenerAdded) return;
    outsidePointerListenerAdded = true;
    window.addEventListener("resize", repositionOpenPickers);
    document.addEventListener("scroll", repositionOpenPickers, true);
    document.addEventListener("pointerdown", (event) => {
      document.querySelectorAll("[data-time-picker] .time-picker-value").forEach((input) => {
        const state = states.get(input);
        if (state && !state.picker.contains(event.target)) {
          state.popover.hidden = true;
          state.trigger.setAttribute("aria-expanded", "false");
        }
      });
    });
  }

  function refresh(input) {
    const state = states.get(input);
    if (state) setValue(input, input.value);
  }

  window.ProgressaTimePicker = { initialize, refresh, setValue };
  initialize();
})();
