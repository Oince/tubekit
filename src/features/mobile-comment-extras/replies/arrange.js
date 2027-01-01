import { byCommentTime } from '../../../core/youtube.js';
import { DEEPEST } from './constants.js';

export function ancestors(parents, id) {
  const line = [];
  for (let at = parents.get(id) ?? null; at && !line.includes(at); at = parents.get(at) ?? null) line.unshift(at);
  return line;
}

export function repliesUnder(parents, root) {
  return [...parents.keys()].filter(id => ancestors(parents, id).includes(root)).sort(byCommentTime);
}

export function arrange({ shown, parents, hasMore, hasRest }) {
  const visible = new Set(shown);
  const groups = new Map();
  for (const id of [...shown].sort(byCommentTime)) {
    const line = ancestors(parents, id).filter(at => visible.has(at));
    const parent = line[DEEPEST - 1] ?? line.at(-1) ?? null;
    groups.set(parent, [...groups.get(parent) ?? [], id]);
  }
  const spots = [];
  const visit = (parent, depth, lines) => {
    const entries = (groups.get(parent) ?? []).map(id => ({ kind: 'reply', id }));
    if (parent ? hasMore(parent) : hasRest) entries.push({ kind: 'more', id: parent });
    for (const [index, entry] of entries.entries()) {
      const last = index === entries.length - 1;
      spots.push({ ...entry, depth, last, lines });
      if (entry.kind === 'reply' && depth < DEEPEST) visit(entry.id, depth + 1, [...lines, !last]);
    }
  };
  visit(null, 0, []);
  return spots;
}
