# mediadownloader

A browser extension (Manifest V3) for Google Chrome, Brave, Microsoft Edge and Chromium that adds download buttons
to websites and saves the original-resolution images and videos, plus a folder-per-website organizer for every other
download.

Supported websites:

- **Instagram**: posts, carousels, reels, stories, highlights, profile pictures.
- **X (Twitter)**: photos, videos and GIFs in posts (including quoted posts and reposts), the photo viewer, the
  Media tab's photo grid, profile pictures and banners.
- **YouTube posts** (not videos), on a channel's Posts tab and a post's own page only: images in posts (single,
  multi-image and poll images) at their full uploaded size, with the exact publish time, plus the channel avatar and
  banner.
- **Reddit**: images, galleries, uploaded GIFs and videos (with sound) hosted on Reddit itself (`i.redd.it`,
  `v.redd.it`), including crossposts of them, and RedGifs clips linked from posts (saved as the `.mp4` RedGifs
  hosts; it keeps no GIF files), named after the subreddit. Posts that link to other sites are left alone.
- **RedNote** (`rednote.com`, logged in), on a user's profile page: photos, videos and live photos (photo + clip)
  of a post, from its tile in the profile grid, the opened post, or each slide of a multi-photo post's carousel, at
  their original size without watermark, plus the profile picture. Files are named after the profile's **rednote ID**.
- **Naver Blog** (`blog.naver.com` and `m.blog.naver.com`), on a post's page: every picture (JPG and PNG, up to
  3840 px wide) of posts written in Naver's current editor, one button per picture, one picture per click. Files are
  named after the **blog id** from the address and the post's publish time (in your computer's time zone, with its
  UTC offset), plus the picture's position in the post. Not supported: GIFs, stickers, videos and old posts written
  in the previous editor (SmartEditor 2).
- **Naver Entertain** (`m.entertain.naver.com`; the desktop `entertain.naver.com` redirects there), on a news article, a
  photo article and the photo viewer: every picture (JPG and PNG, original size) of the article, one button per
  picture, and in the viewer one button for the picture on screen. Files are named after the **press name** (Korean,
  without spaces) and the article's publish time (in your computer's time zone, with its UTC offset), plus the
  picture's position in the article (in the viewer: the picture's file number). Not supported: GIFs, videos and
  other media.
- **Weverse** (`weverse.io`, logged in), on Media photo posts (`/<community>/media/<id>`), Artist posts with photos
  (`/<community>/artist/<id>`) and photo Moments (`/<community>/moment/<member>/post/<id>`): a **Download all** button
  in the post header that saves every photo of the post at original resolution without having to scroll through long
  posts, plus a per-image button on each photo (with the same `_<n>` index). Files go to `weverse.io/`, named after the
  community's URL path (`lesserafim`, `kimseolhyun`, `chuu`, …), `--weverse--` and the post's exact publish time.
  Photos marked `downloadable=false` by Weverse are still downloaded and flagged with an amber warning toast. Not
  supported: video media posts, video moments and live streams.

## Origin

mediadownloader is a fork of **IMDownloader 4.0.3** ("IMDownloader | Download story reels highlight image and
video", by Faruk Cepni), which stopped working when Instagram changed its site. It keeps the same idea (a download
button on each post, reel and story that fetches the original file through Instagram's own web API) but is
rewritten from scratch: the original's code was minified and unlicensed, and included analytics, a remote config
and a subscription check, none of which are carried over.

It also absorbs the separate **download-organizer** extension, which sorted downloads into a folder per website.
Do not run download-organizer alongside mediadownloader: both rename every download and Chrome only applies one.

## Installation

mediadownloader has two parts:

| Part | Needed? | What it is |
|---|---|---|
| The extension | Yes | This folder, loaded into Chrome (or Edge, Brave or Chromium) as an unpacked extension |
| The exiftool helper | Only for writing post dates into files | `native/mediadownloader_exiftool.py`, a small Python script Chrome starts when needed, plus exiftool itself |

The extension's ID is fixed by the `key` in `manifest.json`: it is **`cedeopcefllcjmmkopihgkkngehmfmmk`** on every
computer, and the helper only accepts that ID. Your settings belong to that ID, so they survive updates.

Before you start, **disable or remove** the old **IMDownloader** and **download-organizer** extensions: two sets of
download buttons, and two extensions renaming every download, would fight each other.

### Windows

#### 1. Put the extension folder somewhere permanent

Chrome loads the extension from this folder every time it starts, and the helper runs from it, so pick a place you
will not move or delete, for example `C:\Users\<you>\mediadownloader`.

- If the folder is inside WSL: open it in File Explorer under `\\wsl.localhost\<distro>\home\<user>\` and copy
  the whole folder to that place, or in WSL run `cp -r <folder> /mnt/c/Users/<you>/`.
- Do **not** load it straight from `\\wsl.localhost\…`: the extension fails to load whenever WSL is not running,
  and Windows' `cmd.exe` (which starts the helper) does not support network-style paths like that.

#### 2. Load the extension

1. Open Chrome and go to `chrome://extensions`.
   In Edge the page is `edge://extensions` and in Brave `brave://extensions`; the steps are the same.
2. Turn on **Developer mode** (top right).
3. Click **Load unpacked** and choose the `mediadownloader` folder (the one that contains `manifest.json`).
4. Check that the card shows **ID `cedeopcefllcjmmkopihgkkngehmfmmk`**.
5. Optional: click the puzzle-piece icon in the toolbar and pin mediadownloader. Clicking its icon opens Settings.
6. Reload any Instagram, X, YouTube, Reddit, RedNote, Naver Blog, Naver Entertain and Weverse tabs that were already open.

Chrome may show a "Disable developer mode extensions" message at startup; that is normal for unpacked extensions,
just close it.

That is all you need for downloading. Continue only if you want post dates written into the files.

#### 3. Optional: exiftool helper

**a. Python 3.7 or newer.** Open Command Prompt and run `py -0p`. It lists the Pythons installed; any 3.7+ works
(tested with 3.10, 3.12 and 3.14). The helper uses `py -3` (the newest Python 3) and falls back to `python`.
If neither command exists, install Python from <https://www.python.org/downloads/> and tick
**"Add python.exe to PATH"**.

**b. exiftool.** No Perl to install: the Windows download carries its own copy of Perl inside the
`exiftool_files` folder.
1. Download the **Windows 64-bit zip** from <https://exiftool.org>.
2. Unzip it to a folder of its own, for example `C:\Tools\exiftool`. It contains `exiftool(-k).exe` and an
   `exiftool_files` folder; keep both together.
3. Rename `exiftool(-k).exe` to **`exiftool.exe`**. (The `(-k)` version waits for a key press and would never
   finish; the helper refuses it and tells you to rename it.)

**c. Register the helper.** Double-click `native\install.bat` in the extension folder. It needs no administrator
rights: it writes `com.mediadownloader.exiftool.json` next to itself and registers it for your Windows user under
`HKEY_CURRENT_USER\Software\Google\Chrome\NativeMessagingHosts` (and the same keys for Edge, Brave and Chromium,
e.g. `HKEY_CURRENT_USER\Software\BraveSoftware\Brave-Browser\NativeMessagingHosts`). Run it again whenever you move
the extension folder.

**d. Restart Chrome completely**: close every window, and if Chrome keeps running in the background, right-click its
tray icon → Exit.

**e. Turn it on.** Open mediadownloader's Settings → **Photo and video dates (exiftool)**:
1. Enter the exiftool folder, e.g. `C:\Tools\exiftool`.
2. Click **Test**. It should say `exiftool 13.xx found (C:\Tools\exiftool\exiftool.exe)`.
3. Tick **Write the post date into downloaded photos and videos** and click **Save**.

Download any post: the message changes from "Downloading N files… The dates are set when they are done." to
"Saved N of N files. Dates set on N." In Explorer,
right-click a photo → Properties → Details → **Date taken** shows the post's date and time in your computer's time
zone, the same time as in the filename (since 0.3.1). Videos get the same moment in all their date fields, and the file's
"Date modified" is the post time too, so Immich and photo apps sort them on the right day.

### Linux (Debian, Ubuntu and other Debian-based)

#### 1. Load the extension

1. Put the `mediadownloader` folder somewhere permanent, e.g. `~/mediadownloader`.
2. In Chrome, Chromium or Brave go to `chrome://extensions` (Brave: `brave://extensions`), turn on **Developer mode**, click **Load unpacked** and choose
   the folder.
3. Check the ID is **`cedeopcefllcjmmkopihgkkngehmfmmk`**, then reload any open Instagram, X, YouTube, Reddit, RedNote, Naver Blog and Naver Entertain tabs.

#### 2. Optional: exiftool helper

Python 3 and Perl are normally already installed. Perl comes with every Debian-based system (`/usr/bin/perl` is in
the essential `perl-base` package), so nothing extra is needed for exiftool. Only if `python3 --version` fails:

```bash
sudo apt install python3
```

exiftool, either of:

- the **Image-ExifTool** folder from <https://exiftool.org> (`Image-ExifTool-13.xx.tar.gz`), unpacked anywhere,
  e.g. `~/Image-ExifTool-13.59`. It works as is: ExifTool is a Perl program, and the helper runs its `exiftool`
  script with the system's `perl`. There is no separate Linux build without Perl.
- or Debian's package: `sudo apt install libimage-exiftool-perl` and use the folder `/usr/bin`.

Register the helper:

```bash
cd ~/mediadownloader
./native/install.sh
```

It writes `com.mediadownloader.exiftool.json` into `~/.config/google-chrome/NativeMessagingHosts/`,
`~/.config/chromium/NativeMessagingHosts/` and `~/.config/BraveSoftware/Brave-Browser/NativeMessagingHosts/`. For a
browser started with `--user-data-dir=DIR`, use
`./native/install.sh --profile-dir DIR`. Run it again if you move the folder.

Restart Chrome, then in Settings → **Photo and video dates (exiftool)** enter the exiftool folder (e.g.
`/home/<you>/Image-ExifTool-13.59`), click **Test**, tick the box and **Save**.

Chromium or Brave installed as a **snap** or **flatpak** runs sandboxed and cannot start the helper without extra
setup; use Google Chrome (`.deb` from google.com), the Debian `chromium` package, or Brave from Brave's own apt
repository.

### Updating an installed version

An unpacked extension **does not update itself**. Pulling or copying new files only changes the folder; the browser
keeps running the version it loaded until you reload it. Your settings are kept: they belong to the fixed extension ID,
not to the folder or the version.

**If the browser loads the extension straight from your git checkout** (Linux, or Windows with the repository cloned
on the Windows side):

1. Update the files: `git pull` in the repository.
2. Open `chrome://extensions` (Brave: `brave://extensions`, Edge: `edge://extensions`) → mediadownloader → click the
   **reload** arrow. (Restarting the browser also works.)
3. Reload the Instagram, X, YouTube, Reddit, RedNote, Naver Blog, Naver Entertain and Weverse tabs that were open; they keep the old version until reloaded.

**If the browser loads a copy of the folder** (e.g. you copied it out of WSL to `C:\Users\<you>\mediadownloader`, as
step 1 of the Windows installation suggests), `git pull` does not reach that copy:

1. `git pull` in the repository.
2. Copy the updated `media-downloader` folder's contents over the copy, into the **same** folder (from WSL e.g.
   `cp -r ~/chrome-extensions/media-downloader/. /mnt/c/Users/<you>/mediadownloader/`). Files that were removed in the
   update stay behind in the copy; they do no harm, or delete the copy's contents first.
3. Reload the extension and the open tabs, as above.

**If the new version is in a different folder than the old one** (e.g. you used to load an older copy and now want
to load the repository, or you loaded the repository's old `Media Downloader` folder, which is now called
`media-downloader`):

1. Note your settings (filename pattern, save location, exiftool folder): removing an extension deletes its settings.
2. `chrome://extensions` → the old mediadownloader → **Remove**. Two copies with the same ID cannot be loaded at once.
3. **Load unpacked** → choose the new folder. Check the ID is still `cedeopcefllcjmmkopihgkkngehmfmmk`.
4. Re-run the helper installer from the **new** folder (`native\install.bat`, or `./native/install.sh`, plus
   `--profile-dir DIR` for a browser started with `--user-data-dir`), because the registration still points at the old
   folder's helper. Restart the browser.
5. Settings → enter your settings again, click **Test** next to the exiftool folder, then **Save**.
6. The old folder is no longer used and can be deleted.

**After any update:**

- Settings → **Enabled websites**: newly supported sites are switched on by default; switch off any you do not want.
- Your settings are kept, including **Prefer description YYMMDD date** (new in 0.3.0, off by default). New settings start at their default.
- From 0.3.1 filenames show the post time in your computer's time zone with its UTC offset, e.g. `…_2026-11-08T134711+0800_2.jpg`
  instead of `…_2026-11-08T054711.000Z_2.jpg`. Files saved earlier keep their UTC names (ending in `Z`), so sorting old and
  new files by name, or files saved across a daylight-saving or time-zone change, is no longer strictly by time.
- 0.3.2: X post buttons work again in X's new web app (X now serves an old and a new version of its site, even to
  the same account; both are supported). In the new version each X download makes one lookup to X, so it can take a
  moment longer to start.
- 0.3.3: RedNote post downloads work again. A tile's button now opens the post (like a normal click) and saves
  its original photos and videos once it has loaded; the post stays open. Reload open RedNote tabs after updating.
- 0.3.4: Instagram HD profile picture downloads work again (updated Instagram's profile query ID and flags).
- 0.4.0: RedNote multi-photo posts now have a download button on each slide of the opened post's carousel, so you can
  re-download individual photos (and a live photo's clip) that failed in a batch, with the same filename and `_<n>`
  number. Reload open RedNote tabs after updating.
- 0.5.0: Added **Weverse** (`weverse.io`) support for Media photo posts, Artist posts with photos and photo Moments:
  a **Download all** button in the header saves all original-resolution photos at once (without scrolling), alongside
  per-image buttons using the same `_<n>` index, named `<community>_--weverse--_<date>`. Photos marked
  `downloadable=false` are still saved and trigger an amber warning toast. Reload open Weverse tabs after updating.
- Optional: run the smoke test's health checks (`tools/diagnose*.js`), or the automated run `tools/smoke/smoke.py`, to confirm everything works.
- The exiftool helper needs nothing: the browser starts it fresh for every download, so changes to it apply at once
  (if the browser loads a copy of the folder, copy `native/` along with the rest).
  Re-run the installer only when the extension's folder moved.

### Removing

- Helper: `native\install.bat uninstall` (Windows) or `./native/install.sh --uninstall` (Linux).
- Extension: `chrome://extensions` → mediadownloader → **Remove**.

### Installation problems

| Symptom | Fix |
|---|---|
| ID on the extension card is not `cedeopcefllcjmmkopihgkkngehmfmmk` | You loaded a different folder or an old copy: remove it and load the folder whose `manifest.json` has a `"key"` |
| No download buttons on Instagram, X, YouTube, Reddit, RedNote, Naver Blog, Naver Entertain or Weverse | Reload the tab; check Settings → Enabled websites; check `chrome://extensions` for errors |
| No buttons on a Weverse page | Only Media photo posts (`/<community>/media/<id>`), Artist posts with photos (`/<community>/artist/<id>`) and photo Moments get buttons. Video media posts, video moments, text-only posts and locked/membership-only posts have no buttons. Reload the tab after updating the extension |
| No buttons on a Naver blog post | Only posts written in Naver's current editor (SmartEditor ONE) get buttons, and only for JPG and PNG pictures; old posts, GIFs and stickers are left out. On the desktop site the post is inside a frame: reload the tab after updating the extension |
| No buttons on a Naver Entertain page | Only news articles, photo articles and the photo viewer get buttons, and only for JPG and PNG pictures. Photo-list pages and the album viewer (`/photo/viewer?albumId=…`) are not supported. Reload the tab after updating the extension |
| Test: "the exiftool helper is not installed …" | Run the installer, then fully restart Chrome (also from the tray on Windows) |
| Test: "No exiftool found in …" | The folder is wrong, or on Windows the file is still named `exiftool(-k).exe`: rename it to `exiftool.exe` |
| Test: "… it needs Perl and perl is not installed" | Very unusual (Perl is part of every Debian-based system): `sudo apt install perl-base`. On Windows, use the `exiftool.exe` download instead of the Perl `exiftool` script |
| install.bat: "Python 3 was not found" | Install Python (step 3a) and run `install.bat` again |
| Test: "the exiftool helper exited without an answer" | Python crashed before answering: in Command Prompt run `py -3 --version` (Linux: `python3 --version`) to check Python itself works |
| Dates differ from the filename by some hours | Files saved before 0.3.1 have the time in UTC in their name (ending in `Z`); the dates in the files are in your computer's time zone (with the offset stored, so the moment is the same). From 0.3.1 the name shows your local time and offset (e.g. `+0800`) too. If the browser and the exiftool helper run in different time zones (e.g. Chrome in WSL with another `TZ`), the two can differ |

## Dates from the description (optional)

Settings → **Prefer description YYMMDD date** (off by default). Fan accounts often write the event date in the
caption, e.g. `261024 Yujin - Fansign Event`. With this on, if the description holds **exactly one** `YYMMDD` date,
that date at 08:00 UTC (16:00 in GMT+8, shown in your zone in the filename) is used instead of the upload time, for the filename's `createdDate` and (with exiftool) the
photo and video dates of every file in the post. No date, or more than one: the upload time is used as before.
The description is the caption on Instagram, the post **title** on Reddit, and the post text on X. YouTube posts,
RedNote, Naver Blog, Naver Entertain and Weverse posts (and any site added later) always use the upload time.
The date may be anywhere in the text, also as a hashtag (`#261024`); digits glued to other letters or digits
(`20261024`, `IMG261024`) and links are ignored.

## When downloads stop working

Instagram, X, YouTube, Reddit, RedNote, Naver Blog, Naver Entertain and Weverse change their web apps often. Follow context.md →
["When Instagram changes something"](context.md#when-instagram-changes-something),
["When X changes something"](context.md#when-x-changes-something) or
["When YouTube changes something"](context.md#when-youtube-changes-something),
["When Reddit changes something"](context.md#when-reddit-changes-something) or
["When RedNote changes something"](context.md#when-rednote-changes-something) or
["When Naver changes something"](context.md#when-naver-changes-something) (Naver Blog) or
["When Naver Entertain changes something"](context.md#when-naver-entertain-changes-something) or
["When Weverse changes something"](context.md#when-weverse-changes-something): read the error toast, run the health
check (`tools/diagnose.js`, `tools/diagnose-x.js`, `tools/diagnose-youtube.js`, `tools/diagnose-reddit.js`,
`tools/diagnose-rednote.js`, `tools/diagnose-naver-blog.js`, `tools/diagnose-naver-entertain.js`, `tools/diagnose-weverse.js`), and turn on Diagnose mode in Settings.

## Files

| Path | What it does |
|---|---|
| `manifest.json` | Permissions (`downloads`, `storage`, `nativeMessaging`, Instagram, X, YouTube, Reddit and RedNote host access (Naver Blog, Naver Entertain and Weverse need none), `api.redgifs.com` for RedGifs clips on Reddit, and `ci.xiaohongshu.com` to check RedNote original photos) and content scripts |
| `background.js` | Saves files with `chrome.downloads` and decides the folder of every download |
| `shared/settings.js` | Settings defaults, filename/folder building; shared by all parts |
| `shared/report.js` | The final download message (files saved, failed, dated), shared by every site |
| `options.html/.js/.css` | Settings page |
| `sites/instagram.js` | Instagram buttons, API calls and file selection |
| `sites/instagram-page.js` | Tiny helper running in Instagram's page context to read which post an element shows |
| `sites/x.js` | X buttons, file selection, and the API fallback for posts not in the page |
| `sites/x-page.js` | Helper running in X's page context that reads posts from X's React props and Redux store |
| `sites/youtube.js` | YouTube post and channel buttons, file selection, exact publish dates |
| `sites/youtube-page.js` | Helper running in YouTube's page context that reads a post's images from its element data |
| `sites/reddit.js` | Reddit buttons and file selection (Reddit's JSON, the player's packaged mp4s for videos with sound, and RedGifs clips through `background.js`) |
| `native/` | exiftool helper (`mediadownloader_exiftool.py`) and its installers; runs outside Chrome |
| `sites/rednote.js` | RedNote buttons and file selection (a tile button opens the post like a click and reads it from the page; original photos, videos, live photos, profile picture) |
| `sites/rednote-page.js` | Helper running in RedNote's page context that reads the opened post from the page's state |
| `sites/naver-blog.js` | Naver Blog buttons and file selection (one button per picture; everything is read from the page, no requests; runs in every frame because the desktop post is in an iframe) |
| `sites/naver-entertain.js` | Naver Entertain buttons and file selection (one button per article picture, one for the viewer's active picture; everything is read from the page, no requests) |
| `shared/naver.js` | Helpers shared by the two Naver sites (file extension, Korean time parser, press-name space removal) |
| `sites/weverse.js` | Weverse buttons and file selection (header download-all button + per-image buttons on Media photo posts, Artist posts and photo Moments; amber warning when `downloadable=false`) |
| `sites/weverse-page.js` | Helper running in Weverse's page context that reads the opened post from Weverse's React Query cache and fiber tree |
| `tools/diagnose.js`, `tools/diagnose-x.js`, `tools/diagnose-youtube.js`, `tools/diagnose-reddit.js`, `tools/diagnose-rednote.js`, `tools/diagnose-naver-blog.js`, `tools/diagnose-naver-entertain.js`, `tools/diagnose-weverse.js` | Health checks to paste into the console on Instagram / X / YouTube / Reddit / RedNote / Naver Blog / Naver Entertain / Weverse when downloads stop working (not part of the extension's runtime) |
| `tools/smoke/` | Automated smoke test (`smoke.py`, pages in `cases.toml`, logs in `logs/`); see [smoke-test.md](smoke-test.md) "Automated run" (not part of the extension's runtime) |
| `tools/tests/` | Unit tests for the description-date parser in `shared/settings.js`, the Naver helpers (`shared/naver.js`, `sites/naver-blog.js`, `sites/naver-entertain.js`), the RedNote helpers (`sites/rednote.js`, `sites/rednote-page.js`) and the Weverse helpers (`sites/weverse.js`, `sites/weverse-page.js`): `node --test media-downloader/tools/tests/*.test.js` (Node 20+, no dependencies; not part of the extension's runtime) |

See [context.md](context.md) for how downloading works per site and [smoke-test.md](smoke-test.md) for the
checklist to confirm everything still works.

---

_Developed with assistance from AI (Claude Opus 5.5 in Claude Code, Gemini 4 Hydrogen in Antigravity, Gemini 4 Neon in Antigravity)._
