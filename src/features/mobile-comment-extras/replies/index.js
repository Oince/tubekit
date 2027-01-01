import { findMobileReplyBoxes, mobileRepliesThread, pressedMobileReplies, readMobileReplies, videoPageId } from '../../../core/youtube.js';
import { createDesktopSetup } from './desktop-setup.js';
import { createReplyList } from './list.js';
import { createRelations } from './relations.js';
import { addStyles, removeStyles } from './styles.js';

const FOLLOW_FOR = 1000;
const SETTLE_MARGIN = 50;
const BATCH = 10;

export function createReplies() {
  const controller = new AbortController();
  const { signal } = controller;
  const setup = createDesktopSetup(signal);
  const relations = createRelations({ setup, onChange: () => follow() });
  const lists = new Map();
  let scroller = null;
  let frame = 0;
  let followUntil = 0;

  const listOf = box => {
    const thread = mobileRepliesThread(box);
    if (!thread) return null;
    const known = lists.get(box);
    if (known?.thread === thread) return known;
    known?.remove();
    const list = createReplyList(box, thread, { onChange: () => follow() });
    lists.set(box, list);
    return list;
  };

  const updateBox = box => {
    const list = listOf(box);
    if (!list) return;
    const { items, cursor } = readMobileReplies(box);
    if (cursor) list.remember(cursor.token);
    if (!items.length || !list.firstCursor()) return;
    relations.ask(list.thread, list.firstCursor(), videoPageId());
    const parents = relations.parents(list.thread);
    if (!parents) return;
    const settling = performance.now() < followUntil - SETTLE_MARGIN;
    relations.find(list.thread, list.update(parents, scroller, settling));
  };

  const updateAll = () => {
    const boxes = findMobileReplyBoxes();
    for (const [box, list] of lists) {
      if (box.isConnected) continue;
      list.remove();
      lists.delete(box);
    }
    if (!boxes.length) return;
    addStyles();
    if (!setup.asked()) setup.get(videoPageId());
    for (const box of boxes) updateBox(box);
  };

  const run = () => {
    frame = 0;
    updateAll();
    if (performance.now() < followUntil) frame = requestAnimationFrame(run);
  };

  function follow() {
    followUntil = performance.now() + FOLLOW_FOR;
    frame ||= requestAnimationFrame(run);
  }

  window.addEventListener('click', event => {
    const pressed = videoPageId() && pressedMobileReplies(event);
    const list = pressed && listOf(pressed.box);
    if (!list) return;
    list.remember(pressed.cursor.token);
    if (!readMobileReplies(pressed.box).items.length) {
      relations.ask(list.thread, list.firstCursor(), videoPageId(), { retry: true });
    } else if (relations.parents(list.thread) && !list.searching()) {
      pressed.resize(BATCH);
      list.anchorToEnd();
    }
    follow();
  }, { capture: true, signal });

  const reset = () => {
    cancelAnimationFrame(frame);
    frame = 0;
    for (const list of lists.values()) list.remove();
    lists.clear();
    relations.clear();
    scroller = null;
  };

  return {
    reset,
    update({ comments, touched }) {
      scroller = comments?.scroller ?? null;
      if (!touched) return;
      follow();
      updateAll();
    },
    stop() {
      controller.abort();
      reset();
      removeStyles();
    },
  };
}
