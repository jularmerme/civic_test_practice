# Civics Coach - 2025 USCIS Naturalization Test (audio study)

Zero-dependency app (Node.js only needed to serve it). Questions and answers are spoken; you answer out loud.

## Run
```
cd C:\Users\Julian\Desktop\python_work\uscis_naturalization
npm start            # http://localhost:3000
npm run start:open   # same, and opens your browser
```
Use Chrome or Edge and allow the microphone. Custom port: `set PORT=8080 && npm start`.
No `npm install` is needed (no dependencies).

## Structure
```
uscis_naturalization/
├── index.html           main page (must stay in the root for GitHub Pages)
├── css/styles.css
├── js/
│   ├── app.js           audio, grading, spaced repetition, UI
│   └── data.js          128 questions + 30-day plan (window.QUESTIONS / window.PLAN)
├── data/questions.json  raw parsed questions from the USCIS PDF
├── docs/STUDY_PLAN.md   printable day-by-day plan (Dec 7, 2026 - Jan 5, 2027)
├── server.js            tiny local server for `npm start` (no dependencies)
├── package.json
├── .nojekyll            makes GitHub Pages serve the files as-is
└── README.md
```

## Publish on GitHub Pages
Repo > Settings > Pages > Source: "Deploy from a branch" > Branch `main`, folder `/ (root)`.
All paths in `index.html` are relative (`css/...`, `js/...`), so it works at `https://<user>.github.io/<repo>/`. Pages uses HTTPS, which phones need for the microphone.

## Modes
- **Listen:** reads each question and answer aloud, twice.
- **Drill:** reads the question, listens to your spoken answer, grades it, speaks the correct answer.
- **Mock interview:** officer voice, 20 questions, stops at 12 correct (pass) or 9 wrong. 65/20 mode: 10 questions, 6 to pass.
- **Spaced repetition:** missed questions return after 1, 3, 7, 14 days. Progress is saved in your browser (localStorage, per port, so keep using the same port).

## Before the interview
Q23, 29, 30, 38, 39, 57, 61, 62 depend on who holds office. Check https://www.uscis.gov/citizenship/testupdates the week of your interview and edit them in Settings. Rhode Island's governor changes in January 2027.

## Accounts
- `npm start` saves every account automatically to `data/users.json` in this folder (the file is git-ignored). Passwords are never stored, only a salted PBKDF2-SHA256 hash.
- Passwords need 8+ characters with a lowercase letter, a capital letter and a special character, typed twice.
- Without the server (for example GitHub Pages) accounts stay in the browser; use Settings > Export / Import backup.

## Privacy & cookies
- `js/consent.js` runs first. The app (`data.js`, `app.js`, `auth.js`) loads only after the visitor accepts the privacy & cookie notice; the choice is stored as `civ_consent`.
- The app sets no cookies and has no analytics, ads or third-party scripts. It uses local storage / IndexedDB only for the account, progress and settings.
- The notice is reopened from the footer link "Privacy & Cookies", where consent can be withdrawn and local data erased.
- Optional: set `CONTACT_EMAIL` at the top of `js/consent.js` to show a contact address in the notice.

## Install as an app (PWA)
- `manifest.webmanifest`, `sw.js`, `js/pwa.js` and `icons/` make the app installable and available offline (HTTPS or localhost only).
- Step-by-step for GitHub Pages, the QR code and Android: `docs/INSTALL_ANDROID.md`.
- Google Play / APK: `docs/ANDROID_PLAY_STORE.md`. The public privacy policy is `privacy.html`.
