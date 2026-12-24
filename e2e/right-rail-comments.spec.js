import { TAGS, VIDEOS } from './videos.js';
import { PAGE_LOAD, box, clearAds, clickUntil, expect, hoverPlayer, openDescription, pickRelatedLink, settledWatch, sideRailShown, test } from './fixtures.js';

const SCROLLBAR_AREA = 14;
const ROOT = '#tubekit-root';
const COMMENTS_PANE = '#tubekit-comments-pane';
const RELATED_PANE = '#tubekit-related-pane';
const YOUTUBE_TABS = '#tubekit-youtube-tabs';
const ENGAGEMENT_EXPANDED = 'ytd-engagement-panel-section-list-renderer[visibility="ENGAGEMENT_PANEL_VISIBILITY_EXPANDED"]';
const TWO_COLUMNS = 'is-two-columns_';
const SIDE_RAIL_PANEL_EXTRA_WIDTH = 18;

const commentsTab = page => page.locator('#tubekit-comments-tab');
const relatedTab = page => page.locator('#tubekit-related-tab');
const root = page => page.locator(ROOT);
const watch = page => page.locator('ytd-watch-flexy');

async function expectTab(page, tab) {
  const selected = tab === 'comments' ? commentsTab(page) : relatedTab(page);
  const other = tab === 'comments' ? relatedTab(page) : commentsTab(page);
  await expect(selected).toHaveAttribute('aria-selected', 'true');
  await expect(other).toHaveAttribute('aria-selected', 'false');
}

async function expectPanelStands(page, label) {
  try {
    await expect(root(page)).toBeVisible(PAGE_LOAD);
  } catch (error) {
    const state = await page.evaluate(() => ({
      url: location.pathname + location.search,
      watchVideoId: document.querySelector('ytd-watch-flexy')?.getAttribute('video-id'),
      suspended: document.querySelector('#tubekit-root')?.dataset.suspended ?? 'no root',
      htmlClass: document.documentElement.className,
      openChats: document.querySelectorAll('ytd-live-chat-frame:not([collapsed])').length,
      expandedPanels: [...document.querySelectorAll('ytd-engagement-panel-section-list-renderer[visibility="ENGAGEMENT_PANEL_VISIBILITY_EXPANDED"]')].map(panel => panel.getAttribute('target-id') || panel.querySelector('[id="title-text"]')?.textContent.trim()),
      twoColumns: document.querySelector('ytd-watch-flexy')?.hasAttribute('is-two-columns_'),
    })).catch(() => ({}));
    throw new Error(`${label}: the panel is not shown (${JSON.stringify(state)})\n${error.message}`);
  }
}

async function expectCommentsInPanel(page, { threads = true } = {}) {
  await expect(page.locator(`${COMMENTS_PANE} ytd-comments#comments`)).toHaveCount(1);
  if (threads) await expect(page.locator(`${COMMENTS_PANE} ytd-comment-thread-renderer`).first()).toBeAttached({ timeout: 30_000 });
}

async function expectPanelBesidePlayer(page, { topAligned = true } = {}) {
  const player = await box(page.locator('#movie_player'));
  const panel = await box(root(page));
  expect(panel.x).toBeGreaterThanOrEqual(player.right);
  if (topAligned) expect(Math.abs(panel.y - player.y)).toBeLessThanOrEqual(2);
}

async function openTranscript(page) {
  await openDescription(page);
  const button = page.locator('button:has-text("스크립트 표시")').filter({ visible: true }).first();
  await button.click();
  await page.evaluate(() => window.scrollTo(0, 0));
}

test.describe('right rail comments on desktop', { tag: TAGS.desktop }, () => {
  test('opening a video stands the comments panel on the comments tab beside the player', async ({ page, shot }) => {
    await settledWatch(page, VIDEOS.general);
    await expect(root(page)).toBeVisible(PAGE_LOAD);
    await expectTab(page, 'comments');
    await expectCommentsInPanel(page);
    await expect(page.locator(`${RELATED_PANE} > #related`)).toHaveCount(1);
    await expect(page.locator('#secondary-inner > #related')).toHaveCount(0);
    await page.evaluate(() => window.scrollTo(0, 0));
    await expectPanelBesidePlayer(page);
    await shot('right-rail-comments-1-comments-tab');
  });

  test('the related videos tab swaps the pane and shows the related list', async ({ page, shot }) => {
    await settledWatch(page, VIDEOS.general);
    await expect(root(page)).toBeVisible(PAGE_LOAD);
    await relatedTab(page).click();
    await expectTab(page, 'related');
    await expect(page.locator(RELATED_PANE)).toBeVisible();
    await expect(page.locator(COMMENTS_PANE)).toBeHidden();
    const items = page.locator(`${RELATED_PANE} a[href^="/watch?v="]`);
    await expect(items.first()).toBeVisible();
    await shot('right-rail-comments-2-related-tab');
    await commentsTab(page).click();
    await expectTab(page, 'comments');
    await expect(page.locator(COMMENTS_PANE)).toBeVisible();
  });

  test('moving to another video and back puts the panel on that video with the comments tab', async ({ page, shot }) => {
    await settledWatch(page, VIDEOS.general);
    await expectPanelStands(page, 'opening the first video');
    await relatedTab(page).click();
    await expectTab(page, 'related');
    const { link, id } = await pickRelatedLink(page);
    await link.click();
    await page.waitForURL(new RegExp(`[?&]v=${id}`));
    await expect(watch(page)).toHaveAttribute('video-id', id, PAGE_LOAD);
    await clearAds(page);
    await expectPanelStands(page, 'after clicking the related video');
    await expectTab(page, 'comments');
    await expectCommentsInPanel(page, { threads: false });
    await page.evaluate(() => window.scrollTo(0, 0));
    await expectPanelBesidePlayer(page, { topAligned: false });
    await shot('right-rail-comments-3-clicked-related');

    await page.goBack();
    await page.waitForURL(new RegExp(`[?&]v=${VIDEOS.general}`));
    await expect(watch(page)).toHaveAttribute('video-id', VIDEOS.general, PAGE_LOAD);
    await clearAds(page);
    await expectPanelStands(page, 'after going back');
    await expectTab(page, 'comments');
    await expectCommentsInPanel(page);
    await shot('right-rail-comments-4-back');

    await page.goForward();
    await page.waitForURL(new RegExp(`[?&]v=${id}`));
    await expect(watch(page)).toHaveAttribute('video-id', id, PAGE_LOAD);
    await clearAds(page);
    await expectPanelStands(page, 'after going forward');
    await expectTab(page, 'comments');
    await expectCommentsInPanel(page, { threads: false });
    await shot('right-rail-comments-5-forward');
  });

  test('the panel exists from a 1000px content width and is absent below it, with the scrollbar areas apart', async ({ page, shot }) => {
    await settledWatch(page, VIDEOS.general);
    await expect(root(page)).toBeVisible(PAGE_LOAD);
    const pageScrollbar = await page.evaluate(() => innerWidth - document.documentElement.clientWidth);
    const boundary = 1000 + pageScrollbar;

    await page.setViewportSize({ width: boundary - 1, height: 900 });
    await expect(watch(page)).not.toHaveAttribute(TWO_COLUMNS, /.*/);
    await expect(root(page)).toHaveCount(0);
    await expect(page.locator('ytd-comments#comments')).toHaveCount(1);
    await shot(`right-rail-comments-6-${boundary - 1}px`);

    for (const width of [boundary, 1100, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await expect(watch(page)).toHaveAttribute(TWO_COLUMNS, /.*/);
      await expect(root(page)).toBeVisible();
      await expectCommentsInPanel(page);
      await expect.poll(async () => {
        const viewport = page.viewportSize().width;
        const pane = await box(page.locator(COMMENTS_PANE));
        const comments = await box(page.locator(`${COMMENTS_PANE} > ytd-comments#comments`));
        const tabs = await box(page.locator('#tubekit-tabs'));
        const rootBox = await box(root(page));
        const railContentRight = await page.locator('#secondary').evaluate(rail => {
          const { right } = rail.getBoundingClientRect();
          return right - parseFloat(getComputedStyle(rail).paddingRight);
        });
        return {
          railKeepsRightMargin: railContentRight <= viewport - 1,
          panelStaysInsideRailMargin: rootBox.right <= railContentRight + 0.5 && pane.right <= railContentRight + 0.5,
          paneKeepsOwnScrollbarArea: Math.abs(pane.right - comments.right - SCROLLBAR_AREA) <= 1,
          contentClearsPageScrollbar: comments.right <= viewport - SCROLLBAR_AREA + 0.5,
          tabsClearPageScrollbar: tabs.right <= viewport - SCROLLBAR_AREA + 0.5,
          tabsClearPaneScrollbar: tabs.right <= rootBox.right - SCROLLBAR_AREA + 0.5,
        };
      }, { message: `scrollbar areas at ${width}px` }).toEqual({
        railKeepsRightMargin: true,
        panelStaysInsideRailMargin: true,
        paneKeepsOwnScrollbarArea: true,
        contentClearsPageScrollbar: true,
        tabsClearPageScrollbar: true,
        tabsClearPaneScrollbar: true,
      });
      await shot(`right-rail-comments-7-${width}px`);
    }
  });

  test('theater mode releases the panel and returns to the chosen tab', async ({ page, shot }) => {
    await settledWatch(page, VIDEOS.general);
    await expect(root(page)).toBeVisible(PAGE_LOAD);
    await relatedTab(page).click();
    await expectTab(page, 'related');

    await hoverPlayer(page);
    await page.locator('.ytp-size-button').click();
    await expect(watch(page)).toHaveAttribute('theater', /.*/);
    await expect(root(page)).toHaveCount(0);
    await expect(page.locator('#secondary-inner > #related')).toHaveCount(1);
    await expect(page.locator('#primary ytd-comments#comments')).toHaveCount(1);
    await shot('right-rail-comments-8-theater');

    await hoverPlayer(page);
    await page.locator('.ytp-size-button').click();
    await expect(watch(page)).not.toHaveAttribute('theater', /.*/);
    await expect(root(page)).toBeVisible();
    await expectTab(page, 'related');
    await shot('right-rail-comments-9-theater-back');
  });

  test('fullscreen holds the panel and gives back the tab and scroll position', async ({ page, shot }) => {
    await settledWatch(page, VIDEOS.general);
    await expect(root(page)).toBeVisible(PAGE_LOAD);
    await relatedTab(page).click();
    await expectTab(page, 'related');
    const pane = page.locator(RELATED_PANE);
    await expect.poll(() => pane.evaluate(node => node.scrollHeight - node.clientHeight)).toBeGreaterThan(500);
    await page.waitForTimeout(500);
    await pane.evaluate(node => { node.scrollTop = 400; });
    await expect.poll(() => pane.evaluate(node => node.scrollTop)).toBeGreaterThan(300);
    const before = await pane.evaluate(node => node.scrollTop);
    await page.waitForTimeout(800);

    await hoverPlayer(page);
    await page.locator('.ytp-fullscreen-button').click();
    await expect.poll(() => page.evaluate(() => Boolean(document.fullscreenElement))).toBe(true);
    await expect(root(page)).toBeHidden();
    await expect(root(page)).toHaveAttribute('data-suspended', 'true');
    await shot('right-rail-comments-10-fullscreen');

    await page.evaluate(() => document.exitFullscreen());
    await expect.poll(() => page.evaluate(() => Boolean(document.fullscreenElement))).toBe(false);
    await expect(root(page)).toBeVisible();
    await expect(root(page)).toHaveAttribute('data-suspended', 'false');
    await expectTab(page, 'related');
    await expect.poll(() => pane.evaluate(node => node.scrollTop)).toBeGreaterThan(before - 2);
    expect(Math.abs((await pane.evaluate(node => node.scrollTop)) - before)).toBeLessThanOrEqual(2);
    await shot('right-rail-comments-11-fullscreen-back');
  });

  test('the video information panel takes the panel place with the same size and gives back the tab', async ({ page, shot }) => {
    await settledWatch(page, VIDEOS.chapters);
    await expect(root(page)).toBeVisible(PAGE_LOAD);
    await relatedTab(page).click();
    await expectTab(page, 'related');
    await page.evaluate(() => window.scrollTo(0, 0));
    const before = await box(root(page));
    const widthGap = await sideRailShown(page) ? SIDE_RAIL_PANEL_EXTRA_WIDTH : 2;
    await shot('right-rail-comments-12-before-information');

    await openTranscript(page);
    const panel = page.locator(`${ENGAGEMENT_EXPANDED}[data-tubekit-panel="shown"]`);
    await expect(panel).toBeVisible();
    await expect(root(page)).toBeHidden();
    await expect(page.locator('html')).toHaveClass(/tubekit-youtube-panels/);
    const after = await box(panel);
    expect(Math.abs(after.x - before.x)).toBeLessThanOrEqual(2);
    expect(Math.abs(after.y - before.y)).toBeLessThanOrEqual(2);
    expect(Math.abs(after.width - before.width)).toBeLessThanOrEqual(widthGap);
    expect(Math.abs(after.height - before.height)).toBeLessThanOrEqual(2);
    await shot('right-rail-comments-13-information-open');

    await clickUntil(panel.locator('#visibility-button button'), async () => (await page.locator(ENGAGEMENT_EXPANDED).count()) === 0);
    await expect(root(page)).toBeVisible();
    await expectTab(page, 'related');
    await expect(page.locator('html')).not.toHaveClass(/tubekit-youtube-panels/);
    await shot('right-rail-comments-14-information-closed');
  });

  test('live chat replay and the video information together become tabs named after their panels', async ({ page, shot }) => {
    await settledWatch(page, VIDEOS.liveReplay);
    const chatFrame = page.locator('ytd-live-chat-frame:not([collapsed])');
    const information = page.locator(ENGAGEMENT_EXPANDED);
    await expect(chatFrame).toBeVisible();
    await expect(page.locator('html')).toHaveClass(/tubekit-youtube-panels/);
    await expect(root(page)).toBeHidden();
    await expect(page.locator(`${YOUTUBE_TABS} [role="tab"]`)).toHaveCount(0);
    await expect(chatFrame).toHaveAttribute('data-tubekit-panel', 'shown');
    await page.evaluate(() => window.scrollTo(0, 0));

    if (await sideRailShown(page)) {
      await openDescription(page);
      await expect(information).toHaveAttribute('data-tubekit-panel', 'shown');
      await expect(information).toBeVisible();
      await expect(chatFrame).toHaveCount(0);
      await expect(page.locator(`${YOUTUBE_TABS} [role="tab"]`)).toHaveCount(0);
      await expect(root(page)).toBeHidden();
      await shot('right-rail-comments-15-side-rail-description');
      return;
    }

    await openTranscript(page);
    const tabs = page.locator(`${YOUTUBE_TABS} [role="tab"]`);
    await expect(tabs).toHaveCount(2);

    const informationTitle = information.locator('ytd-engagement-panel-title-header-renderer [id="title-text"]').first();
    const chatTitle = page.frameLocator('ytd-live-chat-frame iframe').locator('yt-live-chat-header-renderer #label-text, yt-live-chat-header-renderer #title').filter({ hasText: /\S/ }).first();
    await expect(informationTitle).not.toHaveText('');
    await expect(chatTitle).not.toHaveText('');
    const titles = [(await informationTitle.innerText()).trim(), (await chatTitle.innerText()).trim()];
    await expect.poll(async () => (await tabs.allTextContents()).map(text => text.trim()).sort()).toEqual([...titles].sort());
    await expect(page.locator(`${YOUTUBE_TABS} [role="tab"][aria-selected="true"]`)).toHaveCount(1);
    await expect(root(page)).toBeHidden();
    await shot('right-rail-comments-15-youtube-tabs');

    const shownNow = await information.getAttribute('data-tubekit-panel');
    const chatNow = await chatFrame.getAttribute('data-tubekit-panel');
    expect([shownNow, chatNow].sort()).toEqual(['hidden', 'shown']);

    const unselected = page.locator(`${YOUTUBE_TABS} [role="tab"][aria-selected="false"]`);
    const unselectedName = (await unselected.innerText()).trim();
    await unselected.click();
    await expect(page.locator(`${YOUTUBE_TABS} [role="tab"][aria-selected="true"]`)).toHaveText(unselectedName);
    await expect(information).toHaveAttribute('data-tubekit-panel', chatNow);
    await expect(chatFrame).toHaveAttribute('data-tubekit-panel', shownNow);
    const shownPanel = chatNow === 'shown' ? information : chatFrame;
    const hiddenPanel = chatNow === 'shown' ? chatFrame : information;
    await expect(shownPanel).toBeVisible();
    await expect(hiddenPanel).toBeHidden();
    await shot('right-rail-comments-16-youtube-tabs-switched');

    await tabs.filter({ hasText: titles[0] }).first().click();
    await expect(information).toHaveAttribute('data-tubekit-panel', 'shown');
    await expect(information).toBeVisible();
    await expect(chatFrame).toBeHidden();
    await clickUntil(information.locator('#visibility-button button'), async () => (await page.locator(ENGAGEMENT_EXPANDED).count()) === 0);
    await expect(page.locator(`${YOUTUBE_TABS} [role="tab"]`)).toHaveCount(0);
    await expect(chatFrame).toHaveAttribute('data-tubekit-panel', 'shown');
    await expect(chatFrame).toBeVisible();
    await expect(root(page)).toBeHidden();
    await shot('right-rail-comments-16b-chat-only');
  });
});

test.describe('right rail comments on iPad landscape', { tag: TAGS.landscape }, () => {
  test('the panel stands and a tap switches the tab', async ({ page, shot }) => {
    await settledWatch(page, VIDEOS.general);
    await expect(watch(page)).toHaveAttribute(TWO_COLUMNS, /.*/);
    await expect(root(page)).toBeVisible();
    await expectTab(page, 'comments');
    await expectCommentsInPanel(page);
    await page.evaluate(() => window.scrollTo(0, 0));
    await expectPanelBesidePlayer(page);
    await shot('right-rail-comments-17-ipad-landscape');
    await relatedTab(page).tap();
    await expectTab(page, 'related');
    await expect(page.locator(RELATED_PANE)).toBeVisible();
    await shot('right-rail-comments-18-ipad-landscape-related');
    await commentsTab(page).tap();
    await expectTab(page, 'comments');
  });
});

test.describe('right rail comments on iPad portrait', { tag: TAGS.portrait }, () => {
  test('the one column screen has no panel', async ({ page, shot }) => {
    await settledWatch(page, VIDEOS.general);
    await expect(watch(page)).not.toHaveAttribute(TWO_COLUMNS, /.*/);
    await expect(root(page)).toHaveCount(0);
    await expect(page.locator('#primary ytd-comments#comments')).toHaveCount(1);
    await shot('right-rail-comments-19-ipad-portrait');
  });
});
