import { findMobileComments, mobileCommentsAnswer, reloadMobileComments } from '../../../core/youtube.js';
import { POPULAR } from './constants.js';
import { showLoading } from './styles.js';

const CHECK_INTERVAL = 100;
const GIVE_UP_AFTER = 100;
const STOP_WATCHING_AFTER = 600;

export function createSorter(tokens, request, onReload) {
  let current = request;
  let shown = POPULAR;
  let wanted = POPULAR;
  let requested = null;
  let previous = null;
  let loading = false;
  let timer = 0;

  const want = sort => {
    wanted = sort;
    current.token = tokens[sort];
  };

  const stopLoading = () => {
    loading = false;
    showLoading(false);
  };

  const arrived = () => {
    const answer = mobileCommentsAnswer();
    return answer !== null && answer !== previous;
  };

  const finish = () => {
    if (!loading) want(requested);
    shown = requested;
    requested = null;
    stopLoading();
    const comments = findMobileComments();
    if (comments) comments.scroller.scrollTop = 0;
    if (wanted !== shown) load();
  };

  const giveUp = () => {
    stopLoading();
    want(shown);
  };

  const watch = checks => {
    timer = setTimeout(() => {
      if (arrived()) {
        finish();
        return;
      }
      if (checks === GIVE_UP_AFTER) giveUp();
      if (checks < STOP_WATCHING_AFTER) watch(checks + 1);
    }, CHECK_INTERVAL);
  };

  function load() {
    requested = wanted;
    previous = mobileCommentsAnswer();
    loading = true;
    showLoading(true);
    reloadMobileComments(tokens[wanted]);
    onReload(tokens[wanted]);
    clearTimeout(timer);
    watch(1);
  }

  const closed = () => {
    clearTimeout(timer);
    stopLoading();
    requested = null;
    shown = wanted;
  };

  return {
    get selected() {
      return wanted;
    },
    pick(sort) {
      if (sort === wanted) return;
      want(sort);
      if (!loading) load();
    },
    use(next) {
      if (next === current) return;
      current = next;
      want(wanted);
    },
    closed,
    stop() {
      closed();
      want(POPULAR);
    },
  };
}
