# Kotato · App privacy worksheet

This is a starting point for the publisher’s App Store Connect answers. Review the signed build, live service and provider settings before submitting. The answers apply to the iPhone and iPad app, including optional online features. The standalone website has different behavior.

## Proposed disclosures

The game uses these records for **App Functionality**. Treat account information as linked to the user, even when the account uses a hash or a generated player label. The game has no advertising integration, third-party analytics SDK or data-broker sharing in this source. Confirm all provider practices before selecting the tracking answers.

| Apple field | Why it applies | Linkage to check |
| --- | --- | --- |
| Email Address | The app hashes the normalized email on-device. The server keeps the hash as the account identifier. Apple includes hashed email in this field. | Linked |
| User ID | Persistent account and player identifiers, generated names, friend codes, leaderboard IDs and recovery records support access and game features. | Linked |
| Contacts | Optional Friends stores a social graph of player relationships and pending requests. The app does not request address-book access. | Linked |
| Gameplay Content | Cloud saves, progress, backup snapshots, unlocks, loadouts, room frames, matching, friend rankings, Weekly Cup results and recent weapon reports. | Linked |
| Product Interaction | Account activity, saved progress, recent run timestamps and online presence enable restore and Friends features. | Linked |
| Other User Content | Players can name saved Practice builds. Signed-in profiles can sync this free-form text. | Linked |

Apple’s [App privacy details](https://developer.apple.com/app-store/app-privacy-details/) cover hashed identifiers, social graphs, game saves, multiplayer, free text and network information. Read the descriptions and determine whether any additional fields or purposes apply. The fact that a feature is optional does not by itself make its data exempt from disclosure.

## Service checks

- **Account access.** Sign-in uses a hashed account identifier, a password-derived proof and session credentials. The database stores verification and security records. Check whether any additional data type is required for these records. Never copy passwords, recovery codes, proof values or session tokens into review notes.
- **Network information.** The worker uses a hash derived from an available network address to limit repeated account requests in ten-minute windows. Expired records are cleared during subsequent requests. The code does not calculate a location. Ask the hosting provider which addresses, headers, logs, diagnostics, database snapshots and backups it keeps, for how long and for what purposes. Determine the appropriate additional fields from the actual use. Confirm the provider’s data protection terms before publishing assurances.
- **Player interactions.** Verify the iOS build’s generated names, room invites, pings and friend requests. Confirm what is visible across the web and iOS clients. Check all user-visible text and interaction paths against sections 1.2 and 5.1 of the [App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/). If user-generated content can be shared, review the need for filtering, reporting, timely moderation, blocking and a monitored contact address.
- **Device-only data.** Local recordings contain the game arena without microphone audio. Video bytes are absent from the account and room APIs. Existing guest records can be transferred at sign-up. Checkpoints, display options and pending registrations and saves can be stored locally. Offline sign-up retries automatically when the service is reachable, so account details and synced progress can leave the device later. Check iOS backup policy and the actual network traffic of the signed build.
- **Consent and deletion.** Confirm the player sees the relevant online disclosures and choices. Test Settings, Delete account with a disposable test account. Verify the server removes the signed-in profile, sessions, backups, friend relationships and linked scores. Confirm deletion does not remove another profile’s local progress or recordings. Check the [Apple account deletion guidance](https://developer.apple.com/help/app-review/guideline-reference/5-1-1-account-deletion) for the full review criteria.
- **Contact and policy.** Add a monitored private support and privacy channel to [player support](https://hihihi909.github.io/kotato/support/) and identify the responsible publisher in the [privacy policy](https://hihihi909.github.io/kotato/privacy/). Verify both links from the signed app. Determine whether public bug reports or other support channels warrant a Customer Support disclosure. Do not request personal details in public issues.
- **Final review.** Review the archive’s privacy report and all included SDKs. Compare it with the live policy and the [App Store Connect answers](https://developer.apple.com/help/app-store-connect/manage-app-information/manage-app-privacy/). Check the intended audience, age rating and distribution territories before submission. Revisit disclosures when online or storage behavior changes.

## Build 32

Daily score history, no-hit practice records and replay bookmarks stay on the device. Bookmarks point to times in existing local clips and disappear when their clips expire. A room shares the host’s choice of challenge and who took the first hit.

## Build 31

Daily scores stay on this device with the profile’s practice data. Players can share a daily pattern and score by code. The comparison view reads two local recordings. In an online practice room, each player confirms that they have unlocked the chosen boss when they ready up.

## Build 30

A shared challenge code describes the target pattern and hit goal. It contains no account or room identifiers. The player chooses when and where to share it. Up to four fastest boss replays per profile can stay within the existing local clip storage limit. Boss clear times still sync separately.

## Build 29

Practice ghosts store movement and hit counts for up to eight loadouts on this device. Players can turn them off at the bench. Phase times sync with boss records. Players in an online practice room can see round scores and per-weapon accuracy.

## Build 28

Boss fight times can sync with player profiles. Review those times alongside other gameplay data. Online rooms share accuracy scores for the practice round. Controller layouts stay on the device.

## Build 27

Players in a room can see boss damage by player and weapon. Include that breakdown when reviewing gameplay data shared in online matches. Verify which settings stay on the device when testing the new sight options.

## Build 26

In online rooms, target selection travels with match data so the host can aim each player’s weapons. Check the room data disclosure alongside movement and other gameplay choices when reviewing this build.

## Build 25

Private room chat adds player-authored text linked to a room and its participants. Review the user content, messaging, reporting, muting and age-rating answers before submitting. The server keeps up to 40 recent messages per room and hides messages older than ten minutes. It removes expired messages on later sends and clears stored messages when the related room is deleted. Mutes last for that room. Save favorites are part of account history. Silent boss and final-wave recordings stay on the device.

## Build 24

Google sign-in is optional. The browser sends a Firebase ID token to the Kotato account service. Kotato stores a pseudonymous Google identifier and the account digest for linking. Firebase Authentication separately stores its user identity. Review linked account identifiers, save history and reports sent to moderators in App Store Connect.
