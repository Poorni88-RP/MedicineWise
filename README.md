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
- Persist inventory in this browser. The optional local Python API stores its records in SQLite. No external AI service is used.

The coach is a local rule-guided educational agent, not a generative AI or healthcare professional. Its answers explain their topic match and limitations. The app never decides whether anyone should start, stop, change, replace, or take a medicine. Follow package and prescription instructions; ask a pharmacist or healthcare professional about personal questions.

## Run locally

Requires Python 3. No third-party packages are needed.

```powershell
cd "C:\Users\darsh.DARSHAN\Downloads\ai-agent-project"
python main.py
```

Open http://127.0.0.1:8000. Press `Ctrl+C` in the terminal to stop the server.

The browser app stores its list in browser storage, separately for each browser and device. The optional Python API stores API records in `medicine_tracker.db` in the project directory; do not expose the Python server on a public network.

## Publish on GitHub Pages

The browser app can be published as a static site. In the repository on GitHub, open **Settings → Pages**, set the build and deployment source to **GitHub Actions**, and push to the `main` or `master` branch. The workflow publishes the contents of `static/`.

GitHub Pages does not run the Python server or provide the SQLite database. On the published site, each visitor's list is stored only in that visitor's browser and is not shared or synced across devices. The coach also runs locally in the browser and does not call an API.

## API

- `GET /api/medicines` — inventory, status summaries, and per-item explanations (local Python server only; not used by the static page).
- `POST /api/medicines` — add a medicine (`name`, `expiry_month`, optional `opened_discard_date`).
- `PUT /api/medicines/{id}` — edit a medicine.
- `DELETE /api/medicines/{id}` — remove a medicine.
- `POST /api/coach` — receive general educational guidance for a short question (local Python server only; the static page runs this logic in the browser).
- `GET /api/health` — check server availability (local Python server only).
- ##powershell
- 💊 MedicineWise – Medicine Safety Learning Hub

📌 About the Project

MedicineWise is an interactive web-based medicine safety learning platform designed to help users manage medicines responsibly. It helps users track medicine expiry dates, understand medicine storage instructions, learn safe disposal practices, and improve their medicine safety awareness.

The application combines a medicine tracker, a rule-guided safety coach, and an interactive knowledge-check quiz.

🎯 Objectives

- To help users track medicine expiry dates.
- To provide information about proper medicine storage.
- To educate users about safe medicine disposal.
- To improve awareness of responsible medicine management.
- To provide an interactive learning experience.

✨ Features

1. Medicine Expiry Tracker – Add, edit, search, filter, export, and remove medicine records.
2. Expiry Status Detection – Identify medicine expiry status using package expiry dates.
3. Medicine Safety Coach – Get educational guidance about expiry, storage, disposal, missed doses, and responsible medicine use.
4. Storage Guidance – Learn general medicine storage practices.
5. Safe Disposal Guidance – Understand responsible medicine disposal.
6. Interactive Quiz – Test medicine safety knowledge through a three-question quiz.
7. Browser Storage – Save medicine records locally in the browser.
8. SQLite Database – The optional Python API stores records using SQLite.

🛠️ Technologies Used

- Python
- HTML5
- CSS3
- JavaScript
- SQLite
- Git and GitHub

📂 Project Structure

MEDICINEWISE_PROJECT/
│
├── ai-agent-project/
│   ├── main.py
│   ├── medicine_store.py
│   ├── safety_guide.py
│   ├── server.py
│   ├── tools.py
│   │
│   ├── static/
│   │   ├── index.html
│   │   ├── styles.css
│   │   └── app.js
│   │
│   ├── tests/
│   │   ├── test_medicine_store.py
│   │   ├── test_safety_guide.py
│   │   └── test_server.py
│   │
│   └── medicine_tracker.db
│
└── README.md

⚙️ How to Run the Project

Step 1: Clone the Repository

git clone https://github.com/Poorni88-RP/MEDICINEWISE_PROJECT.git

Step 2: Open the Project Folder

cd MEDICINEWISE_PROJECT/ai-agent-project

Step 3: Run the Application

python main.py

Step 4: Open in Browser

Open the local address displayed in your terminal.

🧠 Working Principle

The application works through three main components:

- Medicine Tracker: Manages medicine information and expiry dates.
- Safety Coach: Provides rule-based educational guidance.
- Knowledge Quiz: Tests users' understanding of medicine safety.

🔐 Safety and Privacy

- Medicine records can be stored locally in the browser.
- The optional Python API uses an SQLite database.
- The safety coach provides educational information.
- The application does not make medical decisions or prescribe medicines.

🚀 Future Enhancements

- Email and notification reminders for medicine expiry.
- Improved medicine search and filtering.
- Mobile-friendly user interface.
- Additional medicine safety learning modules.
- Enhanced reporting and analytics.

⚠️ Disclaimer

MedicineWise is an educational project and is not a substitute for professional medical advice. Users should follow package instructions and consult a pharmacist or healthcare professional for personal medicine-related questions.

👩‍💻 Developed By

Poornima RP

 Project Name – Medicine Safety Learning Hub

📄 License

This project is developed for educational purposes.
