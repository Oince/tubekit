import { findMobileCommentItems, findMobileComments, isInMobileComments, isVideoPage, mobileCommentsAnswer, pressedMobileCommentCursor, readMobileComment, requestCommentExtras, upcomingMobileCommentCursors, urlVideoId } from '../../core/youtube.js';
import { createGif } from './gif.js';
import { keepReadingPlace } from './reading-place.js';
import { addStyles, removeStyles } from './styles.js';
import { createTranslation } from './translation.js';

const FOLLOW_FOR = 1000;

export function startAttachments() {
  const gifs = new Map();
  const translations = new Map();
  const attached = new Map();
  const listening = new AbortController();
  let requested = new WeakMap();
  let requests = new AbortController();
  let videoId = null;
  let panel = null;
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
    panel = null;
    answer = null;
  };

  const attach = (item, comment) => {
    const known = attached.get(item);
    if (known && (known.id !== comment.id || known.source !== comment.source)) detach(item);
    const gif = comment.gifNotice && gifs.get(comment.gifId);
    const translation = comment.text && comment.details && translations.get(comment.id);
    if (!gif && !translation) return;
    if (!attached.has(item)) attached.set(item, { id: comment.id, source: comment.source, gif: null, translation: null });
    const parts = attached.get(item);
    if (gif) {
      if (parts.gif?.replacedBy(gif)) {
        parts.gif.remove();
        parts.gif = null;
      }
      parts.gif ??= createGif(gif);
      parts.gif.place(comment);
    }
    if (translation) {
      parts.translation ??= createTranslation(translation, comment.source);
      parts.translation.place(comment);
    }
  };

  const attachAll = () => {
    const latest = mobileCommentsAnswer();
    if (latest !== answer) {
      detachAll();
      answer = latest;
    }
    for (const item of [...attached.keys()]) if (!item.isConnected) detach(item);
    if (!gifs.size && !translations.size) return;
    for (const item of findMobileCommentItems()) {
      const comment = readMobileComment(item);
      if (comment) attach(item, comment);
      else if (attached.has(item)) detach(item);
    }
  };

  const request = async (token) => {
    const { signal } = requests;
    const extras = await requestCommentExtras(token, signal).catch(() => null);
    if (!extras || signal.aborted) return;
    for (const gif of extras.gifs) gifs.set(gif.id, gif);
    for (const { id, label, action } of extras.translations) {
      translations.set(id, Object.assign(translations.get(id) ?? { result: null }, { label, action }));
    }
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
    keepReadingPlace(comments.scroller, findMobileCommentItems, attachAll);
    if (performance.now() < followUntil) frame = requestAnimationFrame(update);
  };

  const follow = () => {
    followUntil = performance.now() + FOLLOW_FOR;
    frame ||= requestAnimationFrame(update);
  };

  const observer = new MutationObserver(records => {
    const next = isVideoPage() ? urlVideoId() : null;
    if (next !== videoId) {
      reset();
      videoId = next;
    }
    if (!videoId) return;
    const current = findMobileComments()?.panel ?? null;
    const changed = current !== panel;
    panel = current;
    if (panel && (changed || records.some(record => isInMobileComments(record.target)))) follow();
  });
  observer.observe(document, { childList: true, subtree: true });

  document.addEventListener('click', event => {
    const token = videoId && pressedMobileCommentCursor(event);
    if (token) request(token);
  }, { capture: true, signal: listening.signal });

  return {
    request,
    stop() {
      observer.disconnect();
      listening.abort();
      reset();
      removeStyles();
    },
  };
}
