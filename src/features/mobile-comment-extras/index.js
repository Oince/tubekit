import { isMobileSite } from '../../core/youtube.js';
import { startAttachments } from './attachments.js';
import { startSort } from './sort/index.js';

function start() {
  if (!isMobileSite()) return () => {};
  const attachments = startAttachments();
  const stopSort = startSort({ onReload: attachments.request });
  return () => {
    stopSort();
    attachments.stop();
  };
}

export default { id: 'mobile-comment-extras', start };
