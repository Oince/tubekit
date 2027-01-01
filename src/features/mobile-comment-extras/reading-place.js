import { findMobileCommentItems } from '../../core/youtube.js';

const topOf = node => node.getBoundingClientRect().top;

function hold(scroller, wanted) {
  const view = scroller.getBoundingClientRect();
  const shows = node => {
    const { top, bottom, height } = node.getBoundingClientRect();
    return height > 0 && bottom > view.top && top < view.bottom;
  };
  const reading = wanted?.isConnected && shows(wanted) ? wanted : findMobileCommentItems()
    .filter(shows)
    .reduce((first, item) => (!first || topOf(item) < topOf(first) ? item : first), null);
  const before = reading && topOf(reading);
  const browserAnchor = scroller.style.overflowAnchor;
  scroller.style.overflowAnchor = 'none';
  return () => {
    const moved = reading?.getClientRects().length ? topOf(reading) - before : 0;
    if (moved) scroller.scrollTop += moved;
    scroller.style.overflowAnchor = browserAnchor;
  };
}

export function keepReadingPlace(scroller, change) {
  let release = null;
  change(() => {
    if (scroller.scrollTop) release ??= hold(scroller, null);
  });
  release?.();
}

export function holdPlace(scroller, wanted, change) {
  const release = scroller && hold(scroller, wanted);
  change();
  release?.();
}
