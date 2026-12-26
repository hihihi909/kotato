# Kotato

**[Play Kotato v19](https://hihihi909.github.io/kotato/play/index.html?update=19)** · [Install or download](https://hihihi909.github.io/kotato/) · [Check your connection](https://hihihi909.github.io/kotato/play/check.html) · [Browse the web game files](docs/play/)

Survive 20 waves solo or team up with friends. To invite a friend, choose **Multiplayer** and share your room link.

## v19 · Sign-in and cloud saves

Kotato retries interrupted sign-ins and keeps your remembered login if your device temporarily can’t read it. You can also move progress to a new device using a password-protected file.

1. On the original device, sign in and wait for **Cloud saved**. With no changes pending, choose **Profile → Save offline copy**.
2. Transfer the file privately to your new device. Open [Kotato v19](https://hihihi909.github.io/kotato/play/index.html?update=19), then choose **Sign in → Open offline copy**. Use the same Kotato email and password.

The copy includes levels, stats, unlocks, styles and basic settings. Videos, run history, Practice slots, active runs and friends stay out of the file. Opening a copy won’t replace an existing profile. The file contains no password or access token. Kotato keeps it local unless you share it. Keep it private.

**Can’t reach accounts?** Keep the app installed and keep its data. Run the [connection check](https://hihihi909.github.io/kotato/play/check.html). If `chatgpt.site` is blocked, cloud saves can still be unavailable even when the game opens. [Contact OpenAI Support](https://help.openai.com/) privately through the chat bubble and include the block page’s Ray ID if shown. Leave out personal details and save files. [More sign-in help](https://hihihi909.github.io/kotato/support/#connection)

## v18 · Replays and weapon charts

- **Replay your final wave.** On the home screen, open **Movie**, pick a run and select **Watch replay**. Movie keeps your 12 most recent finished runs outside Practice. Clips stay on the device that recorded them. Use the same app or browser to watch them again.
- **Compare your weapons.** Open **Stats** during a run or check **Movie** afterward. The charts group copies of each weapon and include weapons you swapped out earlier in the run.
- **Read the charts.** Accuracy measures how often an attack connects. A shot that pierces three monsters counts as one hit. The damage chart shows how much damage each weapon dealt across the run.

Earlier Movies still show damage for the weapons you finished with. Recording clips and tracking accuracy start with v18.

## v17 · Weekly Cup

- **Weekly Cup** — Start on Hard with the same potato, weapon and arena as everyone else. Your best result counts. Waves cleared come first, then eliminations. A new cup starts every Monday at 00:00 UTC.
- **Your room, your rules** — Set monster speed, monster health, starting health and bonus scrap. Invite up to three friends. Custom runs are unranked, and everyone gets one life.
- **Five Practice builds** — Open Movie on the home screen and save a favorite build. Load it in Practice for another try, solo or with friends. Each player chooses their own gear.
- **Weather and victory poses** — Weather moves across all seven arenas. See your surviving squad celebrate in their actual gear. Under Display & power, switch weather off or choose a colorblind palette with outlined items and striped poison.

Sign in and connect to enter ranked. The standings show an assigned weekly nickname. If your connection drops during a ranked run, reopen Kotato online with the same account before the cup closes to send your result. Guests and offline players can play unranked.

To load a saved build, select **Practice** as the mode. Old Movies use tier I for body upgrades because earlier versions only saved their totals.

## v16 · Mutation

![Five new weapons and six monsters](docs/graphics/weapons-v16.png)

- **One life per run.** Stay in the room and spectate if you die. Use the ping wheel, compare scores with friends and return to the lobby for a rematch. Update everyone to the latest version before starting a new party.
- **Four arenas** add lava, laboratory spills, ice and poisonous plants. Try Practice, Hardcore and Infinite Boss Rush. Practice lets you test unlocked equipment on discovered waves without changing your records or replacing a saved battle.
- **Eight potatoes** join the roster. Choose Vampire, Tank, Assassin, Engineer, Merchant, Berserker, Gambler or Ghost as you unlock them. Brain, Bones and Lungs expand the level-up pool.
- **Combat** adds the Minigun, Flamethrower, Plasma Cannon, Chainsaw and Thunder Hammer. Ignite poison, chain blasts, break armor and check each weapon’s damage. Monsters spawn on X marks. There are no attack warnings.
- **Movie** on the home screen shows the final weapons, items and upgrades from your last 12 finished runs. Practice runs stay out of the history.
- **Player profile** lets you set a nickname, portrait and earned badge. While signed in, open Account recovery to generate a private, single-use code. Save it somewhere safe before you need it. Use Forgot password on the sign-in screen to reset with that code.
- **Settings** includes touch joystick size and placement, keyboard remapping, controller instructions, graphics quality, battery saver, full screen and update history.

[Preview the eight characters and four arenas](docs/graphics/mutation-v16.png)

## iPhone and iPad app

The [Xcode project](ios/) packages the game for iOS and iPadOS. The App Store edition is in development. Until it is available, use the web app below. [Player support](https://hihihi909.github.io/kotato/support/) · [Privacy](https://hihihi909.github.io/kotato/privacy/)

## Offline play on iPhone and iPad

[Open Kotato in Safari](https://hihihi909.github.io/kotato/play/index.html?update=19), then tap **Share → Add to Home Screen → Add**.

Open Kotato online and wait for **Offline ready** on the welcome screen. If you play from your Home Screen, do this inside the installed app. Use the same app or browser each time so it can find your local progress.

**Keep me signed in** is checked by default. On a shared device, uncheck it or select **Sign out** on the main menu. A remembered login lasts up to 30 days between online launches. New versions prompt you to update outside battles.

Sign in once while connected to bring an existing cloud profile onto the device. You can also create a new profile offline. Solo and local co-op work offline. To play with friends on other devices, you need a connection to the room server.

**Sync pending** means your progress is on this device. The signed-in game retries automatically when the account server is reachable. Wait for **Cloud saved** before switching devices. Guest progress stays local.

## Desktop downloads

The installers below follow the [latest desktop release](https://github.com/hihihi909/kotato/releases/latest). For the v19 features above, [play in your browser](https://hihihi909.github.io/kotato/play/index.html?update=19).

| System | Download |
| --- | --- |
| Windows | [64-bit (x64)](https://github.com/hihihi909/kotato/releases/latest/download/Kotato-Windows-x64.exe) · [32-bit (x86)](https://github.com/hihihi909/kotato/releases/latest/download/Kotato-Windows-ia32.exe) |
| macOS | [Apple Silicon](https://github.com/hihihi909/kotato/releases/latest/download/Kotato-macOS-arm64.dmg) · [Intel](https://github.com/hihihi909/kotato/releases/latest/download/Kotato-macOS-x64.dmg) |
| Linux | [64-bit AppImage](https://github.com/hihihi909/kotato/releases/latest/download/Kotato-Linux-x64.AppImage) |

## Ideas for the next release

Show the time of the last cloud save, preview a profile’s level before importing it, or let friends vote on the next arena between runs.
