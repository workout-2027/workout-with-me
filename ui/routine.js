// 루틴: 종목을 더하고, 빼고, 바꾸고, 순서와 목표를 고친다.
import { scheduledRoutine } from '../core/schedule.js';
import { emptyPlan, targetFor } from '../core/progression.js';
import { parseNumber } from '../core/session.js';
import { checkSlot, parseReps, targetText, wordOf } from '../core/summary.js';
import { button, h, modeButtons, select } from './dom.js';

const KINDS = [['weight', '무게와 횟수'], ['reps', '횟수만'], ['hold', '버티는 시간']];
const UNITS = [['', '전체'], ['한 손', '한 손'], ['한쪽', '한쪽']];
const blank = (id, mode) => ({
  id, name: '', kind: mode === 'gym' ? 'weight' : 'reps', sets: 3, min: 8, max: mode === 'gym' ? 12 : 20,
  rest: mode === 'gym' ? 90 : 75, step: mode === 'gym' ? 2.5 : 0, unit: '', warmup: false, abs: false,
});

const setSlots = (s, routineId, mode, fn) =>
  ({ ...s, routines: s.routines.map((r) => (r.id === routineId ? { ...r, [mode]: fn(r[mode]) } : r)) });

function card(app, slot, i, count, plan, moveSlot) {
  return h('div', { class: 'card', 'data-slot': slot.id },
    h('div', { class: 'name' }, `${slot.abs ? '복근: ' : ''}${slot.name}`),
    h('p', { class: 'soft' }, `${slot.sets}세트 · ${slot.min}~${slot.max}${wordOf(slot)} · 휴식 ${slot.rest}초${slot.kind === 'reps' ? '' : ` · ${slot.step}${slot.kind === 'hold' ? '초' : 'kg'}씩`}`),
    plan.target && h('p', {}, '다음 목표 ', h('span', { class: 'goal' }, targetText(slot, targetFor(slot, plan, app.today())))),
    h('div', { class: 'row' },
      button('↑', () => moveSlot(i, -1), { 'aria-label': `${slot.name} 위로`, disabled: i === 0 }),
      button('↓', () => moveSlot(i, 1), { 'aria-label': `${slot.name} 아래로`, disabled: i === count - 1 }),
      button('고치기', () => { app.view.edit = { slot, oldId: slot.id }; app.redraw(); scrollTo(0, 0); })));
}

// edit.slot은 화면에 채울 값, edit.oldId는 고치거나 교체할 종목(추가할 때는 null)
function form(root, app, routine, mode) {
  const { slot, oldId } = app.view.edit;
  const isNew = slot.id !== oldId;
  const plan = app.plans().get(slot.id) || emptyPlan();
  const target = targetFor(slot, plan, app.today());
  const text = (value) => h('input', { value: value ?? '', inputmode: 'numeric', autocomplete: 'off' });
  const decimal = (value) => h('input', { value: value ?? '', inputmode: 'decimal', autocomplete: 'off' });
  const label = (name, input) => h('label', {}, name, input);

  const name = h('input', { value: slot.name, maxlength: 40, autocomplete: 'off' });
  const sets = text(slot.sets);
  const min = text(slot.min);
  const max = text(slot.max);
  const rest = text(slot.rest);
  const step = decimal(slot.step);
  const warmup = h('input', { type: 'checkbox', checked: slot.warmup });
  const oldWeight = String(target.weight ?? '');
  const oldReps = target.reps.join('/');
  const nextWeight = decimal(oldWeight);
  const nextReps = h('input', { value: oldReps, autocomplete: 'off' });
  let { kind, unit } = slot;
  const close = () => { app.view.edit = null; app.say(''); app.redraw(); };

  const save = () => {
    const next = {
      ...slot, name: name.value.trim(), kind, unit,
      sets: parseNumber(sets.value, 'reps'), min: parseNumber(min.value, 'reps'), max: parseNumber(max.value, 'reps'),
      rest: parseNumber(rest.value, 'reps'), step: kind === 'reps' ? 0 : parseNumber(step.value, 'weight'),
      warmup: kind === 'weight' && warmup.checked,
    };
    const problem = checkSlot(next);
    if (problem) { app.say(problem); return; }
    let override = null;
    if (!isNew && (nextWeight.value !== oldWeight || nextReps.value !== oldReps)) {
      const weight = kind === 'weight' ? parseNumber(nextWeight.value, 'weight') : null;
      // 횟수를 그대로 두고 세트 수만 바꿨으면 새 세트 수에 맞춘다.
      const reps = nextReps.value === oldReps ? targetFor(next, plan, app.today()).reps : parseReps(nextReps.value, next.sets);
      if (kind === 'weight' && weight === null) { app.say('다음 무게를 확인해 주세요. 예: 62.5'); return; }
      if (!reps) { app.say(`다음 횟수는 10 또는 ${Array(next.sets).fill(10).join('/')}처럼 적어 주세요.`); return; }
      override = { slotId: slot.id, at: app.now(), target: { weight, reps } };
    }
    app.update((s) => {
      app.view.edit = null;
      const changed = setSlots(s, routine.id, mode, (list) => {
        if (oldId) return list.map((x) => (x.id === oldId ? next : x));
        const end = list.at(-1)?.abs ? list.length - 1 : list.length;
        return [...list.slice(0, end), next, ...list.slice(end)];
      });
      return override ? { ...changed, overrides: [...s.overrides, override] } : changed;
    });
  };
  const remove = () => {
    if (!confirm(`${slot.name}을(를) 루틴에서 뺄까요? 지난 기록은 남습니다.`)) return;
    app.update((s) => { app.view.edit = null; return setSlots(s, routine.id, mode, (list) => list.filter((x) => x.id !== oldId)); });
  };
  const replace = () => {
    app.view.edit = { oldId, slot: { ...slot, id: `slot-${app.now()}`, name: '' } };
    app.redraw();
  };
  const pickKind = (value) => {
    app.view.edit.slot = { ...slot, name: name.value, kind: value, step: { weight: 2.5, reps: 0, hold: 5 }[value], ...(value === 'hold' ? { min: 20, max: 60 } : {}) };
    app.redraw();
  };

  root.append(...[
    h('h1', {}, isNew ? (oldId ? '새 종목으로 교체' : '새 종목') : '종목 고치기'),
    h('div', { class: 'stack' },
      label('종목 이름', name),
      isNew && label('종류', select(KINDS, kind, pickKind)),
      h('div', { class: 'pair' }, label('세트', sets), label('휴식(초)', rest)),
      h('div', { class: 'pair' }, label('최저', min), label('최고', max)),
      kind !== 'reps' && label(kind === 'hold' ? '증가 단위(초)' : '증가 단위(kg)', step),
      kind !== 'hold' && label('기준', select(UNITS, unit, (value) => { unit = value; })),
      kind === 'weight' && h('label', { class: 'check' }, warmup, '가벼운 준비 세트 안내')),
    !isNew && h('h2', {}, '다음 목표 직접 고치기'),
    !isNew && h('div', { class: 'stack' }, kind === 'weight' && label('다음 무게', nextWeight), label(kind === 'hold' ? '다음 시간' : '다음 횟수', nextReps)),
    button('저장', save, { class: 'primary' }),
    h('div', { class: 'row' }, button('취소', close), !isNew && routine[mode].length > 1 && button('삭제', remove, { class: 'danger' })),
    !isNew && h('div', { class: 'row' }, button('다른 종목으로 교체', replace)),
  ].filter(Boolean));
}

export function render(root, app) {
  const { view } = app;
  const { routines, sessions } = app.getState();
  view.mode ||= 'gym';
  view.routineId ||= scheduledRoutine(app.today(), app.today(), sessions) || routines[0].id;
  const routine = routines.find((r) => r.id === view.routineId) || routines[0];
  if (view.edit) { form(root, app, routine, view.mode); return null; }

  const slots = routine[view.mode];
  const plans = app.plans();
  const moveSlot = (i, by) => app.update((s) => setSlots(s, routine.id, view.mode, (list) => {
    const next = [...list];
    [next[i], next[i + by]] = [next[i + by], next[i]];
    return next;
  }));
  root.append(
    h('h1', {}, '루틴'),
    app.getState().active ? h('div', { class: 'notice' }, '지금 하는 운동은 바뀌지 않고, 다음 운동부터 적용돼요.') : '',
    h('label', {}, '운동', select(routines.map((r) => [r.id, r.title]), routine.id, (id) => { view.routineId = id; app.redraw(); })),
    modeButtons(view.mode, (mode) => { view.mode = mode; app.redraw(); }),
    ...slots.map((slot, i) => card(app, slot, i, slots.length, plans.get(slot.id) || emptyPlan(), moveSlot)),
    h('div', { class: 'row' }, button('종목 추가', () => { view.edit = { slot: blank(`slot-${app.now()}`, view.mode), oldId: null }; app.redraw(); scrollTo(0, 0); })),
  );
  return null;
}
