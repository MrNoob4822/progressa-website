function connectModal(dialog, openButtonIds, closeButtonIds) {
  for (const buttonId of openButtonIds) {
    const button = document.getElementById(buttonId);
    if (!(button instanceof HTMLButtonElement)) {
      throw new Error(`Modal open button "${buttonId}" was not found.`);
    }

    button.addEventListener("click", () => {
      if (!dialog.open) dialog.showModal();
    });
  }

  for (const buttonId of closeButtonIds) {
    const button = document.getElementById(buttonId);
    if (!(button instanceof HTMLButtonElement)) {
      throw new Error(`Modal close button "${buttonId}" was not found.`);
    }

    button.addEventListener("click", () => dialog.close());
  }

  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });

  dialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    dialog.close();
  });
}

document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") return;

  document.querySelectorAll("dialog[open]").forEach((dialog) => {
    if (dialog instanceof HTMLDialogElement) dialog.close();
  });
});

const taskDialog = document.getElementById("task-dialog");
if (taskDialog instanceof HTMLDialogElement) {
  connectModal(
    taskDialog,
    [],
    ["close-task-modal", "cancel-task-modal"]
  );
}

const journalDialog = document.getElementById("journal-dialog");
if (journalDialog instanceof HTMLDialogElement) {
  connectModal(
    journalDialog,
    ["open-journal-modal", "sidebar-create-entry"],
    ["close-journal-modal"]
  );
}
