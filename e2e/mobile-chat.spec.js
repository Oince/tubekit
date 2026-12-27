import { TAGS, VIDEOS } from './videos.js';
import { environmentError, expect, settledWatch, startPlayback, test } from './fixtures.js';

const ORIGIN = 'https://m.youtube.com';
const OPEN = '.tubekit-mobile-chat-open';
const PANEL = '.tubekit-mobile-chat-panel';
const HANDLE = '.tubekit-mobile-chat-handle';
const MESSAGE = 'yt-live-chat-text-message-renderer';
const CLOSE = 'yt-live-chat-header-renderer > #close-button button';
const START = 1200;
const LATER = 1800;

const seconds = text => text.trim().split(':').reduce((sum, part) => sum * 60 + Number(part), 0);

async function openVideo(page, videoId) {
  await settledWatch(page, videoId, { origin: ORIGIN });
  await page.locator('ytm-slim-video-metadata-section-renderer').first().waitFor({ state: 'attached', timeout: 15_000 }).catch(() => {
    throw environmentError(`YouTube left the page around the player of ${videoId} blank`);
  });
}

async function openChat(page, label) {
  await expect(page.locator(OPEN)).toHaveText(label);
  await expect(page.locator(PANEL)).toHaveCount(0);
  await page.locator(OPEN).tap();
  const chat = page.frameLocator(`${PANEL} iframe`);
  await expect(chat.locator(MESSAGE).first()).toBeVisible({ timeout: 20_000 });
  await expect(page.locator(PANEL)).toHaveClass(/tubekit-mobile-chat-ready/);
  await expect(page.locator(HANDLE)).toBeVisible();
  const [player, panel] = await Promise.all([page.locator('#player-container-id').boundingBox(), page.locator(PANEL).boundingBox()]);
  expect(Math.abs(panel.y - (player.y + player.height))).toBeLessThanOrEqual(1);
  expect(Math.round(panel.y + panel.height)).toBe(page.viewportSize().height);
  return chat;
}

async function closeChat(page, chat) {
  const button = await chat.locator(CLOSE).boundingBox();
  expect(button.x + button.width).toBeGreaterThan(page.viewportSize().width - 30);
  await chat.locator(CLOSE).tap();
  await expect(page.locator(PANEL)).toHaveCount(0);
  await expect(page.locator(OPEN)).toBeVisible();
}

test.describe('mobile chat on iPhone', { tag: TAGS.iphone }, () => {
  test('a live video opens its chat below the player and closes it from the X', async ({ page, shot }) => {
    await openVideo(page, VIDEOS.liveNow);
    const live = await page.evaluate(() => document.querySelector('#movie_player').getPlayerResponse()?.videoDetails?.isLive);
    if (!live) throw environmentError(`${VIDEOS.liveNow} is no longer live; choose another live video in e2e/videos.js`);
    await expect(page.locator(OPEN)).toBeVisible();
    await shot('mobile-chat-1-live-button');
    const chat = await openChat(page, '실시간 채팅');
    await shot('mobile-chat-2-live-open');
    await closeChat(page, chat);
  });

  test('a chat replay follows the playback position from the start and after a jump', async ({ page, shot }) => {
    await openVideo(page, VIDEOS.liveReplay);
    await startPlayback(page);
    const seek = time => page.evaluate(time => document.querySelector('#movie_player').seekTo(time, true), time);
    await seek(START);
    await expect.poll(() => page.evaluate(() => document.querySelector('#movie_player').getCurrentTime())).toBeGreaterThanOrEqual(START);
    const chat = await openChat(page, '채팅 다시보기');
    const last = async () => seconds(await chat.locator(`${MESSAGE} #timestamp`).last().textContent());
    const near = time => expect.poll(async () => Math.abs(await last() - time), { timeout: 20_000 }).toBeLessThan(90);
    await near(START);
    await shot('mobile-chat-3-replay-open');
    await seek(LATER);
    await near(LATER);
    await closeChat(page, chat);
  });
});
