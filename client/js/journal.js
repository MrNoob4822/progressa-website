(function () {
  const form = document.getElementById("journal-form");
  const dialog = document.getElementById("journal-dialog");
  const feed = document.getElementById("journal-feed");
  const template = document.getElementById("journal-entry-template");
  const pageStatus = document.getElementById("journal-status");
  const dialogStatus = document.getElementById("journal-notice");
  const contentInput = document.getElementById("entry-content");
  const titleInput = document.getElementById("entry-title");
  const dateInput = document.getElementById("entry-date");
  const moodInput = document.getElementById("entry-mood");
  const aiToggle = document.getElementById("entry-ai-toggle");
  const saveButton = document.getElementById("save-entry-button");
  const detailDialog = document.getElementById("journal-detail-dialog");
  const detailTitle = document.getElementById("journal-detail-title");
  const detailMeta = document.getElementById("journal-detail-meta");
  const detailContent = document.getElementById("journal-detail-content");
  const detailAiBox = document.getElementById("journal-detail-ai-box");
  const detailAiText = document.getElementById("journal-detail-ai-text");
  const detailStatus = document.getElementById("journal-detail-status");
  const detailReflectBtn = document.getElementById("journal-detail-reflect");
  const detailEditBtn = document.getElementById("journal-detail-edit");
  const detailDeleteBtn = document.getElementById("journal-detail-delete");
  const selectedEntryIds = new Set();
  let entries = [];
  let editingEntryId = null;
  let viewingEntryId = null;
  let contentAttempted = false;

  function localDateKey(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }

  function setStatus(message, isError = false) {
    pageStatus.textContent = message;
    pageStatus.classList.toggle("is-error", isError);
    dialogStatus.textContent = message;
    dialogStatus.classList.toggle("is-error", isError);
  }

  function updateCharacterCount() {
    const count = contentInput.value.length;
    const emptyContent = !contentInput.value.trim();
    contentInput.setCustomValidity(
      emptyContent && contentAttempted ? "Write a few words before saving." : ""
    );
    document.getElementById("character-count").textContent = `${count.toLocaleString()} / 10,000`;
    document.getElementById("content-error").textContent =
      emptyContent && contentAttempted ? "Write a few words before saving." : "";
  }

  function resetForm() {
    form.reset();
    editingEntryId = null;
    contentAttempted = false;
    if (aiToggle) aiToggle.checked = true;
    document.getElementById("entry-form-title").textContent = "New entry";
    saveButton.innerHTML = 'Save entry <span aria-hidden="true">→</span>';
    document.getElementById("cancel-entry-edit").hidden = true;
    ProgressaDatePicker.setValue(dateInput, localDateKey(new Date()));
    dialogStatus.textContent = "";
    dialogStatus.classList.remove("is-error");
    updateCharacterCount();
  }

  function formatEntryDate(entryDate) {
    const date = new Date(`${entryDate}T12:00:00`);
    if (Number.isNaN(date.getTime())) return entryDate;
    return new Intl.DateTimeFormat(undefined, {
      weekday: "long",
      month: "long",
      day: "numeric",
      year: "numeric",
    }).format(date);
  }

  function formatCardDate(entryDate) {
    const date = new Date(`${entryDate}T12:00:00`);
    if (Number.isNaN(date.getTime())) return entryDate;
    return new Intl.DateTimeFormat(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
    }).format(date);
  }

  function renderEntries() {
    feed.replaceChildren();
    document.getElementById("entry-count").textContent = String(entries.length);
    if (!entries.length) {
      const empty = document.getElementById("journal-empty");
      feed.appendChild(empty);
      updateSelectionControls();
      return;
    }

    entries.forEach((entry) => {
      const card = template.content.firstElementChild.cloneNode(true);
      card.dataset.entryId = String(entry.id);
      const checkbox = card.querySelector(".record-checkbox");
      checkbox.value = String(entry.id);
      checkbox.checked = selectedEntryIds.has(String(entry.id));
      checkbox.setAttribute("aria-label", `Select ${entry.title || "journal entry"} for bulk actions`);

      const date = card.querySelector("time");
      date.dateTime = entry.entry_date;
      date.textContent = formatCardDate(entry.entry_date);
      const mood = card.querySelector(".mood-tag");
      mood.textContent = entry.mood || "";
      mood.hidden = !entry.mood;
      card.querySelector("h3").textContent = entry.title || "Untitled reflection";
      card.querySelector(".entry-card-content").textContent = entry.content;

      const aiBox = card.querySelector(".journal-ai-box");
      const aiText = card.querySelector(".journal-ai-text");
      const reflectBtn = card.querySelector('[data-action="reflect"]');
      if (aiBox && aiText) {
        if (entry.ai_reflection) {
          aiText.textContent = entry.ai_reflection;
          aiBox.hidden = false;
          if (reflectBtn) reflectBtn.hidden = true;
        } else {
          aiText.textContent = "";
          aiBox.hidden = true;
          if (reflectBtn) reflectBtn.hidden = false;
        }
      }

      const actionLabel = entry.title || "this journal entry";
      card.setAttribute("aria-label", `View ${actionLabel}`);
      card.querySelector('[data-action="view"]')?.setAttribute("aria-label", `View ${actionLabel}`);
      card.querySelector('[data-action="reflect"]')?.setAttribute("aria-label", `Reflect with AI on ${actionLabel}`);
      card.querySelector('[data-action="edit"]').setAttribute("aria-label", `Edit ${actionLabel}`);
      card.querySelector('[data-action="delete"]').setAttribute("aria-label", `Delete ${actionLabel}`);
      feed.appendChild(card);
    });
    if (detailDialog?.open && viewingEntryId !== null) {
      const current = entries.find((item) => String(item.id) === String(viewingEntryId));
      if (current) populateDetailModal(current);
    }
    updateSelectionControls();
  }

  function renderLoadError(error) {
    feed.replaceChildren();
    selectedEntryIds.clear();
    const state = document.createElement("div");
    state.className = "journal-empty";
    const title = document.createElement("strong");
    title.textContent = "Your journal couldn't be loaded.";
    const message = document.createElement("span");
    message.textContent = error.message;
    const retry = document.createElement("button");
    retry.className = "empty-action";
    retry.type = "button";
    retry.dataset.retryEntries = "";
    retry.textContent = "Try again";
    state.append(title, message, retry);
    feed.appendChild(state);
    updateSelectionControls();
  }

  function updateSelectionControls() {
    const checkboxes = [...feed.querySelectorAll(".record-checkbox")];
    checkboxes.forEach((checkbox) => {
      checkbox.checked = selectedEntryIds.has(checkbox.value);
    });
    const selectedVisible = checkboxes.filter((checkbox) => checkbox.checked).length;
    document.querySelector(".journal-toolbar .selection-count").textContent = `${selectedEntryIds.size} selected`;
    document.querySelector(".journal-toolbar .bulk-delete").disabled = selectedEntryIds.size === 0;
    const selectAll = document.getElementById("select-all-entries");
    selectAll.disabled = checkboxes.length === 0;
    selectAll.checked = checkboxes.length > 0 && selectedVisible === checkboxes.length;
    selectAll.indeterminate = selectedVisible > 0 && selectedVisible < checkboxes.length;
  }

  async function loadEntries() {
    try {
      entries = await fetchJournals(document.getElementById("journal-sort").value);
      renderEntries();
      return null;
    } catch (error) {
      renderLoadError(error);
      setStatus(`Could not load journal entries: ${error.message}`, true);
      return error;
    }
  }

  function populateDetailModal(entry) {
    if (!detailDialog || !entry) return;
    detailTitle.textContent = entry.title || "Untitled reflection";
    detailMeta.textContent = [formatEntryDate(entry.entry_date), entry.mood].filter(Boolean).join(" · ");
    detailContent.textContent = entry.content || "";
    if (entry.ai_reflection) {
      detailAiText.textContent = entry.ai_reflection;
      detailAiBox.hidden = false;
      detailReflectBtn.hidden = true;
    } else {
      detailAiText.textContent = "";
      detailAiBox.hidden = true;
      detailReflectBtn.hidden = false;
      detailReflectBtn.disabled = false;
      detailReflectBtn.textContent = "Reflect with AI";
    }
  }

  function openEntryForView(entryId) {
    const entry = entries.find((item) => String(item.id) === String(entryId));
    if (!entry || !detailDialog) return;
    viewingEntryId = entry.id;
    detailStatus.textContent = "";
    detailStatus.classList.remove("is-error");
    populateDetailModal(entry);
    if (!detailDialog.open) detailDialog.showModal();
  }

  async function reflectOnEntry(entry, triggerButton, modalStatus = null) {
    if (!entry) return;
    const prevText = triggerButton ? triggerButton.textContent : "Reflect with AI";
    if (triggerButton) {
      triggerButton.disabled = true;
      triggerButton.textContent = "Reflecting…";
    }
    if (modalStatus) {
      modalStatus.textContent = "Generating AI reflection…";
      modalStatus.classList.remove("is-error");
    }
    try {
      const aiRes = await fetchJournalAI(entry.content, {
        title: entry.title,
        mood: entry.mood,
        entryDate: entry.entry_date,
      });
      await updateJournal(entry.id, { aiReflection: aiRes.response });
      await loadEntries();
      setStatus("AI reflection saved to journal entry.");
      if (modalStatus) {
        modalStatus.textContent = "AI reflection saved.";
        modalStatus.classList.remove("is-error");
      }
    } catch (err) {
      if (triggerButton) {
        triggerButton.disabled = false;
        triggerButton.textContent = prevText;
      }
      setStatus(`Could not generate AI reflection: ${err.message}`, true);
      if (modalStatus) {
        modalStatus.textContent = `Could not generate AI reflection: ${err.message}`;
        modalStatus.classList.add("is-error");
      }
    }
  }

  function openEntryForEdit(entryId) {
    const entry = entries.find((item) => String(item.id) === String(entryId));
    if (!entry) return;
    resetForm();
    editingEntryId = entry.id;
    titleInput.value = entry.title || "";
    contentInput.value = entry.content || "";
    ProgressaDatePicker.setValue(dateInput, entry.entry_date || localDateKey(new Date()));
    moodInput.value = entry.mood || "";
    if (aiToggle) aiToggle.checked = !entry.ai_reflection;
    document.getElementById("entry-form-title").textContent = "Edit entry";
    saveButton.innerHTML = 'Save changes <span aria-hidden="true">→</span>';
    document.getElementById("cancel-entry-edit").hidden = false;
    updateCharacterCount();
    setStatus("Editing your journal entry.");
    dialog.showModal();
    titleInput.focus();
  }

  if (detailDialog) {
    document.getElementById("close-journal-detail")?.addEventListener("click", () => detailDialog.close());
    detailDialog.addEventListener("click", (event) => {
      if (event.target === detailDialog) detailDialog.close();
    });
    detailDialog.addEventListener("close", () => {
      viewingEntryId = null;
      detailStatus.textContent = "";
      detailStatus.classList.remove("is-error");
    });
    detailReflectBtn?.addEventListener("click", async () => {
      const entry = entries.find((item) => String(item.id) === String(viewingEntryId));
      if (entry) await reflectOnEntry(entry, detailReflectBtn, detailStatus);
    });
    detailEditBtn?.addEventListener("click", () => {
      const idToEdit = viewingEntryId;
      detailDialog.close();
      if (idToEdit !== null) openEntryForEdit(idToEdit);
    });
    detailDeleteBtn?.addEventListener("click", async () => {
      const entry = entries.find((item) => String(item.id) === String(viewingEntryId));
      if (!entry || !window.confirm(`Delete "${entry.title || "this journal entry"}"?`)) return;
      detailDeleteBtn.disabled = true;
      try {
        await deleteJournal(entry.id);
        selectedEntryIds.delete(String(entry.id));
        detailDialog.close();
        const refreshError = await loadEntries();
        setStatus(
          refreshError
            ? `Journal entry deleted, but the list could not be refreshed: ${refreshError.message}`
            : "Journal entry deleted.",
          Boolean(refreshError)
        );
      } catch (error) {
        detailStatus.textContent = `Could not delete journal entry: ${error.message}`;
        detailStatus.classList.add("is-error");
      } finally {
        detailDeleteBtn.disabled = false;
      }
    });
  }

  document.querySelectorAll("#open-journal-modal, #sidebar-create-entry").forEach((button) => {
    button.addEventListener("click", () => {
      resetForm();
      setStatus("");
    });
  });
  dialog.addEventListener("close", resetForm);
  document.getElementById("cancel-entry-edit").addEventListener("click", () => {
    resetForm();
    setStatus("Edit cancelled.");
    contentInput.focus();
  });
  contentInput.addEventListener("input", updateCharacterCount);
  document.getElementById("journal-sort").addEventListener("change", loadEntries);

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    contentAttempted = true;
    updateCharacterCount();
    if (!ProgressaDatePicker.getValue(dateInput)) {
      setStatus("Choose an entry date before saving.", true);
      dateInput.focus();
      return;
    }
    if (!form.reportValidity()) {
      return;
    }

    const wasEditing = Boolean(editingEntryId);
    const payload = {
      title: titleInput.value.trim(),
      content: contentInput.value.trim(),
      entryDate: ProgressaDatePicker.getValue(dateInput),
      mood: moodInput.value || null,
    };
    saveButton.disabled = true;
    setStatus(
      aiToggle?.checked
        ? "Getting AI reflection coach feedback…"
        : (wasEditing ? "Saving your changes…" : "Saving your entry…")
    );
    try {
      if (aiToggle?.checked) {
        try {
          const aiRes = await fetchJournalAI(payload.content, {
            title: payload.title,
            mood: payload.mood,
            entryDate: payload.entryDate,
          });
          if (aiRes?.response) payload.aiReflection = aiRes.response;
        } catch (aiErr) {
          console.warn("AI reflection unavailable:", aiErr);
        }
      }

      if (editingEntryId) await updateJournal(editingEntryId, payload);
      else await createJournal(payload);
      dialog.close();
      const refreshError = await loadEntries();
      let successMessage = wasEditing
        ? (payload.aiReflection ? "Journal entry & AI reflection updated." : "Journal entry updated.")
        : (payload.aiReflection ? "Journal entry & AI reflection saved." : "Journal entry saved.");
      if (refreshError) successMessage += ` The entry was saved, but the list could not be refreshed: ${refreshError.message}`;

      if (!wasEditing) {
        try {
          await recordPetActivity("journal");
        } catch (error) {
          successMessage += ` Streak activity could not be recorded: ${error.message}`;
        }
      }
      setStatus(
        successMessage,
        successMessage.includes("could not be recorded") || Boolean(refreshError)
      );
    } catch (error) {
      setStatus(`Could not save journal entry: ${error.message}`, true);
    } finally {
      saveButton.disabled = false;
    }
  });

  feed.addEventListener("change", (event) => {
    if (!event.target.matches(".record-checkbox")) return;
    if (event.target.checked) selectedEntryIds.add(event.target.value);
    else selectedEntryIds.delete(event.target.value);
    updateSelectionControls();
  });
  feed.addEventListener("click", async (event) => {
    if (event.target.closest("[data-retry-entries]")) {
      await loadEntries();
      return;
    }
    const card = event.target.closest("[data-entry-id]");
    const entry = entries.find((item) => String(item.id) === card?.dataset.entryId);
    if (!entry) return;

    const button = event.target.closest("[data-action]");
    if (!button) {
      if (!event.target.closest("button, a, input, label, details, summary")) {
        openEntryForView(entry.id);
      }
      return;
    }
    if (button.dataset.action === "view") {
      openEntryForView(entry.id);
      return;
    }
    if (button.dataset.action === "reflect") {
      await reflectOnEntry(entry, button);
      return;
    }
    if (button.dataset.action === "edit") {
      openEntryForEdit(entry.id);
      return;
    }
    if (button.dataset.action !== "delete" || !window.confirm(`Delete "${entry.title || "this journal entry"}"?`)) return;
    button.disabled = true;
    try {
      await deleteJournal(entry.id);
      selectedEntryIds.delete(String(entry.id));
      const refreshError = await loadEntries();
      setStatus(
        refreshError
          ? `Journal entry deleted, but the list could not be refreshed: ${refreshError.message}`
          : "Journal entry deleted.",
        Boolean(refreshError)
      );
    } catch (error) {
      button.disabled = false;
      setStatus(`Could not delete journal entry: ${error.message}`, true);
    }
  });

  feed.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    if (!event.target.matches(".journal-entry")) return;
    event.preventDefault();
    const entryId = event.target.dataset.entryId;
    if (entryId) openEntryForView(entryId);
  });

  document.getElementById("select-all-entries").addEventListener("change", (event) => {
    feed.querySelectorAll(".record-checkbox").forEach((checkbox) => {
      if (event.target.checked) selectedEntryIds.add(checkbox.value);
      else selectedEntryIds.delete(checkbox.value);
    });
    updateSelectionControls();
  });
  document.querySelector(".journal-toolbar .bulk-delete").addEventListener("click", async () => {
    const selectedIds = [...selectedEntryIds];
    if (!selectedIds.length || !window.confirm(`Delete ${selectedIds.length} selected journal entries?`)) return;
    const results = await Promise.allSettled(selectedIds.map((id) => deleteJournal(id)));
    const deletedIds = selectedIds.filter((id, index) => results[index].status === "fulfilled");
    deletedIds.forEach((id) => selectedEntryIds.delete(id));
    const failedCount = results.length - deletedIds.length;
    const refreshError = await loadEntries();
    setStatus(
      [
        failedCount ? `${deletedIds.length} entries deleted. ${failedCount} could not be deleted.` : `${deletedIds.length} entries deleted.`,
        refreshError ? `The list could not be refreshed: ${refreshError.message}` : "",
      ].filter(Boolean).join(" "),
      Boolean(failedCount || refreshError)
    );
  });

  document.querySelector(".journal-date-mark").textContent = new Intl.DateTimeFormat(undefined, {
    month: "long",
    year: "numeric",
  }).format(new Date());
  resetForm();
  loadEntries();
})();
