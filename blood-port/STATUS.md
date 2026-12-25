# Status

**Nothing in this folder has been compiled or tested yet.** Every file below is `unchecked`: written against the Blood 0.0.22 source and docs, never accepted by the compiler. Expect errors.

- 82 files: 9162 lines of code and 1533 lines of tests (61 tests, none run).
- `tested` means its tests passed, `compiles` means `blood check` accepted it, `unchecked` means neither.

## What did run

- **Compiler:** Blood 0.0.22 starts on this Windows 10 machine, and its archive matches the published SHA-256.
- **Tiny program (not in this folder):** `blood check` passed, and `blood test --engine vm` passed 2 of 2. Native `blood test` and `blood run` failed, because there is no clang.
- **This port:** `blood check` ran once, on an early version of the units slice only. It stopped at 2 syntax errors, in `server/app.blood` and `server/main.blood`. Both are rewritten, and neither has been checked again.
- **Never tried:** starting the server, any HTTP request, a native build, or any outside service.

## Next

1. `blood pkg lock`. `package.lock` is not committed, because the dependencies changed after it was last made.
2. `blood check`, and fix what it finds.
3. `blood test --engine vm`.
4. A native build needs Clang 16 or later. The server listens on 127.0.0.1 only.

## Files

| File | Lines | Status | What it is |
|---|---:|---|---|
| `admin/admin_tests.blood` | 75 | unchecked | The development tools, in memory. |
| `admin/handlers.blood` | 102 | unchecked | `/api/admin`, the development tools. |
| `ai/ai_tests.blood` | 90 | unchecked | AI overviews against a stubbed Gemini. |
| `ai/gemini.blood` | 44 | unchecked | The Gemini REST call. |
| `ai/overview.blood` | 90 | unchecked | AI overviews of units. |
| `ai/prompt.blood` | 95 | unchecked | The prompt for an overview |
| `cache/cache.blood` | 111 | unchecked | The response cache. |
| `cache/cache_tests.blood` | 28 | unchecked | The cache layers, with no real Redis. |
| `db/schema.blood` | 103 | unchecked | The SQLite schema that stands in for the Mongoose models. |
| `jobs/dates.blood` | 42 | unchecked | Melbourne calendar dates, which job closing dates and cache keys go by. |
| `jobs/handlers.blood` | 74 | unchecked | `/api/v2/jobs`. |
| `jobs/jobs_tests.blood` | 135 | unchecked | Jobs board and logo routes against a stubbed Notion and Cloudinary. |
| `jobs/logos.blood` | 150 | unchecked | Organisation logos for the jobs board. |
| `jobs/notion.blood` | 197 | unchecked | The jobs database, read from Notion's own web API (v3). |
| `jobs/options.blood` | 25 | unchecked | The status and role type names the jobs board uses. |
| `jobs/service.blood` | 112 | unchecked | The cached jobs board. |
| `notifications/notifications.blood` | 212 | unchecked | `/api/v2/notifications`, and what reviews call when a reaction changes. |
| `notifications/notifications_tests.blood` | 70 | unchecked | Notifications over HTTP and the calls reviews make, in memory. |
| `package.blood` | 18 | unchecked | `blood-port` |
| `reviews/handlers.blood` | 144 | unchecked | `/api/v2/reviews`. |
| `reviews/model.blood` | 132 | unchecked | The review document as the API returns it. |
| `reviews/repository.blood` | 144 | unchecked | Review storage. |
| `reviews/reviews_tests.blood` | 205 | unchecked | The review routes, in memory. |
| `reviews/service.blood` | 145 | unchecked | Review rules |
| `scraper/format.blood` | 248 | unchecked | Turns raw handbook pages into the fields MonSTAR reads. |
| `scraper/handbook.blood` | 269 | unchecked | Fetches the handbook index and every unit, course and area of study. |
| `scraper/json.blood` | 96 | unchecked | Small readers over scraped JSON and text, and the scraper's one error type. |
| `scraper/main.blood` | 24 | unchecked | The scraper's command line, minus the argument parsing. |
| `scraper/process.blood` | 129 | unchecked | Combines MonPlan's requisites with the handbook's into `processed_units.json`, the file the unit sync reads. |
| `scraper/requisites.blood` | 101 | unchecked | Asks MonPlan which requisites units have. |
| `scraper/scraper_tests.blood` | 127 | unchecked | The scraper's steps over stubbed pages and an in-memory folder; no real host is contacted. |
| `scraper/structure.blood` | 91 | unchecked | Formats areas of study and courses, with their nested course map. |
| `scripts/scripts_tests.blood` | 120 | unchecked | Unit sync, sitemaps and seeding against an in-memory database and folder. |
| `scripts/seed.blood` | 247 | unchecked | Fills the SQLite database |
| `scripts/seed_data.blood` | 51 | unchecked | The fictional content the development seed draws from, copied from seedDevDatabase.ts. |
| `scripts/sitemap.blood` | 83 | unchecked | The site's sitemaps. |
| `scripts/unit_sync.blood` | 239 | unchecked | Brings the units table in line with a handbook scrape, and describes a scrape for reviewers. |
| `server/app.blood` | 111 | unchecked | The HTTP app. |
| `server/main.blood` | 81 | unchecked | The binary |
| `shared/config.blood` | 34 | unchecked | Settings the backend reads from its environment (backend/.env.template), behind a service so tests can set them. |
| `shared/csrf.blood` | 46 | unchecked | CSRF tokens the way `csurf` makes them |
| `shared/error.blood` | 41 | unchecked | Failures that become HTTP answers. |
| `shared/id.blood` | 31 | unchecked | Document ids. |
| `shared/request.blood` | 39 | unchecked | Small readers over `http.Request` |
| `shared/session.blood` | 53 | unchecked | Who a request comes from. |
| `shared/testing.blood` | 5 | unchecked | Helpers for tests that call the app in memory. |
| `units/handlers.blood` | 119 | unchecked | `/api/v2/units`. |
| `units/model.blood` | 71 | unchecked | The unit document as the API returns it. |
| `units/query.blood` | 73 | unchecked | Filter and sort options for the unit list. |
| `units/repository.blood` | 128 | unchecked | Unit storage. |
| `units/tags.blood` | 35 | unchecked | Unit tags. |
| `units/tags_tests.blood` | 30 | unchecked | The most-reviews tag, in memory. |
| `units/units_tests.blood` | 39 | unchecked | The first end-to-end slice |
| `units/update.blood` | 116 | unchecked | The admin edit of one unit. |
| `units/update_tests.blood` | 43 | unchecked | The admin unit edit, in memory. |
| `users/cloudinary.blood` | 135 | unchecked | Image storage on Cloudinary's REST API. |
| `users/google.blood` | 76 | unchecked | Google sign-in. |
| `users/handlers.blood` | 193 | unchecked | `/api/v2/users`. |
| `users/model.blood` | 29 | unchecked | The user document as the API returns it. |
| `users/repository.blood` | 152 | unchecked | User storage. |
| `users/session.blood` | 53 | unchecked | Refresh tokens and the two session cookies. |
| `users/users_tests.blood` | 198 | unchecked | Users and sessions over HTTP, in memory, with Google and Cloudinary stubbed. |
| `web/auth_page.blood` | 86 | unchecked | `/auth` |
| `web/changelog_data.blood` | 221 | unchecked | The changelog, as frontend/public/changelog.json holds it. |
| `web/forms.blood` | 74 | unchecked | What pages with forms share |
| `web/home.blood` | 142 | unchecked | `/` |
| `web/icons.blood` | 39 | unchecked | Line icons on a 24 by 24 grid, standing in for PrimeIcons and Bootstrap Icons. |
| `web/info.blood` | 205 | unchecked | About, terms, privacy, changelog and the error page. |
| `web/jobs_page.blood` | 273 | unchecked | `/jobs` |
| `web/legal.blood` | 445 | unchecked | The terms and privacy pages, word for word from terms-and-conds.component.html and privacy.component.html. |
| `web/page.blood` | 214 | unchecked | The page frame every rendered page shares |
| `web/profile_page.blood` | 220 | unchecked | `/user/{username}` |
| `web/review_card.blood` | 315 | unchecked | One review |
| `web/routes.blood` | 105 | unchecked | The rendered pages and their form actions. |
| `web/similarity.blood` | 55 | unchecked | How alike two names are, for finding a job's logo. |
| `web/styles.blood` | 599 | unchecked | The stylesheet of every page, condensed from styles.scss and the component styles. |
| `web/unit_card.blood` | 227 | unchecked | The unit card of the home page and the unit list. |
| `web/unit_list.blood` | 294 | unchecked | `/list` |
| `web/unit_map.blood` | 200 | unchecked | `/map/{unitcode}` |
| `web/unit_page.blood` | 309 | unchecked | `/unit/{unitcode}` |
| `web/web_second_tests.blood` | 246 | unchecked | The unit, sign-in, profile and jobs pages and their form actions, in memory. |
| `web/web_tests.blood` | 127 | unchecked | The pages over HTTP, in memory. |

## Approximated

- **Database:** SQLite tables instead of MongoDB. Malformed ids answer 404, where Mongoose gives 500. Missing offerings come back as `[]`, not null. There is no `__v`.
- **Validation messages:** close to Mongoose's, not identical.
- **Google sign-in:** ID tokens are checked through Google's `tokeninfo` endpoint. The page uses Google's redirect flow instead of its script.
- **Pages:** rendered on the server with full page loads. Filters apply on submit, and saved preferences are gone.
- **Pathways map:** a static SVG with one column per kind of unit. No zoom, drag or force layout.
- **Jobs board:** Notion table metadata is cached for 7 days instead of being kept in memory.
- **Seeding and sync:** the seed's local-host guard is gone, because the database is a local file.

## Faked or never tried

- Every outside service (Google, Notion, Cloudinary, Gemini, Upstash, GitHub, the Monash handbook, MonPlan) is only answered by a stub in tests.
- Google sign-in also needs `/auth/google` registered as a redirect address with Google. This port did not do that.

## Missing

- Logo upload form on the jobs board (its API is written).
- Avatar cropping, toasts, keyboard shortcuts, the click effect and Vercel analytics.
- Separate `og:title` and Twitter tags.
- The 100 kB request body limit. Blood's own default, about 1 MiB, applies instead.
- Most console logging.
- Images and fonts, which the pages load from the live site.

Grade Calculator, Global Chat and Course Planner have no code in the original, so there was nothing to port.
