const LIST = null;

export function createGaps() {
  const handled = new Set();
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
      for (const id of comments) handled.add(id);
    },
    failed(token) {
      pending.delete(token);
      for (const [thread, last] of loaded) if (last === token) loaded.delete(thread);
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
      const tokens = new Set();
      for (const { id, thread } of comments) {
        const token = loaded.get(thread);
        if (!token || pending.has(token) || handled.has(id)) continue;
        tokens.add(token);
      }
      for (const [thread, token] of loaded) if (tokens.has(token)) loaded.delete(thread);
      return tokens;
    },
    settle(comments) {
      if (pending.size) return;
      loaded.delete(LIST);
      for (const { id } of comments) handled.add(id);
    },
    clear() {
      for (const state of [handled, pending, upcoming, loaded, outdated]) state.clear();
    },
  };
}
