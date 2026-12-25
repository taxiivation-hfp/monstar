// Walks through the live demo in Chromium at phone, tablet and desktop width.
// Writes screenshots and results.json to demo/shots, and fails if a check does.
//
//   DEMO_URL=https://.../monstar/ node demo/check.mjs
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const url = process.env.DEMO_URL;
const shots = path.join(import.meta.dirname, 'shots');
fs.mkdirSync(shots, { recursive: true });

const VIEWPORTS = [
  { name: 'phone', width: 390, height: 844, isMobile: true, hasTouch: true },
  { name: 'tablet', width: 768, height: 1024, hasTouch: true },
  { name: 'desktop', width: 1440, height: 900 },
];
const FORBIDDEN = /(^|\.)(wired\.org\.au|accounts\.google\.com|vercel\.app)$/;

// Angular logs what a component throws as "ERROR TypeError: ..."
const FATAL = /^(forbidden|uncaught|ERROR \w*Error):|501|no answer|NG0/;
// On main too: the last step of a review focuses a p-button as if it were an
// element (write-review-unit.component.ts). Take this out once it is fixed
const KNOWN = /reading 'focus'/;

const results = [];
const hosts = new Set();
const browser = await chromium.launch();

for (const { name: size, width, height, ...device } of VIEWPORTS) {
  const context = await browser.newContext({
    viewport: { width, height },
    ...device,
  });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  const problems = [];
  page.on('request', (request) => {
    const target = new URL(request.url());
    if (!target.protocol.startsWith('http')) return;
    hosts.add(target.host);
    if (FORBIDDEN.test(target.host) || target.pathname.startsWith('/api/'))
      problems.push(`forbidden: ${request.url()}`);
  });
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(message.text());
  });
  page.on('pageerror', (error) => problems.push(`uncaught: ${error.message}`));

  const shot = (name) =>
    page.screenshot({ path: path.join(shots, `${size}-${name}.png`) });
  // The navbar is on every page. A missing provider in it leaves it empty
  const go = async (to) => {
    await page.goto(url + to, { waitUntil: 'load' });
    await page.locator('app-navbar .navbar-brand').waitFor();
  };
  const check = async (name, run) => {
    problems.length = 0;
    let error = '';
    try {
      const note = await run();
      results.push({ size, name, ok: true, note, problems: [...problems] });
    } catch (e) {
      error = e.message.split('\n').slice(0, 3).join(' ');
      await shot(`FAILED-${name.replace(/\W+/g, '-')}`).catch(() => {});
      results.push({ size, name, ok: false, error, problems: [...problems] });
    }
    console.log(
      error ? 'FAIL' : 'ok  ',
      size,
      name,
      error,
      problems.join(' | ')
    );
  };
  const expect = (actual, what) => {
    if (!actual) throw new Error(`expected ${what}`);
  };
  const total = async () => {
    await page.locator('.unit-card-wrapper').first().waitFor();
    return page.locator('.results h2').innerText();
  };

  await check('home', async () => {
    await go('');
    // The carousel keeps hidden copies at both ends, and phones do not show it
    const card =
      size === 'phone'
        ? page.locator('.see-more-button-row button')
        : page.locator('app-unit-card').locator('visible=true').first();
    await card.waitFor();
    expect(
      /noindex/.test(
        await page.locator('meta[name=robots]').getAttribute('content')
      ),
      'noindex'
    );
    await page.locator('#demo-banner a').waitFor();
    await shot('home');
    await card.scrollIntoViewIfNeeded();
    await page.waitForTimeout(400);
    await shot('home-units');
  });

  await check('unit list filters', async () => {
    await go('list');
    const all = await total();
    await shot('list');
    await page
      .locator('.tile')
      .filter({ hasText: /IT|Information/ })
      .first()
      .click();
    await page.waitForTimeout(500);
    const it = await total();
    expect(it !== all, 'fewer units for one faculty');
    await page.locator('.segments button', { hasText: '2' }).click();
    await page.waitForTimeout(500);
    const second = await total();
    expect(second !== it, 'fewer units for one year level');
    await shot('list-filtered');
    await page.reload();
    expect((await total()) === second, 'the same filters after a reload');
    await page.locator('button.clear').click();
    await page.waitForTimeout(500);
    expect((await total()) === all, 'every unit after clearing');
    return `${all}, ${it}, ${second}`;
  });

  await check('teaching period, campus and sort menus', async () => {
    await page.locator('p-multiselect').first().click();
    await page.locator('.p-multiselect-items').waitFor();
    await shot('list-periods');
    await page
      .locator('.p-multiselect-item', { hasText: 'Research quarter 1' })
      .click();
    await page.keyboard.press('Escape');
    await page.waitForTimeout(500);
    const quarter = await total();
    await page.locator('button.clear').click();
    await page.waitForTimeout(500);
    await page.locator('p-dropdown#sortByDropdown').click();
    await page.locator('.p-dropdown-item', { hasText: 'Highest' }).click();
    await page.waitForTimeout(500);
    await total();
    expect(page.url().includes('sort=Highest'), 'the sort in the address');
    return quarter;
  });

  await check('search', async () => {
    await page.locator('#searchInput').fill('algorithms');
    await page.waitForTimeout(1200);
    const found = await total();
    await shot('list-search');
    await page.locator('#searchInput').fill('zzzz');
    await page.locator('.no-results-container').waitFor();
    return found;
  });

  await check('unit page, signed out', async () => {
    await go('unit/fit3171');
    await page.locator('app-review-card .review-card').first().waitFor();
    expect((await page.title()).includes('FIT3171'), 'FIT3171 in the title');
    await shot('unit');
  });

  await check('review sort keeps its selection (#522)', async () => {
    await page.getByRole('button', { name: 'Sort' }).click();
    const options = page.locator('.p-listbox-item');
    await options.nth(1).click();
    await page.keyboard.press('Escape');
    await page.waitForTimeout(400);
    if (!(await options.first().isVisible()))
      await page.getByRole('button', { name: 'Sort' }).click();
    await options.first().waitFor();
    const picked = page.locator('.p-listbox-item.p-highlight');
    await shot('unit-sort');
    const [label, second] = [
      await picked.allInnerTexts(),
      await options.nth(1).innerText(),
    ];
    expect(label.length === 1 && label[0] === second, `${second} selected`);
    await options.nth(1).click();
    await page.waitForTimeout(300);
    const again = await picked.allInnerTexts();
    expect(
      !again.length || again[0] === second,
      'the selection to stay after picking it again'
    );
    return second.trim();
  });

  await check('title resets when leaving a page (#523)', async () => {
    const titles = [];
    for (const from of ['unit/fit3171', 'jobs']) {
      await go(from);
      await page.waitForFunction(() => !/unofficial/.test(document.title));
      const before = await page.title();
      // Leaves inside the app, without loading the page again
      await page.evaluate(
        (target) => {
          history.pushState(null, '', target);
          dispatchEvent(new PopStateEvent('popstate'));
        },
        new URL(url).pathname + 'auth'
      );
      await page.locator('.auth-card').waitFor();
      const after = await page.title();
      expect(before !== after, `another title than ${before}`);
      titles.push(`${before} -> ${after}`);
    }
    return titles.join('; ');
  });

  await check('sign in as the demo student', async () => {
    await go('auth');
    const button = page.getByRole('button', { name: 'Demo student' });
    await button.waitFor();
    expect((await page.locator('input').count()) === 0, 'no input field');
    expect(
      !(await page.locator('body').innerText()).includes('Sign in with Google'),
      'no Google button'
    );
    await page.waitForTimeout(500);
    await shot('auth');
    await button.click();
    await page.waitForURL('**/list*');
    await page.locator('.bell .count').waitFor();
    await page.reload();
    await page.locator('.bell .count').waitFor();
  });

  const mine = page.locator('app-review-card', {
    hasText: 'Checked by a robot',
  });

  await check('write a review', async () => {
    await go('unit/fit3171');
    await page.locator('app-review-card .review-card').first().waitFor();
    await page.locator('.actions button', { hasText: 'Review' }).click();
    const next = async () => {
      if (size === 'desktop') await page.locator('.right-nav button').click();
      else await page.locator('.next-button button').click();
      await page.waitForTimeout(700);
    };
    await page.locator('#reviewTitle').fill('Checked by a robot');
    await page.waitForTimeout(400);
    await shot('write');
    await next();
    await page
      .locator('#reviewDescription')
      .fill('Written by the demo check. FIT1045 comes first.');
    await next();
    await next();
    await next();
    for (let i = 0; i < 3; i++) {
      const star = page.locator('.p-dialog .star').nth(3);
      const box = await star.boundingBox();
      if (size === 'desktop')
        await star.click({ position: { x: box.width * 0.4, y: 8 } });
      else await star.tap();
      await page.waitForTimeout(200);
      if (i === 0) await shot('write-stars');
      await next();
    }
    await page
      .locator('.p-dialog')
      .getByRole('button', { name: 'Post' })
      .click();
    await mine.first().waitFor();
    await mine.first().scrollIntoViewIfNeeded();
    await page.waitForTimeout(600);
    await shot('written');
    await page.reload();
    await mine.first().waitFor();
  });

  await check('like a review', async () => {
    const card = page
      .locator('app-review-card')
      .filter({ hasNotText: 'demo_student' })
      .first();
    const count = card.locator('.thumb-buttons span').first();
    const before = Number(await count.innerText());
    const thumb = card.locator('.pi-thumbs-up-fill');
    await thumb.click();
    await page.waitForTimeout(600);
    expect(Number(await count.innerText()) === before + 1, 'one like more');
    await shot('liked');
    await page.reload();
    await count.waitFor();
    expect(Number(await count.innerText()) === before + 1, 'it after a reload');
    await thumb.click();
    await page.waitForTimeout(600);
    expect(Number(await count.innerText()) === before, 'the like gone again');
  });

  await check('notifications', async () => {
    const cards = page.locator('app-notification-card');
    await page.locator('.bell').click();
    await cards.first().waitFor();
    const before = await cards.count();
    expect(
      (await cards.first().innerText()).includes('FIT3171'),
      'the like of the new review first'
    );
    await page.waitForTimeout(300);
    await shot('notifications');
    await cards.last().locator('.dismiss').click();
    await page.waitForTimeout(500);
    expect((await cards.count()) === before - 1, 'one notification less');

    await page.evaluate(() =>
      sessionStorage.setItem('demo-fail', 'POST /notifications/clear')
    );
    await page.locator('.panel .clear').click();
    await page.getByText('Notifications not cleared').first().waitFor();
    await page.waitForTimeout(500);
    await shot('notifications-failed');
    expect((await cards.count()) === before - 1, 'the list still there');
    await page.evaluate(() => sessionStorage.removeItem('demo-fail'));
    // The panel closes on a click outside it, such as one on the toast
    if (!(await page.locator('.panel .clear').isVisible()))
      await page.locator('.bell').click();
    await page.locator('.panel .clear').click();
    await page.locator('.panel .empty').waitFor();
    return `${before} at first`;
  });

  await check('delete a review', async () => {
    await page.keyboard.press('Escape');
    await page.reload();
    await mine.first().waitFor();
    await mine.first().scrollIntoViewIfNeeded();
    await mine.first().hover();
    await mine.first().getByRole('button', { name: 'Review options' }).click();
    await page.getByRole('menuitem', { name: 'Delete' }).click();
    const confirm = page.locator('.p-confirm-popup');
    await confirm.waitFor();
    await page.waitForTimeout(300);
    await shot('delete');
    await confirm.getByRole('button', { name: 'Delete' }).click();
    await mine.first().waitFor({ state: 'detached' });
    await page.reload();
    await page.locator('app-review-card .review-card').first().waitFor();
    expect((await mine.count()) === 0, 'it gone after a reload');
  });

  await check('unit map', async () => {
    await go('map/fit3171');
    await page.locator('ngx-graph g.node').nth(2).waitFor();
    await page.waitForTimeout(1200);
    await shot('map');
    return `${await page.locator('ngx-graph g.node').count()} nodes`;
  });

  await check('unit map: loading, failure and 404 (#526)', async () => {
    await page.evaluate(() =>
      sessionStorage.setItem('demo-fail', 'GET /units/fit3171')
    );
    await go('map/fit3171');
    await page.getByText('This map could not be loaded').waitFor();
    await shot('map-failed');
    await page.evaluate(() => sessionStorage.removeItem('demo-fail'));

    // Holds back the unit data, so the loading state stays
    await page.route('**/demo/units.json', async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 3000));
      await route.continue().catch(() => {}); // the page has moved on
    });
    // Without the wait for `load`, which comes after the data
    await page.goto(url + 'map/fit3171', { waitUntil: 'commit' });
    await page.getByText('Loading Unit Map').waitFor();
    await shot('map-loading');
    await page.unroute('**/demo/units.json');

    await go('map/abc9999');
    await page.locator('app-not-found').waitFor();
    expect(page.url().endsWith('/map/abc9999'), 'the address unchanged');
    await shot('map-404');
  });

  await check('AI overview date on a narrow phone (#522)', async () => {
    if (size !== 'phone') return 'phone only';
    await page.setViewportSize({ width: 340, height: 700 });
    await go('unit/fit1045');
    const date = page.locator('.ai-overview-date');
    await date.scrollIntoViewIfNeeded();
    const text = (await date.innerText()).trim();
    await shot('ai-date-340');
    await page.setViewportSize({ width, height });
    expect(/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(text), `a short date, not ${text}`);
    return text;
  });

  for (const [to, selector] of [
    ['user/demo_student', '.profile-panel'],
    ['jobs', 'app-jobs-board'],
    ['about', 'app-about'],
    ['changelog', 'app-changelog'],
    ['privacy', 'app-privacy'],
    ['terms-and-conditions', 'app-terms-and-conds'],
    ['no-such-page', 'app-not-found'],
  ])
    await check(`page ${to}`, async () => {
      await go(to);
      await page.locator(selector).first().waitFor();
      await page.waitForTimeout(800);
      await shot(`page-${to.replace(/\W/g, '-')}`);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - innerWidth
      );
      return overflow > 0 ? `${overflow}px wider than the screen` : undefined;
    });

  await check('sign out', async () => {
    await go('user/demo_student');
    await page.locator('app-logout-button').click();
    await page.waitForURL(url);
    expect((await page.locator('.bell').count()) === 0, 'no bell');
  });

  await check('sign out on all devices', async () => {
    await go('auth');
    await page.getByRole('button', { name: 'Demo student' }).click();
    await page.locator('.bell .count').waitFor();
    await go('user/demo_student');
    const button = page.getByRole('button', { name: 'Logout on all devices' });
    await button.waitFor();
    await shot('all-devices');
    await button.click();
    await page.waitForURL(url);
    expect((await page.locator('.bell').count()) === 0, 'no bell');
    await page.reload();
    await page.locator('app-navbar .navbar-brand').waitFor();
    await page.waitForTimeout(500);
    expect(
      (await page.locator('.bell').count()) === 0,
      'no bell after a reload'
    );
  });

  await context.close();
}

await browser.close();
fs.writeFileSync(
  path.join(shots, 'results.json'),
  JSON.stringify({ url, hosts: [...hosts], results }, null, 2)
);
console.log('hosts:', [...hosts].join(', '));
const bad = results.filter(
  (r) => !r.ok || r.problems.some((p) => FATAL.test(p) && !KNOWN.test(p))
);
console.log(`${results.length - bad.length} of ${results.length} checks pass`);
process.exit(bad.length ? 1 : 0);
