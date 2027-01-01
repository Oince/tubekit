import { DESKTOP_BLANK_ADDRESS, DESKTOP_ORIGIN } from '../../../core/youtube.js';
import { MESSAGE_KEY, READY } from './constants.js';

const GIVE_UP = 10_000;

function askBlankPage(videoId, signal) {
  return new Promise(resolve => {
    const page = document.createElement('iframe');
    const own = new AbortController();
    const finish = setup => {
      clearTimeout(timer);
      own.abort();
      page.remove();
      resolve(setup);
    };
    const timer = setTimeout(finish, GIVE_UP, null);
    signal.addEventListener('abort', () => finish(null), { signal: own.signal });
    window.addEventListener('message', event => {
      if (event.origin !== DESKTOP_ORIGIN || event.source !== page.contentWindow) return;
      const message = event.data?.[MESSAGE_KEY];
      if (message === READY) page.contentWindow.postMessage({ [MESSAGE_KEY]: { videoId } }, DESKTOP_ORIGIN);
      else if (message) finish(typeof message.setup === 'string' ? message.setup : null);
    }, { signal: own.signal });
    page.hidden = true;
    page.src = DESKTOP_BLANK_ADDRESS;
    document.body.append(page);
  });
}

export function createDesktopSetup(signal) {
  let asked = null;
  return {
    asked: () => Boolean(asked),
    get(videoId) {
      asked ??= askBlankPage(videoId, signal);
      return asked;
    },
    forget() {
      asked = null;
    },
  };
}
