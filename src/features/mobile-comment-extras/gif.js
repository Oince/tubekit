import { PREFIX } from './constants.js';

const HEIGHT = 128;
const MAX_WIDTH = 228;

function sizeOf(ratio) {
  const width = Math.min(HEIGHT * ratio, MAX_WIDTH);
  return { width: Math.round(width), height: Math.round(width / ratio) };
}

export function createGif(gif) {
  const { width, height } = sizeOf(gif.ratio);
  const image = document.createElement('img');
  image.className = `${PREFIX}-gif`;
  image.alt = gif.label;
  image.width = width;
  image.height = height;
  image.loading = 'lazy';
  image.decoding = 'async';
  image.addEventListener('error', () => {
    gif.broken = true;
    image.remove();
  });
  image.src = gif.url;
  return {
    place({ gifNotice }) {
      if (!gif.broken && image.previousSibling !== gifNotice) gifNotice.after(image);
    },
    replacedBy(next) {
      return Boolean(gif.broken) && next !== gif;
    },
    remove() {
      image.remove();
    },
  };
}
