# Build and install

## Local build (requires Android SDK + JDK 17)

    npm run prebuild        # one-time, after dependency changes
    npm run build:apk       # produces a .apk in build/

## Cloud build (no local SDK needed)

    npx eas-cli login
    npx eas-cli build --platform android --profile preview
    # follow the link in output, download the .apk

## Install on phone

1. Enable USB debugging on the phone (Settings → Developer options).
2. Plug phone in via USB, accept the trust prompt.
3. From this directory:

       adb install path/to/expense-tracker.apk

   Or, transfer the .apk to the phone and tap it to install (must allow
   "Install unknown apps" for your file manager).

4. On first launch, grant the SMS permission. The app will read the
   last 180 days of SMS and populate the transactions list.

## Updating

After code changes, rebuild and reinstall:

    adb install -r path/to/expense-tracker.apk

`-r` reinstalls without losing app data (your local DB stays put).

## Notes

- The first build is slow (~10–15 min for cloud builds, longer for local first builds).
- Subsequent rebuilds reuse cached native folders and are faster.
- If the app crashes immediately on launch, check `adb logcat` for stack traces.
- The app does not declare INTERNET permission (audit `android/app/src/main/AndroidManifest.xml` after prebuild). If `expo-updates` injects it, manually remove or uninstall `expo-updates`.

## Test plan after install

1. App opens to Onboarding screen.
2. Tap "Grant access and import" — Android prompts for SMS permission. Allow.
3. App reads SMS inbox, runs backfill, shows count alert. Tap OK.
4. Transactions list opens. You should see real transactions parsed from your HDFC and Axis SMS.
5. Pull down to refresh — runs a 7-day rescan, no duplicates.
6. Tap a transaction — opens detail. Tap "Change category" — pick "Food". Re-open the transaction — shows "Food".
7. Find another transaction from the same merchant — also shows "Food" (learned rule applied).
