import { requestReplyParents } from '../../../core/youtube.js';

const MAX_PAGES = 4;

export function createRelations({ setup, onChange }) {
  const threads = new Map();
  let requests = new AbortController();

  const request = async (token, videoId, signal) => {
    for (const again of [false, true]) {
      if (again) setup.forget();
      const value = await setup.get(videoId);
      if (signal.aborted) return null;
      if (!value) continue;
      for (const loggedIn of [false, true]) {
        const answer = await requestReplyParents(token, value, { loggedIn, signal }).catch(() => null);
        if (answer || signal.aborted) return answer;
      }
    }
    return null;
  };

  const load = async (thread, token) => {
    const { signal } = requests;
    thread.busy = true;
    const answer = await request(token, thread.videoId, signal);
    if (signal.aborted) return;
    thread.busy = false;
    if (answer) {
      thread.parents ??= new Map();
      for (const [id, parent] of answer.parents) thread.parents.set(id, parent);
      thread.next = answer.next;
      thread.pages += 1;
    } else {
      thread.next = null;
      thread.failed = true;
    }
    onChange();
  };

  return {
    parents: id => threads.get(id)?.parents ?? null,
    ask(id, token, videoId, { retry = false } = {}) {
      const known = threads.get(id);
      if (known && (known.parents || known.busy || !retry)) return;
      const thread = { token, videoId, parents: null, next: null, busy: false, failed: false, pages: 0, unknown: new Set() };
      threads.set(id, thread);
      load(thread, token);
    },
    find(id, replies) {
      const thread = threads.get(id);
      if (!thread?.parents || thread.busy || thread.failed) return;
      const missing = replies.filter(reply => !thread.parents.has(reply));
      if (!missing.length) return;
      if (thread.next && thread.pages < MAX_PAGES) {
        load(thread, thread.next);
        return;
      }
      const fresh = missing.filter(reply => !thread.unknown.has(reply));
      if (!fresh.length) return;
      for (const reply of fresh) thread.unknown.add(reply);
      load(thread, thread.token);
    },
    clear() {
      requests.abort();
      requests = new AbortController();
      threads.clear();
    },
  };
}
