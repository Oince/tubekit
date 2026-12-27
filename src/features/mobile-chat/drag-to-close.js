import { PREFIX, SETTLE_TIME } from './constants.js';

const DRAGGING = `${PREFIX}-dragging`;
const SETTLING = `${PREFIX}-settling`;
const CLOSE_DISTANCE = 100;

export function dragToClose(root, { canStart, onClose }) {
  let dragging = false;
  let timer = 0;

  const moveTo = offset => {
    root.style.transform = `translateY(${offset}px)`;
  };

  const settle = (offset, done) => {
    root.classList.add(SETTLING);
    moveTo(offset);
    timer = setTimeout(done, SETTLE_TIME);
  };

  const rest = () => {
    root.classList.remove(DRAGGING, SETTLING);
    root.style.transform = '';
  };

  return {
    follow({ phase, distance }) {
      if (!Number.isFinite(distance)) return;
      if (phase === 'start') dragging = !root.classList.contains(SETTLING) && canStart();
      if (!dragging) return;
      const offset = Math.max(0, distance);
      if (phase === 'start' || phase === 'move') {
        if (offset > 0) root.classList.add(DRAGGING);
        moveTo(offset);
        return;
      }
      dragging = false;
      if (phase === 'end' && offset >= CLOSE_DISTANCE) settle(root.offsetHeight, onClose);
      else if (offset > 0) settle(0, rest);
      else rest();
    },
    stop: () => clearTimeout(timer),
  };
}
