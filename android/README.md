<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:0805df9c96a7ec7e86be83f3a315a5776a02e8caba3c955006be5ea0652d11d2 -->

# pOS for Android

Android users can sign in with their existing pOS account as an owner, tenant or staff member. Both builds use the same pOS server, data, rent calculations and role permissions. The native build uses Kotlin and Jetpack Compose; the original-interface build displays the existing web screens.

<!-- /coderabbit-ai-generated:v1 -->

## Build and try it

Use JDK 25 LTS with Android SDK platform 37.2 and build tools 37.0.0. The Gradle wrapper pins Gradle 9.9.4. The app targets Android 17 (API 37) and installs on Android 8.0 (API 26) or later.

Start a disposable backend from the repository root:

```sh
npm ci
npm run build
HOST=127.0.0.1 DATA_DIR=/tmp/pos-android-demo npm start -- --local
```

The demo has its own accounts and data. Use sample data only. With the backend running, go to `android/` and run:

```sh
./gradlew :app:assembleDebug :app:lintDebug
```

The APK is `app/build/outputs/apk/debug/app-debug.apk`. It uses `http://10.0.2.2:8787` to reach the host from an Android emulator. On Android 17, grant the local network permission in this debug build. To test on a USB connected Android device, run `adb reverse tcp:8787 tcp:8787`, then rebuild with `-PposDebugBackendUrl=http://127.0.0.1:8787`. For a deployed staging backend, set `-PposDebugBackendUrl` to its HTTPS origin. The deployed API must include this change for PDF downloads.

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:471e675ebdd96903571c0c5a7a8d4c729bec799c03f706e70e3cc70fe82a6027 -->

**Try all three roles:** As an owner, add a property, unit and tenant, and invite a tenant and a staff member. As the tenant, claim the invite and submit a maintenance request and a payment claim. As staff, update the maintenance request and confirm that staff cannot access owner-only financial reports. As the owner, confirm the payment and check that the tenant can open the receipt. Use the debug APK with sample data until you verify these flows on a real Android device connected to staging.

<!-- /coderabbit-ai-generated:v1 -->

## Release APK and Play bundle

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:ff0a0f8cccae65e5ee96535d01699d8dd2ddea740b3f08ecc8c52667d0e06abe -->

Choose a permanent application ID and a deployed HTTPS origin. Store the keystore outside the repository. Supply `POS_SIGNING_STORE_FILE`, `POS_SIGNING_STORE_PASSWORD`, `POS_SIGNING_KEY_ALIAS` and `POS_SIGNING_KEY_PASSWORD` securely in the build environment.

Both Android builds default to version `1.0.0` and version code `1`. For each new Play upload, set `-PposVersionName=1.0.1` and increase `-PposVersionCode` above all previous uploads, for example `-PposVersionCode=2`. Use the same version settings for the APK and app bundle from one release.

<!-- /coderabbit-ai-generated:v1 -->

```sh
./gradlew :app:assembleRelease :app:bundleRelease \
  -PposApplicationId=YOUR.APPLICATION.ID \
  -PposBackendUrl=https://YOUR.SERVER
```

The APK is under `app/build/outputs/apk/release/`; the app bundle is under `app/build/outputs/bundle/release/`. For users to move between Play and a direct APK without reinstalling, both packages must be signed with the same app signing key. A Play upload key alone does not establish this. Start with Play internal testing and verify sign-in, payment handoff, document exports, backup and permissions on real devices before promotion.

Set `VITE_CONTACT_EMAIL` for the public privacy and account deletion request page. The Android account screen opens that page, and the operator handles incoming requests using their data retention process. Configure production email confirmation and password recovery in the deployed authentication provider. Do not use the test or debug signing keys for public distribution.

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:c4910cf03a88a60913e87be0fe05d7a8f5605c49893996966336dad1be78c17a -->

## Android builds

| Build | Interface | Who can use it |
| --- | --- | --- |
| `:app` | Native Kotlin and Jetpack Compose | Owners, tenants and staff. This build adapts the original design and has its own screens. |
| `:web` | Trusted Web Activity | The original responsive pOS interface, including all three roles and the features enabled by the deployed server. |

Choose `:web` if the existing interface must look and work the same. It is an installable Android package that opens the hosted pOS app in a supporting Android browser. The browser removes its toolbar once the website and signed app verify each other. This keeps the existing service worker, account flows and web features on the original origin. It still needs the hosted backend.

### Build the original-interface package

1. Publish the pOS backend and web build on the same public HTTPS origin. Do not include the Supabase service key, database URL, AI key, or other backend credentials in either Android package.
2. Set `POS_ANDROID_APPLICATION_ID` and `POS_ANDROID_CERT_SHA256` as web build variables. Use the SHA-256 fingerprint of the **Play app signing certificate** for Play distribution, plus the direct APK signing certificate if different. These fingerprints are public. The web build emits `/.well-known/assetlinks.json`. Verify it returns the statements as JSON without a redirect on the same HTTPS origin.
3. Build from `android/` with the release signing variables described above:

```sh
./gradlew :web:assembleRelease :web:bundleRelease \
  -PposApplicationId=YOUR.APPLICATION.ID \
  -PposBackendUrl=https://YOUR.SERVER
```

The output is under `web/build/outputs/`. For a debug APK connected to staging, run `:web:assembleDebug` with the same URL option. The debug application ID ends in `.debug`; use its own package name and debug certificate on a staging host if you want to test verification. A debug build without a URL can verify compilation only.

### AI and account setup

Configure the server using either `AI_BASE_URL` and `AI_API_KEY`, or `CF_ACCOUNT_ID`, `CF_AI_GATEWAY` and the gateway or provider authentication described in `.env.example`. Choose a model with image support for meter, expense and payment scans. The assistant keeps the existing role permissions: reports and reminders are for owners, request summaries are for owners and staff, and payment scans are for owners and tenants. Without a provider, the original interface still supports manual entry and the assistant's template responses.

The native build includes staff work, request summaries, report questions, and meter, expense and payment scans. Native background push and complete offline and visual parity remain outstanding in that build. For the original-interface package, verify the full-screen association, invite and password-reset links, UPI, file picker, downloads, native share and push permissions on Android before publishing. Claiming visual parity for the bundled experience also requires that real-device check.


<!-- /coderabbit-ai-generated:v1 -->
