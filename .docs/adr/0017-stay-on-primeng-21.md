---
title: Move to Angular 21 and stay on PrimeNG 21
status: accepted
date: 2026-12-25
tags: [frontend, security]
---

# Move to Angular 21 and stay on PrimeNG 21

## Context

Angular 18 gets no more security fixes, and PrimeNG 17 works only with Angular 17 and 18. Angular 21 has support until June 2027, Angular 22 until June 2028.

PrimeNG changed its licence at version 22. It now needs a licence key. The [free licence](https://primeui.dev/licenses/community) covers at most 4 developers, needs renewing every year, and does not let you publish your key for others to use. The same page points open source projects to PrimeNG 21 and earlier, which stay MIT. PrimeNG 21 accepts only Angular 21.

PrimeNG 18 also replaced its Sass themes with theme tokens that it turns into CSS in the browser.

## Decision

Run Angular 21 with PrimeNG 21 and `@primeuix/themes` 2, the last versions under the MIT licence. Never install PrimeNG versions that end in `-lts`, they have a paid licence.

- `src/app/primeng-theme.ts` sets the theme tokens, and `src/app/styles/_primeng.scss` holds what tokens can't say.
- `src/app/primeng-aura.ts` loads tokens only for the PrimeNG parts we use, to keep the download small.
- PrimeNG animates with CSS now, so `provideAnimations()` is gone.
- Unit tests stay on Karma, which Angular 21 still supports.

## Consequences

- Angular's security fixes reach us again until June 2027.
- PrimeNG 21 gets no promise of further free fixes. Before June 2027 we must replace PrimeNG, qualify for its free licence, or run it on an Angular version it does not support. Issue #491 starts by replacing its dropdowns.
- Dependabot ignores PrimeNG 22 and `@primeuix/themes` 3, so a security fix that exists only there will not open a pull request.
