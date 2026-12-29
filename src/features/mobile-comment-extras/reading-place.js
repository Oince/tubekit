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
