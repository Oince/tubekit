import { findMobileCommentItems, findMobileCommentParts, findMobileComments, mobileCommentsAnswer, pressedMobileCommentCursor, readMobileComment, requestCommentExtras, upcomingMobileCommentCursors, videoPageId } from '../../core/youtube.js';
import { createGaps } from './gaps.js';
import { createGif } from './gif.js';
import { holdPlace, keepReadingPlace } from './reading-place.js';
import { addStyles, removeStyles } from './styles.js';
import { createTranslation } from './translation.js';

const FOLLOW_FOR = 1000;
const RETRY_DELAYS = [300, 1500];

async function requestWithRetries(token, signal) {
  for (const delay of [...RETRY_DELAYS, null]) {
    const extras = await requestCommentExtras(token, signal).catch(() => null);
    if (extras || signal.aborted || delay === null) return extras;
    await new Promise(resolve => setTimeout(resolve, delay));
    if (signal.aborted) return null;
  }
}

const changeInPlace = change => holdPlace(findMobileComments()?.scroller, null, change);

export function createAttachments() {
  const gifs = new Map();
  const translations = new Map();
  const attached = new Map();
  const gaps = createGaps();
  const listening = new AbortController();
  let requested = new WeakMap();
  let requests = new AbortController();
  let answer = null;
  let frame = 0;
  let followUntil = 0;

  const detach = (item) => {
    const { gif, translation } = attached.get(item);
    attached.delete(item);
    gif?.remove();
    translation?.remove();
  };

  const detachAll = () => {
    for (const item of [...attached.keys()]) detach(item);
  };

  const reset = () => {
    cancelAnimationFrame(frame);
    frame = 0;
    requests.abort();
    requests = new AbortController();
    requested = new WeakMap();
    detachAll();
    gaps.clear();
    gifs.clear();
    translations.clear();
    answer = null;
  };

  const attachGif = (parts, gif, notice, beforeMove) => {
    parts.gif ??= createGif(gif, () => {
      parts.gif = null;
      if (gifs.get(gif.id) === gif) gifs.delete(gif.id);
    });
    parts.gif.place(notice, beforeMove);
  };

  const attach = (item, comment, beforeMove) => {
    const known = attached.get(item);
    if (known && (known.id !== comment?.id || known.source !== comment.source)) {
      beforeMove();
      detach(item);
    }
    const gif = gifs.get(comment?.gifId);
    const translation = translations.get(comment?.id);
    if (!gif && !translation) return;
    const { text, gifNotice, details } = findMobileCommentParts(item);
    const parts = attached.get(item) ?? { id: comment.id, source: comment.source };
    attached.set(item, parts);
    if (gif && gifNotice) attachGif(parts, gif, gifNotice, beforeMove);
    if (translation && text && details) {
      parts.translation ??= createTranslation(translation, comment.source, changeInPlace);
      parts.translation.place({ text, details }, beforeMove);
    }
  };

  const attachAll = (scroller, items, comments) => {
    if (!attached.size && !gifs.size && !translations.size) return;
    keepReadingPlace(scroller, beforeMove => {
      const latest = mobileCommentsAnswer();
      if (latest !== answer) {
        if (attached.size) beforeMove();
        detachAll();
        answer = latest;
      }
      for (const item of [...attached.keys()]) if (!item.isConnected) detach(item);
      for (const [index, item] of items.entries()) attach(item, comments[index], beforeMove);
    });
  };

  const request = async (token) => {
    const { signal } = requests;
    gaps.sent(token);
    const extras = await requestWithRetries(token, signal);
    if (signal.aborted) return;
    follow();
    if (!extras) {
      gaps.failed(token);
      return;
    }
    gaps.received(token, extras.comments);
    for (const gif of extras.gifs) gifs.set(gif.id, gif);
    for (const next of extras.translations) translations.set(next.id, Object.assign(translations.get(next.id) ?? {}, next));
  };

  const requestUpcoming = () => {
    const cursors = upcomingMobileCommentCursors();
    gaps.follow(cursors);
    for (const { holder, token } of cursors) {
      if (requested.get(holder) === token) continue;
      requested.set(holder, token);
      request(token);
    }
  };

  const update = () => {
    frame = 0;
    const comments = findMobileComments();
    if (!comments) return;
    addStyles();
    requestUpcoming();
    const items = findMobileCommentItems();
    const read = items.map(readMobileComment);
    const shown = read.filter(Boolean);
    attachAll(comments.scroller, items, read);
    for (const token of gaps.take(shown)) request(token);
    if (performance.now() < followUntil) frame = requestAnimationFrame(update);
    else gaps.settle(shown);
  };

  const follow = () => {
    followUntil = performance.now() + FOLLOW_FOR;
    frame ||= requestAnimationFrame(update);
  };

  document.addEventListener('click', event => {
    const cursor = videoPageId() && pressedMobileCommentCursor(event);
    if (!cursor) return;
    gaps.loading(cursor.token, cursor.thread);
    request(cursor.token);
  }, { capture: true, signal: listening.signal });

  return {
    reload(token) {
      gaps.reloading(token);
      request(token);
    },
    reset,
    update({ touched }) {
      if (touched) follow();
    },
    stop() {
      listening.abort();
      reset();
      removeStyles();
    },
  };
}
