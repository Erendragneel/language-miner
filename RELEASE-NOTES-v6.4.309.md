# Language Miner 6.4.309 — 10-word portions and Daily Golem widgets

Vocabulary lessons contain up to **10 words** in Japanese and the shared language courses. Existing mastery stays attached to the same words. Saved lesson positions, previously accessible words and earned review passes migrate to the smaller portions. Historical review records are retained; timing records for differently sized reviews are archived. Review quizzes and Guardian tests keep their existing lengths.

The GitHub package now includes the complete [Android widget project](android-release/README.md), rather than only the web-to-native streak adapter. Its three widget choices are:

- **Compact — 2×2:** a square layout with the golem beneath the streak count.
- **Wide — 4×2:** a horizontal rectangle with the count beside the character.
- **Large — 4×3:** a larger panel with more room for the artwork and message.

Each widget adapts when resized and shares the active player's saved streak. The approved Daily Mini Golem artwork has detailed stone, gold trim, glowing cyan crystals and a prismatic celebration. Three transparent poses show a wave, celebration and sleepy welcome-back. Native text remains separate from the artwork so the displayed count stays current and accessible.

The streak adapter passes an opaque player identifier and saved practice dates to private native storage. Preview/demo sessions are isolated; explicit logout and device erasure clear the widget snapshot. Viewing the widget and synchronizing saved dates do not grant practice credit. Existing in-game study tracking is unchanged.

The native project contains its Java implementation, layouts, widget-picker metadata, artwork, Gradle wrapper, Android adapters, notices and portable staging scripts. It uses the surrounding game checkout as its web source. Complete offline builds use the companion [audio repository](https://github.com/Erendragneel/language-miner-audio) for pronunciation and story recordings.

Verification covers all 17 vocabulary inventories, 50/25-word save migration, retained mastery/access/reward claims, native bridge isolation and phone-width lesson flows. The implementation passed 29 JVM calendar/layout cases, Android compilation/lint, the Android-staged checks and eight learning regression suites. The downloadable GitHub source package is checked separately for its complete file list and SHA-256 checksum.

See [GitHub package instructions](GITHUB-PACKAGE-UPDATE.md), [phone setup](PHONE-APK-UPDATE.md), and the [widget implementation](android-release/README.md).
