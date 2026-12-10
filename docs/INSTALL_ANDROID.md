# Install Civics Coach on Android (QR code)

The app is an installable web app (PWA). Android installs it from a web address (HTTPS), so it must be hosted first.

## 1. Publish it free on GitHub Pages
1. Create a GitHub repository and upload this whole folder (`index.html`, `css/`, `js/`, `icons/`, `sw.js`, `manifest.webmanifest`, `.nojekyll`). `data/users.json` is git-ignored and is not uploaded.
2. Repo > Settings > Pages > Source: "Deploy from a branch" > Branch `main`, folder `/ (root)` > Save.
3. After a minute the site is live at `https://<your-user>.github.io/<repo>/`.

## 2. Make the QR code
Open that address in Chrome on your PC, click the address bar, then Share > "Create QR code" (or paste the address into any free QR generator). Print it or show it on screen.

## 3. Install on an Android phone
1. Scan the QR code with the camera and open the link in Chrome.
2. Accept the privacy notice, then tap **Install app** in the header (or Chrome menu > "Install app" / "Add to Home screen").
3. The app now opens full screen from the home screen and works offline.

## Notes
- Allow the microphone when asked. Voice answers use Chrome's speech recognition and need internet; typed answers always work.
- Accounts and progress are stored on each phone separately. There is no shared server, so a new phone starts empty (use Settings > Export / Import backup to move them).
- After you change the files, bump the version in `sw.js` (`CACHE`) and in `js/consent.js` (`SV`) so phones fetch the new version.

## Later: Google Play
Wrap the hosted address as a Trusted Web Activity (PWABuilder or Bubblewrap) to get an `.aab`/`.apk`. A TWA runs inside Chrome, so speech recognition keeps working. New personal Play accounts must run a closed test with 12 testers for 14 days before publishing, and Play needs a public privacy-policy page.
