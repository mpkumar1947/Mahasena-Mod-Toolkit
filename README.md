# 🛡️ Mahasena Mod Toolkit

**An all-in-one moderation toolkit for Reddit communities, built on Devvit.**

Mahasena combines 5 powerful moderation features into a single installable app — saving moderators time, reducing repetitive clicks, and automating the most common moderation workflows.

> **Built for the [Reddit Mod Tools Hackathon 2026](https://mod-tools-migration.devpost.com/)**
> Category: Best New Mod Tool

---

## ✨ Features

### ⚡ Quick Action Combos
**One click instead of four.** Remove + Lock + Comment in a single action.

- **3 one-click presets** — Rule Violation, Spam, Off-Topic (instantly execute the full combo)
- **Reason Library dropdown** — Choose from your saved reasons in a dropdown, or type a custom one-off reason
- **Unlimited saved reasons** — Manage your full list of removal reasons in Settings (one per line). Ships with 5 defaults, scale to as many as your team needs
- **Flexible action combos** — Choose Remove+Lock+Comment, Remove+Comment, or Lock+Comment per action

All reasons are managed via the Settings menu and stored in Redis per-subreddit.

### 🚨 Auto-Report Watchdog
**Automatic escalation for reported content.** When a post or comment receives N+ reports, the Watchdog automatically:

1. Removes and/or locks the content (configurable)
2. Sends a **Mod Discussion notification** with details
3. Logs the action for the Mod Activity Log

Thresholds and actions are fully configurable. Includes a Redis-based latch to prevent duplicate actions on the same item.

### 📋 New User Gatekeeper
**Catch spam before it spreads.** Automatically evaluates new posts against account age and karma thresholds.

When a post fails the check, the Gatekeeper:
- Posts a **distinguished, stickied warning comment** on the post
- Optionally **reports the post** to the mod queue for review
- Logs the action with detailed reason (which threshold was violated)

Fully configurable: min account age (days), min karma, and the action type (comment only, report only, or both).

### 📊 Mod Activity Log (Custom Post Dashboard)
**A real-time moderation dashboard, pinned right in your subreddit.** Every mod action — manual or automated — is recorded and displayed in an interactive custom post.

- **Interactive Custom Post** — A dark-themed, scrollable table embedded directly in a pinned Reddit post
- **Time range filters** — Toggle between Last 24h / Last 7d / All (30d) with one click
- **Live refresh** — Hit the refresh button to see the latest actions
- **Mod-only access** — Server-side permission check ensures only moderators can view the log
- **Auto-pinned** — Created once and pinned; clicking the menu item again opens the same post
- **Auto-cleanup** — Entries older than 30 days are automatically pruned from Redis

### 🧹 Comment Mop (Enhanced)
**Bulk remove or lock entire comment threads — with a safety net.**

- **🔍 Dry-run preview mode** — See exactly how many comments would be affected and which authors wrote them, *before* committing to any action
- **Per-author breakdown** — The preview shows `u/alice: 5, u/bob: 3` so you know who's involved
- **Thread-level or post-level** — Mop a single comment's replies, or all comments on an entire post
- **Skip distinguished comments** — Preserve mod comments while cleaning everything else
- **Redis audit logging** — Every mop action is recorded with timestamp, mod name, and count for accountability

---

## 🔧 Configuration

All features are configurable via a single **Settings form** accessible from the subreddit's 3-dot menu:

| Setting | Default | Description |
|---------|---------|-------------|
| Removal Reason Library | 5 presets | One per line — unlimited custom reasons for the Quick Action dropdown |
| Watchdog Enabled | ✅ On | Toggle the auto-report watchdog |
| Post Report Threshold | 3 | Auto-action after this many reports on a post |
| Comment Report Threshold | 3 | Auto-action after this many reports on a comment |
| Gatekeeper Enabled | ✅ On | Toggle the new user gatekeeper |
| Min Account Age | 7 days | Posts from accounts newer than this trigger the gatekeeper |
| Min Karma | 10 | Posts from accounts with less karma trigger the gatekeeper |

---

## 🚀 Installation

1. Install the app from the [Reddit Developer Portal](https://developers.reddit.com)
2. Go to your subreddit → 3-dot menu → **🔧 Mahasena Settings**
3. Configure thresholds to match your community's needs
4. That's it — the app is now actively protecting your subreddit

---

## 🏗️ Architecture

```
src/
├── core/
│   ├── settings.ts       # Redis-backed per-subreddit settings
│   ├── quick-actions.ts   # Combo mod action execution
│   ├── watchdog.ts        # Report threshold monitoring
│   ├── gatekeeper.ts      # New user account evaluation
│   ├── mod-log.ts         # Activity recording & querying
│   └── nuke.ts            # Bulk comment removal (mop)
├── routes/
│   ├── menu.ts            # Menu item handlers (9 items)
│   ├── forms.ts           # Form submission handlers
│   ├── triggers.ts        # Event trigger handlers
│   └── api.ts             # API routes
└── index.ts               # App entry point & route wiring
```

**Triggers used:**
- `onPostReport` / `onCommentReport` → Watchdog
- `onPostSubmit` → Gatekeeper
- `onModAction` → Mod Activity Log
- `onAppInstall` → Welcome message

---

## 🎯 Target Communities

This toolkit is designed for communities that deal with:

- **Spam from new/throwaway accounts** (e.g., r/internshipsIndia — hiring spam)
- **High-volume moderation during events** (e.g., r/IITK — fest periods, course registration)
- **Repetitive moderation workflows** (any subreddit where mods remove+lock+comment multiple times daily)

---

## 👤 Team

- **u/hashtag_99** — Solo developer

---

## 📄 License

MIT

---

## 🙏 Acknowledgments

- Built with [Devvit](https://developers.reddit.com) by Reddit
- Starter template: [Mop (Nuke Comments)](https://developers.reddit.com/docs/examples/template-library)
