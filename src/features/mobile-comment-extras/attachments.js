import { findMobileCommentItems, findMobileCommentParts, findMobileComments, mobileCommentsAnswer, pressedMobileCommentCursor, readMobileComment, requestCommentExtras, upcomingMobileCommentCursors, videoPageId } from '../../core/youtube.js';
import { createGif } from './gif.js';
import { keepReadingPlace } from './reading-place.js';
import { addStyles, removeStyles } from './styles.js';
import { createTranslation } from './translation.js';

const FOLLOW_FOR = 1000;

export function createAttachments() {
  const gifs = new Map();
  const translations = new Map();
  const attached = new Map();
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

  const attach = (item, beforeMove) => {
    const comment = readMobileComment(item);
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
      parts.translation ??= createTranslation(translation, comment.source);
      parts.translation.place({ text, details }, beforeMove);
    }
  };

  const attachAll = (scroller) => {
    if (!attached.size && !gifs.size && !translations.size) return;
    const items = findMobileCommentItems();
    keepReadingPlace(scroller, items, beforeMove => {
      const latest = mobileCommentsAnswer();
      if (latest !== answer) {
        if (attached.size) beforeMove();
        detachAll();
        answer = latest;
      }
      for (const item of [...attached.keys()]) if (!item.isConnected) detach(item);
      for (const item of items) attach(item, beforeMove);
    });
  };

  const request = async (token) => {
    const { signal } = requests;
    const extras = await requestCommentExtras(token, signal).catch(() => null);
    if (!extras || signal.aborted) return;
    for (const gif of extras.gifs) gifs.set(gif.id, gif);
    for (const next of extras.translations) translations.set(next.id, Object.assign(translations.get(next.id) ?? {}, next));
    follow();
  };

  const requestUpcoming = () => {
    for (const { holder, token } of upcomingMobileCommentCursors()) {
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
    attachAll(comments.scroller);
    if (performance.now() < followUntil) frame = requestAnimationFrame(update);
  };

  const follow = () => {
    followUntil = performance.now() + FOLLOW_FOR;
    frame ||= requestAnimationFrame(update);
  };

  document.addEventListener('click', event => {
    const token = videoPageId() && pressedMobileCommentCursor(event);
    if (token) request(token);
  }, { capture: true, signal: listening.signal });

  return {
    request,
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
