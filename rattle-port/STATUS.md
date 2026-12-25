# Status

**Nothing here is proved, and nothing has been compiled by Rattle.** Its compiler needs x86-64 Linux and 32 GiB of memory. This was written on Windows from the language's docs and examples, and the weaker checks in [NOTES.md](NOTES.md) have mostly not run either.

| Level | Meaning | Files |
|---|---|---|
| proved | AnTT accepted the theorems in `specs/` | 0 |
| compiles | Rattle's compiler accepted it | 0 |
| parses | Rattle's grammar accepted it | 0 |
| unchecked | None of these | all |

One weaker result: with its contracts stripped, `cache` compiled as Rust and its 6 tests passed, once. That says nothing about its contracts. No other crate's tests have run.

So a `requires`, `ensures` or theorem here is a claim that someone wrote down. Expect many files to need fixes the first time a tool reads them.

There are 15,269 lines of Rattle and 2,460 lines of AnTT in 16 crates.

## Crates

| Crate | Style | Translated | Faked, left out or different |
|---|---|---|---|
| `cache` | contracts | Keys, date keys, patterns, expiry, what `getOrSet` does | The Melbourne offset is an argument. |
| `catalogue` | contracts | Filter, four sort orders, paging, card labels | `select` and `arrange` claim less than they should (TODO). ASCII case only. |
| `identity` | contracts | Email and username rules, expiry, who may change an account | No signing or hashing. |
| `json` | Rust dialect | Parser and writer | Nothing faked. |
| `pathways` | contracts | Nodes and edges of the unit map | No layout. Edge kinds have no clause. |
| `periods` | contracts | The table of teaching periods, short names, no repeats | Lengths are in bytes. |
| `ratings` | contracts | Averages, stars and clicks | That an average is at most 5000 has no law yet. |
| `reactions` | contracts | The like and dislike rules, the limit of the most liked, who may edit | No database writes. |
| `requisites` | contracts | Unit codes, requisite groups, merging | Nested containers have no contract (TODO). |
| `scraper` | Rust dialect | Every step of the Go scraper, with workers and retries | **Faked:** there is no TLS, so pages are canned. No program, only a library. |
| `server` | Rust dialect | HTTP, middleware, the six API routers, the pages and their forms | No uploads, Swagger or static files. |
| `server_main` | Rust dialect | The program that listens on 127.0.0.1 | **Faked:** anyone can sign in as anyone. |
| `services` | Rust dialect | Reviews, units, tags, sync, users, notifications, jobs, logos, AI overview, sitemap, seed | **Faked:** Google, Notion, Gemini, Cloudinary, Redis, token signing and hashing. All are insecure. |
| `similarity` | contracts | Dice score and the choice of a logo | Bytes, not UTF-16 units. ASCII case only. |
| `store` | Rust dialect | Models and queries | **Faked:** the database is vectors in memory. Nothing is saved. |
| `web` | Rust dialect | All 12 routes as HTML pages, with links and forms | No styles or scripts. No text of the terms and privacy pages. The map has no real layout. |

Broken: nothing is known to be broken, because nothing has run. The smaller gaps are marked `TODO` in the code.

## Files

"Rust" means that it compiled as Rust with its contracts stripped, and its tests passed.

| File | Lines | Level | Rust |
|---|---|---|---|
| `crates/cache/src/lib.rt` | 331 | unchecked | passed |
| `crates/catalogue/src/lib.rt` | 515 | unchecked | not run |
| `crates/identity/src/lib.rt` | 263 | unchecked | not run |
| `crates/json/src/lib.rt` | 460 | unchecked | not run |
| `crates/pathways/src/lib.rt` | 257 | unchecked | not run |
| `crates/periods/src/lib.rt` | 208 | unchecked | not run |
| `crates/ratings/src/lib.rt` | 98 | unchecked | not run |
| `crates/reactions/src/lib.rt` | 199 | unchecked | not run |
| `crates/requisites/src/codes.rt` | 86 | unchecked | not run |
| `crates/requisites/src/lib.rt` | 361 | unchecked | not run |
| `crates/requisites/src/scan.rt` | 187 | unchecked | not run |
| `crates/scraper/src/fetch.rt` | 132 | unchecked | not run |
| `crates/scraper/src/format.rt` | 362 | unchecked | not run |
| `crates/scraper/src/go.rt` | 237 | unchecked | not run |
| `crates/scraper/src/index.rt` | 159 | unchecked | not run |
| `crates/scraper/src/lib.rt` | 491 | unchecked | not run |
| `crates/scraper/src/process.rt` | 162 | unchecked | not run |
| `crates/scraper/src/scrape.rt` | 269 | unchecked | not run |
| `crates/server/src/app.rt` | 312 | unchecked | not run |
| `crates/server/src/cookies.rt` | 54 | unchecked | not run |
| `crates/server/src/csrf.rt` | 38 | unchecked | not run |
| `crates/server/src/http.rt` | 356 | unchecked | not run |
| `crates/server/src/json_views.rt` | 364 | unchecked | not run |
| `crates/server/src/lib.rt` | 312 | unchecked | not run |
| `crates/server/src/pages.rt` | 385 | unchecked | not run |
| `crates/server/src/routes.rt` | 414 | unchecked | not run |
| `crates/server_main/src/main.rt` | 130 | unchecked | not run |
| `crates/services/src/ai_overview.rt` | 196 | unchecked | not run |
| `crates/services/src/dates.rt` | 79 | unchecked | not run |
| `crates/services/src/error.rt` | 77 | unchecked | not run |
| `crates/services/src/external.rt` | 269 | unchecked | not run |
| `crates/services/src/input.rt` | 104 | unchecked | not run |
| `crates/services/src/jobs.rt` | 415 | unchecked | not run |
| `crates/services/src/lib.rt` | 558 | unchecked | not run |
| `crates/services/src/notifications.rt` | 64 | unchecked | not run |
| `crates/services/src/org_logos.rt` | 29 | unchecked | not run |
| `crates/services/src/reviews.rt` | 286 | unchecked | not run |
| `crates/services/src/seed.rt` | 220 | unchecked | not run |
| `crates/services/src/sitemap.rt` | 79 | unchecked | not run |
| `crates/services/src/tags.rt` | 43 | unchecked | not run |
| `crates/services/src/tokens.rt` | 78 | unchecked | not run |
| `crates/services/src/unit_sync.rt` | 355 | unchecked | not run |
| `crates/services/src/units.rt` | 185 | unchecked | not run |
| `crates/services/src/users.rt` | 239 | unchecked | not run |
| `crates/similarity/src/lib.rt` | 248 | unchecked | not run |
| `crates/store/src/lib.rt` | 184 | unchecked | not run |
| `crates/store/src/model.rt` | 170 | unchecked | not run |
| `crates/store/src/notifications.rt` | 63 | unchecked | not run |
| `crates/store/src/org_logos.rt` | 43 | unchecked | not run |
| `crates/store/src/reviews.rt` | 175 | unchecked | not run |
| `crates/store/src/units.rt` | 276 | unchecked | not run |
| `crates/store/src/users.rt` | 163 | unchecked | not run |
| `crates/web/src/about.rt` | 92 | unchecked | not run |
| `crates/web/src/auth.rt` | 36 | unchecked | not run |
| `crates/web/src/changelog.rt` | 109 | unchecked | not run |
| `crates/web/src/context.rt` | 98 | unchecked | not run |
| `crates/web/src/forms.rt` | 83 | unchecked | not run |
| `crates/web/src/home.rt` | 154 | unchecked | not run |
| `crates/web/src/html.rt` | 141 | unchecked | not run |
| `crates/web/src/jobs.rt` | 314 | unchecked | not run |
| `crates/web/src/legal.rt` | 48 | unchecked | not run |
| `crates/web/src/lib.rt` | 203 | unchecked | not run |
| `crates/web/src/not_found.rt` | 16 | unchecked | not run |
| `crates/web/src/notifications.rt` | 94 | unchecked | not run |
| `crates/web/src/options.rt` | 74 | unchecked | not run |
| `crates/web/src/query.rt` | 107 | unchecked | not run |
| `crates/web/src/review_card.rt` | 162 | unchecked | not run |
| `crates/web/src/review_form.rt` | 175 | unchecked | not run |
| `crates/web/src/route.rt` | 87 | unchecked | not run |
| `crates/web/src/seo.rt` | 157 | unchecked | not run |
| `crates/web/src/shell.rt` | 101 | unchecked | not run |
| `crates/web/src/text.rt` | 176 | unchecked | not run |
| `crates/web/src/unit_card.rt` | 76 | unchecked | not run |
| `crates/web/src/unit_list.rt` | 188 | unchecked | not run |
| `crates/web/src/unit_map.rt` | 168 | unchecked | not run |
| `crates/web/src/unit_overview.rt` | 292 | unchecked | not run |
| `crates/web/src/unit_query.rt` | 265 | unchecked | not run |
| `crates/web/src/user_profile.rt` | 113 | unchecked | not run |
| `crates/cache/specs/Laws.antt` | 147 | unchecked |  |
| `crates/cache/specs/Lib.antt` | 85 | unchecked |  |
| `crates/catalogue/specs/Laws.antt` | 210 | unchecked |  |
| `crates/catalogue/specs/Lib.antt` | 155 | unchecked |  |
| `crates/identity/specs/Laws.antt` | 181 | unchecked |  |
| `crates/identity/specs/Lib.antt` | 92 | unchecked |  |
| `crates/pathways/specs/Laws.antt` | 68 | unchecked |  |
| `crates/pathways/specs/Lib.antt` | 55 | unchecked |  |
| `crates/periods/specs/Laws.antt` | 181 | unchecked |  |
| `crates/periods/specs/Lib.antt` | 117 | unchecked |  |
| `crates/ratings/specs/Laws.antt` | 34 | unchecked |  |
| `crates/ratings/specs/Lib.antt` | 31 | unchecked |  |
| `crates/reactions/specs/Laws.antt` | 136 | unchecked |  |
| `crates/reactions/specs/Lib.antt` | 84 | unchecked |  |
| `crates/requisites/specs/Laws.antt` | 314 | unchecked |  |
| `crates/requisites/specs/Lib.antt` | 211 | unchecked |  |
| `crates/similarity/specs/Laws.antt` | 239 | unchecked |  |
| `crates/similarity/specs/Lib.antt` | 120 | unchecked |  |

## Tools

| File | Lines | State |
|---|---|---|
| `tools/build-antt.sh` | 10 | never run |
| `tools/check-rust.sh` | 26 | ran once, edited slightly since |
| `tools/check-specs.sh` | 22 | never run |
| `tools/check-syntax.py` | 67 | never run |
| `tools/env.sh` | 8 | works |
| `tools/strip.py` | 44 | works |
| `toolchain/antt-windows.patch` | 61 | applies, never compiled |
| `toolchain/shims/libc/src/lib.rs` | 208 | never compiled |
| `toolchain/shims/mimalloc/src/lib.rs` | 19 | never compiled |
