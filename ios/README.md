# Kotato for iPhone and iPad

This folder builds the iOS edition of Kotato from the same game as [Kotato on the web](https://hihihi909.github.io/kotato/play/index.html?update=30). It targets iOS and iPadOS 16 or later. A simulator build only runs on a Mac with Xcode. Installing a signed build on a real device requires Apple provisioning.

## Play on a Mac simulator

1. Clone the [repository](https://github.com/hihihi909/kotato) or download its [source ZIP](https://github.com/hihihi909/kotato/archive/refs/heads/main.zip). Keep `docs/play` next to the `ios` folder.
2. Install Xcode 26 or later, an iOS simulator runtime, and Node.js 22 or later. From the repository root run `node ios/prepare.mjs` and `open ios/Kotato.xcodeproj`.
3. Select the **Kotato** scheme and an iPhone or iPad simulator. Choose **Product > Run**. **Product > Test** creates a temporary offline account and checks the combat screens. The Debug test uses an isolated WebKit store and blocks network requests, so it cannot sync the test profile.

[Automated checks](https://github.com/hihihi909/kotato/actions/workflows/ios.yml) compile the Swift app and test the bundled game. The [simulator preview workflow](https://github.com/hihihi909/kotato/actions/workflows/ios-preview.yml) also builds a simulator app for use with Xcode. Simulator artifacts are temporary and cannot be installed on an iPhone.

## What's in the app

The build packages the game code, arena art, sound and music inside the application bundle. Choose **Sign in** or **Sign up** to play. When offline, new players can sign up with their email and a separate Kotato password of at least 15 characters. The app saves progress locally and retries registration and sync after reconnecting. Returning players can sign in offline if the profile is saved on this device.

To move a web account, wait for **Cloud saved** in the web game, then sign in to the iOS app with the same account while online. For legacy guest records and unlocks, use **Sign up → Transfer old progress** before creating an account. Local checkpoints and videos stay with the original installation.

In **Practice arena**, select **Moving targets** at the bench. Test the 30-second round on both devices, try a second loadout and check scores online. Remap your controller in **Settings → Controls**, close the app and confirm the layout persists. Check **Achievements → Boss bests** after a qualifying fight.

In combat, tap a monster to focus fire. Keep moving with the joystick and tap the same monster or empty ground to return to automatic aiming. Check this gesture with both thumbs on iPhone and iPad. Try a fast enemy crossing the screen. Your bullets can miss it even while the sight stays on it. Change the sight color and size in **Settings → Controls**. Test the shoulder buttons on a paired controller to cycle targets and press the right stick to clear.

In an online room, check that each player can choose a different target. Fight a boss together, then compare the boss damage totals by player and weapon in **Stats** and on the results screen. Check Help and Follow with **X** (Square on PlayStation) held while pressing the left or right shoulder button.

Native controls include sharing a room, optional haptic feedback, and automatic pausing of solo games when the app backgrounds. In **Settings**, players can open [Support](https://hihihi909.github.io/kotato/support/) or [Privacy](https://hihihi909.github.io/kotato/privacy/) or request authenticated deletion of a cloud account.

Google sign-in opens the system browser. Return to Kotato and paste the one-use code. An existing Kotato save requires its original Kotato password the first time. Check Google sign-in and the App Store login-service requirements before submitting.

## Prepare a signed release

- Choose the enrolled Apple developer team in **Signing & Capabilities**. The proposed bundle ID is `com.hihihi909.kotato`. Register an available ID with the team and use the same ID for the app record. The initial App Store version is 1.0.0, build 30. Increment build numbers after uploading.
- Create a Kotato app record in [App Store Connect](https://appstoreconnect.apple.com/). Confirm naming, rights to every game asset and the seller details. Review the [listing draft](Store/Listing.md) and [privacy worksheet](Store/Privacy.md). Add a monitored contact to the support page before submitting.
- In Xcode choose **Any iOS Device**, then **Product > Archive**. In Organizer, validate the archive and distribute through App Store Connect. Test the signed build through TestFlight, including online play, account recovery, deletion using a disposable account and offline reopening.
- Supply actual screenshots, rating answers, privacy and export information and private reviewer access in App Store Connect. Set availability and release timing, then [submit the chosen build to Apple](https://developer.apple.com/help/app-store-connect/manage-submissions-to-app-review/submit-an-app).

Keep Apple credentials, provisioning profiles, private keys, tester accounts and review contact details out of the public repository.
