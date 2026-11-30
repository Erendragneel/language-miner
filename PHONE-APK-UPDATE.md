# Update Language Miner on your Android phone

This guide is for an existing **APK installation**. The new candidate is version **6.4.309 (Android code 19)**, with 10-word vocabulary portions and three Daily Golem widget sizes. A signed, compatible APK must be provided before installation; an unsigned APK or an Android App Bundle (`.aab`) is not the phone installer.

## 1. Save a backup first

1. Open the Language Miner app you already use and select your usual player.
2. Open **Players & backups**. On older layouts, look under **Menu → Player** or **Account & Support** for the export controls.
3. Choose **Export current player's backup** or **Export gameplay backup** and save the JSON file somewhere you can find, such as Downloads. Keep a second copy outside the app.
4. Keep the current app installed. Do not clear its storage.

## 2. Get the matching update APK

Use the new **signed full-offline APK** supplied for this release. It must have the same application ID and a compatible signing certificate as the app already on your phone, with a newer version code. The original signing key is currently being located; this guide does not mean a compatible installer is already available.

If you still have the APK you originally installed, keep it. Its public certificate lets us check which signing identity the update must use. Do not send a signing password in chat.

## 3. Install over the existing app

1. Copy or download the verified update APK onto your phone.
2. Open **Files / My Files → Downloads** and tap the APK.
3. If Android asks for permission to install from that file app, review the prompt and allow this installation. Keep Google Play Protect enabled.
4. Confirm the installer describes an **update** to the existing Language Miner app, then tap **Update / Install**.
5. If Android reports a signature conflict or “App not installed,” stop and keep your current app. Do not uninstall it as a workaround.

## 4. Check the update

1. Open Language Miner and choose the same player.
2. Check that your level, inventory and course progress are present.
3. Confirm the version is **6.4.309** and a vocabulary lesson preview contains **up to 10 words**. Review quizzes and Guardian tests retain their existing question counts.
4. Answer a normal practice question so the widget can read the latest saved study date.

## 5. Add a Daily Golem widget

1. Return to your phone's Home screen.
2. Touch and hold an empty area, then tap **Widgets**.
3. Find **Language Miner** and choose **Daily Golem · Compact**, **Daily Golem · Wide**, or **Daily Golem · Large**.
4. Hold and drag the widget onto an empty space, or tap **Add** if your launcher offers it.

The starting sizes are Compact **2×2**, Wide **4×2**, and Large **4×3**. Each size can display the waving reminder, prismatic celebration and sleepy welcome-back artwork.

## 6. Resize or change the layout

Touch and hold the widget, release it, then drag its resize handles. Tap outside it when finished. Its layout adapts to the available space. To try another starting shape, add another Language Miner widget; they share the same active player's saved streak.

If the widget list has not refreshed after an update, open the updated game once and check Widgets again. If needed, restart your phone. The streak updates from saved practice and local calendar dates; Android may delay background refreshes while the phone sleeps.

References: [Android app signing](https://developer.android.com/studio/publish/app-signing), [Android widget add/resize instructions](https://support.google.com/android/answer/9450271?hl=en), and [Google Play Protect](https://support.google.com/android/answer/2812853?hl=en).
