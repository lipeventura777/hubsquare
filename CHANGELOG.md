# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.10.0] - 2026-12-25

### Added

- For players: "From another launcher" in New installation copies installations from Prism Launcher, MultiMC, CurseForge App and Modrinth App, with their worlds, mods, screenshots and settings. It only copies: the original folder is never changed. Accounts, tokens, Java settings and logs are not read into HubSquare. Quilt, Forge older than 1.7.10 and unreadable instances show up turned off, with the reason.
- For players: Worlds tab in each installation, with version, mode, size and the seed (with a Copy button), and a `.zip` backup for each world.
- For players: Looks › Skins, a skin library with a 3D preview. Add a PNG or copy a player's skin, then apply it to your Microsoft account. Capes your account already has can be switched or hidden.
- For players: "Low-end PC" in an installation's Settings. "Make the game lighter" shows each video option before and after, adds Sodium on Fabric and NeoForge, and can put everything back. There is also a "Use OpenGL" switch for versions that use Vulkan.
- For players and hosts: start from a mod. Pick a mod or modpack from Modrinth in Explore, and the new installation or server gets the right Minecraft version and loader.
- For hosts: "Turn into a server" in an installation's Worlds tab creates a server from a copy of that world. You choose which mods go along.
- For hosts: a Java update notice in Settings › Updates and in the server's health. The new Java only replaces the old one when nothing is using it.
- Security group in Settings › Microsoft account, with a link to the apps that can use your account and a warning about sign-in code scams.

### Changed

- New look across the whole app, inspired by old desktop windows: square panels with raised edges, new fonts and a new logo. The three themes stay.
- The 13 backgrounds are now rendered block scenes with moving particles. "Light" and "Off" still reduce or stop the movement.
- The server console looks like an old TV, with a status display, lights and text size buttons.
- Creating a server is now a single page instead of a six-step wizard. You still check the EULA box yourself.
- The Play page left the sidebar. PLAY is on each installation's page, on its card and on Home.
- Explore opens as a list. The grid is one click away.
- The server list shows how long each server has been running, or when it was last used.

### Fixed

- "Update all" leaves out an item when something it depends on was not updated, and says why.
- "Update all" with the game or server open: items that have to wait are listed separately and go in once it closes. Undo cancels the wait.
- After "Update all" from the Updates list, the Installed list shows the new versions right away.
- A world whose name starts with `-` or `@` no longer breaks its backup or export, and two backups made in the same second both show in the list.
- Duplicating a server with a schedule leaves the schedule off in the copy.
- Deleting a server also deletes its stored Discord link and schedule data.
- If the scheduled stop fails, the app tries again up to 3 times.
- The closed-lid setting tries again when Windows refuses to change a power plan.
- In Portuguese, a count of zero uses the plural ("0 instalações").
- Messages that send you to another screen now use the current screen names, in both languages.
- The "Last played" badge no longer shows on an installation nobody has played.
- On the Skins page, the "Default game skin" label no longer spills out of its badge.

## [1.9.0] - 2026-12-11

### Added

- For players: "Update all" in an installation's Content, shown when there are 2 or more updates. It lists each item with its current and new version, all checked. Locked and modpack items are left out, with the reason. Items update one at a time, a failure does not stop the others, and the summary gives the reason for each failure. "Undo" puts the whole batch back.
- For hosts: "Update all" in the server's Content and in the Updates list, only while the server is off.
- For hosts: "Start and stop on a schedule" in Automation, off by default. Days, start time and stop time, with chat warnings 5 minutes and 1 minute before stopping. It starts once per window, a manual stop waits for the next window, and a window can cross midnight. It only works with the app open (the tray counts) and the PC awake.
- For hosts: "Discord alerts" in Automation, off by default. A webhook link (only https on discord.com or discordapp.com), a Test button and one checkbox each for started, stopped, crashed and restarted on its own. The join address is only sent if ticked. The link is stored encrypted on this PC and never appears in logs, reports or the .hubserver file.
- For hosts: "Clean up old backups" in Backups shows how many backups go and how much space that frees, and only deletes after confirmation. Protected backups stay.

### Changed

- The closed-lid setting now follows a Windows power plan switch while the server runs, and puts back every plan it changed when the server stops.
- Automation no longer has its own "keep the latest" backups setting. Old settings files open as before.

### Fixed

- The "When playing, join" list opens downward and no longer covers the Account row.
- A long extra-copy path stays on one line, cut with an ellipsis, with the full path on hover and for screen readers.
- Duplicating a server no longer copies the original's invite or join requests, and the copy starts without Discord alerts.
- The "When playing, join" choice stays after switching installation and coming back.
- Download failure messages use a whole sentence per kind of item.
- The schedule's "only works with the app open" line sits next to the toggle, and an invalid Discord link gives the field an error border linked to its message.

## [1.8.0] - 2026-12-11

### Added

- For players: with a server chosen in the Server row of Play ("When playing, join"), PLAY opens the game already connected to it. Invite installations come with the server chosen. Through the official launcher, the address is copied so you can paste it in Multiplayer › Direct Connection.
- For players: the Home screen shows what to do next: continue playing, your server with its address and players, and what needs attention, such as an app update, an old backup or mod updates.
- For players: a short tour of the sidebar on first run.
- For hosts: duplicate a server from the ⋯ menu. The copy is called "<name> (test)", starts turned off, uses the next free port and leaves out backups, logs and caches. Updates and loader changes have a "Test on a copy first" button.
- For hosts: "Also keep a copy in..." in Backups saves the newest backup to another folder, such as an external drive, once a day, keeping the 7 newest. If the folder is missing, full or not writable, the server shows a warning and normal backups go on.
- For hosts: "Restart on its own if the server crashes", on by default. It tries again after 10, 30 and 60 seconds and stops after the fourth crash in 10 minutes. The overview says when the server crashed and links to the reason.
- For hosts: the PC does not go to sleep while a server is running (on by default). On laptops, an opt-in setting keeps the server running with the lid closed, and the server page warns when the laptop is on battery.
- For hosts: whitelist switch in Players › Whitelist, with an option to add everyone who already joined.

### Changed

- Backups: a backup only counts once the app has opened and listed it. The shutdown backup is faster. The app keeps the 3 newest backups plus the newest of each of the last 7 days. Backups made before this version and protected backups are never deleted automatically. Automation no longer has its own setting for how many backups to keep.
- Stopping a server never kills Java on its own anymore. After 60 seconds a "Force stop" button appears, with a warning about unsaved world data. This also applies when you quit the app or when an automation stops the server.
- Start no longer refuses while the shutdown backup is running: it waits and starts right after.
- Without servers, the app opens on Home. The server wizard opens from "Create server".
- Settings no longer has an Advanced section: the app mode is at the end of Appearance. Installations no longer show Mod profiles.

### Fixed

- The Minecraft theme no longer joins "fi" into a single character in titles.
- Report a problem: the footer is no longer cut off, and the report file can be dragged into the email or issue.
- With the server running, players added to the whitelist show up in the list right away.

## [1.7.0] - 2026-12-05

### Added

- Microsoft account sign in (optional), in Settings › Microsoft account. It shows your name and skin, and checks that the account owns Minecraft: Java Edition.
- With the account signed in and the game ownership confirmed, PLAY opens the game directly from HubSquare. Without it, or if you turn on "open through the official launcher", PLAY uses the Minecraft Launcher as before.
- Three themes (Minecraft, Dark and Light), a "follow Windows" option and an interface size setting.
- Explore: coming from "Add content", the destination is fixed and a "Back to" link returns to where you were. Coming from the sidebar, a card shows where things will be installed, with a picker for servers and installations.
- Explore: sources (Modrinth, CurseForge, Hangar) are tabs, and each result shows where it came from.
- Page controls above and below long lists.

### Changed

- New interface: one sidebar, server and installation pages with tabs, a single Content tab, a side panel for details, a new Play screen, Settings as a list, a new server overview and a new first run.
- Reading the mods of a server is much faster, and switching screens no longer slides.
- Importing a server turns `online-mode` on.

### Fixed

- Several keyboard focus problems in tabs and in the details panel.
- Appearance changes are saved even if you close the app right away.
- The window colour follows Windows when the theme is set to follow it.
- Content no longer asks Modrinth about items that came from Hangar.

## [1.6.0] - 2026-11-29

### Added

- Dashboard warning when a server you imported has `online-mode=false` (anyone can join, without a real Minecraft account). A button turns account checking back on, and you can hide the warning for that server.
- Older modpacks that used to crash the server on first start now run. Mods that only matter for the player (for example some Forge 1.7.10 ones) stay in the game and are no longer copied to the server. If a mod still crashes the server the first time, the app sets it aside, starts again, and shows a "Mods set aside" card on the Dashboard with a **Give back** button.

### Changed

- Links to websites the app doesn't know now ask for confirmation, showing only the site's name, before opening in your browser. Known sites open right away.
- CurseForge goes through a HubSquare server that keeps the official key, so the key is never inside the app. It still shows as "coming soon" and will turn on by itself when the key arrives, without a new version.
- The app keeps less CurseForge data on your PC: only the ID numbers of projects and files. Names, versions and descriptions are fetched when you need them. CurseForge search results are no longer kept, and the next page is no longer loaded ahead of time.
- Invites use a new format. Friends on 1.5.x need to update the app to use invites from a server running 1.6.0.
- Errors the app used to ignore are now written to `erros.log` with where they happened. Your Windows user name is replaced in the paths.

### Fixed

- Dropping a file or a link on the window, outside the drop areas, no longer opens it inside the app.

## [1.5.2] - 2026-11-23

### Added

- Support the project (Gear › About): a small card that opens, only when you click it, a dialog with the Pix QR code (made by the app itself, no internet needed) and a "Copy Pix code" button. In English the card only appears once GitHub Sponsors is set up. Donating is entirely optional and unlocks nothing new in the app. HubSquare is and will stay free.

### Fixed

- Explore: the page bar stays on screen while the next page loads, so you can jump again (the slower page is cancelled), and "Go" with an empty box no longer sends you back to page 1.
- Saving the app's files waits a moment and tries again when Windows briefly locks the file (for example, while the antivirus checks it). This could make deleting a background image fail with an error.
- Two saves of the same file at the same time (such as the installations list) no longer fail, and syncing installations with your servers no longer runs twice at once.
- When a friend's app can't reach the invite server, `erros.log` now says which address, at which step and how long it took (never the invite token).

## [1.5.1] - 2026-11-22

### Fixed

- The first-run server wizard header showed the old icon and "Welcome to ServSquare"; it now shows the new HubSquare logo and "Welcome to HubSquare".

## [1.5.0] - 2026-11-22

### Added

- New HubSquare logo (the chunk cube) in the sidebar, welcome screen, About, icons and installer. Inside the app it can be hidden from the sidebar and can follow the colors of each of the 12 backgrounds (Appearance › Theme › Logo), always with readable contrast.
- Showcase mode on Play and Dashboard ("Hide panel"): only the animated background, the sidebar (which you can still collapse) and a glass block with the name, the main button and the eye that brings the panel back. Esc also leaves it.
- Automatic updates: the app downloads a new version from the project's GitHub releases in the background and shows "Version X ready" inside the app, with **Restart and update**, **When I close**, **See what's new** and **Skip this version**. It never installs while a server is running, a backup is being made, a modpack is installing or PLAY is getting the game ready; it waits, says why, and installs right after. Turn it off under Options › General › Updates.
- Release workflow: each `vX.Y.Z` tag builds the installer on GitHub Actions and creates a draft release with the installer, `latest.yml`, `.blockmap` and `SHA256SUMS.txt`, with the notes taken from this changelog. SignPath signing is prepared but off (`docs/assinatura.md`).
- Report a problem (Gear › About, the tray menu or "See details" on an error): opens your email app or a new GitHub issue already filled in, with the error report ready to attach. Nothing is sent by the app.

### Changed

- About no longer mentions CurseForge.
- CurseForge now uses HubSquare's official API key, added only when the release is built; until it exists, CurseForge shows as "coming soon" and the screen to paste your own key is gone.
- Errors that the app used to ignore silently are now written to `erros.log` with where they happened and what was being done.

- The app is now called HubSquare everywhere: app ID `com.hubsquare.app`, data in `%APPDATA%\HubSquare`, servers, backups and installations in `Documents\HubSquare`, and the app's own files named `hubsquare*` (ServSquare and PlaySquare stay as the names of the two areas).
- License changed from MIT to GPL-3.0-or-later; the HubSquare name and logo are not covered by it.

### Added

- Upgrade from 1.4.0: on first launch the old `ServSquare` folders are moved to the new names, saved paths are rewritten (indexes, server and installation folders, backups and the launcher profiles' `gameDir`). If a move fails, nothing is deleted, the app keeps the old folders for that session, shows a notice and tries again next time.
- The installer removes the old 1.4.0 entry (programs list and shortcuts) without touching your data, and suggests the same install folder.

## [1.4.0] - 2026-11-15

### Added

- The whole app in **English (US)** as well as Brazilian Portuguese: language choice in the installer and on first launch, and a switch under the gear › Idioma / Language that applies right away, without restarting.
- Bilingual installer (NSIS) with the license.
- Gear › About: version, license, links and the Mojang disclaimer.
- Numbers, dates and file sizes in each language's format.
- Lint check for hard-coded UI text and a test that both languages have the same keys and variables.
- Repository files for open source review: English README, privacy policy, security policy, third-party notices, code signing policy, contributing guide, architecture overview, CI workflow, issue and PR templates, SHA-256 checksums for releases.

### Changed

- Item, block and effect names (inventory and commands) follow the app language, from the game's own `en_us.json` or the official `pt_br.json`.

## [1.3.0] - 2026-11-14

### Added

- Seven new animated biome backgrounds and their particles.
- Pages (12/24/48/96 per page) in Browse, Installed/Content and the modpack search.
- Wider layouts for large windows.

## [1.2.0] - 2026-11-13

### Added

- Error report (`.zip` on the Desktop, secrets removed).
- Tabs to switch between ServSquare and PlaySquare, and visual polish.

## [1.1.0] - 2026-11-13

### Added

- Friend mode (PlaySquare only), connection diagnosis, join requests through invites, handing a server over to a friend (`.hubserver`).

## [1.0.0] - 2026-11-12

### Added

- First public version: ServSquare (servers with Paper, Vanilla, Fabric, Forge and NeoForge; mods, plugins and modpacks from Modrinth, CurseForge and Hangar; backups; automation; connection through playit.gg, Radmin VPN and local network; phone dashboard) and PlaySquare (installations, invites, player content, Play screen).

[Unreleased]: https://github.com/lipeventura777/hubsquare/compare/v1.4.0...HEAD
[1.4.0]: https://github.com/lipeventura777/hubsquare/compare/v1.3.0...v1.4.0
[1.3.0]: https://github.com/lipeventura777/hubsquare/releases/tag/v1.3.0
[1.2.0]: https://github.com/lipeventura777/hubsquare/releases/tag/v1.2.0
[1.1.0]: https://github.com/lipeventura777/hubsquare/releases/tag/v1.1.0
[1.0.0]: https://github.com/lipeventura777/hubsquare/releases/tag/v1.0.0
