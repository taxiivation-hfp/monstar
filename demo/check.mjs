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
const FATAL =
  /^(forbidden|uncaught|ERROR \w*Error):|501|no answer|NG0|status of [45]/;

// Every path that the demo's API answers a GET at
const demoApi = path.join(import.meta.dirname, 'overlay/src/demo');
const getRoutes = fs
  .readdirSync(demoApi, { recursive: true })
  .filter((file) => file.endsWith('.ts') && !file.endsWith('router.ts'))
  .flatMap((file) =>
    [
      ...fs
        .readFileSync(path.join(demoApi, file), 'utf8')
        .matchAll(/^route\('GET', '([^']+)'/gm),
    ].map(([, route]) => route)
  );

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
    if (message.type() !== 'error') return;
    const { pathname } = new URL(message.location().url || url);
    // Pages answers every deep link with 404.html and that status
    if (/status of 404/.test(message.text()) && !/\.\w+$/.test(pathname))
      return;
    // GitHub limits how often one address may ask, and runners share theirs. The
    // about page then shows its own list
    if (/status of 403/.test(message.text()) && /contributors$/.test(pathname))
      return;
    problems.push(`${message.text()} ${pathname}`);
  });
  page.on('pageerror', (error) => problems.push(`uncaught: ${error.message}`));

  const listShot = async (name) => {
    await page.locator('[role=listbox]').waitFor();
    await page.waitForTimeout(700); // It fades in, and a click leaves sparks
    await shot(name);
  };
  const shot = async (name, options) => {
    const image = await page.screenshot({
      path: path.join(shots, `${size}-${name}.png`),
      ...options,
    });
    // Shows hidden overflow, which scrollWidth leaves out
    const wide = image.readUInt32BE(16);
    if (options?.fullPage && wide > width)
      throw new Error(`the page is ${wide}px wide, the screen ${width}px`);
  };
  // The navbar is on every page. A missing provider in it leaves it empty
  const go = async (to) => {
    await page.goto(url + to, { waitUntil: 'load' });
    await page.locator('app-navbar .navbar-brand').waitFor();
  };
  const check = async (name, run) => {
    // What an earlier check picked or broke must not reach this one
    await page
      .evaluate(() => {
        for (const key of [
          'selectedFaculty',
          'selectedSemesters',
          'selectedCampuses',
          'sortBy',
        ])
          localStorage.removeItem(key);
        for (const key of Object.keys(localStorage))
          if (key.startsWith('reviewDraft:')) localStorage.removeItem(key);
        sessionStorage.removeItem('demo-fail');
      })
      .catch(() => {}); // The first page has no storage yet
    problems.length = 0;
    let error = '';
    try {
      const note = await run();
      results.push({ size, name, ok: true, note, problems: [...problems] });
    } catch (e) {
      error = e.message.replace(/\s+/g, ' ').slice(0, 900);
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

  // What the faculty tiles show: a name or a code, and a count
  const tiles = () =>
    page.locator('.tile').evaluateAll((all) =>
      all.map((tile) => {
        const text = (part) => tile.querySelector(part).innerText.trim();
        const box = (part) => tile.querySelector(part).getBoundingClientRect();
        const label = getComputedStyle(tile.querySelector('.code')).display;
        const shown = label === 'none' ? '.name' : '.code';
        return {
          coded: shown === '.code',
          label: text(shown),
          count: text('.reviewed'),
          fits:
            box(shown).right <= tile.getBoundingClientRect().right &&
            box('.reviewed').bottom <= box(shown).top + 1 &&
            box('.reviewed').left >= box('i').right,
        };
      })
    );
  const countsShown = () =>
    page.locator('.tile .reviewed', { hasText: /\d/ }).nth(9).waitFor();

  await check('faculty tiles: codes and review counts', async () => {
    if (size === 'tablet') await page.setViewportSize({ width: 820, height });
    await go('list');
    await total();
    await countsShown();
    const all = await tiles();
    await page.waitForTimeout(400);
    await shot('tiles');
    const coded = size !== 'desktop';
    expect(
      all.every((tile) => tile.coded === coded),
      coded ? 'codes' : 'names'
    );
    const bad = all.filter((tile) => !tile.fits).map((tile) => tile.label);
    expect(!bad.length, `room for the label and the count, not in ${bad}`);
    const strip = page.locator('.tiles');
    await strip.evaluate((el) => el.scrollTo(el.scrollWidth, 0));
    await page.waitForTimeout(300);
    await shot('tiles-end');

    // The same number as the list finds
    for (const [n, faculty] of [
      [5, 'Information Technology'],
      [9, 'Science'],
      [6, 'Law'],
    ]) {
      await go(`list?faculty=${encodeURIComponent(faculty)}&reviews=yes`);
      await page.locator('.results h2', { hasText: /\d/ }).waitFor();
      await countsShown();
      const found = parseInt(await page.locator('.results h2').innerText(), 10);
      expect(
        found === Number(all[n].count),
        `${all[n].count} for ${faculty}, the list has ${found}`
      );
    }
    await page.setViewportSize({ width, height });
    return all.map((tile) => `${tile.label} ${tile.count}`).join(', ');
  });

  await check('teaching period, campus and sort menus', async () => {
    await go('list');
    await total();
    await page.locator('app-dropdown').first().click();
    await listShot('list-periods');
    await page
      .locator('[role=option]', { hasText: 'Research quarter 1' })
      .click();
    await page.keyboard.press('Escape');
    await page.locator('[role=listbox]').waitFor({ state: 'detached' });
    const quarter = await total();
    await page.locator('button.clear').click();
    await page.waitForTimeout(500);
    await page.locator('app-dropdown').nth(1).click();
    await listShot('list-campuses');
    await page.keyboard.press('Escape');
    await page.locator('#sortByDropdown').click();
    await listShot('list-sort');
    await page.locator('[role=option]', { hasText: 'Highest' }).click();
    await page.waitForTimeout(500);
    await total();
    expect(page.url().includes('sort=Highest'), 'the sort in the address');
    return quarter;
  });

  await check('search', async () => {
    await go('list');
    await total();
    await page.locator('#searchInput').fill('algorithms');
    await page.waitForTimeout(1200);
    const found = await total();
    await shot('list-search');
    await page.locator('#searchInput').fill('zzzz');
    await page.locator('.no-results-container').waitFor();
    return found;
  });

  const card3171 = page.locator('[data-unit=fit3171] .reviews');
  let reviewsBefore = 0;

  await check('instant search', async () => {
    await go('list');
    await total();
    await page.waitForFunction(() => localStorage.getItem('unitIndexCached'));
    // Reads the page in the frame after each key, long before the 400 ms that
    // the backend's search waits for
    const { seen, asked } = await page.evaluate(async () => {
      const box = document.querySelector('#searchInput');
      const calls = () =>
        performance.getEntriesByName('demo GET /units/filter').length;
      const before = calls();
      const seen = [];
      for (const word of ['f', 'fi', 'fit', 'fit3', 'fit31', 'fit3171']) {
        box.value = word;
        box.dispatchEvent(new Event('input', { bubbles: true }));
        await new Promise((r) => requestAnimationFrame(() => setTimeout(r)));
        const heading = document.querySelector('.results h2').textContent;
        seen.push(heading.trim().replace(/\s+/g, ' '));
      }
      await new Promise((r) => setTimeout(r, 1000));
      return { seen, asked: calls() - before };
    });
    expect(new Set(seen).size === seen.length, `a count per key, not ${seen}`);
    expect(seen.at(-1) === '1 unit', `1 unit, not ${seen.at(-1)}`);
    expect(asked === 0, `no request to the server, not ${asked}`);
    await page.locator('#searchInput').fill('fit20');
    await page.waitForTimeout(600);
    await shot('instant');
    await page.locator('#searchInput').fill('algoritms');
    await page.waitForTimeout(600);
    const close = await total();
    expect(/close match/i.test(close), `close matches, not ${close}`);
    await shot('instant-typo');
    return `${seen.join(', ')}; algoritms: ${close}`;
  });

  await check('unit list loads on scroll and keeps the place', async () => {
    await go('list');
    await total();
    const cards = page.locator('.unit-card-wrapper');
    const first = await cards.count();
    const down = () =>
      page.evaluate(() => scrollTo(0, document.body.scrollHeight));
    for (
      let i = 0;
      i < 60 && !(await page.locator('button.more').count());
      i++
    ) {
      await down();
      await page.waitForTimeout(150);
    }
    await page.locator('button.more').waitFor();
    const button = await cards.count();
    expect(button > first, `more than the first ${first} cards`);
    await page.locator('button.more').scrollIntoViewIfNeeded();
    await page.waitForTimeout(600);
    const [end, more] = [
      await cards.last().boundingBox(),
      await page.locator('button.more').boundingBox(),
    ];
    const gap = Math.round(more.y - end.y - end.height);
    expect(gap < 150, `the last card above the button, not ${gap}px away`);
    await shot('list-more');
    await page.locator('button.more').click();
    await page.waitForTimeout(800);
    expect((await cards.count()) > button, `more than ${button} cards`);

    const card = cards.nth(60);
    const code = await card.getAttribute('data-unit');
    await card.scrollIntoViewIfNeeded();
    await page.waitForTimeout(600);
    await card.locator('a').click();
    await page.waitForURL(`**/unit/${code}`);
    await page.locator('app-unit-review-header .unit-code').first().waitFor();
    await page.goBack();
    const back = page.locator(`[data-unit=${code}]`);
    await back.waitFor();
    await page.waitForTimeout(1200);
    const { y } = await back.boundingBox();
    expect(y > -200 && y < height, `${code} in view, not at ${y}`);
    await shot('list-back');
    return `${first}, ${button}, ${code} at ${Math.round(y)}px`;
  });

  await check('instant search without the server', async () => {
    await page.evaluate(() =>
      sessionStorage.setItem('demo-fail', 'GET /units/(filter|index|live)')
    );
    try {
      await go('list?search=fit3171');
      const found = await total();
      expect(/^1\s+unit$/i.test(found.trim()), `1 unit, not ${found}`);
      return found;
    } finally {
      await page.evaluate(() => sessionStorage.removeItem('demo-fail'));
    }
  });

  await check('unit page, signed out', async () => {
    await go('unit/fit3171');
    await page.locator('app-review-card .review-card').first().waitFor();
    expect((await page.title()).includes('FIT3171'), 'FIT3171 in the title');
    await shot('unit');
  });

  await check('review sort keeps its selection (#522)', async () => {
    await go('unit/fit3171');
    await page.locator('app-review-card .review-card').first().waitFor();
    await page.getByRole('button', { name: 'Sort' }).click();
    const options = page.locator('[role=option]');
    await options.nth(1).click();
    await page.keyboard.press('Escape');
    await page.waitForTimeout(400);
    if (!(await options.first().isVisible()))
      await page.getByRole('button', { name: 'Sort' }).click();
    await options.first().waitFor();
    const picked = page.locator('[role=option][aria-selected=true]');
    await listShot('unit-sort');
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

  await check('job filters', async () => {
    await go('jobs');
    const cards = page.locator('.job-card:not(.skeleton-card)');
    await cards.first().waitFor();
    const all = await cards.count();
    const pick = async (label, option) => {
      await page.locator(`app-dropdown[label="${label}"]`).click();
      await listShot(`jobs-${label.replace(' ', '-')}`);
      await page.locator('[role=option]', { hasText: option }).click();
      await page.locator('[role=listbox]').waitFor({ state: 'detached' });
      return cards.count();
    };
    const closed = await pick('Status', /^\s*Closed\s*$/i);
    expect(closed > 0 && closed < all, `fewer than ${all} jobs, not ${closed}`);
    expect((await pick('Status', 'All')) === all, 'all jobs again');
    const graduate = await pick('Role type', /Graduate/i);
    expect(graduate > 0 && graduate < all, `some jobs, not ${graduate}`);
    return `${all} jobs, ${closed} closed, ${graduate} graduate`;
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

  await check('a link to the review form signs in first', async () => {
    const visitor = await browser.newContext({
      viewport: { width, height },
      ...device,
    });
    try {
      const tab = await visitor.newPage();
      await tab.goto(url + 'unit/fit3171/review', { waitUntil: 'load' });
      await tab.waitForURL('**/auth');
      await tab.getByRole('button', { name: 'Demo student' }).click();
      await tab.waitForURL('**/unit/fit3171/review');
      await tab.locator('#reviewTitle').waitFor();
    } finally {
      await visitor.close();
    }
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

  const openForm = async () => {
    await go('unit/fit3171');
    await page.locator('app-review-card .review-card').first().waitFor();
    await page.locator('.actions button', { hasText: 'Review' }).click();
    await page.locator('#reviewTitle').waitFor();
  };
  const title = page.locator('#reviewTitle');
  const discard = page.getByRole('button', { name: 'Discard' });
  const failing = (text) =>
    page
      .locator('.block')
      .filter({ has: page.locator('.error', { hasText: text }) });
  const rateAll = async () => {
    for (const stars of await page.locator('app-rating .stars').all()) {
      const box = await stars.boundingBox();
      const position = { x: box.width * 0.67, y: box.height / 2 };
      if (size === 'desktop') await stars.click({ position });
      else await stars.tap({ position });
    }
  };
  const answers = async () => {
    await page.waitForTimeout(100); // Angular updates the page a frame later
    return page.evaluate(() =>
      [
        ...document.querySelectorAll(
          'app-review-form :is(input, textarea, app-dropdown)'
        ),
      ].map((el) => el.value ?? el.innerText.trim())
    );
  };
  const pick = async (name, option) => {
    await page.locator(`app-dropdown[name=${name}] button`).click();
    await page.getByRole('option', { name: option, exact: true }).click();
    await page.waitForTimeout(300);
  };

  await check('review length counter', async () => {
    await openForm();
    const text = 'Weekly classes build on each other, so keep up. ';
    for (const [selector, max, near] of [
      ['#reviewTitle', 100, 95],
      ['#reviewDescription', 5000, 4900],
    ]) {
      const box = page.locator(selector);
      const block = page.locator('.block').filter({ has: box });
      await box.fill('Short');
      expect(!(await block.locator('.count').count()), 'no count yet');
      const long = text.repeat(Math.ceil(max / text.length) + 1);
      await box.fill(long.slice(0, near));
      const shown = await block.locator('.count').innerText();
      expect(shown === `${near} / ${max}`, `${near} / ${max}, not ${shown}`);
      await box.fill(long.slice(0, max + 3));
      await block.getByText('Too long').waitFor();
      expect((await box.inputValue()).length === max + 3, 'nothing cut off');
      await shot(`length-${max}`);
    }
    await page.getByRole('button', { name: 'Back', exact: true }).click();
    await page.waitForURL('**/unit/fit3171');
  });

  await check('review draft comes back after a reload', async () => {
    await openForm();
    const empty = await answers();
    await title.fill('Half a title');
    await page.locator('#reviewDescription').fill('Half a description');
    await pick('semester', 'Second semester');
    await pick('year', '2024');
    await pick('grade', 'C');
    await rateAll();
    const typed = await answers();
    const changed = typed.filter((answer, i) => answer !== empty[i]);
    expect(changed.length === 8, `8 answers, not ${changed}`);
    await page.reload();
    await discard.waitFor();
    const back = await answers();
    expect(back.join() === typed.join(), `${typed} again, not ${back}`);
    await shot('write-draft');
    await discard.click();
    expect((await answers()).join() === empty.join(), 'an empty form');
    await page.reload();
    await title.waitFor();
    expect((await answers()).join() === empty.join(), 'it to stay empty');
    expect(!(await discard.count()), 'no draft any more');
    return typed.join(' | ');
  });

  await check('review errors show beside their fields', async () => {
    await openForm();
    await page.locator('.submit').click();
    for (const [text, field] of [
      ['Add a title', '#reviewTitle'],
      ['Add a description', '#reviewDescription'],
      ['Pick a semester', '[name=semester]'],
      ['Pick a year', '[name=year]'],
    ]) {
      const block = failing(text);
      await block.locator(field).waitFor();
      const [error, box] = [
        await block.locator('.error').boundingBox(),
        await block.locator(field).boundingBox(),
      ];
      const gap = error.y - box.y - box.height;
      expect(gap >= 0 && gap < 40, `"${text}" below its field, not ${gap}px`);
    }
    expect(page.url().endsWith('/review'), 'the form still open');
    const focused = await page.evaluate(() => document.activeElement.id);
    expect(focused === 'reviewTitle', `focus on the title, not ${focused}`);
    await shot('write-errors');
    await title.fill('Good {really}');
    await failing('Remove { }').locator('#reviewTitle').waitFor();
    await title.fill('Good');
    await pick('year', '2024');
    const left = (await page.locator('.error').allInnerTexts())
      .map((text) => text.trim())
      .filter(Boolean);
    expect(
      left.join() === 'Add a description,Pick a semester',
      `only two errors left, not ${left}`
    );
  });

  await check('write a review', async () => {
    await go('list?search=fit3171');
    reviewsBefore = parseInt(await card3171.innerText(), 10);
    await openForm();
    await title.fill('Checked by a robot');
    await page
      .locator('#reviewDescription')
      .fill('Written by the demo check. FIT1045 comes first.');
    await pick('semester', 'First semester');
    await pick('year', '2025');
    await rateAll();
    await shot('write');
    await shot('write-full', { fullPage: true });
    const typed = await answers();
    await page.evaluate(() =>
      sessionStorage.setItem('demo-fail', 'POST /reviews/fit3171')
    );
    await page.locator('.submit').click();
    await page.getByText('Review not posted').waitFor();
    expect((await answers()).join() === typed.join(), 'every answer kept');
    await page.evaluate(() => sessionStorage.removeItem('demo-fail'));
    await page.locator('.submit').click();
    await page.getByText('Review submitted!').waitFor();
    await page.waitForURL('**/unit/fit3171');
    await mine.first().waitFor();
    await page.waitForTimeout(600);
    await shot('written');
    await page.reload();
    await mine.first().waitFor();
  });

  await check('unit list counts the new review', async () => {
    await go('list?search=fit3171');
    await card3171
      .filter({ hasText: `${reviewsBefore + 1} reviews` })
      .waitFor();
    return `${reviewsBefore} before`;
  });

  await check('edit a review', async () => {
    await go('unit/fit3171');
    await mine.first().waitFor();
    await mine.first().scrollIntoViewIfNeeded();
    await mine.first().getByRole('button', { name: 'Review options' }).click();
    await page.getByRole('menuitem', { name: 'Edit' }).click();
    await page.waitForURL(/\/unit\/fit3171\/review\/\w+$/);
    const address = page.url();
    await title.waitFor();
    const before = await answers();
    expect(
      before.includes('Checked by a robot') &&
        before.includes('First semester') &&
        before.includes('2025') &&
        !before.includes('0'),
      `the answers of the review, not ${before}`
    );
    await shot('edit');
    // Its text links to the unit, so only the title changes
    await title.fill('Checked by a robot, twice');
    await page.locator('.submit').click();
    await page.getByText('Review updated!').waitFor();
    await page.waitForURL('**/unit/fit3171');
    const edited = mine.filter({ hasText: 'twice' });
    await edited.waitFor();
    await page.waitForTimeout(600);
    const box = await edited.boundingBox();
    expect(box.y < height && box.y + box.height > 0, 'the review on screen');
    await shot('edited');
    await page.reload();
    await edited.waitFor();
    expect((await mine.count()) === 1, 'one review of mine');
    // A second review of a unit opens the first one
    await go('unit/fit3171/review');
    await page.waitForURL(address);
    await title.waitFor();
    expect((await title.inputValue()).endsWith('twice'), 'the new title');
  });

  await check('like a review', async () => {
    await go('unit/fit3171');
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
    await go('unit/fit3171');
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
    const toast = page.getByText('Notifications not cleared').first();
    await toast.waitFor();
    await page.waitForTimeout(500);
    await shot('notifications-failed');
    const [message, button] = [
      await page.locator('.p-toast-message').first().boundingBox(),
      await page.locator('.panel .clear').boundingBox(),
    ];
    expect(
      message.y > button.y + button.height,
      `the message (${message.y}px) below "Clear all" (${button.y}px)`
    );
    expect((await cards.count()) === before - 1, 'the list still there');
    await page.evaluate(() => sessionStorage.removeItem('demo-fail'));
    // At once, while the message is still there
    expect(await toast.isVisible(), 'the message still there');
    await page.locator('.panel .clear').click();
    await page.locator('.panel .empty').waitFor();
    return `${before} at first`;
  });

  await check('delete a review', async () => {
    await go('unit/fit3171');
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

  // The seeded marks and plan are those of the mock-ups, see seed-saves.ts
  const saves = (kind, id = 'd'.repeat(24)) => `/users/${id}/saves/${kind}`;
  const api = (method, path, body) =>
    page.evaluate(
      async ([method, path, body]) => {
        const answer = await fetch(`/api/v2${path}`, {
          method,
          body: body && JSON.stringify(body),
        });
        return { status: answer.status, body: await answer.json() };
      },
      [method, path, body]
    );
  const failSaves = () =>
    page.evaluate(() => sessionStorage.setItem('demo-fail', 'PUT /users/.*/s'));
  const stopFailing = () =>
    page.evaluate(() => sessionStorage.removeItem('demo-fail'));
  const wam = page.locator('app-grades .score .wam dd').first();
  const wamIs = (value) => wam.filter({ hasText: value }).waitFor();
  const gradesSaved = page
    .locator('app-grades .foot .status')
    .filter({ hasText: 'Saved to your account' });
  const finalMark = (code) =>
    page.getByRole('spinbutton', { name: `Final mark, ${code}` });
  const setMark = async (code, value) => {
    await finalMark(code).fill(value);
    await finalMark(code).blur();
  };
  const addUnit = async (code) => {
    await page.getByRole('combobox', { name: 'Add a unit' }).fill(code);
    await page.getByRole('option', { name: code }).first().click();
    await finalMark(code).waitFor();
  };
  const plain = async (locator) =>
    (await locator.innerText()).replace(/\s+/g, ' ').trim();

  await check('grades: the marks of the mock-up', async () => {
    await go('grades');
    await gradesSaved.waitFor();
    await wamIs('73.750');
    const score = await plain(page.locator('app-grades .score'));
    expect(/2\.917/.test(score), `a GPA of 2.917 in ${score}`);
    expect(/average 75\.9/.test(score), `an average of 75.9 in ${score}`);
    const units = await page.locator('app-grade-unit').count();
    expect(units === 16, `16 units, not ${units}`);
    await page.waitForTimeout(500);
    await shot('grades');
    await page
      .locator('app-grade-unit', { hasText: 'FIT2102' })
      .locator('.summary')
      .click();
    const story = await plain(page.locator('app-grade-unit .story'));
    expect(/70%.* 77.*74\.111/.test(story), `77 and 74.111 in ${story}`);
    const needs = await plain(page.locator('app-grade-unit .needs ol'));
    for (const need of ['15.8%', '35.8%', '55.8%', '75.8%'])
      expect(needs.includes(need), `${need} in ${needs}`);
    await page.waitForTimeout(500);
    await shot('grades-full', { fullPage: true });
    await go('user/demo_student');
    await page
      .locator('app-grades-summary')
      .filter({ hasText: '73.750' })
      .waitFor();
    await shot('grades-profile');
    return `${score} | ${story}`;
  });

  await check('grades: two devices, and what the API refuses', async () => {
    await go('grades');
    await gradesSaved.waitFor();
    const { body: before } = await api('GET', saves('grades'));
    // Another device saves a mark this page has not heard of
    const data = structuredClone(before.data);
    data.units.find((unit) => unit.code === 'FIT2107').mark = 80;
    const { version } = before;
    const other = await api('PUT', saves('grades'), { version, data });
    expect(other.status === 200, `200, not ${other.status}`);
    await setMark('FIT2109', '70');
    await page.waitForFunction(
      () =>
        document.querySelector('[aria-label="Final mark, FIT2107"]')?.value ===
        '80'
    );
    await gradesSaved.waitFor();
    const { body: after } = await api('GET', saves('grades'));
    const marks = ['FIT2107', 'FIT2109'].map(
      (code) => after.data.units.find((unit) => unit.code === code).mark
    );
    expect(marks.join() === '80,70', `both marks saved, not ${marks}`);

    const statuses = [];
    for (const [path, body] of [
      [saves('grades'), { version, data }],
      [saves('grades', 'a'.repeat(24)), { version, data }],
      [saves('grades'), { version: after.version, data: {} }],
      [saves('other'), { version, data }],
    ])
      statuses.push((await api('PUT', path, body)).status);
    expect(
      statuses.join() === '409,403,400,404',
      `each error, not ${statuses}`
    );
    // As it was, for the checks that follow
    await go('privacy');
    const again = { version: after.version, data: before.data };
    await api('PUT', saves('grades'), again);
    return `version ${version} to ${after.version}; ${statuses}`;
  });

  await check('grades: a save that fails', async () => {
    await go('grades');
    await gradesSaved.waitFor();
    await failSaves();
    await setMark('FIT2109', '70');
    await page.getByText('Not saved to your account yet').waitFor();
    await shot('grades-unsaved');
    await stopFailing();
    await page.getByRole('button', { name: 'Try now' }).click();
    await gradesSaved.waitFor();
    await setMark('FIT2109', '');
    await page.waitForTimeout(1500);
    await gradesSaved.waitFor();
    await page.reload();
    await wamIs('73.750');
  });

  const planner = page.locator('app-planner');
  const plannerReady = planner.locator('[aria-busy=false]');
  const plannerSaved = planner
    .locator('footer')
    .filter({ hasText: 'Saved to your account' });
  const summary = planner.locator('.summary');

  await check('planner: the plan of the mock-up', async () => {
    await go('planner');
    await plannerReady.waitFor();
    await plannerSaved.waitFor();
    const status = await plain(planner.locator('.top .status'));
    expect(
      status ===
        '8 units passed, 14 planned. Fill 2 gaps and you finish in Semester 2, 2028.',
      `the status of the mock-up, not ${status}`
    );
    const rules = await plain(summary);
    await page.waitForTimeout(500);
    await shot('planner');
    await shot('planner-full', { fullPage: true });
    return `${status} | ${rules}`;
  });

  await check('planner: picks a unit by its ratings', async () => {
    await go('planner');
    await plannerReady.waitFor();
    await planner.locator('.board .gap').first().click();
    const rows = planner.locator('app-slot-picker app-unit-row');
    await rows.first().waitFor();
    await page.waitForTimeout(500);
    await shot('planner-picker');
    const found = [];
    for (const row of await rows.locator('.about').all())
      found.push(await plain(row));
    const rated = await rows.locator('.rating').count();
    expect(rated >= 3, `3 rated units or more in ${found.join('; ')}`);

    await planner.locator('app-slot-picker input').fill('visualisation');
    await rows.filter({ hasText: 'FIT2179' }).waitFor();
    await page.getByRole('button', { name: 'Add FIT2179' }).click();
    const card = planner.locator('.board [data-code=FIT2179]');
    await card.waitFor();
    await page.waitForTimeout(1500);
    await plannerSaved.waitFor();
    await page.reload();
    await plannerReady.waitFor();
    await card.press('Delete');
    await card.waitFor({ state: 'detached' });
    await page.waitForTimeout(1500);
    await plannerSaved.waitFor();
    return found.join('; ');
  });

  // The page reads a shared plan once, when it opens
  const openPlan = async (placements) => {
    await page.goto('about:blank');
    await go(`planner#v=1&y=2027-3&l=24&c=Clayton&${placements}`);
    await plannerReady.waitFor();
    await planner.locator('.board .card').first().waitFor();
    await page.waitForTimeout(500);
  };

  await check('planner: a plan that fits', async () => {
    await openPlan('2027S1=FIT1045.1047.MAT1830');
    const text = await plain(summary);
    expect(/Fits the rules we have/.test(text), `that it fits, not ${text}`);
    expect(/Not checked:/.test(text), `what is not checked, not ${text}`);
    await shot('planner-fits');
  });

  await check('planner: a plan to check, and one that breaks', async () => {
    // FIT3155 needs FIT2004, which has left the handbook data
    await openPlan('2027S1=FIT1045&2028S1=FIT3155');
    const check = await plain(summary);
    expect(/1 to check/.test(check), `1 to check, not ${check}`);
    expect(!/Fits/.test(check), 'no word that it fits');
    await shot('planner-check');
    // FIT2014 before the units it needs
    await openPlan('2027S1=FIT2014&2028S1=MAT1830');
    const broken = await plain(summary);
    expect(/problem/.test(broken), `a problem, not ${broken}`);
    await shot('planner-problem');
    return `${check} | ${broken}`;
  });

  await check('planner: rules that are only text', async () => {
    await openPlan('2027S1=FIT3181');
    await planner.locator('.board .card').first().click();
    await page
      .locator('app-unit-panel .written')
      .filter({ hasText: 'Made-up demo rule' })
      .waitFor();
    await page.waitForTimeout(400);
    await shot('planner-written');
  });

  await check('planner: plans the example by itself', async () => {
    await page.goto('about:blank');
    await go('planner');
    await plannerReady.waitFor();
    await summary.locator('.fold[aria-controls=plans]').click();
    await planner
      .locator('#plans')
      .getByRole('button', { name: 'New plan' })
      .click();
    await page.getByRole('button', { name: 'Try an example' }).click();
    const found = planner.locator('.found'); // For screen readers only
    await found.waitFor({ state: 'attached', timeout: 30000 });
    await page.waitForTimeout(500);
    await shot('planner-example');
    await shot('planner-example-full', { fullPage: true });
    return `${await found.textContent()} | ${await plain(summary)}`;
  });

  for (const [to, selector] of [
    ['grades', 'app-grades'],
    ['planner', 'app-planner .board'],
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

  await check('faculty tiles count a new review', async () => {
    const { body: live } = await api('GET', '/units/live');
    const { body: index } = await api('GET', '/units/index');
    const code = index.codes.find(
      (code) => /^fit3/.test(code) && !live[code]?.[0]
    );
    const count = async () => {
      await go('list');
      await countsShown();
      await page.waitForTimeout(800);
      return Number((await tiles())[5].count);
    };
    const before = await count();
    const made = await api('POST', `/reviews/${code}/create`, {
      title: 'Counted',
      description: 'Written by the demo check.',
      semester: 'First semester',
      year: 2026,
      overallRating: 4,
      relevancyRating: 4,
      facultyRating: 4,
      contentRating: 4,
    });
    expect(made.status === 200, `the review saved, not ${made.status}`);
    const after = await count();
    expect(after === before + 1, `${before + 1}, not ${after}`);
    await api('DELETE', `/reviews/delete/${made.body._id}`);
    const again = await count();
    expect(again === before, `${before} again, not ${again}`);
    return `${code}: ${before}, ${after}, ${again}`;
  });

  const bars = page.locator('app-grade-bars li');
  const counted = async () =>
    (await bars.allInnerTexts()).map((text) =>
      text.replace(/\s+/g, ' ').trim()
    );
  const editMine = async (code) => {
    await go(`unit/${code}`);
    const card = page
      .locator('app-review-card')
      .filter({ hasText: 'demo_student' });
    await card.waitFor();
    await card.scrollIntoViewIfNeeded();
    await card.getByRole('button', { name: 'Review options' }).click();
    await page.getByRole('menuitem', { name: 'Edit' }).click();
    await title.waitFor();
  };
  const gradePill = page.locator('app-dropdown[name=grade] button');
  const save = async (code) => {
    await page.locator('.submit').click();
    await page.waitForURL(`**/unit/${code}`);
    await page.locator('app-review-card .review-card').first().waitFor();
    await page.waitForTimeout(300);
  };

  // MKF1120 starts with four grades, one too few to show
  await check('grade bars: post, edit and take away a grade', async () => {
    const code = 'mkf1120';
    await go(`unit/${code}`);
    await page.locator('app-review-card .review-card').first().waitFor();
    const { body: unit } = await api(
      'GET',
      `/units/${code}?populateReviews=true`
    );
    expect(unit.reviews.length === 4, `4 reviews, not ${unit.reviews.length}`);
    expect(!('gradeCounts' in unit), 'no counts for 4 grades');
    expect(!(await bars.count()), 'no bars for 4 grades');
    await shot('grades-too-few');

    await page.locator('.actions button', { hasText: 'Review' }).click();
    await title.waitFor();
    expect(
      (await gradePill.innerText()).includes('Rather not say'),
      'no grade picked at first'
    );
    await title.fill('Checked with a grade');
    await page.locator('#reviewDescription').fill('Written by the check.');
    await pick('semester', 'First semester');
    await pick('year', '2025');
    await gradePill.click();
    await listShot('grade-list');
    await page.getByRole('option', { name: 'N', exact: true }).click();
    await save(code);
    await bars.first().waitFor();
    const five = await counted();
    const sum = five.reduce((total, text) => total + parseInt(text, 10), 0);
    expect(sum === 5, `5 grades, not ${five}`);
    expect(five[4] === '1 N', `the new N, not ${five}`);
    await page.locator('app-grade-bars').scrollIntoViewIfNeeded();
    await shot('grades-five');

    await editMine(code);
    expect((await gradePill.innerText()).trim() === 'N', 'the N in the form');
    await title.fill('Checked with a grade, edited');
    await save(code);
    await page.getByText('Checked with a grade, edited').waitFor();
    expect((await counted()).join() === five.join(), 'the edit to keep the N');

    await editMine(code);
    expect((await gradePill.innerText()).trim() === 'N', 'the N still there');
    await pick('grade', 'Rather not say');
    await save(code);
    expect(!(await bars.count()), 'no bars without the fifth grade');
    const { body: own } = await api('GET', '/reviews/me');
    const review = own.find((r) => r.unit.unitCode === code);
    expect(review.grade === null, `no grade, not ${review.grade}`);
    await api('DELETE', `/reviews/delete/${review._id}`);
    return five.join(', ');
  });

  await check('grade bars on a unit with many reviews', async () => {
    await go('unit/fit1045');
    await bars.first().waitFor();
    const all = await counted();
    expect(
      all.map((text) => text.split(' ')[1]).join() === 'HD,D,C,P,N',
      `five grades, not ${all}`
    );
    const heights = await bars
      .locator('.bar')
      .evaluateAll((els) => els.map((el) => el.offsetHeight));
    const counts = all.map((text) => parseInt(text, 10));
    const most = heights[counts.indexOf(Math.max(...counts))];
    for (const [i, height] of heights.entries())
      expect(
        Math.abs(height / most - counts[i] / Math.max(...counts)) < 0.05,
        `a bar as high as its number, not ${heights} for ${counts}`
      );
    await page.locator('app-grade-bars').scrollIntoViewIfNeeded();
    await shot('grade-bars');
    return all.join(', ');
  });

  await check('no answer has the grade of another student', async () => {
    const { body: me } = await api('GET', '/users/me');
    const { body: other } = await api('GET', '/users/demo_koala');
    const unit = await api('GET', '/units/fit1045?populateReviews=true');
    const theirs = unit.body.reviews.find((r) => r.author?._id !== me._id);
    // What each :name in a path of the demo's API can stand for
    const stand = {
      code: ['fit1045'],
      name: ['demo_koala', 'demo_student'],
      id: [me._id, other._id],
      userId: [me._id, other._id],
      kind: ['grades', 'planner'],
    };
    const paths = getRoutes.flatMap((route) => {
      let found = [route];
      for (const [, name] of route.matchAll(/:(\w+)/g)) {
        expect(stand[name], `a value for :${name} in ${route}`);
        found = found.flatMap((p) =>
          stand[name].map((value) => p.replace(`:${name}`, value))
        );
      }
      return found;
    });
    paths.push(
      '/units/fit1045?populateReviews=true',
      '/units/fit1047?populateReviews=true&populateReviewsAuthor=true',
      '/units/filter?limit=100&sort=Most+Reviews'
    );

    /** Every object with a grade in it, wherever it is. */
    const graded = (value) => {
      if (!value || typeof value !== 'object') return [];
      const inside = Object.values(value).flatMap(graded);
      return 'grade' in value ? [value, ...inside] : inside;
    };
    const leaks = [];
    let answered = 0;
    const look = (what, { status, body }) => {
      expect(status < 500, `an answer to ${what}, not ${status}`);
      if (status === 200) answered++;
      if (what !== 'GET /reviews/me' && graded(body).length) leaks.push(what);
    };
    for (const path of paths) look(`GET ${path}`, await api('GET', path));
    for (let i = 0; i < 2; i++)
      look(
        'PATCH toggle-reaction',
        await api('PATCH', `/reviews/toggle-reaction/${theirs._id}`, {
          reactionType: 'like',
        })
      );

    const { body: own } = await api('GET', '/reviews/me');
    expect(own.length && own.every((r) => 'grade' in r), 'my own grades');
    expect(
      own.every((r) => r.author === me._id),
      'only my reviews'
    );
    look(
      'PUT update',
      await api('PUT', `/reviews/update/${own[0]._id}`, { title: own[0].title })
    );
    expect(!leaks.length, `no grades in ${leaks}`);

    // And without an account
    const visitor = await browser.newContext();
    try {
      const tab = await visitor.newPage();
      await tab.goto(url + 'about', { waitUntil: 'load' });
      const statuses = await tab.evaluate(async () => {
        const mine = await fetch('/api/v2/reviews/me');
        const unit = await fetch('/api/v2/units/fit1045?populateReviews=true');
        return [mine.status, (await unit.text()).includes('"grade"')];
      });
      expect(statuses.join() === '401,false', `401,false, not ${statuses}`);
    } finally {
      await visitor.close();
    }
    return `${answered} answers of ${getRoutes.length} GET routes`;
  });

  await check('odd requests: review numbers and a null character', async () => {
    const review = {
      title: 'Odd',
      description: 'Written by the demo check.',
      semester: 'First semester',
      year: 2026,
      overallRating: 4,
      relevancyRating: 4,
      facultyRating: 4,
      contentRating: 4,
    };
    for (const wrong of [
      { year: 20 },
      { year: 2025.5 },
      { contentRating: 3.3 },
      { overallRating: 3.14 },
    ]) {
      const { status } = await api('POST', '/reviews/fit3003/create', {
        ...review,
        ...wrong,
      });
      expect(status === 400, `400 for ${JSON.stringify(wrong)}, not ${status}`);
    }
    const { status } = await api('GET', '/units/filter?search=%00');
    expect(status === 404, `404 for a null character, not ${status}`);
  });

  await check('username: invisible characters', async () => {
    await go('user/demo_student');
    const name = page.locator('app-profile-panel button.username');
    const rename = async (to) => {
      await name.click();
      const box = page.locator('app-profile-panel input.username');
      await page.waitForTimeout(300);
      await box.fill(to);
      await box.press('Enter');
    };
    await name.waitFor();
    await rename('demo\u200bstudent');
    const refusal = page.locator('app-profile-panel .edit-error');
    await refusal.filter({ hasText: 'invisible characters' }).waitFor();
    await shot('username-refused');
    const { body: me } = await api('GET', '/users/me');
    expect(me.username === 'demo_student', `the old name, not ${me.username}`);

    // Persian needs one of them between its letters
    const change = (username) =>
      api('PUT', `/users/update/${me._id}`, { username });
    const persian = await change(
      '\u0645\u06cc\u200c\u062e\u0648\u0627\u0646\u0645'
    );
    expect(persian.status === 200, `a Persian name, not ${persian.status}`);
    expect((await change('demo_student')).status === 200, 'the old name back');
    const wrong = await change({ $ne: null });
    expect(wrong.status === 400, `400 for no text, not ${wrong.status}`);
  });

  await check('sign out', async () => {
    await go('user/demo_student');
    await page.locator('app-logout-button').click();
    await page.waitForURL(url);
    expect((await page.locator('.bell').count()) === 0, 'no bell');
  });

  await check('grades stay with their account', async () => {
    await go('grades');
    await page.locator('app-grades .empty').waitFor();
  });

  const signIn = async () => {
    await go('auth');
    await page.getByRole('button', { name: 'Demo student' }).click();
    await page.locator('.bell').waitFor();
  };

  await check('grades: signed out, then moved to the account', async () => {
    await go('grades');
    await page.locator('app-grades .empty').waitFor();
    await shot('grades-empty');
    // Level 1 counts half: (80 x 3 + 70 x 6) / 9
    await addUnit('FIT1045');
    await setMark('FIT1045', '80');
    await addUnit('FIT2099');
    await setMark('FIT2099', '70');
    await wamIs('73.333');
    // And with 90 in a third: (240 + 420 + 540) / 15
    await addUnit('FIT2014');
    await page
      .getByLabel('What if I get, final mark, FIT2014')
      .evaluate((slider) => {
        slider.value = '90';
        slider.dispatchEvent(new Event('input', { bubbles: true }));
      });
    const then = await plain(page.locator('app-grades .score .then b'));
    expect(then === '80.000', `80.000 with the what-if, not ${then}`);
    await page.getByText('Saved in this browser only').waitFor();
    await page.waitForTimeout(500);
    await shot('grades-signed-out', { fullPage: true });
    await page.reload();
    await wamIs('73.333');
    await page.getByRole('button', { name: 'Clear', exact: true }).click();
    await page.getByRole('button', { name: 'Yes, clear' }).click();

    await addUnit('FIT3159');
    await setMark('FIT3159', '90');
    await wamIs('90.000');
    await signIn();
    await go('grades');
    const moved = page.locator('app-grades .moved');
    await moved.filter({ hasText: 'They are in your account now' }).waitFor();
    await wamIs('75.556'); // (590 + 90) / 9
    await page.waitForTimeout(500);
    await shot('grades-moved');
    await moved.getByRole('button', { name: 'Undo' }).click();
    await wamIs('73.750');
    await gradesSaved.waitFor();
  });

  await check('sign out asks first when marks are not saved', async () => {
    await go('grades');
    await gradesSaved.waitFor();
    await failSaves();
    await setMark('FIT2109', '71');
    await page.getByText('Not saved to your account yet').waitFor();
    await go('user/demo_student');
    const button = page.locator('app-logout-button');
    await button.click();
    await page.getByText('Log out again to lose them').first().waitFor();
    await page.waitForTimeout(1200);
    await shot('sign-out-unsaved');
    expect(await page.locator('.bell').count(), 'still signed in');
    // The message can cover the button on a phone
    await button.evaluate((element) => element.click());
    await page.waitForURL(url);
    const left = await page.evaluate(() =>
      Object.keys(localStorage).filter((key) => key.includes('unsent'))
    );
    expect(left.length === 0, `no marks left here, not ${left}`);
  });

  await check('sign out on all devices', async () => {
    await signIn();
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

  await check('another tab signs out', async () => {
    await signIn();
    const other = await context.newPage();
    await other.goto(`${url}user/demo_student`);
    await other.locator('app-logout-button').click();
    await other.waitForURL(url);
    await page.locator('.bell').waitFor({ state: 'detached' });
    await other.close();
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
  (r) => !r.ok || r.problems.some((p) => FATAL.test(p))
);
console.log(`${results.length - bad.length} of ${results.length} checks pass`);
process.exit(bad.length ? 1 : 0);
