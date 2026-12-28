// 운동 중 화면: 세트, 휴식, 일시정지, 결과.
import {
  adjustRest, completeSet, elapsed, endRest, finish, finishAtLastSet, isPaused, isStale, nextUp,
  parseNumber, pause, restLeft, resume, skipEntry, stopForPain, swapEntry, undoSet,
} from '../core/session.js';
import { emptyPlan, targetFor } from '../core/progression.js';
import { amount, clockText, improvements, lastEntry, setsText, targetText, warmupText, wordOf } from '../core/summary.js';
import { prepareSound } from '../device.js';
import { button, h } from './dom.js';

const GUARD_MS = 350;
let keepGoing = null; // 오래된 운동을 이어서 하기로 고른 운동의 id
let lastPhase = '';

const change = (app, fn) => app.update((s) => {
  if (!s.active) return s;
  const active = fn(s.active);
  return active === s.active ? s : { ...s, active };
});

// 한 세트도 안 했으면 기록을 남기지 않는다.
async function end(app, close) {
  let id = null;
  const ok = await app.update((s) => {
    if (!s.active) return s;
    if (!s.active.entries.some((e) => e.sets.length)) return { ...s, active: null };
    id = s.active.id;
    return { ...s, active: null, sessions: [...s.sessions, close(s.active)] };
  });
  if (ok) app.go('today', id ? { summaryId: id } : {});
}

function stepper(id, label, name, value, step, least) {
  const input = h('input', { id, value: value ?? '', inputmode: id === 'weight' ? 'decimal' : 'numeric', autocomplete: 'off', 'aria-label': name });
  const move = (by) => {
    const now = parseNumber(input.value, id) ?? 0;
    input.value = Math.max(least, Math.round((now + by) * 100) / 100);
  };
  return h('div', { class: 'stepper' }, h('span', {}, label),
    button('−', () => move(-step), { 'aria-label': `${name} 줄이기` }), input,
    button('+', () => move(step), { 'aria-label': `${name} 늘리기` }));
}

const undoButton = (app, s) => s.entries.some((e) => e.sets.length) && button('세트 되돌리기', () => change(app, undoSet));

function header(app, s) {
  const paused = isPaused(s);
  return h('div', { class: 'top' },
    h('span', { class: 'soft' }, s.title), h('span', { class: 'elapsed' }, clockText(elapsed(s, app.now()))),
    !paused && button('일시정지', () => { const now = app.now(); change(app, (a) => pause(a, now)); }));
}

const wakeNote = () => h('div', { class: 'notice', id: 'wake-note', hidden: true },
  '화면이 자동으로 꺼질 수 있어요. 아이폰 설정 > 디스플레이 및 밝기 > 자동 잠금에서 시간을 길게 바꿔 주세요.');

function setView(app, s, up) {
  const { entry, setNumber, weight, reps } = up;
  const { slot } = entry;
  const setIndex = entry.sets.length;
  const past = lastEntry(app.getState().sessions, slot.id, s.startedAt);
  const warmup = setIndex === 0 ? warmupText(slot, weight) : '';
  const word = slot.kind === 'hold' ? '시간(초)' : '횟수';

  const complete = () => {
    const now = app.now();
    const w = slot.kind === 'weight' ? parseNumber(document.getElementById('weight').value, 'weight') : null;
    const r = parseNumber(document.getElementById('reps').value, 'reps');
    if (slot.kind === 'weight' && w === null) { app.say('무게를 확인해 주세요. 예: 62.5'); return; }
    if (r === null) { app.say(`${word}를 확인해 주세요.`.replace('시간(초)를', '시간(초)을')); return; }
    prepareSound();
    change(app, (a) => completeSet(a, setIndex, { weight: w, reps: r }, now));
  };

  return [
    h('h1', { class: 'set-title' }, `${slot.name} ${setNumber}/${entry.target.reps.length}세트`),
    h('p', { class: 'goal-now' }, `목표 ${amount(slot, weight, reps)}`),
    past && h('p', { class: 'soft' }, `지난번 ${setsText(past)}`),
    entry.sets.length > 0 && h('p', { class: 'soft' }, `오늘 ${setsText(entry)}`),
    warmup && h('p', { class: 'notice warmup' }, warmup),
    slot.kind === 'weight' && stepper('weight', '무게', '무게', weight, slot.step, 0),
    stepper('reps', slot.kind === 'hold' ? '초' : '횟수', slot.kind === 'hold' ? '시간' : '횟수', reps, slot.kind === 'hold' ? slot.step : 1, 0),
    button('세트 완료', complete, { class: 'primary' }),
    h('div', { class: 'links' },
      button('종목 바꾸기', () => { app.view.swapping = true; app.redraw(); }),
      button('건너뛰기', () => { if (confirm(`${slot.name}의 남은 세트를 건너뛸까요?`)) change(app, skipEntry); }),
      button('통증으로 중단', () => { if (confirm(`${slot.name}을(를) 여기서 멈출까요? 실패로 세지 않습니다.`)) change(app, stopForPain); }),
      undoButton(app, s),
      endButton(app)),
  ];
}

const endButton = (app) => button('운동 끝내기', () => {
  const now = app.now();
  if (confirm('지금 운동을 끝낼까요? 한 세트까지 저장합니다.')) end(app, (a) => finish(a, now));
});

function restView(app, s, up) {
  const over = restLeft(s, app.now()) === 0;
  const next = `다음: ${up.entry.slot.name} ${up.setNumber}/${up.entry.target.reps.length}세트 · ${amount(up.entry.slot, up.weight, up.reps)}`;
  const go = () => { prepareSound(); change(app, endRest); };
  const adjust = (seconds) => { const now = app.now(); prepareSound(); change(app, (a) => adjustRest(a, seconds, now)); };
  if (over) document.body.classList.add('rest-over');
  return [h('div', { class: 'rest' },
    over ? h('h1', { class: 'rest-clock', style: 'font-size:64px' }, '휴식 끝') : h('div', { class: 'rest-clock', role: 'timer' }, clockText(restLeft(s, app.now()))),
    over ? button('다음 세트 시작', go, { class: 'primary' })
      : h('div', { class: 'row' }, button('-15초', () => adjust(-15)), button('+30초', () => adjust(30)), button('바로 시작', go)),
    h('p', { class: 'rest-next' }, next),
    h('div', { class: 'links' }, undoButton(app, s), endButton(app)))];
}

function swapView(app, s, up) {
  const { routines } = app.getState();
  const used = new Set(s.entries.map((e) => e.slot.id));
  const pick = (slot) => {
    app.view.swapping = false;
    const plan = app.plans().get(slot.id) || emptyPlan();
    change(app, (a) => swapEntry(a, slot, plan, app.today()));
  };
  return [h('h1', {}, `${up.entry.slot.name} 대신 할 종목`),
    button('돌아가기', () => { app.view.swapping = false; app.redraw(); }),
    ...routines.flatMap((r) => {
      const slots = r[s.mode].filter((slot) => !used.has(slot.id));
      return slots.length ? [h('h2', {}, r.title), h('div', { class: 'stack' }, slots.map((slot) => button(slot.name, () => pick(slot))))] : [];
    })];
}

function staleView(app, s) {
  return [h('h1', {}, '끝내지 않은 운동이 있어요'),
    h('p', {}, `${s.title} 운동을 시작한 지 12시간이 넘었어요.`),
    h('div', { class: 'stack' },
      button('마지막 세트 시각으로 끝내기', () => end(app, finishAtLastSet), { class: 'primary' }),
      button('이어서 하기', () => { keepGoing = s.id; app.redraw(); }))];
}

function summary(root, app) {
  const state = app.getState();
  const s = state.sessions.find((x) => x.id === app.view.summaryId);
  if (!s) { app.view = {}; app.redraw(); return; }
  const plans = app.plans();
  const better = improvements(s, state.sessions);
  const note = h('input', { id: 'note', value: s.note, maxlength: 200, placeholder: '예: 마지막 세트가 힘들었다' });
  const saveNote = (options) => {
    const text = note.value.trim();
    return app.update((st) => ({ ...st, sessions: st.sessions.map((x) => (x.id === s.id ? { ...x, note: text } : x)) }), options);
  };
  note.addEventListener('change', () => saveNote({ quiet: true }));
  root.append(
    h('h1', {}, '운동 결과'),
    h('p', { class: 'goal-now' }, `${s.title} · ${clockText(elapsed(s))} · ${s.entries.reduce((n, e) => n + e.sets.length, 0)}세트`),
    better.length ? h('h2', {}, '좋아진 종목') : '', better.length ? h('ul', {}, better.map((t) => h('li', {}, t))) : '',
    h('h2', {}, '오늘 기록과 다음 목표'),
    ...s.entries.map((e) => {
      const plan = plans.get(e.slot.id) || emptyPlan();
      return h('div', { class: 'card' },
        h('div', { class: 'name' }, e.slot.name),
        h('p', { class: 'soft' }, e.sets.length ? `오늘 ${setsText(e)}${e.status === 'pain' ? ' · 통증으로 중단' : ''}` : '오늘은 하지 않음'),
        e.sets.length > 0 && plan.target && h('p', { class: 'goal' }, `다음 ${targetText(e.slot, targetFor(e.slot, plan, s.date))}`),
        e.sets.length > 0 && plan.reason && h('p', { class: 'soft' }, plan.reason));
    }),
    h('label', {}, '느낀 점 한 줄', note),
    h('p', {}, button('저장하고 닫기', async () => { if (await saveNote({ quiet: true })) app.go('today'); }, { class: 'primary' })),
  );
}

export function render(root, app) {
  const s = app.getState().active;
  root.classList.add('workout');
  if (!s) { summary(root, app); return null; }

  const up = nextUp(s);
  let phase;
  let body;
  if (isStale(s, app.now()) && keepGoing !== s.id) { phase = 'stale'; body = staleView(app, s); }
  else if (isPaused(s)) {
    phase = 'paused';
    body = [header(app, s), h('h1', { class: 'set-title' }, '잠시 멈췄어요'),
      button('이어서 하기', () => { const now = app.now(); prepareSound(); change(app, (a) => resume(a, now)); }, { class: 'primary' }),
      h('div', { class: 'links' }, endButton(app))];
  } else if (!up) {
    phase = 'end';
    body = [header(app, s), h('h1', { class: 'set-title' }, '모든 종목을 마쳤어요'),
      button('운동 마치기', () => { const now = app.now(); end(app, (a) => finish(a, now)); }, { class: 'primary' }),
      h('div', { class: 'links' }, undoButton(app, s))];
  } else if (s.rest) { phase = restLeft(s, app.now()) ? 'rest' : 'over'; body = [header(app, s), ...restView(app, s, up)]; }
  else if (app.view.swapping) { phase = 'swap'; body = swapView(app, s, up); }
  else { phase = `set-${s.index}-${up.setNumber}`; body = [header(app, s), wakeNote(), ...setView(app, s, up)]; }
  root.append(...body.filter(Boolean));

  // 화면이 바뀐 직후의 두 번째 터치가 새 버튼을 누르지 않게 잠깐 막는다.
  if (phase !== lastPhase) {
    lastPhase = phase;
    root.classList.add('guard');
    setTimeout(() => root.classList.remove('guard'), GUARD_MS);
  }

  return () => {
    const now = app.now();
    const time = root.querySelector('.elapsed');
    const rest = root.querySelector('.rest-clock[role=timer]');
    if (time) time.textContent = clockText(elapsed(s, now));
    if (rest) rest.textContent = clockText(restLeft(s, now));
    const wake = root.querySelector('#wake-note');
    if (wake) wake.hidden = !app.wakeFailed;
  };
}
