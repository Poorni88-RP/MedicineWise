# MedicineWise — Medicine Safety Learning Hub

MedicineWise is an interactive, local-first learning platform for responsible medicine management. It combines a medicine home list with expiry explanations, label/storage/disposal lessons, a rule-guided safety coach, and a short knowledge-check quiz.

## Features

- Add, edit, search, filter, export, and remove local medicine records.
- Record the expiry month shown on the package.
- Optionally record an earlier discard-after-opening date only when the package or leaflet gives one.
- Expand **Why this status?** to see what the tracker detected, why it was flagged, how it decided, a general next step, and what to learn.
- Learn how to read labels, store medicines as directed, manage dates, and follow local disposal guidance.
- Ask the educational coach general questions about expiry, storage, disposal, missed doses, children, interactions, and responsible use. Answers explain the matched topic, why it matched, how local keyword rules chose it, a safe next step, and a learning point.
- Follow a visual example of month-only expiry-date comparisons.
- Take a three-question interactive quiz with explanations and a score.
- Persist inventory in a local SQLite database. No external AI or cloud service is used.

The coach is a local rule-guided educational agent, not a generative AI or healthcare professional. Its answers explain their topic match and limitations. The app never decides whether anyone should start, stop, change, replace, or take a medicine. Follow package and prescription instructions; ask a pharmacist or healthcare professional about personal questions.

## Run locally

Requires Python 3. No third-party packages are needed.

```powershell
cd "C:\Users\darsh.DARSHAN\Downloads\ai-agent-project"
python main.py
```

Open <http://127.0.0.1:8000>. Press `Ctrl+C` in the terminal to stop the server.

Inventory is saved to `medicine_tracker.db` in the project directory. It stays on this computer; do not expose the server on a public network.

## API

- `GET /api/medicines` — inventory, status summaries, and per-item explanations.
- `POST /api/medicines` — add a medicine (`name`, `expiry_month`, optional `opened_discard_date`).
- `PUT /api/medicines/{id}` — edit a medicine.
- `DELETE /api/medicines/{id}` — remove a medicine.
- `POST /api/coach` — receive general educational guidance for a short question.
- `GET /api/health` — check server availability.

## Tests

```powershell
python -m unittest discover -s tests -v
```
