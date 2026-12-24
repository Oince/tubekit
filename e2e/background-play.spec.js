import { TAGS, VIDEOS } from './videos.js';
import { expect, settledWatch, startPlayback, test } from './fixtures.js';

const HIDDEN_MS = 4000;

function standInForSafari() {
  const calls = [];
  let hidden = false;
  let mode = 'inline';
  const stub = (prototype, name, get) => Object.defineProperty(prototype, name, { enumerable: true, configurable: true, get });
  stub(Document.prototype, 'visibilityState', () => (hidden ? 'hidden' : 'visible'));
  stub(Document.prototype, 'hidden', () => hidden);
  stub(HTMLVideoElement.prototype, 'webkitPresentationMode', () => mode);
  HTMLVideoElement.prototype.webkitExitFullscreen = () => { calls.push(mode); };
  window.safariStandIn = {
    calls,
    setMode(next, ...events) {
      mode = next;
      const video = document.querySelector('#movie_player video');
      for (const type of events) video.dispatchEvent(new Event(type));
    },
    leave() {
      document.querySelector('#movie_player video').pause();
      hidden = true;
      document.dispatchEvent(new Event('visibilitychange', { bubbles: true }));
    },
  };
}

const videoState = page => page.evaluate(() => {
  const video = document.querySelector('#movie_player video');
  return { loaded: video.hasAttribute('src'), paused: video.paused, time: video.currentTime };
});

test.describe('background play on iPhone', { tag: TAGS.iphone }, () => {
  test('the player lets a video go to picture-in-picture and keeps it loaded after leaving Safari until play is pressed', async ({ page, shot }) => {
    await page.addInitScript(standInForSafari);
    await settledWatch(page, VIDEOS.general, { origin: 'https://m.youtube.com' });
    await startPlayback(page);

    await page.evaluate(() => {
      window.safariStandIn.setMode('fullscreen', 'webkitbeginfullscreen', 'webkitpresentationmodechanged');
      window.safariStandIn.setMode('picture-in-picture', 'webkitpresentationmodechanged');
    });
    await page.waitForTimeout(1000);
    expect(await page.evaluate(() => window.safariStandIn.calls)).toEqual([]);
    await page.evaluate(() => window.safariStandIn.setMode('inline', 'webkitendfullscreen', 'webkitpresentationmodechanged'));

    await page.evaluate(() => window.safariStandIn.leave());
    await page.waitForTimeout(HIDDEN_MS);
    const left = await videoState(page);
    expect(left).toMatchObject({ loaded: true, paused: true });

    await page.evaluate(() => { document.querySelector('#movie_player video').play().catch(() => {}); });
    await expect.poll(async () => (await videoState(page)).time).toBeGreaterThan(left.time + 1);
    await shot('background-play-1-iphone');
  });
});
