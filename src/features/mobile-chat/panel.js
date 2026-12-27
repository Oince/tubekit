import { chatAddress, currentVideoId, DESKTOP_ORIGIN, findPlayer, isAdShowing, isDarkPage, mobilePlayerBottom, playbackTime, playerFollowsVideo, playerOfMediaEvent } from '../../core/youtube.js';
import { closeIcon } from './close-icon.js';
import { CLOSE, MESSAGE_KEY, PREFIX, READY } from './constants.js';
import { watchDrag } from './drag-source.js';
import { dragToClose } from './drag-to-close.js';

const CONNECT_INTERVAL = 500;
const MAX_PLAYER_SHARE = 0.7;
const MIN_KEYBOARD_HEIGHT = 120;

export function openPanel(chat, title, onClose) {
  const pageTop = window.scrollY;
  const restorePage = () => {
    if (window.scrollY !== pageTop) window.scrollTo(0, pageTop);
  };
  const dismiss = () => {
    restorePage();
    onClose();
  };
  const controller = new AbortController();
  const { signal } = controller;
  let timer = 0;

  const root = document.createElement('div');
  root.className = `${PREFIX}-panel`;
  const dark = isDarkPage();
  root.classList.toggle(`${PREFIX}-dark`, dark);
  const playerBottom = mobilePlayerBottom();
  if (playerBottom > 0 && playerBottom < window.innerHeight * MAX_PLAYER_SHARE) {
    root.style.setProperty(`--${PREFIX}-top`, `${playerBottom}px`);
  }

  const frame = document.createElement('iframe');
  frame.title = title;
  frame.src = chatAddress(chat, dark);

  const close = document.createElement('button');
  close.type = 'button';
  close.setAttribute('aria-label', '닫기');
  close.append(closeIcon());
  close.addEventListener('click', dismiss);
  const handle = document.createElement('div');
  handle.className = `${PREFIX}-handle`;
  root.append(handle, frame, close);

  const sendTime = () => {
    const player = findPlayer();
    const videoId = currentVideoId(player);
    const known = !isAdShowing(player) && playerFollowsVideo(player, videoId);
    frame.contentWindow?.postMessage({ [MESSAGE_KEY]: { time: known ? playbackTime(player) : null } }, DESKTOP_ORIGIN);
  };

  const connect = () => {
    sendTime();
    timer = setTimeout(connect, CONNECT_INTERVAL);
  };

  window.addEventListener('message', event => {
    if (event.origin !== DESKTOP_ORIGIN || event.source !== frame.contentWindow) return;
    const message = event.data?.[MESSAGE_KEY];
    if (message === CLOSE) dismiss();
    if (message?.drag) drag.follow(message.drag);
    if (message !== READY) return;
    clearTimeout(timer);
    root.classList.add(`${PREFIX}-ready`);
    sendTime();
  }, { signal });
  for (const type of ['timeupdate', 'seeking']) {
    document.addEventListener(type, event => {
      if (playerOfMediaEvent(event)) sendTime();
    }, { capture: true, signal });
  }
  frame.addEventListener('load', () => {
    clearTimeout(timer);
    if (root.classList.contains(`${PREFIX}-ready`)) sendTime();
    else connect();
  }, { signal });

  const viewport = window.visualViewport;
  let typing = false;
  viewport?.addEventListener('resize', () => {
    const wasTyping = typing;
    typing = document.documentElement.clientHeight - viewport.height * viewport.scale > MIN_KEYBOARD_HEIGHT;
    if (wasTyping && !typing) restorePage();
  }, { signal });

  const drag = dragToClose(root, {
    canStart: () => {
      if (typing) frame.blur();
      return !typing;
    },
    onClose: dismiss,
  });
  watchDrag(handle, { tell: drag.follow, signal });

  document.body.append(root);
  return () => {
    controller.abort();
    drag.stop();
    clearTimeout(timer);
    root.remove();
  };
}
