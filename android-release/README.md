# Language Miner Android source

This project contains the native Android source for Language Miner **6.4.311-play.20** (version code **20**), including the 10-word vocabulary portions and Daily Golem practice widgets. It belongs inside the game repository as `android-release/`. This GitHub package distributes source and the small Android-specific artwork and promo files. The complete offline recording collection is supplied separately.

## Prepare the source and media

Install Node.js 22 or newer, JDK 21, Android SDK Platform 36, and Android SDK Build Tools 36.0.0. Set `JAVA_HOME` and `ANDROID_HOME` for your installation. The included wrapper pins Gradle 8.13 and Android Gradle Plugin 8.11.1. The Gradle heap limit is 4 GiB because the full offline media collection is large.

The default web source is this project's parent directory. To use another complete game checkout, set `LM_ANDROID_WEB_SOURCE` to its directory before staging.

Clone the companion [language-miner-audio repository](https://github.com/Erendragneel/language-miner-audio) and copy its `audio/voices/` and `audio/stories/` directories into the game checkout's `audio/` directory. Keep the game checkout's existing music and source files. Android-specific posters and videos are included in this project's `promo/` directory. Staging uses existing recordings and performs no speech or image generation.

Run commands below from `android-release/`:

```powershell
node scripts/stage-game.cjs
node scripts/check-staged-syntax.cjs
node scripts/check-staged-html-dependencies.cjs
node scripts/test-save-codec.cjs
node scripts/test-source-assets.cjs
node scripts/test-staged-learning-quality.cjs
```

Staging combines the shared game code with the Android profile, backup, tutorial, and runtime adapters. It writes web code into `generated/base-assets/` and the offline recordings and pictures into `learningmedia/src/main/assets/`. Both directories are generated and ignored by Git. A complete stage requires the local companion recordings; a source download alone does not contain them.

## Check native source

```powershell
node scripts/test-practice-streak-widget.cjs
node scripts/test-streak-widget-layouts.cjs
./gradlew.bat --no-daemon :app:processReleaseResources :app:compileReleaseJavaWithJavac :app:lintRelease
```

On macOS or Linux, use `./gradlew` in place of `./gradlew.bat`. Gradle resolves its pinned build dependencies when needed. These tasks compile native resources and Java and run Android lint without creating an installation package. The layout checker also requires Python 3; set `PYTHON` if its executable is not available as `python`.

The widget test executes the actual calendar and layout models on the JVM. `node scripts/test-practice-streak-widget.cjs --source-only` runs only its manifest and bridge contract checks when a JDK is unavailable. The resource/layout checker validates the three native picker entries, resizing predicates, artwork alpha data, and native status-to-pose mapping. These checks do not establish physical launcher rendering.

Additional local safeguards are `node scripts/test-offline-manifest.cjs`, `node scripts/test-disabled-billing.cjs`, `node scripts/test-play-tutorial.cjs`, `node scripts/test-play-reviewer.cjs`, and `node scripts/test-play-commercial-content.cjs --staged`. They use disposable fixtures and do not contact payment or generation services.

From the game repository root, `node tests/android-streak-widget.test.cjs` checks the shared JavaScript bridge with isolated storage and native-call fixtures.

## Daily Golem widgets

The widget picker provides Compact (2×2), Wide (4×2), and Large (4×3) starting layouts. Resizing selects a fitting layout. All sizes use the same local calendar calculation and the ready, celebration, and sleepy character poses. Tapping the widget opens the game.

The shared `android-streak-widget.js` adapter calls `LanguageMinerAndroid.updatePracticeStreak(json)` with `{version:1, profileId:"opaque-local-id", practiceDates:["2026-11-24"]}`. Explicit logout or device erasure calls `clearPracticeStreak()`. Only durable practice dates and an opaque local player identifier enter the native widget preferences. Temporary reviewer and preview sessions do not update that data. The native input limit is 64 KiB and 4,096 dates.

Refreshes follow saved snapshots, app resume, resizing, device date/time/timezone changes, restart, and platform widget updates. Midnight refresh uses an inexact, non-waking alarm; Android may defer it while the device sleeps. The source requests no exact-alarm or notification permission for widgets.

## Project contents and notices

Native code and resources are under `app/src/`; offline media delivery is configured by `learningmedia/build.gradle`. Android adapters are under `web/`, and the authored educational replacements are under `illustrations/`. Widget artwork provenance and the comparison preview are under `widget-art/`.

`web/ANDROID-NOTICES.txt` covers native dependencies and tooling. The parent game's `THIRD-PARTY-NOTICES.txt`, `WRITING-DATA-LICENSE.md`, and `writing-licenses/` retain the shared content notices. `illustrations/SOURCE-NOTICE.txt` identifies the original Android picture illustrations.

Build output, staged assets, reports, local SDK paths, Gradle caches, credentials, and signing material are excluded by `.gitignore`. Keep those local files out of source archives and commits.
