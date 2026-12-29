import { findMobileCommentsRequest, isDarkPage, mobileCommentsLoaded, newestCommentsToken } from '../../../core/youtube.js';
import { NEWEST, POPULAR, PREFIX } from './constants.js';
import { openMenu } from './menu.js';
import { sortIcon } from './icon.js';
import { createSorter } from './sorter.js';
import { addStyles, removeStyles } from './styles.js';

export function createSort({ onReload }) {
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

  const followRequest = (videoId) => {
    const request = findMobileCommentsRequest(videoId);
    if (!request) return;
    if (sorter) {
      sorter.use(request);
      return;
    }
    const newest = newestCommentsToken(request.token);
    if (newest) sorter = createSorter({ [POPULAR]: request.token, [NEWEST]: newest }, request, onReload);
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

  const followPanel = (comments) => {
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

  return {
    reset,
    update({ videoId, comments }) {
      followRequest(videoId);
      followPanel(comments);
    },
    stop() {
      reset();
      removeStyles();
    },
  };
}
