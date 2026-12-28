# Frontend Redesign Plan

Status: Phases 1–3 and 3b done · Phase 4 next · created 2026-11-08, updated 2026-12-26
Scope: `frontend/` (Next.js 15 App Router, React 19, Tailwind v4)
Design references: `frontend/docs/design-refs/*.html`

This plan has four phases. Phases 1–3 (plus 3b, the film page) covered visuals and mobile and are done. Phase 4 is the state layer (Redux Toolkit + RTK Query). Each phase ships on its own.

---

## Baseline (2026-11-08, before the redesign)

A snapshot of the problems the plan started from, kept for history. Most of it is fixed: see each phase below. Some files named here no longer exist (e.g. `ResultsTable.tsx`, replaced by `ScreeningList.tsx`), and the line numbers are stale. For the current state of the state layer, see Phase 4.

### Visual
- **Fonts are inconsistent.** Five font families are loaded, each inside individual modules:
  - Geist (`app/layout.tsx:8-16`)
  - Arial — `globals.css:93` sets `body` to it, which overrides Geist
  - Noto Sans, loaded separately in 7 files
  - Hanken Grotesk / Archivo (`ScreeningsFilterPanel.tsx`, `FilmListView.tsx`)
- **Tokens exist but are often bypassed.** `globals.css:3-88` defines them, but many places hard-code values instead:
  - `#F5C518` in `ResultsTable.tsx:227`
  - `bg-[#1a1a1a]` in `SignInDropdown.tsx:58`
  - `slate-*` / `gray-*` classes
  - pixel font sizes such as `text-[14px]`
- **No dark mode.**
- **Large radii** (up to 12px) and a generic SaaS look, while the references lean on editorial typography.

### Responsive
- **The Showtimes table (`ResultsTable.tsx`) has no mobile layout.**
  - It is a 5-column table, and the Watchlist column has `min-w-[164px]`.
  - It scrolls sideways inside `overflow-x-auto` (`ScreeningsPageClient.tsx:304`).
- **Nav bar:** the outer container has no horizontal padding, and `NavBar.tsx:111` uses `-mx-4`. This can cause sideways scrolling.
- **Sign-in panel:** `SignInDropdown.tsx:56` uses `fixed top-[140px]`. If the header wraps on mobile, the panel is misplaced.
- **Table-view filters** are fully expanded above the results on mobile. Film view already has a bottom sheet.
- **Tap targets below 44px:**
  - expand button 28px
  - Watchlist button ~30px
  - checkboxes 14px
  - sheet close button 32px
- **Hard-coded header-height assumptions:** `scroll-mt-28`, `md:top-30`, `scrollMarginTop: '7rem'`.
- **Good example to follow:** `app/watchlist/page.tsx` already shows a table at `md+` and a stacked list below `md`.

### State
- **Filters, sort, page and view live in the URL** (`useScreeningsUI`, `screeningsUrlState.ts`), and the server renders from it. **Keep this.**
- **Auth state is checked separately in 3 places:** `NavBar.tsx:17-34`, `watchlist/page.tsx:68`, `profile/page.tsx:20`. Logging in from the nav bar does not update a page that is already open.
- **Watchlist has multiple sources of truth:**
  - the `useWatchlist` hook
  - each `WatchlistButton`'s own `saved` state
  - the `/watchlist` page's own separate state
- **Cinema and facet data** are fetched by hand with `useEffect` (`ScreeningsPageClient.tsx:187-231`) and are not cached.
- **`swr` is installed but unused.**
- **Bug:** `Filters.tsx`'s `useEffect([ui])` runs on every parent render, because `ui` is a new object each time. This can wipe filter edits the user has not yet applied.
- **Duplicated search debounce:** the 350ms debounce exists in both `Filters.tsx:69` and `ScreeningsFilterPanel.tsx:54-75`.

---

## Phase 1 — Design Tokens, Fonts (light theme) ✅

Decisions: accent = apricot `#F2A65A` (salmon `#e98f76` was dropped — too close to Claude clay `#D97757`); light theme only for now (dark mode deferred, see below).

- [x] Archivo (`wdth` axis) + Hanken Grotesk loaded once in `app/layout.tsx` via `next/font` (`--font-archivo` / `--font-hanken`); all per-module Noto/Archivo/Hanken loading removed; Arial override removed.
- [x] Tokens rewritten in `globals.css` (ink on white, `--rule`, small radii 2–4px). New tokens: `accent-ink` (text on salmon fills), `accent-strong` (salmon-family text on white — salmon itself fails contrast as text), `rule`, `imdb`, `rt`.
- [x] Typography: `font-display` utility (Archivo, `font-stretch: 112%`); `h1`/`h2` use it by default. Hero headline uses `clamp(36px, 6.1vw, 72px)`, uppercase.
- [x] Hard-coded colours replaced: `#F5C518`→`bg-imdb`, `#FA320A`→`bg-rt`, `#1a1a1a`→`bg-hero-bg`, `gray-*`/`slate-*`/`amber-*` → tokens or `white/x`.
- [x] Nav bar: shadow removed, black hairline rule. `app/page.tsx.backup` removed.
- [x] Pixel font sizes (`text-[14px]` etc.) → type scale. Done in Phase 3 for Showtimes + watchlist lists: `@theme` tokens `text-micro` 10 / `text-label` 11 / `text-meta` 13 / `text-time` 17, plus built-in `text-sm` 14 / `text-base` 16 / `text-xl` 20 (computed sizes verified unchanged). Film-view files (`FilmListView`, `ScreeningsFilterPanel`) still use `text-[Npx]` — left alone per the Phase 3 scope decision; convert when Film view is next touched.

### Deferred: dark mode (requirement recorded)
- Tokens are the only place colours live, so dark mode = redefining `:root` values under `@media (prefers-color-scheme: dark)` guarded by `:root:not([data-theme="light"])`, plus `:root[data-theme="dark"]`.
- Reference dark palette (FLC refs): bg `#101010`, ink `#f3f3f3`, ink-soft `#d8d8d8`, muted `#9a9a9a`, rule `#f3f3f3`, panel `#1a1a1a`; salmon accent unchanged, `accent-strong` must be re-picked for dark bg.
- Open question: follow system only, or also a manual toggle in the nav bar.
- Prerequisite: remaining `text-white` / `bg-white/10` in the hero and auth panels should become tokens first.

## Phase 2 — Mobile Fundamentals ✅

Verified at 375 / 768 / 1024 / 1280: `scrollWidth === innerWidth` (no sideways scroll) in both views.

- [x] NavBar: `px-4 md:px-6`; removed the `-mx-4` row that widened the page by 16px; row 1 never wraps (tagline hidden and "Create account" → "Join" below `sm`); nav pills ≥40px tall.
- [x] Sign-in panel: portaled to `<body>` (the header's `backdrop-filter` made it the containing block for `position: fixed`, which is why the panel used a magic `top-[140px]`); now a scrollable overlay. Close buttons 44px in both auth dialogs.
- [x] Search split out of the filter UIs into one shared `SearchBar` above both views (instant, debounced). Sidebar/sheet filters are Apply-only and no longer touch `q`. The duplicated 350ms debounce is gone (`components/screenings/SearchBar.tsx`, tests in `tests/components/SearchBar.test.jsx`).
- [x] Search and filters are independent at the state layer, not just visually: `useScreeningsUI` exposes one writer per owner — `setSearch` (only `q`, replace), `setFilters` (never `q`/`view`, push), `setView` — each with its own `useTransition`, so `pending.search` / `pending.filters` / `pending.view` never cross-talk (`pending.any` for page-level layout holding). The old catch-all `setUI` / shared `isPending` is gone.
- [x] Showtimes filters below `lg` (phones *and* tablets): "Filters (n)" button → bottom sheet (reuses `MobileFilterSheet`, now exported with an optional footer). Sheet closes on Apply/Reset. Sidebar only from `lg` (1024px) — at 768px it squeezed the table to ~430px.
- [x] Results column `min-w-0` so the table scrolls inside its card instead of widening the page.
- [x] Tap targets: cinema rows / radios ≥44px below `lg`, checkboxes 16px, Watchlist button ≥40px, view toggle ≥40px, film-view Filter button 44px, table expand button 40px.
- [x] `--header-h` published by NavBar (ResizeObserver) + `--scroll-offset`; replaced `scroll-mt-28`, `7rem`, `md:top-30`, `7.5rem` and the JS `TABLE_SCROLL_MARGIN = 112`.
- [x] Showtime hydration mismatch (12:30 vs 1:30 PM) — root cause was BC's permanent UTC-7 + stale tzdata in Node; fixed in all layers. See TROUBLESHOOTING.md → "Showtimes off by one hour".
- [ ] Moved to Phase 3: fixed poster sizes (`FilmListView.tsx`, `FilmHeader.tsx`) and the table details panel padding — both components are redesigned there anyway.

## Phase 3 — Cards and View Redesign

> **Scope decision (2026-11-08):** Film view's visuals stay as they are (it was built recently). Phase 3 focuses on **Showtimes**: mobile cards below `md`, restyled desktop table, the deferred poster/detail-panel sizing, and pixel font sizes → type scale. The Film-view items below are parked.


- [ ] **Film view (decide whether it becomes the default):** follow the reference `.film` layout.
  - poster on the left, 2:3
  - on the right: title (Archivo), director · year · runtime, genre tags
  - below: showtime pills ("venue + time"), each linking to tickets
  - one column on mobile; poster can be shrunk or placed above
- [x] **Showtimes view → adaptive list** (`components/screenings/ScreeningList.tsx`, replaces the deleted `ResultsTable.tsx`; tests in `tests/components/ScreeningList.test.jsx`):
  - One CSS-grid markup per screening: card below `md` (time column left; title, cinema, actions stacked right), aligned columns from `md` (When · Film · Cinema · Watchlist · chevron). No sideways scroll at 375 / 768 / 1280.
  - Information unchanged, row and expanded details alike.
  - Expand kept: click anywhere on the row/card (except links/buttons), the chevron on desktop or "Details ›" on mobile. Toggles carry `aria-expanded`/`aria-controls`.
  - Long titles and cinema names wrap inside their column (never truncated).
- [x] Watchlist page aligned with the homepage list. Its rows carry different data (status, IMDb score, "Get tickets", confirm-before-remove, no details), so it is its own `components/watchlist/WatchlistList.tsx` built from shared cells in `components/screenings/ScreeningRowParts.tsx` (`ScreeningWhen`, `FilmTitle`, `ListHeader`, `Chevron`, frame/row classes) — the same parts `ScreeningList` now uses. The old duplicated `<table>` + mobile `<ul>` (two copies of every row) is gone. Layout: card below `md`; at `md` four columns with the buttons on a second line (five columns squeezed titles to one word per line at 768px); one line from `lg`. Fixed-width actions column so the header row stays aligned. Page shell now matches the homepage (`max-w-[1400px]`, Archivo uppercase heading, saved-count line). Information unchanged except the "Saved Screenings" band, replaced by the column header row and count. Tests in `tests/components/WatchlistList.test.jsx`.
- [x] View toggle → underline tabs (`components/screenings/ViewTabs.tsx`): current view = ink text + apricot bar, other = muted; no filled block, so it never reads as a button next to the apricot "Add to Watchlist". Two filled variants were tried and rejected (ink fill: unclear which half is selected; apricot fill: looks like the action button). The bar slides between tabs (0.3s, `motion-reduce` → jump) and moves optimistically on click, before the view navigation commits. `role="group"` + `aria-pressed`. Tests in `tests/components/ViewTabs.test.jsx`.
- [x] Hero area: kept the original copy ("Vancouver's indie screenings, all in one place." + intro; user preferred it over the reference "Now Showing in Vancouver"). Title now 2 lines on md+ / natural wrap on phones (was 3 forced lines), shorter padding (~420px → ~320px at 1440). Background: `components/HeroGlow.tsx`, an inline-SVG abstract glow — deep teal + apricot blurred lights with grain on near-black (option "2b" of 8+3 explored). Teal is deliberately a second hue so the page isn't apricot-only. Follow-up idea: watchlist buttons outline until saved, to cut apricot further.
- [x] `prefers-reduced-motion` support (site-wide): slide-in panels (auth dropdown/modal, mobile filter sheet) fade instead; skeleton pulse stops; details chevron and view-tab bar jump instead of animating; poster hover zoom off. Colour/opacity transitions and the search spinner (only "working" signal) are kept. Central rules in `globals.css`, component-level via `motion-safe:` / `motion-reduce:`.

## Phase 3b — Film Detail Page (main landing page from search) ✅

Goal: answer "when and where can I see it" above the fold, and match the homepage style. Nothing that was shown before was removed.

- [x] `components/films/FilmHero.tsx` replaces `FilmHeader.tsx`.
  - Full-width hero on the homepage's `HeroGlow` backdrop. Per-film poster-colour extraction was considered and dropped as too complex for the gain.
  - Same facts as before: poster (with fallback), `<h1>` title, year / country / runtime / director, genre chips, rating badge, IMDb score + votes, RT score, IMDb profile link. The IMDb link is now secondary, no longer the apricot button.
  - New **Next screening** card: date · time · cinema, plus **Get tickets**, the page's only apricot action. It uses the `nextScreening` the page already computed; no new API.
- [x] `FilmShowtimes.tsx`:
  - Heading kept ("Upcoming screenings in Vancouver", for SEO). Summary line "N screenings · M cinemas".
  - Grouped by Vancouver day. Folds after ~8 rows without splitting a day; Show all / Show fewer toggle.
  - **Cinema filter** chips when there are 2+ cinemas. Client-side: `/api/films/:id` already returns up to 200 upcoming rows, so no new API was needed.
  - Rows show start – end time and runtime. On phones the end time moves under the start time and the buttons stack.
  - Tickets and Watchlist buttons are outline. `WatchlistButton` got a `variant="outline"`; the default `solid` is unchanged elsewhere.
- [x] Layout: Showtimes first. "About the film" (`FilmMeta`) sits beside the showtimes on `lg` and is sticky; it stacks below on phones. Black header bars → hairline-rule + small-caps labels, as on the homepage. "You may also like" got the same treatment.
- Measured on phones: showtimes now start at ~520px (was ~1080px). The Next screening card with Get tickets is in the first screen.
- [x] **Round 2 after review** (the first version was hard to read on desktop):
  - Showtimes now use the homepage list system:
    - `LIST_FRAME` card with a column header.
    - Grey day bands showing "N screenings".
    - Divided, hoverable rows; display-font times with "until … · N min".
  - About and You may also like headings match. About sits in the same ruled card.
  - **Buttons redesigned site-wide**, because a link and a toggle had been styled as the same thing in different sizes:
    - `TicketLink` ("Get tickets ↗", outbound link) and `WatchlistButton` ("+ Watchlist" / "✓ In watchlist", toggle) are both 8.5rem × 40px, so they pair up side by side or stacked.
    - Watchlist is ink outline until saved, then apricot. Apricot now means "yours", which also removes the column of apricot buttons on the homepage list.
    - The wording matches the nav's "My Watchlist"; "Save" was rejected as unclear. Tooltip and aria-label: "Add to watchlist" / "Remove from watchlist".
    - The `variant` prop is gone: one look everywhere (homepage, film page, watchlist page).
- [x] **Round 3** (user feedback):
  - Removed the WHEN / CINEMA header row: filter chips → day bands → rows reads clearly without it.
  - Per-screening end time ("until …") and runtime are no longer shown. Scraped end/runtime data isn't reliable enough and could mislead.
  - Cinema filter chips are flatter: 32px instead of 40px, same text size.
- [x] **Round 4**: lighter pair. `TicketLink` and `WatchlistButton` are now 7.25rem × 32px (was 8.5rem × 40px, felt heavy). Film-page rows use tighter padding: row height ~53px on desktop (was ~72), ~91px on phones (was ~120). Text size unchanged. The watchlist page's actions column narrowed to 15.5rem to match. Trade-off: 32px tap targets, below the 40–44px guideline, accepted for a lighter look.
- [x] **Round 5**: agenda layout. Each day is a row of the ruled card: a calendar block on the left (weekday / big day number / month, via the new `screeningDateParts`) with that day's screenings stacked on the right. The cinema name in each row is muted, so the time leads. The cinema filter is now a quiet text control on the heading line ("Cinema: **All** · …", with the same apricot underline as the homepage view tabs) instead of boxed chips inside the card: it's secondary, so it no longer competes with the showtimes.
- [x] **Round 6 (current)**: the agenda layout was rejected as not good-looking. For now the showtimes copy the homepage Showtimes row exactly:
  - Display-font time with the date under it, then the cinema, then `TicketLink` + `WatchlistButton`.
  - Divided rows in the ruled card, flat and soonest first. Folds after 8 rows.
  - Day grouping, header row and runtime are gone. The quiet text cinema filter stays.
  - On phones, the buttons sit side by side on their own line under time and cinema.
  - **Open:** find a better showtimes design for this page later; don't reuse the day-band or calendar-block versions (rounds 2 and 5) without a new idea.
- [x] **No column-header rows in any screening list** (homepage, watchlist page, film page). `ListHeader` was deleted. Tests assert the lists render no "When / Film / Cinema / Status" header. Don't add one back.
- [x] **Site intro bar for search visitors** (`components/SiteIntroBar.tsx`). This addresses the high bounce rate on the film page.
  - A small eyebrow line at the top of the dark film hero (it was first a separate grey band under the nav, which made the top feel fragmented), reusing the homepage headline: "Vancouver's indie screenings, all in one place. See what's on →", linking to `/`.
  - Shown only to visitors arriving from outside the site (external Referer, or none), until they dismiss it.
  - Decided server-side from the Referer and the `intro_dismissed` cookie, so there's no flash or layout shift. The page is already per-request.
  - The cookie name lives in `lib/siteIntro.ts`, not the client file: a server component importing a constant from a `'use client'` module gets a reference, not the string.
- Next bounce ideas, not done yet:
  - Track Get tickets / Watchlist clicks; check whether the Vercel plan supports custom events.
  - Clickable genre / cinema / "more on this date" links into homepage filters.
  - Breadcrumbs → BACKLOG SEO-14.
- Not added: awards. The free-text needs standardising first; see BACKLOG DP-9.
- Tests: `tests/components/FilmHero.test.jsx`, `tests/components/FilmShowtimes.test.jsx` (fold, day groups, filter, summary, end time).

## Phase 4 — State Layer (Redux Toolkit)

### Why Redux Toolkit (RTK), and Can We Handle It?

Our state needs fall into three groups:

| State | Where it lives now | Target |
|---|---|---|
| Filters, sort, page, view | URL | **Stays in the URL** (SEO, shareable links, server rendering). Not moved into Redux. |
| Auth (`me`) | ~~Fetched separately in 3 places~~ → one `AuthProvider` + `useAuth()` (2026-11-09, fixes sign-in/out needing a refresh; TROUBLESHOOTING.md) | Optionally back `AuthProvider` with RTK Query `me`; consumers keep `useAuth()` unchanged |
| Watchlist | Several independent copies: `useWatchlist()` is called separately in `ScreeningsPageClient`, `FilmShowtimes` and `ScheduleTable` (each holds its own `savedIds`); every `WatchlistButton` also keeps its own `saved`; the `/watchlist` page fetches its own list | One RTK Query cache shared by every component, with optimistic updates (UI changes first, then confirmed with the server) |
| Cinemas / facets | Hand-written `useEffect` in `ScreeningsPageClient` | RTK Query cache |
| Guest watchlist | localStorage | Slice + sync to localStorage |
| UI state (sheet open, theme) | Component-local | Mostly stays local. Global items (theme) can go in a slice. |

**Conclusion:** the work that actually helps here is server-state caching. RTK Query covers it fully, so we use **RTK + RTK Query** and **do not also use SWR** (uninstall it).

**On whether we can handle it:**
- With RTK, boilerplate is far lighter than classic Redux. `createSlice` / `createApi` cover nearly everything.
- The main difficulty is integrating with the Next App Router:
  - Create **one store per request** (`makeStore()`), and provide it from a client `StoreProvider` (`useRef`). Never use a module-level singleton, or data leaks between users on the server.
  - Only client components can use `useSelector` and hooks. Server components keep fetching data directly, as `app/page.tsx` does now.
  - Server-rendered `initialItems` stay as props and are not put into the store, which avoids hydration complexity.
- Expected scope is roughly 12–15 files: the store scaffolding (4–5 new files) plus every watchlist consumer (`WatchlistButton`, `ScreeningsPageClient`, `FilmShowtimes`, `ScheduleTable`, `WatchlistList`, the `/watchlist` page), `lib/auth.ts`, `lib/guestWatchlist.ts` and the test helper. Migrate in small steps; each step can ship and roll back on its own.

**Auth and JWT are not affected.** The backend keeps issuing `access_token` / `refresh_token` as httpOnly cookies, and tokens never go into the store. Login/register/logout and `useAuth()` keep their current API. The frontend only needs three things:
- RTK Query requests must keep the existing 401 → refresh → retry-once behavior (with the single-flight guard) that `fetchWithAuth` in `lib/auth.ts` provides. See 4.2.
- Logout must clear the cache, or the next user on the same browser could briefly see the previous user's watchlist.
- After sign-in merges the guest watchlist, the watchlist cache must refetch.

### Decisions (agreed 2026-12-26)

- **D1. Watchlist writes: explicit add/remove instead of toggle.** Decided. The backend already has `POST /api/watchlist` (add) and `DELETE /api/watchlist/:screeningId` (remove), and `lib/watchlist.ts` already has helpers for both, but nothing calls them. Today the button only calls `POST /api/watchlist/toggle`. With an optimistic shared cache, the client already knows the state it wants, so "set saved" is the right request: it is idempotent. A double click, a retry, or a second tab with a stale view cannot flip the result the wrong way, as toggle can. The alternative is to keep toggle and have the cache adopt the `saved` value the server returns. It's less change, but it keeps that flip risk.
- **D2. How `WatchlistButton` decides guest vs. signed in: from `useAuth()`.** Decided. Today it calls the API first and, on a 401, silently falls back to the guest list. This means a signed-in user whose session has expired (and whose refresh also failed) gets their save written to localStorage without being told. Proposed: guest → guest slice and localStorage, with no network call; signed in → the API; auth still loading → button disabled until the status is known; a 401 while signed in → ask `AuthProvider` to re-check (`refresh()`), which flips the UI to guest mode, tell the user their session expired, and don't write to the guest list. The industry norm: the UI branches on one central auth state, and a 401 is an exception (session expired) to surface, not a normal code path. This was previously deferred as "WatchlistButton 401 → AuthProvider re-check".

### Steps

**Before 4.1:** complete Phase A of `frontend-testing-plan.md` (CI, MSW, behavior tests for the code this phase touches). Those tests must pass before and after each step.

- [x] 4.0 Fix the `Filters.tsx` `useEffect([ui])` bug — now syncs by value on sidebar-owned fields only. See TROUBLESHOOTING.md → "Unapplied filter edits vanish". (Debounce merge moved to Phase 2 with the search-bar split.)
- [ ] 4.1 Store scaffolding. Add `@reduxjs/toolkit` and `react-redux`. Create:
  - `lib/store/store.ts` (`makeStore`, never a module-level store)
  - `lib/store/hooks.ts` (typed `useAppDispatch` / `useAppSelector`)
  - `app/StoreProvider.tsx` (client component, `useRef` so each page gets one store)
  - wrap the app in `layout.tsx`
  - `tests/utils/renderWithProviders` gains `<Provider store={makeStore()}>`. No test file changes.
- [ ] 4.2 API base. `lib/store/api.ts` with `createApi`, no endpoints yet:
  - a custom `baseQuery` that calls `fetchWithAuth`, so the 401 refresh logic is reused rather than rewritten (RTK's documented "re-authorization" pattern)
  - logout dispatches `api.util.resetApiState()`
- [ ] 4.3 Watchlist (the main step; implements D1 and D2):
  - endpoints: `getWatchlist`, plus add/remove per D1, with optimistic cache updates via `onQueryStarted` (roll back on failure). Also `getScreeningsByIds` (`POST /api/screenings/bulk`), which the `/watchlist` page uses to resolve guest IDs.
  - guest mode: a `guestWatchlist` slice persisted to localStorage, keeping the cross-tab sync the current hook has (the `storage` event)
  - `WatchlistButton` reads saved state from the cache or slice and drops its own `saved` state and its `initialSaved` / `onChange` props. Parents stop passing `savedIds` / `onSavedChange` down: `ScreeningsPageClient` → `ScreeningList`, `FilmShowtimes`, `ScheduleTable`, `WatchlistList`.
  - the `/watchlist` page reads from the same cache
  - guest merge: keep `mergeGuestAfterAuth` in `lib/auth.ts` (the one login/register actually call), delete the unused `mergeGuestToServer` in `lib/guestWatchlist.ts`, and invalidate the watchlist cache after the merge
  - delete `lib/hooks/useWatchlist.ts` and its hook test (`tests/hooks/useWatchlist.test.jsx`)
  - acceptance: the "shared watchlist state" test from the testing plan (currently `test.failing`) passes; flip it to a normal `test`
  - cross-branch: smart-search's `SmartSearchSection` also calls `useWatchlist()`. Whichever branch merges second updates it.
- [ ] 4.4 Cinemas and facets: `getCinemas` / `getFacets` endpoints. Remove the two hand-written `useEffect` fetches in `ScreeningsPageClient`. The server-side fetches (`getCinemasServerSide`, `getScreeningFacets` on the server) stay as they are.
- [ ] 4.5 Uninstall `swr` (installed, no longer imported anywhere). Add unit tests for the guest slice and for the endpoints' cache behavior.
- [ ] 4.6 (Optional) `getMe` endpoint behind `AuthProvider`, so consumers keep `useAuth()` unchanged. Low value: `AuthProvider` already fixed the "sign in/out needs a refresh" problem. Do it only if keeping `/me` in the same cache pays off.
- [ ] 4.7 (Optional) theme slice, used with the Phase 1 dark mode toggle.

**Fallback:** if RTK integration turns out too costly, keep `AuthProvider` as is and share the watchlist through one `WatchlistProvider` (Context), with the same optimistic logic hand-written. It fixes the duplicate-copies problem with less code, but leaves caching, retries and cache invalidation hand-written.

---

## Execution Order

1. Phases 1 → 2 → 3 (and 3b) — done.
2. Next: Phase A of `frontend-testing-plan.md`, then Phase 4 in step order (4.1 → 4.5; 4.6 and 4.7 optional).
3. Before each phase, create an OpenSpec change (`/opsx:propose`) to break the work into tasks.

## Open Decisions

- [x] Accent color — apricot `#F2A65A`
- [x] Phase 4 D1 (add/remove, not toggle) and D2 (guest decision from `useAuth()`) — agreed 2026-12-26, see Phase 4 → Decisions and TROUBLESHOOTING.md
- [ ] Whether Film view becomes the default homepage view
- [ ] Dark mode: deferred; toggle vs. system-only still open
