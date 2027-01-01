import { expect, test, vi } from 'vitest';
import { advance, loadPage, startFeature, stubProperty } from './helpers.js';

const KEY = 'tubekit-mobile-comment-extras';
const FIRST = 'aaaaaaaaaaa';
const SECOND = 'bbbbbbbbbbb';
const VISITOR = 'visitor';

const list = () => document.querySelector('.list');
const items = () => [...document.querySelectorAll('ytm-comment-renderer')];
const gif = item => item.querySelector(`.${KEY}-gif`);
const button = item => item.querySelector(`.${KEY}-translate`);
const translated = item => item.querySelector(`.${KEY}-translated`);
const original = item => item.querySelector('.YtmCommentRendererText');
const extrasRequests = () => sent.filter(({ address }) => address.pathname === '/youtubei/v1/next');
const translationRequests = () => sent.filter(({ address }) => address.pathname === '/youtubei/v1/comment/perform_comment_action');
const askedCursors = () => extrasRequests().map(({ body }) => body.continuation);

let sent;
let extras;
let translate;

function answer(comments) {
  return { frameworkUpdates: { entityBatchUpdate: { mutations: comments.flatMap(({ id, translatable = true, image, width = 498, height = 278 }) => [
    { payload: { commentEntityPayload: {
      properties: { commentId: id },
      ...translatable && { translateData: { text: '한국어로 번역', translateComment: { innertubeCommand: { performCommentActionEndpoint: { action: `action-${id}` } } } } },
    } } },
    ...image ? [{ payload: { commentSurfaceEntityPayload: { imageAttachmentViewModel: { commentImageAttachmentViewModel: {
      externalImageId: image,
      width,
      height,
      image: { sources: [{ url: `https://i.ytimg.com/${image}.webp` }] },
      rendererContext: { accessibilityContext: { label: '댓글 이미지 첨부파일' } },
    } } } } }] : [],
  ]) } } };
}

const translation = (content, commandRuns) => ({ frameworkUpdates: { entityBatchUpdate: { mutations: [
  { payload: { commentEntityPayload: { translatedContent: { content, commandRuns } } } },
] } } });

function commentData({ id, text = 'hello', image }) {
  return {
    commentId: id,
    contentText: { runs: [{ text }] },
    ...image && { imageAttachmentViewModel: { commentImageAttachmentViewModel: { externalImageId: image } } },
  };
}

function draw(comment) {
  list().insertAdjacentHTML('beforeend', `<ytm-comment-renderer><button class="content">
    <p class="YtmCommentRendererText"><span>${comment.html ?? comment.text ?? 'hello'}</span></p>
    ${comment.image ? '<p class="YtmCommentRendererText YtmCommentRendererUnsupportedText">GIF가 지원되지 않습니다.</p>' : ''}
    <div class="YtmCommentRendererDetails"></div></button></ytm-comment-renderer>`);
  return list().lastElementChild;
}

function show(comment) {
  const item = draw(comment);
  item.data = commentData(comment);
  return item;
}

function cursor(token, { pressed = false } = {}) {
  list().insertAdjacentHTML('beforeend', '<ytm-continuation-item-renderer><button>답글 더보기</button></ytm-continuation-item-renderer>');
  const command = { continuationCommand: { token } };
  list().lastElementChild.data = pressed ? { button: { buttonRenderer: { command } } } : { continuationEndpoint: command };
  return list().lastElementChild;
}

function openComments() {
  document.querySelector('ytm-watch').innerHTML = `<div class="engagement-panel-comments-section">
    <div class="engagement-panel-section-list-title-and-context-wrapper"></div>
    <div class="engagement-panel-content-wrapper"><ytm-comments-header-renderer></ytm-comments-header-renderer><div class="list"></div></div></div>`;
  document.querySelector('ytm-comments-header-renderer').data = {};
}

async function watchPage({ url = `https://m.youtube.com/watch?v=${FIRST}` } = {}) {
  loadPage({ url, body: '<ytm-watch></ytm-watch>' });
  const config = { INNERTUBE_CLIENT_VERSION: '2.1', HL: 'ko', VISITOR_DATA: VISITOR };
  stubProperty(window, 'ytcfg', { value: { get: key => config[key] } });
  sent = [];
  extras = {};
  translate = () => translation('안녕');
  const pageFetch = vi.fn(async (address, options) => {
    const request = { address: new URL(address, location.href), body: JSON.parse(options.body) };
    sent.push(request);
    const data = request.body.actions ? await translate(request.body.actions[0]) : await extras[request.body.continuation];
    return { ok: Boolean(data), status: data ? 200 : 400, json: async () => data };
  });
  stubProperty(globalThis, 'fetch', { value: pageFetch, writable: true });
  const { stop } = await startFeature('mobile-comment-extras');
  await advance(0);
  return { stop, pageFetch };
}

async function openWith(comments, options) {
  const page = await watchPage(options);
  extras.first = answer(comments);
  openComments();
  cursor('first');
  await advance(100);
  const shown = comments.map(show);
  await advance(100);
  return { ...page, shown };
}

test('nothing is asked until the comments open, and then only YouTube own fetch carries the first cursor', async () => {
  const { pageFetch } = await watchPage();
  await advance(3000);
  expect(sent).toStrictEqual([]);
  openComments();
  cursor('first');
  await advance(100);
  expect(askedCursors()).toStrictEqual(['first']);
  expect(extrasRequests()[0].body.context.client).toMatchObject({ clientName: 'WEB', hl: 'ko', visitorData: VISITOR });
  expect(window.fetch).toBe(pageFetch);
});

test('the next batch is asked as soon as its cursor shows and only once', async () => {
  await openWith([{ id: 'one' }]);
  extras.second = answer([]);
  cursor('second');
  await advance(100);
  list().append(document.createElement('div'));
  await advance(2000);
  expect(askedCursors()).toStrictEqual(['first', 'second']);
});

test('replies are asked when their button is pressed, not when it shows', async () => {
  await openWith([{ id: 'one' }]);
  const replies = cursor('replies', { pressed: true });
  await advance(100);
  expect(askedCursors()).toStrictEqual(['first']);
  extras.replies = answer([{ id: 'one.reply', image: 'reply-gif' }]);
  replies.querySelector('button').click();
  await advance(0);
  expect(askedCursors()).toStrictEqual(['first', 'replies']);
  const reply = show({ id: 'one.reply', image: 'reply-gif' });
  await advance(100);
  expect(button(reply).textContent).toBe('한국어로 번역');
  expect(gif(reply)).not.toBe(null);
});

test('a comment YouTube fills in after drawing it still gets its translation and GIF', async () => {
  await openWith([]);
  extras.second = answer([{ id: 'late', image: 'late-gif' }]);
  cursor('second');
  await advance(100);
  const item = draw({ id: 'late', image: 'late-gif' });
  await advance(80);
  expect(button(item)).toBe(null);
  item.data = commentData({ id: 'late', image: 'late-gif' });
  await advance(40);
  expect(button(item)).not.toBe(null);
  expect(gif(item)).not.toBe(null);
});

test('extras that come after the comments are attached then', async () => {
  await watchPage();
  let arrive;
  extras.first = new Promise(resolve => { arrive = resolve; });
  openComments();
  cursor('first');
  const item = show({ id: 'one' });
  await advance(3000);
  expect(button(item)).toBe(null);
  arrive(answer([{ id: 'one' }]));
  await advance(40);
  expect(button(item)).not.toBe(null);
});

test('only comments YouTube can translate get a button, above the like row', async () => {
  const { shown: [foreign, korean] } = await openWith([{ id: 'one' }, { id: 'two', translatable: false }]);
  expect(button(foreign).nextElementSibling.className).toBe('YtmCommentRendererDetails');
  expect(button(korean)).toBe(null);
});

test.each([
  ['wide', 498, 278, 228, 127],
  ['square', 300, 300, 128, 128],
  ['tall', 200, 400, 64, 128],
])('a %s GIF replaces the notice in the desktop size', async (_, width, height, shownWidth, shownHeight) => {
  const { shown: [item] } = await openWith([{ id: 'one', image: 'gif', width, height }]);
  const image = gif(item);
  expect(image.previousElementSibling.className).toContain('YtmCommentRendererUnsupportedText');
  expect([image.width, image.height]).toStrictEqual([shownWidth, shownHeight]);
  expect(image.getAttribute('src')).toBe('https://i.ytimg.com/gif.webp');
  expect(image.loading).toBe('lazy');
});

test('a GIF that fails to load gives the notice back for good', async () => {
  const { shown: [item] } = await openWith([{ id: 'one', image: 'gif' }]);
  gif(item).dispatchEvent(new Event('error'));
  await advance(2000);
  expect(gif(item)).toBe(null);
});

test('a GIF that failed comes back when a new address arrives', async () => {
  const { shown: [item] } = await openWith([{ id: 'one', image: 'gif' }]);
  gif(item).dispatchEvent(new Event('error'));
  extras.again = answer([{ id: 'one', image: 'gif' }]);
  cursor('again');
  await advance(100);
  expect(gif(item)).not.toBe(null);
});

test('translating swaps the text, going back and forth asks only once and never reaches the comment', async () => {
  const { shown: [item] } = await openWith([{ id: 'one' }]);
  const pressed = vi.fn();
  item.querySelector('.content').addEventListener('click', pressed);
  button(item).click();
  expect(button(item).textContent).toBe('번역 중...');
  expect(translated(item)).toBe(null);
  await advance(0);
  expect(button(item).textContent).toBe('원본 보기(Google 번역 제공)');
  expect(translated(item).textContent).toBe('안녕');
  expect(translated(item).previousElementSibling).toBe(original(item));
  button(item).click();
  expect(button(item).textContent).toBe('한국어로 번역');
  expect(translated(item)).toBe(null);
  button(item).click();
  expect(translated(item).textContent).toBe('안녕');
  expect(translationRequests().map(({ body }) => body.actions)).toStrictEqual([['action-one']]);
  expect(pressed).not.toHaveBeenCalled();
});

test('a link in the translation runs the command that came with it, like the desktop site', async () => {
  const { shown: [item] } = await openWith([{ id: 'one', html: '<a href="/hashtag/cat">#cat</a>' }]);
  const command = { commandMetadata: { webCommandMetadata: { url: '/hashtag/cat' } }, browseEndpoint: { browseId: 'FEhashtag' } };
  translate = () => translation('#고양이 좋아', [{ startIndex: 0, length: 4, onTap: { innertubeCommand: command } }]);
  const ran = [];
  const controller = new AbortController();
  window.addEventListener('yt-innertube-command', event => ran.push(event.detail), { signal: controller.signal });
  button(item).click();
  await advance(0);
  expect(translated(item).textContent).toBe('#고양이 좋아');
  const link = translated(item).querySelector('a');
  expect(link.textContent).toBe('#고양이');
  expect(link.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))).toBe(false);
  controller.abort();
  expect(ran).toStrictEqual([command]);
});

test('a link out of YouTube in the translation opens in a new tab', async () => {
  const { shown: [item] } = await openWith([{ id: 'one' }]);
  const url = 'https://www.youtube.com/redirect?q=https%3A%2F%2Fexample.com';
  translate = () => translation('example.com 보세요', [{ startIndex: 0, length: 11, onTap: { innertubeCommand: { commandMetadata: { webCommandMetadata: { url } } } } }]);
  button(item).click();
  await advance(0);
  const link = translated(item).querySelector('a');
  expect([link.href, link.target]).toStrictEqual([url, '_blank']);
});

test.each([
  ['refused', () => null],
  ['empty', () => translation('')],
])('a %s translation keeps the original and can be tried again', async (_, fail) => {
  const { shown: [item] } = await openWith([{ id: 'one' }]);
  const works = translate;
  translate = fail;
  button(item).click();
  await advance(0);
  expect(button(item).textContent).toBe('한국어로 번역');
  expect(translated(item)).toBe(null);
  translate = works;
  button(item).click();
  await advance(0);
  expect(translated(item).textContent).toBe('안녕');
});

test('a comment element reused for another comment drops the old GIF and translation', async () => {
  const { shown: [item] } = await openWith([{ id: 'one', image: 'gif' }]);
  button(item).click();
  await advance(0);
  original(item).textContent = 'other';
  item.data = commentData({ id: 'other', text: 'other' });
  list().append(document.createElement('div'));
  await advance(40);
  expect(gif(item)).toBe(null);
  expect(button(item)).toBe(null);
  expect(translated(item)).toBe(null);
});

test('a newly loaded list starts from the originals and shows a known translation without asking', async () => {
  const { shown: [item] } = await openWith([{ id: 'one' }]);
  button(item).click();
  await advance(0);
  document.querySelector('ytm-comments-header-renderer').data = {};
  list().append(document.createElement('div'));
  await advance(40);
  expect(translated(item)).toBe(null);
  button(item).click();
  expect(translated(item).textContent).toBe('안녕');
  expect(translationRequests().length).toBe(1);
});

test('a refused request leaves the comments as YouTube made them', async () => {
  await watchPage();
  openComments();
  cursor('first');
  const item = show({ id: 'one', image: 'gif' });
  const before = item.outerHTML;
  await advance(2000);
  expect(item.outerHTML).toBe(before);
});

test('a request that fails is sent again and its translation and GIF still come', async () => {
  await watchPage();
  openComments();
  cursor('first');
  const item = show({ id: 'one', image: 'gif' });
  await advance(100);
  expect(askedCursors()).toStrictEqual(['first']);
  extras.first = answer([{ id: 'one', image: 'gif' }]);
  await advance(500);
  expect(askedCursors()).toStrictEqual(['first', 'first']);
  expect(button(item)).not.toBe(null);
  expect(gif(item)).not.toBe(null);
});

test('a request that keeps failing is given up after three tries', async () => {
  await watchPage();
  openComments();
  cursor('first');
  await advance(20_000);
  expect(askedCursors()).toStrictEqual(['first', 'first', 'first']);
});

test('comments already shown are not asked for again after three failures', async () => {
  await watchPage();
  openComments();
  const first = cursor('first');
  await advance(100);
  first.remove();
  show({ id: 'one' });
  await advance(20_000);
  expect(askedCursors()).toStrictEqual(['first', 'first', 'first']);
});

test('a batch whose early request failed gets another chance when it shows', async () => {
  await openWith([{ id: 'one' }]);
  list().querySelector('ytm-continuation-item-renderer').remove();
  const second = cursor('second');
  await advance(10_000);
  expect(askedCursors()).toStrictEqual(['first', 'second', 'second', 'second']);
  extras.second = answer([{ id: 'two' }]);
  second.remove();
  const item = show({ id: 'two' });
  await advance(200);
  expect(button(item)).not.toBe(null);
});

test('a failed request is not sent again once another video opens', async () => {
  await watchPage();
  openComments();
  cursor('first');
  await advance(100);
  history.pushState(null, '', `/watch?v=${SECOND}`);
  document.querySelector('ytm-watch').replaceChildren();
  await advance(5000);
  expect(askedCursors()).toStrictEqual(['first']);
});

test('a comment that joined the list after the early request is asked for once it shows', async () => {
  await openWith([{ id: 'one' }]);
  extras.second = answer([{ id: 'two', image: 'gif-two' }]);
  const next = cursor('second');
  await advance(5000);
  extras.second = answer([{ id: 'two', image: 'gif-two' }, { id: 'late', image: 'gif-late' }]);
  extras.third = answer([]);
  next.remove();
  const [two, late] = [show({ id: 'two', image: 'gif-two' }), show({ id: 'late', image: 'gif-late' })];
  cursor('third');
  await advance(100);
  expect(askedCursors()).toStrictEqual(['first', 'second', 'third', 'second']);
  for (const item of [two, late]) {
    expect(button(item)).not.toBe(null);
    expect(gif(item)).not.toBe(null);
  }
});

test('a comment YouTube never gives extras for is asked for only once', async () => {
  await openWith([{ id: 'one' }]);
  extras.second = answer([]);
  const next = cursor('second');
  await advance(100);
  next.remove();
  show({ id: 'unknown' });
  await advance(100);
  show({ id: 'unknown' });
  await advance(5000);
  expect(askedCursors()).toStrictEqual(['first', 'second', 'second']);
});

test('a comment without extras does not make the later batches ask twice', async () => {
  await openWith([{ id: 'one' }]);
  let next = list().querySelector('ytm-continuation-item-renderer');
  show({ id: 'mine' });
  for (const id of ['two', 'three', 'four']) {
    extras[id] = answer([{ id }]);
    next.remove();
    next = cursor(id);
    await advance(2000);
    next.remove();
    show({ id });
    await advance(2000);
  }
  expect(askedCursors()).toStrictEqual(['first', 'two', 'first', 'three', 'four']);
});

test('a missing comment that shows before its cursor goes away is still filled in', async () => {
  await openWith([{ id: 'one' }]);
  extras.second = answer([]);
  list().querySelector('ytm-continuation-item-renderer').remove();
  const second = cursor('second');
  await advance(100);
  const late = show({ id: 'late' });
  await advance(60);
  extras.second = answer([{ id: 'late' }]);
  second.remove();
  await advance(200);
  expect(button(late)).not.toBe(null);
});

test('a missing reply is asked for with the cursor of its own replies', async () => {
  await openWith([{ id: 'one' }]);
  extras.next = answer([]);
  cursor('next');
  const thread = document.createElement('ytm-comment-thread-renderer');
  list().append(thread);
  thread.append(items()[0]);
  const more = cursor('replies', { pressed: true });
  thread.append(more);
  extras.replies = answer([]);
  more.querySelector('button').click();
  await advance(100);
  extras.replies = answer([{ id: 'one.reply' }]);
  const reply = show({ id: 'one.reply' });
  await advance(100);
  expect(askedCursors()).toStrictEqual(['first', 'replies', 'next', 'replies']);
  expect(button(reply)).not.toBe(null);
});

test('another video forgets the previous one and ignores its late answer', async () => {
  await watchPage();
  let arrive;
  extras.first = new Promise(resolve => { arrive = resolve; });
  openComments();
  cursor('first');
  await advance(40);
  history.pushState(null, '', `/watch?v=${SECOND}`);
  openComments();
  const item = show({ id: 'one' });
  await advance(40);
  arrive(answer([{ id: 'one' }]));
  await advance(2000);
  expect(button(item)).toBe(null);
});

test.each([
  ['the desktop site', `https://www.youtube.com/watch?v=${FIRST}`],
  ['the shorts screen', `https://m.youtube.com/shorts/${FIRST}`],
])('%s asks for nothing', async (_, url) => {
  await watchPage({ url });
  openComments();
  cursor('first');
  await advance(2000);
  expect(sent).toStrictEqual([]);
});

function place(node, top, height = 100) {
  node.getBoundingClientRect = () => ({ top: top(), bottom: top() + height, height });
  node.getClientRects = () => [node.getBoundingClientRect()];
}

function arrangeApart({ above, reading, below }, scroller, grown) {
  scroller.scrollTop = 300;
  place(scroller, () => 0, 500);
  place(above, () => -200);
  place(reading, () => 8 + 300 - scroller.scrollTop);
  place(below, () => 108 + grown() + 300 - scroller.scrollTop);
}

test('a reply that grows stays in place although YouTube keeps a later one before it', async () => {
  await watchPage();
  let arrive;
  extras.first = new Promise(resolve => { arrive = resolve; });
  openComments();
  cursor('first');
  const [above, below, reading] = ['one', 'three', 'two'].map(id => show({ id }));
  await advance(2000);
  const scroller = document.querySelector('.engagement-panel-content-wrapper');
  arrangeApart({ above, reading, below }, scroller, () => (button(reading) ? 32 : 0));
  arrive(answer([{ id: 'two' }]));
  await advance(40);
  expect(button(reading)).not.toBe(null);
  expect(scroller.scrollTop).toBe(300);
});

test('translating leaves the scrolling to Tubekit while the text changes and then gives it back', async () => {
  const { shown: [above, below, reading] } = await openWith([{ id: 'one' }, { id: 'three' }, { id: 'two' }]);
  await advance(2000);
  const scroller = document.querySelector('.engagement-panel-content-wrapper');
  arrangeApart({ above, reading, below }, scroller, () => 0);
  const anchors = [];
  const original = reading.getBoundingClientRect;
  reading.getBoundingClientRect = () => {
    anchors.push([Boolean(translated(reading)), scroller.style.overflowAnchor]);
    return original();
  };
  button(reading).click();
  await advance(0);
  expect(anchors.at(-1)).toStrictEqual([true, 'none']);
  button(reading).click();
  expect(anchors.at(-1)).toStrictEqual([false, 'none']);
  expect(scroller.style.overflowAnchor).toBe('');
  expect(scroller.scrollTop).toBe(300);
});

test('comments attached above keep the reading place', async () => {
  await watchPage();
  let arrive;
  extras.first = new Promise(resolve => { arrive = resolve; });
  openComments();
  cursor('first');
  show({ id: 'one' });
  const reading = show({ id: 'two', translatable: false });
  await advance(2000);
  const scroller = document.querySelector('.engagement-panel-content-wrapper');
  scroller.scrollTop = 300;
  place(scroller, () => 0, 500);
  place(items()[0], () => -200);
  place(reading, () => (button(items()[0]) ? 40 : 8));
  arrive(answer([{ id: 'one' }]));
  await advance(40);
  expect(scroller.scrollTop).toBe(332);
});

test('the reading place is not measured while there is nothing to attach', async () => {
  const { shown: [item] } = await openWith([{ id: 'one', image: 'gif' }]);
  await advance(2000);
  document.querySelector('.engagement-panel-content-wrapper').scrollTop = 300;
  item.getBoundingClientRect = vi.fn(() => ({ top: 0, bottom: 100 }));
  show({ id: 'two' });
  await advance(2000);
  expect(item.getBoundingClientRect).not.toHaveBeenCalled();
});

test('going to another video drops the translations and GIFs at once', async () => {
  const { shown: [item] } = await openWith([{ id: 'one', image: 'gif' }]);
  history.pushState(null, '', `/watch?v=${SECOND}`);
  window.dispatchEvent(new Event('state-navigateend'));
  expect(gif(item)).toBe(null);
  expect(button(item)).toBe(null);
});

test('away from videos the page is not watched until a video opens again', async () => {
  await openWith([{ id: 'one' }]);
  const looked = vi.spyOn(document, 'querySelector');
  history.pushState(null, '', '/');
  window.dispatchEvent(new Event('state-navigateend'));
  looked.mockClear();
  document.body.append(document.createElement('div'));
  await advance(100);
  expect(looked).not.toHaveBeenCalled();
  history.pushState(null, '', `/watch?v=${SECOND}`);
  window.dispatchEvent(new Event('state-navigateend'));
  extras.second = answer([{ id: 'two' }]);
  openComments();
  cursor('second');
  await advance(100);
  const item = show({ id: 'two' });
  await advance(100);
  expect(button(item)).not.toBe(null);
});

test('a failing sort leaves the translations and GIFs working', async () => {
  await watchPage();
  const reported = vi.spyOn(console, 'error').mockImplementation(() => {});
  Object.defineProperty(document.querySelector('ytm-watch'), 'data', { get() { throw new Error('broken'); } });
  extras.first = answer([{ id: 'one', image: 'gif' }]);
  openComments();
  cursor('first');
  const item = show({ id: 'one', image: 'gif' });
  await advance(200);
  expect(reported).toHaveBeenCalled();
  expect(button(item)).not.toBe(null);
  expect(gif(item)).not.toBe(null);
});

test('stopping gives YouTube comments back', async () => {
  const { stop, shown: [item] } = await openWith([{ id: 'one', image: 'gif' }]);
  button(item).click();
  await advance(0);
  stop();
  expect(document.querySelector(`[class*="${KEY}"], [id*="${KEY}"]`)).toBe(null);
  expect(original(item).textContent).toBe('hello');
});
