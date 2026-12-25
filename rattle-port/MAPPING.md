# From MonSTAR to Rattle

Rattle has a Rust-like standard library for x86-64 Linux: collections, files, threads, TCP and UDP. It has no TLS, JSON, cryptography, database driver, async runtime, HTTP library, browser target or package registry. So the logic carries over, and most of the framework work has no equivalent and is written small or faked.

Two styles are used:

- **Plain Rattle** (`requires`, `ensures`, `#[total]`) for pure logic, where a contract can say something.
- **The Rust dialect** (`#![dialect(Rust)]`) for the server, the store, the pages and the scraper. Only a few functions have contracts here.

| Part | Original | Here | How close |
|---|---|---|---|
| Rating averages, half stars | `review.service.ts`, `rating.component.ts` | `crates/ratings` | Integers (half stars, thousandths), not doubles |
| Like and dislike | `review.service.ts` `toggleReaction` | `crates/reactions` | Same state machine |
| Fuzzy logo match | `string-similarity.ts` | `crates/similarity` | Dice score as a fraction, over bytes |
| Unit filter, search, sort | `unit.filterHelpers.ts`, `unit.sortOptions.ts` | `crates/catalogue` | A predicate and an order in place of a Mongo query |
| Requisites | `process_units.go`, `format_units.go` | `crates/requisites` | Hand-written scanners in place of regexes |
| Pathways map | `get-unit.service.ts`, `unit-map.model.ts` | `crates/pathways` | Nodes and edges are the same. The layout (dagre, d3) isn't ported. |
| Teaching periods | `teaching-periods.ts` | `crates/periods` | Same table |
| Cache keys and policy | `cache.ts`, `job.service.ts` | `crates/cache` | The decision is ported. Upstash Redis becomes a map in memory. |
| Tokens and email rules | `token.service.ts`, `user.service.ts` | `crates/identity` | Expiry, email and username rules. Signing is faked. |
| JSON | built in | `crates/json`, `crates/documents`, `crates/quotes` | Written from scratch. Reading and writing have a contract, and a law that a written value reads back. What a number means has none. |
| Mongo models and queries | `*.model.ts`, `*.repository.ts` | `crates/store` | Vectors in memory. No transactions, indexes or persistence. |
| Services: units, reviews, users, notifications, jobs, tags, sync | `*.service.ts` | `crates/services` | Notion, Google, Gemini and Cloudinary are behind traits with fakes |
| API routes, middleware, CSRF, errors | `server.ts`, `*.routes.ts`, `*.controller.ts` | `crates/server`, `crates/server_main` | HTTP/1.1 over `std::net`, no TLS. Listens on 127.0.0.1 only, since sign-in is faked. |
| Angular UI and router | `frontend/src/app` | `crates/web` | HTML made on the server. Links and forms take the place of client state. No signals or PrimeNG. |
| Scraper | `backend/scrapers/unit` | `crates/scraper` | Every step, with worker threads and retries. The handbook needs HTTPS, so fetching is faked. |
| Scripts | `backend/src/scripts` | `crates/services` | Seed, sitemap and the sync report |

## Nothing to port

The README marks these as coming soon, and there is no code for them:

- **Global chat**: no socket, route or component.
- **Grade calculator**: the only trace of WAM is a tag, `wam-booster`, and its label. `crates/ratings` has no WAM formula, since the original has none.
- **Course planner**: no code.

SETU data was removed from the app (ADR 0013), so it isn't ported either.

## Left out

| Left out | Why |
|---|---|
| SCSS, animations, PrimeNG widgets | Styling has no equivalent |
| The text of the terms and privacy pages | Only the headings are here |
| Uploading avatars and logos | Multipart forms aren't read |
| Swagger docs | Generated from comments by a library |
| Google sign-in, Gemini, Cloudinary, Notion calls | They need HTTPS and secrets |
| JWT signing and SHA-256 | No cryptography in the library |
