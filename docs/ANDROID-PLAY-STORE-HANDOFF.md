# SHAKH — Android / Google Play developer handoff

## App identity (owner-approved)

| Field | Required value |
|---|---|
| Google Play app title | **Shakh** |
| Android launcher label | **Shakh** |
| Bubblewrap `twa-manifest.json` `name` | `Shakh` |
| Bubblewrap `twa-manifest.json` `launcherName` | `Shakh` |
| Website/PWA display name | Keep current Sorani Kurdish `شاخ ستۆر` unless separately requested |
| Website origin for TWA | `https://www.daim-post.online` |
| Website manifest | `https://www.daim-post.online/manifest.webmanifest` |
| Digital Asset Links URL | `https://www.daim-post.online/.well-known/assetlinks.json` |

Use the exact English spelling **Shakh** for the Google Play listing and the Android app label. Do not expand the name to “Shakh Store”. The Play display name does not determine the Android package ID.

## Package ID and signing — developer must fill from the real release

Do not invent or infer either value.

1. Build the Android TWA using the owner-approved name `Shakh`.
2. Select the final unique Android application ID, check/register it in Play Console, and make sure it exactly matches the Gradle `applicationId` and Bubblewrap `packageId`.
3. Upload the first signed AAB to the Play Console Internal testing track and enable Play App Signing.
4. In Play Console → App integrity → App signing, copy the **App signing key certificate SHA-256** fingerprint(s). Do not substitute the upload-key fingerprint: it may differ from the certificate Google Play uses for delivered installs.
5. Send the confirmed package ID and all required App signing SHA-256 fingerprints to the website release owner so Vercel can be configured.

Earlier handoff materials mentioned `online.daimpost.shakh` only as an unconfirmed suggestion. It is not approved and must not be used without checking the actual AAB and Play Console app record.

## Website implementation already prepared in the repository

The branch adds a Next.js route:

`app/.well-known/assetlinks.json/route.ts`

The route constructs the Digital Asset Links JSON server-side from these Vercel environment variables:

- `ANDROID_APP_PACKAGE_NAME`
- `ANDROID_PLAY_APP_SIGNING_SHA256`

It validates the package ID and SHA-256 fingerprint format. It intentionally returns HTTP 503 until both values are configured; it never publishes placeholders as a valid association.

After the developer supplies the two confirmed values, configure them on the `shakh-figma` Vercel project for Production (and Preview if desired), redeploy, then verify:

- HTTP status is `200`
- `Content-Type` is `application/json`
- the JSON includes relation `delegate_permission/common.handle_all_urls`
- `package_name` exactly matches the AAB / Play Console application ID
- `sha256_cert_fingerprints` exactly match Play App Signing

## Canonical origin / redirect check

The apex origin `https://daim-post.online` redirects with HTTP 308 to `https://www.daim-post.online`. Use the canonical `www` host in Bubblewrap / TWA and in the Digital Asset Links checks, matching the live web manifest.

## Current scope / release status

- Website route and developer notes are committed on branch `fix/android-digital-asset-links` in PR #50.
- Preview deployment builds successfully.
- The Preview endpoint returns HTTP 503 until the real package ID and Play App Signing fingerprint(s) are configured. This is expected and safer than publishing a guessed association.
- PR #50 is intentionally not merged to Production yet.
- No Android TWA source project or AAB was found in the connected web-app repository. The Android developer must build the AAB and return the actual identifiers described above.

## Do not send

Never send the upload keystore, keystore password, signing private key, Play Console login credentials, or any other secret through ordinary chat. Only the package ID and public SHA-256 certificate fingerprint(s) are needed for Digital Asset Links.
