# Civics Coach on Android: APK download and Google Play

The app is a PWA (installable web app). To get a real Android package (`.apk` / `.aab`), wrap the **hosted** site as a
**Trusted Web Activity (TWA)**. A TWA runs your site inside Chrome, so voice recognition keeps working. (WebView-based
wrappers such as Cordova or Capacitor usually do not support the browser speech API.)

> Nothing in this guide has been run for you. Follow it on your PC and check each step.

## 0. Before you start
1. Host the site with HTTPS (see `INSTALL_ANDROID.md`, GitHub Pages).
2. **Important:** a TWA needs the file `/.well-known/assetlinks.json` at the **root of the web address's domain**.
   - `https://USER.github.io/REPO/` (a project page) has its root at `https://USER.github.io/`, which belongs to a different repo.
   - Easiest fix: name the repo exactly `USER.github.io` so the app lives at `https://USER.github.io/`, or use a custom domain
     (for example `civics.julianmercado.site`) pointed at GitHub Pages.
3. Keep the `.nojekyll` file in the repo so GitHub serves the `.well-known` folder.
4. Open `privacy.html` on the live site and check it loads. Google Play needs this public privacy-policy URL.

## 1. Build the package (pick one)

### A. PWABuilder (no coding, recommended)
1. Go to https://www.pwabuilder.com and enter your live site address.
2. Fix anything it flags (manifest, icons and service worker are already included).
3. Choose **Package for stores** > **Android**.
4. Pick a package ID (for example `site.julianmercado.civicscoach`). Keep the **signing key** it generates and its password somewhere safe. Losing it blocks future updates.
5. Download the zip. It contains an `.aab` (for Google Play), an `.apk` (for direct install), the signing key and an `assetlinks.json` snippet.

### B. Bubblewrap (command line)
Needs Node.js, a JDK and the Android SDK. See https://github.com/GoogleChromeLabs/bubblewrap
```
npm i -g @bubblewrap/cli
bubblewrap init --manifest=https://YOUR-SITE/manifest.webmanifest
bubblewrap build
```

## 2. Link the app to your site (assetlinks.json)
1. Copy `docs/assetlinks.template.json` to `.well-known/assetlinks.json` in your repo.
2. Replace `package_name` with your package ID and the fingerprint with the **SHA-256** of your signing key (PWABuilder shows it).
3. If you use Google Play, also add the **Play App Signing** SHA-256 (Play Console > Setup > App signing). Both fingerprints can be listed.
4. Publish and check that `https://YOUR-SITE/.well-known/assetlinks.json` opens in a browser.
Without this link the app opens with a Chrome address bar on top.

## 3A. Install from a QR code (no Play Store)
1. Create a GitHub **Release** and attach the `.apk`.
2. Make a QR code of the release download link.
3. On the phone: scan, download, open the file, and allow "install unknown apps" for the browser when Android asks. Play Protect may show a warning for apps outside the store.

## 3B. Publish on Google Play
1. Create a Google Play Console developer account (one-time registration fee; identity verification is required).
2. **New personal accounts** must run a **closed test with at least 12 testers opted in for 14 days in a row** before production access. Plan for this first.
3. Create the app and upload the `.aab` to a closed testing track.
4. Fill in the store listing: name, short and full description, 512x512 icon (`icons/icon-512.png`), phone screenshots, and the privacy-policy URL (`privacy.html` on your site).
5. Complete: Data safety form, Content rating, Target audience (adults; not directed to children), and the Ads declaration (no ads).
   - Data safety answers for this app: no data is sent off the device, no third-party sharing, no ads or analytics. Say that the app stores account details locally on the device.
6. After the closed test, apply for production access and release.

## Updating later
Change the files, bump `CACHE` in `sw.js` and `SV` in `js/consent.js`, push to GitHub. Because the TWA loads your site, users get the update without a new store release. Rebuild the package only if the manifest, name or icons change.

## Keep in mind
- Accounts and progress are stored on each phone separately. There is no shared server.
- The consent screen and the in-app privacy notice appear on first launch.
- Store rules change often. Check the current Google Play Console help pages before submitting.
