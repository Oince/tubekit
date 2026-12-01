import { TAGS, VIDEOS } from './videos.js';
import { environmentError, expect, passEnvironmentChecks, test } from './fixtures.js';

async function openShorts(page, origin) {
  try {
    await page.goto(`${origin}/shorts/${VIDEOS.shorts}`, { waitUntil: 'domcontentloaded', timeout: 45_000 });
  } catch (error) {
    throw environmentError(`navigation to the shorts address failed (${String(error.message).split('\n')[0]})`);
  }
  await passEnvironmentChecks(page);
}

test.describe('shorts to watch on iPhone', { tag: TAGS.iphone }, () => {
  test('a shorts address on m.youtube.com becomes the watch address', async ({ page, shot }) => {
    await openShorts(page, 'https://m.youtube.com');
    await page.waitForURL(new RegExp(`^https://m\\.youtube\\.com/watch\\?v=${VIDEOS.shorts}`), { timeout: 30_000 });
    expect(new URL(page.url()).pathname).toBe('/watch');
    await expect(page.locator('#movie_player')).toBeAttached();
    await shot('shorts-to-watch-1-iphone');
  });
});

test.describe('shorts to watch on desktop', { tag: TAGS.desktop }, () => {
  test('a shorts address on www.youtube.com becomes the video screen', async ({ page, shot }) => {
    await openShorts(page, 'https://www.youtube.com');
    await page.waitForURL(new RegExp(`^https://www\\.youtube\\.com/watch\\?v=${VIDEOS.shorts}`), { timeout: 30_000 });
    await expect(page.locator(`ytd-watch-flexy[video-id="${VIDEOS.shorts}"]`)).toBeAttached();
    await expect(page.locator('ytd-shorts')).toHaveCount(0);
    await shot('shorts-to-watch-1-desktop');
  });
});
