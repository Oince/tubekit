import { expect, test } from 'vitest';
import { advance, loadPage, onCleanup, startFeature, stubProperty } from './helpers.js';

const KEY = 'tubekit-mobile-comment-extras-sort';
const TARGET = 'engagement-panel-comments-section';
const FIRST = 'aaaaaaaaaaa';
const SECOND = 'bbbbbbbbbbb';
const GIVE_UP = 10_100;

const number = value => (value < 128 ? [value] : [value % 128 + 128, ...number(Math.floor(value / 128))]);
const text = value => [...value].map(char => char.charCodeAt(0));
const block = (id, content) => [...number(id * 8 + 2), ...number(content.length), ...content];
const flag = (id, value) => [...number(id * 8), value];
const encode = bytes => encodeURIComponent(btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_'));

function token(videoId, { sort = 0, preview = true } = {}) {
  const options = [...block(4, text(videoId)), ...flag(6, sort), ...flag(15, 2), ...(preview ? block(37, text('preview')) : [])];
  return encode([...block(2, block(2, text(videoId))), ...flag(3, 6), ...block(6, [...block(4, options), ...block(8, text(TARGET))])]);
}

const popular = videoId => token(videoId);
const newest = videoId => token(videoId, { sort: 1, preview: false });

const button = () => document.querySelector(`.${KEY}-open`);
const menu = () => document.querySelector(`.${KEY}-menu`);
const items = () => [...menu().querySelectorAll('[role="menuitemradio"]')];
const scroller = () => document.querySelector('.engagement-panel-content-wrapper');
const isLoading = () => document.documentElement.classList.contains(`${KEY}-loading`);

let request;
let sent;
let asked;

function watchData(videoId, value = popular(videoId)) {
  request = { token: value };
  const watch = document.querySelector('ytm-watch');
  watch.data = { engagementPanels: value ? [{ engagementPanelSectionListRenderer: {
    targetId: TARGET,
    content: { sectionListRenderer: { contents: [{ itemSectionRenderer: { contents: [
      { continuationItemRenderer: { continuationEndpoint: { continuationCommand: request } } },
    ] } }] } },
  } }] : [] };
}

function showComments() {
  document.querySelector('ytm-comments-header-renderer').data = {};
}

async function openComments({ loaded = true, comments = '<ytm-comment-thread-renderer></ytm-comment-thread-renderer>' } = {}) {
  document.querySelector('ytm-watch').insertAdjacentHTML('beforeend', `<ytm-engagement-panel><div class="${TARGET}">
    <div class="engagement-panel-section-list-title-and-context-wrapper"><h2>댓글</h2><h2>12</h2></div>
    <div class="engagement-panel-content-wrapper">${loaded ? `<ytm-comments-header-renderer></ytm-comments-header-renderer>${comments}` : ''}</div>
  </div></ytm-engagement-panel>`);
  await advance(0);
  if (loaded) showComments();
}

async function closeComments() {
  document.querySelector('ytm-engagement-panel').remove();
  await advance(0);
}

async function watchPage({ url = `https://m.youtube.com/watch?v=${FIRST}`, value } = {}) {
  loadPage({ url, body: '<ytm-watch></ytm-watch>' });
  watchData(FIRST, value);
  sent = [];
  asked = [];
  stubProperty(window, 'ytcfg', { value: { get: () => undefined } });
  stubProperty(globalThis, 'fetch', { value: async (_, { body }) => {
    asked.push(JSON.parse(body).continuation);
    return { ok: false, status: 400 };
  } });
  const listen = event => sent.push(event.detail.continuationCommand.token);
  window.addEventListener('yt-innertube-command', listen);
  const { stop } = await startFeature('mobile-comment-extras');
  onCleanup(() => window.removeEventListener('yt-innertube-command', listen));
  await advance(0);
  return stop;
}

async function moveTo(videoId) {
  history.pushState(null, '', `/watch?v=${videoId}`);
  window.dispatchEvent(new Event('state-navigateend'));
  await advance(0);
}

function pick(label) {
  button().click();
  items().find(item => item.querySelector('span').textContent === label).click();
}

function selected() {
  button().click();
  const label = items().find(item => item.getAttribute('aria-checked') === 'true').querySelector('span').textContent;
  button().click();
  return label;
}

async function arrive() {
  showComments();
  await advance(100);
}

test('the button joins the comments title once the comments load, even before YouTube fills them in', async () => {
  await watchPage();
  await openComments({ loaded: false });
  expect(button()).toBe(null);
  scroller().innerHTML = '<ytm-comments-header-renderer></ytm-comments-header-renderer>';
  await advance(0);
  expect(button().textContent).toBe('정렬 기준');
  expect(button().parentElement.className).toBe('engagement-panel-section-list-title-and-context-wrapper');
});

test('the menu offers the two desktop sorts with popular chosen and closes from outside', async () => {
  await watchPage();
  await openComments();
  button().click();
  expect(items().map(item => [...item.children].map(child => child.textContent))).toStrictEqual([
    ['인기순', '추천 댓글 표시'],
    ['최신순', '스팸 가능성이 있는 댓글을 포함하여 최근 댓글 표시'],
  ]);
  expect(items().map(item => item.getAttribute('aria-checked'))).toStrictEqual(['true', 'false']);
  document.querySelector(`.${KEY}-backdrop`).click();
  expect(menu()).toBe(null);
  expect(sent).toStrictEqual([]);
});

test('picking the newest sort asks for the newest list without the preview comment and dims the old one until it arrives', async () => {
  await watchPage();
  await openComments();
  scroller().scrollTop = 500;
  pick('최신순');
  expect(menu()).toBe(null);
  expect(sent).toStrictEqual([newest(FIRST)]);
  expect(isLoading()).toBe(true);
  await advance(0);
  expect(asked).toStrictEqual([newest(FIRST)]);
  await advance(1000);
  expect(isLoading()).toBe(true);
  expect(scroller().scrollTop).toBe(500);
  await arrive();
  expect(isLoading()).toBe(false);
  expect(scroller().scrollTop).toBe(0);
  expect(selected()).toBe('최신순');
});

test('a video without any comment has the button and changes its sort like the others', async () => {
  await watchPage();
  await openComments({ comments: '' });
  pick('최신순');
  expect(sent).toStrictEqual([newest(FIRST)]);
  await arrive();
  await advance(GIVE_UP);
  expect(isLoading()).toBe(false);
  expect(selected()).toBe('최신순');
});

test('picking the sort already chosen asks for nothing', async () => {
  await watchPage();
  await openComments();
  pick('인기순');
  expect(sent).toStrictEqual([]);
  expect(isLoading()).toBe(false);
});

test('going back to popular asks with the token YouTube gave', async () => {
  await watchPage();
  await openComments();
  pick('최신순');
  await arrive();
  pick('인기순');
  expect(sent).toStrictEqual([newest(FIRST), popular(FIRST)]);
  expect(request.token).toBe(popular(FIRST));
});

test('picks made while loading wait for the list on its way and only the last one counts', async () => {
  await watchPage();
  await openComments();
  pick('최신순');
  pick('인기순');
  expect(sent).toStrictEqual([newest(FIRST)]);
  await arrive();
  expect(sent).toStrictEqual([newest(FIRST), popular(FIRST)]);
  expect(isLoading()).toBe(true);
  await arrive();
  expect(isLoading()).toBe(false);
  expect(selected()).toBe('인기순');
});

test('a list that never arrives gives the old list and the old choice back, and picking again retries', async () => {
  await watchPage();
  await openComments();
  scroller().scrollTop = 500;
  pick('최신순');
  await advance(GIVE_UP);
  expect(isLoading()).toBe(false);
  expect(scroller().scrollTop).toBe(500);
  expect(selected()).toBe('인기순');
  expect(request.token).toBe(popular(FIRST));
  pick('최신순');
  expect(sent).toStrictEqual([newest(FIRST), newest(FIRST)]);
  await arrive();
  expect(selected()).toBe('최신순');
});

test('a list that arrives after giving up still updates the choice', async () => {
  await watchPage();
  await openComments();
  pick('최신순');
  await advance(GIVE_UP);
  await arrive();
  expect(selected()).toBe('최신순');
  expect(request.token).toBe(newest(FIRST));
  expect(sent.length).toBe(1);
});

test('reopening the comments of the same video keeps the choice', async () => {
  await watchPage();
  await openComments();
  pick('최신순');
  await arrive();
  await closeComments();
  expect(request.token).toBe(newest(FIRST));
  await openComments();
  expect(selected()).toBe('최신순');
  expect(sent.length).toBe(1);
});

test('closing the comments while loading ends the loading and reopens with the choice', async () => {
  await watchPage();
  await openComments();
  pick('최신순');
  button().click();
  await closeComments();
  expect(isLoading()).toBe(false);
  expect(menu()).toBe(null);
  await openComments();
  expect(selected()).toBe('최신순');
});

test('YouTube replacing its data for the same video keeps the choice', async () => {
  await watchPage();
  await openComments();
  pick('최신순');
  await arrive();
  await closeComments();
  watchData(FIRST);
  await openComments();
  expect(request.token).toBe(newest(FIRST));
});

test('another video starts with popular and leaves the data of the previous video as YouTube made it', async () => {
  await watchPage();
  await openComments();
  pick('최신순');
  await arrive();
  const previous = request;
  await closeComments();
  await moveTo(SECOND);
  expect(previous.token).toBe(popular(FIRST));
  watchData(SECOND);
  await openComments();
  expect(selected()).toBe('인기순');
  pick('최신순');
  expect(sent.at(-1)).toBe(newest(SECOND));
});

test('no button appears while the data still belongs to the previous video', async () => {
  await watchPage();
  await moveTo(SECOND);
  await openComments();
  expect(button()).toBe(null);
});

test.each([
  ['a video without a comments panel', { value: null }],
  ['a token without a sort', { value: encode(block(6, block(4, block(4, text(FIRST))))) }],
  ['a token cut short', { value: encode([0x32, 99, ...text(FIRST)]) }],
  ['the shorts screen', { url: `https://m.youtube.com/shorts/${FIRST}` }],
  ['the desktop site', { url: `https://www.youtube.com/watch?v=${FIRST}` }],
])('%s gets no button', async (_, options) => {
  await watchPage(options);
  await openComments();
  expect(button()).toBe(null);
});

test('a dark page opens a dark menu', async () => {
  await watchPage();
  await openComments();
  document.documentElement.style.backgroundColor = 'rgb(15, 15, 15)';
  button().click();
  expect(document.querySelector(`.${KEY}-backdrop`).classList.contains(`${KEY}-dark`)).toBe(true);
});

test('stopping removes everything and gives YouTube its token back', async () => {
  const stop = await watchPage();
  await openComments();
  pick('최신순');
  button().click();
  stop();
  expect(document.querySelector(`[class*="${KEY}"], [id*="${KEY}"]`)).toBe(null);
  expect(isLoading()).toBe(false);
  expect(request.token).toBe(popular(FIRST));
});
