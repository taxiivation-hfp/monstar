// The main tasks of the site with nothing but a keyboard, on the live demo, at
// desktop and phone width. Each says how many keys it took, what a screen reader
// would hear, and where it got stuck.
//
//   DEMO_URL=https://.../monstar/ node demo/keyboard.mjs
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const base = process.env.DEMO_URL;
const out = path.join(import.meta.dirname, 'shots-keyboard');
fs.mkdirSync(out, { recursive: true });

const LOST = /FOCUS LOST|FOCUS LEFT|NO RATING CONTROL|PANEL CLOSED|INVISIBLE/;

const INIT = () => {
  // Keeps what live regions said, which a screen reader reads out
  window.__live = [];
  const LIVE =
    '[aria-live=polite],[aria-live=assertive],[role=status],[role=alert],[role=log]';
  new MutationObserver((records) => {
    for (const { target, addedNodes } of records)
      for (const node of [target, ...addedNodes]) {
        const el = node instanceof Element ? node : node.parentElement;
        const regions = [
          el?.closest?.(LIVE),
          ...(node !== target && el?.querySelectorAll
            ? el.querySelectorAll(LIVE)
            : []),
        ];
        for (const region of regions) {
          const text = region?.textContent.replace(/\s+/g, ' ').trim();
          if (text && window.__live.at(-1) !== text) window.__live.push(text);
        }
      }
  }).observe(document, { childList: true, subtree: true, characterData: true });
};

const browser = await chromium.launch();
let signedInState;
async function open({ width, height = 844, signedIn }) {
  const context = await browser.newContext({
    viewport: { width, height },
    storageState: signedIn ? signedInState : undefined,
  });
  await context.addInitScript(INIT);
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  page.go = async (to) => {
    await page.goto(base + to, { waitUntil: 'load' });
    await page.locator('app-navbar .navbar-brand').waitFor();
    await page.evaluate(() => document.querySelector('#demo-banner')?.remove());
    await page.addStyleTag({
      content: 'html,body{scroll-behavior:auto!important}',
    });
    await page.waitForTimeout(1500);
  };
  return page;
}

{
  const page = await open({ width: 1280 });
  await page.go('auth');
  await page.getByRole('button', { name: 'Demo student' }).click();
  await page.locator('.bell').waitFor();
  await page.waitForTimeout(500);
  signedInState = await page.context().storageState();
  await page.context().close();
}

const describe = () => {
  const el = document.activeElement;
  if (!el || el === document.body) return { tag: 'body' };
  const cls =
    typeof el.className === 'string'
      ? el.className.split(/\s+/).slice(0, 3).join('.')
      : '';
  // A rating is a see-through slider, the stars beside it show the focus
  const shown = el.closest('app-rating')?.querySelector('.stars') ?? el;
  const r = shown.getBoundingClientRect();
  const mid = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
  return {
    tag: el.localName + (el.id ? '#' + el.id : '') + (cls ? '.' + cls : ''),
    in: el.closest(
      'app-navbar,app-footer,app-review-card,app-unit-card,app-unit-review-header,app-review-form,.p-dialog,.p-carousel,p-paginator'
    )?.localName,
    text: el.textContent.replace(/\s+/g, ' ').trim().slice(0, 50),
    rect: [r.x, r.y, r.width, r.height].map(Math.round),
    onScreen:
      r.width > 0 &&
      r.height > 0 &&
      r.right > 0 &&
      r.bottom > 0 &&
      r.x < innerWidth &&
      r.y < innerHeight,
    covered: !!mid && !shown.contains(mid) && !mid.contains(shown),
    opacity: (() => {
      let o = 1;
      for (let e = shown; e; e = e.parentElement)
        o *= +getComputedStyle(e).opacity;
      return o;
    })(),
    ariaHidden: !!el.closest('[aria-hidden=true]'),
  };
};
async function axName(page) {
  const snapshot = await page
    .locator('*:focus')
    .first()
    .ariaSnapshot({ timeout: 1000 })
    .catch(() => '');
  return snapshot.split('\n')[0].replace(/^- /, '').slice(0, 120);
}

const report = [];
for (const width of [1280, 390]) {
  const run = async (name, signedIn, to, steps) => {
    const page = await open({
      width,
      height: width === 390 ? 844 : 800,
      signedIn,
    });
    const log = [];
    const say = (text) => log.push(text);
    const k = {
      page,
      say,
      width,
      key: async (key, wait = 150) => {
        await page.keyboard.press(key);
        await page.waitForTimeout(wait);
      },
      type: (text) => page.keyboard.type(text),
      focus: async () => ({
        ...(await page.evaluate(describe)),
        name: await axName(page),
      }),
      where: async (label) => {
        const f = await k.focus();
        say(
          `${label}: focus on ${f.tag} [${f.name}]${f.in ? ' in ' + f.in : ''}`
        );
        return f;
      },
      /** Tab until the focused element fits */
      tabTo: async (what, fits, max = 70, key = 'Tab') => {
        for (let i = 1; i <= max; i++) {
          await k.key(key, 25);
          const hit = await page.evaluate(fits.fn, fits.arg);
          if (hit) {
            const f = await k.focus();
            say(
              `${what}: ${i} x ${key}, [${f.name}] ${f.onScreen ? '' : 'OFF SCREEN'}${f.covered ? 'COVERED' : ''}${f.opacity < 0.1 ? 'INVISIBLE' : ''}`
            );
            return i;
          }
        }
        throw new Error(`cannot reach ${what} in ${max} x ${key}`);
      },
      live: async (label) => {
        const l = await page.evaluate(() => window.__live.splice(0));
        say(`${label} announced: ${JSON.stringify(l.slice(-6))}`);
        return l;
      },
      expect: (value, what) => {
        if (!value) throw new Error(`expected ${what}`);
      },
      shot: (n) =>
        page.screenshot({
          path: path.join(
            out,
            `${width}-${name.replace(/\W+/g, '-')}-${n}.png`
          ),
        }),
    };
    let error = '';
    try {
      await page.go(to);
      await page.evaluate(() => window.__live.splice(0));
      await steps(k);
    } catch (e) {
      error = e.message.replace(/\s+/g, ' ').slice(0, 300);
      await k.shot('STUCK').catch(() => {});
      await k.where('stuck').catch(() => {});
    }
    // What a sighted check of the end result would miss
    error ||= log.find((line) => LOST.test(line)) ?? '';
    report.push({ width, name, ok: !error, error, log });
    console.log(
      `${error ? 'STUCK' : 'done '} ${width} ${name} ${error}\n      ${log.join('\n      ')}`
    );
    await page.context().close();
  };
  const sel = (arg) => ({
    fn: (s) => !!document.activeElement?.matches(s),
    arg,
  });
  const text = (within, re) => ({
    fn: ([w, r]) => {
      const el = document.activeElement;
      const t =
        (el?.getAttribute('aria-label') ?? '') + ' ' + (el?.textContent ?? '');
      return (
        !!el &&
        el !== document.body &&
        !!el.closest(w) &&
        new RegExp(r, 'i').test(t)
      );
    },
    arg: [within, re],
  });

  await run('go to units with the menu', false, '', async (k) => {
    if (width === 390) {
      await k.tabTo(
        'menu button',
        { fn: () => !!document.activeElement?.closest('.hamburger-menu') },
        20
      );
      await k.key('Enter', 400);
      await k.where('menu open');
    }
    await k.tabTo('Units link', text('.sidebar-rail', 'Units'), 25);
    await k.shot('rail');
    await k.key('Enter', 1200);
    k.expect(
      k.page.url().endsWith('/list'),
      `the unit list, not ${k.page.url()}`
    );
    await k.where('after the page change');
    await k.live('page change');
  });

  await run('menu closes and gives focus back', false, 'about', async (k) => {
    if (width === 390)
      await k.tabTo(
        'menu button',
        { fn: () => !!document.activeElement?.closest('.hamburger-menu') },
        20
      );
    else
      await k.tabTo(
        'menu toggle',
        { fn: () => !!document.activeElement?.closest('.rail-toggle') },
        20
      );
    await k.key('Enter', 400);
    k.expect(
      await k.page.locator('.sidebar-rail.expanded').count(),
      'an open menu'
    );
    await k.where('menu open');
    await k.key('Escape', 400);
    k.expect(
      !(await k.page.locator('.sidebar-rail.expanded').count()),
      'Escape to close the menu'
    );
    const f = await k.where('menu closed');
    k.expect(f.tag !== 'body' && f.onScreen, 'focus back on the menu button');
  });

  await run('search, filter and open a unit', false, 'list', async (k) => {
    await k.tabTo('search box', sel('#searchInput'), 30);
    await k.type('fit1045');
    await k.page.waitForTimeout(1500);
    await k.live('search');
    await k.key('Control+a');
    await k.key('Delete');
    await k.page.waitForTimeout(1200);
    await k.tabTo('faculty tile', text('.tiles', 'Information|IT'), 20);
    await k.key('Space', 900);
    await k.live('faculty');
    await k.where('after faculty');
    await k.tabTo(
      'semester',
      { fn: () => !!document.activeElement?.closest('app-dropdown') },
      20
    );
    await k.key('ArrowDown', 400);
    await k.key('ArrowDown', 200);
    await k.where('semester list');
    await k.shot('semester');
    await k.key('Space', 900);
    await k.key('Escape', 400);
    await k.where('semester closed');
    await k.live('semester');
    await k.tabTo(
      'sort',
      { fn: () => !!document.activeElement?.closest('#sortByDropdown') },
      20
    );
    await k.key('ArrowDown', 400);
    await k.key('ArrowDown', 200);
    await k.shot('sort');
    await k.key('Enter', 900);
    await k.where('sorted');
    await k.live('sort');
    await k.tabTo(
      'a unit card',
      { fn: () => !!document.activeElement?.closest('app-unit-card') },
      20
    );
    await k.shot('card');
    await k.key('Enter', 1500);
    k.expect(
      k.page.url().includes('/unit/'),
      `a unit page, not ${k.page.url()}`
    );
    await k.where('unit page');
    await k.live('unit page');
  });

  await run('open the handbook page', false, 'unit/fit1045', async (k) => {
    await k.tabTo('handbook link', sel('a[href*="handbook.monash"]'), 30);
  });

  await run('sort the reviews', false, 'unit/fit1045', async (k) => {
    await k.tabTo('Sort button', text('app-unit-review-header', 'Sort'), 30);
    await k.key('Enter', 500);
    await k.where('menu open');
    await k.shot('menu');
    if (
      !(await k.page.evaluate(
        () => !!document.activeElement?.closest('[role=listbox]')
      ))
    )
      await k.tabTo(
        'an option',
        { fn: () => !!document.activeElement?.closest('[role=listbox]') },
        6
      );
    await k.key('ArrowDown');
    await k.key('ArrowDown');
    await k.key('Enter', 700);
    k.expect(
      !(await k.page.locator('[role=listbox]').count()),
      'the menu to close'
    );
    const f = await k.where('picked');
    k.expect(f.tag !== 'body', 'focus back on Sort');
  });

  await run('like a review', true, 'unit/fit1045', async (k) => {
    const card = k.page.locator('app-review-card').first();
    const count = () => card.locator('.thumb-buttons').innerText();
    const before = await count();
    await k.tabTo(
      'like button',
      {
        fn: () => {
          const c = document.activeElement?.closest('.thumb-buttons');
          return !!c;
        },
      },
      40
    );
    await k.shot('focus');
    await k.key('Enter', 700);
    const after = await count();
    const f = await k.where(
      `likes ${before.replace(/\s+/g, '/')} -> ${after.replace(/\s+/g, '/')}`
    );
    k.expect(before !== after, 'the count to change');
    k.expect(/pressed/.test(f.name), 'the pressed state');
    await k.live('like');
  });

  await run('open the author of a review', false, 'unit/fit1045', async (k) => {
    await k.tabTo(
      'author',
      { fn: () => !!document.activeElement?.closest('.user-section') },
      40
    );
    await k.key('Enter', 1200);
    k.expect(k.page.url().includes('/user/'), 'the profile');
  });

  await run('write a review', true, 'unit/fit2099', async (k) => {
    await k.tabTo(
      'Review button',
      text('app-unit-review-header', 'Review'),
      30
    );
    await k.key('Enter', 1500);
    const h = await k.where('page open');
    k.expect(/heading "Review for/.test(h.name), 'focus on the heading');
    await k.tabTo('title', sel('#reviewTitle'), 5);
    await k.type('Written with a keyboard');
    await k.key('Enter', 300);
    await k.where('description');
    await k.type('Every step without a mouse.');
    const post = { fn: () => !!document.activeElement?.matches('.submit') };
    await k.tabTo('Post, too early', post, 9);
    await k.key('Enter', 600);
    const missing = await k.where('missing');
    await k.live('missing');
    k.expect(/semester/.test(missing.name), 'focus on the first error');
    await k.shot('missing');
    await k.key('ArrowDown', 300);
    await k.key('Enter', 300);
    await k.where('semester');
    await k.key('Tab');
    await k.key('ArrowDown', 300);
    await k.key('Enter', 300);
    await k.where('year');
    await k.key('Tab');
    await k.key('ArrowDown', 300);
    await k.key('ArrowDown');
    await k.key('Enter', 300);
    const grade = await k.where('grade');
    k.expect(/grade.*HD/.test(grade.name), 'an HD picked');
    for (const step of ['contentRating', 'facultyRating', 'relevancyRating']) {
      await k.tabTo(step, sel(`#${step}`), 3);
      for (let i = 0; i < 8; i++) await k.key('ArrowRight', 30);
      await k.where('rated');
    }
    await k.tabTo('Post', post, 3);
    await k.shot('post');
    await k.key('Enter', 2000);
    const f = await k.where('posted');
    await k.live('posted');
    await k.shot('posted');
    const mine = k.page.locator('app-review-card', {
      hasText: 'Written with a keyboard',
    });
    k.expect(await mine.count(), 'the review on the page');
    k.say(
      'ratings: ' +
        (await mine
          .locator('.circle')
          .evaluateAll((a) =>
            a
              .map((c) =>
                c.className.includes('full')
                  ? 1
                  : c.className.includes('half')
                    ? 0.5
                    : 0
              )
              .join(' ')
          ))
    );
    k.expect(f.tag !== 'body', 'focus somewhere useful after posting');
  });

  await run('leave the review form', true, 'unit/fit2099', async (k) => {
    const review = text('app-unit-review-header', 'Review');
    await k.tabTo('Review button', review, 30);
    await k.key('Enter', 1500);
    await k.tabTo('title', sel('#reviewTitle'), 5);
    await k.type('Half a title');
    await k.tabTo('Back', sel('.back'), 5, 'Shift+Tab');
    await k.key('Enter', 1500);
    k.expect(k.page.url().endsWith('/unit/fit2099'), 'the unit page');
    const f = await k.where('after Back');
    k.expect(f.tag !== 'body', 'focus somewhere useful after Back');
    await k.tabTo('Review button', review, 60);
    await k.key('Enter', 1500);
    k.expect(
      (await k.page.locator('#reviewTitle').inputValue()) === 'Half a title',
      'the draft'
    );
    await k.tabTo('Discard', text('.draft', 'Discard'), 5);
    await k.key('Enter', 400);
    const d = await k.where('discarded');
    k.expect(d.tag !== 'body', 'focus somewhere useful after Discard');
  });

  await run('Escape in the review form', true, 'unit/fit2099', async (k) => {
    await k.tabTo(
      'Review button',
      text('app-unit-review-header', 'Review'),
      30
    );
    await k.key('Enter', 1500);
    await k.tabTo('title', sel('#reviewTitle'), 5);
    await k.type('Still here');
    await k.tabTo(
      'semester',
      { fn: () => !!document.activeElement?.closest('[name=semester]') },
      5
    );
    await k.key('ArrowDown', 500);
    k.expect(await k.page.locator('[role=listbox]').count(), 'an open list');
    await k.shot('semester');
    await k.key('Escape', 500);
    k.expect(
      !(await k.page.locator('[role=listbox]').count()),
      'Escape to close the list'
    );
    const f = await k.where('closed');
    k.expect(/semester/.test(f.name), 'focus back on the semester');
    await k.key('Escape', 500);
    k.expect(
      (await k.page.locator('#reviewTitle').inputValue()) === 'Still here',
      'Escape to leave the form open'
    );
  });

  await run('edit and delete my review', true, 'unit/fit1047', async (k) => {
    await k.tabTo(
      'Review options',
      { fn: () => !!document.activeElement?.matches('.top-right-button') },
      90
    );
    await k.shot('options');
    await k.key('Enter', 500);
    await k.where('menu open');
    await k.key('ArrowDown');
    await k.key('Enter', 1300);
    const e = await k.where('edit page');
    k.expect(/heading "Review for/.test(e.name), 'the edit page');
    await k.tabTo('title', sel('#reviewTitle'), 5);
    await k.key('End');
    await k.type(', edited');
    await k.tabTo(
      'Edit',
      { fn: () => !!document.activeElement?.matches('.submit') },
      20
    );
    await k.key('Enter', 2000);
    const f = await k.where('edited');
    await k.live('edited');
    await k.shot('edited');
    k.expect(f.tag !== 'body', 'focus somewhere useful after editing');
    k.expect(
      await k.page.locator('app-review-card', { hasText: ', edited' }).count(),
      'the new title'
    );
    await k.page.locator('.top-right-button').first().focus();
    await k.key('Enter', 500);
    await k.key('ArrowDown');
    await k.key('ArrowDown');
    await k.key('Enter', 700);
    const c = await k.where('confirm');
    k.expect(/Cancel/.test(c.name), 'focus on Cancel');
    await k.key('Shift+Tab');
    await k.where('delete button');
    await k.key('Enter', 1200);
    await k.live('deleted');
    const g = await k.where('deleted');
    k.expect(g.tag !== 'body', 'focus somewhere useful after deleting');
  });

  await run('read and clear notifications', true, 'about', async (k) => {
    await k.tabTo('bell', sel('.bell'), 20);
    await k.key('Enter', 500);
    await k.where('panel open');
    await k.tabTo(
      'a notification',
      { fn: () => !!document.activeElement?.closest('.panel') },
      3
    );
    await k.key('Escape', 400);
    const back = await k.where('Escape');
    if (back.tag === 'body') k.say('FOCUS LOST after Escape');
    await k.page.locator('.bell').focus();
    await k.key('Enter', 500);
    await k.tabTo('dismiss', sel('.dismiss'), 6);
    await k.key('Enter', 900);
    const f = await k.where('dismissed');
    if (f.tag === 'body') k.say('FOCUS LOST after dismiss');
    await k.live('dismissed');
    if (!(await k.page.locator('.panel').count())) {
      k.say('PANEL CLOSED');
      await k.page.locator('.bell').focus();
      await k.key('Enter', 500);
    }
    await k.page.locator('.panel .clear').focus();
    await k.key('Enter', 900);
    await k.live('cleared');
    const g = await k.where('cleared');
    k.expect(
      back.tag !== 'body' && f.tag !== 'body' && g.tag !== 'body',
      'focus to stay'
    );
  });

  await run('sign in from the navbar', false, 'about', async (k) => {
    await k.tabTo(
      'sign in',
      { fn: () => !!document.activeElement?.closest('.profile') },
      20
    );
    await k.key('Enter', 1200);
    k.expect(k.page.url().endsWith('/auth'), 'the sign-in page');
    await k.where('sign-in page');
    await k.tabTo(
      'sign-in button',
      text('app-auth-google-button', 'student'),
      40
    );
    await k.shot('button');
  });

  await run('browse as a guest', false, 'auth', async (k) => {
    await k.tabTo(
      'guest link',
      { fn: () => !!document.activeElement?.closest('.browse-as-guest-link') },
      60
    );
    await k.key('Enter', 1000);
    k.expect(!k.page.url().endsWith('/auth'), 'to leave the sign-in page');
  });

  await run('change my username', true, 'user/demo_student', async (k) => {
    await k.tabTo(
      'username',
      { fn: () => !!document.activeElement?.closest('.name-block') },
      40
    );
    await k.key('Enter', 400);
    await k.where('editing');
    await k.key('Control+a');
    await k.type('ab');
    await k.key('Enter', 700);
    await k.where('refused');
    await k.live('refused');
    await k.key('Control+a');
    await k.type('demo_keys');
    await k.key('Enter', 1500);
    await k.live('saved');
    k.expect(k.page.url().includes('demo_keys'), 'the new name');
    const f = await k.where('saved');
    k.expect(f.tag !== 'body', 'focus to stay');
  });

  await run('sign out', true, 'user/demo_student', async (k) => {
    await k.tabTo(
      'logout',
      { fn: () => !!document.activeElement?.closest('app-logout-button') },
      40
    );
    await k.shot('focus');
    await k.key('Enter', 1500);
    k.expect(!(await k.page.locator('.bell').count()), 'to be signed out');
    await k.where('signed out');
  });

  await run(
    'ask to delete the account',
    true,
    'user/demo_student',
    async (k) => {
      await k.tabTo(
        'delete account',
        {
          fn: () =>
            !!document.activeElement?.closest('app-delete-account-button'),
        },
        40
      );
      await k.key('Enter', 400);
      await k.live('confirm');
      await k.where('confirm');
      k.expect(
        await k.page.getByText('Are you sure?').count(),
        'a question first'
      );
    }
  );

  await run('read a job', false, 'jobs', async (k) => {
    await k.tabTo(
      'second job',
      {
        fn: () =>
          /Example Bank/.test(
            document.activeElement?.closest('.job-card')?.textContent ?? ''
          ),
      },
      40
    );
    await k.shot('focus');
    await k.key('Enter', 800);
    k.expect(
      /Graduate data analyst/.test(
        await k.page.locator('.jobs-board-container').innerText()
      ),
      'the details'
    );
    await k.where('details');
    await k.live('details');
    if (width === 390) {
      await k.tabTo('close', sel('.mobile-close-btn'), 12);
      await k.shot('details');
      await k.key('Enter', 600);
      const f = await k.where('closed');
      k.expect(f.tag !== 'body', 'focus back on the job');
    }
  });

  await run('use the map', false, 'map/fit3171', async (k) => {
    await k.tabTo('back', text('app-unit-map .card-container', '.*'), 40);
    const names = [];
    for (let i = 0; i < 6; i++) {
      await k.key('Tab', 40);
      names.push((await k.focus()).name);
    }
    k.say(names.join(' | '));
  });
}

await browser.close();
fs.writeFileSync(path.join(out, 'tasks.json'), JSON.stringify(report, null, 1));
const done = report.filter((task) => task.ok).length;
console.log(`${done} of ${report.length} keyboard tasks done`);
process.exit(report.length && done === report.length ? 0 : 1);
