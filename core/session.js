// 운동 진행: 세트 완료, 휴식, 일시정지, 종료. 모든 함수는 새 운동 객체를 돌려주고 받은 것은 바꾸지 않는다.
import { dateKey } from './schedule.js';
import { adviseNext, emptyPlan, targetFor } from './progression.js';

const STALE_MS = 12 * 60 * 60 * 1000;

const makeEntry = (slot, plan, today) => ({
  slot: structuredClone(slot),
  target: targetFor(slot, plan, today),
  first: plan.lastDate === null || plan.target === null,
  sets: [],
  status: 'todo',
});

const setEntry = (s, i, change) => s.entries.map((e, n) => (n === i ? { ...e, ...change } : e));
const openPause = (s) => s.pauses.find((p) => p.to === null);
// 멈춰 있으면 멈춘 시각에 머문다.
const clock = (s, now) => openPause(s)?.from ?? now;

export function startSession(routine, mode, plans, now) {
  const date = dateKey(now);
  return {
    id: String(now), date, routineId: routine.id, title: routine.title, mode,
    startedAt: now, endedAt: null, pauses: [],
    entries: routine[mode].map((slot) => makeEntry(slot, plans.get(slot.id) || emptyPlan(), date)),
    index: 0, rest: null, note: '',
  };
}

// setIndex가 지금 할 세트와 다르거나 이미 휴식 중이면 두 번 누른 것으로 보고 무시한다.
export function completeSet(s, setIndex, { weight, reps }, now) {
  const entry = s.entries[s.index];
  if (!entry || s.rest || openPause(s) || entry.sets.length !== setIndex) return s;
  const sets = [...entry.sets, { weight, reps, at: now }];
  const done = sets.length >= entry.target.reps.length;
  const index = done ? s.index + 1 : s.index;
  const rest = index < s.entries.length ? { endsAt: now + entry.slot.rest * 1000, total: entry.slot.rest } : null;
  return { ...s, entries: setEntry(s, s.index, { sets, status: done ? 'done' : 'todo' }), index, rest };
}

const lastDone = (s) => {
  let found = -1;
  s.entries.forEach((e, i) => { if (e.sets.length && (found < 0 || e.sets.at(-1).at >= s.entries[found].sets.at(-1).at)) found = i; });
  return found;
};

export function undoSet(s) {
  const i = lastDone(s);
  if (i < 0) return s;
  const entries = s.entries.map((e, n) => {
    if (n === i) return { ...e, sets: e.sets.slice(0, -1), status: 'todo' };
    return n > i ? { ...e, status: 'todo' } : e;
  });
  return { ...s, entries, index: i, rest: null };
}

const leave = (s, status) =>
  (s.entries[s.index] ? { ...s, entries: setEntry(s, s.index, { status }), index: s.index + 1, rest: null } : s);

export const skipEntry = (s) => leave(s, s.entries[s.index]?.sets.length ? 'done' : 'skipped');
export const stopForPain = (s) => leave(s, 'pain');

export function swapEntry(s, slot, plan, today) {
  const current = s.entries[s.index];
  if (!current) return s;
  const entries = [...s.entries];
  const added = makeEntry(slot, plan, today);
  if (current.sets.length === 0) entries[s.index] = added;
  else entries.splice(s.index, 1, { ...current, status: 'done' }, added);
  return { ...s, entries, index: current.sets.length ? s.index + 1 : s.index, rest: null };
}

export function adjustRest(s, seconds, now) {
  if (!s.rest) return s;
  const t = clock(s, now);
  const endsAt = Math.max(t, Math.max(t, s.rest.endsAt) + seconds * 1000);
  return { ...s, rest: { endsAt, total: Math.max(s.rest.total, Math.ceil((endsAt - t) / 1000)) } };
}
export const endRest = (s) => ({ ...s, rest: null });

export const pause = (s, now) => (openPause(s) ? s : { ...s, pauses: [...s.pauses, { from: now, to: null }] });

export function resume(s, now) {
  const open = openPause(s);
  if (!open) return s;
  const pauses = s.pauses.map((p) => (p === open ? { ...p, to: now } : p));
  const rest = s.rest && s.rest.endsAt > open.from ? { ...s.rest, endsAt: s.rest.endsAt + (now - open.from) } : s.rest;
  return { ...s, pauses, rest };
}

function close(s, endedAt) {
  const pauses = s.pauses.filter((p) => p.from < endedAt).map((p) => ({ from: p.from, to: Math.min(p.to ?? endedAt, endedAt) }));
  const entries = s.entries.map((e) => (e.status === 'todo' ? { ...e, status: e.sets.length ? 'done' : 'skipped' } : e));
  return { ...s, pauses, entries, rest: null, endedAt };
}
export const finish = (s, now) => close(s, now);
export function finishAtLastSet(s) {
  const i = lastDone(s);
  return close(s, i < 0 ? s.startedAt : s.entries[i].sets.at(-1).at);
}

export const isPaused = (s) => Boolean(openPause(s));
export const isStale = (s, now) => now - s.startedAt > STALE_MS;
export const restLeft = (s, now) => (s.rest ? Math.max(0, Math.ceil((s.rest.endsAt - clock(s, now)) / 1000)) : 0);

export function elapsed(s, now) {
  const end = s.endedAt ?? now;
  const paused = s.pauses.reduce((sum, p) => sum + ((p.to ?? end) - p.from), 0);
  return Math.max(0, Math.floor((end - s.startedAt - paused) / 1000));
}

export function nextUp(s) {
  const entry = s.entries[s.index];
  return entry ? { entry, setNumber: entry.sets.length + 1, ...adviseNext(entry) } : null;
}

// 화면에 적은 글자를 숫자로. 잘못된 값이면 null.
export function parseNumber(text, kind) {
  const clean = String(text).trim().replace(',', '.');
  if (kind !== 'weight') return /^\d{1,3}$/.test(clean) ? Number(clean) : null;
  const value = /^\d{1,3}(\.\d{1,2})?$/.test(clean) ? Number(clean) : 0;
  return value > 0 ? value : null;
}
