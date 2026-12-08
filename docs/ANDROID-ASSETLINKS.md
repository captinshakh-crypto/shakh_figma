# Android Digital Asset Links — Shakh Store

The Android wrapper uses the canonical website origin:

`https://www.daim-post.online`

## Exact Google Play / Android display name

Use this exact English app display name everywhere the Android application is named:

**`Shakh`**

- Google Play Store listing title: `Shakh` (capital S, remaining letters lowercase).
- Bubblewrap `twa-manifest.json`: set both `name` and `launcherName` to `Shakh`.
- Android launcher label: `Shakh`.
- Do not use `Shakh Store`, `Shakh Stor`, or another expanded spelling as the Google Play app title.
- The existing website/PWA manifest name `شاخ ستۆر` is a separate website identity field; do not change it just to set the Android/Play display name.

**Important:** `Shakh` is only the human-readable app name. It is not the Android package/application ID. The final `packageId` / Gradle `applicationId` must be the exact unique ID selected and registered by the Android developer in Play Console.

The apex host `https://daim-post.online` currently redirects (HTTP 308) to the canonical `www` host. Use the `www` origin in Bubblewrap/TWA configuration so Android verifies the same origin used by the web manifest.

## Endpoint

`GET https://www.daim-post.online/.well-known/assetlinks.json`

The route is implemented at:

`app/.well-known/assetlinks.json/route.ts`

It generates the Digital Asset Links JSON from server-side Vercel environment variables. It deliberately returns HTTP 503 until both values are present, and HTTP 500 for malformed values. It never serves a placeholder certificate or guessed package ID.

## Required Vercel environment variables

Set both variables on the `shakh-figma` project for **Production** (Preview is useful for pre-release validation):

- `ANDROID_APP_PACKAGE_NAME`: the final Android application ID/package name registered for the Shakh Store app in Play Console. It must exactly match the `applicationId` used to build the Android TWA.
- `ANDROID_PLAY_APP_SIGNING_SHA256`: the **App signing key certificate SHA-256** shown in Play Console → App integrity → App signing. Do not use the upload-key certificate fingerprint as a substitute.

Each fingerprint must be in colon-separated SHA-256 format (64 hexadecimal characters / 32 bytes). Multiple fingerprints may be separated by commas or new lines. Current Google Play guidance states that apps enrolled in quantum-ready hybrid signing may need three fingerprints: the new classical key, the post-quantum (PQC) key, and the classical key used for older Android versions. Copy every required fingerprint shown in the app's Play Console App signing section; do not assume one value is sufficient.

The package name must match the exact `applicationId` used by the Android project (normally in `app/build.gradle` or `app/build.gradle.kts`).

Do not add a `NEXT_PUBLIC_` prefix. These settings belong on the server only. Never commit keystores, passwords or private signing keys.

## Release procedure

1. In Play Console, open the Shakh Store app → App integrity → App signing and copy the exact App signing key certificate SHA-256 fingerprint.
2. Confirm the final package name against the AAB and the Play Console app record.
3. Add the two environment variables above in Vercel. Redeploy Production after changing variables.
4. Verify that `https://www.daim-post.online/.well-known/assetlinks.json` returns HTTP 200, `Content-Type: application/json`, and the expected relation, package name and fingerprint.
5. Run Digital Asset Links verification and install the Play-distributed Internal testing build on Android. Confirm that the TWA opens full-screen without browser chrome.

## Current known state

The earlier handoff document records the Android package ID as TBD and notes that the Play App Signing fingerprint can only be retrieved after Play App Signing has been enabled for the Play Console app. The current repository does not contain the Android TWA project/AAB, so these two values must come from the final Android build and Play Console.
