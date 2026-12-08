const medicineForm = document.getElementById("medicine-form");
const saveButton = document.getElementById("save-button");
const formError = document.getElementById("form-error");
const loadError = document.getElementById("load-error");
const coachForm = document.getElementById("coach-form");
let medicines = [];

async function api(path, options = {}) {
  const response = await fetch(path, options);
  const payload = await response.json();
  if (!response.ok) {
    throw new Error(payload.error || "The request could not be completed.");
  }
  return payload;
}

function createElement(tag, value, className) {
  const element = document.createElement(tag);
  if (value !== undefined) {
    element.textContent = value;
  }
  if (className) {
    element.className = className;
  }
  return element;
}

function formatMonth(month) {
  const [year, value] = month.split("-").map(Number);
  return new Intl.DateTimeFormat(undefined, {
    month: "long",
    year: "numeric",
    timeZone: "UTC"
  }).format(new Date(Date.UTC(year, value - 1, 1)));
}

function formatDate(value) {
  const [year, month, day] = value.split("-").map(Number);
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC"
  }).format(new Date(Date.UTC(year, month - 1, day)));
}

function renderDecision(item, container) {
  const details = createElement("details", undefined, "decision-details");
  details.append(createElement("summary", "Why this status?"));
  const content = createElement("div", undefined, "decision-content");
  const points = [
    ["What the tracker detected", item.detected],
    ["Why it was flagged", item.why],
    ["How it decided", item.decision_basis],
    ["General next step", item.recommendation],
    ["What to learn", item.learning]
  ];
  points.forEach(([label, explanation]) => {
    const row = createElement("p", undefined, "decision-row");
    row.append(createElement("strong", `${label}: `));
    row.append(document.createTextNode(explanation));
    content.append(row);
  });
  details.append(content);
  container.append(details);
}

function renderList() {
  const list = document.getElementById("medicine-list");
  list.replaceChildren();

  const term = document.getElementById("medicine-search").value.trim().toLocaleLowerCase();
  const statusFilter = document.getElementById("status-filter").value;
  const visible = medicines.filter((item) => {
    const matchesText = item.name.toLocaleLowerCase().includes(term);
    const matchesStatus = statusFilter === "all" || item.status === statusFilter;
    return matchesText && matchesStatus;
  });

  if (visible.length === 0) {
    list.append(createElement(
      "p",
      medicines.length === 0
        ? "Your list is empty. Add a medicine to begin learning how its dates are tracked."
        : "No medicines match this search and status filter.",
      "empty-state"
    ));
    return;
  }

  visible.forEach((item) => {
    const card = createElement("article", undefined, `medicine-card ${item.status}`);
    const main = createElement("div", undefined, "medicine-card-main");
    const titleRow = createElement("div", undefined, "medicine-title-row");
    titleRow.append(createElement("h3", item.name, "medicine-name"));
    titleRow.append(createElement("span", item.status_label, `status-pill ${item.status}`));
    main.append(titleRow);

    const packageDate = createElement(
      "p",
      `Package expiry: ${formatMonth(item.expiry_month)} · through ${formatDate(item.expiry_date)}`,
      "medicine-date"
    );
    main.append(packageDate);
    if (item.opened_discard_date) {
      main.append(createElement(
        "p",
        `After-opening discard date entered: ${formatDate(item.opened_discard_date)}`,
        "medicine-date"
      ));
    }

    const daysLabel = item.days_remaining < 0
      ? `${Math.abs(item.days_remaining)} day(s) past the earliest recorded date`
      : item.days_remaining === 0
        ? "Earliest recorded date is today"
        : `${item.days_remaining} day(s) until the earliest recorded date`;
    main.append(createElement("p", daysLabel, "days-label"));
    renderDecision(item, main);

    const actions = createElement("div", undefined, "medicine-actions");
    const edit = createElement("button", "Edit", "button button-outline small-button");
    edit.type = "button";
    edit.addEventListener("click", () => beginEdit(item));
    const remove = createElement("button", "Remove", "button button-remove small-button");
    remove.type = "button";
    remove.addEventListener("click", () => removeMedicine(item));
    actions.append(edit, remove);

    card.append(main, actions);
    list.append(card);
  });
}

async function loadMedicines() {
  loadError.hidden = true;
  try {
    const result = await api("/api/medicines");
    medicines = result.medicines;
    document.getElementById("count-in-date").textContent = result.summary.in_date;
    document.getElementById("count-soon").textContent = result.summary.expiring_soon;
    document.getElementById("count-expired").textContent = result.summary.expired;
    renderList();
  } catch (error) {
    loadError.textContent = error.message;
    loadError.hidden = false;
  }
}

function resetMedicineForm() {
  medicineForm.reset();
  document.getElementById("editing-id").value = "";
  document.getElementById("form-heading").textContent = "Medicine details";
  saveButton.textContent = "Add to my list";
  document.getElementById("cancel-edit-button").hidden = true;
  formError.hidden = true;
}

function beginEdit(item) {
  document.getElementById("editing-id").value = item.id;
  document.getElementById("medicine-name").value = item.name;
  document.getElementById("expiry-month").value = item.expiry_month;
  document.getElementById("opened-discard-date").value = item.opened_discard_date || "";
  document.getElementById("form-heading").textContent = "Edit medicine details";
  saveButton.textContent = "Save changes";
  document.getElementById("cancel-edit-button").hidden = false;
  document.getElementById("medicine-name").focus();
  document.querySelector(".form-panel").scrollIntoView({ behavior: "smooth", block: "start" });
}

async function removeMedicine(item) {
  if (!window.confirm(`Remove "${item.name}" from your home list?`)) {
    return;
  }
  try {
    await api(`/api/medicines/${item.id}`, { method: "DELETE" });
    await loadMedicines();
  } catch (error) {
    loadError.textContent = error.message;
    loadError.hidden = false;
  }
}

medicineForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  formError.hidden = true;
  saveButton.disabled = true;
  saveButton.textContent = "Saving...";

  const id = document.getElementById("editing-id").value;
  const payload = {
    name: document.getElementById("medicine-name").value,
    expiry_month: document.getElementById("expiry-month").value,
    opened_discard_date: document.getElementById("opened-discard-date").value || null
  };
  const path = id ? `/api/medicines/${id}` : "/api/medicines";
  const method = id ? "PUT" : "POST";

  try {
    await api(path, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    resetMedicineForm();
    await loadMedicines();
  } catch (error) {
    formError.textContent = error.message;
    formError.hidden = false;
  } finally {
    saveButton.disabled = false;
    if (document.getElementById("editing-id").value) {
      saveButton.textContent = "Save changes";
    } else {
      saveButton.textContent = "Add to my list";
    }
  }
});

document.getElementById("cancel-edit-button").addEventListener("click", resetMedicineForm);
document.getElementById("refresh-button").addEventListener("click", loadMedicines);
document.getElementById("medicine-search").addEventListener("input", renderList);
document.getElementById("status-filter").addEventListener("change", renderList);

function csvCell(value) {
  let text = String(value ?? "");
  if (/^[=+\-@]/.test(text)) {
    text = `'${text}`;
  }
  return `"${text.replace(/"/g, '""')}"`;
}

document.getElementById("export-button").addEventListener("click", () => {
  const rows = [
    ["Medicine", "Package expiry month", "Package expiry date", "After-opening discard date", "Earliest recorded date", "Status"],
    ...medicines.map((item) => [
      item.name,
      item.expiry_month,
      item.expiry_date,
      item.opened_discard_date || "",
      item.effective_expiry_date,
      item.status_label
    ])
  ];
  const csv = rows.map((row) => row.map(csvCell).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "medicine-home-list.csv";
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
});

document.querySelectorAll(".prompt-chip").forEach((button) => {
  button.addEventListener("click", () => {
    document.getElementById("coach-question").value = button.dataset.question;
    document.getElementById("coach-question").dispatchEvent(new Event("input"));
    document.getElementById("coach-question").focus();
  });
});

document.getElementById("coach-question").addEventListener("input", (event) => {
  document.getElementById("coach-count").textContent = `${event.target.value.length} / 500`;
});

coachForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const error = document.getElementById("coach-error");
  const answer = document.getElementById("coach-answer");
  const button = coachForm.querySelector('button[type="submit"]');
  error.hidden = true;
  button.disabled = true;
  button.textContent = "Thinking...";
  try {
    const result = await api("/api/coach", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question: document.getElementById("coach-question").value })
    });
    document.getElementById("answer-title").textContent = result.title;
    document.getElementById("answer-text").textContent = result.answer;
    document.getElementById("answer-detected").textContent = result.detected;
    document.getElementById("answer-why").textContent = result.why;
    document.getElementById("answer-basis").textContent = result.decision_basis;
    document.getElementById("answer-recommendation").textContent = result.recommendation;
    document.getElementById("answer-learning").textContent = result.learning;
    answer.hidden = false;
  } catch (requestError) {
    error.textContent = requestError.message;
    error.hidden = false;
  } finally {
    button.disabled = false;
    button.textContent = "Ask the coach";
  }
});

const quizQuestions = [
  {
    question: "A medicine label says, 'Store in a refrigerator.' What should guide its storage?",
    options: [
      ["label", "Follow that product's label."],
      ["cupboard", "Store every medicine in a cupboard."],
      ["freezer", "Put every medicine in a freezer."]
    ],
    correct: "label",
    explanation: "Storage directions vary. Follow the specific product label; not every medicine needs refrigeration."
  },
  {
    question: "A package shows an expiry month and year only. What date does this tracker use for its reminder?",
    options: [
      ["first", "The first day of that month."],
      ["last", "The final day of that month."],
      ["guess", "A date guessed from when it was purchased."]
    ],
    correct: "last",
    explanation: "For its reminder calculation, the tracker uses the month's final calendar day. Check the physical package and ask a professional about personal medicine decisions."
  },
  {
    question: "You find unused medicine at home. What is a responsible next step?",
    options: [
      ["flush", "Flush it straight away."],
      ["bin", "Put it in household waste without checking."],
      ["ask", "Ask a pharmacy or local waste authority about local options."]
    ],
    correct: "ask",
    explanation: "Disposal options vary by medicine and location. Follow the package and local official guidance."
  }
];
let quizIndex = 0;
let quizScore = 0;
let quizComplete = false;

function renderQuizQuestion() {
  quizComplete = false;
  const question = quizQuestions[quizIndex];
  const fieldset = document.getElementById("quiz-question");
  fieldset.querySelector("legend").textContent = question.question;
  const options = document.getElementById("quiz-options");
  options.replaceChildren();
  question.options.forEach(([value, labelText]) => {
    const label = createElement("label", undefined, "quiz-option");
    const input = document.createElement("input");
    input.type = "radio";
    input.name = "quiz";
    input.value = value;
    label.append(input, document.createTextNode(labelText));
    options.append(label);
  });
  document.getElementById("quiz-progress").textContent =
    `Question ${quizIndex + 1} of ${quizQuestions.length}`;
  document.getElementById("quiz-feedback").textContent = "";
  document.getElementById("quiz-feedback").className = "quiz-feedback";
  document.getElementById("quiz-submit").hidden = false;
  document.getElementById("quiz-next").hidden = true;
}

document.getElementById("quiz-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const choice = new FormData(event.currentTarget).get("quiz");
  const feedback = document.getElementById("quiz-feedback");
  if (!choice) {
    feedback.className = "quiz-feedback feedback-neutral";
    feedback.textContent = "Choose an answer first.";
    return;
  }
  const question = quizQuestions[quizIndex];
  if (choice === question.correct) {
    quizScore += 1;
    feedback.className = "quiz-feedback feedback-correct";
    feedback.textContent = `Correct. ${question.explanation}`;
  } else {
    feedback.className = "quiz-feedback feedback-review";
    feedback.textContent = `Let's review that. ${question.explanation}`;
  }
  document.querySelectorAll('#quiz-options input[name="quiz"]').forEach((input) => {
    input.disabled = true;
  });
  document.getElementById("quiz-submit").hidden = true;
  document.getElementById("quiz-next").hidden = false;
  document.getElementById("quiz-next").textContent =
    quizIndex === quizQuestions.length - 1 ? "See my score" : "Next question";
});

document.getElementById("quiz-next").addEventListener("click", () => {
  const feedback = document.getElementById("quiz-feedback");
  if (quizComplete) {
    quizIndex = 0;
    quizScore = 0;
    document.getElementById("quiz-question").hidden = false;
    renderQuizQuestion();
    return;
  }
  if (quizIndex < quizQuestions.length - 1) {
    quizIndex += 1;
    renderQuizQuestion();
    return;
  }
  document.getElementById("quiz-progress").textContent =
    `Quiz complete: ${quizScore} of ${quizQuestions.length} correct`;
  document.getElementById("quiz-question").hidden = true;
  quizComplete = true;
  document.getElementById("quiz-next").textContent = "Try again";
  feedback.className = "quiz-feedback feedback-neutral";
  feedback.textContent = "You can repeat the quiz to practise these everyday safety checks.";
});

renderQuizQuestion();
loadMedicines();
