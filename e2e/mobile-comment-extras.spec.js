import { TAGS, VIDEOS } from './videos.js';
import { environmentError, expect, settledWatch, test } from './fixtures.js';

const ENTRY = 'comments-entry-point-teaser-view-model, yt-video-metadata-carousel-view-model';
const PANEL = '.engagement-panel-comments-section';
const COMMENT = `${PANEL} ytm-comment-thread-renderer`;
const PUBLISHED = `${COMMENT} .YtmCommentRendererPublishedTime`;
const BUTTON = '.tubekit-mobile-comment-extras-sort-open';
const ITEM = '.tubekit-mobile-comment-extras-sort-menu [role="menuitemradio"]';
const LOADED = { timeout: 20_000 };
const UNITS = [['초', 1], ['분', 60], ['시간', 3600], ['일', 86_400], ['주', 604_800], ['개월', 2_592_000], ['년', 31_536_000]];

function age(text) {
  const [, count, unit] = /(\d+)\s*(초|분|시간|일|주|개월|년)/.exec(text);
  return Number(count) * UNITS.find(([name]) => name === unit)[1];
}

async function newestFirst(page) {
  const ages = (await page.locator(PUBLISHED).allTextContents()).slice(0, 10).map(age);
  return ages.length > 1 && ages.every((value, index) => index === 0 || value >= ages[index - 1]);
}

async function openComments(page) {
  await page.locator(ENTRY).filter({ visible: true }).first().tap();
  await expect(page.locator(COMMENT).first()).toBeVisible(LOADED);
  await expect(page.locator(BUTTON)).toBeVisible();
}

async function pick(page, label) {
  await page.locator(BUTTON).tap();
  await page.locator(ITEM, { hasText: label }).tap();
  await expect(page.locator(ITEM)).toHaveCount(0);
}

const NOTICE = `${PANEL} .YtmCommentRendererUnsupportedText`;
const GIF = `${PANEL} .tubekit-mobile-comment-extras-gif`;

async function openVideo(page, videoId) {
  await settledWatch(page, videoId, { origin: 'https://m.youtube.com' });
  await page.locator(ENTRY).filter({ visible: true }).first().waitFor({ timeout: 15_000 }).catch(() => {
    throw environmentError(`YouTube left the page around the player of ${videoId} blank`);
  });
}

test.describe('mobile comment extras on iPhone', { tag: TAGS.iphone }, () => {
  test('GIFs take the place of the notice in the comments and in the batches loaded by scrolling', async ({ page, shot }) => {
    await openVideo(page, VIDEOS.gifComments);
    await openComments(page);
    const covered = () => page.locator(NOTICE).filter({ visible: true }).count();
    await expect(page.locator(GIF).first()).toBeAttached(LOADED);
    await expect.poll(covered, LOADED).toBeLessThanOrEqual(1);
    const count = await page.locator(GIF).count();
    await page.locator(GIF).first().scrollIntoViewIfNeeded();
    await expect.poll(() => page.locator(GIF).first().evaluate(image => image.naturalWidth), LOADED).toBeGreaterThan(0);
    await shot('mobile-comment-extras-3-gif');
    await page.locator(COMMENT).last().scrollIntoViewIfNeeded();
    await expect.poll(() => page.locator(GIF).count(), LOADED).toBeGreaterThan(count);
  });

  test('comments switch to newest, load more, stay newest after reopening and go back to popular', async ({ page, shot }) => {
    await openVideo(page, VIDEOS.general);
    await openComments(page);
    expect(await newestFirst(page)).toBe(false);
    await page.locator(BUTTON).tap();
    await expect(page.locator(ITEM)).toHaveCount(2);
    await shot('mobile-comment-extras-1-menu');
    await page.locator(ITEM, { hasText: '최신순' }).tap();
    await expect.poll(() => newestFirst(page), LOADED).toBe(true);
    await shot('mobile-comment-extras-2-newest');
    const count = await page.locator(COMMENT).count();
    await page.locator(COMMENT).last().scrollIntoViewIfNeeded();
    await expect.poll(() => page.locator(COMMENT).count(), LOADED).toBeGreaterThan(count);
    await page.locator('ytm-engagement-panel .close-button button').tap();
    await expect(page.locator(PANEL)).toHaveCount(0);
    await openComments(page);
    expect(await newestFirst(page)).toBe(true);
    await pick(page, '인기순');
    await expect.poll(() => newestFirst(page), LOADED).toBe(false);
  });
});
