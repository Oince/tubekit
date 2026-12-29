import { isMobileSite } from '../../core/youtube.js';
import { createAttachments } from './attachments.js';
import { createSort } from './sort/index.js';
import { watchComments } from './watcher.js';

function start() {
  if (!isMobileSite()) return () => {};
  const attachments = createAttachments();
  const sort = createSort({ onReload: attachments.request });
  return watchComments([sort, attachments]);
}

export default { id: 'mobile-comment-extras', start };
