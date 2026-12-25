import { findMobileVideoInfo, findPlayer, isDarkPage, isLiveContent, isMobileSite, isVideoPage, playerFollowsVideo, requestChat, urlVideoId } from '../../core/youtube.js';
import { startInChat } from './chat-page.js';
import { PREFIX } from './constants.js';
import { openPanel } from './panel.js';
import { addStyles, removeStyles } from './styles.js';

const RETRY_DELAY = 5000;
const MAX_REQUESTS = 3;

function start() {
  if (!isMobileSite()) return () => {};
  const controller = new AbortController();
  const { signal } = controller;
  let videoId = null;
  let chat = null;
  let waiting = false;
  let requests = 0;
  let request = null;
  let timer = 0;
  let button = null;
  let closePanel = null;
  let observing = false;

  const close = () => {
    closePanel?.();
    closePanel = null;
  };

  const reset = () => {
    close();
    request?.abort();
    request = null;
    clearTimeout(timer);
    button?.remove();
    button = null;
    chat = null;
    requests = 0;
  };

  const placeButton = () => {
    const info = findMobileVideoInfo();
    if (!info) return;
    if (!button) {
      addStyles();
      button = document.createElement('button');
      button.type = 'button';
      button.className = `${PREFIX}-open`;
      button.textContent = chat.replay ? '채팅 다시보기' : '실시간 채팅';
      button.addEventListener('click', () => {
        if (!closePanel) closePanel = openPanel(chat, button.textContent, close);
      });
    }
    button.classList.toggle(`${PREFIX}-dark`, isDarkPage());
    if (info.nextElementSibling !== button) info.after(button);
  };

  const askForChat = async () => {
    waiting = false;
    requests += 1;
    const own = new AbortController();
    request = own;
    try {
      const found = await requestChat(videoId, own.signal);
      if (own.signal.aborted) return;
      chat = found;
      check();
    } catch {
      if (own.signal.aborted || requests >= MAX_REQUESTS) return;
      timer = setTimeout(askForChat, RETRY_DELAY);
    }
  };

  const observer = new MutationObserver(() => check());

  const observeWhileNeeded = () => {
    const needed = waiting || Boolean(chat);
    if (needed === observing) return;
    observing = needed;
    if (needed) observer.observe(document, { childList: true, subtree: true });
    else observer.disconnect();
  };

  function check() {
    const next = isVideoPage() ? urlVideoId() : null;
    if (next !== videoId) {
      reset();
      videoId = next;
      waiting = Boolean(next);
    }
    if (waiting) {
      const player = findPlayer();
      const live = playerFollowsVideo(player, videoId) ? isLiveContent(player) : null;
      if (live) askForChat();
      else if (live === false) waiting = false;
    }
    if (chat) placeButton();
    observeWhileNeeded();
  }

  for (const type of ['state-navigatestart', 'state-navigateend', 'popstate']) {
    window.addEventListener(type, check, { signal });
  }
  for (const type of ['loadstart', 'loadedmetadata', 'playing']) {
    document.addEventListener(type, check, { capture: true, signal });
  }
  check();

  return () => {
    controller.abort();
    observer.disconnect();
    reset();
    removeStyles();
  };
}

export default { id: 'mobile-chat', start, startInChat };
