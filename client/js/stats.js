(function () {
  const circle = document.getElementById("completion-ring");
  const circumference = 2 * Math.PI * 66;
  const chart = document.getElementById("progress-chart");
  const rangeButtons = [...document.querySelectorAll("[data-stats-range]")];
  const dayFormatter = new Intl.DateTimeFormat(undefined, { weekday: "short" });
  let chartRange = "days";
  let latestTasks = [];

  function localDateKey(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }

  function dateFromKey(key) {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key || "");
    if (!match) return null;
    const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12);
    return localDateKey(date) === key ? date : null;
  }

  function shiftDateKey(key, amount) {
    const date = dateFromKey(key);
    if (!date) return "";
    date.setDate(date.getDate() + amount);
    return localDateKey(date);
  }

  function normalizeActivityDate(value) {
    if (typeof value !== "string" || !value) return "";
    if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      return dateFromKey(value) ? value : "";
    }
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "" : localDateKey(date);
  }

  function getWeekStart(key) {
    const date = dateFromKey(key);
    if (!date) return "";
    const mondayOffset = (date.getDay() + 6) % 7;
    return shiftDateKey(key, -mondayOffset);
  }

  function collectActivity(tasks) {
    const events = [];
    tasks.forEach((task) => {
      const recurring = ["daily", "weekly"].includes(task.task_type);
      const completionDates = recurring && Array.isArray(task.completion_dates)
        ? [...new Set(task.completion_dates.map(normalizeActivityDate).filter(Boolean))]
        : [];
      if (completionDates.length) {
        completionDates.forEach((date) => events.push({ date, kind: "completed" }));
      } else if (task.status === "completed") {
        const date = normalizeActivityDate(task.completed_at || task.updated_at);
        if (date) events.push({ date, kind: "completed" });
      }

      if (task.task_type === "progressive" && Array.isArray(task.progress_entries)) {
        task.progress_entries.forEach((entry) => {
          const date = normalizeActivityDate(entry.date);
          if (date) events.push({ date, kind: "goal" });
        });
      }
    });
    return events;
  }

  function countEvents(events, start, end, kind) {
    return events.filter((event) =>
      event.date >= start && event.date <= end && (!kind || event.kind === kind)
    ).length;
  }

  function formatDate(key, options) {
    const date = dateFromKey(key);
    return date ? new Intl.DateTimeFormat(undefined, options).format(date) : "";
  }

  function formatWeekRange(start) {
    const end = shiftDateKey(start, 6);
    const options = { month: "short", day: "numeric" };
    return `${formatDate(start, options)}–${formatDate(end, options)}`;
  }

  function createBucket(key, end, label, events) {
    return {
      key,
      label,
      completed: countEvents(events, key, end, "completed"),
      goals: countEvents(events, key, end, "goal"),
    };
  }

  function getChartBuckets(events, range) {
    const today = localDateKey(new Date());
    if (range === "weeks") {
      const thisWeek = getWeekStart(today);
      return Array.from({ length: 4 }, (_, index) => {
        const start = shiftDateKey(thisWeek, (index - 3) * 7);
        const end = shiftDateKey(start, 6);
        return createBucket(start, end > today ? today : end, formatDate(start, { month: "short", day: "numeric" }), events);
      });
    }

    return Array.from({ length: 7 }, (_, index) => {
      const key = shiftDateKey(today, index - 6);
      return createBucket(key, key, `${dayFormatter.format(dateFromKey(key))} ${dateFromKey(key).getDate()}`, events);
    });
  }

  function svgElement(name, attributes) {
    const element = document.createElementNS("http://www.w3.org/2000/svg", name);
    Object.entries(attributes).forEach(([key, value]) => element.setAttribute(key, String(value)));
    return element;
  }

  function renderSeries(series, buckets, points, maxValue) {
    const plot = { left: 54, right: 780, top: 24, bottom: 198 };
    const xStep = (plot.right - plot.left) / Math.max(1, buckets.length - 1);
    const coordinates = points.map((value, index) => ({
      x: plot.left + index * xStep,
      y: plot.bottom - (value / maxValue) * (plot.bottom - plot.top),
      value,
      label: buckets[index].label,
    }));
    const line = svgElement("polyline", {
      class: `progress-chart-series ${series}`,
      points: coordinates.map(({ x, y }) => `${x},${y}`).join(" "),
    });
    chart.appendChild(line);

    coordinates.forEach(({ x, y, value, label }) => {
      const point = svgElement("circle", {
        class: `progress-chart-point ${series}`,
        cx: x,
        cy: y,
        r: 4,
      });
      const title = svgElement("title", {});
      title.textContent = `${series === "completed-series" ? "Tasks completed" : "Goal updates"}, ${label}: ${value}`;
      point.appendChild(title);
      chart.appendChild(point);
    });
  }

  function renderChart(events) {
    const buckets = getChartBuckets(events, chartRange);
    const values = buckets.flatMap((bucket) => [bucket.completed, bucket.goals]);
    const maxValue = Math.max(1, ...values);
    const plot = { left: 54, right: 780, top: 24, bottom: 198 };
    chart.replaceChildren();

    const title = svgElement("title", { id: "progress-chart-svg-title" });
    title.textContent = chartRange === "days" ? "Activity over the last 7 days" : "Activity over the last 4 weeks";
    const description = svgElement("desc", { id: "progress-chart-svg-description" });
    description.textContent = "The red line shows completed tasks. The green line shows progressive-goal updates.";
    chart.append(title, description);
    chart.setAttribute("aria-labelledby", "progress-chart-svg-title progress-chart-svg-description");
    chart.setAttribute("aria-label", title.textContent);

    [...new Set([0, Math.round(maxValue / 2), maxValue])].forEach((value) => {
      const y = plot.bottom - (value / maxValue) * (plot.bottom - plot.top);
      chart.appendChild(svgElement("line", {
        class: "progress-chart-grid",
        x1: plot.left,
        x2: plot.right,
        y1: y,
        y2: y,
      }));
      const tick = svgElement("text", {
        class: "progress-chart-axis-label",
        x: plot.left - 12,
        y: y + 4,
        "text-anchor": "end",
      });
      tick.textContent = String(value);
      chart.appendChild(tick);
    });

    buckets.forEach((bucket, index) => {
      const x = plot.left + index * ((plot.right - plot.left) / Math.max(1, buckets.length - 1));
      const label = svgElement("text", {
        class: "progress-chart-axis-label",
        x,
        y: 228,
        "text-anchor": "middle",
      });
      label.textContent = bucket.label;
      chart.appendChild(label);
    });

    renderSeries("completed-series", buckets, buckets.map((bucket) => bucket.completed), maxValue);
    renderSeries("goal-series", buckets, buckets.map((bucket) => bucket.goals), maxValue);

    const completed = buckets.reduce((sum, bucket) => sum + bucket.completed, 0);
    const goals = buckets.reduce((sum, bucket) => sum + bucket.goals, 0);
    const rangeLabel = chartRange === "days" ? "the last 7 days" : "the last 4 calendar weeks";
    document.getElementById("progress-chart-summary").textContent =
      `${rangeLabel}: ${completed} ${completed === 1 ? "task" : "tasks"} completed and ${goals} ${goals === 1 ? "goal update" : "goal updates"}.`;
  }

  function renderInsights(events) {
    const today = localDateKey(new Date());
    const thisWeekStart = getWeekStart(today);
    const weekEnd = shiftDateKey(thisWeekStart, 6);
    document.getElementById("week-completed").textContent =
      String(countEvents(events, thisWeekStart, today, "completed"));
    document.getElementById("week-goal-updates").textContent =
      String(countEvents(events, thisWeekStart, today, "goal"));

    const historyStart = shiftDateKey(thisWeekStart, -84);
    const historyEvents = events.filter((event) =>
      event.date >= historyStart && event.date < thisWeekStart
    );
    const weekdayCounts = Array(7).fill(0);
    const weekCounts = new Map();
    historyEvents.forEach((event) => {
      const date = dateFromKey(event.date);
      if (!date) return;
      const monday = getWeekStart(event.date);
      weekdayCounts[(date.getDay() + 6) % 7] += 1;
      weekCounts.set(monday, (weekCounts.get(monday) || 0) + 1);
    });

    const maxDay = Math.max(0, ...weekdayCounts);
    const bestDays = weekdayCounts
      .map((count, index) => ({ count, index }))
      .filter((entry) => maxDay > 0 && entry.count === maxDay)
      .map((entry) => dayFormatter.format(new Date(2024, 0, 1 + entry.index)));
    document.getElementById("best-activity-day").textContent = bestDays.length ? bestDays.join(", ") : "—";
    document.getElementById("best-activity-day-count").textContent = maxDay
      ? `${maxDay} ${maxDay === 1 ? "activity" : "activities"} · last 12 full weeks`
      : "No activity logged in the last 12 full weeks";

    let bestWeek = null;
    weekCounts.forEach((count, start) => {
      if (!bestWeek || count > bestWeek.count) bestWeek = { start, count };
    });
    document.getElementById("best-activity-week").textContent =
      bestWeek ? formatWeekRange(bestWeek.start) : "—";
    document.getElementById("best-activity-week-count").textContent = bestWeek
      ? `${bestWeek.count} activities · tasks + goal updates`
      : "No activity logged in the last 12 full weeks";

    const currentWeekLabel = `${formatDate(thisWeekStart, { month: "short", day: "numeric" })}–${formatDate(weekEnd, { month: "short", day: "numeric" })}`;
    document.getElementById("week-completed").closest("article").querySelector("small").textContent =
      `${currentWeekLabel} · Monday–Sunday`;
    document.getElementById("week-goal-updates").closest("article").querySelector("small").textContent =
      `${currentWeekLabel} · Monday–Sunday`;
  }

  function renderCategoryBars(tasks) {
    const container = document.getElementById("category-bars");
    container.replaceChildren();
    if (!tasks.length) {
      const empty = document.createElement("p");
      empty.className = "stats-empty";
      empty.textContent = "No tasks recorded yet.";
      container.appendChild(empty);
      return;
    }

    const categories = new Map();
    tasks.forEach((task) => {
      const name = task.category_name || "Other";
      if (!categories.has(name)) categories.set(name, { completed: 0, total: 0 });
      const values = categories.get(name);
      values.total += 1;
      if (task.status === "completed") values.completed += 1;
    });

    categories.forEach((values, name) => {
      const percent = values.total ? Math.round((values.completed / values.total) * 100) : 0;
      const row = document.createElement("div");
      row.className = "category-bar-row";
      const label = document.createElement("div");
      const title = document.createElement("strong");
      title.textContent = name;
      const count = document.createElement("span");
      count.textContent = `${values.completed}/${values.total} completed`;
      label.append(title, count);
      const track = document.createElement("div");
      track.className = "category-bar-track";
      const fill = document.createElement("span");
      fill.style.width = `${percent}%`;
      track.appendChild(fill);
      row.append(label, track);
      container.appendChild(row);
    });
  }

  function renderAccomplishments(tasks) {
    const list = document.getElementById("accomplishment-list");
    list.replaceChildren();
    const completed = tasks
      .filter((task) => task.status === "completed")
      .sort((a, b) => new Date(b.completed_at || b.updated_at || 0) - new Date(a.completed_at || a.updated_at || 0))
      .slice(0, 6);

    if (!completed.length) {
      const empty = document.createElement("li");
      empty.className = "stats-empty";
      empty.textContent = "Completed tasks will appear here.";
      list.appendChild(empty);
      return;
    }

    completed.forEach((task) => {
      const item = document.createElement("li");
      const check = document.createElement("span");
      check.className = "accomplishment-check";
      check.textContent = "✓";
      const details = document.createElement("div");
      const title = document.createElement("strong");
      title.textContent = task.title;
      const category = document.createElement("span");
      category.textContent = task.category_name || "Uncategorized";
      details.append(title, category);
      item.append(check, details);
      list.appendChild(item);
    });
  }

  async function loadStats() {
    const errorOutput = document.getElementById("stats-error");
    const refreshButton = document.getElementById("refresh-stats");
    refreshButton.disabled = true;
    errorOutput.hidden = true;
    try {
      const [tasks, pet] = await Promise.all([fetchTasks(), fetchPet()]);
      latestTasks = tasks;
      const completed = tasks.filter((task) => task.status === "completed").length;
      const pending = tasks.filter((task) => task.status === "pending" || task.status === "in_progress").length;
      const percent = tasks.length ? Math.round((completed / tasks.length) * 100) : 0;

      circle.style.strokeDasharray = `${circumference}`;
      circle.style.strokeDashoffset = `${circumference - (percent / 100) * circumference}`;
      document.getElementById("completion-percent").textContent = `${percent}%`;
      document.getElementById("completed-count").textContent = completed;
      document.getElementById("total-count").textContent = tasks.length;
      document.getElementById("stats-streak").textContent = pet.currentStreak || 0;
      document.getElementById("stats-xp").textContent = pet.experiencePoints || 0;
      document.getElementById("stats-pending").textContent = pending;

      renderCategoryBars(tasks);
      renderAccomplishments(tasks);
      const events = collectActivity(tasks);
      renderChart(events);
      renderInsights(events);
    } catch (error) {
      errorOutput.textContent = `Could not load your statistics: ${error.message}`;
      errorOutput.hidden = false;
    } finally {
      refreshButton.disabled = false;
    }
  }

  rangeButtons.forEach((button) => {
    button.addEventListener("click", () => {
      chartRange = button.dataset.statsRange;
      rangeButtons.forEach((rangeButton) => {
        const isActive = rangeButton === button;
        rangeButton.classList.toggle("is-active", isActive);
        rangeButton.setAttribute("aria-pressed", String(isActive));
      });
      renderChart(collectActivity(latestTasks));
    });
  });

  window.addEventListener("progressa:task-created", loadStats);
  document.getElementById("refresh-stats").addEventListener("click", loadStats);
  loadStats();
})();
