# Civics Coach - USCIS 2025 Naturalization Civics Test (audio study)

An audio-first study app for the **2025 USCIS civics test** (128 questions, USCIS form M-1778). Questions and answers are spoken aloud and you answer out loud, like the real oral interview. It includes a 30-day study plan, spaced repetition and a mock interview.

- **Live site:** https://jularmerme.github.io/civic_test_practice/
- **Repository:** https://github.com/jularmerme/civic_test_practice
- Zero dependencies. No build step. Node.js is only needed for the optional local server.
- Independent practice tool. It is not affiliated with or endorsed by USCIS.
- **Source of the questions:** the 128 questions and answers are the official USCIS study material for the 2025 civics test (M-1778). They were not created or designed by the developer. Original: [2025 Civics Test, 128 Questions and Answers (PDF)](https://www.uscis.gov/sites/default/files/document/questions-and-answers/2025-Civics-Test-128-Questions-and-Answers.pdf).

## Quick start

**Use it online:** open the live site in Chrome or Edge (or Chrome on Android), accept the privacy notice and allow the microphone.

**Run it locally:**
```
cd D:\Repositories\civic_test_practice
npm start            # http://localhost:3000
npm run start:open   # same, and opens your browser
```
Custom port: `set PORT=8080 && npm start`. No `npm install` is needed. Use `http://localhost` or `https://`; the microphone does not work from a `file://` path.

## Features
- **Listen:** reads each question once, then lists and reads the accepted answers. Pause / Play, Repeat, Previous and Next/Finish buttons.
- **Drill:** reads a question and listens for your spoken answer, with a typed-answer box as an alternative. It grades the answer, speaks the correct one and shows the accepted answers. The answer panel is disabled until the question has been read.
- **Mock interview:** officer voice, 20 questions, stops at 12 correct (pass) or 9 wrong. 65/20 mode: 10 questions, 6 to pass.
- **Quick practice:** 5, 10, 15 or 20 random questions that avoid today's plan questions. Listen, then Drill the same set, with Start over and New questions.
- **Review due, Weak spots, The 20 starred, Random 20, Go to question #.**
- **Study plan builder:** pick your interview date, a start and end date, or a number of days (5 to 120) and the app spreads the questions over those days. It starts with the 20 starred questions, then the rest by topic, then review, weak-spot days, mock interviews and a light final day. A preview shows the daily load and warns when it is too heavy. **Rebuild from today** respreads only the questions you have not mastered over the remaining days. The default is a 30-day plan.
- **Plan days are clickable:** click any day to Listen or Drill it without changing the current day, so missed days are easy to catch up.
- **Spaced repetition:** a question is *mastered* after 3 correct answers in a row. A wrong answer resets the streak. Reviews return after 1, 3, 7 and 14 days.
- **Smart answer checking:** accepts spoken or typed numbers either way ("27" or "twenty seven"), sound-alike names, last names for officials, and the speech engine's alternative guesses. Strictness is adjustable in Settings.
- **"Name three..." questions** (for example Q126, three national holidays): the microphone keeps listening while you list your answers, shows how many it has heard ("Heard 2 of 3"), and waits up to 8 seconds of silence before it grades. Tap the mic when you are done. Common ways of saying an answer count too ("Christmas", "Thanksgiving", "Fourth of July", "MLK Day"), and every accepted answer is shown on the result card.
- **Resume after a refresh**, progress bar that turns green or red per question, light and dark themes, and a layout that adapts to phones. Buttons have glowing colored borders and a 3D press effect (green = listen / go, red = drill / stop, yellow = repeat / retry, blue = navigate).
- **Accounts** (local, no server): name, email and password, with a personal greeting and progress kept per user.
- **Installable app (PWA)** that works offline.

## Project structure
```
civic_test_practice/
├── index.html               main page (must stay in the root for GitHub Pages)
├── privacy.html             public privacy policy page
├── manifest.webmanifest     PWA manifest
├── sw.js                    service worker (offline copy of the app's own files)
├── css/
│   └── styles.css
├── js/
│   ├── consent.js           privacy & cookie consent gate, loads the other scripts after acceptance
│   ├── data.js              128 questions + 30-day plan (window.QUESTIONS / window.PLAN)
│   ├── app.js               audio, grading, spaced repetition, sessions, UI
│   ├── auth.js              local accounts, password hashing, sign-in, users.json handling
│   ├── planner.js           study plan builder (interview date / start-end dates / number of days)
│   ├── datepicker.js        styled calendar that replaces the browser's date popup
│   ├── celebrate.js         congratulations pop-up shown when the plan is finished
│   └── pwa.js               service worker registration and "Install app" button
- **Finish celebration:** when every day of your plan is done and every question has been answered at least once, a congratulations pop-up wishes you luck at your interview (shown once per plan). Reopen it any time from **View my congratulations** under the plan, or preview it in Settings.
├── icons/                   app icons (192, 512, maskable, Apple touch, favicon)
├── data/
│   └── questions.json       raw questions parsed from the USCIS PDF
├── docs/
│   ├── STUDY_PLAN.md            printable day-by-day plan
│   ├── INSTALL_ANDROID.md       GitHub Pages, QR code and Android install
│   ├── ANDROID_PLAY_STORE.md    APK / Google Play guide (Trusted Web Activity)
│   └── assetlinks.template.json
├── server.js                tiny local server for `npm start`, also saves accounts to data/users.json
├── package.json
├── .nojekyll                makes GitHub Pages serve the files as-is
└── .gitignore               keeps data/users.json and node_modules out of the repository
```

## Study plan
The default plan has 30 days. Build your own with **Build my study plan** on the home screen (see Features). The default is laid out like this:
- **Days 1-3:** the 20 starred questions (the 65/20 set).
- **Days 4-20:** the other 108 questions, about 6-7 a day.
- **Days 21-24:** review by category.
- **Days 25-26:** your missed questions.
- **Days 27-29:** three mock interviews.
- **Day 30:** check the officials' names, light review.

The full plan is in [`docs/STUDY_PLAN.md`](docs/STUDY_PLAN.md) and in the app.

## Before the interview
Questions 23, 29, 30, 38, 39, 57, 61 and 62 depend on who holds office when you interview. Check https://www.uscis.gov/citizenship/testupdates the week of your interview and edit them in **Settings**. The defaults are for Rhode Island, and the governor changes in January 2027. The 2025 test applies to people who filed Form N-400 on or after October 20, 2025.

## Accounts and data
- Accounts live in the browser's local storage. With `npm start`, they are also saved to `data/users.json` in the project folder (git-ignored, never published).
- Passwords are never stored, only a salted PBKDF2-SHA256 hash. Passwords need 8+ characters with a lowercase letter, a capital letter and a special character, typed twice.
- **Forgot your password?** At sign-up you get a one-time **recovery code** (16 characters, only its hash is stored). On the sign-in screen, **Forgot your password?** takes your email and the code and sets a new password; your progress is kept and a fresh recovery code is issued. Accounts made earlier can create a code in **Settings > Password & recovery** (needs the current password). There is no email service, so a lost password with no recovery code cannot be reset.
- Each account gets an internal numeric ID (1 to 999999) that its progress is stored under.
- On the hosted site, or any host without the server, accounts stay in that browser on that device. They are **not** shared between devices. Use **Settings > Export / Import backup** to move them.

## Privacy, cookies and security
- `js/consent.js` runs first. The app scripts load only after the visitor accepts the privacy notice (choice stored as `civ_consent`). The footer link **Privacy & Cookies** reopens the notice and can withdraw consent and erase local data.
- The app sets **no cookies** and has no analytics, ads or third-party scripts.
- A strict Content-Security-Policy, input validation and sanitizing, a login throttle and a hidden bot trap are in place. `server.js` validates everything it writes to `users.json`.
- The public policy is [`privacy.html`](privacy.html). It is not legal advice.

## Deploy to GitHub Pages
Repo > Settings > Pages > Source: **Deploy from a branch** > Branch `main`, folder `/ (root)`. All paths are relative, so it works at `https://<user>.github.io/<repo>/`. GitHub Pages is HTTPS, which phones need for the microphone and for installing the app. After changing files, bump the version in `sw.js` (`CACHE`), in `js/consent.js` (`SV`) and in the `?v=` tags of `index.html` and `privacy.html` so browsers fetch the new files.

**Updates reach installed apps by themselves.** When someone opens the app online it loads the newest files from the site, and a running app checks for a new version when it comes back to the foreground and every 30 minutes. When a new version has been downloaded, a **New version available** banner offers **Reload** (a session in progress resumes afterwards) or **Later**. Keep the `civ_` storage keys unchanged between releases so users keep their accounts and progress.

## Install on Android and publish
- **PWA / QR code:** [`docs/INSTALL_ANDROID.md`](docs/INSTALL_ANDROID.md).
- **APK / Google Play:** [`docs/ANDROID_PLAY_STORE.md`](docs/ANDROID_PLAY_STORE.md). A Trusted Web Activity keeps voice recognition working.

## Browser support
Chrome and Edge give the best results, including Chrome on Android. Voice answers use the browser's speech recognition, which needs an internet connection. Safari and Firefox have limited or no speech recognition, so typed answers are the fallback there.

## Credits
Designed & built by Julian Mercado. The 128 questions and answers come from the official USCIS 2025 civics test study material (M-1778). They were not created or designed by the developer: https://www.uscis.gov/sites/default/files/document/questions-and-answers/2025-Civics-Test-128-Questions-and-Answers.pdf
