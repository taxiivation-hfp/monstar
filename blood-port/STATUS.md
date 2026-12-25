# Status

**The port compiles, its tests pass, and it serves pages and JSON over HTTP** on a GitHub runner (Ubuntu, Blood 0.0.22, native build). It is an experiment, not a replacement: no outside service has ever answered it.

- 84 files: 9186 lines of code and 1592 lines of tests.
- 64 of 64 tests pass natively. Blood's VM can't run most of them, because it refuses tests that touch the host.

## What the workflow proves

`.github/workflows/blood-port.yml` fails unless all of this holds:

- `blood check` accepts every file.
- All tests pass, with none skipped or refused, and a test broken on purpose fails.
- The native server lists units from the app's fixtures over HTTP, with search, sorting and paging.
- 21 page and API paths answer with the expected status, and a body over 100 kB gets 413.
- Nothing it uploads holds a user from the original fixtures. The job seeds invented users.

It has not been run on Windows or macOS, or under load.

## Files

- `tested`: tests that pass run at least part of the file. It does not mean every line is covered.
- `run`: only the workflow's real server exercises it.
- `compiles`: the compiler accepts it, and there is nothing to run.

These have no test of their own: the Upstash `DEL` and `KEYS` commands, the About page's GitHub call, avatar upload through the page form, clearing all notifications, and the file-based `sync` and `sitemap` commands.

| File | Lines | Status | What it is |
|---|---:|---|---|
| `admin/admin_tests.blood` | 75 | tested | The development tools, in memory. |
| `admin/handlers.blood` | 102 | tested | `/api/admin`, the development tools. |
| `ai/ai_tests.blood` | 90 | tested | AI overviews against a stubbed Gemini. |
| `ai/gemini.blood` | 44 | tested | The Gemini REST call. |
| `ai/overview.blood` | 90 | tested | AI overviews of units. |
| `ai/prompt.blood` | 95 | tested | The prompt for an overview |
| `cache/cache.blood` | 111 | tested | The response cache. |
| `cache/cache_tests.blood` | 28 | tested | The cache layers, with no real Redis. |
| `db/schema.blood` | 103 | tested | The SQLite schema that stands in for the Mongoose models. |
| `jobs/dates.blood` | 42 | tested | Melbourne calendar dates, which job closing dates and cache keys go by. |
| `jobs/handlers.blood` | 74 | tested | `/api/v2/jobs`. |
| `jobs/jobs_tests.blood` | 135 | tested | Jobs board and logo routes against a stubbed Notion and Cloudinary. |
| `jobs/logos.blood` | 151 | tested | Organisation logos for the jobs board. |
| `jobs/notion.blood` | 197 | tested | The jobs database, read from Notion's own web API (v3). |
| `jobs/options.blood` | 25 | tested | The status and role type names the jobs board uses. |
| `jobs/service.blood` | 112 | tested | The cached jobs board. |
| `notifications/notifications.blood` | 212 | tested | `/api/v2/notifications`, and what reviews call when a reaction changes. |
| `notifications/notifications_tests.blood` | 70 | tested | Notifications over HTTP and the calls reviews make, in memory. |
| `package.blood` | 18 | compiles | `blood-port` |
| `reviews/handlers.blood` | 144 | tested | `/api/v2/reviews`. |
| `reviews/model.blood` | 132 | tested | The review document as the API returns it. |
| `reviews/repository.blood` | 144 | tested | Review storage. |
| `reviews/reviews_tests.blood` | 205 | tested | The review routes, in memory. |
| `reviews/service.blood` | 145 | tested | Review rules |
| `scraper/format.blood` | 248 | tested | Turns raw handbook pages into the fields MonSTAR reads. |
| `scraper/handbook.blood` | 270 | tested | Fetches the handbook index and every unit, course and area of study. |
| `scraper/json.blood` | 96 | tested | Small readers over scraped JSON and text, and the scraper's one error type. |
| `scraper/main.blood` | 24 | tested | The scraper's command line, minus the argument parsing. |
| `scraper/process.blood` | 129 | tested | Combines MonPlan's requisites with the handbook's into `processed_units.json`, the file the unit sync reads. |
| `scraper/requisites.blood` | 101 | tested | Asks MonPlan which requisites units have. |
| `scraper/scraper_tests.blood` | 127 | tested | The scraper's steps over stubbed pages and an in-memory folder; no real host is contacted. |
| `scraper/structure.blood` | 91 | tested | Formats areas of study and courses, with their nested course map. |
| `scraper/structure_tests.blood` | 10 | tested | The nested course map. |
| `scripts/scripts_tests.blood` | 120 | tested | Unit sync, sitemaps and seeding against an in-memory database and folder. |
| `scripts/seed.blood` | 247 | tested | Fills the SQLite database |
| `scripts/seed_data.blood` | 51 | tested | The fictional content the development seed draws from, copied from seedDevDatabase.ts. |
| `scripts/sitemap.blood` | 83 | tested | The site's sitemaps. |
| `scripts/unit_sync.blood` | 239 | tested | Brings the units table in line with a handbook scrape, and describes a scrape for reviewers. |
| `server/app.blood` | 115 | tested | The HTTP app. |
| `server/main.blood` | 98 | run | The binary |
| `server/server_tests.blood` | 49 | tested | The guards in front of every handler, in memory. |
| `shared/config.blood` | 34 | tested | Settings the backend reads from its environment (backend/.env.template), behind a service so tests can set them. |
| `shared/csrf.blood` | 46 | tested | CSRF tokens the way `csurf` makes them |
| `shared/error.blood` | 41 | tested | Failures that become HTTP answers. |
| `shared/id.blood` | 31 | tested | Document ids. |
| `shared/request.blood` | 39 | tested | Small readers over `http.Request` |
| `shared/session.blood` | 53 | tested | Who a request comes from. |
| `shared/testing.blood` | 5 | tested | Helpers for tests that call the app in memory. |
| `units/handlers.blood` | 119 | tested | `/api/v2/units`. |
| `units/model.blood` | 71 | tested | The unit document as the API returns it. |
| `units/query.blood` | 73 | tested | Filter and sort options for the unit list. |
| `units/repository.blood` | 128 | tested | Unit storage. |
| `units/tags.blood` | 35 | tested | Unit tags. |
| `units/tags_tests.blood` | 30 | tested | The most-reviews tag, in memory. |
| `units/units_tests.blood` | 39 | tested | The first end-to-end slice |
| `units/update.blood` | 116 | tested | The admin edit of one unit. |
| `units/update_tests.blood` | 43 | tested | The admin unit edit, in memory. |
| `users/cloudinary.blood` | 136 | tested | Image storage on Cloudinary's REST API. |
| `users/google.blood` | 76 | tested | Google sign-in. |
| `users/handlers.blood` | 193 | tested | `/api/v2/users`. |
| `users/model.blood` | 29 | tested | The user document as the API returns it. |
| `users/repository.blood` | 152 | tested | User storage. |
| `users/session.blood` | 53 | tested | Refresh tokens and the two session cookies. |
| `users/users_tests.blood` | 198 | tested | Users and sessions over HTTP, in memory, with Google and Cloudinary stubbed. |
| `web/auth_page.blood` | 86 | tested | `/auth` |
| `web/changelog_data.blood` | 221 | tested | The changelog, as frontend/public/changelog.json holds it. |
| `web/forms.blood` | 74 | tested | What pages with forms share |
| `web/home.blood` | 142 | tested | `/` |
| `web/icons.blood` | 39 | tested | Line icons on a 24 by 24 grid, standing in for PrimeIcons and Bootstrap Icons. |
| `web/info.blood` | 205 | tested | About, terms, privacy, changelog and the error page. |
| `web/jobs_page.blood` | 273 | tested | `/jobs` |
| `web/legal.blood` | 445 | tested | The terms and privacy pages, word for word from terms-and-conds.component.html and privacy.component.html. |
| `web/page.blood` | 214 | tested | The page frame every rendered page shares |
| `web/profile_page.blood` | 220 | tested | `/user/{username}` |
| `web/review_card.blood` | 315 | tested | One review |
| `web/routes.blood` | 105 | tested | The rendered pages and their form actions. |
| `web/similarity.blood` | 55 | tested | How alike two names are, for finding a job's logo. |
| `web/styles.blood` | 599 | tested | The stylesheet of every page, condensed from styles.scss and the component styles. |
| `web/unit_card.blood` | 227 | tested | The unit card of the home page and the unit list. |
| `web/unit_list.blood` | 294 | tested | `/list` |
| `web/unit_map.blood` | 200 | tested | `/map/{unitcode}` |
| `web/unit_page.blood` | 309 | tested | `/unit/{unitcode}` |
| `web/web_second_tests.blood` | 246 | tested | The unit, sign-in, profile and jobs pages and their form actions, in memory. |
| `web/web_tests.blood` | 127 | tested | The pages over HTTP, in memory. |

## Approximated

- **Database:** SQLite tables instead of MongoDB. Malformed ids answer 404, where Mongoose gives 500. Missing offerings come back as `[]`, not null. There is no `__v`.
- **Validation messages:** close to Mongoose's, not identical.
- **Google sign-in:** ID tokens are checked through Google's `tokeninfo` endpoint. The page uses Google's redirect flow instead of its script.
- **Pages:** rendered on the server with full page loads. Filters apply on submit, and saved preferences are gone.
- **Pathways map:** a static SVG with one column per kind of unit. No zoom, drag or force layout.
- **Jobs board:** Notion table metadata is cached for 7 days instead of being kept in memory.
- **Seeding and sync:** the seed's local-host guard is gone, because the database is a local file.
- **HTTP client:** one request at a time. Blood's pooled client forks workers that this app's layers can't cross into, and the native build refuses that.

## Faked or never tried

- Every outside service (Google, Notion, Cloudinary, Gemini, Upstash, GitHub, the Monash handbook, MonPlan) is only answered by a stub in tests.
- Google sign-in also needs `/auth/google` registered as a redirect address with Google. This port did not do that.

## Missing

- Logo upload form on the jobs board (its API is written).
- Avatar cropping, toasts, keyboard shortcuts, the click effect and Vercel analytics.
- Separate `og:title` and Twitter tags.
- Most console logging.
- Images and fonts, which the pages load from the live site.

Grade Calculator, Global Chat and Course Planner have no code in the original, so there was nothing to port.
