import { isMobileSite } from '../../core/youtube.js';
import { createAttachments } from './attachments.js';
import { startInBlankPage } from './replies/blank-page.js';
import { createReplies } from './replies/index.js';
import { createSort } from './sort/index.js';
import { watchComments } from './watcher.js';

function start() {
  if (!isMobileSite()) return () => {};
  const attachments = createAttachments();
  const sort = createSort({ onReload: attachments.reload });
  return watchComments([sort, attachments, createReplies()]);
}

export default { id: 'mobile-comment-extras', start, startInBlankPage };
