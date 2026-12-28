// 저장하는 상태의 모양, 검사, 형식 옮기기, 백업.
import { defaultRoutines } from './defaults.js';

export const SCHEMA = 1;
const BACKUP_MS = 7 * 86400000;
const BAD_FILE = '백업 파일을 읽을 수 없습니다.';
const NEWER = '더 새로운 버전의 백업입니다. 앱을 먼저 업데이트하세요.';

export const newState = (today) => ({
  schema: SCHEMA, startedOn: today, routines: defaultRoutines(),
  sessions: [], active: null, overrides: [], settings: { sound: true, lastBackupAt: null },
});

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isText = (v) => typeof v === 'string';
const isNumber = (v) => Number.isFinite(v) && v >= 0;
const orNull = (check) => (v) => v === null || check(v);
const isBool = (v) => typeof v === 'boolean';
const isDate = (v) => isText(v) && /^\d{4}-\d{2}-\d{2}$/.test(v);
const oneOf = (...list) => (v) => list.includes(v);
const shape = (fields) => (v) => isObject(v) && Object.entries(fields).every(([key, check]) => check(v[key]));
const list = (check, min = 0) => (v) => Array.isArray(v) && v.length >= min && v.every(check);

const isSlot = shape({
  id: isText, name: isText, kind: oneOf('weight', 'reps', 'hold'), sets: isNumber, min: isNumber, max: isNumber,
  rest: isNumber, step: isNumber, unit: isText, warmup: isBool, abs: isBool,
});
const isTarget = shape({ weight: orNull(isNumber), reps: list(isNumber, 1) });
const isSession = shape({
  id: isText, date: isDate, routineId: isText, title: isText, mode: oneOf('gym', 'home'), startedAt: isNumber,
  endedAt: orNull(isNumber), pauses: list(shape({ from: isNumber, to: orNull(isNumber) })), index: isNumber,
  rest: orNull(shape({ endsAt: isNumber, total: isNumber })), note: isText,
  entries: list(shape({
    slot: isSlot, target: isTarget, first: isBool, status: oneOf('todo', 'done', 'skipped', 'pain'),
    sets: list(shape({ weight: orNull(isNumber), reps: isNumber, at: isNumber })),
  })),
});
const FIELDS = {
  schema: oneOf(SCHEMA), startedOn: isDate,
  routines: list(shape({ id: isText, title: isText, short: isText, gym: list(isSlot), home: list(isSlot) }), 1),
  sessions: list(isSession), active: orNull(isSession),
  overrides: list(shape({ slotId: isText, at: isNumber, target: isTarget })),
  settings: shape({ sound: isBool, lastBackupAt: orNull(isNumber) }),
};

export function validateState(value) {
  if (!isObject(value)) return ['state'];
  return Object.keys(FIELDS).filter((key) => !FIELDS[key](value[key]));
}

// 저장 형식을 바꿀 때는 SCHEMA를 올리고, 여기에 이전 형식에서 옮기는 단계를 더한다.
export function migrate(value) {
  if (isObject(value) && value.schema > SCHEMA) throw new Error(NEWER);
  const problems = validateState(value);
  if (problems.length) throw new Error(`저장된 기록의 형식이 잘못됐습니다: ${problems.join(', ')}`);
  return structuredClone(value);
}

export const makeBackup = (state, now) => JSON.stringify({ app: 'workout-app', savedAt: now, state });

export function readBackup(text) {
  try {
    const data = JSON.parse(text);
    if (data.app !== 'workout-app') throw new Error(BAD_FILE);
    return migrate(data.state);
  } catch (error) {
    throw new Error(error.message === NEWER ? NEWER : BAD_FILE);
  }
}

export function backupDue(state, now) {
  const since = state.settings.lastBackupAt ?? new Date(`${state.startedOn}T00:00:00`).getTime();
  return state.sessions.length > 0 && now - since > BACKUP_MS;
}
