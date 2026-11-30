# Language Miner 6.4.309 — 10-word portions and Android widget candidate

Vocabulary lessons now contain up to **10 words** in Japanese and the shared language courses. Existing word mastery stays attached to the same words. Saved lesson positions, previously accessible words, and earned review passes migrate to the smaller portions. Historical review records are retained; timing records for differently sized reviews are archived rather than presented as comparable new records. Review quizzes and Guardian tests keep their existing lengths.

The Android home-screen streak widget has a new native implementation in the workspace's `work/github-release/android-release` project. It reads saved practice dates through `android-streak-widget.js`, changes its expression for practice reminders, secured streaks, milestones and returning players, and opens the game when tapped. Counts follow local calendar dates. The widget handles day changes while the game is closed, subject to Android scheduling delays.

Only an opaque player identifier and practice dates enter the native widget's private storage. Preview/demo play cannot change the real widget; explicit logout and device erasure clear its snapshot. Viewing the home-screen widget and synchronizing its saved dates do not grant practice credit; existing in-game study tracking is unchanged.

The approved Daily Mini Golem artwork uses detailed gray stone, antique gold trim, cyan crystals and a prismatic celebration. Three generated transparent poses cover a wave, celebration and sleepy welcome-back. Compact (2×2), Wide (4×2) and Large (4×3) widget-picker entries share the same saved streak and adapt their layout when resized. Preview imagery is a design concept, not a screenshot of an installed widget. No app or widget has been installed or published.

Web verification covers all 17 vocabulary inventories, old 50/25-word saves, selected word offsets, mastery retention, lesson access, reward claims, review decks, native bridge isolation, and release/cache identity. Native source/manifest contracts and XML have been checked. The 29 JVM calendar/layout cases and actual Android release compilation/lint now pass with restored task-local tools. A full offline APK candidate is prepared separately; signing compatibility and physical phone installation remain pending.

Native development notes and preview staging instructions: `work/github-release/android-release/PRACTICE-STREAK-WIDGET.md` in this workspace. The approved Android release receipt and existing signed bundles remain unchanged.
