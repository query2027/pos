# pOS Android

The Android project provides two packages:

| Module | Implementation | Use |
| --- | --- | --- |
| `:app` | Kotlin and Jetpack Compose | Native pOS workflows |
| `:web` | Trusted Web Activity | The existing responsive web application |

Both modules require Android API 26 or newer. The project compiles against
Android API 37.2 with build-tools 37.0.0 and uses Gradle 9.9.4.

## Debug builds

Start the local backend from the repository root:

```sh
npm ci
npm run build
HOST=127.0.0.1 DATA_DIR=./data npm start -- --local
```

Then build the Android packages:

```sh
cd android
./gradlew :app:assembleDebug :web:assembleDebug --no-daemon
```

The native debug build uses `http://10.0.2.2:8787`, which reaches the host from
the standard Android emulator. For a USB device:

```sh
adb reverse tcp:8787 tcp:8787
./gradlew :app:assembleDebug \
  -PposDebugBackendUrl=http://127.0.0.1:8787 \
  --no-daemon
```

Debug APKs are written to:

- `app/build/outputs/apk/debug/app-debug.apk`
- `web/build/outputs/apk/debug/web-debug.apk`

## Release configuration

Choose a permanent application ID and deploy pOS on a public HTTPS origin.
Keep the signing keystore outside the repository and provide:

- `POS_SIGNING_STORE_FILE`
- `POS_SIGNING_STORE_PASSWORD`
- `POS_SIGNING_KEY_ALIAS`
- `POS_SIGNING_KEY_PASSWORD`

Set the release version with Gradle properties:

```sh
./gradlew :app:assembleRelease :app:bundleRelease \
  -PposApplicationId=com.example.yourapp \
  -PposBackendUrl=https://pos.example.com \
  -PposVersionName=1.0.0 \
  -PposVersionCode=1 \
  --no-daemon
```

Use a new, higher version code for every Play upload. Sign direct APK and Play
distribution builds with the same app signing key if users must upgrade without
reinstalling.

## Trusted Web Activity

The `:web` package opens the deployed application in a browser and removes the
browser toolbar only after Digital Asset Links verification succeeds.

Set the Android application ID and certificate fingerprint in the web
deployment environment:

```text
POS_ANDROID_APPLICATION_ID=com.example.yourapp
POS_ANDROID_CERT_SHA256=<SHA-256 fingerprint>
```

The web build publishes `/.well-known/assetlinks.json`. Verify that endpoint
returns JSON from the exact HTTPS origin without redirecting.

Build the package:

```sh
./gradlew :web:assembleRelease :web:bundleRelease \
  -PposApplicationId=com.example.yourapp \
  -PposBackendUrl=https://pos.example.com \
  --no-daemon
```

Never place database URLs, service role keys, AI keys, or other server secrets
in either Android package.

## Validation

Run:

```sh
./gradlew :app:assembleDebug :app:lintDebug \
  :web:assembleDebug --no-daemon
```

Before release, verify on physical devices:

- owner, staff, and tenant sign-in;
- invitations and password recovery;
- payment handoff and receipt access;
- maintenance requests and role restrictions;
- PDF downloads and native sharing;
- PWA install, push permission, and offline behavior;
- Digital Asset Links and password-reset links.
