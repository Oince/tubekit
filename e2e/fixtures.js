import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { test as base, expect } from '@playwright/test';

const require = createRequire(join(process.cwd(), 'package.json'));

const ENV_PREFIX = 'YouTube environment: ';
const BOT_CHECK = /Sign in to confirm you.{0,3}re not a bot|로봇이 아닙니다|봇이 아닌지|not a bot/i;
const SKIP_BUTTONS = '.ytp-skip-ad-button, .ytp-ad-skip-button-modern, .ytp-ad-skip-button, .ytp-skip-ad-button__text';
const AD_CLASSES = ['ad-showing', 'ad-interrupting'];
const SHOTS_DIR = resolve(process.env.TUBEKIT_SHOTS || 'test-results/shots');
const TUBEKIT_SCRIPT = 'tubekit.cjs';

export function environmentError(reason) {
  return new Error(`${ENV_PREFIX}${reason}`);
}

async function expectDeviceScrollbar(page, testInfo) {
  const expected = testInfo.project.metadata.scrollbar;
  const width = await page.evaluate(() => {
    const probe = document.createElement('div');
    probe.style.cssText = 'position:absolute;width:100px;height:100px;overflow:scroll';
    document.documentElement.append(probe);
    const width = probe.offsetWidth - probe.clientWidth;
    probe.remove();
    return width;
  });
  if ((expected === 'space') !== (width > 0)) {
    const wanted = expected === 'space' ? 'a scrollbar that takes space' : 'an overlay scrollbar';
    throw new Error(`Device setup: ${testInfo.project.name} expects ${wanted}, but the session's scrollbar takes ${width}px`);
  }
}

async function runInitScripts(page, testInfo, { tubekit }) {
  await expectDeviceScrollbar(page, testInfo);
  for (const script of testInfo.project.metadata.initPage) {
    if (script.endsWith(TUBEKIT_SCRIPT) && !tubekit) continue;
    await require(script).default({ page });
  }
}

export async function newInitializedPage(browser, testInfo, { tubekit }) {
  const context = await browser.newContext(testInfo.project.metadata.contextOptions);
  const page = await context.newPage();
  await runInitScripts(page, testInfo, { tubekit });
  return { context, page };
}

function withPage(tubekit) {
  return base.extend({
    page: async ({ page }, use, testInfo) => {
      await runInitScripts(page, testInfo, { tubekit });
      await use(page);
    },
    shot: async ({ page }, use, testInfo) => {
      await use(name => takeShot(page, testInfo.project.name, name));
    },
  });
}

export const test = withPage(true);
export const pureTest = withPage(false);
export { expect };

export async function takeShot(page, projectName, name) {
  const file = join(SHOTS_DIR, projectName, `${name}.png`);
  mkdirSync(dirname(file), { recursive: true });
  await page.screenshot({ path: file });
  return file;
}

async function pageTextHasBotCheck(page) {
  const text = await page.evaluate(() => document.body?.innerText || '').catch(() => '');
  return BOT_CHECK.test(text);
}

async function rejectConsent(page) {
  const reject = page.getByRole('button', { name: /모두 거부|Reject all|거부/ }).first();
  if (!(await reject.isVisible().catch(() => false))) return false;
  await reject.click({ timeout: 5000 });
  return true;
}

export async function passEnvironmentChecks(page) {
  for (let attempt = 0; attempt < 3; attempt++) {
    if (page.url().includes('consent.youtube.com') || await page.locator('ytd-consent-bump-v2-lightbox, tp-yt-paper-dialog:has(button[aria-label*="거부"])').count()) {
      if (!(await rejectConsent(page))) throw environmentError('the consent screen could not be rejected');
      await page.waitForLoadState('domcontentloaded');
      continue;
    }
    break;
  }
  if (page.url().includes('consent.youtube.com')) throw environmentError('stuck on the consent screen');
  if (await pageTextHasBotCheck(page)) throw environmentError('bot check ("Sign in to confirm you\'re not a bot") was shown');
}

export async function gotoYoutube(page, url, readySelector) {
  try {
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45_000 });
  } catch (error) {
    throw environmentError(`navigation to ${url} failed (${String(error.message).split('\n')[0]})`);
  }
  await passEnvironmentChecks(page);
  try {
    await page.waitForSelector(readySelector, { state: 'attached', timeout: 45_000 });
  } catch (error) {
    await passEnvironmentChecks(page);
    throw environmentError(`${readySelector} never appeared on ${url}`);
  }
}

export async function openWatch(page, videoId, { origin = 'https://www.youtube.com' } = {}) {
  await gotoYoutube(page, `${origin}/watch?v=${videoId}`, '#movie_player');
  try {
    await page.waitForFunction(id => {
      const watch = document.querySelector('ytd-watch-flexy');
      if (watch) return watch.getAttribute('video-id') === id;
      return !location.hostname.startsWith('www.');
    }, videoId, { timeout: 45_000 });
  } catch {
    throw environmentError(`the watch page for ${videoId} did not settle`);
  }
}

export const PAGE_LOAD = { timeout: 30_000 };

export function adIsShowing(page) {
  return page.evaluate(classes => {
    const player = document.querySelector('#movie_player');
    return Boolean(player) && classes.some(name => player.classList.contains(name));
  }, AD_CLASSES);
}

const STALL_MS = 5000;

function sampleAd(page) {
  return page.evaluate(({ classes, skipSelector }) => {
    const player = document.querySelector('#movie_player');
    const video = player?.querySelector('video');
    const shown = node => {
      const rect = node.getBoundingClientRect();
      const style = getComputedStyle(node);
      return rect.width > 0 && rect.height > 0 && style.visibility !== 'hidden' && style.display !== 'none';
    };
    const skips = [...document.querySelectorAll(skipSelector)];
    return {
      ad: Boolean(player) && classes.some(name => player.classList.contains(name)),
      playing: Boolean(video) && player?.getPlayerState?.() === 1 && video.currentTime > 0,
      time: video ? video.currentTime : 0,
      duration: video && Number.isFinite(video.duration) ? video.duration : 0,
      paused: video ? video.paused : true,
      readyState: video ? video.readyState : 0,
      skipVisible: skips.filter(shown).length,
      skipInDom: skips.length,
      text: (document.querySelector('.ytp-ad-player-overlay-layout, .video-ads')?.innerText || '').replace(/\s+/g, ' ').slice(0, 80),
    };
  }, { classes: AD_CLASSES, skipSelector: SKIP_BUTTONS });
}

export async function clearAds(page, { timeout = 60_000, quiet = 1500, playingQuiet = 300 } = {}) {
  const startedAt = Date.now();
  const deadline = startedAt + timeout;
  const counts = { clicks: 0, clickFailures: 0, reveals: 0, resumes: 0 };
  let clearSince = 0;
  let lastTime = null;
  let lastProgressAt = 0;
  let lastResumeAt = 0;
  let last = null;
  for (;;) {
    last = await sampleAd(page);
    if (last.ad) {
      clearSince = 0;
      const now = Date.now();
      if (lastTime === null || Math.abs(last.time - lastTime) > 0.05) lastProgressAt = now;
      lastTime = last.time;
      if (last.skipVisible > 0) {
        const skip = page.locator(SKIP_BUTTONS).filter({ visible: true }).first();
        counts.clicks += 1;
        await skip.click({ timeout: 3000 }).catch(() => { counts.clickFailures += 1; });
      } else if (last.skipInDom > 0) {
        counts.reveals += 1;
        await page.locator('#movie_player').hover({ timeout: 3000 }).catch(() => {});
      }
      if (now - lastProgressAt >= STALL_MS && now - lastResumeAt >= STALL_MS && last.paused) {
        counts.resumes += 1;
        lastResumeAt = now;
        await page.locator('#movie_player').hover({ timeout: 3000 }).catch(() => {});
        await page.locator('#movie_player .ytp-play-button').click({ timeout: 3000 }).catch(() => {});
      }
    } else if (!clearSince) {
      clearSince = Date.now();
      lastTime = null;
    } else if (Date.now() - clearSince >= (last.playing ? playingQuiet : quiet)) {
      return;
    }
    if (Date.now() > deadline) {
      const stalledFor = Date.now() - lastProgressAt;
      const facts = `ad ${last.time.toFixed(1)}/${last.duration.toFixed(1)}s, paused: ${last.paused}, readyState: ${last.readyState}, `
        + `visible skip buttons: ${last.skipVisible}, skip buttons in the page: ${last.skipInDom}, skip clicks: ${counts.clicks} (failed ${counts.clickFailures}), `
        + `reveals: ${counts.reveals}, resumes: ${counts.resumes}, ad text: ${JSON.stringify(last.text)}`;
      if (stalledFor >= STALL_MS) throw new Error(`Ad handling: the ad stopped progressing for ${Math.round(stalledFor / 1000)}s within ${Math.round(timeout / 1000)}s (${facts})`);
      throw environmentError(`a long ad was still playing after ${Math.round(timeout / 1000)}s and no skip button was usable (${facts})`);
    }
    await page.waitForTimeout(400);
  }
}

const PLAY_BUTTONS = [
  { name: 'large play button', selector: '#movie_player .ytp-large-play-button' },
  { name: 'control bar play button', selector: '#movie_player .ytp-play-button' },
];
const PLAY_RETRY_MS = 3000;

async function pressPlay(page) {
  await page.locator('#movie_player').hover({ timeout: 3000 }).catch(() => {});
  for (const { name, selector } of PLAY_BUTTONS) {
    const button = page.locator(selector).filter({ visible: true }).first();
    if (!(await button.count())) continue;
    const ok = await button.click({ timeout: 3000 }).then(() => true, () => false);
    return `${name}: ${ok ? 'clicked' : 'click failed'}`;
  }
  return 'no visible play button';
}

export async function startPlayback(page, { timeout = 60_000 } = {}) {
  const deadline = Date.now() + timeout;
  const attempts = [];
  let lastPressAt = 0;
  for (;;) {
    await clearAds(page, { timeout: Math.max(5000, deadline - Date.now()) });
    const state = await page.evaluate(() => document.querySelector('#movie_player')?.getPlayerState?.());
    if (state === 1) return;
    if (state !== undefined && state !== 3 && Date.now() - lastPressAt >= PLAY_RETRY_MS) {
      lastPressAt = Date.now();
      attempts.push(`state ${state} -> ${await pressPlay(page)}`);
    }
    if (Date.now() > deadline) {
      throw environmentError(`the video did not start playing (player state ${state}; attempts: ${attempts.join('; ') || 'none'})`);
    }
    await page.waitForTimeout(500);
  }
}

export async function settledWatch(page, videoId, options) {
  await openWatch(page, videoId, options);
  await clearAds(page);
}

export async function openMobileVideo(page, videoId, ready, state = 'visible') {
  await settledWatch(page, videoId, { origin: 'https://m.youtube.com' });
  await ready.waitFor({ state, timeout: 15_000 }).catch(() => {
    throw environmentError(`YouTube left the page around the player of ${videoId} blank`);
  });
}

export async function clickUntil(locator, done, { timeout = 15_000, settle = 1500 } = {}) {
  const deadline = Date.now() + timeout;
  for (;;) {
    await locator.click({ timeout: 3000 }).catch(() => {});
    const settleUntil = Date.now() + settle;
    while (Date.now() < settleUntil) {
      if (await done()) return;
      await locator.page().waitForTimeout(200);
    }
    if (Date.now() > deadline) throw new Error(`${locator} was clicked until ${Math.round(timeout / 1000)}s without the expected result`);
  }
}

export async function box(locator) {
  const rect = await locator.boundingBox();
  if (!rect) throw new Error(`${locator} has no layout box`);
  return { ...rect, right: rect.x + rect.width, bottom: rect.y + rect.height };
}

const SIDE_RAIL = 'ytd-watch-flexy[show-fixed-side-menu], yt-side-rail-view-model';
const SIDE_RAIL_DESCRIPTION_KEY = 'Shift+Digit2';
const SIDE_RAIL_WAIT = 5000;

export function sideRailShown(page) {
  return page.waitForSelector(SIDE_RAIL, { state: 'attached', timeout: SIDE_RAIL_WAIT }).then(() => true, error => {
    if (error.name === 'TimeoutError') return false;
    throw error;
  });
}

export async function openDescription(page) {
  const expand = page.locator('#expand').filter({ visible: true });
  const railButton = page.locator('yt-side-rail-view-model button[aria-label^="설명"]');
  await expand.or(railButton).first().waitFor();
  if (await railButton.count()) await page.keyboard.press(SIDE_RAIL_DESCRIPTION_KEY);
  else await expand.first().click();
}

export async function hoverPlayer(page) {
  await page.locator('#movie_player').hover();
}

const RELATED_PANE = '#tubekit-related-pane';

export async function pickRelatedLink(page) {
  const items = page.locator(`${RELATED_PANE} a[href^="/watch?v="]`);
  await expect(items.first()).toBeVisible();
  const href = await page.locator(RELATED_PANE).evaluate(pane => {
    const skip = /스트리밍|실시간|라이브|LIVE|시청 중|프리미어|예정|Shorts|쇼츠/i;
    const anchors = [...pane.querySelectorAll('a[href^="/watch?v="]')].filter(anchor => !anchor.href.includes('list='));
    const plain = anchors.find(anchor => {
      const card = anchor.closest('yt-lockup-view-model, ytd-compact-video-renderer');
      return card && !skip.test(card.innerText);
    });
    return plain ? plain.getAttribute('href') : null;
  });
  if (!href) throw new Error('no ordinary related video was found in the related list');
  const link = page.locator(`${RELATED_PANE} a[href="${href}"]`).filter({ visible: true }).first();
  return { link, id: new URL(href, 'https://www.youtube.com').searchParams.get('v') };
}
