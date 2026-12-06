(function () {
  const taskSelect = document.getElementById("chat-task-select");
  const taskSummary = document.getElementById("chat-task-summary");
  const chatMessages = document.getElementById("task-chat-messages");
  const chatForm = document.getElementById("task-chat-form");
  const chatInput = document.getElementById("task-chat-input");
  const chatStatus = document.getElementById("task-chat-status");
  const sendButton = document.getElementById("task-chat-send");
  const convListEl = document.getElementById("ai-conversation-list");
  const newChatBtn = document.getElementById("ai-new-chat-btn");
  const fileInput = document.getElementById("ai-coach-file");
  const fileChip = document.getElementById("ai-coach-file-chip");
  const fileNameEl = document.getElementById("ai-coach-file-name");
  const fileModeBox = document.getElementById("ai-coach-file-mode");

  let tasks = [];
  let conversations = [];
  let currentConversationId = null;
  let currentInteractionId = null;
  let attachedFile = null;
  let hasActiveReviewer = false;

  function setStatus(message, isError = false) {
    chatStatus.textContent = message;
    chatStatus.classList.toggle("is-error", isError);
  }

  function updateComposerAccess() {
    const canSubmit = Boolean(attachedFile || hasActiveReviewer);
    if (chatInput) {
      chatInput.disabled = !canSubmit;
      chatInput.placeholder = attachedFile
        ? "Optional: describe what to focus on in this reviewer…"
        : hasActiveReviewer
          ? "Ask a follow-up or request more quiz questions…"
          : "Attach a document, slides, image, or audio above first to start a Reviewer…";
    }
    if (sendButton) {
      sendButton.disabled = !canSubmit;
      sendButton.innerHTML = attachedFile
        ? 'Create Reviewer <span aria-hidden="true">→</span>'
        : hasActiveReviewer
          ? 'Send <span aria-hidden="true">→</span>'
          : "Attach file first";
    }
  }

  function clearAttachedFile() {
    attachedFile = null;
    if (fileInput) fileInput.value = "";
    if (fileChip) fileChip.hidden = true;
    if (fileModeBox) fileModeBox.hidden = true;
    updateComposerAccess();
  }

  function appendSimpleMessage(text, kind) {
    const p = document.createElement("p");
    p.className = `task-chat-message ${kind}`;
    p.textContent = text;
    chatMessages.appendChild(p);
    chatMessages.scrollTop = chatMessages.scrollHeight;
    return p;
  }

  function renderQuizList(parent, quizItems, conversationId = currentConversationId) {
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
          applyQuizOptionSelection(optsWrap, expEl, item.correctAnswer, option);
          saveQuizAnswer(conversationId, item.question, option);
        });
        optsWrap.appendChild(btn);
      });

      const savedChoice = getSavedQuizAnswer(conversationId, item.question);
      if (savedChoice) {
        applyQuizOptionSelection(optsWrap, expEl, item.correctAnswer, savedChoice);
      }

      qBlock.append(optsWrap, expEl);
      parent.appendChild(qBlock);
    });
  }

  function appendMessageRecord(msg, conversationId = currentConversationId) {
    const structured = msg.structured_output;
    if (!structured || !["review", "review-quiz"].includes(structured.kind) || !structured.data) {
      return appendSimpleMessage(msg.content || "", msg.role === "assistant" ? "assistant" : "user");
    }

    const wrapper = document.createElement("div");
    wrapper.className = "task-chat-message assistant";

    const card = document.createElement("div");
    card.className = "ai-rich-card";

    const title = document.createElement("h4");
    title.textContent =
      structured.kind === "review-quiz"
        ? "📝 Practice Questions"
        : `📖 Study Reviewer${structured.fileName ? ` (${structured.fileName})` : ""}`;
    const summary = document.createElement("p");
    summary.textContent = structured.data.summary || "";
    card.append(title, summary);

    if (Array.isArray(structured.data.importantPoints) && structured.data.importantPoints.length) {
      const ptLabel = document.createElement("strong");
      ptLabel.textContent = "Key Takeaways:";
      const ul = document.createElement("ul");
      structured.data.importantPoints.forEach((pt) => {
        const li = document.createElement("li");
        li.textContent = pt;
        ul.appendChild(li);
      });
      card.append(ptLabel, ul);
    }

    if (Array.isArray(structured.data.practiceQuiz) && structured.data.practiceQuiz.length) {
      const quizBox = document.createElement("div");
      if (structured.quizPref === "summary") {
        const revealBtn = document.createElement("button");
        revealBtn.type = "button";
        revealBtn.className = "ai-tool-btn";
        revealBtn.textContent = `📝 Show ${structured.data.practiceQuiz.length} Practice Quiz Questions`;
        const innerQuiz = document.createElement("div");
        innerQuiz.hidden = true;
        renderQuizList(innerQuiz, structured.data.practiceQuiz, conversationId);
        revealBtn.addEventListener("click", () => {
          innerQuiz.hidden = !innerQuiz.hidden;
          revealBtn.textContent = innerQuiz.hidden
            ? `📝 Show ${structured.data.practiceQuiz.length} Practice Quiz Questions`
            : "Hide Practice Quiz";
        });
        quizBox.append(revealBtn, innerQuiz);
      } else {
        renderQuizList(quizBox, structured.data.practiceQuiz, conversationId);
      }
      card.appendChild(quizBox);
    }

    wrapper.appendChild(card);
    chatMessages.appendChild(wrapper);
    chatMessages.scrollTop = chatMessages.scrollHeight;
    return wrapper;
  }

  function updateTaskSummary() {
    const task = tasks.find((t) => String(t.id) === String(taskSelect.value));
    if (!task) {
      taskSummary.textContent = "Attach slides (.pptx), Word doc (.docx), PDF, text/notes, image, or audio below to create a Reviewer, then ask follow-up questions.";
      return;
    }
    const parts = [task.category_name || "No category"];
    if (task.description) parts.push(task.description);
    taskSummary.textContent = `Linked to "${task.title}" · ${parts.join(" · ")}`;
  }

  function renderConversationsList() {
    convListEl.replaceChildren();
    if (!conversations.length) {
      const empty = document.createElement("p");
      empty.className = "task-chat-status";
      empty.textContent = "No saved reviewers yet. Attach a study file to start!";
      convListEl.appendChild(empty);
      return;
    }

    conversations.forEach((conv) => {
      const item = document.createElement("div");
      item.className = `ai-history-item${String(conv.id) === String(currentConversationId) ? " is-active" : ""}`;

      const meta = document.createElement("div");
      meta.className = "ai-history-meta";

      const titleSpan = document.createElement("span");
      titleSpan.className = "ai-history-title";
      titleSpan.textContent = conv.title || "Study Reviewer";

      const subSpan = document.createElement("span");
      subSpan.className = "ai-history-sub";
      subSpan.textContent = conv.task_title ? `Task: ${conv.task_title}` : "Study Reviewer";

      meta.append(titleSpan, subSpan);
      meta.addEventListener("click", () => selectConversation(conv.id));

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "ai-history-del";
      delBtn.textContent = "×";
      delBtn.title = "Delete conversation";
      delBtn.addEventListener("click", async (e) => {
        e.stopPropagation();
        if (!window.confirm(`Delete "${conv.title}"?`)) return;
        try {
          await deleteAiConversation(conv.id);
          clearConversationQuizAnswers(conv.id);
          if (String(currentConversationId) === String(conv.id)) {
            startFreshConversation();
          }
          await loadConversations();
        } catch (err) {
          setStatus(err.message, true);
        }
      });

      item.append(meta, delBtn);
      convListEl.appendChild(item);
    });
  }

  function isEducationTask(task) {
    const raw = `${task?.category_name || ""} ${task?.category || ""}`.trim().toLowerCase();
    return /\b(educ|academ|school|study)\b/i.test(raw) || /educ|academ|school|study/i.test(raw);
  }

  function populateTaskOptions(pinnedTaskId = "") {
    const prev = pinnedTaskId || taskSelect.value;
    const urlTaskId = new URLSearchParams(window.location.search).get("taskId") || "";
    const keepIds = new Set([String(prev || ""), String(urlTaskId || "")].filter(Boolean));
    taskSelect.replaceChildren(new Option("No task linked (standalone reviewer)", ""));
    tasks.forEach((t) => {
      if (isEducationTask(t) || keepIds.has(String(t.id))) {
        taskSelect.add(new Option(t.title, String(t.id)));
      }
    });
    if (prev && Array.from(taskSelect.options).some((opt) => opt.value === String(prev))) {
      taskSelect.value = String(prev);
    } else {
      taskSelect.value = "";
    }
  }

  function startFreshConversation(presetTaskId = "") {
    currentConversationId = null;
    currentInteractionId = null;
    hasActiveReviewer = false;
    clearAttachedFile();
    populateTaskOptions(presetTaskId !== undefined && presetTaskId !== null ? String(presetTaskId || "") : "");
    updateTaskSummary();
    chatMessages.replaceChildren();
    appendSimpleMessage(
      "Attach a PDF, slides (.pptx), Word doc (.docx), text/notes, image, or audio file below to generate your Reviewer summary and practice quiz. Follow-up questions unlock after creating a reviewer.",
      "assistant"
    );
    renderConversationsList();
    setStatus("");
    updateComposerAccess();
  }

  async function selectConversation(id) {
    setStatus("Loading reviewer…");
    try {
      const { conversation, messages } = await fetchAiConversation(id);
      currentConversationId = conversation.id;
      currentInteractionId = conversation.interaction_id || null;
      hasActiveReviewer =
        conversation.feature === "review" ||
        messages.some((m) => ["review", "review-quiz"].includes(m.structured_output?.kind));
      populateTaskOptions(conversation.task_id ? String(conversation.task_id) : "");
      updateTaskSummary();
      chatMessages.replaceChildren();
      if (!messages.length) {
        appendSimpleMessage("Continue asking questions about your Study Reviewer below.", "assistant");
      } else {
        messages.forEach((m) => appendMessageRecord(m, conversation.id));
      }
      renderConversationsList();
      setStatus(
        hasActiveReviewer
          ? ""
          : "This archived session has no Study Reviewer. Attach a study file to start a new Reviewer."
      );
      updateComposerAccess();
    } catch (error) {
      setStatus(`Could not load conversation: ${error.message}`, true);
    }
  }

  async function loadConversations() {
    try {
      conversations = await fetchAiConversations();
      renderConversationsList();
    } catch (error) {
      convListEl.textContent = `Could not load history: ${error.message}`;
    }
  }

  async function loadTasksList() {
    try {
      tasks = await fetchTasks();
      populateTaskOptions(taskSelect.value);
      updateTaskSummary();
    } catch (error) {
      setStatus(`Could not load tasks: ${error.message}`, true);
    }
  }

  async function sendPrompt({ userInput, fileSnapshot, mode }) {
    const selectedTaskId = taskSelect.value ? Number(taskSelect.value) : null;
    const isReview = Boolean(fileSnapshot);
    if (!isReview && !hasActiveReviewer) {
      setStatus("Attach a supported file first to start a Reviewer.", true);
      return;
    }
    const displayUserText = fileSnapshot
      ? `${userInput || "Review attached material"} [📎 ${fileSnapshot.name}]`
      : userInput;

    appendSimpleMessage(displayUserText, "user");
    const pending = appendSimpleMessage(isReview ? "Analyzing file & building reviewer…" : "Thinking…", "assistant");
    sendButton.disabled = true;
    setStatus("");

    try {
      if (!currentConversationId) {
        const linkedTask = tasks.find((t) => String(t.id) === String(selectedTaskId));
        const convTitle = linkedTask
          ? `${linkedTask.title}${fileSnapshot ? ` (${fileSnapshot.name})` : ""}`
          : (fileSnapshot ? `Review: ${fileSnapshot.name}` : "Study Reviewer");
        const createdConv = await createAiConversation({
          title: convTitle,
          feature: "review",
          taskId: selectedTaskId,
        });
        currentConversationId = createdConv.id;
      }

      await addAiMessage(currentConversationId, {
        role: "user",
        content: displayUserText,
      });

      let assistantRecord;
      if (isReview) {
        const prompt = userInput || `Review this study material${selectedTaskId ? " for this task" : ""}`;
        const data = await fetchReviewAI(prompt, fileSnapshot.base64, fileSnapshot.mimeType, currentInteractionId);
        currentInteractionId = data.interactionId || currentInteractionId;
        hasActiveReviewer = true;
        const structuredOutput = {
          kind: "review",
          fileName: fileSnapshot.name,
          quizPref: mode === "review-summary" ? "summary" : "quiz",
          data,
        };
        await addAiMessage(currentConversationId, {
          role: "assistant",
          content: data.summary || "Study review complete.",
          structuredOutput,
          interactionId: currentInteractionId,
        });
        assistantRecord = { role: "assistant", content: data.summary, structured_output: structuredOutput };
      } else {
        const linkedTask = tasks.find((t) => String(t.id) === String(selectedTaskId));
        const contextPrefix = !currentInteractionId && linkedTask
          ? `[Task context: "${linkedTask.title}" (${linkedTask.category_name || "General"})${linkedTask.description ? ` - ${linkedTask.description}` : ""}]\n\n`
          : "";
        const data = await fetchChatAI(
          contextPrefix + (userInput || "Explain the attached material."),
          null,
          null,
          currentInteractionId
        );
        currentInteractionId = data.interactionId || currentInteractionId;
        const hasPracticeQuiz = Array.isArray(data.practiceQuiz) && data.practiceQuiz.length > 0;
        const hasImportantPoints = Array.isArray(data.importantPoints) && data.importantPoints.length > 0;
        const structuredOutput =
          hasPracticeQuiz || hasImportantPoints
            ? {
                kind: "review-quiz",
                data: {
                  summary: data.response,
                  importantPoints: data.importantPoints || [],
                  practiceQuiz: data.practiceQuiz || [],
                },
              }
            : null;
        await addAiMessage(currentConversationId, {
          role: "assistant",
          content: data.response,
          structuredOutput,
          interactionId: currentInteractionId,
        });
        assistantRecord = { role: "assistant", content: data.response, structured_output: structuredOutput };
      }

      pending.remove();
      appendMessageRecord(assistantRecord);
      await loadConversations();
    } catch (error) {
      pending.textContent = `Could not get response: ${error.message}`;
      setStatus(error.message, true);
    } finally {
      updateComposerAccess();
    }
  }

  fileInput.addEventListener("change", (event) => {
    const file = event.target.files?.[0];
    if (!file) {
      clearAttachedFile();
      return;
    }
    const resolvedMimeType = resolveReviewerMimeType(file);
    if (!resolvedMimeType) {
      setStatus("Unsupported file type. Use PDF, .docx, .pptx, .txt/.md/.csv, image, or audio (save old .doc/.ppt as .docx/.pptx or PDF).", true);
      clearAttachedFile();
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      setStatus("File must be smaller than 15 MB.", true);
      clearAttachedFile();
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      attachedFile = {
        name: file.name,
        mimeType: resolvedMimeType,
        base64: reader.result,
      };
      fileNameEl.textContent = file.name;
      fileChip.hidden = false;
      fileModeBox.hidden = false;
      updateComposerAccess();
    };
    reader.readAsDataURL(file);
  });

  document.getElementById("ai-coach-file-clear").addEventListener("click", clearAttachedFile);
  newChatBtn.addEventListener("click", () => startFreshConversation(""));
  taskSelect.addEventListener("change", updateTaskSummary);
  document.getElementById("refresh-chat-tasks").addEventListener("click", loadTasksList);

  chatForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const userInput = chatInput.value.trim();
    if (!attachedFile && !hasActiveReviewer) {
      setStatus("Attach a PDF or image first to start a Study Reviewer.", true);
      return;
    }
    if (!userInput && !attachedFile) {
      setStatus("Ask a question about this Study Reviewer before sending.", true);
      chatInput.focus();
      return;
    }
    const mode = document.querySelector('input[name="aiCoachFileMode"]:checked')?.value || "review-quiz";
    const fileSnapshot = attachedFile ? { ...attachedFile } : null;
    chatInput.value = "";
    clearAttachedFile();
    await sendPrompt({ userInput, fileSnapshot, mode });
  });

  chatInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      chatForm.requestSubmit();
    }
  });

  (async function init() {
    await Promise.all([loadTasksList(), loadConversations()]);
    const params = new URLSearchParams(window.location.search);
    const convParam = params.get("conversationId");
    const taskParam = params.get("taskId");

    let stagedReview = null;
    try {
      const rawStaged = sessionStorage.getItem("progressa_staged_review");
      if (rawStaged) {
        stagedReview = JSON.parse(rawStaged);
        sessionStorage.removeItem("progressa_staged_review");
      }
    } catch {}

    if (stagedReview && stagedReview.base64) {
      const targetTaskId = stagedReview.taskId || taskParam || "";
      startFreshConversation(targetTaskId);
      await sendPrompt({
        userInput: stagedReview.prompt || "",
        fileSnapshot: {
          name: stagedReview.fileName,
          mimeType: stagedReview.mimeType,
          base64: stagedReview.base64,
        },
        mode: stagedReview.quizPref === "summary" ? "review-summary" : "review-quiz",
      });
      return;
    }

    if (convParam) {
      await selectConversation(convParam);
      return;
    }

    if (taskParam) {
      const match = conversations.find((c) => String(c.task_id) === String(taskParam));
      if (match) {
        await selectConversation(match.id);
      } else {
        startFreshConversation(taskParam);
      }
      return;
    }

    startFreshConversation("");
  })();
})();
