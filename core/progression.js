// 다음 무게와 횟수를 정하는 규칙. 규칙 설명은 docs의 설계 문서 6번에 있다.
import { dateKey, daysBetween } from './schedule.js';

const FAILS_BEFORE_LIGHTER = 3;
const LAYOFF_DAYS = 14;
const LIGHTER = 0.9;

const fill = (n, value) => Array.from({ length: n }, () => value);
const clamp = (n, min, max) => Math.min(max, Math.max(min, n));

// 1.1kg 같은 단위로 계산해도 소수점이 길어지지 않게 한다.
export const roundKg = (n) => Math.round(n * 100) / 100;

export const emptyPlan = () => ({ target: null, fails: 0, reason: '', harder: false, lastDate: null });

// 약 10% 가볍게. 증가 단위로 반올림해 그대로면 한 단위 낮추고, 한 단위보다 가볍게는 하지 않는다.
function lighterWeight(weight, step) {
  const rounded = Math.round((weight * LIGHTER) / step) * step;
  const next = rounded < weight ? rounded : weight - step;
  return next > 0 ? roundKg(next) : weight;
}
const lighterReps = (reps) => reps.map((r) => Math.max(1, Math.floor(r * LIGHTER)));

function lighterTarget(slot, target) {
  if (slot.kind !== 'weight') return { weight: null, reps: lighterReps(target.reps) };
  if (target.weight === null) return target;
  return { weight: lighterWeight(target.weight, slot.step), reps: fill(slot.sets, slot.min) };
}

// 가장 많이 쓴 무게. 같으면 무거운 쪽.
export function baseWeight(sets) {
  const count = new Map();
  for (const s of sets) count.set(s.weight, (count.get(s.weight) || 0) + 1);
  return [...count].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0][0];
}

export function evaluate(entry, plan, date) {
  const { slot, target, sets, status, first } = entry;
  const weighted = slot.kind === 'weight';
  if (sets.length === 0) return plan;
  if (status === 'pain') {
    // 오래 쉬어 가볍게 한 날이었으면 그 가벼운 목표를 이어 간다.
    const kept = weighted && target.weight === null ? plan.target : target;
    return { ...plan, target: kept, reason: '통증으로 멈춰 같은 목표로 다시', lastDate: date };
  }

  const base = weighted ? baseWeight(sets) : null;
  const growth = slot.kind === 'hold' ? slot.step : 1;
  const word = slot.kind === 'hold' ? '초' : '회';
  // 목표와 다른 무게를 골랐으면 최저 횟수만 채우면 된다.
  const goal = base === target.weight ? target.reps : target.reps.map(() => slot.min);
  const full = sets.length >= target.reps.length;
  const heavyEnough = sets.every((s) => !weighted || s.weight >= base);
  const reached = (needed) => full && heavyEnough && sets.every((s, i) => s.reps >= (needed[i] ?? slot.min));
  const next = (nextTarget, reason, extra = {}) =>
    ({ target: nextTarget, fails: 0, reason, harder: false, lastDate: date, ...extra });

  if (reached(fill(sets.length, slot.max))) {
    const all = `모든 세트 ${slot.max}${word} 성공`;
    if (!weighted) return next({ weight: null, reps: fill(slot.sets, slot.max) }, `${all}, 더 어려운 동작을 해 보세요`, { harder: true });
    return next({ weight: roundKg(base + slot.step), reps: fill(slot.sets, slot.min) }, `${all}, ${slot.step}kg 올림`);
  }
  if (reached(goal)) {
    const reps = sets.map((s) => (s.reps >= slot.max ? slot.max : Math.min(slot.max, s.reps + growth)));
    return next({ weight: base, reps }, `목표를 채워 세트마다 ${growth}${word}씩 늘림`);
  }
  if (first) return next({ weight: base, reps: fill(slot.sets, slot.min) }, '첫 기록으로 시작 무게를 정함');

  if (plan.fails + 1 >= FAILS_BEFORE_LIGHTER) {
    const lower = lighterTarget(slot, target);
    return next(lower, `${FAILS_BEFORE_LIGHTER}번 연속 못 채워 ${weighted ? `${lower.weight}kg으로 낮춤` : '횟수를 줄임'}`);
  }
  return { ...next(target, '목표를 못 채워 같은 목표로 다시'), fails: plan.fails + 1 };
}

// 모든 기록을 시간순으로 다시 계산한다. 지난 기록을 고쳐도 목표가 저절로 맞춰진다.
export function buildPlans(sessions, overrides) {
  const events = [
    ...sessions.filter((s) => s.endedAt).map((s) => ({ at: s.startedAt, session: s })),
    ...overrides.map((o) => ({ at: o.at, override: o })),
  ].sort((a, b) => a.at - b.at);
  const plans = new Map();
  for (const { session, override } of events) {
    if (override) {
      const plan = plans.get(override.slotId) || emptyPlan();
      // 오래 쉰 뒤 직접 정한 무게를 다시 낮추지 않게 쉰 날도 새로 센다.
      const lastDate = plan.lastDate && dateKey(override.at);
      plans.set(override.slotId, { target: override.target, fails: 0, harder: false, reason: '직접 정한 목표', lastDate });
      continue;
    }
    for (const entry of session.entries) {
      plans.set(entry.slot.id, evaluate(entry, plans.get(entry.slot.id) || emptyPlan(), session.date));
    }
  }
  return plans;
}

const restedLong = (plan, today) => plan.lastDate !== null && daysBetween(plan.lastDate, today) > LAYOFF_DAYS;

export const reasonFor = (plan, today) =>
  (plan.target && restedLong(plan, today) ? `${LAYOFF_DAYS}일 넘게 쉬어 약 10% 가볍게` : plan.reason);

export function targetFor(slot, plan, today) {
  if (!plan.target) return { weight: null, reps: fill(slot.sets, slot.min) };
  const { weight, reps } = plan.target;
  const target = {
    weight: slot.kind === 'weight' ? weight : null,
    reps: fill(slot.sets, 0).map((_, i) => clamp(reps[i] ?? slot.min, Math.min(slot.min, ...reps), slot.max)),
  };
  return restedLong(plan, today) ? lighterTarget(slot, target) : target;
}

// 다음 세트에 미리 넣어 둘 무게와 횟수. 처음 하는 종목은 방금 세트를 보고 무게를 맞춘다.
export function adviseNext(entry) {
  const { slot, target, sets, first } = entry;
  const reps = target.reps[sets.length] ?? slot.min;
  const last = sets.at(-1);
  if (slot.kind !== 'weight') return { weight: null, reps };
  if (!last) return { weight: target.weight, reps };
  let { weight } = last;
  if (first && last.reps < slot.min) weight = lighterWeight(weight, slot.step);
  else if (first && last.reps > slot.max) weight = roundKg(weight + slot.step);
  return { weight, reps };
}
