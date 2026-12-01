import { TAGS, VIDEOS } from './videos.js';
import { expect, settledWatch, startPlayback, test } from './fixtures.js';

const MAX_HEIGHT_QUALITY = 'hd2160';

const qualityState = page => page.evaluate(() => {
  const element = document.querySelector('#movie_player');
  return {
    current: element.getPlaybackQuality(),
    offered: element.getAvailableQualityData().filter(entry => entry.isPlayable).map(entry => entry.quality),
  };
});

test.describe('max quality on desktop', { tag: TAGS.desktop }, () => {
  test('once playback starts the quality is the highest one up to 4K', async ({ page, shot }) => {
    await settledWatch(page, VIDEOS.general);
    await startPlayback(page);
    expect((await qualityState(page)).offered).toContain(MAX_HEIGHT_QUALITY);
    await expect.poll(async () => (await qualityState(page)).current, { timeout: 30_000 }).toBe(MAX_HEIGHT_QUALITY);
    await shot('max-quality-1-playing');
  });
});
