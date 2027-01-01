import { MOBILE_ORIGIN, readDesktopSetup } from '../../../core/youtube.js';
import { MESSAGE_KEY, READY } from './constants.js';

export function startInBlankPage() {
  const controller = new AbortController();
  const { signal } = controller;
  const tell = message => window.parent.postMessage({ [MESSAGE_KEY]: message }, MOBILE_ORIGIN);

  window.addEventListener('message', async event => {
    if (event.origin !== MOBILE_ORIGIN || event.source !== window.parent) return;
    const videoId = event.data?.[MESSAGE_KEY]?.videoId;
    if (!videoId) return;
    const setup = await readDesktopSetup(videoId, signal).catch(() => null);
    if (!signal.aborted) tell({ setup });
  }, { signal });
  tell(READY);

  return () => controller.abort();
}
