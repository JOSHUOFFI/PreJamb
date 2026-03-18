const STORAGE_KEYS = {
  student: "studentDetails",
  customQuestions: "customQuestions",
  examSession: "activeExamSession",
  lastResultId: "lastResultSessionId",
};

const EXAM_DURATION_MINUTES =
  typeof examDuration === "number" && examDuration > 0 ? examDuration : 120;
const QUESTIONS_PER_SUBJECT = 40;
const COMPULSORY_SUBJECT = "English";

function getPageName() {
  return document.body?.dataset?.page || "";
}

function readJson(key, fallback) {
  try {
    const value = localStorage.getItem(key);
    return value ? JSON.parse(value) : fallback;
  } catch (error) {
    console.error(`Failed to parse localStorage key "${key}"`, error);
    return fallback;
  }
}

function writeJson(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

function getStudentDetails() {
  return readJson(STORAGE_KEYS.student, null);
}

function saveStudentDetails(details) {
  writeJson(STORAGE_KEYS.student, details);
}

function getCustomQuestions() {
  return readJson(STORAGE_KEYS.customQuestions, {});
}

function getQuestionBank() {
  const defaults =
    typeof questions === "object" && questions !== null ? questions : {};
  return {
    ...defaults,
    ...getCustomQuestions(),
  };
}

function getAvailableSubjects() {
  const bank = getQuestionBank();
  return Object.keys(bank).filter(
    subject => Array.isArray(bank[subject]) && bank[subject].length >= QUESTIONS_PER_SUBJECT
  );
}

function getExamSession() {
  return readJson(STORAGE_KEYS.examSession, null);
}

function saveExamSession(session) {
  writeJson(STORAGE_KEYS.examSession, session);
}

function clearExamSession() {
  localStorage.removeItem(STORAGE_KEYS.examSession);
}

function generateRegistrationNumber() {
  const timestamp = Date.now().toString().slice(-8);
  const random = Math.floor(Math.random() * 9000 + 1000);
  return `JAMB-${timestamp}-${random}`;
}

function shuffleArray(items) {
  const copy = [...items];
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const randomIndex = Math.floor(Math.random() * (index + 1));
    [copy[index], copy[randomIndex]] = [copy[randomIndex], copy[index]];
  }
  return copy;
}

function pickQuestionsForSubject(subject, questionBank) {
  const subjectQuestions = questionBank[subject];
  if (!Array.isArray(subjectQuestions) || subjectQuestions.length < QUESTIONS_PER_SUBJECT) {
    throw new Error(`${subject} does not have enough questions configured.`);
  }

  return shuffleArray(subjectQuestions)
    .slice(0, QUESTIONS_PER_SUBJECT)
    .map((question, index) => ({
      id: `${subject}-${question.id || index + 1}-${index + 1}`,
      sourceId: question.id || `${subject}-${index + 1}`,
      subject,
      sequence: index + 1,
      text: question.text,
      answer: question.answer,
      points: Number(question.points) || 1,
      options: shuffleArray(
        Array.isArray(question.options) ? question.options.filter(Boolean) : []
      ),
    }));
}

function buildExamSession(selectedSubjects) {
  const studentDetails = getStudentDetails();
  const questionBank = getQuestionBank();
  const sessionId = studentDetails?.sessionId || `session-${Date.now()}`;
  const startedAt = Date.now();
  const endTime = startedAt + EXAM_DURATION_MINUTES * 60 * 1000;
  const examQuestions = selectedSubjects.flatMap(subject =>
    pickQuestionsForSubject(subject, questionBank)
  );

  return {
    sessionId,
    student: studentDetails,
    selectedSubjects,
    startedAt,
    endTime,
    durationMinutes: EXAM_DURATION_MINUTES,
    questions: examQuestions,
    answers: {},
    reviewMarks: [],
    currentQuestionIndex: 0,
    submittedAt: null,
  };
}

function updateCandidateDisplay(studentDetails) {
  const nameEl = document.getElementById("candidate-name");
  const regEl = document.getElementById("reg-no");

  if (nameEl) {
    nameEl.textContent = studentDetails.fullName;
  }

  if (regEl) {
    regEl.textContent = studentDetails.regNo;
  }
}

function redirect(path) {
  window.location.href = path;
}

function initializeLoginPage() {
  const loginForm = document.getElementById("login-form");
  const fullNameInput = document.getElementById("full-name");
  const emailInput = document.getElementById("email");
  const loginError = document.getElementById("login-error");
  const continueButton = document.getElementById("continue-btn");
  const activeSession = getExamSession();

  if (!loginForm || !fullNameInput || !emailInput || !loginError) {
    return;
  }

  const existingStudent = getStudentDetails();
  if (existingStudent) {
    fullNameInput.value = existingStudent.fullName || "";
    emailInput.value = existingStudent.email || "";
  }

  if (activeSession && !activeSession.submittedAt) {
    continueButton.classList.remove("hidden");
    continueButton.addEventListener("click", () => redirect("exam.html"));
  }

  loginForm.addEventListener("submit", event => {
    event.preventDefault();
    loginError.textContent = "";

    const fullName = fullNameInput.value.trim().replace(/\s+/g, " ");
    const email = emailInput.value.trim().toLowerCase();

    if (fullName.length < 3) {
      loginError.textContent = "Enter your full name.";
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      loginError.textContent = "Enter a valid email address.";
      return;
    }

    const nameParts = fullName.split(" ");
    const firstName = nameParts[0];
    const lastName = nameParts.slice(1).join(" ") || nameParts[0];
    const currentSession = getExamSession();
    const previousDetails = getStudentDetails();
    const sessionId =
      currentSession?.sessionId || previousDetails?.sessionId || `session-${Date.now()}`;
    const regNo = previousDetails?.regNo || generateRegistrationNumber();

    saveStudentDetails({
      sessionId,
      regNo,
      fullName,
      firstName,
      lastName,
      email,
    });

    if (currentSession && !currentSession.submittedAt) {
      redirect("exam.html");
      return;
    }

    redirect("subjects.html");
  });
}

function initializeSubjectsPage() {
  const studentDetails = getStudentDetails();
  const subjectForm = document.getElementById("subject-form");
  const errorEl = document.getElementById("subject-error");
  const startButton = document.getElementById("start-exam-btn");

  if (!studentDetails) {
    redirect("index.html");
    return;
  }

  updateCandidateDisplay(studentDetails);

  if (!subjectForm || !errorEl || !startButton) {
    return;
  }

  const availableSubjects = new Set(getAvailableSubjects());
  const allCheckboxes = Array.from(
    subjectForm.querySelectorAll(".subject-checkbox")
  );
  const selectableCheckboxes = allCheckboxes.filter(
    checkbox => checkbox.value !== COMPULSORY_SUBJECT
  );

  selectableCheckboxes.forEach(checkbox => {
    const isAvailable = availableSubjects.has(checkbox.value);
    const label = checkbox.closest("label");
    if (!isAvailable) {
      checkbox.disabled = true;
      checkbox.checked = false;
      if (label) {
        label.classList.add("opacity-50", "cursor-not-allowed");
        const note = document.createElement("span");
        note.className = "ml-2 text-xs text-amber-700";
        note.textContent = "(unavailable)";
        label.appendChild(note);
      }
    }
  });

  function getSelectedOptionalSubjects() {
    return selectableCheckboxes
      .filter(checkbox => checkbox.checked && !checkbox.disabled)
      .map(checkbox => checkbox.value);
  }

  function validateSelection() {
    const selected = getSelectedOptionalSubjects();
    const hasExactCount = selected.length === 3;
    startButton.disabled = !hasExactCount;

    if (selected.length > 3) {
      errorEl.textContent = "Select exactly 3 optional subjects.";
    } else if (availableSubjects.size < 4) {
      errorEl.textContent = "At least 4 subjects with 40 questions each are required.";
      startButton.disabled = true;
    } else {
      errorEl.textContent = hasExactCount ? "" : "Select 3 optional subjects to continue.";
    }
  }

  selectableCheckboxes.forEach(checkbox => {
    checkbox.addEventListener("change", () => {
      const selected = getSelectedOptionalSubjects();
      if (selected.length > 3) {
        checkbox.checked = false;
      }
      validateSelection();
    });
  });

  validateSelection();

  subjectForm.addEventListener("submit", event => {
    event.preventDefault();
    const selectedOptionalSubjects = getSelectedOptionalSubjects();
    if (selectedOptionalSubjects.length !== 3) {
      validateSelection();
      return;
    }

    const selectedSubjects = [COMPULSORY_SUBJECT, ...selectedOptionalSubjects];

    try {
      const session = buildExamSession(selectedSubjects);
      saveExamSession(session);
      redirect("exam.html");
    } catch (error) {
      console.error(error);
      errorEl.textContent = error.message;
    }
  });
}

function initializeExamPage() {
  const session = getExamSession();
  if (!session || !session.student || !Array.isArray(session.questions) || session.questions.length === 0) {
    redirect("index.html");
    return;
  }

  if (session.submittedAt) {
    redirect("results.html");
    return;
  }

  updateCandidateDisplay(session.student);

  const timerDisplay = document.getElementById("timer-display");
  const currentSubjectEl = document.getElementById("current-subject");
  const questionNumberEl = document.getElementById("question-number");
  const questionTextEl = document.getElementById("question-text");
  const optionsContainer = document.getElementById("options-container");
  const palette = document.getElementById("question-palette");
  const prevButton = document.getElementById("prev-btn");
  const nextButton = document.getElementById("next-btn");
  const markButton = document.getElementById("mark-btn");
  const clearButton = document.getElementById("clear-btn");
  const submitButton = document.getElementById("submit-btn");

  if (
    !timerDisplay ||
    !currentSubjectEl ||
    !questionNumberEl ||
    !questionTextEl ||
    !optionsContainer ||
    !palette ||
    !prevButton ||
    !nextButton ||
    !markButton ||
    !clearButton ||
    !submitButton
  ) {
    return;
  }

  let examSession = session;
  let timerId = null;

  function persistSession() {
    saveExamSession(examSession);
  }

  function formatTime(msRemaining) {
    const totalSeconds = Math.max(0, Math.floor(msRemaining / 1000));
    const hours = String(Math.floor(totalSeconds / 3600)).padStart(2, "0");
    const minutes = String(Math.floor((totalSeconds % 3600) / 60)).padStart(2, "0");
    const seconds = String(totalSeconds % 60).padStart(2, "0");
    return `${hours}:${minutes}:${seconds}`;
  }

  function updateTimer() {
    const remainingMs = examSession.endTime - Date.now();
    timerDisplay.textContent = formatTime(remainingMs);

    if (remainingMs <= 0) {
      submitExam(false);
    }
  }

  function getCurrentQuestion() {
    return examSession.questions[examSession.currentQuestionIndex];
  }

  function isMarked(questionId) {
    return examSession.reviewMarks.includes(questionId);
  }

  function renderPalette() {
    palette.innerHTML = "";

    examSession.questions.forEach((question, index) => {
      const button = document.createElement("button");
      const isCurrent = index === examSession.currentQuestionIndex;
      const hasAnswer = Object.prototype.hasOwnProperty.call(examSession.answers, question.id);
      const marked = isMarked(question.id);

      button.type = "button";
      button.textContent = index + 1;
      button.className =
        "h-9 w-9 rounded-lg border text-xs font-semibold transition " +
        (isCurrent
          ? "border-indigo-600 bg-indigo-600 text-white"
          : hasAnswer
            ? "border-emerald-200 bg-emerald-50 text-emerald-700"
            : marked
              ? "border-amber-300 bg-amber-50 text-amber-800"
              : "border-slate-200 bg-white text-slate-600 hover:border-slate-300");

      button.addEventListener("click", () => {
        examSession.currentQuestionIndex = index;
        persistSession();
        renderExam();
      });

      palette.appendChild(button);
    });
  }

  function renderExam() {
    const question = getCurrentQuestion();
    if (!question) {
      return;
    }

    questionNumberEl.textContent = String(examSession.currentQuestionIndex + 1);
    questionTextEl.textContent = question.text;
    currentSubjectEl.textContent = question.subject;
    optionsContainer.innerHTML = "";

    question.options.forEach((option, optionIndex) => {
      const wrapper = document.createElement("button");
      const selected = examSession.answers[question.id] === option;

      wrapper.type = "button";
      wrapper.className =
        "option-btn rounded-2xl border px-4 py-4 text-left " +
        (selected ? "selected border-indigo-600 bg-indigo-50" : "");
      wrapper.innerHTML = `
        <div class="flex items-start gap-3">
          <span class="mt-0.5 inline-flex h-7 w-7 items-center justify-center rounded-full border border-slate-300 text-xs font-semibold text-slate-600">
            ${String.fromCharCode(65 + optionIndex)}
          </span>
          <span class="text-sm text-slate-800">${option}</span>
        </div>
      `;

      wrapper.addEventListener("click", () => {
        examSession.answers[question.id] = option;
        persistSession();
        renderExam();
      });

      optionsContainer.appendChild(wrapper);
    });

    prevButton.disabled = examSession.currentQuestionIndex === 0;
    nextButton.textContent =
      examSession.currentQuestionIndex === examSession.questions.length - 1
        ? "Review & Finish"
        : "Next";
    markButton.textContent = isMarked(question.id) ? "Unmark Review" : "Mark for Review";
    renderPalette();
  }

  function goToNextQuestion() {
    if (examSession.currentQuestionIndex < examSession.questions.length - 1) {
      examSession.currentQuestionIndex += 1;
      persistSession();
      renderExam();
    } else {
      submitExam(true);
    }
  }

  function submitExam(withConfirmation) {
    if (examSession.submittedAt) {
      redirect("results.html");
      return;
    }

    if (withConfirmation) {
      const answeredCount = Object.keys(examSession.answers).length;
      const confirmMessage = `Submit exam now? You answered ${answeredCount} of ${examSession.questions.length} questions.`;
      if (!window.confirm(confirmMessage)) {
        return;
      }
    }

    examSession.submittedAt = Date.now();
    persistSession();
    localStorage.setItem(STORAGE_KEYS.lastResultId, examSession.sessionId);

    if (timerId) {
      clearInterval(timerId);
    }

    redirect("results.html");
  }

  prevButton.addEventListener("click", () => {
    if (examSession.currentQuestionIndex > 0) {
      examSession.currentQuestionIndex -= 1;
      persistSession();
      renderExam();
    }
  });

  nextButton.addEventListener("click", goToNextQuestion);

  markButton.addEventListener("click", () => {
    const question = getCurrentQuestion();
    if (!question) {
      return;
    }

    if (isMarked(question.id)) {
      examSession.reviewMarks = examSession.reviewMarks.filter(id => id !== question.id);
    } else {
      examSession.reviewMarks = [...examSession.reviewMarks, question.id];
    }

    persistSession();
    renderExam();
  });

  clearButton.addEventListener("click", () => {
    const question = getCurrentQuestion();
    if (!question) {
      return;
    }

    delete examSession.answers[question.id];
    persistSession();
    renderExam();
  });

  submitButton.addEventListener("click", () => submitExam(true));

  window.addEventListener("beforeunload", event => {
    if (!examSession.submittedAt) {
      event.preventDefault();
      event.returnValue = "";
    }
  });

  updateTimer();
  timerId = window.setInterval(updateTimer, 1000);
  renderExam();
}

document.addEventListener("DOMContentLoaded", () => {
  const page = getPageName();

  if (page === "login") {
    initializeLoginPage();
  }

  if (page === "subjects") {
    initializeSubjectsPage();
  }

  if (page === "exam") {
    initializeExamPage();
  }
});
