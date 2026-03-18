const STORAGE_KEYS = {
  examSession: "activeExamSession",
  examResults: "examResults",
  lastResultId: "lastResultSessionId",
};

const summaryGrid = document.getElementById("summary-grid");
const performanceCard = document.getElementById("performance-card");
const percentageDisplay = document.getElementById("percentage-display");
const progressCircle = document.getElementById("progress-circle");
const excelBtn = document.getElementById("excel-btn");
const pdfBtn = document.getElementById("pdf-btn");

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

function getActiveSession() {
  return readJson(STORAGE_KEYS.examSession, null);
}

function getStoredResults() {
  return readJson(STORAGE_KEYS.examResults, []);
}

function getGradeScale(percentage) {
  if (percentage >= 80) {
    return { grade: "A+", message: "Outstanding performance" };
  }
  if (percentage >= 70) {
    return { grade: "A", message: "Excellent work" };
  }
  if (percentage >= 60) {
    return { grade: "B", message: "Very good result" };
  }
  if (percentage >= 50) {
    return { grade: "C", message: "Good effort" };
  }
  if (percentage >= 40) {
    return { grade: "D", message: "Pass" };
  }
  return { grade: "F", message: "Needs improvement" };
}

function buildResultEntry(session) {
  const correct = session.questions.reduce((total, question) => {
    return total + (session.answers[question.id] === question.answer ? 1 : 0);
  }, 0);
  const wrong = session.questions.length - correct;
  const percentage = session.questions.length
    ? Math.round((correct / session.questions.length) * 100)
    : 0;
  const grading = getGradeScale(percentage);

  const subjectSummary = session.selectedSubjects.map(subject => {
    const subjectQuestions = session.questions.filter(question => question.subject === subject);
    const subjectCorrect = subjectQuestions.reduce((total, question) => {
      return total + (session.answers[question.id] === question.answer ? 1 : 0);
    }, 0);

    return {
      subject,
      correct: subjectCorrect,
      total: subjectQuestions.length,
      percentage: subjectQuestions.length
        ? Math.round((subjectCorrect / subjectQuestions.length) * 100)
        : 0,
    };
  });

  return {
    sessionId: session.sessionId,
    timestamp: session.submittedAt || Date.now(),
    firstName: session.student.firstName,
    lastName: session.student.lastName,
    fullName: session.student.fullName,
    regNo: session.student.regNo,
    email: session.student.email,
    selectedSubject: session.selectedSubjects.join(", "),
    selectedSubjects: session.selectedSubjects,
    correct,
    wrong,
    total: session.questions.length,
    percentage,
    grade: grading.grade,
    performanceMessage: grading.message,
    subjectSummary,
    breakdown: session.questions.map((question, index) => ({
      no: index + 1,
      subject: question.subject,
      text: question.text,
      selected: session.answers[question.id] || "Not Answered",
      correct: question.answer,
      outcome: session.answers[question.id] === question.answer ? "Correct" : "Wrong",
    })),
  };
}

function persistResult(entry) {
  const store = getStoredResults();
  const existingIndex = store.findIndex(item => item.sessionId === entry.sessionId);

  if (existingIndex >= 0) {
    store[existingIndex] = entry;
  } else {
    store.push(entry);
  }

  writeJson(STORAGE_KEYS.examResults, store);
  localStorage.setItem(STORAGE_KEYS.lastResultId, entry.sessionId);
}

function loadCurrentResult() {
  const session = getActiveSession();
  if (session && session.submittedAt) {
    const entry = buildResultEntry(session);
    persistResult(entry);
    return entry;
  }

  const lastResultId = localStorage.getItem(STORAGE_KEYS.lastResultId);
  const results = getStoredResults();
  return results.find(entry => entry.sessionId === lastResultId) || null;
}

const currentResult = loadCurrentResult();

if (!currentResult || !summaryGrid || !performanceCard || !percentageDisplay || !progressCircle) {
  alert("No result data found. Please take the exam first.");
  window.location.href = "index.html";
  throw new Error("Result data not available.");
}

function animatePercentage(target) {
  const circumference = 283;
  let current = 0;

  const intervalId = setInterval(() => {
    if (current >= target) {
      clearInterval(intervalId);
      return;
    }

    current += 1;
    percentageDisplay.textContent = `${current}%`;
    progressCircle.style.strokeDashoffset =
      circumference - (current / 100) * circumference;
  }, 15);
}

function renderSummary(resultEntry) {
  const subjectBadges = resultEntry.subjectSummary
    .map(
      subject => `
        <div class="col-md-6">
          <div class="d-flex align-items-center gap-3">
            <div class="bg-white rounded p-2 shadow-sm"><i class="bi bi-journal-text text-primary"></i></div>
            <div>
              <p class="text-muted small mb-0">${subject.subject}</p>
              <p class="fw-bold mb-0">${subject.correct}/${subject.total} (${subject.percentage}%)</p>
            </div>
          </div>
        </div>
      `
    )
    .join("");

  summaryGrid.innerHTML = `
    <div class="col-md-6">
      <div class="d-flex align-items-center gap-3">
        <div class="bg-white rounded p-2 shadow-sm"><i class="bi bi-person text-primary"></i></div>
        <div>
          <p class="text-muted small mb-0">Student Name</p>
          <p class="fw-bold mb-0">${resultEntry.fullName}</p>
        </div>
      </div>
    </div>
    <div class="col-md-6">
      <div class="d-flex align-items-center gap-3">
        <div class="bg-white rounded p-2 shadow-sm"><i class="bi bi-card-text text-primary"></i></div>
        <div>
          <p class="text-muted small mb-0">Registration Number</p>
          <p class="fw-bold mb-0">${resultEntry.regNo}</p>
        </div>
      </div>
    </div>
    <div class="col-md-6">
      <div class="d-flex align-items-center gap-3">
        <div class="bg-white rounded p-2 shadow-sm"><i class="bi bi-question-circle text-primary"></i></div>
        <div>
          <p class="text-muted small mb-0">Total Questions</p>
          <p class="fw-bold mb-0">${resultEntry.total}</p>
        </div>
      </div>
    </div>
    <div class="col-md-6">
      <div class="d-flex align-items-center gap-3">
        <div class="bg-white rounded p-2 shadow-sm"><i class="bi bi-check-circle text-success"></i></div>
        <div>
          <p class="text-muted small mb-0">Correct Answers</p>
          <p class="fw-bold mb-0 text-success">${resultEntry.correct}</p>
        </div>
      </div>
    </div>
    ${subjectBadges}
  `;

  performanceCard.textContent = `${resultEntry.performanceMessage} (${resultEntry.grade})`;

  if (resultEntry.percentage >= 70) {
    performanceCard.className =
      "p-3 rounded-pill text-center fw-bold mb-5 bg-success-subtle text-success border border-success-subtle";
  } else if (resultEntry.percentage < 40) {
    performanceCard.className =
      "p-3 rounded-pill text-center fw-bold mb-5 bg-danger-subtle text-danger border border-danger-subtle";
  } else {
    performanceCard.className =
      "p-3 rounded-pill text-center fw-bold mb-5 bg-warning-subtle text-warning border border-warning-subtle";
  }

  animatePercentage(resultEntry.percentage);
}

function exportExcel(resultEntry) {
  const breakdown = resultEntry.breakdown.map(item => ({
    "Question No": item.no,
    Subject: item.subject,
    Question: item.text,
    "Selected Answer": item.selected,
    "Correct Answer": item.correct,
    Result: item.outcome,
  }));

  breakdown.push({});
  breakdown.push({
    Question: "SUMMARY",
    "Selected Answer": `Score: ${resultEntry.correct}/${resultEntry.total}`,
    "Correct Answer": `Percentage: ${resultEntry.percentage}%`,
    Result: `Grade: ${resultEntry.grade}`,
  });

  const worksheet = XLSX.utils.json_to_sheet(breakdown);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "Result");
  const fileName = `${resultEntry.fullName.replace(/\s+/g, "_")}_Result.xlsx`;
  XLSX.writeFile(workbook, fileName);
}

function exportPdf(resultEntry) {
  const element = document.getElementById("result-page");
  const opt = {
    margin: 0.5,
    filename: `${resultEntry.fullName.replace(/\s+/g, "_")}_Result.pdf`,
    image: { type: "jpeg", quality: 0.98 },
    html2canvas: { scale: 2 },
    jsPDF: { unit: "in", format: "a4", orientation: "portrait" },
  };

  html2pdf().set(opt).from(element).save();
}

excelBtn?.addEventListener("click", () => exportExcel(currentResult));
pdfBtn?.addEventListener("click", () => exportPdf(currentResult));

renderSummary(currentResult);
