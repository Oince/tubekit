import { byCommentTime, mobileCommentId, pressMobileReplies, readMobileReplies } from '../../../core/youtube.js';
import { holdPlace } from '../reading-place.js';
import { ancestors, arrange, repliesUnder } from './arrange.js';
import { PREFIX, STEP } from './constants.js';
import { drawLines, eraseLines } from './lines.js';

const LIST_CLASS = `${PREFIX}-list`;
const HIDDEN_CLASS = `${PREFIX}-hidden`;
const BATCH = 10;
const SEARCH_BATCH = 200;
const MAX_SEARCHES = 3;
const GIVE_UP = 10_000;
const NEXT_SEARCH_DELAY = 100;
const REST = null;
const AT_END = '100000';

const isVisible = node => node.getClientRects().length > 0;

function lowest(nodes) {
  const top = node => node.getBoundingClientRect().top;
  return nodes.filter(isVisible).reduce((low, node) => (!low || top(node) > top(low) ? node : low), null);
}

export function createReplyList(box, thread, { onChange }) {
  const seen = new Set();
  const held = new Set();
  const buttons = new Map();
  let first = null;
  let parents = null;
  let search = null;
  let anchor = null;
  let drawn = '';

  const stopSearch = () => {
    clearTimeout(search?.timer);
    clearTimeout(search?.next);
    search = null;
  };

  const endSearch = () => {
    stopSearch();
    onChange();
  };

  const release = ids => {
    const next = ids.filter(id => held.has(id)).slice(0, BATCH);
    for (const id of next) held.delete(id);
    return next.length > 0;
  };

  const askSearchBatch = () => {
    search.tries += 1;
    if (search.tries > MAX_SEARCHES || !pressMobileReplies(box, SEARCH_BATCH)) endSearch();
  };

  const openConversation = root => {
    if (search) return;
    if (release(repliesUnder(parents, root))) {
      onChange();
      return;
    }
    search = { root, tries: 0, next: 0, timer: setTimeout(endSearch, GIVE_UP) };
    onChange();
    askSearchBatch();
  };

  const anchorToEnd = () => {
    anchor = lowest(readMobileReplies(box).items);
  };

  const openRest = () => {
    anchorToEnd();
    release([...held].sort(byCommentTime));
    onChange();
  };

  const buttonFor = id => {
    let holder = buttons.get(id);
    if (!holder) {
      holder = document.createElement('div');
      holder.className = `${PREFIX}-more`;
      const button = document.createElement('button');
      button.type = 'button';
      button.addEventListener('click', event => {
        event.stopPropagation();
        if (id === REST) openRest();
        else openConversation(id);
      });
      holder.append(button);
      buttons.set(id, holder);
    }
    const label = search && search.root === id ? '불러오는 중...' : '답글 더보기';
    if (holder.firstChild.textContent !== label) holder.firstChild.textContent = label;
    if (holder.parentNode !== box) box.append(holder);
    return holder;
  };

  const takeNew = present => {
    const fresh = [...present.keys()].filter(id => !seen.has(id));
    for (const id of fresh) seen.add(id);
    if (!search || !fresh.length) return;
    for (const id of fresh) held.add(id);
    if (release(repliesUnder(parents, search.root))) endSearch();
    else search.next = setTimeout(askSearchBatch, NEXT_SEARCH_DELAY);
  };

  const draw = (present, more) => {
    const newest = [...present.keys()].sort(byCommentTime).at(-1);
    const waits = id => held.has(id) || Boolean(more) && !present.has(id) && byCommentTime(newest, id) < 0;
    const unfinished = new Set([...parents.keys()].filter(waits).flatMap(id => ancestors(parents, id)));
    const plan = arrange({
      shown: [...present.keys()].filter(id => !held.has(id)),
      parents,
      hasMore: id => unfinished.has(id),
      hasRest: !search && (held.size > 0 || Boolean(more)),
    });
    const nodeFor = ({ kind, id }) => {
      if (kind === 'reply') return present.get(id);
      return id === REST && !held.size ? more : buttonFor(id);
    };
    const spots = plan.map(spot => ({ ...spot, node: nodeFor(spot) }));
    const used = new Set(spots.map(({ node }) => node));
    for (const [id, holder] of buttons) {
      if (used.has(holder)) continue;
      holder.remove();
      buttons.delete(id);
    }
    box.classList.add(LIST_CLASS);
    for (const [id, item] of present) item.classList.toggle(HIDDEN_CLASS, held.has(id));
    if (more) {
      more.classList.toggle(HIDDEN_CLASS, Boolean(search) || held.size > 0);
      more.style.order = AT_END;
    }
    for (const [index, { node, depth }] of spots.entries()) {
      node.style.order = String(index + 1);
      node.style.marginLeft = `${depth * STEP}px`;
    }
    drawLines(spots);
  };

  return {
    thread,
    firstCursor: () => first,
    remember(cursor) {
      first ??= cursor;
    },
    pressed(resize) {
      if (search) return;
      resize(BATCH);
      anchorToEnd();
    },
    update({ items, more }, nextParents, scroller, settling) {
      parents = nextParents;
      const present = new Map();
      for (const item of items) {
        const id = mobileCommentId(item);
        if (id) present.set(id, item);
        else {
          item.classList.toggle(HIDDEN_CLASS, settling);
          item.style.order = AT_END;
        }
      }
      if (!present.size || settling && present.size < items.length) return [];
      takeNew(present);
      const state = [[...present.keys()], [...held], parents.size, search?.root, Boolean(more)].join('|');
      if (state !== drawn) {
        drawn = state;
        holdPlace(scroller, anchor, () => draw(present, more));
        anchor = null;
      }
      return [...present.keys()];
    },
    remove() {
      stopSearch();
      for (const holder of buttons.values()) holder.remove();
      buttons.clear();
      box.classList.remove(LIST_CLASS);
      const { items, more } = readMobileReplies(box);
      for (const node of more ? [...items, more] : items) {
        eraseLines(node);
        node.classList.remove(HIDDEN_CLASS);
        node.style.order = '';
        node.style.marginLeft = '';
      }
    },
  };
}
