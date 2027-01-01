import { addStyle, removeStyle } from '../../../core/styles.js';
import { PREFIX } from './constants.js';

const STYLE_ID = `${PREFIX}-styles`;

const css = `
  .${PREFIX}-list { display: flex !important; flex-direction: column; }
  .${PREFIX}-list > * { flex: none; position: relative; }
  .${PREFIX}-list > .${PREFIX}-hidden { display: none !important; }
  .${PREFIX}-lines {
    position: absolute;
    inset: 0;
    opacity: 0.4;
    pointer-events: none;
  }
  .${PREFIX}-lines > span {
    position: absolute;
    box-sizing: border-box;
    border: 0 solid rgb(128, 128, 128);
  }
  .${PREFIX}-more > button {
    display: block;
    padding: 8px 16px 8px 0;
    border: 0;
    background: none;
    color: inherit;
    font: 500 14px/20px Roboto, Arial, sans-serif;
  }
`;

export const addStyles = () => addStyle(STYLE_ID, css);
export const removeStyles = () => removeStyle(STYLE_ID);
