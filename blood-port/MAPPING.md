# MonSTAR to Blood 0.0.22

What each part of the original maps to. "Package" means a first-party package that exists in the Blood repository at tag `v0.0.22`. [STATUS.md](STATUS.md) says what was really built and tested.

| Original | Blood side | Fit |
|---|---|---|
| Express app, middleware chain (`backend/src/server.ts`) | `http` package: one `http.App` layer joins the domains' route tables | Close. Blood has no middleware chain, so guards are plain function calls at the top of a handler |
| `/api/v2/*` and dev-only `/api/admin/*` routes | `http.Endpoint` tables plus one `handle(route, req)` per domain | Close |
| `Error4xx` classes, error middleware | One failure type, `monstar.Fail`, declared in each function's `fails` row | Better: the compiler lists what can fail |
| `process.env`, dotenv | `monstar.Config` service over `std.sys.Env` | Close. No `.env` file reader |
| Mongoose models | Tables in SQLite through `sql` and `sql.sqlite` | Approximate. **Blood has no MongoDB driver.** Reference arrays become rows, nested documents become JSON text |
| Mongo queries and aggregation pipelines | `sql"..."` queries with bound values | Approximate, rewritten by hand |
| Mongo sessions and transactions | `sql.tx_write` | Close |
| Upstash Redis over REST | A `Cache` service with an `Upstash` layer that sends the same REST commands through `http.Client`. Blood's own `redis` package speaks TCP, which Upstash's REST URL and token don't offer | Close. Same keys and TTLs |
| Access tokens (`jsonwebtoken`, HS256) | `jwt` package, HS256 | Close. It needs a secret of at least 32 bytes, which the original doesn't |
| Refresh tokens (random, SHA-256 hash stored) | `std.sys.Random`, `std.crypto` | Close |
| Google ID token check (RS256) | Google's `tokeninfo` endpoint through `http.Client` | Approximate. The `jwt` package has no RSA |
| CSRF (`csurf`) | The same salted-hash double-submit scheme over `std.crypto`, with SHA-256 | Close |
| Cloudinary upload and delete | Multipart request through `http.Client` | Approximate |
| Notion jobs gateway | `http.Client` plus `std.json` | Close |
| Gemini AI overviews | Gemini's REST endpoint through `http.Client` | Close |
| Swagger docs | `http.openapi` over the route tables, served as JSON in development | Approximate. No UI page and no body schemas |
| Go handbook scraper | `http.Client`, `std.json`, `std.sys.Fs` | Close |
| Angular pages, components, PrimeNG | Pages rendered on the server with `http.HtmlBuf` | Approximate. Blood's own UI (`ui`, `ui.web`) draws to a GPU window or canvas, not to the DOM, so it can't carry these pages, their links or their SEO |
| Angular Router and HTTP interceptors | Page routes in the same `http.App`; an expired session is refreshed by a redirect | Close, with full page loads |
| Signals, RxJS, client state | Query strings, forms and redirects | Approximate |
| SCSS | One stylesheet held in a Blood constant | Approximate |
| ngx-graph pathways map with dagre layout (`unit-map`) | Layered layout computed in Blood, written as SVG | Approximate. No dragging, zoom or force layout |
| Notifications popup | A section of the profile page | Approximate |
| Jobs board filters and search | Query-string filters, computed on the server | Approximate |
| Vitest, Karma specs | `test` blocks with in-memory layers | Close |

## Nothing to port

The README marks these as "coming soon", and neither `frontend/` nor `backend/` has code for them.

- Grade Calculator
- Global Chat
- Course Planner

Not ported either: Docker, Vercel and GitHub Actions setup, analytics scripts, fonts and images.
