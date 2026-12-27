export function watchDrag(target, { accepts = () => true, tell, signal }) {
  let drag = null;

  const find = event => [...event.changedTouches].find(touch => touch.identifier === drag?.id);

  const finish = canceled => {
    if (drag.moved) tell({ phase: canceled ? 'cancel' : 'end', distance: drag.distance });
    drag = null;
  };

  target.addEventListener('touchstart', event => {
    if (drag || event.touches.length > 1 || !accepts(event.target)) return;
    const [touch] = event.changedTouches;
    drag = { id: touch.identifier, startY: touch.screenY, distance: 0, moved: false };
  }, { passive: true, signal });

  target.addEventListener('touchmove', event => {
    if (!drag) return;
    event.preventDefault();
    const touch = find(event);
    if (!touch) return;
    drag.distance = touch.screenY - drag.startY;
    tell({ phase: drag.moved ? 'move' : 'start', distance: drag.distance });
    drag.moved = true;
  }, { passive: false, signal });

  target.addEventListener('touchend', event => {
    if (find(event)) finish(false);
  }, { signal });

  target.addEventListener('touchcancel', event => {
    if (find(event)) finish(true);
  }, { signal });
}
