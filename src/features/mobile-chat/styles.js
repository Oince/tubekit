import { MOBILE_BELOW_PLAYER_SELECTOR } from '../../core/youtube.js';
import { PREFIX } from './constants.js';

const STYLE_ID = `${PREFIX}-styles`;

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
  html:has(.${PREFIX}-panel) ${MOBILE_BELOW_PLAYER_SELECTOR} { visibility: hidden !important; }
  .${PREFIX}-panel iframe {
    display: block;
    width: 100%;
    height: 100%;
    border: 0;
  }
  .${PREFIX}-panel button {
    position: absolute;
    top: 4px;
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
