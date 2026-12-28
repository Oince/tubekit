import { findMobileComments, findMobileCommentsRequest, isDarkPage, isMobileSite, isVideoPage, mobileCommentsLoaded, newestCommentsToken, urlVideoId } from '../../core/youtube.js';
import { NEWEST, POPULAR, PREFIX } from './constants.js';
import { openMenu } from './menu.js';
import { sortIcon } from './sort-icon.js';
import { createSorter } from './sorter.js';
import { addStyles, removeStyles } from './styles.js';

function start() {
  if (!isMobileSite()) return () => {};
  const controller = new AbortController();
  const { signal } = controller;
  let videoId = null;
  let sorter = null;
  let openPanel = null;
  let button = null;
  let closeMenu = null;

  const dismissMenu = () => {
    closeMenu?.();
    closeMenu = null;
  };

  const leavePanel = () => {
    dismissMenu();
    button?.remove();
    button = null;
    openPanel = null;
    sorter?.closed();
  };

  const reset = () => {
    leavePanel();
    sorter?.stop();
    sorter = null;
  };

  const followRequest = () => {
    const request = findMobileCommentsRequest(videoId);
    if (!request) return;
    if (sorter) {
      sorter.use(request);
      return;
    }
    const newest = newestCommentsToken(request.token);
    if (newest) sorter = createSorter({ [POPULAR]: request.token, [NEWEST]: newest }, request);
  };

  const createButton = () => {
    addStyles();
    button = document.createElement('button');
    button.type = 'button';
    button.className = `${PREFIX}-open`;
    button.setAttribute('aria-haspopup', 'menu');
    button.setAttribute('aria-expanded', 'false');
    button.append(sortIcon(), '정렬 기준');
    button.addEventListener('click', () => {
      if (closeMenu) dismissMenu();
      else closeMenu = openMenu(button, sorter.selected, { onPick: sorter.pick, onClose: dismissMenu });
    });
  };

  const followPanel = () => {
    const comments = findMobileComments();
    if (openPanel && comments?.panel !== openPanel) leavePanel();
    if (!comments || !sorter) return;
    if (!openPanel) {
      if (!mobileCommentsLoaded()) return;
      openPanel = comments.panel;
      createButton();
    }
    button.classList.toggle(`${PREFIX}-dark`, isDarkPage());
    if (button.parentNode !== comments.title) comments.title.append(button);
  };

  const observer = new MutationObserver(() => check());

  function check() {
    const next = isVideoPage() ? urlVideoId() : null;
    if (next !== videoId) {
      reset();
      videoId = next;
      if (next) observer.observe(document, { childList: true, subtree: true });
      else observer.disconnect();
    }
    if (!videoId) return;
    followRequest();
    followPanel();
  }

  for (const type of ['state-navigatestart', 'state-navigateend', 'popstate']) {
    window.addEventListener(type, check, { signal });
  }
  window.navigation?.addEventListener('currententrychange', check, { signal });
  check();

  return () => {
    controller.abort();
    observer.disconnect();
    reset();
    removeStyles();
  };
}

export default { id: 'mobile-comment-sort', start };
