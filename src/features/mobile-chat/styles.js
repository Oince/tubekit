import { MOBILE_BELOW_PLAYER_SELECTOR } from '../../core/youtube.js';
import { PREFIX, SETTLE_TIME } from './constants.js';

const STYLE_ID = `${PREFIX}-styles`;
const HANDLE_HEIGHT = 24;

const css = `
  .${PREFIX}-open {
    display: block;
    box-sizing: border-box;
    width: calc(100% - 24px);
    height: 40px;
    margin: 4px 12px 12px;
    border: 0;
    border-radius: 20px;
    background: rgba(0, 0, 0, 0.05);
    color: #0f0f0f;
    font: 500 14px/40px Roboto, Arial, sans-serif;
  }
  .${PREFIX}-open.${PREFIX}-dark {
    background: rgba(255, 255, 255, 0.1);
    color: #f1f1f1;
  }
  .${PREFIX}-panel {
    position: fixed;
    top: var(--${PREFIX}-top, calc(48px + min(100vw, 100vh) * 9 / 16));
    right: 0;
    bottom: 0;
    left: 0;
    z-index: 3;
    background: #fff;
    color: #0f0f0f;
  }
  .${PREFIX}-panel.${PREFIX}-dark {
    background: #0f0f0f;
    color: #f1f1f1;
  }
  .${PREFIX}-panel.${PREFIX}-dragging {
    z-index: 9999;
    box-shadow: 0 -2px 8px rgba(0, 0, 0, 0.2);
  }
  .${PREFIX}-panel.${PREFIX}-settling {
    transition: transform ${SETTLE_TIME}ms ease-out;
    pointer-events: none;
  }
  html:has(.${PREFIX}-panel:not(.${PREFIX}-dragging)) ${MOBILE_BELOW_PLAYER_SELECTOR} { visibility: hidden !important; }
  .${PREFIX}-handle {
    display: flex;
    align-items: center;
    justify-content: center;
    height: ${HANDLE_HEIGHT}px;
    touch-action: none;
    -webkit-user-select: none;
    user-select: none;
  }
  .${PREFIX}-handle::before {
    content: '';
    width: 40px;
    height: 4px;
    border-radius: 2px;
    background: currentColor;
    opacity: 0.3;
  }
  .${PREFIX}-panel iframe {
    display: block;
    width: 100%;
    height: calc(100% - ${HANDLE_HEIGHT}px);
    border: 0;
  }
  .${PREFIX}-panel button {
    position: absolute;
    top: ${HANDLE_HEIGHT + 4}px;
    right: 8px;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 40px;
    height: 40px;
    padding: 8px;
    border: 0;
    background: none;
    color: inherit;
  }
  .${PREFIX}-panel.${PREFIX}-ready button { display: none; }
`;

export function addStyles() {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = css;
  (document.head || document.documentElement).append(style);
}

export function removeStyles() {
  document.getElementById(STYLE_ID)?.remove();
}
