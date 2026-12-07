# The Cinephile's Van: Vancouver Independent Cinema Explorer

https://www.cinephilesvan.com

## 1. Overview

**The Cinephile's Van** is a full-stack web application that aggregates screening information from independent cinemas across Vancouver. Users can browse upcoming screenings, view film details, and manage a personal watchlist.

The platform integrates:

- **Python + Playwright scrapers** to collect raw screening data.
- **Custom data-processing pipeline** for cleaning, normalization, and deduplication, supplemented by the ChatGPT API for ambiguous fields that cannot be fully resolved programmatically.
- **External film-metadata APIs** to enhance data consistency and enrich each film with additional details.
- **PostgreSQL schema** to model films, screenings, cinemas, and ingestion layers with clear relationships and strong referential integrity.
- **Node.js/Express backend** with REST APIs, JWT authentication, and Prisma ORM for structured database access.
- **Next.js/React frontend** implementing dynamic filters, sorting, pagination, and personalized watchlist management.
- **Responsive UI** built with Tailwind CSS.

## 2. Project Structure

```text
project-root/
│
├── backend/             # Node.js + Express API
│   ├── prisma/          # Prisma schema
│   └── src/             # Routes, controllers, services, models, middleware
│
├── data/                # Raw scraped data and cached responses
│
├── database/            # Data enrichment + ETL pipeline scripts
│   └── scripts/
│       ├── pipeline/      # Steps run_all.py actually runs (load, enrich, merge)
│       └── manual_fixes/  # Admin scripts meant to be run by hand only
│
├── docs/                # Feature notes shared by backend + frontend (e.g. related films)
│
├── frontend/            # Next.js client application
│   └── docs/            # Frontend-only feature notes, redesign plan, design references
│
├── openspec/            # OpenSpec capability specs + change proposals
│
├── presentation/        # Slide deck for project walkthroughs/demos
│
├── scrapers/            # Python + Playwright scraping scripts
│
├── BACKLOG.md           # Deferred work, organized by area
├── README.md            # This file
└── TROUBLESHOOTING.md   # Debugging stories spanning frontend/backend/pipeline
```

## 3. Backend Architecture (Key Files)

```text
backend/
├── src/
│   ├── routes/              # API endpoints
│   │   ├── auth.js
│   │   ├── cinemas.js
│   │   ├── films.js
│   │   ├── screenings.js
│   │   ├── user.js
│   │   └── watchlist.js
│   │
│   ├── controllers/
│   │   ├── authController.js
│   │   ├── filmsController.js
│   │   ├── screeningsController.js
│   │   ├── userController.js
│   │   └── watchlistController.js
│   │
│   ├── services/
│   │   ├── authService.js
│   │   ├── userService.js
│   │   └── watchlistService.js
│   │
│   ├── models/
│   │   ├── cinemas.js
│   │   ├── films.js
│   │   ├── screeningSelect.js  # Shared Prisma `select` shape for screening queries
│   │   ├── screenings.js
│   │   ├── user.js
│   │   └── watchlist.js
│   │
│   ├── middleware/
│   │   └── auth.js
│   │
│   ├── validators/
│   │   ├── authValidators.js
│   │   ├── filmsValidators.js
│   │   ├── screeningsValidators.js
│   │   ├── userValidators.js
│   │   └── watchlistValidators.js
│   │
│   ├── utils/
│   │   ├── errors.js
│   │   ├── jwt.js
│   │   ├── password.js
│   │   ├── posterUrl.js
│   │   ├── ratingThresholds.js
│   │   ├── time.js
│   │   ├── tokenHash.js
│   │   ├── validators.js
│   │   └── yearEras.js
│   │
│   ├── lib/
│   │   └── prismaClient.js  # Shared Prisma Client singleton
│   │
│   └── server.js
│
└── prisma/
    ├── schema.prisma        # Database schema
    └── seed.js
```

## 4. Frontend Architecture (Key Files)

```text
frontend/
├── app/                     # Next.js App Router (pages, routes, server actions)
│   ├── about/               # About page
│   ├── auth/                # Login + Register pages
│   ├── films/[id]/          # Film detail page (+ error/not-found states)
│   ├── profile/             # User profile page
│   ├── watchlist/           # Watchlist page
│   ├── whats-on/            # SEO hub pages (e.g. /whats-on/top-rated)
│   ├── favicon.ico, icon.svg
│   ├── globals.css          # Global styles
│   ├── layout.tsx           # Root layout (fonts, providers, navigation, analytics)
│   ├── page.tsx             # Homepage (screenings listing + filters)
│   └── sitemap.ts
│
├── components/              # Reusable UI components
│   ├── auth/                # Auth provider, modals/dropdowns
│   │   ├── AuthProvider.tsx
│   │   ├── CreateAccountModal.tsx
│   │   └── SignInDropdown.tsx
│   │
│   ├── films/               # Components for film detail pages
│   │   ├── FilmHero.tsx     # Poster + title block
│   │   ├── FilmMeta.tsx     # Metadata (cast, description, ...)
│   │   └── FilmShowtimes.tsx# Upcoming screenings list for a film
│   │
│   ├── screenings/          # Homepage screening list: Movies/Showtimes views,
│   │   │                    # filters, search, pagination (9 files)
│   │   ├── FilmListView.tsx
│   │   ├── Filters.tsx
│   │   ├── Pagination.tsx
│   │   ├── ScreeningDateInput.tsx
│   │   ├── ScreeningList.tsx
│   │   ├── ScreeningRowParts.tsx
│   │   ├── ScreeningsFilterPanel.tsx
│   │   ├── ScreeningsPageClient.tsx
│   │   ├── SearchBar.tsx
│   │   └── ViewTabs.tsx
│   │
│   ├── ui/                  # Low-level shared UI primitives
│   │   ├── Button.tsx
│   │   ├── Card.tsx
│   │   ├── ImdbBadge.tsx
│   │   ├── Input.tsx
│   │   ├── RatedBadge.tsx
│   │   ├── RtBadge.tsx
│   │   └── buttonStyles.ts
│   │
│   ├── watchlist/           # Watchlist-related UI
│   │   ├── WatchlistButton.tsx
│   │   └── WatchlistList.tsx
│   │
│   ├── whats-on/            # Poster grid/carousel for SEO hub pages
│   │   ├── FilmPosterCard.tsx
│   │   ├── PosterCarousel.tsx
│   │   └── PosterGrid.tsx
│   │
│   ├── Footer.tsx, NavBar.tsx, MustSeesMenu.tsx, HeroGlow.tsx, SiteIntroBar.tsx
│
├── docs/                    # Frontend-only feature notes, redesign plan,
│   │                        # design references (see BACKLOG.md ORG-16)
│   ├── feature-notes/
│   ├── design-refs/
│   ├── frontend-redesign-plan.md
│   └── seo-hub-pages.md
│
├── lib/                     # All non-React helpers in one shared location:
│   │                        # API/data fetchers, SEO structured data,
│   │                        # formatting, auth, watchlist logic, and hooks
│   │                        # (see BACKLOG.md ORG-6)
│   ├── hooks/
│   │   ├── screeningsUrlState.ts
│   │   ├── useScreeningsUI.ts
│   │   └── useWatchlist.ts
│   ├── auth.ts, cinemas.ts, constants.ts, displayText.ts
│   ├── films.ts, formatDate.ts, formatGenre.ts, guestWatchlist.ts
│   ├── pagination.ts, profile.ts, screenings.ts, siteIntro.ts
│   └── structuredData.tsx, topRated.ts, typeGuards.ts, watchlist.ts
│
├── public/                  # Static files (images, icons)
│
├── tests/
│
└── package.json
```

## 5. Data Model (Prisma)

### Core Models

- **app_user** — User accounts, authentication info, and related records.
- **cinema** — Cinema metadata such as name, website, and address.
- **film** — Film titles and enriched metadata (ratings, cast, external IDs).
- **person** — People associated with films (directors, writers, cast).
- **film_person** — Join table linking films and people with a role.
- **screening** — Final normalized showtimes linked to film + cinema.
- **watchlist_screening** — Records of screenings saved by users.
- **refresh_token** — Session storage and token rotation.

### Ingestion-related models

- **raw_import** — One row per scrape/fetch: JSON `payload` from a cinema `source`, plus timestamps; `rows_processed` can be updated as the pipeline progresses. Written during `load_json` (and similar paths).
- **stg_screening** — Staging area for processed screening data before merge to live.
- **ops_ingest_run** — Metadata for each ingestion pipeline run (counts, status, timing).
- **custom_event** — (Unused in app code) Reserved for user-scoped events (`event_name`, `event_data` JSON); no backend or frontend writes today.
- **user_schedule** — (Unused) Placeholder for potential schedule features.

### Enums

- **film_person_role** — `director`, `writer`, `cast`, `unknown`
- **watchlist_screening_status** — `planned`, `watched`
- **app_user_role** — `user`, `admin`
- **ops_ingest_run_status** — `running`, `success`, `error`

## 6. Backend API Overview

### Auth

- `POST /auth/register`
- `POST /auth/login`
- `POST /auth/refresh`
- `POST /auth/logout`
- `GET  /auth/me`

### Films & Cinemas

- `GET /cinemas`
- `GET /films/:id`

### Screenings

- `GET  /screenings` — filtering, sorting, pagination
- `POST /screenings/bulk` — used by guest watchlist

### Smart Search (not yet deployed)

- `GET /smart-search?q=...` — natural language search (structured or agentic path)

### User (Auth required)

- `GET    /user/me` — get user profile
- `PATCH  /user/me` — update profile
- `PATCH  /user/me/password` — change password
- `DELETE /user/me` — delete account

### Watchlist (Auth required)

- `GET    /watchlist`
- `POST   /watchlist`
- `DELETE /watchlist/:screeningId`
- `GET    /watchlist/status`
- `POST   /watchlist/toggle`
- `POST   /watchlist/import`

## 7. Smart Search (in development — not yet deployed)

A natural-language search system that lets users describe what they want to watch (mood, style, constraints) rather than requiring an exact title.

**Architecture:** Two-path routing via LLM classifier:

| Path | When | How |
|------|------|-----|
| **Structured SQL** | Query references a known entity or uses only objective filters (date/cinema/runtime) | Entity/constraint extraction → SQL lookup |
| **Agentic hybrid** | Query describes mood/vibe/style or subjective recommendation constraints | pgvector semantic recall + PostgreSQL full-text lexical recall → merge/dedupe → LLM verification + scoring |

Agentic retrieval uses film-level embeddings for semantic matching, joins screenings for availability/date/cinema/runtime filters, and keeps retrieval provenance (`vector`, `lexical`, `both`) for debugging and evaluation.

**Key components:**
- `queryRouter.js` — GPT-4o-mini classifier with circuit breaker (degrades to keyword ILIKE on repeated failure)
- `structuredSearch.js` — SQL entity lookup (person/film/cinema + screening join)
- `lexicalSearch.js` — PostgreSQL full-text recall over film title, normalized title, genre, and description
- `verificationService.js` — Batched LLM scoring of merged recall candidates (max 15 per call)
- `searchOrchestrator.js` — Coordinates routing, recall, filtering, and verification

**Tech:** PostgreSQL full-text search + GIN index, pgvector + HNSW index, OpenAI text-embedding-3-small (1536-dim), GPT-4o-mini / GPT-4o for routing, extraction, and verification.

**Branch:** `smart-search` | **Design doc:** `docs/smart-search-design.md` | **Frontend plan:** `docs/smart-search-frontend-plan.md` | **Test plan:** `docs/smart-search-test-plan.md`

---

## 8. Frontend Features

### Homepage

- Lists all upcoming screenings with key details, a source link, and relevant external references.
- Search by film title.
- Filter by cinema.
- Date or date-range filtering.
- Sorting by ratings, screening time, etc.
- Add-to-watchlist buttons.

### Film Detail Page

- Poster and additional info.
- List of all upcoming screenings for that film.
- Add-to-watchlist buttons.

### Watchlist Page

- Displays saved screenings.
- Shows status: Upcoming / Past / Inactive / Missing.
- “Get Tickets” external link.
- Remove with confirmation.
- Fully supports guest users + login migration.

### My Profile

- View email and membership date.
- Edit profile display name.
- Change password.
- Delete account.

### Other Pages

- Register / Login.
- About page describing the project.
