import { isMobileSite } from '../../core/youtube.js';

function hideSignal(event) {
  event.stopImmediatePropagation();
}

function start() {
  if (!isMobileSite()) return () => {};
  const controller = new AbortController();
  const original = Object.getOwnPropertyDescriptor(Document.prototype, 'visibilityState');
  Object.defineProperty(Document.prototype, 'visibilityState', { ...original, get: () => 'visible' });
  window.addEventListener('webkitpresentationmodechanged', hideSignal, { capture: true, signal: controller.signal });
  return () => {
    controller.abort();
    Object.defineProperty(Document.prototype, 'visibilityState', original);
  };
}

export default { id: 'background-play', start };
