import { TAGS, VIDEOS } from './videos.js';
import {
  PAGE_LOAD,
  box,
  clearAds,
  expect,
  gotoYoutube,
  hoverPlayer,
  newInitializedPage,
  openDescription,
  openWatch,
  pureTest as test,
  settledWatch,
  sideRailShown,
  startPlayback,
} from './fixtures.js';

const AD_PRONE_VIDEO = 'dQw4w9WgXcQ';
const SHORTS_TAB = 'https://www.youtube.com/@YouTube/shorts';
const MOBILE_SHORTS_RESULTS = 'https://m.youtube.com/results?search_query=%23shorts';
const EXPANDED = 'ENGAGEMENT_PANEL_VISIBILITY_EXPANDED';
const AD_PANEL_ID = 'engagement-panel-ads';
const SIDE_RAIL_VISITS = 3;
const PANEL_TITLE = 'ytd-engagement-panel-title-header-renderer [id="title-text"]';

function sharedPage(options = {}) {
  const holder = { page: null, context: null };
  test.beforeAll(async ({ browser }, testInfo) => {
    const created = await newInitializedPage(browser, testInfo, { tubekit: false });
    holder.page = created.page;
    holder.context = created.context;
    await options.setup?.(created.page);
  });
  test.afterAll(async () => {
    await holder.context?.close();
  });
  return holder;
}

const playerCall = (page, method, ...args) => page.evaluate(
  ([name, params]) => document.querySelector('#movie_player')[name](...params),
  [method, args],
);

const rectOf = (page, selector) => page.evaluate(target => {
  const rect = document.querySelector(target)?.getBoundingClientRect();
  return rect && { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom, width: rect.width, height: rect.height };
}, selector);

test.describe('YouTube player and watch page assumptions', { tag: TAGS.desktop }, () => {
  const holder = sharedPage({
    async setup(page) {
      await settledWatch(page, VIDEOS.general);
      await startPlayback(page);
    },
  });

  test('getPlayerResponse (videoKeywords, playerFollowsVideo): videoDetails has the videoId and a keywords array', async () => {
    const details = (await playerCall(holder.page, 'getPlayerResponse')).videoDetails;
    expect(details.videoId).toBe(VIDEOS.general);
    expect(Array.isArray(details.keywords)).toBe(true);
    expect(details.keywords.every(keyword => typeof keyword === 'string')).toBe(true);
  });

  test('getVideoContentRect (videoContentRect, video-rotation): returns left, top, width and height inside the player', async () => {
    const { page } = holder;
    const rect = await playerCall(page, 'getVideoContentRect');
    for (const key of ['left', 'top', 'width', 'height']) expect(typeof rect[key]).toBe('number');
    expect(rect.width).toBeGreaterThan(0);
    expect(rect.height).toBeGreaterThan(0);
    const player = await rectOf(page, '#movie_player');
    expect(rect.width).toBeLessThanOrEqual(player.width + 1);
    expect(rect.height).toBeLessThanOrEqual(player.height + 1);
  });

  test('related items (right-rail-comments styles): related cards are yt-lockup-view-model or ytd-compact-video-renderer', async () => {
    const count = await holder.page.locator('#related yt-lockup-view-model, #related ytd-compact-video-renderer').count();
    expect(count).toBeGreaterThan(0);
  });

  test('COMMENTS_SELECTOR findNativeComments and findCommentsHome: ytd-comments#comments lives in #primary #below', async () => {
    const { page } = holder;
    await expect(page.locator('#primary #below')).toHaveCount(1);
    await expect(page.locator('#primary #below ytd-comments#comments')).toHaveCount(1);
  });

  test('--ytd-masthead-height fallback (right-rail-comments styles): the masthead is 56px tall, the value the styles fall back to', async () => {
    const { page } = holder;
    const height = await page.evaluate(() => document.querySelector('ytd-masthead').getBoundingClientRect().height);
    expect(height).toBe(56);
    const variable = await page.evaluate(() => getComputedStyle(document.querySelector('#secondary')).getPropertyValue('--ytd-masthead-height').trim());
    if (variable) expect(parseFloat(variable)).toBe(56);
  });

  test('PANEL_SELECTOR and PANEL_COMMENTS_TARGET_ID (findYoutubePanels): engagement panels sit in #panels with visibility and target-id, and the comments panel is collapsed', async () => {
    const { page } = holder;
    const panels = await page.evaluate(() => [...document.querySelectorAll('#secondary-inner ytd-engagement-panel-section-list-renderer')]
      .map(panel => ({ id: panel.getAttribute('target-id'), visibility: panel.getAttribute('visibility'), parent: panel.parentElement.id })));
    expect(panels.length).toBeGreaterThan(0);
    expect(panels.every(panel => panel.visibility === 'ENGAGEMENT_PANEL_VISIBILITY_HIDDEN')).toBe(true);
    expect(panels.filter(panel => panel.id !== AD_PANEL_ID).every(panel => panel.parent === 'panels')).toBe(true);
    expect(panels.map(panel => panel.id)).toContain('engagement-panel-comments-section');
  });

  test('progress bar preview (video-rotation styles): hovering the progress bar shows a .ytp-tooltip-bg whose style holds the /sb/ storyboard', async () => {
    const { page } = holder;
    await hoverPlayer(page);
    const bar = await box(page.locator('#movie_player .ytp-progress-bar'));
    await page.mouse.move(bar.x + bar.width * 0.4, bar.y + bar.height / 2);
    await expect(page.locator('#movie_player .ytp-tooltip-bg[style*="/sb/"]')).toBeAttached({ timeout: 15_000 });
  });

  test('html lang (right-rail-comments labels): the document language is set for the Korean labels', async () => {
    const lang = await holder.page.evaluate(() => document.documentElement.lang);
    expect(lang.toLowerCase()).toMatch(/^ko/);
  });

  test('findVideoPreview and supportsVideoPreviewAnchoring (right-rail-comments): ytd-app holds #video-preview and YouTube positions it with CSS anchor positioning', async () => {
    const { page } = holder;
    await expect(page.locator('ytd-app > #video-preview')).toHaveCount(1);
    const anchoring = await page.evaluate(() => {
      const browserSupported = typeof CSS !== 'undefined' &&
        typeof CSS.supports === 'function' &&
        CSS.supports('anchor-name', '--a') &&
        CSS.supports('position-anchor', '--a') &&
        CSS.supports('top', 'anchor(top)') &&
        CSS.supports('width', 'anchor-size(width)');
      const flag = window.ytcfg?.get?.('EXPERIMENT_FLAGS')?.web_video_preview_anchor_positioning === true;
      let ruleUsesAnchor = false;
      for (const sheet of document.styleSheets) {
        let rules;
        try { rules = sheet.cssRules; } catch { continue; }
        for (const rule of rules) {
          if (rule.selectorText?.includes('.ytdVideoPreviewLoaderAnchored') && /anchor\(top\)/.test(rule.cssText) && /anchor-size\(width\)/.test(rule.cssText)) {
            ruleUsesAnchor = true;
            break;
          }
        }
        if (ruleUsesAnchor) break;
      }
      return { browserSupported, flag, ruleUsesAnchor };
    });
    expect(anchoring).toStrictEqual({ browserSupported: true, flag: true, ruleUsesAnchor: true });
  });
});

test.describe('YouTube screen state assumptions', { tag: TAGS.desktop }, () => {
  const holder = sharedPage({
    async setup(page) {
      await settledWatch(page, VIDEOS.general);
    },
  });

  test('theater (TWO_COLUMN_ABSENT, isTwoColumnScreen): the size button sets theater on the watch and a second press clears it', async () => {
    const { page } = holder;
    const watch = page.locator('ytd-watch-flexy');
    await hoverPlayer(page);
    await page.locator('.ytp-size-button').click();
    await expect(watch).toHaveAttribute('theater', /.*/);
    await expect(page.locator('#secondary-inner > #related')).toHaveCount(1);
    await hoverPlayer(page);
    await page.locator('.ytp-size-button').click();
    await expect(watch).not.toHaveAttribute('theater', /.*/);
  });

  test('fullscreen (FULLSCREEN_ATTRIBUTE, isFullscreen, isBrowserFullscreen): the button sets fullscreen on the watch, fires fullscreenchange and sets document.fullscreenElement', async () => {
    const { page } = holder;
    await page.evaluate(() => {
      window.__fullscreenEvents = 0;
      window.addEventListener('fullscreenchange', () => { window.__fullscreenEvents += 1; }, true);
    });
    await hoverPlayer(page);
    await page.locator('.ytp-fullscreen-button').click();
    await expect.poll(() => page.evaluate(() => Boolean(document.fullscreenElement))).toBe(true);
    await expect(page.locator('ytd-watch-flexy')).toHaveAttribute('fullscreen', /.*/);
    await page.evaluate(() => document.exitFullscreen());
    await expect.poll(() => page.evaluate(() => Boolean(document.fullscreenElement))).toBe(false);
    await expect(page.locator('ytd-watch-flexy')).not.toHaveAttribute('fullscreen', /.*/);
    expect(await page.evaluate(() => window.__fullscreenEvents)).toBeGreaterThanOrEqual(2);
  });
});

test.describe('YouTube SPA navigation assumptions', { tag: TAGS.desktop }, () => {
  const log = { start: null, nextId: null, hidden: null, back: null };
  const holder = sharedPage({
    async setup(page) {
      await settledWatch(page, VIDEOS.general);
      await page.evaluate(() => {
        const state = { events: [], attribute: [], media: [], popstates: 0, navigate: [] };
        window.__e2e = state;
        const watchId = () => document.querySelector('ytd-watch-flexy')?.getAttribute('video-id');
        const urlId = () => new URL(location.href).searchParams.get('v');
        for (const type of ['yt-navigate-start', 'yt-navigate-finish', 'yt-page-data-updated', 'yt-player-updated']) {
          document.addEventListener(type, () => state.events.push(type), true);
        }
        document.addEventListener('yt-navigate', event => {
          state.navigate.push({ watchVideoId: event.detail?.endpoint?.watchEndpoint?.videoId || null, hasReel: Boolean(event.detail?.endpoint?.reelWatchEndpoint) });
        }, true);
        for (const type of ['loadstart', 'loadedmetadata', 'playing']) {
          document.addEventListener(type, event => {
            if (event.target.tagName === 'VIDEO' && event.target.closest('#movie_player')) state.media.push(type);
          }, true);
        }
        window.addEventListener('popstate', () => { state.popstates += 1; }, true);
        state.mismatch = [];
        setInterval(() => {
          if (urlId() !== watchId()) state.mismatch.push({ urlId: urlId(), watchId: watchId() });
        }, 2);
        new MutationObserver(() => state.attribute.push({ urlId: urlId(), watchId: watchId() }))
          .observe(document.querySelector('ytd-watch-flexy'), { attributes: true, attributeFilter: ['video-id'] });
      });
      const link = page.locator('#related a[href^="/watch?v="]:not([href*="list="])').filter({ visible: true }).first();
      const href = await link.getAttribute('href');
      log.nextId = new URL(href, 'https://www.youtube.com').searchParams.get('v');
      await link.click();
      await page.waitForURL(new RegExp(`[?&]v=${log.nextId}`));
      await expect(page.locator('ytd-watch-flexy')).toHaveAttribute('video-id', log.nextId, PAGE_LOAD);
      await clearAds(page);
      await page.waitForFunction(() => ['loadstart', 'loadedmetadata', 'playing'].every(type => window.__e2e.media.includes(type)), null, { timeout: 10_000 }).catch(() => {});
      log.start = await page.evaluate(() => structuredClone(window.__e2e));
      await page.goBack();
      await page.waitForURL(new RegExp(`[?&]v=${VIDEOS.general}`));
      await expect(page.locator('ytd-watch-flexy')).toHaveAttribute('video-id', VIDEOS.general, PAGE_LOAD);
      log.back = await page.evaluate(() => ({ popstates: window.__e2e.popstates, urlId: new URL(location.href).searchParams.get('v') }));
      await page.locator('a#logo, ytd-masthead a#logo').first().click();
      await page.waitForURL(url => url.pathname === '/');
      await page.waitForFunction(() => {
        const watches = [...document.querySelectorAll('ytd-watch-flexy')];
        return watches.length > 0 && watches.every(watch => watch.hasAttribute('hidden'));
      }, null, { timeout: 10_000 }).catch(() => {});
      log.hidden = await page.evaluate(() => {
        const watches = [...document.querySelectorAll('ytd-watch-flexy')];
        return { count: watches.length, hidden: watches.map(watch => watch.hasAttribute('hidden')) };
      });
    },
  });

  test('yt-navigate (shorts-to-watch rewriteEndpoint): a related link click fires it on the document with detail.endpoint.watchEndpoint.videoId', async () => {
    expect(holder.page).toBeTruthy();
    expect(log.start.navigate.map(entry => entry.watchVideoId)).toContain(log.nextId);
    expect(log.start.navigate.every(entry => entry.hasReel === false)).toBe(true);
  });

  test('yt-navigate-start, yt-navigate-finish and yt-page-data-updated (right-rail-comments, video-rotation): all fire when moving to another video, start before finish', async () => {
    const events = log.start.events;
    expect(events).toEqual(expect.arrayContaining(['yt-navigate-start', 'yt-navigate-finish', 'yt-page-data-updated']));
    expect(events.indexOf('yt-navigate-start')).toBeLessThan(events.indexOf('yt-navigate-finish'));
  });

  test('yt-player-updated (video-rotation): fires on the document while moving to another video', async () => {
    expect(log.start.events).toContain('yt-player-updated');
  });

  test('pageFollowsUrl pageVideoId: the address names the new video while the watch video-id still names the old one, and video-id follows afterwards', async () => {
    const ahead = log.start.mismatch.find(entry => entry.urlId === log.nextId);
    expect(ahead, 'the address never led the watch video-id').toBeTruthy();
    expect(ahead.watchId).toBe(VIDEOS.general);
    const follow = log.start.attribute.find(entry => entry.watchId === log.nextId);
    expect(follow).toBeTruthy();
    expect(follow.urlId).toBe(log.nextId);
  });

  test('media events (video-rotation onMediaEvent, max-quality playing): loadstart, loadedmetadata and playing from the main video reach a capturing document listener', async () => {
    expect(log.start.media).toEqual(expect.arrayContaining(['loadstart', 'loadedmetadata', 'playing']));
  });

  test('popstate (right-rail-comments onUrlChanged): going back fires popstate and restores the previous address', async () => {
    expect(log.back.popstates).toBeGreaterThanOrEqual(1);
    expect(log.back.urlId).toBe(VIDEOS.general);
  });

  test('WATCH_HIDDEN_ATTRIBUTE isWatchHidden: the watch is hidden once the home page is open', async () => {
    expect(log.hidden.count).toBeGreaterThanOrEqual(1);
    expect(log.hidden.hidden.every(Boolean)).toBe(true);
  });
});

test.describe('YouTube panel assumptions', { tag: TAGS.desktop }, () => {
  const holder = sharedPage({
    async setup(page) {
      await settledWatch(page, VIDEOS.chapters);
      await page.evaluate(() => {
        window.__panelRequests = [];
        document.addEventListener('yt-action', event => {
          if (event.detail?.actionName !== 'yt-engagement-panel-visible-changed') return;
          const data = Array.isArray(event.detail.args) ? event.detail.args[0] : null;
          window.__panelRequests.push({
            targetId: typeof data?.targetId === 'string' ? data.targetId : '',
            title: data?.header?.engagementPanelTitleHeaderRenderer?.title?.runs?.map(run => run.text).join('') || '',
          });
        }, true);
      });
      await openDescription(page);
      await page.locator('button:has-text("스크립트 표시")').filter({ visible: true }).first().click();
      await expect(page.locator(`ytd-engagement-panel-section-list-renderer[visibility="${EXPANDED}"]`)).toHaveCount(1);
    },
  });

  test('ytd-live-chat-frame collapsed (CHAT_COLLAPSED_ATTRIBUTE): a video whose chat replay is off keeps the frame collapsed', async () => {
    await expect(holder.page.locator('#chat-container ytd-live-chat-frame, ytd-live-chat-frame').first()).toHaveAttribute('collapsed', /.*/);
  });

  test('yt-action yt-engagement-panel-visible-changed (watchPanelRequests): opening the transcript reports a request and expands a panel with a title and a close button', async () => {
    const { page } = holder;
    const expanded = page.locator(`ytd-engagement-panel-section-list-renderer[visibility="${EXPANDED}"]`);
    await expect(expanded).toHaveCount(1);
    await expect(expanded).toBeVisible();
    await expect(expanded.locator(PANEL_TITLE)).not.toHaveText('');
    await expect(expanded.locator('#visibility-button button')).toBeVisible();
    await expect(page.locator('#secondary-inner > #panels > ytd-engagement-panel-section-list-renderer', { has: page.locator(PANEL_TITLE) }).first()).toBeAttached();
    const requests = await page.evaluate(() => window.__panelRequests);
    expect(requests.length).toBeGreaterThan(0);
  });

  test('panelOfRequest: the expanded panel is found from the request by its target-id, or by its title when the request or panel has no target-id', async ({}, testInfo) => {
    const { page } = holder;
    const expanded = page.locator(`ytd-engagement-panel-section-list-renderer[visibility="${EXPANDED}"]`);
    const attribute = await expanded.getAttribute('target-id');
    const title = (await expanded.locator(PANEL_TITLE).innerText()).replace(/\s+/g, ' ').trim();
    const sideRail = await sideRailShown(page);
    const names = request => (Boolean(request.targetId) && attribute === request.targetId) || (Boolean(request.title) && title === request.title);
    let request = null;
    await expect.poll(async () => {
      const requests = await page.evaluate(() => window.__panelRequests);
      request = (sideRail ? requests : requests.slice(-1)).findLast(names) ?? null;
      return request;
    }).not.toBeNull();
    testInfo.annotations.push({ type: 'route', description: `request targetId=${JSON.stringify(request.targetId)} title=${JSON.stringify(request.title)}; panel target-id=${JSON.stringify(attribute)} title=${JSON.stringify(title)}` });
  });

});

test.describe('YouTube live chat replay assumptions', { tag: TAGS.desktop }, () => {
  const holder = sharedPage({
    async setup(page) {
      await settledWatch(page, VIDEOS.liveReplay);
      await page.waitForFunction(() => {
        const frame = document.querySelector('ytd-live-chat-frame iframe');
        return frame?.contentWindow?.location.pathname.startsWith('/live_chat') ?? false;
      }, null, PAGE_LOAD);
    },
  });

  test('live chat address (EMBED_SHORTS_OR_CHAT_PATH, isEmbedShortsOrChatPage): the chat frame is a /live_chat page whose top window is the watch page', async () => {
    const info = await holder.page.evaluate(() => {
      const frame = document.querySelector('ytd-live-chat-frame iframe');
      return { path: frame.contentWindow.location.pathname, framed: frame.contentWindow.top !== frame.contentWindow, topIsPage: frame.contentWindow.top === window };
    });
    expect(info.path).toMatch(/^\/live_chat/);
    expect(info.framed).toBe(true);
    expect(info.topIsPage).toBe(true);
  });
});

test.describe('YouTube shorts assumptions on desktop', { tag: TAGS.desktop }, () => {
  test('yt-navigate with reelWatchEndpoint (shorts-to-watch rewriteEndpoint): opening a short from a shorts list names the video and arrives at /shorts/<id> with yt-navigate-finish', async ({ page }) => {
    await gotoYoutube(page, SHORTS_TAB, 'ytd-app');
    const link = page.locator('a[href^="/shorts/"]').filter({ visible: true }).first();
    await expect(link).toBeVisible();
    await page.evaluate(() => {
      window.__shorts = { navigate: [], finished: [] };
      document.addEventListener('yt-navigate', event => {
        const endpoint = event.detail?.endpoint;
        window.__shorts.navigate.push({
          videoId: endpoint?.reelWatchEndpoint?.videoId || null,
          url: endpoint?.commandMetadata?.webCommandMetadata?.url || null,
          webPageType: endpoint?.commandMetadata?.webCommandMetadata?.webPageType || null,
          hasClickTracking: typeof endpoint?.clickTrackingParams === 'string',
        });
      }, true);
      document.addEventListener('yt-navigate-finish', () => window.__shorts.finished.push(location.pathname), true);
    });
    await link.click();
    await page.waitForURL(/\/shorts\/[A-Za-z0-9_-]{11}/);
    await expect.poll(() => page.evaluate(() => window.__shorts.finished.length)).toBeGreaterThan(0);
    const shorts = await page.evaluate(() => window.__shorts);
    const id = new URL(page.url()).pathname.split('/')[2];
    const event = shorts.navigate.find(entry => entry.videoId);
    expect(event).toBeTruthy();
    expect(event.videoId).toBe(id);
    expect(event.url).toBe(`/shorts/${id}`);
    expect(event.webPageType).toBe('WEB_PAGE_TYPE_SHORTS');
    expect(event.hasClickTracking).toBe(true);
    expect(shorts.finished.at(-1)).toBe(`/shorts/${id}`);
  });

});

test.describe('YouTube ads assumptions on desktop', { tag: TAGS.desktop }, () => {
  test('AD_CLASSES isAdShowing: while an ad plays the player carries ad-showing or ad-interrupting (skipped when no ad is shown)', async ({ page }) => {
    await gotoYoutube(page, `https://www.youtube.com/watch?v=${AD_PRONE_VIDEO}`, '#movie_player');
    let seen = null;
    const deadline = Date.now() + 10_000;
    while (!seen && Date.now() < deadline) {
      seen = await page.evaluate(() => {
        const player = document.querySelector('#movie_player');
        const found = ['ad-showing', 'ad-interrupting'].filter(name => player.classList.contains(name));
        return found.length ? found : null;
      });
      if (!seen) await page.waitForTimeout(500);
    }
    test.skip(!seen, 'YouTube showed no ad on the ad-prone video in this session, so the ad classes could not be observed');
    expect(seen.length).toBeGreaterThan(0);
    await clearAds(page);
    const after = await page.evaluate(() => ['ad-showing', 'ad-interrupting'].some(name => document.querySelector('#movie_player').classList.contains(name)));
    expect(after).toBe(false);
  });
});

test.describe('YouTube side rail screen rollout', { tag: TAGS.windowsChrome }, () => {
  test('SIDE_RAIL_ATTRIBUTE (right-rail-comments): the side rail screen is still an experiment that not every fresh visit gets', async ({ browser }, testInfo) => {
    const visits = await Promise.all(Array.from({ length: SIDE_RAIL_VISITS }, async () => {
      const { context, page } = await newInitializedPage(browser, testInfo, { tubekit: false });
      try {
        await openWatch(page, VIDEOS.general);
        return await sideRailShown(page);
      } finally {
        await context.close();
      }
    }));
    const shown = visits.filter(Boolean).length;
    const result = `side rail screen: ${shown} of ${visits.length} fresh visits`;
    testInfo.annotations.push({ type: 'rollout', description: result });
    console.log(result);
    expect(shown, `YouTube가 아이콘 줄 화면을 도입한 것으로 보임(${result}). 로그인한 기기에서도 보이는지 확인하고 댓글 패널 드랍을 검토한다`).toBeLessThan(visits.length);
  });
});

test.describe('YouTube mobile assumptions', { tag: TAGS.iphone }, () => {
  test('iPhone user agent (isDesktopSite): www.youtube.com sends an iPhone to m.youtube.com', async ({ page }) => {
    await gotoYoutube(page, `https://www.youtube.com/watch?v=${VIDEOS.general}`, '#movie_player');
    expect(new URL(page.url()).hostname).toBe('m.youtube.com');
  });

  test('mobile player (max-quality on m.youtube.com): #movie_player exposes the quality API', async ({ page }) => {
    await gotoYoutube(page, `https://m.youtube.com/watch?v=${VIDEOS.general}`, '#movie_player');
    await expect.poll(() => page.evaluate(() => {
      const player = document.querySelector('#movie_player');
      return typeof player?.getAvailableQualityData === 'function' && typeof player.setPlaybackQualityRange === 'function' && typeof player.getVideoData === 'function';
    })).toBe(true);
    expect((await playerCall(page, 'getVideoData')).video_id).toBe(VIDEOS.general);
  });

  test('state-navigatestart and state-navigateend (shorts-to-watch mobile): tapping a short from a list arrives at /shorts/<id> and ends with state-navigateend', async ({ page }) => {
    await gotoYoutube(page, MOBILE_SHORTS_RESULTS, 'ytm-app');
    const link = page.locator('a[href^="/shorts/"]').filter({ visible: true }).first();
    await expect(link).toBeVisible();
    await page.evaluate(() => {
      window.__mobile = { ends: [], starts: 0 };
      window.addEventListener('state-navigatestart', () => { window.__mobile.starts += 1; }, true);
      window.addEventListener('state-navigateend', () => window.__mobile.ends.push(location.pathname), true);
    });
    await link.tap();
    await page.waitForURL(/\/shorts\/[A-Za-z0-9_-]{11}/);
    await expect.poll(() => page.evaluate(() => window.__mobile.ends.length)).toBeGreaterThan(0);
    const mobile = await page.evaluate(() => window.__mobile);
    expect(mobile.starts).toBeGreaterThan(0);
    expect(mobile.ends.at(-1)).toMatch(/^\/shorts\/[A-Za-z0-9_-]{11}$/);
  });

  test('navigate window event with reelWatchEndpoint (shorts-to-watch mobile rewriteEndpoint): tapping a short from a list fires it with detail.endpoint and detail.href', async ({ page }) => {
    await gotoYoutube(page, MOBILE_SHORTS_RESULTS, 'ytm-app');
    const link = page.locator('a[href^="/shorts/"]').filter({ visible: true }).first();
    await expect(link).toBeVisible();
    await page.evaluate(() => {
      window.__navigate = [];
      window.addEventListener('navigate', event => window.__navigate.push({
        videoId: event.detail?.endpoint?.reelWatchEndpoint?.videoId || null,
        href: event.detail?.href || null,
      }), true);
    });
    await link.tap();
    await page.waitForURL(/\/shorts\/[A-Za-z0-9_-]{11}/);
    await expect.poll(() => page.evaluate(() => window.__navigate.length), { message: 'no window "navigate" event reached a capturing listener while the short opened' }).toBeGreaterThan(0);
    const events = await page.evaluate(() => window.__navigate);
    expect(events.some(entry => entry.videoId && entry.href === `/shorts/${entry.videoId}`)).toBe(true);
  });

});
