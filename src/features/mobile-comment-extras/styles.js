import { MOBILE_COMMENT_GIF_NOTICE_CLASS, MOBILE_COMMENT_TEXT_CLASS } from '../../core/youtube.js';
import { addStyle, removeStyle } from '../../core/styles.js';
import { PREFIX } from './constants.js';

const STYLE_ID = `${PREFIX}-styles`;

const css = `
  .${MOBILE_COMMENT_GIF_NOTICE_CLASS}:has(+ .${PREFIX}-gif),
  .${MOBILE_COMMENT_TEXT_CLASS}:has(+ .${PREFIX}-translated) { display: none; }
  .${PREFIX}-gif {
    display: block;
    margin: 8px 0;
    border-radius: 8px;
    object-fit: cover;
  }
  .${PREFIX}-translate {
    display: block;
    margin: 0 0 -4px;
    padding: 6px 16px 6px 0;
    border: 0;
    background: none;
    color: inherit;
    opacity: 0.66;
    font: 500 14px/20px Roboto, Arial, sans-serif;
    text-align: left;
  }
`;

export const addStyles = () => addStyle(STYLE_ID, css);
export const removeStyles = () => removeStyle(STYLE_ID);
