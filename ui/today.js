// 오늘 화면: 오늘 할 운동을 보여 주고 시작한다. 운동 중이면 운동 화면을 보여 준다.
import { addDays, scheduledRoutine, weekday } from '../core/schedule.js';
import { emptyPlan, reasonFor, targetFor } from '../core/progression.js';
import { parseNumber, startSession } from '../core/session.js';
import { backupDue } from '../core/state.js';
import { targetText, wordOf } from '../core/summary.js';
import { prepareSound } from '../device.js';
import { DAY_NAMES, button, dayText, h, modeButtons, select } from './dom.js';
import * as workout from './workout.js';

function nextRoutine(today, sessions) {
  for (let n = 0; n <= 7; n += 1) {
    const id = scheduledRoutine(addDays(today, n), today, sessions);
    if (id) return id;
  }
  return null;
}

function slotCard(app, slot, plan) {
  const target = targetFor(slot, plan, app.today());
  const askWeight = slot.kind === 'weight' && target.weight === null;
  const { weights } = app.view;
  return h('div', { class: 'card', 'data-slot': slot.id },
    h('div', { class: 'line' },
      h('span', { class: 'name' }, `${slot.abs ? '복근: ' : ''}${slot.name}`),
      h('span', { class: 'soft' }, `${slot.sets}세트`)),
    askWeight ? h('p', { class: 'soft' }, `${slot.min}${wordOf(slot)} 할 수 있는 무게 (운동하면서 적어도 돼요)`)
      : h('p', { class: 'goal' }, targetText(slot, target)),
    askWeight && h('input', {
      inputmode: 'decimal', autocomplete: 'off', placeholder: `${slot.unit ? `${slot.unit} ` : ''}무게(kg)`, 'aria-label': `${slot.name} 시작 무게`,
      value: weights[slot.id] || '', oninput: (e) => { weights[slot.id] = e.target.value; },
    }),
    reasonFor(plan, app.today()) && h('p', { class: 'soft' }, reasonFor(plan, app.today())));
}

function start(app, routine, mode) {
  const now = app.now();
  const overrides = [];
  for (const slot of routine[mode]) {
    const text = (app.view.weights[slot.id] || '').trim();
    if (!text) continue;
    const weight = parseNumber(text, 'weight');
    if (weight === null) { app.say(`${slot.name}의 무게를 확인해 주세요. 예: 62.5`); return; }
    // 운동보다 먼저 정한 목표여야 해서 1밀리초 앞에 둔다.
    overrides.push({ slotId: slot.id, at: now - 1, target: { weight, reps: Array.from({ length: slot.sets }, () => slot.min) } });
  }
  prepareSound();
  app.update((s) => {
    if (s.active) return s;
    const next = { ...s, overrides: [...s.overrides, ...overrides] };
    return { ...next, active: startSession(routine, mode, app.plansOf(next), now) };
  }).then((ok) => { if (ok) scrollTo(0, 0); });
}

export function render(root, app) {
  const state = app.getState();
  if (state.active || app.view.summaryId) return workout.render(root, app);

  const today = app.today();
  const { view } = app;
  const planned = scheduledRoutine(today, today, state.sessions);
  const doneToday = state.sessions.some((s) => s.date === today);
  view.weights ||= {};
  view.mode ||= 'gym';
  view.routineId ||= planned || nextRoutine(today, state.sessions) || state.routines[0].id;
  const routine = state.routines.find((r) => r.id === view.routineId) || state.routines[0];
  const plans = app.plans();

  root.append(h('p', { class: 'soft' }, dayText(today)), h('h1', {}, `${DAY_NAMES[weekday(today)]}요일 · ${routine.title}`));
  if (doneToday) root.append(h('div', { class: 'notice' }, '오늘 운동을 마쳤어요. 아래는 다음 목표예요.'));
  else if (!planned) root.append(h('div', { class: 'notice' }, '오늘은 쉬는 날이에요. 아래는 다음 운동이고, 지금 해도 됩니다.'));
  if (backupDue(state, app.now())) {
    root.append(h('div', { class: 'notice' }, h('p', {}, '백업한 지 일주일이 넘었어요'), button('백업하러 가기', () => app.go('settings'))));
  }
  root.append(
    h('label', {}, '다른 요일 운동으로 바꾸기',
      select(state.routines.map((r) => [r.id, r.title]), routine.id, (id) => { view.routineId = id; app.redraw(); }, { id: 'routine' })),
    modeButtons(view.mode, (mode) => { view.mode = mode; app.redraw(); }),
    ...routine[view.mode].map((slot) => slotCard(app, slot, plans.get(slot.id) || emptyPlan())),
    button('운동 시작', () => start(app, routine, view.mode), { class: 'primary' }),
  );
  return null;
}
