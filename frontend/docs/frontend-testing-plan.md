# Frontend Testing Plan

How we test the frontend, where we fall short today, and what to add, in
order. Phase A runs **before** the Redux migration
(`frontend-redesign-plan.md` → Phase 4) and exists to give that refactor a
safety net. Phase B items are deferred and tracked as cards in
`BACKLOG.md` → Testing Gaps.

## Strategy

We follow the **Testing Trophy** rather than the classic pyramid: most
frontend bugs come from how components work together and how data flows
between them, not from one function computing the wrong value.

| Layer | What it checks | Our tools |
|---|---|---|
| Static | Typos, type errors, risky patterns | TypeScript, ESLint |
| Unit | Pure logic with no UI | Jest |
| **Integration / component** (largest) | Render components, act like a user, fake the network | Jest + React Testing Library + user-event + MSW |
| End-to-end | Real browser, real frontend and backend, a whole user journey | Playwright (Phase B) |

Rules:

- **Test behavior, not implementation.** Assert what the user sees and which
  HTTP requests go out. Never assert that an internal function was called.
  Tests written this way survive refactors, including the Redux migration.
- **Mock at the network, not at modules.** Use MSW handlers for `/api/*`,
  not `jest.mock('@/lib/...')`. The data layer underneath (hand-written
  fetch today, RTK Query later) can change without touching the test.
- **Render through one shared helper.** Every component test renders via
  `tests/utils/renderWithProviders`. When Redux arrives, only this helper
  gains a `<Provider store={makeStore()}>`. A fresh store per test keeps
  one test's cache out of the next.
- **Prefer component tests over hook tests** for code that is about to be
  replaced. A hook test dies with the hook.

Not worth doing:

- Tests for purely presentational components (`Button`, `Card`, badges,
  `HeroGlow`).
- Snapshot tests. They fail on every visual tweak and get updated without
  being read.
- Chasing a coverage percentage. `npm run test:coverage` is a reference,
  not a target.

## Where We Stand (2026-12)

| Area | State |
|---|---|
| Static checks | ✅ `tsc --noEmit` and ESLint pass, but nothing enforces them |
| Unit tests | ✅ Good for pure logic: `screeningsUrlState`, pagination, `formatDate`, `displayText`, `topRated` |
| Component tests | ⚠️ 13 files, but most mock `@/lib/*` modules, so they break under refactor even when behavior is unchanged |
| Network mocking | ❌ No MSW |
| Untested high-value code | ❌ `ScreeningsPageClient` (371 lines), `/watchlist` page (194 lines), `SignInDropdown`, `CreateAccountModal` |
| E2E | ❌ None |
| CI | ❌ **No workflow runs any test, type check or lint, frontend or backend** |

The CI gap matters most. Tests that nobody runs automatically rot: while
merging master into smart-search (2026-12), `FilmShowtimes.test.jsx` was
found asserting "No link" while the component renders "No ticket link". That
failure was already on master and nobody noticed.

## Phase A — Before the Redux Migration

Done when everything below passes locally and in CI, except the one
expected-failure test in A2.

- [x] **A1. Run checks in CI** (first: cheapest step, and it protects
  every later step). Done 2026-12-14: `.github/workflows/test.yml`. A
  clean-checkout dry run (no `.env` files) found two more things:
  `prisma.config.ts` makes `prisma generate` fail without `DATABASE_URL`,
  so the backend job sets a dummy value; and `FilmHero.test.jsx` had been
  failing on master since the breadcrumbs change, now fixed. Still to do:
  confirm the first run on GitHub.
  - Prerequisite: `npm run lint` exited with 1 error. `jest.config.js`
    was the only CommonJS config in `frontend/` (`require()`, forbidden
    by the TypeScript lint rules). Converted it to `jest.config.mjs` to
    match `eslint.config.mjs` / `postcss.config.mjs`, so no lint exception
    is needed. Also added `coverage/**` to the ESLint ignores: it is
    generated output (already gitignored), like `.next/`. The remaining
    warnings do not fail lint and can stay.
  - New `.github/workflows/test.yml` on pull requests and pushes to
    `master`, Node 24 (matches local): frontend `tsc --noEmit`,
    `npm run lint`, `npm test`; backend `npm test`. No secrets or database
    needed: backend tests mock Prisma and set their own JWT secrets.
    Backend `npm ci` runs `prisma generate` (postinstall), which needs no
    database connection. Confirm on the first run.
  - Review the workflow with the user before adding it.
- [ ] **A2. Test infrastructure**
  - Probed 2026-12: the Jest jsdom environment has **no** `fetch`,
    `Request`, `Response`, `TextEncoder`, streams or `BroadcastChannel`.
    MSW v2 needs all of them, and the app calls **relative** URLs
    (`fetch('/api/cinemas')`), which Node's own `fetch`/`Request` reject.
  - Start with a short spike. It passes when both of these work in a test:
    1. a component's `fetch('/api/cinemas')` receives an MSW response;
    2. `new Request('/api/x')` does not throw (RTK Query's
       `fetchBaseQuery` builds one internally, so Phase 4 needs it).
    Try MSW's documented setup first (`jest-fixed-jsdom` environment plus
    `testEnvironmentOptions.customExportConditions: ['']`). Then check
    relative URLs. If they fail, use a `whatwg-fetch` polyfill plus Node
    globals in `setupFiles`. Watch for MSW's ESM-only dependencies needing
    `transformIgnorePatterns`. Write the chosen setup and why into this
    file.
  - Add `msw` as a dev dependency. Default handlers in
    `tests/msw/handlers.ts`: `/api/auth/me` (guest), `/api/auth/refresh`
    (401: `fetchWithAuth` calls it after any 401, so the guest flows need
    it), `/api/watchlist`, `/api/cinemas`, `/api/screenings/facets`. Server
    lifecycle in `jest.setup.js`: `listen({ onUnhandledRequest: 'error' })`
    before all, `resetHandlers` after each, `close` after all. Strict mode
    makes a missing handler fail loudly instead of hanging.
  - Add `tests/utils/renderWithProviders.tsx` that wraps in `AuthProvider`.
  - The existing suite must still pass. Some components may start
    reaching the network once `fetch` exists; give them handlers.
- [ ] **A3. Behavior tests for what the Redux migration touches**
  - `WatchlistButton`: add, remove (with confirm), server error rolls back,
    guest mode (`/api/watchlist/toggle` returns 401, refresh fails, the ID
    lands in localStorage). Rewrite the existing file in the MSW style.
  - Watchlist handlers are a small **in-memory fake server**: one set of
    saved IDs behind every watchlist endpoint (`GET /api/watchlist`,
    `POST /toggle`, `POST /` add, `DELETE /:id` remove, `POST /import`).
    Tests assert what the user sees (button label, list contents), not
    which endpoint was called. This way Phase 4 decision D1 (add/remove
    instead of toggle) needs no test changes. D2 (guest vs. signed in
    decided by `useAuth()`) changes one behavior on purpose: an expired
    session no longer writes to the guest list. Only that test changes, in
    4.3.
  - `/watchlist` page: guest list (localStorage IDs resolved via
    `/api/screenings/bulk`) and signed-in list; empty state; "include past"
    toggle.
  - Sign-in merges the guest watchlist into the account
    (`POST /api/watchlist/import`, then the guest list is cleared). Drive
    it through `useAuth().signIn` from a small test component. `useAuth()`
    stays unchanged through Phase 4, so this does not couple to internals.
  - Filters receive cinema and facet options from `/api/cinemas` and
    `/api/screenings/facets`.
  - **Shared watchlist state** (marked `test.failing`): render
    `FilmShowtimes` and `ScheduleTable` side by side, both containing the
    same screening. Both are real components that call `useWatchlist()`
    internally. Saving it in one should update the other. Fails today
    because each `useWatchlist()` call holds its own copy. Not
    user-visible on master (one list per page), but it becomes a real bug
    when smart-search lands (two lists on the homepage). After Redux step
    4.3 it starts passing, which makes `test.failing` report an error:
    that is the signal to flip it to a normal `test`. It serves as 4.3's
    acceptance test.
  - Leave `tests/hooks/useWatchlist.test.jsx` as is. It is replaced along
    with the hook in step 4.3.

## Phase B — Later

Tracked in `BACKLOG.md` → Testing Gaps:

- **TEST-2.** Playwright E2E for 3–5 critical journeys. Needs a separate
  test database first.
- **TEST-3.** Component tests for the sign-in and register forms and for
  `ScreeningsPageClient`.
- Migrate old module-mocking tests to MSW opportunistically: whenever a
  file is touched for other reasons, not as a dedicated project.
