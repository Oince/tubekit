import { MOBILE_COMMENT_SELECTOR } from '../../../core/youtube.js';
import { PREFIX } from './constants.js';

const STYLE_ID = `${PREFIX}-styles`;
const LOADING_CLASS = `${PREFIX}-loading`;

const css = `
  .${PREFIX}-open {
    display: inline-flex;
    flex: none;
    align-items: baseline;
    gap: 4px;
    margin: -11px 0 -11px 8px;
    padding: 11px 8px;
    border: 0;
    background: none;
    color: #606060;
    font: 400 14px/18px Roboto, Arial, sans-serif;
  }
  .${PREFIX}-open.${PREFIX}-dark { color: #aaa; }
  .${PREFIX}-open svg { align-self: center; }
  .${PREFIX}-backdrop {
    position: fixed;
    inset: 0;
    z-index: 9999;
    touch-action: none;
  }
  .${PREFIX}-menu {
    position: absolute;
    box-sizing: border-box;
    max-width: calc(100vw - 24px);
    padding: 8px 0;
    border-radius: 12px;
    background: #fff;
    color: #0f0f0f;
    box-shadow: 0 4px 32px rgba(0, 0, 0, 0.1), 0 0 4px rgba(0, 0, 0, 0.15);
  }
  .${PREFIX}-menu button {
    display: block;
    width: 100%;
    padding: 12px 16px;
    border: 0;
    background: none;
    color: inherit;
    font: 400 14px/20px Roboto, Arial, sans-serif;
    text-align: left;
  }
  .${PREFIX}-menu button[aria-checked="true"] { background: rgba(0, 0, 0, 0.1); }
  .${PREFIX}-menu span { display: block; }
  .${PREFIX}-menu small {
    display: block;
    color: #606060;
    font-size: 12px;
    line-height: 18px;
  }
  .${PREFIX}-dark .${PREFIX}-menu {
    background: #282828;
    color: #f1f1f1;
  }
  .${PREFIX}-dark .${PREFIX}-menu button[aria-checked="true"] { background: rgba(255, 255, 255, 0.2); }
  .${PREFIX}-dark .${PREFIX}-menu small { color: #aaa; }
  html.${LOADING_CLASS} ${MOBILE_COMMENT_SELECTOR} { opacity: 0.25; }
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

export function showLoading(loading) {
  document.documentElement.classList.toggle(LOADING_CLASS, loading);
}
