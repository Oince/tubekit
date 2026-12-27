import { createHash } from 'node:crypto';
import { beforeEach, expect, test, vi } from 'vitest';
import { advance, fakePlayer, fire, loadPage, onCleanup, startFeature } from './helpers.js';

const MOBILE = 'https://m.youtube.com';
const DESKTOP = 'https://www.youtube.com';
const KEY = 'tubekit-mobile-chat';
const LIVE = { liveChatRenderer: { continuations: [{ reloadContinuationData: { continuation: 'live' } }] } };
const REPLAY = { liveChatRenderer: { isReplay: true, continuations: [{ reloadContinuationData: { continuation: 'abc%3D' } }] } };
const DISABLED = { conversationBarRenderer: {} };

let answers;
let requested;

beforeEach(() => {
  answers = {};
  requested = [];
});

const openButton = () => document.querySelector(`.${KEY}-open`);
const panel = () => document.querySelector(`.${KEY}-panel`);

function send(data, { origin = DESKTOP, source = panel()?.querySelector('iframe').contentWindow } = {}) {
  window.dispatchEvent(new MessageEvent('message', { data, origin, source }));
}

async function watchPage({ videoId = 'A', ...options } = {}) {
  loadPage({
    url: `${MOBILE}/watch?v=${videoId}`,
    body: `<div id="player-container-id"><div id="movie_player"><video></video></div></div>
      <div class="watch-below-the-player"><ytm-single-column-watch-next-results-renderer><ytm-slim-video-metadata-section-renderer></ytm-slim-video-metadata-section-renderer><div id="list"></div></ytm-single-column-watch-next-results-renderer></div>`,
    ...options,
  });
  const { config = {}, cookie } = options;
  vi.stubGlobal('ytcfg', { get: name => ({ INNERTUBE_CLIENT_VERSION: '2.0', ...config })[name] });
  if (cookie) document.cookie = cookie;
  vi.stubGlobal('fetch', vi.fn(async (_, { body }) => {
    const id = JSON.parse(body).videoId;
    requested.push(id);
    const bar = answers[id];
    if (bar instanceof Error) throw bar;
    return { ok: true, json: async () => ({ contents: { twoColumnWatchNextResults: { conversationBar: bar } } }) };
  }));
  const player = fakePlayer(undefined, { videoId });
  const { stop } = await startFeature('mobile-chat');
  await advance(0);
  return { player, stop };
}

async function moveTo(player, videoId) {
  history.pushState(null, '', videoId ? `/watch?v=${videoId}` : '/');
  window.dispatchEvent(new Event('state-navigateend'));
  if (videoId) {
    player.videoId = videoId;
    fire('loadstart');
  }
  await advance(0);
}

test('a live video gets a button right below the video info and the chat starts closed', async () => {
  answers.A = LIVE;
  await watchPage();
  expect(openButton().textContent).toBe('실시간 채팅');
  expect(openButton().previousElementSibling.localName).toBe('ytm-slim-video-metadata-section-renderer');
  expect(panel()).toBe(null);
});

test('opening a live chat uses the address other sites may embed', async () => {
  answers.A = LIVE;
  await watchPage();
  openButton().click();
  expect(panel().querySelector('iframe').src).toBe(`${DESKTOP}/live_chat?v=A&embed_domain=m.youtube.com`);
  openButton().click();
  expect(document.querySelectorAll(`.${KEY}-panel`).length).toBe(1);
});

test('a past live video opens its chat replay from the continuation', async () => {
  answers.A = REPLAY;
  await watchPage();
  expect(openButton().textContent).toBe('채팅 다시보기');
  openButton().click();
  expect(panel().querySelector('iframe').src).toBe(`${DESKTOP}/live_chat_replay?continuation=abc%3D`);
});

test('a dark page opens a dark chat', async () => {
  answers.A = LIVE;
  await watchPage();
  document.documentElement.style.backgroundColor = 'rgb(15, 15, 15)';
  openButton().click();
  expect(new URL(panel().querySelector('iframe').src).searchParams.get('dark_theme')).toBe('1');
});

test('a signed-in viewer asks as themselves so that a members-only chat is found', async () => {
  answers.A = REPLAY;
  await watchPage({
    config: { LOGGED_IN: true, SESSION_INDEX: 1, DELEGATED_SESSION_ID: 'channel' },
    cookie: 'SAPISID=secret/1',
  });
  await vi.waitFor(() => expect(openButton()).toBeTruthy());
  const { headers } = fetch.mock.calls[0][1];
  const [, time, hash] = /^SAPISIDHASH (\d+)_([0-9a-f]{40})$/.exec(headers.authorization);
  expect(hash).toBe(createHash('sha1').update(`${time} secret/1 ${MOBILE}`).digest('hex'));
  expect(headers).toMatchObject({ 'x-goog-authuser': '1', 'x-goog-pageid': 'channel' });
});

test('a signed-out viewer asks without any login header', async () => {
  answers.A = LIVE;
  await watchPage({ config: { LOGGED_IN: false }, cookie: 'SAPISID=secret' });
  expect(fetch.mock.calls[0][1].headers).toStrictEqual({ 'content-type': 'application/json' });
});

test('a live video whose chat is off gets no button', async () => {
  answers.A = DISABLED;
  await watchPage();
  expect(requested).toStrictEqual(['A']);
  expect(openButton()).toBe(null);
});

test('an ordinary video gets no button', async () => {
  await watchPage();
  expect(requested).toStrictEqual(['A']);
  expect(openButton()).toBe(null);
});

test('the chat is asked about as soon as the address changes, before YouTube has drawn the video', async () => {
  answers.B = LIVE;
  const navigation = new EventTarget();
  vi.stubGlobal('navigation', navigation);
  await watchPage();
  history.pushState(null, '', '/watch?v=B');
  navigation.dispatchEvent(new Event('currententrychange'));
  await advance(0);
  expect(requested).toStrictEqual(['A', 'B']);
  expect(openButton()).toBeTruthy();
});

test('only the part of the answer about the chat is requested', async () => {
  await watchPage();
  expect(new URL(fetch.mock.calls[0][0], MOBILE).searchParams.get('fields')).toMatch(/liveChatRenderer\(isReplay,continuations\)$/);
});

test('a page that has not loaded its settings yet is asked about once they arrive', async () => {
  answers.A = LIVE;
  await watchPage({ config: { INNERTUBE_CLIENT_VERSION: undefined } });
  expect(requested).toStrictEqual([]);
  vi.stubGlobal('ytcfg', { get: name => ({ INNERTUBE_CLIENT_VERSION: '2.0' })[name] });
  document.body.append(document.createElement('div'));
  await advance(0);
  expect(requested).toStrictEqual(['A']);
  expect(openButton()).toBeTruthy();
});

test('a failed request is tried again, three times at most', async () => {
  answers.A = new Error('offline');
  await watchPage();
  expect(requested.length).toBe(1);
  await advance(60000);
  expect(requested.length).toBe(3);
  expect(openButton()).toBe(null);
});

test('moving to another video closes the chat and the new video starts closed', async () => {
  answers.A = LIVE;
  answers.B = REPLAY;
  const { player } = await watchPage();
  openButton().click();
  await moveTo(player, 'B');
  expect(panel()).toBe(null);
  expect(document.querySelectorAll(`.${KEY}-open`).length).toBe(1);
  expect(openButton().textContent).toBe('채팅 다시보기');
  openButton().click();
  await moveTo(player, null);
  expect(panel()).toBe(null);
  expect(openButton()).toBe(null);
});

test('an answer for the previous video is dropped', async () => {
  answers.A = LIVE;
  const { player } = await watchPage();
  let answer;
  fetch.mockImplementationOnce(() => new Promise(resolve => { answer = resolve; }));
  await moveTo(player, 'B');
  await moveTo(player, 'C');
  answer({ ok: true, json: async () => ({ contents: { twoColumnWatchNextResults: { conversationBar: LIVE } } }) });
  await advance(0);
  expect(openButton()).toBe(null);
});

test('the button comes back when YouTube redraws the page', async () => {
  answers.A = LIVE;
  await watchPage();
  openButton().parentElement.innerHTML = '<ytm-slim-video-metadata-section-renderer></ytm-slim-video-metadata-section-renderer>';
  await advance(0);
  expect(openButton()).toBeTruthy();
});

test('the chat page is told the playback time until ready and while playing, but not during ads', async () => {
  answers.A = REPLAY;
  const { player } = await watchPage();
  openButton().click();
  const frame = panel().querySelector('iframe');
  const post = vi.spyOn(frame.contentWindow, 'postMessage').mockImplementation(() => {});
  const times = () => post.mock.calls.map(([data]) => data[KEY].time);
  player.time = 40;
  frame.dispatchEvent(new Event('load'));
  await advance(500);
  expect(times()).toStrictEqual([40, 40]);
  expect(post.mock.calls[0][1]).toBe(DESKTOP);
  send({ [KEY]: 'ready' });
  expect(panel().classList.contains(`${KEY}-ready`)).toBe(true);
  post.mockClear();
  await advance(5000);
  expect(times()).toStrictEqual([]);
  player.time = 41;
  fire('timeupdate');
  player.time = 900;
  fire('seeking');
  player.element.classList.add('ad-showing');
  fire('timeupdate');
  expect(times()).toStrictEqual([41, 900, null]);
});

test('a chat page that is ready before its frame finishes loading stays ready', async () => {
  answers.A = LIVE;
  await watchPage();
  openButton().click();
  const frame = panel().querySelector('iframe');
  const post = vi.spyOn(frame.contentWindow, 'postMessage').mockImplementation(() => {});
  send({ [KEY]: 'ready' });
  post.mockClear();
  frame.dispatchEvent(new Event('load'));
  await advance(5000);
  expect(panel().classList.contains(`${KEY}-ready`)).toBe(true);
  expect(post).toHaveBeenCalledTimes(1);
});

test('the chat closes from its own X and, until the chat page is ready, from the panel X', async () => {
  answers.A = LIVE;
  await watchPage();
  openButton().click();
  send({ [KEY]: 'close' }, { origin: 'https://example.com' });
  send({ [KEY]: 'close' }, { source: window });
  expect(panel()).toBeTruthy();
  send({ [KEY]: 'close' });
  expect(panel()).toBe(null);
  openButton().click();
  panel().querySelector('button').click();
  expect(panel()).toBe(null);
});

test('the page behind an open chat is hidden so that it neither covers the chat nor shows under it', async () => {
  answers.A = LIVE;
  await watchPage();
  const behind = () => getComputedStyle(document.querySelector('.watch-below-the-player')).visibility;
  expect(behind()).toBe('visible');
  openButton().click();
  expect(behind()).toBe('hidden');
  send({ [KEY]: 'close' });
  expect(behind()).toBe('visible');
});

test('closing the chat undoes the scroll the keyboard caused, but moving to another video does not scroll', async () => {
  answers.A = LIVE;
  answers.B = LIVE;
  const { player } = await watchPage();
  const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  const scrollY = vi.spyOn(window, 'scrollY', 'get').mockReturnValue(120);
  openButton().click();
  scrollY.mockReturnValue(490);
  send({ [KEY]: 'close' });
  expect(scrollTo.mock.calls).toStrictEqual([[0, 120]]);
  openButton().click();
  scrollY.mockReturnValue(0);
  await moveTo(player, 'B');
  expect(panel()).toBe(null);
  expect(scrollTo).toHaveBeenCalledTimes(1);
});

test('the page is put back as soon as the keyboard goes away, while the chat still covers it', async () => {
  answers.A = LIVE;
  await watchPage();
  const viewport = Object.assign(new EventTarget(), { height: 714, scale: 1 });
  vi.stubGlobal('visualViewport', viewport);
  vi.spyOn(document.documentElement, 'clientHeight', 'get').mockReturnValue(714);
  const scrollY = vi.spyOn(window, 'scrollY', 'get').mockReturnValue(120);
  const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation((_, y) => { scrollY.mockReturnValue(y); });
  const resize = height => {
    viewport.height = height;
    viewport.dispatchEvent(new Event('resize'));
  };
  openButton().click();
  scrollY.mockReturnValue(490);
  resize(384);
  resize(340);
  expect(scrollTo).not.toHaveBeenCalled();
  resize(714);
  expect(scrollTo.mock.calls).toStrictEqual([[0, 120]]);
  send({ [KEY]: 'close' });
  expect(panel()).toBe(null);
  expect(scrollTo).toHaveBeenCalledTimes(1);
});

const PANEL_HEIGHT = 400;

function touch(target, type, y, id = 1) {
  const point = { identifier: id, screenY: 300 + y };
  const event = new Event(type, { bubbles: true, cancelable: true });
  target.dispatchEvent(Object.assign(event, { touches: type === 'touchstart' || type === 'touchmove' ? [point] : [], changedTouches: [point] }));
  return event;
}

function dragHandle(distances, { end = 'touchend' } = {}) {
  const handle = panel().querySelector(`.${KEY}-handle`);
  Object.defineProperty(panel(), 'offsetHeight', { configurable: true, value: PANEL_HEIGHT });
  touch(handle, 'touchstart', 0);
  for (const y of distances) touch(handle, 'touchmove', y);
  touch(handle, end, distances.at(-1));
}

test('the chat follows the handle down with the page showing behind it, and closes when let go far enough', async () => {
  answers.A = LIVE;
  await watchPage();
  openButton().click();
  const behind = () => getComputedStyle(document.querySelector('.watch-below-the-player')).visibility;
  const seen = [];
  panel().addEventListener('touchmove', () => seen.push([panel().style.transform, behind()]));
  dragHandle([60, 100]);
  expect(seen).toStrictEqual([['translateY(60px)', 'visible'], ['translateY(100px)', 'visible']]);
  expect(panel().style.transform).toBe(`translateY(${PANEL_HEIGHT}px)`);
  await advance(200);
  expect(panel()).toBe(null);
  openButton().click();
  expect(panel().style.transform).toBe('');
});

test('a drag that starts on the header inside the chat page moves and closes the chat too', async () => {
  answers.A = LIVE;
  await watchPage();
  openButton().click();
  const drag = (phase, distance, options) => send({ [KEY]: { drag: { phase, distance } } }, options);
  drag('start', 5, { origin: 'https://example.com' });
  drag('start', 'x');
  expect(panel().style.transform).toBe('');
  drag('start', 5);
  drag('move', 120);
  expect(panel().style.transform).toBe('translateY(120px)');
  drag('end', 120);
  await advance(200);
  expect(panel()).toBe(null);
});

test.each([
  ['a drag shorter than the one that closes comments', [60, 99]],
  ['a drag brought back up', [200, 40]],
  ['a drag upwards', [-60, -90]],
  ['a drag the system interrupts', [200], { end: 'touchcancel' }],
])('%s puts the chat back', async (_, distances, options) => {
  answers.A = LIVE;
  await watchPage();
  openButton().click();
  dragHandle(distances, options);
  await advance(200);
  expect(panel().style.transform).toBe('');
  expect(panel().className).toBe(`${KEY}-panel`);
});

test('while the keyboard is open, dragging the handle only puts the keyboard away', async () => {
  answers.A = LIVE;
  await watchPage();
  const viewport = Object.assign(new EventTarget(), { height: 714, scale: 1 });
  vi.stubGlobal('visualViewport', viewport);
  vi.spyOn(document.documentElement, 'clientHeight', 'get').mockReturnValue(714);
  const resize = height => {
    viewport.height = height;
    viewport.dispatchEvent(new Event('resize'));
  };
  openButton().click();
  const blur = vi.spyOn(panel().querySelector('iframe'), 'blur');
  resize(384);
  dragHandle([200]);
  await advance(200);
  expect(blur).toHaveBeenCalledTimes(1);
  expect(panel().style.transform).toBe('');
  resize(714);
  dragHandle([200]);
  await advance(200);
  expect(panel()).toBe(null);
});

test('cleanup removes the chat, the button and the styles', async () => {
  answers.A = LIVE;
  const { stop } = await watchPage();
  openButton().click();
  stop();
  expect(panel()).toBe(null);
  expect(openButton()).toBe(null);
  expect(document.querySelector(`#${KEY}-styles`)).toBe(null);
});

test('desktop site: nothing is added', async () => {
  loadPage({ url: `${DESKTOP}/watch?v=A`, body: '<div id="movie_player"><video></video></div>' });
  fakePlayer();
  await startFeature('mobile-chat');
  fire('playing');
  await advance(0);
  expect(document.querySelector(`[class^="${KEY}"]`)).toBe(null);
});

const HEADER = close => `<yt-live-chat-header-renderer><div id="close-button">${close}</div></yt-live-chat-header-renderer>`;

async function chatPage({ replay, body }) {
  loadPage({ url: `${DESKTOP}/live_chat${replay ? '_replay' : ''}?x=1`, body });
  const parent = { postMessage: vi.fn() };
  vi.spyOn(window, 'parent', 'get').mockReturnValue(parent);
  const reported = [];
  vi.spyOn(window, 'postMessage').mockImplementation(data => { reported.push(data['yt-player-video-progress']); });
  const { startInChat } = (await startFeature('mobile-chat')).feature;
  onCleanup(startInChat());
  return {
    parent,
    reported,
    told: () => parent.postMessage.mock.calls.map(([data]) => data[KEY]),
    time: (time, origin = MOBILE) => send({ [KEY]: { time } }, { origin, source: parent }),
  };
}

test('chat page: nothing happens until the mobile page speaks', async () => {
  const chat = await chatPage({ body: HEADER('') });
  chat.time(1, DESKTOP);
  await advance(0);
  expect(document.querySelector('#close-button button')).toBe(null);
  expect(chat.told()).toStrictEqual([]);
});

test('chat page: a live chat gets an X in the empty close place and tapping it closes', async () => {
  const chat = await chatPage({ body: '<div id="app"></div>' });
  chat.time(null);
  document.querySelector('#app').innerHTML = HEADER('');
  await advance(0);
  chat.time(null);
  await advance(0);
  expect(document.querySelectorAll('#close-button button').length).toBe(1);
  expect(chat.told()).toStrictEqual(['ready']);
  expect(chat.parent.postMessage.mock.calls[0][1]).toBe(MOBILE);
  document.querySelector('#close-button path').dispatchEvent(new MouseEvent('click', { bubbles: true }));
  expect(chat.told()).toStrictEqual(['ready', 'close']);
  expect(chat.reported).toStrictEqual([]);
});

test('chat page: a chat replay keeps its own X and waits for it', async () => {
  const chat = await chatPage({ replay: true, body: HEADER('') });
  chat.time(null);
  await advance(0);
  expect(document.querySelector('#close-button button')).toBe(null);
  expect(chat.told()).toStrictEqual([]);
  document.querySelector('#close-button').innerHTML = '<button></button>';
  await advance(0);
  document.querySelector('#close-button button').click();
  expect(chat.told()).toStrictEqual(['ready', 'close']);
});

test('chat page: a chat replay rewinds by a second at the start and after a jump, then just follows', async () => {
  const chat = await chatPage({ replay: true, body: HEADER('<button></button>') });
  chat.time(1200);
  expect(chat.reported).toStrictEqual([1201, 1200]);
  chat.time(1200.5);
  chat.time(null);
  chat.time(300);
  expect(chat.reported.slice(2)).toStrictEqual([1200.5, 1200.5, 301, 300]);
});

test('chat page: dragging anywhere on the header is told, but not a tap, the open menu or the messages', async () => {
  const chat = await chatPage({ body: `${HEADER('<button></button>').replace('<div', '<b id="title"></b><tp-yt-iron-dropdown></tp-yt-iron-dropdown><div')}<p id="message"></p>` });
  const title = document.querySelector('#title');
  touch(title, 'touchstart', 0);
  expect(touch(title, 'touchmove', 9).defaultPrevented).toBe(false);
  touch(title, 'touchend', 9);
  chat.time(null);
  chat.parent.postMessage.mockClear();
  for (const selector of ['tp-yt-iron-dropdown', '#message']) {
    const target = document.querySelector(selector);
    touch(target, 'touchstart', 0);
    expect(touch(target, 'touchmove', 50).defaultPrevented).toBe(false);
    touch(target, 'touchend', 50);
  }
  touch(title, 'touchstart', 0);
  touch(title, 'touchend', 0);
  expect(chat.told()).toStrictEqual([]);
  for (const target of [title, document.querySelector('#close-button button')]) {
    touch(target, 'touchstart', 0);
    expect(touch(target, 'touchmove', 40).defaultPrevented).toBe(true);
    touch(target, 'touchmove', 110);
    touch(target, 'touchend', 110);
  }
  const told = [['start', 40], ['move', 110], ['end', 110]].map(([phase, distance]) => ({ drag: { phase, distance } }));
  expect(chat.told()).toStrictEqual([...told, ...told]);
});
