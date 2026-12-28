// 캘린더: 한 달을 보고, 지난 기록을 고치거나 지운다.
import { addDays, dayStatus, weekday } from '../core/schedule.js';
import { elapsed, parseNumber } from '../core/session.js';
import { clockText, setsText, wordOf } from '../core/summary.js';
import { DAY_NAMES, button, dayText, h } from './dom.js';
import * as recordList from './records.js';

const STATUS = { done: '완료', planned: '예정', rest: '쉬는 날', missed: '못 함', moved: '토요일로 옮김' };

function markOf(status, routines) {
  const short = routines.find((r) => r.id === status.routineId)?.short || '';
  if (status.type === 'done') return `${status.mode === 'home' ? '맨' : short}✓`;
  if (status.type === 'missed') return `${short}×`;
  if (status.type === 'moved') return '→토';
  return status.type === 'planned' ? short : '–';
}

const moveMonth = (month, n) => {
  const [y, m] = month.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7);
};

function recordView(app, s) {
  const remove = () => {
    if (!confirm(`${dayText(s.date)} ${s.title} 기록을 지울까요? 되돌릴 수 없습니다.`)) return;
    app.update((st) => ({ ...st, sessions: st.sessions.filter((x) => x.id !== s.id) }));
  };
  return h('div', { class: 'card record' },
    h('div', { class: 'name' }, `${s.title}${s.mode === 'home' ? ' · 맨몸' : ''} · ${clockText(elapsed(s))}`),
    s.entries.map((e) => h('p', {}, `${e.slot.name} `,
      h('span', { class: e.sets.length ? 'goal' : 'soft' }, e.sets.length ? setsText(e) : '안 함'), e.status === 'pain' && ' · 통증으로 중단')),
    s.note && h('p', { class: 'soft' }, `느낀 점: ${s.note}`),
    h('div', { class: 'row' },
      button('기록 고치기', () => { app.view.editing = s.id; app.redraw(); }),
      button('기록 삭제', remove, { class: 'danger' })));
}

function editView(app, s) {
  const note = h('input', { value: s.note, maxlength: 200 });
  const rows = s.entries.map((e) => e.sets.map((set, i) => {
    const what = `${e.slot.name} ${i + 1}세트`;
    return {
      weight: e.slot.kind === 'weight' ? h('input', { class: 'edit-weight', inputmode: 'decimal', value: set.weight, 'aria-label': `${what} 무게` }) : null,
      reps: h('input', { class: 'edit-reps', inputmode: 'numeric', value: set.reps, 'aria-label': `${what} ${e.slot.kind === 'hold' ? '초' : '횟수'}` }),
    };
  }));
  const save = () => {
    const entries = [];
    for (const [n, e] of s.entries.entries()) {
      const sets = [];
      for (const [i, set] of e.sets.entries()) {
        const weight = rows[n][i].weight ? parseNumber(rows[n][i].weight.value, 'weight') : null;
        const reps = parseNumber(rows[n][i].reps.value, 'reps');
        if (reps === null || (rows[n][i].weight && weight === null)) {
          app.say(`${e.slot.name} ${i + 1}세트의 숫자를 확인해 주세요.`);
          return;
        }
        sets.push({ ...set, weight, reps });
      }
      entries.push({ ...e, sets });
    }
    const text = note.value.trim();
    app.update((st) => {
      app.view.editing = null;
      return { ...st, sessions: st.sessions.map((x) => (x.id === s.id ? { ...x, entries, note: text } : x)) };
    });
  };
  return h('div', { class: 'card record' },
    h('div', { class: 'name' }, `${s.title} 고치기`),
    s.entries.map((e, n) => e.sets.length > 0 && h('div', { 'data-entry': n },
      h('p', {}, `${e.slot.name} (${e.slot.kind === 'weight' ? 'kg, 회' : wordOf(e.slot)})`),
      rows[n].map((row, i) => h('div', { class: 'edit-set' }, h('span', { class: 'soft' }, `${i + 1}세트`), row.weight, row.reps)))),
    h('label', {}, '느낀 점', note),
    h('div', { class: 'row' },
      button('취소', () => { app.view.editing = null; app.say(''); app.redraw(); }), button('고친 기록 저장', save)));
}

export function render(root, app) {
  const { view } = app;
  if (view.records) return recordList.render(root, app);
  const { sessions, startedOn, routines } = app.getState();
  const today = app.today();
  view.day ||= today;
  view.month ||= view.day.slice(0, 7);
  const first = `${view.month}-01`;
  const turn = (n) => {
    view.month = moveMonth(view.month, n);
    view.day = view.month === today.slice(0, 7) ? today : `${view.month}-01`;
    view.editing = null;
    app.redraw();
  };

  const cells = Array.from({ length: weekday(first) }, () => h('span'));
  for (let key = first; key.startsWith(view.month); key = addDays(key, 1)) {
    const status = dayStatus(key, today, sessions, startedOn);
    const title = routines.find((r) => r.id === status.routineId)?.title || '';
    cells.push(button([h('span', { class: 'num' }, String(Number(key.slice(8)))), h('span', { class: 'mark' }, markOf(status, routines))],
      () => { view.day = key; view.editing = null; app.say(''); app.redraw(); },
      { class: `day ${status.type}${key === today ? ' today' : ''}`, 'data-day': key, 'aria-pressed': String(key === view.day), 'aria-label': `${dayText(key)} ${title} ${STATUS[status.type]}` }));
  }

  const records = sessions.filter((s) => s.date === view.day).sort((a, b) => a.startedAt - b.startedAt);
  const status = dayStatus(view.day, today, sessions, startedOn);
  const planned = routines.find((r) => r.id === status.routineId)?.title;
  const [year, month] = view.month.split('-').map(Number);
  root.append(
    h('div', { class: 'month' }, button('◀', () => turn(-1), { 'aria-label': '이전 달' }), h('h1', {}, `${year}년 ${month}월`), button('▶', () => turn(1), { 'aria-label': '다음 달' })),
    h('div', { class: 'weekdays' }, DAY_NAMES.map((d) => h('span', {}, d))),
    h('div', { class: 'days' }, cells),
    h('p', { class: 'soft' }, '✓ 완료 · 맨 맨몸운동 · × 못 함 · →토 토요일로 옮김 · – 쉼'),
    sessions.length ? button('기록 모아 보기', () => app.go('calendar', { records: true })) : '',
    h('h2', {}, `${dayText(view.day)} ${DAY_NAMES[weekday(view.day)]}요일`),
    ...(records.length ? records.map((s) => (view.editing === s.id ? editView(app, s) : recordView(app, s)))
      : [h('p', {}, `${planned ? `${planned} · ` : ''}${STATUS[status.type]}`), h('p', { class: 'soft' }, '기록이 없습니다')]),
  );
  return null;
}
