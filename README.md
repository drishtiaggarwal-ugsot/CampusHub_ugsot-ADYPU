# CampusHub · UGSOT ADYPU

A comprehensive campus tech club platform for events, student portfolios, developer discussions, mentorship, and career opportunities. Built with Next.js 16 (Turbopack, App Router), React 19, TypeScript, and Google Firebase (Cloud Firestore & Firebase Auth) with strict security rules using the **Bold pop** design system.

---

## Quickstart

Requires Node.js 20.9+:

```bash
cd CampusHub_ugsot-ADYPU
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### Verification Commands

```bash
npm run lint         # ESLint check (0 errors, 0 warnings)
npm run type-check   # TypeScript compiler check (0 errors)
npm run build        # Production Next.js build
```

---

## Application Features by Part

### Part 1: Events Finish, Attendance & Certificates
- **Attendance Tracking (Organizers only)**: Located at `/events/[eventId]/attendance`. Features live present/absent counters, instant attendance toggling, and an attendance CSV export (`/api/events/[eventId]/attendance/export`).
- **Verifiable Certificates**: Generated only for registrants marked *Present*. Bold pop printable layout (`/certificates/[id]`) with one-click browser print-to-PDF (`window.print()`).
- **Public Verification**: `/verify` page allows verifying authenticity by unique Certificate ID.
- **My Certificates**: Embedded directly in the user profile view.

### Part 2: Community (`/community`)
- **Three Core Tabs**: *Questions*, *Discussions*, and *Announcements* (announcements postable exclusively by organizers/admins).
- **Q&A with Accepted Answers**: Authors can accept answers (displayed first with an accepted badge).
- **Upvotes & Search**: Single-vote toggle per user, topic tag filtering (`Python`, `JavaScript`, `Java`, `C/C++`, `Web`, `AI/ML`, `DSA`, `Git`, `Other`), and full keyword search.
- **Moderation**: Self-deletion for authors, moderation deletion for organizers, and report post flag.

### Part 3: Project Showcase (`/projects` & `/projects/[id]`)
- **Project Publishing**: Title, short & long description, tech stack tags, live demo link, GitHub repo URL, cover image URL, and a "Looking for collaborators" toggle with needed roles.
- **GitHub Integration**: Fetches repository stars, forks, language, and last update via public GitHub REST API with a memory cache and graceful fallback.
- **Engagement**: Likes, comments (with author delete), bookmarking ("My Bookmarks" on `/profile`), and collaboration requests with owner approve/decline actions.

### Part 4: Mentorship & Code Reviews (`/mentorship`)
- **Mentor Directory & Application**: Students can apply with bio, skills, and availability slots. Organizers approve applicants.
- **Session Booking**: Book 1-on-1 sessions. Double-booking prevention enforced at the database level (`UNIQUE(mentor_id, date, slot)`).
- **Async Code Reviews**: Submit GitHub links or code snippets; mentors claim reviews and provide structured feedback.
- **Career Guidance**: Fast-track topic cards (Resume, Internships, Open Source, Mock Interviews) that pre-fill session requests.

### Part 5: Opportunities Board (`/opportunities`)
- **Categories**: *Internships*, *Open-source programs*, *Hackathons*, *Fellowships*, *Competitions*, *Research*.
- **Single Source of Truth for Hackathons**: Automatically pulls campus hackathons from the events catalog with direct registration links.
- **Deadlines & Closing Soon**: Displays "Closing Soon" badges for opportunities with deadlines within 7 days. Supports filtering expired deadlines.
- **Bookmarks & Admin Management**: Organizers can post, edit, and delete opportunities; students can bookmark.

### Part 6: Developer Activity Dashboard (`/profile` -> Dashboard Tab)
- **Live Metrics**: Projects posted, events attended vs registered, certificates earned, accepted community answers, completed mentorships, and streak counter.
- **GitHub Insights**: Pulls public repo counts, followers, and recent commits for the connected GitHub handle.
- **Native SVG / CSS Activity Chart**: Zero external charting libraries; renders responsive monthly contributions.
- **Skills Cloud**: Visual tags cloud of verified competencies.
- **Exportable Resume / Brag Sheet**: Clean printable layout triggered by "Export Resume / Brag Sheet (Print PDF)" with dedicated `@media print` formatting.
- **Strict Role Security**: Users can update their profile information and skills, but role changes from the client are rejected by database triggers.

### Part 7: Navigation & Responsive Design
- **Desktop Navigation**: *Home*, *Events*, *Projects*, *Community*, *Mentorship*, *Opportunities*, *Students*, plus avatar/sign-in button.
- **Mobile Navigation**: Bottom bar with 4 primary destinations (*Home*, *Events*, *Projects*, *Community*) plus an expanding *More* drawer to prevent navigation overflow.

---

## Firebase & Firestore Setup

CampusHub uses **Google Firebase** (Cloud Firestore and Firebase Authentication) for real-time data persistence, authentication, and security.

### Quick Setup

1. Configure your environment variables in `.env.local` (or run out-of-the-box using the embedded defaults for `campus-hub26`):
   ```bash
   cp .env.example .env.local
   ```
2. Seed initial Firestore collections and sample data:
   ```bash
   npm run seed:firestore
   ```
3. Deploy Firestore Security Rules:
   ```bash
   firebase deploy --only firestore:rules
   ```
   *(Or copy the rules from `firestore.rules` directly into the Firebase Console Rules tab).*

For comprehensive details on creating a Firebase project, setting up OAuth/Email auth, and Vercel environment deployment, see **[FIREBASE_SETUP.md](./FIREBASE_SETUP.md)**.

### Promoting an Organizer / Admin

- **Via Web UI**: Navigating to `/admin` as an admin provides an interactive user directory to promote/demote users between `student` and `admin`.
- **Via Firestore Console**: In the Firebase Console, go to **Firestore Database** -> `profiles` collection, locate your user document, and update `role` to `'organizer'` or `'admin'`.

---

## Architecture & Code Boundaries

All database calls are strictly isolated within `lib/db/`:
- `lib/db/events.ts`
- `lib/db/community.ts`
- `lib/db/projects.ts`
- `lib/db/mentorship.ts`
- `lib/db/opportunities.ts`
- `lib/db/dashboard.ts`
- `lib/db/noticeboard-events.ts`

Client configuration and session management are in `lib/firebase.ts` and `proxy.ts`. Client credentials use standard public Firebase web keys with backend authorization enforced via `firestore.rules`.

## Third-party notices

- Paper Shaders (`@paper-design/shaders-react` and `@paper-design/shaders`) version 0.0.82 is Copyright 2026 Paper and licensed under the Apache License, Version 2.0. The installed packages include the full license and attribution notice in their `LICENSE` and `NOTICE` files.

### Live Events sources

The Events tab also reads the [Brabble hackathon directory](https://brabble.ai/hackathons)
via its public RSS feed, cached for at least an hour. These listings show application
deadlines in IST. Calendar shows them as orange diamonds alongside blue event
counts. Filter by Events or Deadlines and select a day for online and in-person links.
Scheduled listings include Codeforces, [CTFtime](https://ctftime.org/) online competitions
and Pune meetups from 100xFounder. The 64-result feed reserves up to 16 places for
scheduled listings during deadline surges and does not cover every opportunity. See the provider's linked
listing for current details. No Gemini key is required for the RSS feed.
