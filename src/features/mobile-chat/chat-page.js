import { findChatCloseHolder, isChatClose, isChatHeader, isChatReplayPage, MOBILE_ORIGIN, reportTimeToChat } from '../../core/youtube.js';
import { closeIcon } from './close-icon.js';
import { CLOSE, MESSAGE_KEY, PREFIX, READY } from './constants.js';
import { watchDrag } from './drag-source.js';

const CLOSE_ID = `${PREFIX}-close`;
const JUMP_SECONDS = 3;
const REWIND_SECONDS = 1;

function createCloseButton() {
  const button = document.createElement('button');
  button.id = CLOSE_ID;
  button.type = 'button';
  button.setAttribute('aria-label', '닫기');
  button.style.cssText = 'display:flex;align-items:center;justify-content:center;width:40px;height:40px;padding:8px;border:0;background:none;color:inherit;cursor:pointer';
  button.append(closeIcon());
  return button;
}

export function startInChat() {
  const controller = new AbortController();
  const { signal } = controller;
  const replay = isChatReplayPage();
  let observer = null;
  let ready = false;
  let time = null;
  let reported = null;

  const tell = message => window.parent.postMessage({ [MESSAGE_KEY]: message }, MOBILE_ORIGIN);

  const reportTime = () => {
    if (!replay || !ready || time === null) return;
    if (reported === null || Math.abs(time - reported) > JUMP_SECONDS) reportTimeToChat(time + REWIND_SECONDS);
    reportTimeToChat(time);
    reported = time;
  };

  const prepareClose = () => {
    const holder = findChatCloseHolder();
    if (!holder) return;
    if (!replay && !holder.querySelector('button')) holder.append(createCloseButton());
    if (ready || !holder.querySelector('button')) return;
    ready = true;
    tell(READY);
    reportTime();
  };

  const connect = () => {
    observer = new MutationObserver(prepareClose);
    observer.observe(document, { childList: true, subtree: true });
    document.addEventListener('click', event => {
      if (isChatClose(event.target)) tell(CLOSE);
    }, { capture: true, signal });
    watchDrag(document, { accepts: isChatHeader, tell: drag => tell({ drag }), signal });
    prepareClose();
  };

  window.addEventListener('message', event => {
    if (event.origin !== MOBILE_ORIGIN || event.source !== window.parent) return;
    const message = event.data?.[MESSAGE_KEY];
    if (!message) return;
    if (Number.isFinite(message.time)) time = message.time;
    if (!observer) connect();
    else reportTime();
  }, { signal });

  return () => {
    controller.abort();
    observer?.disconnect();
    document.getElementById(CLOSE_ID)?.remove();
  };
}
