# Kotato for iPhone and iPad

This folder builds the iOS edition of Kotato from the same game as [Kotato on the web](https://hihihi909.github.io/kotato/play/index.html?update=21). It targets iOS and iPadOS 16 or later. A simulator build only runs on a Mac with Xcode. Installing a signed build on a real device requires Apple provisioning.

## Play on a Mac simulator

1. Clone the [repository](https://github.com/hihihi909/kotato) or download its [source ZIP](https://github.com/hihihi909/kotato/archive/refs/heads/main.zip). Keep `docs/play` next to the `ios` folder.
2. Install Xcode 26 or later, an iOS simulator runtime, and Node.js 22 or later. From the repository root run `node ios/prepare.mjs` and `open ios/Kotato.xcodeproj`.
3. Select the **Kotato** scheme and an iPhone or iPad simulator. Choose **Product > Run**. **Product > Test** checks offline guest play and the combat screens.

[Automated checks](https://github.com/hihihi909/kotato/actions/workflows/ios.yml) compile the Swift app and test the bundled game. The [simulator preview workflow](https://github.com/hihihi909/kotato/actions/workflows/ios-preview.yml) also builds a simulator app for use with Xcode. Simulator artifacts are temporary and cannot be installed on an iPhone.

## What's in the app

The build packages the game code, arena art, sound and music inside the application bundle. The first offline launch supports guest play. Online features use the same Kotato service as the web edition. To bring progress from an installed web game, wait for **Cloud saved** in that game first. Sign in with the same Kotato account inside the iOS app. Guests can move records and unlocks using **Profile → Transfer guest progress**. Local checkpoints and videos stay with the original installation.

Native controls include sharing a room, optional haptic feedback, and automatic pausing of solo games when the app backgrounds. In **Settings**, players can open [Support](https://hihihi909.github.io/kotato/support/) or [Privacy](https://hihihi909.github.io/kotato/privacy/), erase guest progress, or request authenticated deletion of a cloud account.

## Prepare a signed release

- Choose the enrolled Apple developer team in **Signing & Capabilities**. The proposed bundle ID is `com.hihihi909.kotato`. Register an available ID with the team and use the same ID for the app record. The initial App Store version is 1.0.0, build 21. Increment build numbers after uploading.
- Create a Kotato app record in [App Store Connect](https://appstoreconnect.apple.com/). Confirm naming, rights to every game asset and the seller details. Review the [listing draft](Store/Listing.md) and [privacy worksheet](Store/Privacy.md). Add a monitored contact to the support page before submitting.
- In Xcode choose **Any iOS Device**, then **Product > Archive**. In Organizer, validate the archive and distribute through App Store Connect. Test the signed build through TestFlight, including online play, account recovery, deletion using a disposable account and offline reopening.
- Supply actual screenshots, rating answers, privacy and export information and private reviewer access in App Store Connect. Set availability and release timing, then [submit the chosen build to Apple](https://developer.apple.com/help/app-store-connect/manage-submissions-to-app-review/submit-an-app).

Keep Apple credentials, provisioning profiles, private keys, tester accounts and review contact details out of the public repository.
