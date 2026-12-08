# MedicineWise: Medicine Safety Learning Hub

## Abstract

MedicineWise is an interactive educational web application for responsible medicine management. It combines a local inventory with expiry awareness, practical label and storage lessons, disposal information, a rule-guided question-and-answer coach, and a short interactive quiz. Date classifications include explanations so users can understand what the tracker detected, how it made its decision, and what the limitations are. It never gives individualized treatment or dosing advice.

## 1. Purpose and learning goals

Medicine expiry is only one part of medicine safety. People also need to follow product labels, store medicines as directed, notice after-opening discard instructions, keep medicines away from children and pets, and use local official guidance for disposal.

- **Practical purpose:** help people manage a simple medicine list at home.
- **Educational purpose:** teach responsible medicine habits through plain-language lessons, decision explanations, a question-and-answer coach, and a quiz.

## 2. Features

- Create, edit, search, filter, export, and remove medicine records.
- Track the package expiry month and an optional after-opening discard date read from the package or leaflet.
- Calculate and explain in-date, expiring-soon, and expired statuses.
- Show what date was detected, why an item was flagged, how the tracker decided, a general next step, and a learning point.
- Provide interactive lessons about labels, storage, inventory management, and disposal.
- Provide a local rule-guided Q&A coach and a knowledge-check quiz.
- Persist inventory in a local SQLite database.

## 3. Step-by-step user workflow

1. The user opens the frontend at `http://127.0.0.1:8000`.
2. The user records the medicine name and expiry month shown on the physical package.
3. If the package or leaflet gives a shorter discard date after opening, the user may enter that exact date. The app does not guess it.
4. The browser sends the information to the local Python API, which validates the input and saves it to SQLite.
5. The backend compares today's local date with the package month-end and, if entered, the after-opening date.
6. The interface displays summary counts and searchable, filterable records. Expanding “Why this status?” explains the detected dates, rule, general next step, and learning point.
7. The user can edit or remove a record and export a CSV copy for personal use.
8. The user can review lessons, ask the rule-guided coach a general question, and complete the quiz.

## 4. Expiry decision logic

For package labels that show only a month and year, the backend calculates the month's final calendar day, including leap years. If the user enters an after-opening discard date, the earlier of that date and the package expiry is treated as the earliest recorded date. The optional date must come from the product packaging or leaflet.

- **Expired:** earliest recorded date is before today.
- **Expiring soon:** earliest recorded date is today through 30 days away, inclusive.
- **In date:** earliest recorded date is more than 30 days away.

The response contains the date detected, why it was flagged, how the rule worked, a general next step, and a learning point. These are educational explanations—not individualized recommendations to take, stop, change, or replace a medicine.

## 5. Educational question-and-answer coach

The coach in `safety_guide.py` uses local topic and keyword rules to select reviewed, general guidance on expiry, storage, disposal, missed doses, children, interactions, and responsible use. Questions are limited in length and are not saved or sent to an external AI service.

This is a rule-guided educational agent, not a generative language model or a medical professional. If a question is outside the supported topics, it directs the user to a pharmacist or prescriber. It does not provide personalized diagnosis, dosing, interaction, or treatment decisions.

## 6. Architecture

```text
Browser: HTML, CSS, JavaScript
  ├─ Inventory form, search, filters, editing, export
  ├─ Learning cards, quiz, and safety coach
  └─ Same-origin JSON API requests
            |
            v
Python HTTP server: server.py (127.0.0.1)
  ├─ Validates inputs and serves the frontend
  ├─ Provides CRUD and coach API endpoints
  └─ Returns date explanations and educational responses
            |
            +--> medicine_store.py: validation, date logic, SQLite
            +--> safety_guide.py: local rule-guided educational Q&A
            +--> medicine_tracker.db: local inventory
```

## 7. Data model and API

The `medicines` table stores a generated ID, name, package expiry month, optional after-opening discard date, and creation timestamp. The application does not collect dosage or medical history. Schema setup adds the optional discard-date field to an older database without removing existing records.

- `GET /api/medicines`: list and status summary with explanations.
- `POST /api/medicines`: create a record.
- `PUT /api/medicines/{id}`: update a record.
- `DELETE /api/medicines/{id}`: remove a record.
- `POST /api/coach`: receive general safety education.
- `GET /api/health`: health check.

Database operations use parameterized SQL. The API validates names, dates, JSON structure, and request size and responds explicitly to invalid input or missing record IDs.

## 8. Privacy and limitations

The server binds to `127.0.0.1` by default, and the inventory is stored in a SQLite file on the same computer. No cloud API or external AI service is used. People with access to the computer or database file may be able to read the inventory; use a trusted device and protect the computer account. Do not expose this local server publicly without appropriate security controls.

The app cannot verify medicine identity, product condition, package details, or the accuracy of entered data. Product storage and after-opening instructions vary; follow the actual label and leaflet. Some medicines have a shorter discard date after opening, and the app relies on the user to enter it correctly.

An expiry date is important product information, but the app cannot assess a medicine or decide what a person should do with it. The app never decides that anyone should take, stop, change, or replace a medicine. For personal questions, missed doses, potential interactions, or accidental ingestion, contact a pharmacist or healthcare professional; seek urgent local help when needed. For disposal, follow package and local official guidance.

## 9. Testing

Run the suite from the project directory:

```powershell
python -m unittest discover -s tests -v
```

The tests cover expiry month-end and leap-year calculations, 30-day status boundaries, earlier after-opening dates, explanations, edits, database persistence and migration, API validation and CRUD operations, frontend asset delivery, and coach responses.

## 10. Run the application

```powershell
python main.py
```

Open `http://127.0.0.1:8000` and stop the server with `Ctrl+C`.

## 11. Conclusion

MedicineWise makes education part of the everyday inventory workflow. It explains date alerts, teaches label and storage habits, offers safe disposal awareness, and gives users a rule-guided place to ask general questions. The package label and qualified healthcare professionals remain the authority for personal medicine decisions.
