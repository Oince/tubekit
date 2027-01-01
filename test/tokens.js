const number = value => (value < 128 ? [value] : [value % 128 + 128, ...number(Math.floor(value / 128))]);
export const text = value => [...value].map(char => char.charCodeAt(0));
export const block = (id, content) => [...number(id * 8 + 2), ...number(content.length), ...content];
export const flag = (id, value) => [...number(id * 8), ...number(value)];
export const encode = bytes => encodeURIComponent(btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_'));
