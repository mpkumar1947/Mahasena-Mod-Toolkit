# Mahasena Mod Toolkit — Reddit Mod Tools Hackathon

## Background

You're participating in the **Reddit Mod Tools and Migrated Apps Hackathon** (Apr 29 – May 27, 2026) with **$45,000** in prizes. The hackathon is looking for **new moderation tools** built on Reddit's Devvit platform. You've already initialized a Devvit app (`mahasena-mod-too`) with a basic "Mop comments" feature from the starter template.

> [!IMPORTANT]
> **Deadline**: May 27, 2026 at 6:00 PM Pacific Time (~May 28, 5:30 AM IST). You have **~12 days left**.

### Judging Criteria (equally weighted)
1. **Community Impact** — Does this tool save moderator time or improve community engagement?
2. **Polish** — Is it close to publishable and compliant with Devvit Rules?
3. **Reliable UX** — Easy to install, configure, and works reliably at scale
4. **Ecosystem Impact** — Does it bring net-new functionality to Devvit?

---

## What We'll Build: **Mahasena Mod Toolkit**

A **comprehensive, all-in-one moderation toolkit** that bundles multiple high-impact features into a single installable Devvit app. Moderators install ONE app and get a suite of tools that would otherwise require multiple bots. This gives us strong **ecosystem impact** (no single Devvit app does all of this today) and strong **community impact** (time savings across multiple workflows).

### Feature Set

#### Feature 1: 🧹 Comment Mop (Already exists — Polish it)
- **What**: Bulk remove/lock all comments under a post or comment thread
- **Enhancement**: Keep the existing code, add a confirmation count ("This will affect ~N comments"), and add an undo log via Redis

#### Feature 2: 🚨 Auto-Report Watchdog
- **What**: When a post/comment receives N+ reports, automatically take action (remove, lock, send modmail notification, or add a flair)
- **Why**: Moderators in large subreddits often miss time-sensitive reported content. This automates escalation.
- **How**: `onPostReport` / `onCommentReport` triggers → count reports in Redis → take configured action at threshold
- **Configuration**: Mod sets thresholds via a menu-driven settings form stored in Redis

#### Feature 3: 📋 New User Gatekeeper
- **What**: Auto-comment on posts by accounts younger than N days or with karma below a threshold, flagging them for mod review and optionally holding them for approval
- **Why**: Spam from new/low-karma accounts is the #1 moderation burden across Reddit
- **How**: `onPostSubmit` trigger → check account age/karma → auto-comment + optionally report the post
- **Configuration**: Adjustable account age and karma thresholds

#### Feature 4: 📊 Mod Activity Log / Dashboard
- **What**: A menu action on the subreddit level that generates a summary of recent mod actions — who approved/removed what, in the last 24h/7d
- **Why**: Mod teams need visibility into each other's activity for accountability and coordination
- **How**: `onModAction` trigger → log to Redis sorted sets → menu action to retrieve and display as a formatted comment or toast

#### Feature 5: 🏷️ Quick Flair & Action Combos  
- **What**: One-click menu actions that combine multiple steps: e.g., "Remove + Lock + Flair as Rule Violation + Comment reason"
- **Why**: Mods currently do 3-4 clicks per violation. This reduces it to 1.
- **How**: Menu items on posts → forms for selecting a reason → execute combo actions via Reddit API

---

## User Review Required

> [!NOTE]
> **Category**: ✅ Confirmed — **"Best New Mod Tool"** category. App was never created before the hackathon period.

> [!NOTE]
> **Build Order** (progressive — rigorous testing between each feature):
> 1. Quick Flair & Action Combos (Feature 5) — most "wow" factor for judges
> 2. Auto-Report Watchdog (Feature 2) — strongest automation story  
> 3. New User Gatekeeper (Feature 3) — solves a universal pain point
> 4. Comment Mop polish (Feature 1) — already working, just needs refinement
> 5. Mod Activity Log (Feature 4) — built last but NOT dropped

> [!NOTE]
> **Approach**: Build progressively, rigorously test each feature before moving to the next. No low-quality features.

## Resolved Questions

| Question | Answer |
|---|---|
| **Team** | Solo — Reddit username: **u/hashtag_99** |
| **All 5 features?** | ✅ Yes, build all 5 progressively |
| **Target communities** | **r/IITK** (student spam, fest outsiders, course reg chaos), **r/internshipsIndia** (hiring spam, poor moderation, identity concerns) |
| **Testing reports** | Will need a second Reddit account to test report triggers on the private test subreddit |
| **Comment Mop** | ✅ Confirmed — it's the existing template feature, we'll polish it in phase 4 |

---

## Proposed Changes

### Configuration & Permissions

#### [MODIFY] [devvit.json](file:///home/manem/mahasena-mod-too/devvit.json)
- Add Redis permission (`"redis": true`)
- Add triggers: `onPostSubmit`, `onPostReport`, `onCommentReport`, `onModAction`
- Add scheduler tasks for periodic cleanup
- Add new menu items for Quick Actions, Settings, and Mod Log
- Add new forms for settings configuration and action reason selection

---

### Core Modules

#### [MODIFY] [nuke.ts](file:///home/manem/mahasena-mod-too/src/core/nuke.ts)
- Add comment counting before execution (for confirmation UI)
- Add logging of mop actions to Redis for audit trail

#### [NEW] `src/core/watchdog.ts`
- Report counting logic using Redis sorted sets
- Threshold comparison and auto-action execution
- Actions: remove, lock, add flair, send modmail notification

#### [NEW] `src/core/gatekeeper.ts`  
- Account age/karma checking logic
- Auto-comment generation with configurable templates
- Optional auto-report for mod queue

#### [NEW] `src/core/quick-actions.ts`
- Combo action execution (remove + lock + flair + comment in one call)
- Predefined action templates (Rule Violation, Spam, Off-topic, etc.)

#### [NEW] `src/core/mod-log.ts`
- Mod action recording to Redis sorted sets (by timestamp)
- Query/summarize mod activity for a time range
- Format summary as readable text

#### [NEW] `src/core/settings.ts`
- Redis-backed settings storage (per-subreddit)
- Default values and validation
- Settings: report thresholds, account age limits, karma minimums, action templates

---

### Route Handlers

#### [MODIFY] [menu.ts](file:///home/manem/mahasena-mod-too/src/routes/menu.ts)
- Add menu handlers for Quick Actions, Settings, and Mod Log

#### [MODIFY] [forms.ts](file:///home/manem/mahasena-mod-too/src/routes/forms.ts)
- Add form submission handlers for settings and quick action reasons

#### [MODIFY] [triggers.ts](file:///home/manem/mahasena-mod-too/src/routes/triggers.ts)
- Add handlers for `onPostSubmit`, `onPostReport`, `onCommentReport`, `onModAction`

#### [MODIFY] [index.ts](file:///home/manem/mahasena-mod-too/src/index.ts)
- Wire up new routes (scheduler routes if needed)

---

## Architecture

```mermaid
graph TD
    A[Reddit Events] --> B{Triggers}
    B --> C[onPostSubmit → Gatekeeper]
    B --> D[onPostReport → Watchdog]
    B --> E[onCommentReport → Watchdog]
    B --> F[onModAction → Mod Log]
    
    G[Mod Menu Actions] --> H[Quick Actions]
    G --> I[Settings]
    G --> J[View Mod Log]
    G --> K[Mop Comments]
    
    L[(Redis Storage)]
    C --> L
    D --> L
    E --> L
    F --> L
    H --> L
    I --> L
    
    H --> M[Reddit API: remove/lock/flair/comment]
    K --> M
    C --> M
    D --> M
```

---

## Verification Plan

### Automated Tests
- `npm run type-check` — ensure TypeScript compiles
- `npm run lint` — ensure code quality  
- `npm run dev` — playtest on `r/mahasena_mod_too_dev`

### Manual Verification (using your playtest subreddit)
1. **Comment Mop**: Create posts with comments → mop them → verify removal
2. **Auto-Report Watchdog**: Configure threshold → report a post multiple times → verify auto-action
3. **New User Gatekeeper**: Submit post → verify auto-comment appears for low-karma/new accounts
4. **Quick Actions**: Use menu on a post → verify combined remove+lock+flair+comment
5. **Settings**: Open settings form → change thresholds → verify they persist
6. **Mod Log**: Perform mod actions → view log → verify actions are recorded

### Submission Checklist
- [ ] App listing on developers.reddit.com
- [ ] Demo video (< 1 minute)
- [ ] Text description of features
- [ ] Reddit usernames of participants
- [ ] 1-3 target communities listed
- [ ] Public test post in subreddit with < 200 members
