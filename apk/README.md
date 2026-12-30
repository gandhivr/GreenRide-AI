# GreenRide AI for Android

**File:** [GreenRide-AI.apk](GreenRide-AI.apk) (8.3 MB)

## Install

1. Open `GreenRide-AI.apk` on your Android phone (Android 7.0 or newer) and download it.
2. Open the downloaded file. If Android asks, allow installing apps from this source.
3. If Android says that the app was not installed, uninstall the older GreenRide app and try again. You will have to sign in again; your account and rides are not affected.

The app needs an internet connection. It opens the live GreenRide website, so website updates appear in the app without a new APK.

## About this build

| | |
|---|---|
| Built on | 29 December 2026, by GitHub Actions (run 52566852295) |
| Built from | commit `b982d79` on `main` |
| App ID and version | `com.greenride.ai.debug`, 1.0-debug |
| SHA-256 | `12275c1940c3b78b6bbb92f1675bc8cc2d7bb4b8ba3ce47e41214fa287e1e22b` |

This is a test (debug) build. It is not signed for the Play Store.

A new APK is only needed when the Android part of the app changes (`GreenRidemainV1/android` or the Capacitor settings).

## Do people have to reinstall for an update?

| What changed | What people do |
|---|---|
| The website (screens, features, fixes) | Nothing. The app opens the live site, so they get it at once. |
| The Android part (icon, splash screen, permissions) | Install a new APK. It installs **over** the old one and keeps them signed in, but only if it has the **same signing key**, the same app ID and a version code that is not lower. |

The APK above was signed with a throwaway key that GitHub made for that one build. No later APK can be installed over it, so
everybody uninstalls **once** more, when they move to the first APK signed with the permanent key below. Android never
updates a sideloaded APK by itself: people get a link and tap Install. Automatic updates need the Play Store.

## Build an APK that can be updated

**Once:** make the permanent key. Run this from `GreenRidemainV1/android` and choose a password when it asks:

```powershell
keytool -genkeypair -keystore greenride-release.jks -alias greenride -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=GreenRide AI"
```

Then create `GreenRidemainV1/android/keystore.properties`:

```properties
storeFile=greenride-release.jks
storePassword=<your password>
keyAlias=greenride
keyPassword=<your password>
```

Git ignores both files. **This repository is public: never commit or share them.** Keep a private backup of both. If the key is
lost, everybody has to uninstall and reinstall again.

**For every new APK:** raise `versionCode` by 1 in `GreenRidemainV1/android/app/build.gradle`, then from `GreenRidemainV1`:

```powershell
npx cap sync android; cd android; .\gradlew.bat assembleRelease
```

The result is `android/app/build/outputs/apk/release/app-release.apk` (app ID `com.greenride.ai`, name "GreenRide AI").
Without `keystore.properties` the file is called `app-release-unsigned.apk`, and phones refuse it.

The icon and splash screens are drawn by `GreenRidemainV1/scripts/app-icon.mjs`; after changing it, run `npm run android:icon`.
