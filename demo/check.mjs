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
    problems.push(`${message.text()} ${pathname}`);
  });
  page.on('pageerror', (error) => problems.push(`uncaught: ${error.message}`));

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

  await check('teaching period, campus and sort menus', async () => {
    await go('list');
    await total();
    await page.locator('p-multiselect').first().click();
    await page.locator('.p-multiselect-items').waitFor();
    await shot('list-periods');
    await page
      .locator('.p-multiselect-item', { hasText: 'Research quarter 1' })
      .click();
    // Escape does not close it on a touch screen, and it can cover the button
    await page.locator('h1').click();
    await page.locator('.p-multiselect-panel').waitFor({ state: 'detached' });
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

  const openForm = async () => {
    await go('unit/fit3171');
    await page.locator('app-review-card .review-card').first().waitFor();
    await page.locator('.actions button', { hasText: 'Review' }).click();
  };
  const next = async () => {
    if (size === 'desktop') await page.locator('.right-nav button').click();
    else await page.locator('.next-button button').click();
    await page.waitForTimeout(700);
  };

  await check('review length counter', async () => {
    await openForm();
    const count = page.locator('#reviewTextCount');
    const text = 'Weekly classes build on each other, so keep up. ';
    const fill = async (selector, max, near) => {
      const box = page.locator(selector);
      await box.fill('Short');
      expect((await count.innerText()).trim() === '', 'no count yet');
      const long = text.repeat(Math.ceil(max / text.length));
      await box.fill(long.slice(0, near));
      await page.waitForTimeout(300);
      const shown = (await count.innerText()).trim();
      expect(shown === `${near} / ${max}`, `${near} / ${max}, not ${shown}`);
      await shot(`length-${max}-near`);
      await box.fill(long.slice(0, max));
      await box.press('End');
      await box.pressSequentially('abc');
      await page.waitForTimeout(300);
      const length = (await box.inputValue()).length;
      expect(length === max, `${max} characters at most, not ${length}`);
      // Not a wait for it to show: the element has no height, only its text does
      expect(await page.locator('#reviewTextCount.full').count(), 'it in red');
      await shot(`length-${max}-limit`);
    };
    await fill('#reviewTitle', 100, 95);
    await next();
    await fill('#reviewDescription', 5000, 4900);
  });

  await check('write a review', async () => {
    await go('list?search=fit3171');
    reviewsBefore = parseInt(await card3171.innerText(), 10);
    await openForm();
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

  await check('unit list counts the new review', async () => {
    await go('list?search=fit3171');
    await card3171
      .filter({ hasText: `${reviewsBefore + 1} reviews` })
      .waitFor();
    return `${reviewsBefore} before`;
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
    expect((await cards.count()) === before - 1, 'the list still there');
    await page.evaluate(() => sessionStorage.removeItem('demo-fail'));
    // It covers the button, and stays for as long as the pointer is on it
    await page.mouse.move(5, height / 2);
    await toast.waitFor({ state: 'detached', timeout: 15000 });
    if (!(await page.locator('.panel .clear').isVisible()))
      await page.locator('.bell').click();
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

  const wam = page.locator('.wam dd');
  await check('grade calculator', async () => {
    await go('grades');
    await page.locator('app-grades .empty').waitFor();
    await shot('grades-empty');
    const add = async (code) => {
      await page.getByLabel('Add a unit by code or name').fill(code);
      await page.getByRole('option', { name: code }).first().click();
      await page.getByLabel(`Final mark, ${code}`).waitFor();
    };
    const mark = async (code, value) => {
      await add(code);
      const box = page.getByLabel(`Final mark, ${code}`);
      await box.fill(value);
      await box.blur();
    };
    // Level 1 counts half: (80 x 3 + 70 x 6) / 9
    await mark('FIT1045', '80');
    await mark('FIT2099', '70');
    const now = (await wam.innerText()).trim();
    expect(now === '73.333', `a WAM of 73.333, not ${now}`);
    // And with 90 in a third: (240 + 420 + 540) / 15
    await add('FIT2014');
    await page.getByLabel('What if, FIT2014').fill('90');
    const then = (await page.locator('.wam .then').innerText()).trim();
    expect(then === '80.000', `80.000 with the what-if, not ${then}`);
    await page.evaluate(() => scrollTo(0, 0));
    await page.waitForTimeout(500);
    await shot('grades');
    await shot('grades-full', { fullPage: true });

    await page.reload();
    await wam.filter({ hasText: '73.333' }).waitFor();
    await go('user/demo_student');
    await page
      .locator('app-grades-summary')
      .filter({ hasText: '73.333' })
      .waitFor();
    await shot('grades-profile');
  });

  // The page reads a shared plan once, when it opens
  const openPlan = async (placements) => {
    await page.goto('about:blank');
    await go(`planner#v=1&y=2027-3&l=24&c=Clayton&${placements}`);
    await page.locator('.board[aria-busy=false]').waitFor();
    await page.locator('.board .card').first().waitFor();
    await page.waitForTimeout(500);
  };
  const summary = page.locator('app-planner .summary');

  await check('planner: a plan that fits', async () => {
    await openPlan('2027S1=FIT1045.1047.MAT1830');
    const text = await summary.innerText();
    expect(/Fits the rules\s+we have/.test(text), `that it fits, not ${text}`);
    await shot('planner-fits');
    const note = page.locator('app-planner .note');
    expect(/Not checked:/.test(await note.innerText()), 'what is not checked');
    await note.scrollIntoViewIfNeeded();
    await page.waitForTimeout(300);
    await shot('planner-note');
  });

  await check('planner: a plan to check, and one that breaks', async () => {
    // FIT3155 needs FIT2004, which has left the handbook data
    await openPlan('2027S1=FIT1045&2028S1=FIT3155');
    const check = await summary.innerText();
    expect(/1 to\s+check/.test(check), `1 to check, not ${check}`);
    expect(!/Fits/.test(check), 'no word that it fits');
    await shot('planner-check');
    await shot('planner-check-full', { fullPage: true });
    // FIT2014 before the units it needs
    await openPlan('2027S1=FIT2014&2028S1=MAT1830');
    const broken = await summary.innerText();
    expect(/problem/.test(broken), `a problem, not ${broken}`);
    await shot('planner-problem');
    return `${check} | ${broken}`.replace(/\s+/g, ' ');
  });

  await check('planner: rules that are only text', async () => {
    await openPlan('2027S1=FIT3181');
    await page.locator('.board .card').first().click();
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
    await page.locator('.board[aria-busy=false]').waitFor();
    await page.getByLabel('New plan').click();
    await page.getByRole('button', { name: 'Try an example' }).click();
    const found = page.locator('app-planner .found');
    await found.waitFor({ timeout: 30000 });
    await page.waitForTimeout(500);
    await shot('planner-example');
    await shot('planner-example-full', { fullPage: true });
    // Its full-page screenshot came out three times as wide as the screen
    const wide = await page.evaluate(() => {
      const extra = document.documentElement.scrollWidth - innerWidth;
      if (extra <= 0) return 'no overflow';
      const edges = [...document.querySelectorAll('body *')]
        .map((el) => [Math.round(el.getBoundingClientRect().right), el])
        .sort(([a], [b]) => b - a)
        .slice(0, 5)
        .map(
          ([right, el]) => `${el.tagName}.${el.getAttribute('class')}=${right}`
        );
      return `${extra}px too wide: ${edges.join(', ')}`;
    });
    const texts = [await found.innerText(), await summary.innerText(), wide];
    return texts.join(' | ').replace(/\s+/g, ' ');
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

  await check('sign out on all devices', async () => {
    await go('auth');
    await page.getByRole('button', { name: 'Demo student' }).click();
    // No count: the notifications were cleared above
    await page.locator('.bell').waitFor();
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
    await go('auth');
    await page.getByRole('button', { name: 'Demo student' }).click();
    await page.locator('.bell').waitFor();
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
