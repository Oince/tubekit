import { DEEPEST } from './constants.js';

export const byTime = (a, b) => (a < b ? -1 : 1);

function ancestors(parents, id) {
  const line = [];
  for (let at = parents.get(id) ?? null; at && !line.includes(at); at = parents.get(at) ?? null) line.unshift(at);
  return line;
}

export function repliesUnder(parents, root) {
  return [...parents.keys()].filter(id => ancestors(parents, id).includes(root)).sort(byTime);
}

export function arrange({ shown, parents, hasMore, hasRest }) {
  const visible = new Set(shown);
  const groups = new Map();
  for (const id of [...shown].sort(byTime)) {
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
      const spot = { ...entry, depth, last, lines, parent: false };
      spots.push(spot);
      if (entry.kind === 'more' || depth === DEEPEST) continue;
      const before = spots.length;
      visit(entry.id, depth + 1, [...lines, !last]);
      spot.parent = spots.length > before;
    }
  };
  visit(null, 0, []);
  return spots;
}
