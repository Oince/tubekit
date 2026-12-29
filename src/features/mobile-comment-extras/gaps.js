const LIST = null;

export function createGaps() {
  const answered = new Set();
  const pending = new Set();
  const upcoming = new Map();
  const loaded = new Map();
  const outdated = new Set();

  return {
    sent(token) {
      pending.add(token);
    },
    received(token, comments) {
      pending.delete(token);
      for (const id of comments) answered.add(id);
    },
    follow(cursors) {
      const shown = new Set(cursors.map(cursor => cursor.token));
      for (const [token, thread] of upcoming) {
        if (shown.has(token)) continue;
        upcoming.delete(token);
        if (!outdated.delete(token)) loaded.set(thread, token);
      }
      for (const { token, thread } of cursors) upcoming.set(token, thread);
    },
    loading(token, thread) {
      loaded.set(thread, token);
    },
    reloading(token) {
      for (const [old, thread] of upcoming) if (thread === LIST) outdated.add(old);
      loaded.set(LIST, token);
    },
    take(comments) {
      const threads = new Set(comments.filter(comment => !answered.has(comment.id)).map(comment => comment.thread));
      const tokens = [...threads].map(thread => loaded.get(thread)).filter(token => token && !pending.has(token));
      for (const [thread, token] of loaded) if (tokens.includes(token)) loaded.delete(thread);
      return tokens;
    },
    settle() {
      if (!pending.has(loaded.get(LIST))) loaded.delete(LIST);
    },
    clear() {
      for (const state of [answered, pending, upcoming, loaded, outdated]) state.clear();
    },
  };
}
