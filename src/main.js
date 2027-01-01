import { isChatPage, isDesktopBlankPage } from './core/youtube.js';
import features from './features/index.js';

function inFrame() {
  try {
    return window.top !== window;
  } catch {
    return true;
  }
}

const framed = inFrame();
for (const feature of features) {
  if (isChatPage()) feature.startInChat?.();
  else if (framed && isDesktopBlankPage()) feature.startInBlankPage?.();
  else if (!framed || feature.frames) feature.start();
}
