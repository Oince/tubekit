import { keepsReadingPlace } from '../../core/youtube.js';

export function keepReadingPlace(scroller, findItems, change) {
  if (!scroller.scrollTop || keepsReadingPlace()) {
    change();
    return;
  }
  const top = scroller.getBoundingClientRect().top;
  const reading = findItems().find(item => item.getBoundingClientRect().bottom > top);
  const before = reading?.getBoundingClientRect().top;
  change();
  if (!reading) return;
  const moved = reading.getBoundingClientRect().top - before;
  if (moved) scroller.scrollTop += moved;
}
