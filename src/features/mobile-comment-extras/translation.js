import { isDarkPage, MOBILE_COMMENT_TEXT_CLASS, requestCommentTranslation } from '../../core/youtube.js';
import { PREFIX } from './constants.js';

const LOADING_LABEL = '번역 중...';
const ORIGINAL_LABEL = '원본 보기(Google 번역 제공)';

function createLink(text, url, original) {
  const link = document.createElement('a');
  link.className = original?.className ?? '';
  link.href = url;
  link.textContent = text;
  link.addEventListener('click', event => {
    event.stopPropagation();
    if (!original?.isConnected) return;
    event.preventDefault();
    original.click();
  });
  return link;
}

function findOriginalLink(links, label, url) {
  const alike = links.filter(link => link.textContent === label);
  return alike.find(link => link.getAttribute('href') === url) ?? alike[0];
}

function createText({ text, links }, original) {
  const originalLinks = [...original.querySelectorAll('a')];
  const body = document.createElement('p');
  body.className = `${MOBILE_COMMENT_TEXT_CLASS} ${PREFIX}-translated`;
  let at = 0;
  for (const { start, end, url } of links) {
    if (start < at) continue;
    const label = text.slice(start, end);
    body.append(text.slice(at, start), createLink(label, url, findOriginalLink(originalLinks, label, url)));
    at = end;
  }
  body.append(text.slice(at));
  return body;
}

export function createTranslation(translation, source) {
  let original = null;
  let translated = null;
  let loading = false;
  let removed = false;

  const button = document.createElement('button');
  button.type = 'button';
  button.className = `${PREFIX}-translate`;
  button.classList.toggle(`${PREFIX}-dark`, isDarkPage());

  const showLabel = () => {
    button.textContent = loading ? LOADING_LABEL : translated ? ORIGINAL_LABEL : translation.label;
  };

  const showOriginal = () => {
    translated?.remove();
    translated = null;
  };

  const showTranslated = () => {
    translated = createText(translation.result, original);
    original.after(translated);
  };

  const translate = async () => {
    loading = true;
    showLabel();
    const result = await requestCommentTranslation(translation.action).catch(() => null);
    loading = false;
    if (result) translation.result = { ...result, source };
    if (removed) return;
    if (result) showTranslated();
    showLabel();
  };

  button.addEventListener('click', event => {
    event.stopPropagation();
    if (loading) return;
    if (translated) showOriginal();
    else if (translation.result?.source === source) showTranslated();
    else {
      translate();
      return;
    }
    showLabel();
  });
  showLabel();

  return {
    place({ text, details }) {
      original = text;
      if (translated && translated.previousSibling !== original) original.after(translated);
      if (button.nextSibling !== details) details.before(button);
    },
    remove() {
      removed = true;
      showOriginal();
      button.remove();
    },
  };
}
