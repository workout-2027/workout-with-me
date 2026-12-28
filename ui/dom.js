// 화면 조각 만들기. 글은 언제나 글자로만 넣어서 사용자가 적은 내용이 코드로 실행되지 않는다.

export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue;
    if (key.startsWith('on')) el.addEventListener(key.slice(2), value);
    else if (key === 'value') el.value = value;
    else el.setAttribute(key, value === true ? '' : value);
  }
  el.append(...children.flat().filter((c) => c !== null && c !== undefined && c !== false && c !== ''));
  return el;
}

export const button = (text, onclick, props = {}) => h('button', { type: 'button', onclick, ...props }, text);

export function select(options, value, onchange, props = {}) {
  const el = h('select', { onchange: () => onchange(el.value), ...props },
    options.map(([id, text]) => h('option', { value: id }, text)));
  el.value = value;
  return el;
}

export const modeButtons = (mode, onpick) => h('div', { class: 'row' },
  [['gym', '헬스장'], ['home', '맨몸']].map(([id, text]) =>
    button(text, () => onpick(id), { class: 'choice', 'aria-pressed': String(mode === id) })));

export const DAY_NAMES = ['월', '화', '수', '목', '금', '토', '일'];
export const dayText = (key) => `${Number(key.slice(5, 7))}월 ${Number(key.slice(8))}일`;
