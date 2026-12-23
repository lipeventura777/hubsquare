# Privacy Policy

[Português (Brasil)](PRIVACY.pt-BR.md) · **English**

Last updated: 2026-12-05

HubSquare is a desktop app that runs on your PC. It has **no account of its own, no analytics, no telemetry and no ads**. HubSquare does not send personal data to its developer or to anyone else.

## What the app stores on your PC

Everything stays on your computer, in these folders:

- `%APPDATA%\HubSquare` — app settings (language, appearance, app mode, installations index), the downloaded Java, caches, logs (`logs\erros.log`), the phone dashboard settings (the PIN is stored only as a salted scrypt hash) and the downloaded update of the app (in `%LOCALAPPDATA%\hubsquare-updater`, until it is installed).
- `%APPDATA%\HubSquare\skins`: the skins you keep on the Looks page (the PNGs and the `skins.json` index with name, model, source, date and which skin is on each account). They only leave your PC when you click **Apply to account**. Cape images are never saved.
- `Documents\HubSquare` — your servers, worlds, backups and game installations.
- `.minecraft\launcher_profiles.json` — only a `hubsquare-<id>` profile, with a backup made first.

Uninstalling the app does not delete your servers or worlds. You can delete these folders yourself at any time.

## Services the app talks to

HubSquare only connects to the internet to do what you ask, and only to these official services. Each one has its own privacy policy.

| Service | What for |
|---|---|
| Mojang / Minecraft (`piston-meta.mojang.com`, `piston-data.mojang.com`, `launchermeta.mojang.com`, `launcher.mojang.com`, `libraries.minecraft.net`, `resources.download.minecraft.net`, `api.mojang.com`, `sessionserver.mojang.com`, `textures.minecraft.net`) | game version list, official server, item icons and names, checking a player name, player skins |
| PaperMC (`fill.papermc.io`) and Hangar (`hangar.papermc.io`, `hangarcdn.papermc.io`) | Paper server builds and plugins |
| FabricMC (`meta.fabricmc.net`, `maven.fabricmc.net`) | Fabric loader |
| MinecraftForge (`maven.minecraftforge.net`, `files.minecraftforge.net`) and NeoForged (`maven.neoforged.net`) | Forge and NeoForge loaders |
| Eclipse Adoptium (`api.adoptium.net`, `github.com`) | Java (Eclipse Temurin) |
| Modrinth (`api.modrinth.com`, `cdn.modrinth.com`) | searching and downloading mods, plugins, modpacks, packs |
| CurseForge (`api.curseforge.com`, `edge.forgecdn.net`, `mediafilez.forgecdn.net`, `media.forgecdn.net`) | only in builds that carry HubSquare's official API key (until then CurseForge shows as "coming soon") |
| playit.gg | only if you use the playit.gg tunnel (the app downloads the official agent; you sign in on their website) |
| GitHub (`api.github.com`, `github.com`, `objects.githubusercontent.com`, `release-assets.githubusercontent.com`, `raw.githubusercontent.com`, `gitlab.com`) | checking for a new HubSquare version (when the app opens and every 6 hours, if automatic updates are on) and downloading it from the project's releases (`latest.yml` and the installer, with the sha512 checked); modpack files hosted there. Nothing about you is sent: only the app's User-Agent |
| ipify (`api.ipify.org`) | only to find your public IP when you test or show the open-port connection |
| spark (`spark.lucko.me`, `spark-usercontent.lucko.me`) | only when you run a lag diagnosis: the spark plugin on your server uploads its report there and the app reads it back |
| Microsoft (`login.microsoftonline.com`), Xbox (`user.auth.xboxlive.com`, `xsts.auth.xboxlive.com`) and Mojang (`api.minecraftservices.com`) | only if you sign in with your Microsoft account (see below) |

Every request identifies itself with the User-Agent `HubSquare/<version> (github.com/lipeventura777/hubsquare)`. No e-mail, name or other personal data is sent in it.

## Microsoft account

Signing in is optional. It is in Settings › Microsoft account, and it only starts when you click **Sign in**. Without it, PLAY opens the game through the official Minecraft Launcher, as before. With your account signed in and Minecraft: Java Edition checked, PLAY opens the game directly from HubSquare (decision of 2026-12-02). In Game settings, "Open the game with the official launcher" keeps the launcher path on.

- **What it uses:** you sign in on Microsoft's own page, in your browser. HubSquare never sees your password. It receives a Microsoft token for Xbox Live, exchanges it for an Xbox token then for an XSTS token, and with it for the Minecraft token from Mojang. With that token it checks that the account owns Minecraft: Java Edition and reads the profile: the Minecraft name, the UUID and the skin. The skin head is downloaded only from `textures.minecraft.net`. It also gets your Microsoft account name and an Xbox user hash. The Minecraft token lasts 24 hours and is renewed on its own, without opening the browser.
- **Where it stays:** only on your PC, in `%APPDATA%\HubSquare\conta`, together with the profile and the skin head, all encrypted with Windows' own protection for your user (DPAPI, through Electron's safeStorage). If Windows does not allow that encryption, nothing is saved and you sign in again next time. Tokens never go to logs, to `erros.log` or to the error report.
- **Who it goes to:** Microsoft, Xbox and Mojang, to do the sign-in and read the profile. When PLAY opens the game directly, the Minecraft token also goes to the game itself, on your PC, in the arguments that start it (that is how the game knows who you are). The app never writes it to a file. Nothing goes to the HubSquare developer.
- **Game files:** for the direct PLAY, the game, its libraries, sounds and translations come only from the official Mojang and loader servers (Fabric, Forge and NeoForge), with the hash checked, and stay in `%APPDATA%\HubSquare\minecraft`. The app does not redistribute any of these files.
- **Looks page (skins and capes):** with your account signed in, **Apply to account** sends the chosen skin PNG and the arm model to Mojang (`api.minecraftservices.com`), with the Minecraft token only in the request header, and then reads the profile to check it. Changing or hiding the cape and **Back to the default skin** also go there. **Copy from a player** sends only the name you typed to `api.mojang.com` and that player's UUID to `sessionserver.mojang.com`, and downloads the skin from `textures.minecraft.net`; this needs no account. None of it happens on its own, and nothing goes to the HubSquare developer.
- **How to delete it:** click **Sign out**. It deletes the folder with everything in it, including the skin. Uninstalling the app does not delete it, so sign out first if you want it gone.

## Between you and your friends

- **Invites** and the **phone dashboard** only listen on your local network, Radmin VPN and Tailscale addresses (never on the open internet, unless you set up a playit.gg tunnel yourself). An invite shares your mod list and your connection addresses with whoever has the code.
- **Join requests** carry the friend's Minecraft name, UUID and an optional short message, stored only on the host's PC.
- **Error reports** are saved as a `.zip` on your Desktop. Passwords, tokens, PINs, keys and your Windows user name are removed before saving. The report has: a summary (READ-ME), the app's error log, the end of the server and game logs, the latest crash reports, system info (app and Windows version, memory, installed Javas), server and installation settings, the mod list (name, version and hash, never the files), the invite version and the last connection diagnosis. It never has worlds, mod files or keys.
- **Report a problem** (Settings › Help and problems, the tray menu or "See details" on an error) only opens your own email app (a `mailto:` link to suporte.hubsquare@gmail.com) or a new GitHub issue in your browser, both already filled in with your description, the app version, Windows and language. Nothing leaves your PC until **you** press send in your email app or submit the issue; the app never sends anything by itself and has no sending server. The `.zip` only goes if you attach it. Secrets and your Windows user name are also removed from the description before the link is opened.

## Children

HubSquare does not knowingly collect any data from anyone, including children.

## Contact

Questions or concerns: write to suporte.hubsquare@gmail.com or open an issue at <https://github.com/lipeventura777/hubsquare/issues>.

---

NOT AN OFFICIAL MINECRAFT PRODUCT. NOT APPROVED BY OR ASSOCIATED WITH MOJANG OR MICROSOFT.
