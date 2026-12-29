import { findMobileComments, isInMobileComments, videoPageId } from '../../core/youtube.js';

const NAVIGATION_EVENTS = ['state-navigatestart', 'state-navigateend', 'popstate'];

export function watchComments(parts) {
  const controller = new AbortController();
  const { signal } = controller;
  let videoId = null;
  let panel = null;

  const tell = (act) => {
    for (const part of parts) {
      try {
        act(part);
      } catch (error) {
        console.error(error);
      }
    }
  };

  const observer = new MutationObserver(records => check(records));

  const changeVideo = (next) => {
    videoId = next;
    panel = null;
    tell(part => part.reset());
    if (videoId) observer.observe(document, { childList: true, subtree: true });
    else observer.disconnect();
  };

  function check(records = []) {
    const next = videoPageId();
    if (next !== videoId) changeVideo(next);
    if (!videoId) return;
    const comments = findMobileComments();
    const opened = Boolean(comments) && comments.panel !== panel;
    panel = comments?.panel ?? null;
    const touched = opened || Boolean(panel) && records.some(record => isInMobileComments(record.target));
    tell(part => part.update({ videoId, comments, touched }));
  }

  for (const type of NAVIGATION_EVENTS) window.addEventListener(type, () => check(), { signal });
  window.navigation?.addEventListener('currententrychange', () => check(), { signal });
  check();

  return () => {
    controller.abort();
    observer.disconnect();
    tell(part => part.stop());
  };
}
