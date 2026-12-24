# Changelog

## 0.5.2 - 2026-12-24
- Fixed Media Downloader download buttons on Instagram profile post and reel grids so they stay inside each tile and can be clicked on hover.
- Fixed Media Downloader on Instagram post and reel pages to avoid adding a duplicate button above the action bar and to match the active post or reel reliably.

## 0.5.1 - 2026-12-21
- Fixed Media Downloader so photos and videos can be saved directly from the X Home feed without opening each post.

## 0.5.0 - 2026-12-05
- Merge requests make code-check reports available to reviewers.
- Added Weverse photo download support to Media Downloader, including one-click download of all photos in an opened post. (MR !12)

## 0.4.1 - 2026-11-26
- Fixed Instagram profile and story highlight downloads after an Instagram site change, and improved X automated test clicks. (MR !11)

## 0.4.0 - 2026-11-25
- Added individual download buttons on each photo slide in RedNote multi-photo posts so single images or live photos can be saved or re-downloaded individually. (MR !10)

## 0.3.4 - 2026-11-24
- Fixed RedNote profile downloads so Media Downloader reads the opened post directly after RedNote changed its link redirects. (MR !9)

## 0.3.3 - 2026-11-22
- Added a sample test-links checklist template for verifying supported websites locally. (MR !8)

## 0.3.2 - 2026-11-22
- Fixed X (Twitter) download buttons so they continue appearing in X's redesigned web interface. (MR !7)

## 0.3.1 - 2026-11-08
- Updated downloaded media filenames to display post timestamps in your computer's local time zone with its UTC offset instead of UTC. (MR !6)

## 0.3.0 - 2026-11-07
- Added RedNote, Naver Blog, and Naver Entertain download support to Media Downloader. (MR !5)
- Added an option to use dates written in post captions (YYMMDD format) as the file date on Instagram, Reddit, and X. (MR !5)
- Fixed photo and video date metadata so libraries like Immich display the correct capture time. (MR !5)

## 0.2.3 - 2026-11-05
- Added an automated browser smoke-test runner to verify Media Downloader across supported sites. (MR !4)

## 0.2.2 - 2026-10-30
- Fixed Instagram story downloads and profile picture downloads after an Instagram site update. (MR !3)

## 0.2.1 - 2026-10-27
- Fixed Reddit download errors caused by blocked post lookups, standardized extension folder names, and improved extension health checks. (MR !2)

## 0.2.0 - 2026-10-26
- Added the Passman Chrome extension for click-to-fill login autofill with a self-hosted Passman vault, plus automated repository checks. (MR !1)

## 0.1.0 - 2026-10-25
- Initial collection with the Download Organizer and Media Downloader Chrome extensions (Instagram, YouTube, X, Reddit, and Brave support).
