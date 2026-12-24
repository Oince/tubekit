import { expect, test, vi } from 'vitest';
import { loadPage, startFeature, stubProperty } from './helpers.js';

function hiddenPage(url) {
  loadPage({ url, body: '<div id="movie_player"><video></video></div>' });
  stubProperty(Document.prototype, 'visibilityState', { enumerable: true, get: () => 'hidden' });
}

test('mobile site: a hidden page still reads as visible until cleanup', async () => {
  hiddenPage('https://m.youtube.com/watch?v=abcdefghijk');
  expect(document.visibilityState).toBe('hidden');
  const { stop } = await startFeature('background-play');
  expect(document.visibilityState).toBe('visible');
  stop();
  expect(document.visibilityState).toBe('hidden');
});

test('mobile site: a video paused when the page hides is not played again', async () => {
  hiddenPage('https://m.youtube.com/watch?v=abcdefghijk');
  const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
  await startFeature('background-play');
  document.querySelector('video').dispatchEvent(new Event('pause'));
  document.dispatchEvent(new Event('visibilitychange'));
  await vi.advanceTimersByTimeAsync(5000);
  expect(play).not.toHaveBeenCalled();
});

test('desktop site: the hidden page is left as it is', async () => {
  hiddenPage('https://www.youtube.com/watch?v=abcdefghijk');
  await startFeature('background-play');
  expect(document.visibilityState).toBe('hidden');
});

function countPresentationModeChanges() {
  const video = document.querySelector('video');
  const seen = vi.fn();
  video.addEventListener('webkitpresentationmodechanged', seen);
  video.dispatchEvent(new Event('webkitpresentationmodechanged'));
  return seen.mock.calls.length;
}

test('mobile site: the player is not told that the video went to picture-in-picture', async () => {
  hiddenPage('https://m.youtube.com/watch?v=abcdefghijk');
  const { stop } = await startFeature('background-play');
  expect(countPresentationModeChanges()).toBe(0);
  stop();
  expect(countPresentationModeChanges()).toBe(1);
});

test('desktop site: the player still hears about picture-in-picture', async () => {
  hiddenPage('https://www.youtube.com/watch?v=abcdefghijk');
  await startFeature('background-play');
  expect(countPresentationModeChanges()).toBe(1);
});
