const medicineForm = document.getElementById("medicine-form");
const saveButton = document.getElementById("save-button");
const formError = document.getElementById("form-error");
const loadError = document.getElementById("load-error");
const coachForm = document.getElementById("coach-form");
const STORAGE_KEY = "medicinewise.medicines.v1";
let medicines = [];

function validateMedicine(payload) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    throw new Error("Saved medicine data has an invalid record.");
  }
  if (typeof payload.name !== "string") {
    throw new Error("Medicine name must be text.");
  }
  const name = payload.name.trim();
  if (!name || name.length > 120 || /[\u0000-\u001f]/.test(name)) {
    throw new Error("Medicine name must be 1 to 120 printable characters.");
  }

  const expiryMonth = payload.expiry_month;
  if (typeof expiryMonth !== "string" || !/^\d{4}-(0[1-9]|1[0-2])$/.test(expiryMonth) ||
      Number(expiryMonth.slice(0, 4)) < 1) {
    throw new Error("Expiry must be a month in YYYY-MM format.");
  }

  const openedDiscardDate = payload.opened_discard_date === undefined ||
    payload.opened_discard_date === null || payload.opened_discard_date === ""
    ? null
    : payload.opened_discard_date;
  if (openedDiscardDate !== null && !isValidDate(openedDiscardDate)) {
    throw new Error("After-opening discard date must be a valid date.");
  }
  return { name, expiry_month: expiryMonth, opened_discard_date: openedDiscardDate };
}

function isValidDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const [year, month, day] = value.split("-").map(Number);
  if (year < 1 || month < 1 || month > 12) {
    return false;
  }
  const date = new Date(0);
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCFullYear(year, month - 1, day);
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day;
}

function loadStoredMedicines() {
  const stored = window.localStorage.getItem(STORAGE_KEY);
  if (stored === null) {
    return [];
  }
  let records;
  try {
    records = JSON.parse(stored);
  } catch {
    throw new Error("Saved medicine data is unreadable. Clear this site's browser data to start a new list.");
  }
  if (!Array.isArray(records)) {
    throw new Error("Saved medicine data has an invalid format. Clear this site's browser data to start a new list.");
  }
  return records.map((record) => {
    const medicine = validateMedicine(record);
    if (!Number.isSafeInteger(record.id) || record.id < 1) {
      throw new Error("Saved medicine data has an invalid record. Clear this site's browser data to start a new list.");
    }
    return { id: record.id, ...medicine };
  });
}

function saveStoredMedicines(records) {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
}

function endOfMonth(month) {
  const [year, value] = month.split("-").map(Number);
  const date = new Date(0);
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCFullYear(year, value, 0);
  const day = date.getUTCDate();
  return `${month}-${String(day).padStart(2, "0")}`;
}

function todayIso() {
  const today = new Date();
  const month = String(today.getMonth() + 1).padStart(2, "0");
  const day = String(today.getDate()).padStart(2, "0");
  return `${today.getFullYear()}-${month}-${day}`;
}

function dayDifference(later, earlier) {
  function utcDayNumber(value) {
    const [year, month, day] = value.split("-").map(Number);
    const date = new Date(0);
    date.setUTCHours(0, 0, 0, 0);
    date.setUTCFullYear(year, month - 1, day);
    return date.getTime() / 86_400_000;
  }
  return utcDayNumber(later) - utcDayNumber(earlier);
}

function decorateMedicine(record, currentDate) {
  const expiryDate = endOfMonth(record.expiry_month);
  const effectiveExpiryDate = record.opened_discard_date &&
    record.opened_discard_date < expiryDate
    ? record.opened_discard_date
    : expiryDate;
  const daysRemaining = dayDifference(effectiveExpiryDate, currentDate);
  let status;
  let statusLabel;
  let recommendation;
  let learning;

  if (daysRemaining < 0) {
    status = "expired";
    statusLabel = "Expired";
    recommendation = "Check the physical package and ask a pharmacist or healthcare professional before making any decision about this medicine.";
    learning = "The date is printed by the manufacturer. This tracker cannot check the product or decide whether to take, stop, replace, or change it. This reminder is not a recommendation to take or change medicine.";
  } else if (daysRemaining <= 30) {
    status = "expiring_soon";
    statusLabel = daysRemaining === 0 ? "Expires today" : "Expiring soon";
    recommendation = "Check the package and any after-opening instructions. If you have a question about this medicine, ask a pharmacist.";
    learning = "The app gives a reminder based on the date entered; it does not tell you to take, stop, replace, or change any medicine.";
  } else {
    status = "in_date";
    statusLabel = "In date";
    recommendation = "Keep following the package and prescription directions, including storage instructions.";
    learning = "An in-date status only means the dates entered are more than 30 days away. It is not a recommendation to use the medicine.";
  }

  const earlierDiscardDate = record.opened_discard_date &&
    record.opened_discard_date < expiryDate;
  return {
    ...record,
    expiry_date: expiryDate,
    effective_expiry_date: effectiveExpiryDate,
    days_remaining: daysRemaining,
    status,
    status_label: statusLabel,
    detected: earlierDiscardDate
      ? `Package expiry is ${expiryDate}; the entered after-opening discard date is ${record.opened_discard_date}.`
      : `Package expiry month ${record.expiry_month} ends on ${expiryDate}.`,
    why: `The calculated date is ${Math.abs(daysRemaining)} day(s) ${daysRemaining < 0 ? "past" : "away"}.`,
    decision_basis: earlierDiscardDate
      ? "The after-opening date is earlier, so the tracker uses it for this reminder. Verify that date against the product leaflet."
      : "The tracker compares the last day of the entered expiry month with today's date.",
    recommendation,
    learning
  };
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

function loadMedicines() {
  loadError.hidden = true;
  try {
    const records = loadStoredMedicines();
    const currentDate = todayIso();
    medicines = records.map((record) => decorateMedicine(record, currentDate));
    const summary = { in_date: 0, expiring_soon: 0, expired: 0 };
    medicines.forEach((item) => { summary[item.status] += 1; });
    medicines.sort((left, right) =>
      ["expired", "expiring_soon", "in_date"].indexOf(left.status) -
        ["expired", "expiring_soon", "in_date"].indexOf(right.status) ||
      left.expiry_date.localeCompare(right.expiry_date) ||
      left.name.localeCompare(right.name, undefined, { sensitivity: "base" })
    );
    document.getElementById("count-in-date").textContent = summary.in_date;
    document.getElementById("count-soon").textContent = summary.expiring_soon;
    document.getElementById("count-expired").textContent = summary.expired;
    renderList();
  } catch (error) {
    medicines = [];
    loadError.textContent = `${error.message} Your list is stored only in this browser.`;
    loadError.hidden = false;
    renderList();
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

function removeMedicine(item) {
  if (!window.confirm(`Remove "${item.name}" from your home list?`)) {
    return;
  }
  try {
    saveStoredMedicines(loadStoredMedicines().filter((record) => record.id !== item.id));
    loadMedicines();
  } catch (error) {
    loadError.textContent = error.message;
    loadError.hidden = false;
  }
}

medicineForm.addEventListener("submit", (event) => {
  event.preventDefault();
  formError.hidden = true;
  saveButton.disabled = true;
  saveButton.textContent = "Saving...";

  const id = document.getElementById("editing-id").value;
  try {
    const medicine = validateMedicine({
      name: document.getElementById("medicine-name").value,
      expiry_month: document.getElementById("expiry-month").value,
      opened_discard_date: document.getElementById("opened-discard-date").value || null
    });
    const records = loadStoredMedicines();
    if (id) {
      const index = records.findIndex((record) => record.id === Number(id));
      if (index < 0) {
        throw new Error("That saved medicine could not be found. Refresh the list and try again.");
      }
      records[index] = { id: Number(id), ...medicine };
    } else {
      records.push({
        id: records.reduce((maximum, record) => Math.max(maximum, record.id), 0) + 1,
        ...medicine
      });
    }
    saveStoredMedicines(records);
    resetMedicineForm();
    loadMedicines();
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

function answerSafetyQuestion(question) {
  if (typeof question !== "string" || !question.trim()) {
    throw new Error("Enter a general medicine-safety question.");
  }
  question = question.trim();
  if (question.length > 500) {
    throw new Error("Question must be 500 characters or fewer.");
  }

  const normalized = question.toLocaleLowerCase().replace(/\s+/g, " ");
  const topics = [
    ["disposal", ["dispose", "disposal", "throw away", "leftover", "unused", "flush", "bin"], "Safe disposal", "Medicine disposal rules can differ by product and location. Follow the package and local official guidance; do not assume every medicine belongs in the same kind of waste.", "Ask a pharmacy or local waste authority about take-back options and follow their local instructions.", "A pharmacy or local waste authority can tell you which disposal options are available where you live."],
    ["storage", ["store", "storage", "keep", "heat", "moisture", "refrigerat", "fridge"], "Storage basics", "Storage directions vary. Check the label or leaflet, keep medicines in their original packaging, and keep them away from children and pets. A refrigerator is not right for every medicine.", "Read the product's storage directions; ask a pharmacist if they are missing or unclear.", "For example, one product may need refrigeration while another should be kept at room temperature. Follow each product's own label."],
    ["expiry", ["expired", "expiry", "expire", "out of date", "past date"], "Expiry dates", "An expiry date is printed on the product packaging. If only a month and year are shown, this tracker uses that month's final calendar day for its date reminder. It cannot verify the package or assess the medicine.", "Check the physical package and ask a pharmacist or healthcare professional before making any decision about a specific medicine.", "A month-only date is different from a date written with a day. The tracker uses the month's final calendar day as a reminder rule, not as a personal use decision."],
    ["missed_dose", ["missed dose", "missed a dose", "forgot dose", "forgot a dose", "skip dose", "double dose", "miss a dose"], "Missed doses", "Instructions after a missed dose depend on the specific medicine and situation. This coach cannot decide what you should take or when.", "Check the medicine's leaflet or contact a pharmacist or prescriber before deciding what to do.", "There is no single missed-dose rule that applies to every medicine. The product instructions matter."],
    ["children", ["child", "children", "kid", "swallowed", "ingested"], "Medicine around children", "Store medicines securely, out of sight and reach of children and pets. A possible accidental swallowing needs advice from a qualified local service.", "If a child may have swallowed medicine, contact your local poison information or urgent healthcare service now; use emergency services for severe symptoms.", "Child-resistant packaging is not child-proof. Safe storage means keeping medicines secured and out of reach."],
    ["interactions", ["interaction", "combine", "together", "mix", "supplement", "side effect"], "Interactions and side effects", "Whether medicines, supplements, or foods can be used together depends on the products and the person. This general coach cannot check an individual's interactions or side effects.", "Ask a pharmacist or prescriber to review the specific products before making a decision.", "Bring the names or packages of all medicines and supplements when you ask a professional to review them."],
    ["safe_use", ["use safely", "use medicine", "take medicine", "medicine safely", "label", "dose", "dosage"], "Responsible use", "Product and prescription directions are specific to the medicine and person. This coach cannot choose a dose or make a treatment decision.", "Read the current package and prescription instructions; contact a pharmacist or prescriber when anything is unclear.", "Check the medicine name and directions on the package each time, and keep prescription medicines for the person they were prescribed for."]
  ];
  const matchedTopic = topics.find((topic) =>
    topic[1].some((keyword) => normalized.includes(keyword))
  );
  if (matchedTopic) {
    const [topic, keywords, title, answer, recommendation, learning] = matchedTopic;
    const keyword = keywords.find((candidate) => normalized.includes(candidate));
    return {
      topic,
      title,
      answer,
      detected: `This looks like a general question about ${title.toLocaleLowerCase()}.`,
      why: `The question included the phrase '${keyword}'.`,
      decision_basis: "The coach uses local keyword matching to choose a reviewed topic. It does not assess a person, a product, or a treatment.",
      recommendation,
      learning
    };
  }
  return {
    topic: "professional_advice",
    title: "Ask a qualified professional",
    answer: "I can explain general storage, expiry, disposal, and responsible-use habits, but I cannot assess a person's medicine, dose, diagnosis, or treatment. Check the package leaflet and ask a pharmacist or prescriber about a specific medicine.",
    detected: "This question may need advice about a specific person or medicine.",
    why: "It did not clearly match one of the coach's general learning topics.",
    decision_basis: "The coach uses local keyword matching and cannot assess personal medical details or make treatment decisions.",
    recommendation: "Check the package leaflet and ask a pharmacist or prescriber before making a decision about a specific medicine.",
    learning: "General safety information is not a substitute for advice about an individual medicine or person."
  };
}

coachForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const error = document.getElementById("coach-error");
  const answer = document.getElementById("coach-answer");
  const button = coachForm.querySelector('button[type="submit"]');
  error.hidden = true;
  button.disabled = true;
  button.textContent = "Checking guidance...";
  try {
    const result = answerSafetyQuestion(document.getElementById("coach-question").value);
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
