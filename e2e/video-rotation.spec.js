import { TAGS, VIDEOS } from './videos.js';
import { PAGE_LOAD, box, clearAds, expect, hoverPlayer, pickRelatedLink, settledWatch, startPlayback, test } from './fixtures.js';

const BUTTON = '.tubekit-video-rotation-button';
const ROTATION_CLASSES = [90, 180, 270].map(angle => `tubekit-video-rotation-${angle}`);
const NATIVE_RATIO = 16 / 9;
const MIN_GROWTH = 50;

const player = page => page.locator('#movie_player');

const rotationState = page => page.evaluate(classes => {
  const element = document.querySelector('#movie_player');
  const video = element.querySelector('video.html5-main-video');
  const rect = video.getBoundingClientRect();
  return {
    classes: classes.filter(name => element.classList.contains(name)),
    reportedRatio: element.getVideoAspectRatio(),
    shownRatio: rect.width / rect.height,
    rotate: getComputedStyle(video).rotate,
  };
}, ROTATION_CLASSES);

async function settledHeight(page) {
  let last = null;
  await expect.poll(async () => {
    const height = (await box(player(page))).height;
    const settled = last !== null && Math.abs(height - last) < 0.5;
    last = height;
    return settled;
  }, { message: 'player box height settles at 0deg', intervals: [1000] }).toBe(true);
  return last;
}

async function clickRotation(page) {
  await hoverPlayer(page);
  await page.locator(BUTTON).click();
}

async function expectAngle(page, angle, flatHeight = null) {
  const quarter = angle % 180 === 90;
  await expect.poll(() => rotationState(page).then(state => state.classes), { message: `rotation class for ${angle}deg` })
    .toEqual(angle === 0 ? [] : [`tubekit-video-rotation-${angle}`]);
  await expect.poll(async () => (await rotationState(page)).reportedRatio, { message: `reported ratio at ${angle}deg` })
    .toBeCloseTo(quarter ? 1 / NATIVE_RATIO : NATIVE_RATIO, 2);
  await expect.poll(async () => {
    const state = await rotationState(page);
    return state.shownRatio;
  }, { message: `shown ratio at ${angle}deg` }).toBeCloseTo(quarter ? 1 / NATIVE_RATIO : NATIVE_RATIO, 1);
  expect((await rotationState(page)).rotate).toBe(angle === 0 ? 'none' : `${angle}deg`);
  if (flatHeight === null) return;
  if (quarter) {
    await expect.poll(async () => (await box(player(page))).height, { message: `player box height at ${angle}deg against ${flatHeight}px at 0deg` }).toBeGreaterThanOrEqual(flatHeight + MIN_GROWTH);
  } else {
    await expect.poll(async () => Math.abs((await box(player(page))).height - flatHeight), { message: `player box height at ${angle}deg against ${flatHeight}px at 0deg` }).toBeLessThanOrEqual(2);
  }
}

test.describe('video rotation on desktop', { tag: TAGS.desktop }, () => {
  test('one button sits right before the settings button', async ({ page, shot }) => {
    await settledWatch(page, VIDEOS.general);
    await startPlayback(page);
    await expect(page.locator(BUTTON)).toHaveCount(1);
    await expect(page.locator('.ytp-right-controls-left .ytp-settings-button').evaluate(
      settings => settings.previousElementSibling.classList.contains('tubekit-video-rotation-button'),
    )).resolves.toBe(true);
    await hoverPlayer(page);
    await shot('video-rotation-1-button');
  });

  test('each press turns the video 90 degrees and four presses return to 0', async ({ page, shot }) => {
    await settledWatch(page, VIDEOS.general);
    await startPlayback(page);
    await expect(page.locator(BUTTON)).toHaveCount(1);
    await expectAngle(page, 0);
    const flatHeight = await settledHeight(page);

    for (const angle of [90, 180, 270, 0]) {
      await clickRotation(page);
      await expectAngle(page, angle, flatHeight);
      await shot(`video-rotation-2-after-${angle}`);
    }
    await expect(page.locator(BUTTON)).toHaveCount(1);
  });

  test('moving to another video returns the rotation to 0', async ({ page, shot }) => {
    await settledWatch(page, VIDEOS.general);
    await startPlayback(page);
    await clickRotation(page);
    await expectAngle(page, 90);

    await page.locator('#tubekit-related-tab').click();
    const { link, id } = await pickRelatedLink(page);
    await link.click();
    await page.waitForURL(new RegExp(`[?&]v=${id}`));
    await expect(page.locator('ytd-watch-flexy')).toHaveAttribute('video-id', id, PAGE_LOAD);
    await clearAds(page);
    await expect.poll(() => rotationState(page).then(state => state.classes)).toEqual([]);
    await expect.poll(() => rotationState(page).then(state => state.rotate)).toBe('none');
    await expect(page.locator(BUTTON)).toHaveCount(1);
    await shot('video-rotation-3-other-video');
  });
});
