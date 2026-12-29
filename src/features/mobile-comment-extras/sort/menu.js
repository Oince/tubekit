import { isDarkPage } from '../../../core/youtube.js';
import { PREFIX, SORTS } from './constants.js';

const GAP = 4;
const EDGE = 12;

export function openMenu(button, selected, { onPick, onClose }) {
  const controller = new AbortController();
  const root = document.createElement('div');
  root.className = `${PREFIX}-backdrop`;
  root.classList.toggle(`${PREFIX}-dark`, isDarkPage());
  const menu = document.createElement('div');
  menu.className = `${PREFIX}-menu`;
  menu.setAttribute('role', 'menu');
  for (const { id, label, description } of SORTS) {
    const item = document.createElement('button');
    item.type = 'button';
    item.setAttribute('role', 'menuitemradio');
    item.setAttribute('aria-checked', String(id === selected));
    const name = document.createElement('span');
    name.textContent = label;
    const detail = document.createElement('small');
    detail.textContent = description;
    item.append(name, detail);
    item.addEventListener('click', () => {
      onClose();
      onPick(id);
    });
    menu.append(item);
  }
  root.append(menu);
  root.addEventListener('click', event => {
    if (event.target === root) onClose();
  });
  window.addEventListener('resize', onClose, { signal: controller.signal });
  document.body.append(root);
  const { left, bottom } = button.getBoundingClientRect();
  menu.style.top = `${bottom + GAP}px`;
  menu.style.left = `${Math.max(EDGE, Math.min(left, window.innerWidth - menu.offsetWidth - EDGE))}px`;
  button.setAttribute('aria-expanded', 'true');
  return () => {
    controller.abort();
    button.setAttribute('aria-expanded', 'false');
    root.remove();
  };
}
