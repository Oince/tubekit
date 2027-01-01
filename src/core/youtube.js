const PLAYER_ID = 'movie_player';
const AD_CLASSES = ['ad-showing', 'ad-interrupting'];
const WATCH_SELECTOR = 'ytd-watch-flexy';
const VIDEO_ID_PATTERN = /^[A-Za-z0-9_-]{11}$/;
const SHORTS_PATH = /^\/shorts\/([^/]+)\/?$/;
const EMBED_SHORTS_OR_CHAT_PATH = /^\/(embed|shorts|live_chat)(\/|$)/;
const CHAT_PATH = /^\/live_chat(_replay)?(\/|$)/;
const CHAT_REPLAY_PATH = /^\/live_chat_replay(\/|$)/;
const PLAYING_STATE = 1;
const STOPPED_STATES = [-1, 0, 5];

export const PLAYER_SELECTOR = `#${PLAYER_ID}`;
export const NOT_AD_SELECTOR = AD_CLASSES.map(name => `:not(.${name})`).join('');
export const AD_PLAYER_SELECTORS = AD_CLASSES.map(name => `${PLAYER_SELECTOR}.${name}`);
const PLAYER_AREA_SELECTOR = `${PLAYER_SELECTOR}, ytd-player`;

export const PRIMARY_SELECTOR = '#primary';
export const SECONDARY_SELECTOR = '#secondary';
export const SECONDARY_INNER_SELECTOR = '#secondary-inner';
export const PANEL_CONTAINER_SELECTORS = ['#panels', '#chat-container'];
export const RELATED_SELECTORS = ['#related', 'ytd-watch-next-secondary-results-renderer#related'];
export const COMMENTS_SELECTOR = 'ytd-comments#comments';
const COMMENTS_HOME_SELECTOR = `${PRIMARY_SELECTOR} #below`;
const VIDEO_PREVIEW_SELECTOR = '#video-preview';

const PAGE_VIDEO_ID_ATTRIBUTE = 'video-id';
const FULLSCREEN_ATTRIBUTE = 'fullscreen';
export const WATCH_HIDDEN_ATTRIBUTE = 'hidden';
const TWO_COLUMN_PRESENT = ['is-two-columns_'];
const TWO_COLUMN_ABSENT = ['theater', FULLSCREEN_ATTRIBUTE];

export const TWO_COLUMN_SELECTOR = [
  WATCH_SELECTOR,
  ...TWO_COLUMN_PRESENT.map(name => `[${name}]`),
  ...TWO_COLUMN_ABSENT.map(name => `:not([${name}])`),
].join('');
export const NOT_TWO_COLUMN_SELECTORS = [
  ...TWO_COLUMN_PRESENT.map(name => `${WATCH_SELECTOR}:not([${name}])`),
  ...TWO_COLUMN_ABSENT.map(name => `${WATCH_SELECTOR}[${name}]`),
];
export const SCREEN_ATTRIBUTES = [...TWO_COLUMN_PRESENT, ...TWO_COLUMN_ABSENT, PAGE_VIDEO_ID_ATTRIBUTE];

const CHAT_FRAME_SELECTOR = 'ytd-live-chat-frame';
const CHAT_COLLAPSED_ATTRIBUTE = 'collapsed';
const PANEL_SELECTOR = 'ytd-engagement-panel-section-list-renderer';
const PANEL_VISIBILITY_ATTRIBUTE = 'visibility';
const PANEL_EXPANDED_VALUE = 'ENGAGEMENT_PANEL_VISIBILITY_EXPANDED';
const PANEL_COMMENTS_TARGET_ID = 'engagement-panel-comments-section';

const SIDE_RAIL_ATTRIBUTE = 'show-fixed-side-menu';
const SIDE_RAIL_PANEL_OPEN_ATTRIBUTE = 'fixed-panel-expanded';

export const SIDE_RAIL_SELECTOR = `[${SIDE_RAIL_ATTRIBUTE}]`;
export const NOT_SIDE_RAIL_PANEL_OPEN_SELECTOR = `:not([${SIDE_RAIL_PANEL_OPEN_ATTRIBUTE}])`;

export const YOUTUBE_PANEL_ATTRIBUTES = [PANEL_VISIBILITY_ATTRIBUTE, 'hidden', CHAT_COLLAPSED_ATTRIBUTE];

export function isDesktopSite() {
  return location.hostname === 'www.youtube.com';
}

export function isMobileSite() {
  return location.hostname === 'm.youtube.com';
}

export function urlVideoId() {
  try {
    return new URL(location.href).searchParams.get('v') || null;
  } catch {
    return null;
  }
}

export function isVideoPage() {
  return location.pathname === '/watch' && Boolean(urlVideoId());
}

export function videoPageId() {
  return isVideoPage() ? urlVideoId() : null;
}

export function isVideoId(value) {
  return typeof value === 'string' && VIDEO_ID_PATTERN.test(value);
}

export function shortsVideoId() {
  const match = SHORTS_PATH.exec(location.pathname);
  return match && isVideoId(match[1]) ? match[1] : null;
}

export function isEmbedShortsOrChatPage() {
  return EMBED_SHORTS_OR_CHAT_PATH.test(location.pathname);
}

export function isChatPage() {
  return CHAT_PATH.test(location.pathname);
}

export function isChatReplayPage() {
  return CHAT_REPLAY_PATH.test(location.pathname);
}

export function findPlayer() {
  return document.getElementById(PLAYER_ID);
}

export function playerContaining(node) {
  if (!node || typeof node.closest !== 'function') return null;
  return node.closest(PLAYER_SELECTOR);
}

export function playerOfMediaEvent(event) {
  const target = event?.target;
  if (!target || target.tagName !== 'VIDEO') return null;
  return playerContaining(target);
}

export function isPlayerArea(node) {
  return Boolean(node && typeof node.closest === 'function' && node.closest(PLAYER_AREA_SELECTOR));
}

export function isAdShowing(player) {
  return Boolean(player) && AD_CLASSES.some(name => player.classList.contains(name));
}

export function findWatch(player) {
  const holder = player && typeof player.closest === 'function' ? player.closest(WATCH_SELECTOR) : null;
  if (holder) return holder;
  const watches = [...document.querySelectorAll(WATCH_SELECTOR)];
  if (watches.length <= 1) return watches[0] || null;
  return watches.find(watch => !watch.hidden && watch.getClientRects().length > 0) || watches.at(-1) || null;
}

function call(player, method, ...args) {
  if (!player || typeof player[method] !== 'function') throw new TypeError(`player.${method} is unavailable`);
  return player[method](...args);
}

function playerVideoId(player) {
  try {
    return call(player, 'getVideoData').video_id || null;
  } catch {
    return null;
  }
}

export function currentVideoId(player = findPlayer()) {
  if (isVideoPage()) return urlVideoId();
  return isAdShowing(player) ? null : playerVideoId(player);
}

export function playerFollowsVideo(player, videoId) {
  if (!videoId || playerVideoId(player) !== videoId) return false;
  try {
    const responseId = call(player, 'getPlayerResponse')?.videoDetails?.videoId;
    return !responseId || responseId === videoId;
  } catch {
    return true;
  }
}

export function pageVideoId(watch) {
  return watch?.getAttribute(PAGE_VIDEO_ID_ATTRIBUTE) || null;
}

export function pageFollowsUrl(watch) {
  const videoId = urlVideoId();
  return Boolean(videoId && videoId === pageVideoId(watch));
}

export function findApp() {
  return document.querySelector('ytd-app');
}

export function isBrowserFullscreen() {
  return Boolean(document.fullscreenElement);
}

export function isFullscreen(watch) {
  return isBrowserFullscreen() || Boolean(watch?.hasAttribute(FULLSCREEN_ATTRIBUTE));
}

function hasTwoColumnMarks(watch) {
  if (!watch || isBrowserFullscreen()) return false;
  return TWO_COLUMN_PRESENT.every(name => watch.hasAttribute(name)) &&
    TWO_COLUMN_ABSENT.every(name => !watch.hasAttribute(name));
}

export function isTwoColumnScreen(watch) {
  return isVideoPage() && hasTwoColumnMarks(watch);
}

export function isWatchHidden(watch) {
  return !watch || watch.hasAttribute(WATCH_HIDDEN_ATTRIBUTE);
}

export function isTwoColumnScreenLeft(watch) {
  return !isVideoPage() && hasTwoColumnMarks(watch) && !isWatchHidden(watch);
}

export function findSecondaryInner(watch) {
  return watch?.querySelector(SECONDARY_INNER_SELECTOR) || null;
}

export function findCommentsHome(watch) {
  return watch?.querySelector(COMMENTS_HOME_SELECTOR) || watch?.querySelector(PRIMARY_SELECTOR) || null;
}

export const CHAT_PANEL = 'chat';
const ENGAGEMENT_KIND = 'engagement';
const PANEL_REQUEST_ACTION = 'yt-engagement-panel-visible-changed';
const PANEL_TITLE_SELECTOR = 'ytd-engagement-panel-title-header-renderer [id="title-text"]';
const CHAT_HEADER_SELECTOR = 'yt-live-chat-header-renderer';
const CHAT_TITLE_SELECTORS = ['#label-text', '#title'];

function isDisplayed(node) {
  return node.getClientRects().length > 0;
}

export function findYoutubePanels(watch) {
  const inner = findSecondaryInner(watch);
  if (!inner) return [];

  const countsComments = watch.hasAttribute(SIDE_RAIL_ATTRIBUTE);
  const selector = [
    `${CHAT_FRAME_SELECTOR}:not([${CHAT_COLLAPSED_ATTRIBUTE}])`,
    `${PANEL_SELECTOR}[${PANEL_VISIBILITY_ATTRIBUTE}="${PANEL_EXPANDED_VALUE}"]`,
  ].join(', ');
  return [...inner.querySelectorAll(selector)]
    .filter(node => (
      (countsComments || node.matches(CHAT_FRAME_SELECTOR) || (node.getAttribute('target-id') || '') !== PANEL_COMMENTS_TARGET_ID) && isDisplayed(node)
    ))
    .map(element => ({ element, kind: element.matches(CHAT_FRAME_SELECTOR) ? CHAT_PANEL : ENGAGEMENT_KIND }));
}

export function isYoutubePanelOpen(watch) {
  return findYoutubePanels(watch).length > 0;
}

export function findChatFrame(chat) {
  return chat?.querySelector('iframe') || null;
}

function frameDocument(frame) {
  try {
    return frame?.contentDocument || null;
  } catch {
    return null;
  }
}

const chatDocument = (chat) => frameDocument(findChatFrame(chat));

function textOf(node) {
  return (node?.textContent || '').replace(/\s+/g, ' ').trim();
}

export function youtubePanelTitle(panel) {
  if (panel.kind === CHAT_PANEL) {
    const header = chatDocument(panel.element)?.querySelector(CHAT_HEADER_SELECTOR);
    for (const selector of CHAT_TITLE_SELECTORS) {
      const title = textOf(header?.querySelector(selector));
      if (title) return title;
    }
    return '';
  }
  return textOf(panel.element.querySelector(PANEL_TITLE_SELECTOR));
}

export function watchChatTitle(frame, onChange) {
  let observer = null;
  let observed = null;

  const stopObserving = () => {
    observer?.disconnect();
    observer = null;
    observed = null;
  };

  const attach = () => {
    const doc = frameDocument(frame);
    const header = doc?.querySelector(CHAT_HEADER_SELECTOR);
    if (header && header === observed) return;
    stopObserving();
    observed = header || doc?.documentElement || null;
    if (!observed) return;
    observer = new MutationObserver(() => {
      if (!header && doc.querySelector(CHAT_HEADER_SELECTOR)) {
        attach();
        onChange();
      } else if (header) {
        onChange();
      }
    });
    observer.observe(observed, { childList: true, subtree: true, characterData: true });
  };

  const onLoad = () => {
    attach();
    onChange();
  };
  frame.addEventListener('load', onLoad);
  attach();
  return () => {
    frame.removeEventListener('load', onLoad);
    stopObserving();
  };
}

export function watchPanelRequests(onRequest, signal) {
  document.addEventListener('yt-action', (event) => {
    const detail = event.detail;
    if (detail?.actionName !== PANEL_REQUEST_ACTION) return;
    const data = Array.isArray(detail.args) ? detail.args[0] : null;
    const targetId = typeof data?.targetId === 'string' ? data.targetId : '';
    const title = data?.header?.engagementPanelTitleHeaderRenderer?.title?.runs?.map(run => run.text).join('') || '';
    onRequest({ targetId, title });
  }, { capture: true, signal });
}

export function panelOfRequest(panels, { targetId, title }) {
  const engagement = panels.filter(panel => panel.kind === ENGAGEMENT_KIND);
  const byTarget = targetId && engagement.find(panel => panel.element.getAttribute('target-id') === targetId);
  if (byTarget) return byTarget;
  return (title && engagement.find(panel => youtubePanelTitle(panel) === title)) || null;
}

export function videoAspectRatio(player) {
  try {
    const ratio = Number(call(player, 'getVideoAspectRatio'));
    return Number.isFinite(ratio) && ratio > 0 ? ratio : NaN;
  } catch {
    return NaN;
  }
}

export function videoContentRect(player) {
  try {
    const rect = call(player, 'getVideoContentRect');
    return rect && rect.width > 0 && rect.height > 0 ? rect : null;
  } catch {
    return null;
  }
}

function playerState(player) {
  try {
    return call(player, 'getPlayerState');
  } catch {
    return null;
  }
}

export function isPlaying(player) {
  return playerState(player) === PLAYING_STATE;
}

export function isStopped(player) {
  return STOPPED_STATES.includes(playerState(player));
}

export function videoKeywords(player) {
  try {
    const keywords = call(player, 'getPlayerResponse').videoDetails.keywords;
    return Array.isArray(keywords) ? keywords.filter(keyword => typeof keyword === 'string') : [];
  } catch {
    return [];
  }
}

export function setVideoKeywords(player, keywords) {
  try {
    call(player, 'updateVideoData', { keywords });
    return true;
  } catch {
    return false;
  }
}

export function availableQualities(player) {
  try {
    const data = call(player, 'getAvailableQualityData');
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

export function setPlaybackQuality(player, quality, ...format) {
  try {
    call(player, 'setPlaybackQualityRange', quality, quality, ...format);
    return true;
  } catch {
    return false;
  }
}

export function requestLayout() {
  window.dispatchEvent(new Event('resize'));
}

export function findNativeComments(watch, ignoreInside = null) {
  if (!watch) return null;
  const candidates = [...watch.querySelectorAll(COMMENTS_SELECTOR)];
  return candidates.find(node => !(ignoreInside && node.closest(ignoreInside)) && node.closest(PRIMARY_SELECTOR)) || null;
}

export function findNativeRelated(watch) {
  const secondaryInner = findSecondaryInner(watch);
  if (!secondaryInner) return null;
  return [...secondaryInner.children].find(child => child.matches(RELATED_SELECTORS.join(', '))) || null;
}

export function findVideoPreview() {
  const app = findApp();
  if (!app) return null;
  return [...app.children].find(child => child.matches(VIDEO_PREVIEW_SELECTOR)) || null;
}

export function supportsVideoPreviewAnchoring() {
  return typeof CSS !== 'undefined' &&
    typeof CSS.supports === 'function' &&
    CSS.supports('anchor-name', '--a') &&
    CSS.supports('position-anchor', '--a') &&
    CSS.supports('top', 'anchor(top)') &&
    CSS.supports('width', 'anchor-size(width)');
}

export const DESKTOP_ORIGIN = 'https://www.youtube.com';
export const MOBILE_ORIGIN = 'https://m.youtube.com';
const BLANK_PATH = '/robots.txt';
export const DESKTOP_BLANK_ADDRESS = `${DESKTOP_ORIGIN}${BLANK_PATH}`;
const DESKTOP_SETUP_PATTERN = /"appInstallData":"([^"]+)"/;
const MOBILE_VIDEO_INFO_SELECTOR = 'ytm-slim-video-metadata-section-renderer';
export const MOBILE_BELOW_PLAYER_SELECTOR = '.watch-below-the-player';
const MOBILE_PLAYER_AREA_SELECTOR = '#player-container-id';
const NEXT_ADDRESS = '/youtubei/v1/next';
const CHAT_REQUEST = `${NEXT_ADDRESS}?prettyPrint=false&fields=contents.twoColumnWatchNextResults.conversationBar.liveChatRenderer(isReplay,continuations)`;
const CHAT_CLOSE_SELECTOR = '#close-button';
const CHAT_MENU_SELECTOR = 'tp-yt-iron-dropdown';
const DARK_BELOW = 128;
const LOGIN_COOKIE = /(?:^|; )(?:SAPISID|__Secure-3PAPISID)=([^;]+)/;

const MOBILE_WATCH_SELECTOR = 'ytm-watch';
const MOBILE_COMMENTS_SELECTOR = `.${PANEL_COMMENTS_TARGET_ID}`;
export const MOBILE_COMMENT_SELECTOR = `${MOBILE_COMMENTS_SELECTOR} ytm-comment-thread-renderer`;
const MOBILE_COMMENTS_HEADER_SELECTOR = `${MOBILE_COMMENTS_SELECTOR} ytm-comments-header-renderer`;
const MOBILE_COMMENTS_TITLE_SELECTOR = '.engagement-panel-section-list-title-and-context-wrapper';
const MOBILE_COMMENTS_SCROLLER_SELECTOR = '.engagement-panel-content-wrapper';
const COMMENTS_REQUEST_FIELD = 6;
const COMMENTS_OPTIONS_FIELD = 4;
const COMMENTS_SORT_FIELD = 6;
const COMMENTS_PINNED_PREVIEW_FIELD = 37;
const NEWEST_SORT = 1;
const COMMENT_EXTRAS_REQUEST = `${NEXT_ADDRESS}?prettyPrint=false&fields=frameworkUpdates.entityBatchUpdate.mutations.payload(commentEntityPayload(properties.commentId,translateData),commentSurfaceEntityPayload.imageAttachmentViewModel)`;
const TRANSLATION_REQUEST = '/youtubei/v1/comment/perform_comment_action?prettyPrint=false';
const COMMENTS_TIMEOUT = 10_000;
const MOBILE_COMMENTS_CURSOR_SELECTOR = `${MOBILE_COMMENTS_SELECTOR} ytm-continuation-item-renderer`;
const MOBILE_COMMENT_ITEM_SELECTOR = `${MOBILE_COMMENTS_SELECTOR} ytm-comment-renderer`;
export const MOBILE_LINK_CLASS = 'ytAttributedStringLink ytAttributedStringLinkCallToActionColor';
export const MOBILE_COMMENT_TEXT_CLASS = 'YtmCommentRendererText';
export const MOBILE_COMMENT_GIF_NOTICE_CLASS = 'YtmCommentRendererUnsupportedText';
const MOBILE_COMMENT_DETAILS_CLASS = 'YtmCommentRendererDetails';
const MOBILE_COMMENT_ICON_SELECTOR = '.YtmCommentRendererIconContainer';
const MOBILE_REPLIES_SELECTOR = `${MOBILE_COMMENTS_SELECTOR} ytm-comment-replies-renderer`;
const MOBILE_REPLY_NAME = 'ytm-comment-renderer';
const MOBILE_REPLIES_CURSOR_NAME = 'ytm-continuation-item-renderer';
const REPLY_PARENTS_REQUEST = `${NEXT_ADDRESS}?prettyPrint=false&fields=onResponseReceivedEndpoints`;
const REPLIES_OPTIONS_FIELD = 3;
const REPLIES_SIZE_FIELD = 9;
const REPLY_PARENTS_SIZE = 500;

export function findMobileVideoInfo() {
  return document.querySelector(MOBILE_VIDEO_INFO_SELECTOR);
}

export function mobilePlayerBottom() {
  return document.querySelector(MOBILE_PLAYER_AREA_SELECTOR)?.getBoundingClientRect().bottom || 0;
}

export function isDarkPage() {
  const channels = getComputedStyle(document.documentElement).backgroundColor.match(/[\d.]+/g)?.map(Number);
  if (!channels || channels[3] === 0) return false;
  return Math.max(...channels.slice(0, 3)) < DARK_BELOW;
}

export function playbackTime(player) {
  try {
    const time = call(player, 'getCurrentTime');
    return Number.isFinite(time) ? time : null;
  } catch {
    return null;
  }
}

async function loginHeaders() {
  const secret = window.ytcfg.get('LOGGED_IN') && LOGIN_COOKIE.exec(document.cookie)?.[1];
  if (!secret) return {};
  const time = Math.floor(Date.now() / 1000);
  const digest = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(`${time} ${secret} ${location.origin}`));
  const hash = [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, '0')).join('');
  const headers = {
    authorization: `SAPISIDHASH ${time}_${hash}`,
    'x-goog-authuser': String(window.ytcfg.get('SESSION_INDEX') ?? 0),
  };
  const channel = window.ytcfg.get('DELEGATED_SESSION_ID');
  if (channel) headers['x-goog-pageid'] = channel;
  return headers;
}

export function canRequestChat() {
  return Boolean(window.ytcfg?.get?.('INNERTUBE_CLIENT_VERSION'));
}

async function askDesktop(address, body, { client, signal, anonymous = false } = {}) {
  const response = await fetch(address, {
    method: 'POST',
    credentials: anonymous ? 'omit' : 'same-origin',
    headers: { 'content-type': 'application/json', ...anonymous ? {} : await loginHeaders() },
    body: JSON.stringify({
      context: { client: { clientName: 'WEB', clientVersion: window.ytcfg.get('INNERTUBE_CLIENT_VERSION'), ...client } },
      ...body,
    }),
    signal,
  });
  if (!response.ok) throw new Error(`${address.split('?')[0]} failed with ${response.status}`);
  return response.json();
}

export async function requestChat(videoId, signal) {
  const data = await askDesktop(CHAT_REQUEST, { videoId }, { signal });
  const chat = data.contents?.twoColumnWatchNextResults?.conversationBar?.liveChatRenderer;
  if (!chat) return null;
  if (!chat.isReplay) return { replay: false, videoId };
  const continuation = chat.continuations?.[0]?.reloadContinuationData?.continuation;
  return continuation ? { replay: true, continuation } : null;
}

export function chatAddress(chat, dark) {
  const url = new URL(chat.replay ? '/live_chat_replay' : '/live_chat', DESKTOP_ORIGIN);
  if (chat.replay) {
    url.searchParams.set('continuation', decodeURIComponent(chat.continuation));
  } else {
    url.searchParams.set('v', chat.videoId);
    url.searchParams.set('embed_domain', new URL(MOBILE_ORIGIN).hostname);
  }
  if (dark) url.searchParams.set('dark_theme', '1');
  return url.href;
}

export function findChatCloseHolder() {
  return document.querySelector(`${CHAT_HEADER_SELECTOR} > ${CHAT_CLOSE_SELECTOR}`);
}

export function isChatClose(node) {
  return Boolean(node && typeof node.closest === 'function' && node.closest(`${CHAT_HEADER_SELECTOR} > ${CHAT_CLOSE_SELECTOR}`));
}

export function isChatHeader(node) {
  return Boolean(node && typeof node.closest === 'function' && node.closest(CHAT_HEADER_SELECTOR) && !node.closest(CHAT_MENU_SELECTOR));
}

export function reportTimeToChat(time) {
  window.postMessage({ 'yt-player-video-progress': time }, location.origin);
}

export function findMobileComments() {
  const panel = document.querySelector(MOBILE_COMMENTS_SELECTOR);
  const title = panel?.querySelector(MOBILE_COMMENTS_TITLE_SELECTOR);
  const scroller = panel?.querySelector(MOBILE_COMMENTS_SCROLLER_SELECTOR);
  return title && scroller ? { panel, title, scroller } : null;
}

export function mobileCommentsLoaded() {
  return Boolean(document.querySelector(MOBILE_COMMENTS_HEADER_SELECTOR));
}

export function mobileCommentsAnswer() {
  return document.querySelector(MOBILE_COMMENTS_HEADER_SELECTOR)?.data ?? null;
}

function decodeToken(token) {
  const text = atob(decodeURIComponent(token).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(text, char => char.charCodeAt(0));
}

function encodeToken(bytes) {
  return encodeURIComponent(btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_'));
}

function readNumber(bytes, start) {
  let value = 0;
  for (let at = start, scale = 1; at < bytes.length; at++, scale *= 128) {
    value += (bytes[at] & 127) * scale;
    if (bytes[at] < 128) return { value, end: at + 1 };
  }
  throw new Error('the token ended inside a number');
}

function writeNumber(value) {
  const bytes = [];
  for (let rest = value; ; rest = Math.floor(rest / 128)) {
    if (rest < 128) return [...bytes, rest];
    bytes.push(rest % 128 + 128);
  }
}

function readFields(bytes) {
  const fields = [];
  for (let at = 0; at < bytes.length;) {
    const tag = readNumber(bytes, at);
    const number = Math.floor(tag.value / 8);
    const kind = tag.value % 8;
    const first = readNumber(bytes, tag.end);
    if (kind !== 0 && kind !== 2) throw new Error(`the token has an unknown field kind ${kind}`);
    const end = kind === 2 ? first.end + first.value : first.end;
    if (end > bytes.length) throw new Error('the token ended inside a field');
    fields.push({ number, bytes: [...bytes.slice(at, end)], content: kind === 2 ? bytes.slice(first.end, end) : null });
    at = end;
  }
  return fields;
}

function rewriteField(bytes, number, rewrite) {
  let found = false;
  const result = readFields(bytes).flatMap(field => {
    if (field.number !== number || !field.content) return field.bytes;
    found = true;
    const content = rewrite(field.content);
    return [...writeNumber(number * 8 + 2), ...writeNumber(content.length), ...content];
  });
  if (!found) throw new Error(`the token has no field ${number}`);
  return result;
}

function resizeReplies(token, size) {
  const resize = options => {
    const fields = readFields(options);
    const field = fields.find(({ number }) => number === REPLIES_SIZE_FIELD);
    if (!field) throw new Error('the token has no size');
    field.bytes = [...writeNumber(REPLIES_SIZE_FIELD * 8), ...writeNumber(size)];
    return fields.flatMap(({ bytes }) => bytes);
  };
  return encodeToken(rewriteField(decodeToken(token), COMMENTS_REQUEST_FIELD,
    request => rewriteField(request, REPLIES_OPTIONS_FIELD, resize)));
}

function sortByNewest(options) {
  const fields = readFields(options).filter(field => field.number !== COMMENTS_PINNED_PREVIEW_FIELD);
  const sort = fields.find(field => field.number === COMMENTS_SORT_FIELD);
  if (!sort) throw new Error('the token has no sort');
  sort.bytes = [...writeNumber(COMMENTS_SORT_FIELD * 8), NEWEST_SORT];
  return fields.flatMap(field => field.bytes);
}

export function newestCommentsToken(token) {
  try {
    return encodeToken(rewriteField(decodeToken(token), COMMENTS_REQUEST_FIELD,
      request => rewriteField(request, COMMENTS_OPTIONS_FIELD, sortByNewest)));
  } catch {
    return null;
  }
}

function tokenNamesVideo(token, videoId) {
  try {
    return String.fromCharCode(...decodeToken(token)).includes(videoId);
  } catch {
    return false;
  }
}

export function findMobileCommentsRequest(videoId) {
  const panels = document.querySelector(MOBILE_WATCH_SELECTOR)?.data?.engagementPanels;
  if (!Array.isArray(panels)) return null;
  const comments = panels.map(panel => panel?.engagementPanelSectionListRenderer)
    .find(panel => [panel?.targetId, panel?.panelIdentifier].includes(PANEL_COMMENTS_TARGET_ID));
  const request = comments?.content?.sectionListRenderer?.contents
    ?.flatMap(section => section?.itemSectionRenderer?.contents ?? [])
    .map(item => item?.continuationItemRenderer?.continuationEndpoint?.continuationCommand)
    .find(command => typeof command?.token === 'string');
  return request && tokenNamesVideo(request.token, videoId) ? request : null;
}

export function runMobileCommand(command) {
  window.dispatchEvent(new CustomEvent('yt-innertube-command', { detail: command }));
}

export function reloadMobileComments(token) {
  runMobileCommand({
    commandMetadata: { webCommandMetadata: { sendPost: true, apiUrl: NEXT_ADDRESS } },
    continuationCommand: { token, request: 'CONTINUATION_REQUEST_TYPE_WATCH_NEXT' },
  });
}

export function findMobileCommentItems() {
  return [...document.querySelectorAll(MOBILE_COMMENT_ITEM_SELECTOR)];
}

function threadOf(commentId) {
  return commentId.split('.')[0];
}

function threadOfCursor(holder) {
  const id = holder.closest(MOBILE_COMMENT_SELECTOR)?.querySelector(MOBILE_COMMENT_ITEM_SELECTOR)?.data?.commentId;
  return typeof id === 'string' ? threadOf(id) : null;
}

export function readMobileComment(item) {
  const id = item.data?.commentId;
  if (typeof id !== 'string') return null;
  return {
    id,
    thread: id.includes('.') ? threadOf(id) : null,
    gifId: item.data.imageAttachmentViewModel?.commentImageAttachmentViewModel?.externalImageId ?? null,
    source: item.data.contentText?.runs?.map(run => run.text).join('') ?? '',
  };
}

export function findMobileCommentParts(item) {
  return {
    text: item.querySelector(`.${MOBILE_COMMENT_TEXT_CLASS}:not(.${MOBILE_COMMENT_GIF_NOTICE_CLASS})`),
    gifNotice: item.querySelector(`.${MOBILE_COMMENT_GIF_NOTICE_CLASS}`),
    details: item.querySelector(`.${MOBILE_COMMENT_DETAILS_CLASS}`),
  };
}

export function isInMobileComments(node) {
  return Boolean(node.closest?.(MOBILE_COMMENTS_SELECTOR));
}

export function upcomingMobileCommentCursors() {
  return [...document.querySelectorAll(MOBILE_COMMENTS_CURSOR_SELECTOR)].flatMap(holder => {
    const token = holder.data?.continuationEndpoint?.continuationCommand?.token;
    return typeof token === 'string' ? [{ holder, token, thread: threadOfCursor(holder) }] : [];
  });
}

export function pressedMobileCommentCursor(event) {
  const holder = event.target.closest?.(MOBILE_COMMENTS_CURSOR_SELECTOR);
  const token = holder?.data?.button?.buttonRenderer?.command?.continuationCommand?.token;
  return typeof token === 'string' ? { token, thread: threadOfCursor(holder) } : null;
}

function findInside(value, name) {
  if (!value || typeof value !== 'object') return null;
  if (value[name]) return value[name];
  for (const child of Object.values(value)) {
    const found = findInside(child, name);
    if (found) return found;
  }
  return null;
}

function readGif(attachment) {
  const view = attachment?.commentImageAttachmentViewModel;
  const source = view?.image?.sources?.[0];
  const width = view?.width ?? source?.width;
  const height = view?.height ?? source?.height;
  if (!view?.externalImageId || !source?.url || !(width > 0) || !(height > 0)) return null;
  return {
    id: view.externalImageId,
    url: source.url,
    ratio: width / height,
    label: view.rendererContext?.accessibilityContext?.label ?? '',
  };
}

function readTranslation(comment) {
  const id = comment?.properties?.commentId;
  const label = comment?.translateData?.text;
  const action = findInside(comment?.translateData?.translateComment, 'performCommentActionEndpoint')?.action;
  return id && typeof label === 'string' && typeof action === 'string' ? { id, label, action } : null;
}

function commentsClient() {
  return { hl: window.ytcfg.get('HL'), visitorData: window.ytcfg.get('VISITOR_DATA') };
}

export async function requestCommentExtras(token, signal) {
  const data = await askDesktop(COMMENT_EXTRAS_REQUEST, { continuation: token }, {
    client: commentsClient(),
    signal: AbortSignal.any([signal, AbortSignal.timeout(COMMENTS_TIMEOUT)]),
  });
  const payloads = (data.frameworkUpdates?.entityBatchUpdate?.mutations ?? []).map(mutation => mutation.payload);
  return {
    comments: payloads.map(payload => payload?.commentEntityPayload?.properties?.commentId).filter(Boolean),
    gifs: payloads.map(payload => readGif(payload?.commentSurfaceEntityPayload?.imageAttachmentViewModel)).filter(Boolean),
    translations: payloads.map(payload => readTranslation(payload?.commentEntityPayload)).filter(Boolean),
  };
}

export async function requestCommentTranslation(action) {
  const data = await askDesktop(TRANSLATION_REQUEST, { actions: [action] }, {
    client: commentsClient(),
    signal: AbortSignal.timeout(COMMENTS_TIMEOUT),
  });
  const translated = findInside(data.frameworkUpdates, 'translatedContent');
  if (!translated?.content) throw new Error('the translation came back empty');
  const links = (translated.commandRuns ?? []).map(({ startIndex = 0, length, onTap }) => ({
    start: startIndex,
    end: startIndex + length,
    url: findInside(onTap, 'webCommandMetadata')?.url ?? null,
    command: onTap?.innertubeCommand,
  })).filter(link => link.url && link.end > link.start).sort((a, b) => a.start - b.start);
  return { text: translated.content, links };
}

export function isDesktopBlankPage() {
  return location.origin === DESKTOP_ORIGIN && location.pathname === BLANK_PATH;
}

export async function readDesktopSetup(videoId, signal) {
  const response = await fetch(`/live_chat?v=${encodeURIComponent(videoId)}`, { credentials: 'omit', signal });
  return DESKTOP_SETUP_PATTERN.exec(await response.text())?.[1] ?? null;
}

export function mobileCommentId(item) {
  const id = item.data?.commentId;
  return typeof id === 'string' ? id : null;
}

export function findMobileCommentIcon(item) {
  return item.querySelector(MOBILE_COMMENT_ICON_SELECTOR);
}

export function findMobileReplyBoxes() {
  return [...document.querySelectorAll(MOBILE_REPLIES_SELECTOR)];
}

export function mobileRepliesThread(box) {
  const comment = box.closest(MOBILE_COMMENT_SELECTOR)?.querySelector(MOBILE_REPLY_NAME);
  const id = comment && mobileCommentId(comment);
  return id ? threadOf(id) : null;
}

function repliesCursor(holder) {
  const command = holder?.data?.button?.buttonRenderer?.command?.continuationCommand;
  return typeof command?.token === 'string' ? command : null;
}

export function readMobileReplies(box) {
  const children = [...box.children];
  const more = children.find(child => child.localName === MOBILE_REPLIES_CURSOR_NAME) ?? null;
  return { items: children.filter(child => child.localName === MOBILE_REPLY_NAME), more, cursor: repliesCursor(more) };
}

function resizeCursor(cursor, size) {
  try {
    cursor.token = resizeReplies(cursor.token, size);
    return true;
  } catch {
    return false;
  }
}

export function pressMobileReplies(box, size) {
  const { more, cursor } = readMobileReplies(box);
  const button = more?.querySelector('button');
  if (!button || !cursor || !resizeCursor(cursor, size)) return false;
  button.click();
  return true;
}

export function pressedMobileReplies(event) {
  const holder = event.target.closest?.(MOBILE_COMMENTS_CURSOR_SELECTOR);
  const box = holder?.closest(MOBILE_REPLIES_SELECTOR);
  const cursor = repliesCursor(holder);
  return box && cursor ? { box, cursor, resize: size => resizeCursor(cursor, size) } : null;
}

export async function requestReplyParents(token, setup, { loggedIn, signal }) {
  const data = await askDesktop(REPLY_PARENTS_REQUEST, { continuation: resizeReplies(token, REPLY_PARENTS_SIZE) }, {
    client: { ...commentsClient(), configInfo: { appInstallData: setup } },
    anonymous: !loggedIn,
    signal: AbortSignal.any([signal, AbortSignal.timeout(COMMENTS_TIMEOUT)]),
  });
  const items = (data.onResponseReceivedEndpoints ?? [])
    .flatMap(part => (part.appendContinuationItemsAction ?? part.reloadContinuationItemsCommand)?.continuationItems ?? []);
  const parents = new Map();
  const walk = (list, parent) => {
    for (const item of list ?? []) {
      const thread = item.commentThreadRenderer;
      const id = thread?.commentViewModel?.commentViewModel?.commentId;
      if (!id) continue;
      parents.set(id, parent);
      walk(thread.replies?.commentRepliesRenderer?.subThreads, id);
    }
  };
  walk(items, null);
  if (!parents.size) return null;
  const last = items.find(item => item.continuationItemRenderer);
  return { parents, next: findInside(last, 'continuationCommand')?.token ?? null };
}
