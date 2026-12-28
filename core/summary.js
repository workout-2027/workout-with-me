// 기록과 목표를 사람이 읽는 글로 바꾸고, 사용자가 적은 루틴 값을 검사한다.
import { baseWeight, roundKg } from './progression.js';
import { parseNumber } from './session.js';

export const wordOf = (slot) => (slot.kind === 'hold' ? '초' : '회');
const prefix = (slot) => (slot.unit ? `${slot.unit} ` : '');

export function amount(slot, weight, reps) {
  if (slot.kind !== 'weight') return `${prefix(slot)}${reps}${wordOf(slot)}`;
  return `${weight === null ? '무게 정하기' : `${prefix(slot)}${weight}kg`} × ${reps}회`;
}

export function setsText({ slot, sets }) {
  if (slot.kind !== 'weight') return `${prefix(slot)}${sets.map((s) => s.reps).join('/')}${wordOf(slot)}`;
  const groups = [];
  for (const s of sets) {
    if (groups.at(-1)?.weight === s.weight) groups.at(-1).reps.push(s.reps);
    else groups.push({ weight: s.weight, reps: [s.reps] });
  }
  return prefix(slot) + groups.map((g) => `${g.weight}kg ${g.reps.join('/')}`).join(', ');
}

export function targetText(slot, target) {
  if (slot.kind === 'weight' && target.weight === null) return `무게 정하기 ${target.reps.join('/')}`;
  return setsText({ slot, sets: target.reps.map((reps) => ({ weight: target.weight, reps })) });
}

export function clockText(seconds) {
  const two = (n) => String(n).padStart(2, '0');
  const h = Math.floor(seconds / 3600);
  const m = Math.floor(seconds / 60) % 60;
  return h ? `${h}:${two(m)}:${two(seconds % 60)}` : `${m}:${two(seconds % 60)}`;
}

export function lastEntry(sessions, slotId, before) {
  let found = null;
  let at = -Infinity;
  for (const s of sessions) {
    if (!s.endedAt || s.startedAt >= before || s.startedAt <= at) continue;
    const entry = s.entries.find((e) => e.slot.id === slotId && e.sets.length);
    if (entry) { found = entry; at = s.startedAt; }
  }
  return found;
}

export function improvements(session, sessions) {
  const total = (e) => e.sets.reduce((sum, s) => sum + s.reps, 0);
  return session.entries.filter((e) => e.sets.length).flatMap((e) => {
    const old = lastEntry(sessions, e.slot.id, session.startedAt);
    if (!old) return [];
    const heavier = e.slot.kind === 'weight' ? baseWeight(e.sets) - baseWeight(old.sets) : 0;
    if (heavier > 0) return [`${e.slot.name}: 무게 ${roundKg(heavier)}kg 증가`];
    const more = total(e) - total(old);
    return heavier === 0 && more > 0 ? [`${e.slot.name}: 총 ${more}${wordOf(e.slot)} 증가`] : [];
  });
}

export function warmupText(slot, weight) {
  if (!slot.warmup) return '';
  if (weight === null) return '준비 세트: 가벼운 무게로 2세트 먼저 하세요';
  const part = (rate) => `${prefix(slot)}${roundKg(Math.max(slot.step, Math.round((weight * rate) / slot.step) * slot.step))}kg`;
  return `준비 세트: ${part(0.5)} × 8회, ${part(0.75)} × 5회`;
}

// 문제가 있으면 안내 글, 없으면 null.
export function checkSlot(slot) {
  if (!slot.name.trim()) return '종목 이름을 적어 주세요.';
  if (!(slot.sets >= 1 && slot.sets <= 10)) return '세트는 1~10 사이로 적어 주세요.';
  if (!(slot.min >= 1 && slot.max >= 1)) return '횟수는 1 이상으로 적어 주세요.';
  if (slot.min > slot.max) return '최저 횟수가 최고 횟수보다 큽니다.';
  if (slot.rest === null || slot.rest > 600) return '휴식은 0~600초 사이로 적어 주세요.';
  if (slot.kind === 'hold' && !(Number.isInteger(slot.step) && slot.step > 0)) return '늘리는 시간은 1초 이상의 정수로 적어 주세요.';
  if (slot.kind !== 'reps' && !(slot.step > 0)) return '증가 단위를 확인해 주세요.';
  return null;
}

// '10/9/8/8' 또는 '10'. 잘못 적었으면 null.
export function parseReps(text, sets) {
  const list = text.split('/').map((part) => parseNumber(part, 'reps'));
  if (list.some((n) => !n)) return null;
  if (list.length === 1) return Array.from({ length: sets }, () => list[0]);
  return list.length === sets ? list : null;
}
