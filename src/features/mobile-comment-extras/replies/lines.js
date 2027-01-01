import { findMobileCommentIcon } from '../../../core/youtube.js';
import { PREFIX, STEP } from './constants.js';

const LINES_CLASS = `${PREFIX}-lines`;
const ICON_SIZE = 26;
const ICON_CENTER = ICON_SIZE / 2;
const COMMENT_LINE = -26;
const BUTTON_CENTER = 18;
const GAP = 2;

const column = (level, depth) => (level ? (level - 1) * STEP + ICON_CENTER : COMMENT_LINE) - depth * STEP;

function iconTop(node) {
  const icon = findMobileCommentIcon(node)?.getBoundingClientRect();
  return icon?.height ? icon.top - node.getBoundingClientRect().top : BUTTON_CENTER - ICON_CENTER;
}

export function eraseLines(node) {
  node.querySelector(`:scope > .${LINES_CLASS}`)?.remove();
}

function drawLine(group, style) {
  const line = document.createElement('span');
  Object.assign(line.style, style);
  group.append(line);
}

export function drawLines(spots) {
  const tops = spots.map(({ node }) => iconTop(node));
  for (const [index, { node, depth, last, lines }] of spots.entries()) {
    eraseLines(node);
    const group = document.createElement('span');
    group.className = LINES_CLASS;
    const down = (left, top = 0) => drawLine(group, { left: `${left}px`, top: `${top}px`, bottom: '0px', borderLeftWidth: '1.5px' });
    for (const [level, goesOn] of lines.entries()) if (goesOn) down(column(level, depth));
    const left = column(depth, depth);
    drawLine(group, {
      left: `${left}px`,
      top: '0px',
      width: `${-left - GAP}px`,
      height: `${tops[index] + ICON_CENTER}px`,
      borderLeftWidth: '1.5px',
      borderBottomWidth: '1.5px',
      borderBottomLeftRadius: '10px',
    });
    if (!last) down(left);
    if (spots[index + 1]?.depth > depth) down(ICON_CENTER, tops[index] + ICON_SIZE + GAP);
    node.append(group);
  }
}
