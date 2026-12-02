# GitHub package update — v6.4.311

## Download

Open the [v6.4.311 GitHub release](https://github.com/Erendragneel/language-miner/releases/tag/v6.4.311) and download **Language-Miner-v6.4.311-GitHub-Package.zip**. Its SHA-256 is listed in the accompanying **SHA256SUMS.txt**.

The ZIP contains the game checkout and the complete `android-release/` source project, including all three Daily Golem layouts, approved artwork, native streak logic, Android adapters and staging/build instructions. It contains the same committed source as the release tag.

## Run or update a local copy

1. Export a gameplay backup from the game you already use.
2. Extract the package into a new folder, keeping the complete folder structure.
3. On Windows, follow `README.md` and use **PLAY.cmd** to run the game.
4. Keep using the same browser and local address when continuing browser-saved progress. Use the export/import controls when moving between addresses, browsers or devices.
5. Check version **6.4.311** and open a vocabulary lesson to see the smaller 10-word portion.

Pronunciation and story recordings are distributed through the companion [language-miner-audio repository](https://github.com/Erendragneel/language-miner-audio). For complete local/offline media, place its `audio/voices` and `audio/stories` directories under this package's `audio/` directory, as described in the main README. The hosted game already uses the companion audio site.

## Use the Android widget project

Open [android-release/README.md](android-release/README.md). It explains the source layout, required Android tools and portable staging commands. Native Java, XML layouts, widget metadata, artwork, build configuration and tests are included directly in GitHub.

The project reads game files from the surrounding checkout, with an explicit source-directory override available for other layouts. Generated staging directories and local build tools stay outside version control. This GitHub source-package update does not depend on an existing phone APK.

## Hosted game

The current [web game](https://erendragneel.github.io/language-miner/) is deployed from GitHub. The package and the hosted game share the same 10-word vocabulary implementation. Native home-screen widget setup is covered in [phone instructions](PHONE-APK-UPDATE.md).
