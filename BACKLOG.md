# Project Backlog

Ideas and known gaps across the project that were deliberately deferred. Not
urgent, not forgotten. Pick up whenever there is appetite.

Each area below keeps its own "Done" and "Still deferred" sections. Each
deferred item is its own numbered card, separated by a horizontal rule, and
follows a consistent format: Problem, Impact, Approach, and Priority.

## Data Pipeline

Scope: `database/scripts/`, `scrapers/`, `.github/workflows/pipeline.yml`.

### Done

#### Automate the pipeline with a scheduled GitHub Actions workflow

Shipped in `.github/workflows/pipeline.yml` and `scrapers/requirements.txt`.

- Cron runs every other day at 12:00 UTC, with a 0 to 60 minute jitter delay
  on scheduled runs.
- A manual `workflow_dispatch` trigger allows test runs from the Actions UI.
- Scrapers run first (`run_all_scrapers.py --continue-on-error`), then
  `database/scripts/run_all.py --stop-on-error`.
- Secrets are written into `database/.env` (`PROD_DATABASE_URL`,
  `TMDB_API_KEY`, `OMDB_API_KEY`, `OPENAI_API_KEY`).
- Logs are uploaded as a workflow artifact (`database/logs/`, 14 day
  retention).
- GitHub Actions already emails on workflow failure. This covers "the job
  ran and failed," not "the job never ran at all."

### Still deferred

---

#### DP-1. Add heartbeat monitoring for the pipeline schedule

**Problem:** GitHub Actions emails when a workflow run fails, but not when a
scheduled workflow stops running entirely, for example because of a bad cron
expression, a disabled workflow, or a billing issue. That failure mode
produces no email at all.

**Impact:** The pipeline could silently stop updating the site for days
before anyone notices. **Narrower than originally scoped**: GitHub already
sends a warning email before auto-disabling a scheduled workflow for 60
days of repo inactivity (confirmed firsthand — this has actually happened
on this repo), which was the most likely of the causes listed above for a
project under active development. The remaining uncovered causes (a bad
cron expression, someone manually disabling the workflow, a billing issue)
are real but lower-probability for a personal project with no billing
complexity.

**Approach:**
- Create a healthchecks.io check with a 2 day period and about 12 hours of
  grace time to cover jitter and long runs. Suggested name:
  `vancine data pipeline`.
- Add a repo secret `HEALTHCHECK_URL` set to the check's ping URL. Do not
  append `/start` or `/fail` to the secret itself.
- In `.github/workflows/pipeline.yml`, ping `.../start` at the beginning,
  the bare URL on success, and `.../fail` on failure.
- Map the secret to a job level `env` first if it needs to be used in an
  `if:` condition. Secrets cannot be referenced directly inside `if:`
  expressions.
- The free tier is enough for this project's scale.

**Priority:** Low, and arguably skippable now — the main risk this existed
for is already covered by GitHub's own inactivity warning.

---

#### DP-2. Make refresh_ratings.py default to a bounded limit

**Problem:** `refresh_ratings.py --limit` currently defaults to unbounded
(`None`).

**Impact:** This is a "safe default" design smell. An unbounded run should
be an explicit opt in choice, not the default behavior.

**Approach:** Change the default to a reasonable bounded number, and
require an explicit flag for an unbounded run.

**Priority:** Low.

---

#### DP-3. Build run scoped rollback tooling

**Problem:** `merge_staging_to_live.py` tags every `screening` row it writes
with `ops_ingest_run.id` through the `ingest_run_id` column. That could back
a "revert this specific run" script, but no such script exists yet. The
other per row commit steps, `omdb_api.py`, `resolve_imdb_id_url.py`,
`enrich_person_ids.py`, and `refresh_ratings.py`, have no run id tagging at
all.

**Impact:** If a bad run needs to be undone today, the only real options are
manual SQL, `edit_screenings_manual.py`, or a Render point in time restore.
The restore option undoes everything after a timestamp, not just the one
bad run.

**Approach:** Add run id tagging to the remaining per row commit steps,
then write a script that reverts every row written by a given
`ops_ingest_run.id`.

**Priority:** Medium.

---

#### DP-4. Add a log aggregation platform

**Problem:** Logs currently live only in `database/logs/` and in GitHub
Actions artifacts.

**Impact:** Not needed at this project's current scale.

**Approach:** If this becomes worth doing later, add a second
`logging.Handler` in `log_setup.py` next to the existing console and file
handlers. This keeps the change decoupled from wherever the pipeline
happens to run.

**Priority:** Low. Not needed yet.

---

#### DP-5. Run refresh_ratings.py on its own weekly schedule

**Problem:** `refresh_ratings.py` is not part of the main pipeline run.

**Impact:** This is intentional. Running it on every pipeline execution
would re-spend OMDb quota on films that are already enriched.

**Approach:** Add a separate scheduled workflow that runs
`refresh_ratings.py` on a weekly cadence.

**Priority:** Low. Optional.

---

#### DP-6. Strip director prefixes before searching TMDB by title

**Problem:** `resolve_imdb_id_url.py`'s fuzzy TMDB title search can miss
real, well known films when the scraped title has a director name baked
into it. For example, `John Woo's A Better Tomorrow` does not match TMDB's
plain title `A Better Tomorrow`.

**Impact:** This only affects the older fuzzy search fallback path, not the
newer known IMDb ID lookup described in DP-7. It was noticed while testing
that newer path.

**Approach:** Strip a leading `<Name>'s ` or `<Name>: ` pattern before
searching, similar to the existing `remove_parentheses` retry step.

**Priority:** Low.

---

#### DP-7. Extend scraped IMDb link support to Cinematheque and VIFF

**Problem:** `rio_scraper.py` now scrapes an `imdb_url` directly from the
venue's own movie pages, reading a sidebar block for director, runtime, and
year, plus a linked IMDb page. This replaced the old and unreliable
`h3.byline` text parsing. `load_json.py` seeds `film.imdb_id` from this
value, and `resolve_imdb_id_url.py` uses it to run an exact TMDB `/find`
lookup instead of a fuzzy title search.

**Impact:** Cinematheque and VIFF do not have this yet, so their films
still rely on the slower and less accurate fuzzy title search.

**Approach:** Check whether the Cinematheque and VIFF detail pages expose
similar sidebar information or structured data, and wire it through the
same way if they do.

**Priority:** Medium.

---

#### DP-8. Detect multi work events before trusting a scraped IMDb link

**Problem:** Rio sometimes uses a single detail page for a double feature or
another multi work event, but the page's sidebar and IMDb link describe
only one of the works shown. For example, `Greg Sestero Presents: Big Shark
& The Room` links only to The Room (`tt0368226`).

**Impact:** Treating that IMDb ID as the identity of the whole event caused
`merge_duplicate_films.py` to merge the entire event record into The Room.
Venue metadata cannot be trusted blindly here. The already merged Big Shark
and The Room record likely needs manual repair. A separate case involving
Backrooms is likely a valid single film normalization where presentation
details were lost, not a bad merge.

Checked how often this actually happens before deciding what to build:
scanned every distinct Rio title ever scraped (469 across all saved raw
JSON snapshots) for multi-work-looking patterns ("&", "+", "/", "double
feature", "presents"). 41 matched, but nearly all were false positives —
burlesque/variety shows, anniversary screenings, a title with two people's
names joined by "&" — ordinary single-event titles that happen to contain
those characters. Only one title both looked multi-work and had a scraped
`imdb_url` attached, and it's the same incident already described above
(in the current data that specific title no longer even has an `imdb_url`
captured). Likely a one-off so far, not a recurring pattern — lowering
priority accordingly, but still worth a cheap, well-targeted fix given how
quietly a bad merge like this corrupts data.

**Approach (revised):** The original idea here — reverse-look-up the
canonical title TMDB/IMDb returns for the scraped ID and compare it against
the scraped title — was dropped as not worth building: it needs an extra
API call per film and is itself a fuzzy text comparison prone to its own
false positives/negatives (subtitles, punctuation, translated titles).
Regex/keyword detection on the scraped title (e.g. for "&"/"presents") was
also tried against the real data above and rejected — the false-positive
rate made it useless.

Better fit: `load_json.py` already calls `ai_cleaning.py`'s
`ai_clean_title_and_tags` on every single scraped title before this would
ever run, to normalize it and extract screening tags — this is a judgment
call about what a title *means*, which is exactly what that existing AI
call is already doing, not a new API call. Extend its JSON schema with one
more field, e.g. `is_multi_work: boolean` (true when the title describes
more than one distinct film shown together — a double/triple feature, or a
film paired with a separate live show referencing another title — false
for a single film with an edition/Q&A/anniversary modifier). In
`load_json.py`, skip seeding `film.imdb_id` from a scraped `imdb_url` when
`is_multi_work` is true for that title, so the event just falls back to
the normal fuzzy title+year OMDb match instead of risking a wrong exact-ID
merge.

**Priority:** Medium (down from High) — still worth doing because a bad
merge like this corrupts data silently with nothing to catch it after the
fact, but the measured real-world frequency (one known occurrence across
469 titles) means it isn't urgent.

---

#### DP-9. Surface specific, named award highlights (e.g. "Won the Palme
d'Or"), not just win/nomination counts

**Problem:** The original version of this idea was to regex-parse
`film.awards` (OMDb's free-text summary, e.g. "Nominated for 1 Oscar. 5
wins & 2 nominations total") into structured win/nomination counts. That
was prototyped and validated against all 737 real non-null/non-"N/A"
`awards` strings in the DB with zero parse failures — technically it
works. But raw counts like "15 wins" or "nominated for 1 BAFTA" aren't
meaningful to a user browsing the site: they don't know what a BAFTA is,
and a bare count carries no sense of prestige or category. What's
actually wanted is a human-meaningful highlight — e.g. "Won the Palme
d'Or at Cannes" or "Won Best Picture" — the kind of thing that would
actually make someone pick a film. The regex approach is abandoned for
this reason, not for a parsing-difficulty reason.

**Impact:** The information a highlight like this needs (which specific
award, which category) does **not exist** in `film.awards` at all — OMDb's
field is only an aggregate summary (org name + counts), never category­
level detail. So this can't be extracted by parsing or re-reading existing
data with an LLM; it requires actually researching each film (AI world
knowledge and/or live web search) to find a real, specific, named award.
That makes this a different and larger kind of feature than "parse a
field we already have" — closer to a new enrichment pipeline with its own
accuracy/verification requirements. Still bounded by the same ~50%
coverage ceiling as before (films with no awards content are a dead end
either way), but now also bounded by whatever fraction of *those* actually
have a famous/nameable award to surface.

**Approach:** Not yet designed — open questions to resolve before
building anything:
- **Data source for ground truth.** A raw LLM web-search-and-answer
  per film risks hallucinating specific award/category claims, especially
  for lesser-known or recent titles — and a confidently wrong "Won Best
  Picture" badge is worse than no badge. A more structured source (e.g.
  Wikipedia's film infobox, which lists named awards/categories as
  structured data) may be safer to build on than freeform AI web search;
  needs real investigation before picking an approach, not an assumption.
- **Verification before display.** Whatever source is used, need some
  way to avoid shipping a wrong factual claim as a "highlight," since
  this is presented to users as fact, not a model guess.
- **Cost/when it runs.** Per-film research (whether LLM+search or a
  scrape) is heavier than a regex pass — needs a plan for one-off backfill
  vs. ongoing (new films added by the scrapers going forward), and some
  sense of per-film cost at ~1477+ films.
- **Display format** — still fully open (badge vs. detail-page text vs.
  something else), same as before.

**Priority:** Deferred — bigger and riskier than originally scoped, worth
a real design pass (starting with the data-source question) before any
implementation.

---

#### DP-10. Unify scraper logging with the rest of the pipeline, and correlate logs to a specific CI run

**Problem:** Two incompatible logging conventions exist in the same overall
pipeline. `database/scripts/` uses a real shared logger
(`log_setup.py`) with levels used meaningfully (checked: 81 `log.info`, 32
`log.warning`, 23 `log.error`, 4 `log.exception` calls across the codebase
— not a "dump everything at INFO" anti-pattern). `scrapers/` (`rio_scraper.py`,
`viff_scraper.py`, `cine_scraper.py`) instead uses bare `print()` with no
severity levels at all, including today's new "extraction rate looks
broken" warnings (see the Performance section's rio_scraper.py rewrite) —
those only ever reach a plain stdout line, never a structured log record.

Separately, `database/scripts/log_setup.py` names log files by calendar
date only (`pipeline_2026-07-31.log`), with nothing tying a file (or a
line within it) to the specific GitHub Actions run that produced it. The
pipeline has genuinely run more than once on the same calendar day before
(three manual runs on 2026-07-31 while debugging the Rio selector
breakage) — on a day like that, isolating one specific run's log lines
means eyeballing timestamps, not querying anything. `.github/workflows/pipeline.yml`
already generates `github.run_id` for artifact naming
(`pipeline-logs-${{ github.run_id }}`); nothing threads that same value
into the log content itself.

**Impact:** Neither gap is about scale — unlike structured (JSON) logs,
rotation, or a remote aggregation platform (already tracked in DP-4,
correctly deferred until the log volume justifies it), these two are just
inconsistency and a missing identifier, both cheap to close. Leaving them
means scraper failures debug differently than enrichment-step failures
(grep output vs. read a leveled log), and a multi-run day's logs can't be
cleanly split by run.

**Approach:**
- Give `scrapers/` its own small equivalent of `log_setup.py` (a cross-directory
  import from `database/scripts/` isn't clean — `scrapers/` and
  `database/scripts/` are separate Python environments with their own
  `requirements.txt`), and replace every `print()` in the three scrapers
  with `log.info`/`log.warning`/`log.error` as appropriate. The
  `extraction_health.py` check's warning should become a `log.warning`
  call, not a bare `print()`.
- Thread `github.run_id` (available as an env var the workflow can export,
  e.g. `GITHUB_RUN_ID`) into every log line — simplest approach is
  including it in the log format string so every record carries it, rather
  than a separate per-run file naming scheme (which would fight the
  existing "one file per day" layout `log_setup.py` already explains the
  reasoning for).
- Once both are in place, DP-4 (log aggregation) becomes meaningfully
  easier to pick up later: structured, run-correlated input is what an
  aggregation platform actually wants, rather than today's plain-text
  per-day files.

**Priority:** Low-Medium. Nothing is broken by either gap today, but both
are inexpensive relative to how often "which run was this" and "why did
this scraper fail" come up during debugging — a natural next step after
this session's work, not new infrastructure.

## Frontend Architecture

Scope: `frontend/` (Next.js app), core rendering and state design. This is
separate from the Frontend / SEO section below. Items here are structural
design problems, not individual SEO tasks, even though they were noticed
while working on SEO.

### Done

#### FE-1. Move screening filter state into the URL

Shipped per `frontend/docs/specs/url-driven-filters.md`. `useScreeningsUI`
(`frontend/lib/hooks/useScreeningsUI.ts`) now derives all filter state from
`searchParams` and writes it back with `router.push`/`router.replace`
instead of holding it as local React state, and `frontend/app/page.tsx` is
a Server Component that reads `searchParams` directly and renders any
filter combination server side, not just the default view.

- A filtered view now has its own bookmarkable, shareable, crawlable URL,
  and the browser's back/forward buttons step through filter changes.
- Discrete filter changes (cinema, sort, date) use `router.push`; the
  debounced search field uses `router.replace`, so rapid typing does not
  flood browser history.
- Removed the `initialItems`/skip-refetch workaround this item's problem
  statement anticipated SEO-3 would need — once filter state lived in the
  URL, `frontend/app/lib/screenings.ts`'s `getScreeningsServerSide` could
  just fetch directly from the Server Component for any filter/page
  combination, no client side data hook required.
- Along the way, fixed two scroll/layout regressions this refactor
  reintroduced from `TROUBLESHOOTING.md`'s "Homepage scroll jumps" story
  (see that doc's Act 5): missing `{ scroll: false }` on the new
  `setUI`-driven navigation, and a dropped effect that captured the result
  row height before a debounced search could shrink it out from under a
  scrolled down reader.
- Covered by unit tests (`frontend/tests/lib/screeningsUrlState.test.ts`,
  `frontend/tests/hooks/useScreeningsUI.test.ts`) and verified live in the
  browser: SSR of the default and filtered views, filter-apply-then-back,
  pagination, and the scroll-position edge cases above.

#### FE-2. Adopt Base UI (not shadcn) for interactive components (pilot: MustSeesMenu)

The nav bar's hover/click menu into `/whats-on/*` hub pages
(`frontend/components/MustSeesMenu.tsx`, see SEO-13) was originally
hand-rolled and was missing real keyboard navigation, focus management,
and the WAI-ARIA navigation-menu pattern — it also needed a manually
positioned portal to avoid being clipped by NavBar's `overflow-x-auto`
pill row, and a hand-timed "hover intent" delay to avoid closing itself
when the pointer crossed into the (now non-child, portaled) panel.

**Tried `npx shadcn@latest add navigation-menu` first, then backed that
part out.** shadcn generates a wrapper component styled with its own
default Tailwind classes and a separate visual language from this
project's existing hand-rolled components — adopting it would have mixed
"fix the interaction/accessibility gap" with "change the visual design,"
which are separate decisions (see the broader-adoption note below). It
also required an `init` step that collided with this project's own CSS
variable names and briefly broke things — full incident writeup in
`TROUBLESHOOTING.md`.

**What shipped instead:** `frontend/components/MustSeesMenu.tsx` imports
`@base-ui/react/navigation-menu` directly — the headless primitives
library shadcn's generated component was itself built on — and styles it
by hand with this project's own existing Tailwind tokens and component
conventions. This gets the interaction/accessibility fix with none of the
visual-language mismatch: verified live, Tab moves focus from the trigger
into the panel's links, Escape closes the panel and returns focus to the
trigger, and `keepMounted` on `NavigationMenu.Content` keeps the link in
the initial server rendered HTML (confirmed with `curl`) without a
hand-rolled duplicate-render workaround. `shadcn`,
`class-variance-authority`, `cn`, `lucide-react`, and `tw-animate-css`
(all shadcn-ecosystem-specific, not needed to use Base UI directly) were
installed during the aborted attempt and have been uninstalled;
`@base-ui/react` is the only new dependency that remains.

**Found and fixed three visual mismatches after the initial pass**,
caught by re-reviewing against the rest of the site rather than this
component in isolation:

- The trigger had an extra `rounded-btn` corner radius that "My
  Watchlist"/"About" (the other pills in the same row) don't have.
  Removed it to match them exactly (confirmed `0px` on both via
  `getComputedStyle`).
- The popup rendered in the wrong font (`Arial` instead of `Noto Sans`).
  `NavigationMenu.Portal` renders into `document.body`, outside
  `NavBar.tsx`'s `<header className={noto.className}>` wrapper, so the
  portaled content never inherited that font class — confirmed with
  `getComputedStyle` before and after. Fixed by re-instantiating the same
  `Noto_Sans(...)` call (this project's existing per-file convention, not
  a shared fonts module) and applying it directly to the portaled
  content. Worth remembering for any future portaled component: a portal
  escapes CSS inheritance from its DOM ancestors generally, not just
  `overflow`/clipping — anything the ancestor tree provides (fonts,
  CSS custom property scoping, etc.) needs to be reapplied explicitly.
- The popup's shadow (`shadow-lg`, a generic Tailwind preset) didn't match
  this codebase's other small anchored popover
  (`ScreeningDateInput.tsx`'s date picker, `shadow-[0_12px_28px_rgba(0,0,0,0.12)]`).
  Matched it exactly instead of inventing a new value.

**Scope of this item is deliberately narrow — one pilot component, no
visual changes anywhere else.** Whether to adopt Base UI (or shadcn, or
anything else) more broadly for `Button`/`Card`/`Input`/the sign-in modal,
as part of a real visual design pass, is a separate, larger, not-yet
-decided question. Revisit once this component has been live a while.

**Priority:** Done for the pilot. Broader adoption: unscheduled, pending
a decision on visual direction.

---

## Frontend / SEO

Scope: `frontend/` (Next.js app) and general site discoverability. See
`frontend/docs/seo-hub-pages.md` for the full requirements and design notes behind
the hub page items below (SEO-7, SEO-9, SEO-10; SEO-3 covered the
same "hub page" need for the homepage itself and is now done, above).

### Done

#### Rebuild screening structured data around ScreeningEvent

Shipped in `frontend/app/films/[id]/page.tsx`, with `cinema.website` plumbed
through `backend/src/models/films.js` and `frontend/app/lib/films.ts`.

- Switched the per showtime JSON-LD block from the generic `Event` type to
  schema.org's `ScreeningEvent` type, with a nested `workPresented` Movie
  object linking each showtime back to the film being shown. This matches
  how venues such as Rio Theatre mark up their own pages.
- Filled in the five fields Google Search Console flagged as missing:
  `organizer.url` (from `cinema.website`), `offers` (URL only, see item
  SEO-1 below), `image`, `description`, and `performer` (cast members, not
  the director).
- Added `Movie.actor` and `Movie.sameAs` (an IMDb link), using data the app
  already fetched but never used.
- Verified with Google's Rich Results Test. Zero errors, and the nested
  `workPresented`, `performer`, and `offers` fields all parsed correctly.

#### Make homepage pagination controls use real, numbered links

Shipped in `frontend/components/screenings/Pagination.tsx`, with a new
`total` count from `backend/src/models/screenings.js`'s `fetchScreenings`
(a `prisma.screening.count({ where })` alongside the existing `findMany`,
sharing the same filter clause) plumbed through
`backend/src/controllers/screeningsController.js` and
`frontend/app/lib/screenings.ts`'s `ScreeningsResponse`.

- Went further than the original problem statement: instead of just making
  "previous"/"next" real links, added actual page number links (with an
  ellipsis for long runs, via the pure `frontend/lib/pagination.ts`
  helper), now that a real page count is available.
- Every page link (numbers, previous, next) is a `next/link` `Link` with a
  real `href`, verified present in the server rendered HTML with `curl`
  (not only reachable after client side JS runs).
- A plain click still intercepts the link for the app's own scroll-to-table
  and transition-pending handling; a modified click (cmd/ctrl-click, middle
  click) is left alone so "open in new tab" and similar still work.
- Pagination is hidden entirely when there is only one page.

#### SEO-3. Server render the homepage now playing list

Shipped per `frontend/docs/specs/homepage-ssr.md`, on top of FE-1's Server Component
conversion of `frontend/app/page.tsx`.

- Added `generateMetadata`: falls through to the root layout's static
  title/description for the plain default view, and builds a dynamic
  title/description naming the active filter otherwise (a named cinema, via
  a new `getCinemasServerSide` in `frontend/app/lib/cinemas.ts`; a search
  term; a date/range; or a page number beyond 1).
- Added `ItemList` structured data for the current page's screening list
  (`NowPlayingStructuredData`), deduped by film, reusing the same fetch the
  page body already made. Each entry's `item` is a `Movie` (director, genre,
  rating, etc.), matching the fuller schema already on the film's own page,
  not a bare name/url pair.
- Added `noindex` (`shouldNoindex`) for a search term or a date/date-range
  filter, and skip emitting the structured data at all in that case (Google
  doesn't process structured data on a page it isn't indexing) — these
  aren't stable, searched-for pages the way a named-cinema filter is: `q`
  is arbitrary typed text, and a specific day's listing goes stale within
  24 hours. Matches Google's own guidance for internal search-results-style
  pages: `noindex` the page, but still `follow` its links to the real film
  pages.
- Found and fixed two canonical-URL bugs along the way, one specific to
  this page and one pre-existing and site-wide: Next.js's
  `alternates.canonical` in the Metadata API silently strips a URL's query
  string, so a per-filter canonical needed a manually rendered
  `<link rel="canonical">` tag instead (a supported Next.js pattern — it's
  still hoisted and deduped into `<head>`); separately, the root layout's
  static `alternates.canonical: SITE_URL` had been applying to every route
  without its own override, so `/about` and similar pages were pointing
  their canonical at the homepage. Removed that blanket default; a page
  with no canonical tag is a safe, neutral state.
- Confirmed the shared server side fetch already uses `cache: 'no-store'`,
  from the original FE-1 work.
- Verified with `curl` against a local dev server across the default view,
  a cinema filter, a search term, `page=2`, and an invalid date range.
  Google's Rich Results Test itself needs a public URL — still to run once
  deployed.

#### SEO-13. Add a Top Rated Screenings hub page

Shipped at `/whats-on/top-rated` (`frontend/app/whats-on/top-rated/page.tsx`).
This replaced SEO-7's tag based hub page as the new hub page direction —
see SEO-7 below for why tags turned out not to support one.

- Data investigation before building anything: checked the currently
  upcoming catalog (249 distinct films) for `imdb_rating >= 8.0` — 14
  qualify, 5 of which have a screening within the next 7 days. Real,
  usable numbers, unlike tags (see SEO-7) or "new release by year" (also
  considered; shelved — 71% of the current catalog is a 2025/2026 title,
  which doesn't discriminate anything, though this may just be VIFF
  festival season temporarily skewing that number; worth re-checking
  outside festival season).
- One page, not two: originally considered separate "this week" and "this
  month" pages, but the this-week list is always a strict subset of the
  this-month list (same ranking, tighter date cutoff) — as two separate
  indexable URLs, the "this week" page would carry zero content not also
  on the "this month" page. Combined into one page instead: `PosterCarousel`
  highlights the this-week subset, `PosterGrid` lists the full this-month
  set below it — both `frontend/components/whats-on/`, sharing one
  `FilmPosterCard`.
- Selection logic (`frontend/lib/topRated.ts`, `selectTopRated`) is pure
  and unit tested (`frontend/tests/lib/topRated.test.ts`): dedupes a film
  down to its soonest upcoming showtime, ranks by rating then title, caps
  at `TOP_RATED_MAX_FILMS` (20).
- The backend caps `limit` at 200
  (`backend/src/validators/screeningsValidators.js`), under this catalog's
  current ~500 total upcoming screenings, so the page fetches
  `sort=imdb&order=desc&limit=200` rather than trying to fetch
  "everything": sorting by rating first guarantees every screening
  belonging to a qualifying film lands within the cap regardless of
  catalog size, since only the relatively few high-rated films' rows need
  to fit.
- Added `poster_path` (as a derived `poster_url`, reusing
  `backend/src/models/films.js`'s TMDB image URL builder, now shared via
  `backend/src/utils/posterUrl.js`) to `/api/screenings`'s response — it
  had never been exposed there before, only on the film detail endpoint.
  Also improves the homepage's own `ItemList` structured data, which
  picked up `image` on every entry for free.
- Extracted the homepage's structured data builder into
  `frontend/app/lib/structuredData.tsx` so both pages share one `Movie` +
  `ItemList` schema instead of two copies drifting apart.
- Added to `frontend/app/sitemap.ts`, which also surfaced and fixed an
  unrelated, real bug — see SEO-5 above.

### Still deferred

---

#### SEO-1. Add real ticket price and availability to offers

**Problem:** The `offers` field in each ScreeningEvent currently carries
only a `url`, not `price` or `availability`.

**Impact:** This is deliberate. The site does not scrape real ticket price
or inventory per showtime. Venues such as Rio link out to a separate
ticketing domain, for example riotheatretickets.ca, that is not currently
captured. Fabricating these fields would produce inaccurate structured
data.

**Approach:** Add ticket URL and price scraping to the relevant scrapers,
then populate `offers.price` and `offers.availability` from real data.

**Priority:** Low. Blocked on new scraping work.

---

#### SEO-2. Add dedicated cinema landing pages

**Problem:** There is no page such as `/cinemas/[id]` for an individual
venue.

**Impact:** Searches like "Rio Theatre showtimes" have no dedicated page on
the site to rank for, even though the underlying data already exists:
`cinema.name`, `cinema.website`, `cinema.address`, and screenings
queryable by `cinema_id`.

**Approach:** Build a landing page per cinema using existing data, and mark
it up with schema.org's `MovieTheater` type, which is more specific than
the generic `Organization` type used today.

**Priority:** High. This is the biggest gap, and the data is already
available.

---

#### SEO-4. Link related films from each film detail page

**Problem:** Film detail pages do not link to related content, such as
other films by the same director, other films at the same cinema, or films
in a similar genre.

**Impact:** This limits internal linking, which search engines use to
understand topic relationships. It also limits on site engagement signals
such as pages per session and time on site.

**Approach:** Add a related films section to
`frontend/app/films/[id]/page.tsx`, ranked by director match, then genre,
then cinema, each ranked by soonest upcoming screening — not a general
recommendation engine; the catalog size (236 active films) doesn't
justify embeddings or collaborative filtering. Full data investigation,
design decisions, and task breakdown are in
`docs/feature-notes/related-films.md`.

**Priority:** Medium.

---

#### SEO-5. Expand sitemap coverage

**Problem:** `sitemap.ts` only includes films that currently have an
upcoming screening. Films with no upcoming screenings are left out.

**Fixed already, found while adding the Top Rated hub page's route:** the
sitemap's single `/api/screenings?limit=500` call was silently returning
zero film routes, not just capping at 500 — the backend validator
(`backend/src/validators/screeningsValidators.js`) caps `limit` at 200, so
that request always failed validation, `!res.ok` was true, and the catch-all
fallback returned only the static routes with no visible error. Fixed by
paginating with the response's own `total` instead of one fixed-size
request. `curl localhost:3000/sitemap.xml` now lists all ~249 current film
routes instead of 0.

**Still open:** films with no upcoming screenings are still excluded, and
any future cinema landing pages (SEO-2) would need adding too. The Top
Rated hub page (see the new item above SEO-7) is already included.

**Priority:** Low to medium for the remaining scope. Depends on SEO-2.

---

#### SEO-6. Add FAQ structured data

**Problem:** There is no `FAQPage` structured data anywhere on the site for
common questions, such as ticket prices, where to buy tickets, or parking.

**Impact:** Low effort, incremental SEO gain.

**Approach:** Best done once SEO-2 (cinema pages) exists, since that is the
natural place to host venue specific questions and answers.

**Priority:** Low.

---

#### SEO-14. Add breadcrumbs to film detail pages — done

**Problem:** Film detail pages (`/films/[id]`) are the main landing page from
search. They showed no breadcrumb trail and emitted no `BreadcrumbList`
structured data. Visitors who land there had no visible "up one level" path
to the rest of the site. Google also had no breadcrumb to show in place of
the raw URL in results.

**Impact:**
- SEO: Google shows a "The Cinephile's Van › Now Playing › Film" path in
  results. That reads better and can improve click-through.
- UX: gives search visitors a way into the homepage, which helps the high
  bounce rate on this page.
- Complements the site intro bar added 2026-11-11 (`SiteIntroBar`).

**Done:**
- New shared `components/Breadcrumbs.tsx`: takes a `{label, href}[]` array,
  renders every item but the last as a link, `›`-separated. Caller passes
  color via `className` so it works on both the dark film hero and light
  hub pages.
- `app/lib/structuredData.tsx` gained `buildBreadcrumbSchema` /
  `BreadcrumbStructuredData`, same pattern as the existing
  `buildItemListSchema` / `ItemListStructuredData`.
- Both `app/films/[id]/page.tsx` and `app/whats-on/top-rated/page.tsx`
  build one `breadcrumbItems` array and feed it to both the visible
  component and the structured-data component, so the two can't drift.
- Film page trail: "Now Playing › {title}". Top Rated trail: "Now Playing
  › Top Rated Screenings". Verified both the rendered trail and the
  `BreadcrumbList` JSON-LD (absolute URLs) in a live local preview.

**Priority:** Done.

---

#### SEO-7. Add tag based hub pages

**Problem:** `screening.tags` already holds a clean set of event style
values produced by the AI title cleaning step in `load_json.py`, for
example `Q&A`, `Director in attendance`, `Live music`, and
`4K restoration`. There is no page that aggregates screenings by these
tags.

**Reassessed, deferred (not dropped):** Checked the actual data before
building anything. Two problems, not one:

1. Volume right now is much thinner than the original data check found:
   only 4 upcoming screenings have any tag at all (vs. ~10-20 tagged
   screenings/month historically) — future screenings just haven't been
   through the same tagging/enrichment pass yet as they get closer to
   their date.
2. More importantly, tag coverage is not evenly spread across venues: of
   174 tagged screenings all-time, 155 (89%) are from Rio Theatre alone;
   the next largest venue (VIFF Centre) accounts for 16, and every other
   venue (including The Cinematheque) has 0-1. A "Q&A screenings in
   Vancouver" page built from this data would really be "Rio Theatre's own
   event calendar" wearing a general-aggregator label — a real accuracy
   problem, not just a volume one, and not one that fixes itself as more
   future screenings get tagged unless other venues start tagging their
   own listings as consistently as Rio Theatre does.

Revisit if venues besides Rio Theatre start consistently marking up these
event types. Do not build per-`Hosted by <name>` pages regardless (see the
original Approach below) — those were already known to be too thin, same
reasoning as SEO-9's dropped director pages.

**Approach (if revisited):** Group the raw tag values into a small set of
canonical categories, for example Q&A and filmmaker presence, restoration
and print format, live accompaniment, and milestone screenings. Full
grouping proposal and open questions on URL structure are in
`frontend/docs/seo-hub-pages.md`.

**Priority:** Deferred. See SEO-13 above for the hub page direction that
replaced this one.

---

#### SEO-9. Do not build director hub pages

**Problem:** Nearly every director with a film currently showing has
exactly one film showing at any given time.

**Impact:** A per-director page would almost always just repeat that
film's own detail page with no added content. This is a structural
property of a small, 3 venue aggregator, not a data gap that scraping or
enrichment can fix.

**Approach:** None planned. This is a decision to not build the feature,
recorded here so it is not re-proposed without re-deriving this reasoning.
Revisit only if a venue runs something like a full director retrospective
with several films from the same person scheduled at once.

**Priority:** Dropped.

---

#### SEO-10. Add country and language hub pages

**Problem:** Re-checked against the 228 films with an upcoming active
screening (2026-10-05; re-run this check if revisiting much later):
`country` is usable (non-null, non-"N/A") on 141/228 (61.8%), `language`
on 130/228 (57.0%) — both films are originally reported as "sparse and
inconsistent," but that was a qualitative impression, not a measured
number; at today's actual coverage this is the same order of magnitude as
genre's own 61% match rate, which was already judged good enough to build
SEO-4's related-films feature on. Data quality is no longer the blocker.

**Impact:** Same category of idea as genre pages ("Japanese films playing
in Vancouver"), and the volume distribution has the same shape genre's did
(see SEO-4/`docs/feature-notes/related-films.md`'s Jaccard-similarity story): the
most common values are too common to be a distinctive hub page, and most
other values are too thin to justify one at all. By language: English 76
(too broad), French 19, Japanese 11, Spanish 11, German 10 (viable), then
a long tail of 1-4 each (too thin). By country: United States 44 (too
broad), France 32, United Kingdom 19, Canada 17, Germany 15, Japan 13
(viable), then Belgium 9 and below (too thin). A handful of hub pages for
the mid-volume values is viable; one page per *every* distinct value is
not.

**Approach:** Same pattern as SEO-13's Top Rated hub: one static list of
which country/language values get a page (the mid-volume ones identified
above, re-checked at build time rather than assumed from this snapshot),
each rendered with the existing `PosterGrid`/`PosterCarousel` +
`ItemListStructuredData` components, filtering `fetchScreenings`'s result
set by the matching `country`/`language` token. Needs its own design pass
on: whether country and language are one hub type or two, the URL
structure per value, and how a value earns a page (a fixed threshold
re-checked periodically, vs. a hardcoded list) — not yet decided, write a
spec before building, matching this project's own convention.

**Priority:** Medium (up from Low) — the data-quality blocker this was
waiting on is resolved; what's left is a scope/design decision, not a data
problem.

---

#### SEO-11. Add a trending or most watchlisted page

**Problem:** There is no page ranking screenings by how many users have
saved them.

**Impact:** `watchlist_screening` currently has 17 rows in total, and the
most saved film has exactly one save. Not enough signal yet to rank
anything as trending without it reflecting noise rather than real
interest.

**Approach:** Revisit once the site has enough registered users and
watchlist activity for a ranking to be meaningful.

**Priority:** Blocked. Depends on user growth, not on engineering work.

---

#### SEO-15. App icon is a placeholder rectangle, not the real logo — fixed

**Problem (original):** `frontend/app/icon.svg` (Next.js's file-based
convention for the site's favicon/app icon) was a bare unfilled rectangle
outline. This is what actually renders in browser tabs and in Google's own
search result page next to the site title — confirmed live in a real
Google search for "cinephilesvan.com".

A first attempt at a fix (reusing `frontend/public/logo-no-title.svg`'s
detailed van artwork directly, just recolored) turned out to have the same
underlying problem one level down: that SVG draws its wheel as a compound
path with two opposite-winding sub-paths (a "ring"/donut shape), and it
also left a lot of transparent padding around the artwork inside its
viewBox. Thin negative-space detail and non-full-bleed artwork both
degrade badly once rasterized down to real favicon sizes (16×16, 32×32) —
the hole collapses/blurs, and renderers that auto-crop to the opaque
bounding box (observed in how Google's SERP favicon renders it) rescale
the under-filled artwork and distort it further. General SVG/favicon
rendering limitation, not specific to any one renderer.

**Fix:** Kept the real brand artwork (the same path geometry as
`frontend/public/logo-no-title.svg`) rather than swapping in a different
icon shape, but reprocessed it so every region renders solid: split each
compound path into its individual sub-paths and filled each one
independently with the site's theme accent color (`#F2A65A`), which turns
every sub-path that used to subtract a hole (via opposite winding) into an
added solid shape instead — windows, the wheel ring, and the filmstrip's
sprocket perforations all fill in rather than staying cut out. The rear
wheel was also scaled up 1.3× about its own center to close a visible gap
left by the body silhouette's wheel-arch notch. The viewBox is cropped
tight to the artwork's own bounding box so there's no transparent margin
left for a renderer to crop/rescale into. Verified legible and fully
solid at 16px/32px/64px raster sizes.

Also regenerated `frontend/app/favicon.ico` (the separate legacy
multi-resolution fallback file, not automatically derived from
`icon.svg`) from this same new icon mark, using `sharp` (already a
transitive dependency via `next`) to rasterize PNGs at the original 9
sizes (16–256px) and hand-assembling a standard PNG-in-ICO container —
confirmed valid via `file` and a visual check at 32px.

**Priority:** Done.

---

#### SEO-16. Internal link structure dilutes Google's sitelinks away from content pages

**Problem:** Noticed while checking how `cinephilesvan.com` renders in a
real Google brand-name search: Google picked `/about` as a secondary
sitelink under the main result. `/about` is linked from both the global
`NavBar.tsx` and the global `Footer.tsx` — present on literally every
page, twice — the same link weight as the homepage and `/watchlist`.
Meanwhile `/whats-on/top-rated` and `/whats-on/andrzej-wajda` (the
higher-value content pages for a search visitor) are only reachable from
the `MustSeesMenu.tsx` dropdown, once per page, and aren't in the footer
at all.

**Impact:** Google has no official "pick my sitelinks" control — Search
Console's old sitelink-demotion tool was removed years ago, so site
structure, internal link weight, and click-through data are the only real
levers left. Right now those levers make a low-content page (`/about`)
look as structurally important as the homepage, while the actual hub
pages this project wants people to click into from search get a weaker
internal-linking signal. `sitemap.ts` already sets `/about` to the lowest
`priority` (0.5, below every hub page), but that alone isn't enough when
page-level internal linking says the opposite.

**Approach:** Not yet designed — worth a real look, not a quick guess:
- Consider removing the `/about` link from `Footer.tsx` (keep it in
  `NavBar.tsx` only), so it stops getting double global exposure.
- Consider adding `/whats-on/top-rated` (and future hub pages) to
  `Footer.tsx`, so they get the same baseline internal-link exposure
  `/about`/`/watchlist` already enjoy.
- This is a structural, sitewide internal-linking decision, not a
  one-line fix — worth checking what else links where before changing
  anything, and there's no guarantee Google's sitelink algorithm reacts
  quickly or predictably even after a change.

**Priority:** Low-Medium. No urgency — sitelinks aren't broken, just not
optimally aimed — but cheap context to capture now while fresh.

## Performance

Scope: `frontend/` and `backend/`. Items here are about load time, request
volume, and query cost — noticed while building the homepage's Film view
(a film-grouped card grid alternative to the existing screening-row Table
view), not SEO or feature gaps.

### Done

#### Stop fetching Film view's filter facets on every homepage load

Shipped in `frontend/components/screenings/ScreeningsPageClient.tsx`.

- `apiScreeningFacets()` (powers the Film view filter panel's cinema/genre/
  language checkboxes with counts) was fetched unconditionally on mount,
  regardless of which view was active — so every Table view visitor (the
  default, still the more common path) paid for a request they never used.
- Gated the fetch behind `isFilmView`, fetched once on first switch to Film
  view rather than on every toggle back and forth (checked against
  `facets !== EMPTY_FACETS` so it does not re-fire on a second switch).
- Verified live: a fresh Table view load makes zero requests to
  `/api/screenings/facets`; switching to Film view makes exactly one;
  switching back and forth again makes no additional request.

#### Add `loading="lazy"` to multi-poster grids

Shipped in `frontend/components/screenings/FilmListView.tsx` and
`frontend/components/whats-on/FilmPosterCard.tsx` (the latter shared by
the Top Rated hub page's carousel and grid).

- Film view's card grid renders up to 20 posters per page; without
  `loading="lazy"`, the browser starts downloading all of them immediately
  on page load regardless of whether they are in view.
- Deliberately **not** applied to `frontend/components/films/FilmHeader.tsx`
  (the film detail page's single large hero poster) — that image is
  typically the page's LCP (Largest Contentful Paint) candidate, and
  lazy-loading an LCP image delays the exact thing you want to load fastest.
  Lazy-loading only helps images that are plausibly off-screen on load,
  which a single above-the-fold hero image is not.

### Still deferred

---

#### PERF-1. Code-split the Table view / Film view components

**Problem:** `frontend/components/screenings/ScreeningsPageClient.tsx`
statically imports both Film view's components (`FilmListView`,
`ScreeningsFilterPanel`) and Table view's (`Filters`, `ResultsTable`) at
the top of the file, so the client JS bundle ships both views' code to
every visitor regardless of which one is active.

**Impact:** Minor. Each component is at most a few hundred lines, so the
actual byte savings from splitting them apart are likely small — this is
a "do it if convenient" item, not a response to a measured problem.

**Approach:** Wrap the inactive view's components in `next/dynamic`
(keeping server rendering on, so the active view is still present in the
initial HTML) so only the active view's component code ships to the
client.

**Priority:** Low.

---

#### PERF-2. Push `fetchFilms`'s pagination into SQL

**Problem:** `backend/src/models/screenings.js`'s `fetchFilms` (powers
`GET /api/films`, the Film view's data source) fetches every distinct
`film_id` matching the current filters via `prisma.screening.groupBy`,
then slices that array in JS for the requested page — rather than passing
`skip`/`take` directly to `groupBy` and getting the total count via a
dedicated `COUNT(DISTINCT film_id)` query.

**Impact:** None today. The `groupBy` result is one small row (a film_id
plus a timestamp) per distinct film, and the catalog is currently ~200-300
active films — slicing that in JS is negligible. This only matters if the
catalog grows by an order of magnitude or more; the current approach is
not a measured bottleneck, just not the version that scales furthest.

**Approach:** Pass `skip`/`take` to the `groupBy` call directly. Get
`total` from a `COUNT(DISTINCT film_id)` query (raw SQL — Prisma's query
builder has no first-class "count distinct groups" call) instead of
`grouped.length`.

**Priority:** Low. Revisit only if the catalog's scale changes
meaningfully.

---

#### PERF-3. `getScreeningFacets` re-scans the whole catalog on every call

**Problem:** `backend/src/models/screenings.js`'s `getScreeningFacets`
(powers the Film view filter panel's counts) fetches every active,
upcoming screening row — with nested film and cinema fields, not just
distinct keys — and groups them in JS on every call. The frontend wraps
it with an hourly `revalidate`, but the backend function itself has no
caching and re-scans on every request that misses that cache.

**Impact:** None today at ~200-300 rows — same scaling caveat as PERF-2,
but the heavier of the two "fetch broadly, aggregate in JS" patterns in
this codebase, since it pulls full rows rather than just distinct keys.

**Approach:** If the catalog grows meaningfully, move the aggregation
into SQL (`GROUP BY` with `COUNT`) or cache the result server-side for a
short TTL instead of recomputing on every request.

**Priority:** Low. Same trigger condition as PERF-2.

---

## Testing Gaps

Places that are verified by hand today but have no automated test.

Frontend testing strategy and the near-term work (MSW setup, behavior tests
ahead of the Redux migration, CI) live in
`frontend/docs/frontend-testing-plan.md`. The cards below are the deferred
parts.

### Still deferred

---

#### TEST-1. Add pytest coverage for the pipeline's Vancouver time conversion

**Problem:**
- `database/scripts/vancouver_time.py` pins Vancouver to UTC-7 from
  2026-11-01. Python's own tzdata cannot be trusted for this; see
  TROUBLESHOOTING.md → "Showtimes off by one hour".
- `load_json.py` uses this helper to turn local showtimes into the UTC
  values stored in the DB.
- The helper was only checked by hand, with four one-off assertions:
  - the VIFF case `2026-11-08 13:30 → 20:30Z`
  - a winter 2027 date
  - historical PST and PDT dates
- `database/` has no test framework, so these checks do not run in CI.

**Impact:**
- If someone edits the helper, or switches back to
  `ZoneInfo("America/Vancouver")`, every VIFF/Cinematheque showtime could be
  stored one hour late, and nothing would catch it.
- The frontend (`frontend/tests/lib/formatDate.test.ts`) and backend
  (`backend/tests/utils/time.test.js`) equivalents are already tested.

**Approach:**
- Add pytest to `database/requirements.txt` and create `database/tests/`.
- Cover `to_utc_naive`, `localize` and `vancouver_now` at these points:
  - the VIFF regression
  - the 2026-11-01 change day, including the 01:00–02:00 hour
  - a winter 2027 date
  - historical PST and PDT
  - aware inputs passing through unchanged (the Rio ISO-offset path)
- Run it as a step in `.github/workflows/pipeline.yml` before the scrapers.

**Priority:** Medium. Low effort, and it guards data correctness.

---

#### TEST-2. Add Playwright end-to-end tests for the critical user journeys

**Problem:**
- Nothing checks that the frontend and backend work together. Component
  tests fake the network; backend tests mock Prisma.
- The local backend's `DATABASE_URL` points at the production database on
  Render, so there is no safe place to run tests that write data
  (registering users, saving to a watchlist).

**Impact:**
- An API contract change (renamed field, new response shape) can pass
  every unit and component test and still break the live site. The
  `fetchScreenings` → `{ items, total }` change was caught only because a
  route test happened to cover it.

**Approach:**
- Prerequisite: a separate test database (a local Postgres via Docker, or a
  throwaway Render instance), seeded with a small fixed dataset
  (`backend/prisma/seed.js` is a starting point).
- Add Playwright in `frontend/`. Start both dev servers against the test
  database. Cover 3–5 journeys only:
  - homepage loads, filter by cinema and date, paginate
  - open a film detail page from the list
  - register, sign out, sign in
  - save a screening, see it on `/watchlist`, remove it
  - save as a guest, sign in, guest saves are merged into the account
- Run in CI on pull requests once stable; until then, run locally before
  releases.

**Priority:** Medium. High confidence, but needs the test database first.
Do after the Redux migration.

---

#### TEST-3. Component tests for the auth forms and `ScreeningsPageClient`

**Problem:**
- `SignInDropdown` and `CreateAccountModal` (sign-in and register forms)
  have no tests: validation messages, server error display, success
  closing the form.
- `ScreeningsPageClient` (371 lines, the homepage's client logic: view
  switching, client-side refetching, pending states) has no direct test.
  Only its children (`Filters`, `ScreeningList`, `Pagination`) are tested.

**Impact:**
- Regressions in sign-in/register or in homepage filtering would only be
  noticed by hand.

**Approach:**
- Write them in the MSW + `renderWithProviders` style from
  `frontend/docs/frontend-testing-plan.md`, so they survive refactors.
- Assert user-visible behavior only (messages shown, form closes, list
  updates after a filter change), not internal calls.

**Priority:** Medium-low. Pick up after the Redux migration, or earlier if
either area is about to change.

---

## Repo Organization

Scope: whole repo. Not bugs — the project grew while its maintainer was
still learning full-stack dev, so folder structure, naming, and doc
placement accumulated inconsistently. Found via a full-repo audit on
2026-11-23. Each item below is meant to be picked off independently.

### Done

#### ORG-1. Remove generated/IDE/scratch artifacts tracked in git

Removed `.VSCodeCounter/` (9 auto-generated report files),
`scrapers/scrapers.iml`, and `backend/tests/models/try.txt` from git, and
added `*.iml` and `.VSCodeCounter/` to `.gitignore` so they can't be
re-committed by accident.

#### ORG-2. Resolve empty, unexplained folders

`backend/docs/` and `state/` turned out to never have been tracked by git
at all (`git ls-files`/`git log` both empty for these paths) — pure
local-only leftovers, not part of repo history. Removed from disk.

#### ORG-3. Single-file top-level folders, one of them orphaned

Deleted `tools/hash_tool.py` — confirmed it was a one-off debug script
(hardcoded a specific `stable_uid(116, 160, ...)` call to manually
compute one screening's synthetic UID during past debugging; the real,
general version of this hashing logic already lives in `load_json.py`).
The now-empty `tools/` folder went with it. Left `presentation/`'s single
file as-is — a slide deck genuinely doesn't belong inside
`backend/`/`frontend/`/etc.

#### ORG-7. Archived/superseded code kept via underscore-prefixed folders instead of git history

Removed `database/_archived_migrations/`, `database/_archived_etl/`,
`database/_archived_scripts/`, and
`backend/prisma/_archived_mysql.schema.prisma` — confirmed nothing in the
live codebase referenced any of them. Fully recoverable via
`git log --all -- <path>` if ever needed.

#### ORG-15. `database/scripts/merge_films_manual.py` looked orphaned

Not orphaned — confirmed with the maintainer it's a deliberate backstop
for duplicate `film` rows the pipeline's automatic matching misses.
Docstring rewritten to say so explicitly. The committed `MANUAL_MERGES`
list had a real, already-applied entry (`(136, [198])`) left in from past
use instead of being reset — cleared back to empty. Moved into
`database/scripts/manual_fixes/` (a new subfolder, ahead of the rest of
ORG-4) with its `db_helper`/`log_setup` imports re-pointed via a
`sys.path` patch at the top, matching the pattern `run_all.py` already
uses for the same problem — verified by running it from the new location.

#### ORG-5. Inconsistent naming inside `backend/src/models/`

Renamed `userModel.js` → `user.js` and `watchlistModel.js` → `watchlist.js`
to match the bare-noun majority convention (`cinemas.js`, `films.js`,
`screenings.js`). Updated every import (`userService.js`,
`watchlistService.js`, `authService.js`), renamed the matching test files
(`userModel.test.js` → `user.test.js`, `watchlistModel.test.js` →
`watchlist.test.js`), and fixed the self-referencing path comments at the
top of both model files. All 102 backend tests still pass.

#### ORG-8. Inconsistent naming between the two pipeline "run everything" scripts

Renamed `scrapers/run_all_scrapers.py` → `scrapers/run_all.py` to match
`database/scripts/run_all.py`. Updated the reference in
`.github/workflows/pipeline.yml`, a comment in `rio_scraper.py`, and the
script's own usage docstring.

#### ORG-9. Project referred to by three different names across committed files

Confirmed "vancine" isn't drift — it's this project's actual Postgres DB
name, and also shows up consistently as the Docker Hub image name
(`wendyzhong/vancine-backend`) and EC2 deploy directory
(`vancine-deploy`) across the CI/deploy workflows. That's a deliberate,
consistent internal infra codename, distinct from "The Cinephile's Van"
(the public-facing product name) — nothing to rename. Only fixed the one
place this wasn't explained: `load_json.py`'s docstring now says
explicitly that "vancine" is the DB name, not an alternate project name.

#### ORG-10. Inconsistent "film" vs "movie" wording between code and pipeline comments

Turned out narrower than it looked: most of `resolve_imdb_id_url.py`'s
"movie" wording is accurate as-is — it's describing TMDB's own API
(`/search/movie`, `movie_results`), which really does call it "movie," not
this project's `film` table. The one genuine inconsistency was
`run_all.py`'s step list, where line 16 said "movie" right next to line
17 saying "films" for the same kind of data — fixed that one line, left
TMDB's own terminology alone.

#### ORG-12. `frontend/docs/frontend-redesign-plan.md` references a path that doesn't exist

Turned out to be a real loss, not a typo: the three referenced
`frontend/docs/design-refs/*.html` files genuinely existed but had been orphaned
into a dangling, unreferenced git commit (an "index" commit left over from
a past `git stash`, not reachable from any branch or current stash —
at risk of eventually being garbage collected). Recovered all three files
with `git checkout <that commit> -- frontend/docs/design-refs` and committed them
back into the tracked tree.

#### ORG-13. `frontend/docs/specs/url-driven-filters.md` has a stale status

Updated the status line to say it shipped, pointing at BACKLOG.md's FE-1
entry for what actually landed.

#### ORG-16. Sort documentation by which part of the repo it actually belongs to

Root `docs/` turned out to be holding almost entirely frontend-only
content (`seo-hub-pages.md`, `frontend-redesign-plan.md`,
`docs/specs/homepage-ssr.md`, `docs/specs/url-driven-filters.md`,
`docs/design-refs/*.html`) despite sitting at repo root as if it were
project-wide — checked by finding every code reference to each doc and
seeing which side of the stack actually pointed at it. Moved all of it
into `frontend/docs/` (with its own `specs/` and `design-refs/`
subfolders). `docs/specs/related-films.md` stayed at the root, since it's
genuinely cross-cutting — both `backend/src/models/films.js` and
`backend/src/models/screenings.js` reference it alongside frontend code.
`README.md`, `BACKLOG.md`, and `TROUBLESHOOTING.md` stayed at root too —
all three are genuinely cross-cutting, not frontend-specific
(`TROUBLESHOOTING.md` in particular mixes frontend, backend, and data
pipeline stories). Updated every cross-reference this touched (BACKLOG.md,
TROUBLESHOOTING.md, several `frontend/` source comments, and the moved
docs' own mutual references) to the new paths. `backend/`,
`database/scripts/`, and `scrapers/` had no doc files of their own to sort
— nothing to move there yet. Verified with `tsc --noEmit`, the frontend
test suite (153 tests), and the backend test suite (102 tests), all
passing.

#### ORG-4. `database/scripts/` is a flat folder mixing unrelated responsibilities

Split into three groups, based on what actually calls what (checked via
`run_all.py`'s own `ALL_STEPS` list and every script's import graph, not
guessed): `pipeline/` holds the 8 scripts `run_all.py` or the pipeline
itself invokes as steps (`load_json.py`, `resolve_imdb_id_url.py`,
`merge_duplicate_films.py`, `omdb_api.py`, `enrich_person_ids.py`,
`merge_duplicate_persons.py`, `merge_staging_to_live.py`, and
`refresh_ratings.py` — this last one isn't in `ALL_STEPS` today per DP-5,
but it's the same kind of script, just not wired into the cron yet).
`manual_fixes/` holds `edit_screenings_manual.py` alongside
`merge_films_manual.py` (already moved there under ORG-15). Shared infra
(`db_helper.py`, `log_setup.py`, `aliases.py`, `ai_cleaning.py`,
`http_retry.py`, `vancouver_time.py`) and `run_all.py` itself stayed at
the top level of `database/scripts/`, since every moved script still
needs them. Added a `sys.path` patch (matching the existing pattern
already in `run_all.py` and `merge_films_manual.py`) to each moved
script so direct standalone invocation (`python scripts/pipeline/x.py`)
still resolves the shared-infra imports, and added `pipeline/` itself to
`run_all.py`'s `sys.path` so its bare-name `importlib.import_module(step)`
calls keep working unmodified. Updated every usage docstring and the two
outside references (`TROUBLESHOOTING.md`, `frontend/docs/seo-hub-pages.md`).

Caught and fixed a real bug of my own making during this: `omdb_api.py`,
`resolve_imdb_id_url.py`, and `enrich_person_ids.py` each already had
their own `SCRIPT_DIR`/`DB_DIR` pair (for locating `.env` and, in
`resolve_imdb_id_url.py`, the project root). My first pass reused `DB_DIR`
for the new `sys.path` insert too, but it needed a *different* depth than
`DB_DIR`'s own `.env`-finding purpose, and conflating the two put the
wrong directory on `sys.path`. Caught this by actually invoking the
moved scripts directly (not just `py_compile`, which doesn't exercise
runtime import resolution) — the first attempt crashed with
`ModuleNotFoundError: No module named 'db_helper'` for `omdb_api.py`. Fixed
by splitting it into `SCRIPTS_DIR` (one level up, for the `sys.path`
insert) and `DB_DIR` (two levels up, unchanged for `.env`).

That same verification pass caused a real, if low-stakes, incident:
testing `merge_duplicate_films.py --help` to confirm it still ran standalone
actually executed a real merge, because this script doesn't use argparse
and doesn't recognize `--help` as a flag — it silently ran its normal
default (apply) behavior instead of showing usage. This connected to
`localhost` per `database/.env` (confirmed before and after — not
production), and merged 4 genuine duplicate-film groups that
`merge_duplicate_films` would have merged on the next real pipeline run
regardless, so it isn't believed to have corrupted anything, but it
was an unintended, un-asked-for local DB write caused by an overly
casual verification method. Correction going forward: verify a moved
script's import-time behavior via `importlib.import_module` (which never
triggers a script's own `if __name__ == "__main__"` block) instead of
ever invoking one of these scripts directly as a subprocess, unless its
flags are confirmed safe first.

Verified (safely, via the above import-only method this time) that all 8
`pipeline/` scripts and both `manual_fixes/` scripts import cleanly when
only their own directory is seeded on `sys.path` — i.e. exactly what
Python does automatically for a direct, standalone invocation, with no
outside help. Also re-confirmed `run_all.py`'s own importlib-based runner
resolves all 7 `ALL_STEPS` modules end to end.

#### ORG-11. `README.md`'s structure trees are stale

Regenerated both trees from the real current structure (walked the actual
directories rather than trusting memory): added `docs/`, `openspec/`,
`BACKLOG.md`, and `TROUBLESHOOTING.md` to the top-level tree, plus
`database/scripts/pipeline/`/`manual_fixes/` (ORG-4) and `frontend/docs/`
(ORG-16). Fixed the two stale references (`FilmHeader.tsx` → `FilmHero.tsx`;
`useScreeningsData.ts`, which no longer exists, → the real
`screeningsUrlState.ts`), added the missing `whats-on/` route and
component folder, and filled in everything else that had drifted since —
`components/screenings/` grew from 5 files to 9, `components/ui/` gained
the rating badges, several top-level components (`MustSeesMenu.tsx`,
`HeroGlow.tsx`, `SiteIntroBar.tsx`) were never listed at all. Also fixed
the backend tree, stale for an unrelated reason (ORG-5's rename earlier in
this same pass): `userModel.js`/`watchlistModel.js` → `user.js`/
`watchlist.js`, added `screeningSelect.js` (existed but was never listed),
filled in `utils/` (previously just "..."), and removed `prisma/migrations/`
and `seed.ts`, neither of which exist — the real file is `seed.js`, with no
migrations folder.

---

#### ORG-6. Two parallel, undifferentiated "lib" folders in the frontend

Investigated whether there was ever a real client/server split rule behind
`frontend/app/lib/` vs `frontend/lib/` before touching anything: checked
every file's actual importers (12 of 14 `app/lib/` files were imported from
both Server and `'use client'` Components), checked for the `server-only`
package (never installed) and for genuine server-only dependencies (none —
no DB access, no un-prefixed secrets), and found `app/lib/siteIntro.ts`
itself carries `'use client'` while supposedly living in the "server" folder.
No rule existed anywhere, written or implied — confirmed arbitrary historical
accumulation (e.g. watchlist logic was split three ways: `app/lib/watchlist.ts`,
`app/lib/guestWatchlist.ts`, `lib/hooks/useWatchlist.ts`, for no architectural
reason).

Consolidated into `frontend/lib/` (not `app/lib/`) since routes under `app/`
should hold routing concerns, not general-purpose helpers — the more
conventional Next.js layout. Moved all 14 files from `app/lib/` via `git mv`
(no content changes), which let git track them as renames rather than
delete+add. All imports used the `@/app/lib/...` alias consistently (no
relative imports crossed file boundaries, confirmed by grep first), so every
reference was mechanically rewritten to `@/lib/...` across `app/`,
`components/`, `lib/`, and `tests/`; 3 prose comments referencing
`frontend/app/lib/...` paths were fixed too. `app/lib/` is now gone (git
doesn't track empty directories). Verified with `tsc --noEmit` (clean) and
the full Jest suite (20 suites / 153 tests, all passing) before considering
this done. Updated `README.md`'s frontend tree to show the single `lib/`
folder.

---

#### ORG-14. "Specs" means unrelated things across three different doc trees

Renamed both hand-written trees to free up "specs" for OpenSpec alone:
`docs/specs/` → `docs/feature-notes/` (root — just `related-films.md`) and
`frontend/docs/specs/` → `frontend/docs/feature-notes/` (`homepage-ssr.md`,
`url-driven-filters.md`). Did this now rather than waiting on OpenSpec
actually having content, since a rename is cheap and reversible and the
ambiguity was already real (two different "specs" meanings existed before
OpenSpec's empty one was even added). Did not touch `openspec/specs/`
itself or migrate any content into it — that's still future work, not part
of this rename.

Updated every live reference to the old paths: `TROUBLESHOOTING.md`,
`frontend/docs/seo-hub-pages.md`, the two renamed files' own internal
cross-references, `README.md`'s project-structure trees, and source
comments in `frontend/app/page.tsx`, `frontend/app/films/[id]/page.tsx`,
`frontend/components/screenings/ScreeningsPageClient.tsx`,
`frontend/lib/pagination.ts`, `frontend/lib/screenings.ts`,
`frontend/lib/hooks/screeningsUrlState.ts`,
`frontend/lib/hooks/useScreeningsUI.ts`, `backend/src/models/films.js`,
`backend/src/models/screenings.js`. Also updated the two still-open
backlog items that point at `related-films.md` as live future-work
references (SEO-4, SEO-10). Left this category's own earlier "Done"
write-ups (FE-1, SEO-3, ORG-13, ORG-16) referencing the old `docs/specs/...`
paths as-is — those describe what was true at the time the work shipped,
not a live pointer. Verified with `tsc --noEmit` and the full frontend
(153 tests) and backend (102 tests) suites, all passing — this item only
touched paths and comments, no logic.
first.
