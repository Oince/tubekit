import { MOBILE_COMMENT_TEXT_CLASS, MOBILE_LINK_CLASS, requestCommentTranslation, runMobileCommand } from '../../core/youtube.js';
import { PREFIX } from './constants.js';

const LOADING_LABEL = '번역 중...';
const ORIGINAL_LABEL = '원본 보기(Google 번역 제공)';

function createLink(text, { url, command }) {
  const link = document.createElement('a');
  link.className = MOBILE_LINK_CLASS;
  link.href = url;
  link.textContent = text;
  const inYoutube = command && url.startsWith('/');
  if (!inYoutube) link.target = '_blank';
  link.addEventListener('click', event => {
    event.stopPropagation();
    if (!inYoutube) return;
    event.preventDefault();
    runMobileCommand(command);
  });
  return link;
}

function createText({ text, links }) {
  const body = document.createElement('p');
  body.className = `${MOBILE_COMMENT_TEXT_CLASS} ${PREFIX}-translated`;
  let at = 0;
  for (const link of links) {
    if (link.start < at) continue;
    body.append(text.slice(at, link.start), createLink(text.slice(link.start, link.end), link));
    at = link.end;
  }
  body.append(text.slice(at));
  return body;
}

export function createTranslation(translation, source, changeInPlace) {
  let original = null;
  let translated = null;
  let loading = false;
  let removed = false;

  const button = document.createElement('button');
  button.type = 'button';
  button.className = `${PREFIX}-translate`;

  const showLabel = () => {
    button.textContent = loading ? LOADING_LABEL : translated ? ORIGINAL_LABEL : translation.label;
  };

  const showOriginal = () => {
    translated?.remove();
    translated = null;
  };

  const showTranslated = () => {
    translated = createText(translation.result);
    original.after(translated);
  };

  const translate = async () => {
    loading = true;
    const result = await requestCommentTranslation(translation.action).catch(() => null);
    loading = false;
    if (result) translation.result = { ...result, source };
    if (removed) return;
    if (result) changeInPlace(showTranslated);
    showLabel();
  };

  button.addEventListener('click', event => {
    event.stopPropagation();
    if (loading) return;
    if (translated) changeInPlace(showOriginal);
    else if (translation.result?.source === source) changeInPlace(showTranslated);
    else translate();
    showLabel();
  });
  showLabel();

  return {
    place({ text, details }, beforeMove) {
      original = text;
      if (translated && translated.previousSibling !== original) {
        beforeMove();
        original.after(translated);
      }
      if (button.nextSibling !== details) {
        beforeMove();
        details.before(button);
      }
    },
    remove() {
      removed = true;
      showOriginal();
      button.remove();
    },
  };
}
