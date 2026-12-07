# Project Backlog

Ideas and known gaps across the project that were deliberately deferred. Not urgent, not forgotten. Pick up whenever there is appetite.

Each area below keeps its own "Done" and "Still deferred" sections. Each deferred item is its own numbered card, separated by a horizontal rule, and follows a consistent format: Problem, Impact, Approach, and Priority.

## Smart Search

### Smart Search — Architecture Redesign (v3 → v4)

**Status:** Code complete, tests pending

Replace the three-path system (keyword / semantic / agentic) with structured entity lookup for named entities and agentic retrieval plus LLM verification for other queries. Remaining work includes the listed router, structured-path, and verification regressions.

### Smart Search — v4.1 Hybrid Retrieval

**Status:** Backend implemented, frontend/tests pending

Use vector and PostgreSQL lexical recall, candidate merge/deduplication, and LLM reranking. Remaining work includes lexical and hybrid-merge tests, live evaluation, and migration verification.

### Smart Search — Evaluation Metrics

**Status:** Planned

Build an evaluation harness for retrieval and answer quality, including Recall@K, MRR, nDCG, bad-result rate, and response-type accuracy.

### Smart Search — Defense & Abuse Prevention

**Status:** Planned before public frontend rollout

Track smart-search-specific usage budgets and define timeout/retry behavior; retain the completed out-of-scope guards and explicit frontend states.

### Smart Search — Response Presentation Types

**Status:** Backend implemented, frontend/tests pending

Keep retrieval mode, intent, and presentation type distinct. Remaining work includes result-type-specific UI updates and formatter regression tests.

### Frontend — Phase 3 (Smart Search UI)

**Status:** First version implemented; manual live testing pending

The homepage Smart Search UI and result-type rendering are implemented. Remaining work is copy review and a live backend smoke test.

## Data Pipeline

### Still deferred

Preserve the incoming branch's Data Pipeline, Frontend Architecture, Frontend / SEO, Performance, Testing Gaps, and Repo Organization sections from its backlog.
