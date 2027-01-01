import { expect, test } from 'vitest';
import { advance, loadPage, startFeature, startMain, stubProperty } from './helpers.js';
import { block, encode, flag, text } from './tokens.js';
import { arrange } from '../src/features/mobile-comment-extras/replies/arrange.js';

const KEY = 'tubekit-mobile-comment-extras-replies';
const FIRST = 'aaaaaaaaaaa';
const SECOND = 'bbbbbbbbbbb';
const DESKTOP = 'https://www.youtube.com';
const SETUP = 'desktop-setup';

const cursorToken = (size, place = 'start') => encode([
  ...flag(3, 6),
  ...block(6, [...block(1, text(place)), ...block(3, [...block(2, text('thread')), ...flag(9, size)])]),
]);

const box = () => document.querySelector('ytm-comment-replies-renderer');
const holder = () => box().querySelector('ytm-continuation-item-renderer');
const blankPage = () => document.querySelector('iframe');
const reply = name => [...box().querySelectorAll('ytm-comment-renderer')].find(item => item.data?.commentId === `thread.${name}`);
const isHidden = node => node.classList.contains(`${KEY}-hidden`);
const treeRequests = () => asked.filter(({ client }) => client.configInfo);

let asked;
let pressed;
let answers;

function outline() {
  return [...box().children]
    .filter(node => node.style.order && !isHidden(node))
    .sort((a, b) => a.style.order - b.style.order)
    .map(node => `${'-'.repeat(parseInt(node.style.marginLeft || '0', 10) / 22)}${node.data?.commentId?.split('.')[1] ?? (node === holder() ? 'youtube more' : node.textContent)}`);
}

function tree(nodes, next) {
  const thread = ([name, ...children]) => ({ commentThreadRenderer: {
    commentViewModel: { commentViewModel: { commentId: `thread.${name}` } },
    ...children.length && { replies: { commentRepliesRenderer: { subThreads: children.map(thread) } } },
  } });
  return { onResponseReceivedEndpoints: [{ appendContinuationItemsAction: { continuationItems: [
    ...nodes.map(thread),
    ...next ? [{ continuationItemRenderer: { button: { buttonRenderer: { command: { continuationCommand: { token: next } } } } } }] : [],
  ] } }] };
}

const flat = { onResponseReceivedEndpoints: [{ appendContinuationItemsAction: { continuationItems: [{ commentViewModel: { commentId: 'thread.a' } }] } }] };

function show(...names) {
  for (const name of names) {
    box().insertAdjacentHTML('beforeend', '<ytm-comment-renderer><p class="YtmCommentRendererText"></p></ytm-comment-renderer>');
    box().lastElementChild.data = { commentId: `thread.${name}` };
  }
}

function more(token) {
  holder()?.remove();
  if (!token) return;
  box().insertAdjacentHTML('beforeend', '<ytm-continuation-item-renderer><button>답글 더보기</button></ytm-continuation-item-renderer>');
  const command = { continuationCommand: { token } };
  holder().data = { button: { buttonRenderer: { command } } };
  holder().querySelector('button').addEventListener('click', () => pressed.push(command.continuationCommand.token));
}

async function openComments() {
  document.querySelector('ytm-watch').innerHTML = `<div class="engagement-panel-comments-section">
    <div class="engagement-panel-section-list-title-and-context-wrapper"></div>
    <div class="engagement-panel-content-wrapper"><ytm-comment-thread-renderer><ytm-comment-renderer></ytm-comment-renderer>
    <ytm-comment-replies-renderer></ytm-comment-replies-renderer></ytm-comment-thread-renderer></div></div>`;
  document.querySelector('ytm-comment-renderer').data = { commentId: 'thread' };
  more(cursorToken(10));
  await advance(50);
}

function fromBlankPage(message, origin = DESKTOP) {
  window.dispatchEvent(new MessageEvent('message', { data: { [KEY]: message }, origin, source: blankPage().contentWindow }));
}

async function giveSetup(setup = SETUP) {
  fromBlankPage({ setup });
  await advance(0);
}

async function watchPage() {
  loadPage({ url: `https://m.youtube.com/watch?v=${FIRST}`, body: '<ytm-watch></ytm-watch>' });
  const config = { INNERTUBE_CLIENT_VERSION: '2.1', HL: 'ko', VISITOR_DATA: 'visitor' };
  stubProperty(window, 'ytcfg', { value: { get: key => config[key] } });
  asked = [];
  pressed = [];
  answers = [];
  stubProperty(globalThis, 'fetch', { writable: true, value: async (_, { body, credentials }) => {
    const { context: { client }, continuation } = JSON.parse(body);
    asked.push({ client, continuation, credentials });
    const data = client.configInfo ? answers.length > 1 ? answers.shift() : answers[0] : null;
    return { ok: Boolean(data), status: data ? 200 : 400, json: async () => data };
  } });
  return startFeature('mobile-comment-extras');
}

async function openReplies(names, { next = cursorToken(10, 'next') } = {}) {
  holder().querySelector('button').click();
  await arrive(names, next);
}

async function openTree(nodes, names, options) {
  const page = await watchPage();
  answers = [tree(nodes)];
  await openComments();
  await giveSetup();
  await openReplies(names, options);
  return page;
}

async function pressMore(name) {
  const buttons = [...box().querySelectorAll(`.${KEY}-more`)].sort((a, b) => a.style.order - b.style.order);
  buttons.find(node => node.previousElementSibling && node.style.order > (name ? reply(name).style.order : 0)).querySelector('button').click();
  await advance(50);
}

async function arrive(names, next) {
  more(null);
  show(...names);
  more(next);
  await advance(1200);
}

test('conversations are kept together, oldest first, and nothing goes deeper than three levels', () => {
  const parents = new Map([['a', null], ['b', null], ['c', 'a'], ['d', 'b'], ['e', 'c'], ['f', 'e'], ['g', 'c']]);
  const spots = arrange({ shown: ['g', 'f', 'e', 'd', 'c', 'b', 'a'], parents, hasMore: () => false, hasRest: false });
  expect(spots.map(({ id, depth }) => `${depth}${id}`)).toStrictEqual(['0a', '1c', '2e', '2f', '2g', '0b', '1d']);
  expect(spots.find(({ id }) => id === 'g')).toMatchObject({ last: true, lines: [true, false] });
});

test('a reply whose parent is missing joins the nearest reply that shows, or the comment', () => {
  const parents = new Map([['a', null], ['b', 'a'], ['c', 'b'], ['d', 'x'], ['x', null]]);
  const spots = arrange({ shown: ['a', 'c', 'd', 'new'], parents, hasMore: () => false, hasRest: false });
  expect(spots.map(({ id, depth }) => `${depth}${id}`)).toStrictEqual(['0a', '1c', '0d', '0new']);
});

test('the blank desktop page opens once with the comments and leaves after it answers', async () => {
  await watchPage();
  await advance(1000);
  expect(blankPage()).toBe(null);
  await openComments();
  expect(blankPage().src).toBe(`${DESKTOP}/robots.txt`);
  expect(blankPage().hidden).toBe(true);
  fromBlankPage({ setup: 'forged' }, 'https://example.com');
  expect(blankPage()).not.toBe(null);
  await giveSetup();
  expect(blankPage()).toBe(null);
  await advance(3000);
  expect(blankPage()).toBe(null);
  expect(treeRequests()).toStrictEqual([]);
});

test('opened replies are arranged like the desktop site', async () => {
  await openTree([['a', ['c', ['d']]], ['b']], ['a', 'b', 'c', 'd']);
  expect(outline()).toStrictEqual(['a', '-c', '--d', 'b', 'youtube more']);
  expect(treeRequests()).toHaveLength(1);
  expect(treeRequests()[0]).toMatchObject({ continuation: cursorToken(500), credentials: 'omit', client: { clientName: 'WEB', configInfo: { appInstallData: SETUP } } });
});

test('a reply YouTube fills in late stays out of sight until its place is known', async () => {
  await openTree([['a', ['c']], ['b']], ['a', 'b']);
  box().insertAdjacentHTML('beforeend', '<ytm-comment-renderer></ytm-comment-renderer>');
  const late = box().lastElementChild;
  await advance(30);
  expect(isHidden(late)).toBe(true);
  late.data = { commentId: 'thread.c' };
  await advance(50);
  expect(isHidden(late)).toBe(false);
  expect(outline()).toStrictEqual(['a', '-c', 'b', 'youtube more']);
});

test('a reply YouTube never fills in shows again at the end', async () => {
  await openTree([['a']], ['a']);
  box().insertAdjacentHTML('beforeend', '<ytm-comment-renderer></ytm-comment-renderer>');
  await advance(1200);
  expect(isHidden(box().lastElementChild)).toBe(false);
});

test('only a conversation with replies still to come has its own button', async () => {
  await openTree([['a', ['c']], ['b', ['d']]], ['a', 'b', 'c']);
  expect(outline()).toStrictEqual(['a', '-c', 'b', '-답글 더보기', 'youtube more']);
});

test('the button of a conversation opens only that conversation and keeps the others for their buttons', async () => {
  await openTree([['a', ['d']], ['b', ['e']], ['c'], ['f']], ['a', 'b']);
  await pressMore('a');
  expect(pressed.at(-1)).toBe(cursorToken(200, 'next'));
  expect(outline()).toStrictEqual(['a', '-불러오는 중...', 'b', '-답글 더보기']);
  await arrive(['c', 'd', 'e', 'f']);
  expect(outline()).toStrictEqual(['a', '-d', 'b', '-답글 더보기', '답글 더보기']);
  const before = pressed.length;
  await pressMore('b');
  expect(outline()).toStrictEqual(['a', '-d', 'b', '-e', '답글 더보기']);
  await pressMore('e');
  expect(outline()).toStrictEqual(['a', '-d', 'b', '-e', 'c', 'f']);
  expect(pressed).toHaveLength(before);
});

test('a conversation is looked for in up to three batches', async () => {
  await openTree([['a', ['z']], ['b'], ['c'], ['d'], ['e']], ['a']);
  await pressMore('a');
  const before = pressed.length;
  await arrive(['b'], cursorToken(200, 'second'));
  await arrive(['c'], cursorToken(200, 'third'));
  expect(pressed).toHaveLength(before + 2);
  await arrive(['d'], cursorToken(200, 'fourth'));
  expect(pressed).toHaveLength(before + 2);
  expect(outline()).toStrictEqual(['a', '-답글 더보기', '답글 더보기']);
});

test('a batch that never arrives gives the buttons back', async () => {
  await openTree([['a', ['c']]], ['a']);
  await pressMore('a');
  await advance(10_100);
  expect(outline()).toStrictEqual(['a', '-답글 더보기', 'youtube more']);
});

test('YouTube own button goes back to its usual size after a big batch', async () => {
  await openTree([['a', ['c']], ['d']], ['a']);
  await pressMore('a');
  await arrive(['c'], cursorToken(200, 'rest'));
  holder().querySelector('button').click();
  expect(pressed.at(-1)).toBe(cursorToken(10, 'rest'));
  await arrive(['d']);
  expect(outline()).toStrictEqual(['a', '-c', 'd']);
});

test('later replies join their conversation above', async () => {
  await openTree([['a', ['c']], ['b']], ['a', 'b']);
  holder().querySelector('button').click();
  await arrive(['c']);
  expect(outline()).toStrictEqual(['a', '-c', 'b']);
});

test('a reply the desktop answer did not have is asked about once more', async () => {
  await openTree([['a']], ['a']);
  answers = [tree([['a', ['new']]])];
  show('new');
  await advance(1200);
  expect(outline()).toStrictEqual(['a', '-new', 'youtube more']);
  show('unknown');
  await advance(1200);
  const count = treeRequests().length;
  await advance(3000);
  show('b');
  await advance(1200);
  expect(treeRequests().length).toBe(count + 1);
});

test('the replies stay as YouTube shows them when the blank page gives nothing, and it is not asked endlessly', async () => {
  await watchPage();
  await openComments();
  await advance(10_100);
  expect(blankPage()).toBe(null);
  holder().querySelector('button').click();
  more(null);
  show('a', 'b');
  await advance(60_000);
  expect(blankPage()).toBe(null);
  expect(outline()).toStrictEqual([]);
  expect(treeRequests()).toStrictEqual([]);
  expect([reply('a'), reply('b')].map(isHidden)).toStrictEqual([false, false]);
});

test('an answer without the tree asks for a new setup once and then leaves the replies alone', async () => {
  await watchPage();
  answers = [flat];
  await openComments();
  await giveSetup();
  await openReplies(['a']);
  expect(blankPage()).not.toBe(null);
  await giveSetup('new-setup');
  await advance(1200);
  expect(treeRequests().map(({ client, credentials }) => [client.configInfo.appInstallData, credentials])).toStrictEqual([
    [SETUP, 'omit'], [SETUP, 'same-origin'], ['new-setup', 'omit'], ['new-setup', 'same-origin'],
  ]);
  expect(outline()).toStrictEqual([]);
});

test('overlapping lines are faded together so that the overlap is not darker', async () => {
  await openTree([['a', ['c']], ['b']], ['a', 'b']);
  const lines = document.querySelectorAll(`.${KEY}-lines > span`);
  expect(lines.length).toBeGreaterThan(0);
  for (const line of lines) expect(getComputedStyle(line).borderLeftColor).toMatch(/^rgb\(/);
  for (const node of box().children) expect(node.querySelectorAll(`.${KEY}-lines`).length).toBeLessThanOrEqual(1);
});

test('another video and turning the feature off leave nothing behind', async () => {
  const { stop } = await openTree([['a', ['c']], ['b']], ['a', 'b']);
  history.pushState(null, '', `/watch?v=${SECOND}`);
  window.dispatchEvent(new Event('state-navigateend'));
  expect(document.querySelector(`.${KEY}-lines, .${KEY}-more, .${KEY}-list`)).toBe(null);
  await advance(1200);
  stop();
  expect(document.querySelector(`[class*="${KEY}"], [id^="${KEY}"]`)).toBe(null);
  expect([...box().children].map(node => node.style.order + node.style.marginLeft).join('')).toBe('');
});

test('inside the blank desktop page only the setup is read, and only for the mobile site', async () => {
  loadPage({ url: `${DESKTOP}/robots.txt`, frame: true });
  const told = [];
  const parent = { postMessage: (data, origin) => told.push([data[KEY], origin]) };
  stubProperty(window, 'parent', { value: parent });
  const fetched = [];
  stubProperty(globalThis, 'fetch', { writable: true, value: async address => {
    fetched.push(address);
    return { text: async () => `"appInstallData":"${SETUP}"` };
  } });
  const { started } = await startMain();
  expect(started).toStrictEqual([]);
  const ask = (origin, source) => {
    const event = new MessageEvent('message', { data: { [KEY]: { videoId: FIRST } }, origin });
    Object.defineProperty(event, 'source', { value: source });
    window.dispatchEvent(event);
  };
  ask('https://example.com', parent);
  ask('https://m.youtube.com', {});
  await advance(0);
  expect(fetched).toStrictEqual([]);
  ask('https://m.youtube.com', parent);
  await advance(0);
  expect(fetched).toStrictEqual([`/live_chat?v=${FIRST}`]);
  expect(told).toStrictEqual([['ready', 'https://m.youtube.com'], [{ setup: SETUP }, 'https://m.youtube.com']]);
});

test('opening the blank page by itself runs the features as before', async () => {
  loadPage({ url: `${DESKTOP}/robots.txt` });
  const { started } = await startMain();
  expect(started.length).toBeGreaterThan(0);
});
