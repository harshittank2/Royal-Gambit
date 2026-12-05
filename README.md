## Version 1.0.0

- Delayed computer replies to create a premove window.
- Premove queue support for computer games and Pass & Play.
- Board color theme selector (Wood, Green, Blue, Purple, Slate).
- Piece appearance color options (Classic, Ivory, Contrast). Theme choices persist locally.
- Completed games can be sent directly to Review for automatic Stockfish analysis.

# Royal Gambit ♛

<p align="center"><img src="assets/royal-gambit-icon.png" width="220" alt="Royal Gambit king logo"></p>

A mobile-first chess training app built with **Expo, React Native, and chess.js**. Play against configurable opponents, practise openings, review PGN games with Stockfish, or play a friend offline on the same device.

> **Status:** Active development · Android APK builds are produced with GitHub Actions.

## ✨ New: Chess.com Connect

**Your Chess.com game history, now inside Royal Gambit.**

Connect with your Chess.com username and browse your publicly available games without leaving the app. Pick a game and send it directly to Royal Gambit's existing Stockfish Game Review.

- **Username-based connection:** enter a Chess.com username. No password, OAuth token or Chess.com login is requested.
- **Browse game archives:** explore available monthly archives, including older games.
- **Find the games you want:** filter by All, Rapid, Blitz, Bullet or Daily.
- **Game details at a glance:** see your opponent, ratings, date, time class, colour and result.
- **One-tap review:** open a game and load its PGN into Royal Gambit's full-game review flow.
- **Your connection is remembered:** the username is stored locally on your device and can be disconnected at any time.

> **API limitations:** Chess.com Connect uses Chess.com's public, read-only Published-Data API. It can only retrieve data Chess.com makes publicly available; it does not grant access to private games or account-only information. Chess.com may cache archive data, so the newest games might not appear immediately. This is a username-based public-data connection, not OAuth account authorization.

**Try it:** Open **Review → Chess.com Connect**, enter a username, choose a month, and tap **Review** on a game.

## Interface

Royal Gambit uses a premium forest-green, warm-ivory and muted-gold visual system, with a persistent bottom navigation and a training dashboard for quick access to play and review. The board, lessons and review workspace share the same visual language.

## Features

### ♟ Play
- Play against computer difficulty profiles, from beginner-friendly **Martin** to a high-strength **Magnus-style** preset.
- Bot Elo values are target difficulty estimates, not official ratings or claims to reproduce real players.
- **Pass & Play:** two people can play locally on one phone without an internet connection.
- Timed games with 1, 3, 5, 10, 15 and 30 minute presets, plus a custom time control.
- Fullscreen board view with player clocks.
- Legal move validation, check/checkmate and draw-state handling, undo and restart controls.

### 📚 Learn
- Move-by-move opening lessons and explanations.
- Includes the Italian Game, Ruy Lopez, Scotch Game, Queen's Gambit, King's Gambit, Evans Gambit, Danish Gambit, Smith–Morra Gambit, Sicilian Defence, French Defence, Caro–Kann Defence and London System.

### 🔎 Review
- **Chess.com Connect:** browse public games by username, month and time class, then import a selected game directly into review.
- Import a Chess.com game manually using a PGN file or pasted PGN text.
- Stockfish evaluates every position once, then rates each move as Brilliant, Great, Best, Excellent, Good, Book, Forced, Inaccuracy, Mistake, Miss or Blunder.
- Evaluation bar, advantage graph (tap to jump), board highlights with rating badges, and a green arrow showing the best move after mistakes.
- Step through with first/previous/next/last, auto-play, flip board, and jump between key moments.
- Per-player accuracy and a move-quality summary table. Accuracy uses a Lichess-style win-chance formula, so it is close to, but not identical to, Chess.com's score.
- Choose analysis depth (Quick / Standard / Deep) and engine mode; analysis can be stopped part-way and the moves analysed so far can still be reviewed.

### ♜ Stockfish
- Local Stockfish engine support for on-device analysis.
- Online Stockfish analysis as a fallback / selectable mode where available.
- Deeper analysis can use more CPU, battery and time.

## Android APK builds
- GitHub Actions builds a release APK on pushes to main and can be run manually from the Actions tab.
- Download the **Royal-Gambit-APK** artifact from a successful workflow run.

## Tech stack
- Expo SDK 53, React Native 0.79, React 19 and JavaScript
- chess.js for chess rules and move validation
- dawikk-stockfish for the bundled native Stockfish engine
- AsyncStorage for local app persistence
- Expo Document Picker / File System for PGN import
- GitHub Actions for Android APK builds

## Run locally
You need Node.js 20 or newer and the Android / Expo development tools appropriate for your environment.

Clone https://github.com/harshittank2/Ai-chess-coach, run npm install, then npx expo start.

For a native Android development build, generate the Android project and build it with the Android SDK / Gradle toolchain. The repository's GitHub Actions workflow is the easiest way to produce an installable release APK.

## Project notes
- This is an independent chess-training project and is **not affiliated with Chess.com**.
- Chess.com Connect uses only Chess.com's public, read-only API and is not an official Chess.com integration or endorsement.
- The Magnus-style and Martin profiles are app difficulty presets, not official bots or endorsements by those players.
- Stockfish is free software licensed under **GPL-3.0**. Anyone redistributing builds should review the upstream Stockfish licence and source-distribution requirements.
- This project is under active development. Features, engine availability and UI may change between builds.

## Feedback
Found a bug or have a feature idea? Open an issue with your device model, Android version, app version / build number, reproduction steps, and relevant screenshots or logs (with personal information removed).
## Feedback & Contact

Have a bug report, feature request, or suggestion? We'd love to hear from you.

- **Email:** [harshittank2@gmail.com](mailto:harshittank2@gmail.com)
- **GitHub Issues:** https://github.com/harshittank2/Royal-Gambit/issues

When reporting a bug, include your device model, Android version, app version, steps to reproduce, and screenshots or logs with personal information removed.
