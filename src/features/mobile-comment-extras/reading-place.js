import { findMobileCommentItems } from '../../core/youtube.js';

function browserKeepsPlace() {
  return typeof CSS !== 'undefined' && CSS.supports('overflow-anchor', 'auto');
}

export function keepReadingPlace(scroller, items, change) {
  let held = false;
  let reading = null;
  let before = 0;

  const topOf = item => item.getBoundingClientRect().top;

  change(() => {
    if (held) return;
    held = true;
    if (browserKeepsPlace() || !scroller.scrollTop) return;
    const top = topOf(scroller);
    reading = items.find(item => item.getBoundingClientRect().bottom > top);
    if (reading) before = topOf(reading);
  });

  if (!reading) return;
  const moved = topOf(reading) - before;
  if (moved) scroller.scrollTop += moved;
}

export function holdPlace(scroller, wanted, change) {
  if (!scroller) {
    change();
    return;
  }
  const view = scroller.getBoundingClientRect();
  const shows = node => {
    const { top, bottom, height } = node.getBoundingClientRect();
    return height > 0 && bottom > view.top && top < view.bottom;
  };
  const topOf = node => node.getBoundingClientRect().top;
  const reading = wanted?.isConnected && shows(wanted) ? wanted : findMobileCommentItems()
    .filter(shows)
    .reduce((first, item) => (!first || topOf(item) < topOf(first) ? item : first), null);
  const before = reading && topOf(reading);
  const browserAnchor = scroller.style.overflowAnchor;
  scroller.style.overflowAnchor = 'none';
  change();
  const moved = reading?.getClientRects().length ? topOf(reading) - before : 0;
  if (moved) scroller.scrollTop += moved;
  scroller.style.overflowAnchor = browserAnchor;
}
