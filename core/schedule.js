// 날짜와 요일 일정. 날짜는 'YYYY-MM-DD' 글자로 다룬다.

const pad = (n) => String(n).padStart(2, '0');
const toUtc = (key) => Date.parse(`${key}T00:00:00Z`);
const DAY = 86400000;

export function dateKey(ms) {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export const addDays = (key, n) => new Date(toUtc(key) + n * DAY).toISOString().slice(0, 10);
export const daysBetween = (a, b) => Math.round((toUtc(b) - toUtc(a)) / DAY);

// 월요일 0 ... 일요일 6
export const weekday = (key) => (new Date(toUtc(key)).getUTCDay() + 6) % 7;
export const weekStart = (key) => addDays(key, -weekday(key));

const WEEKDAYS = ['mon', 'tue', 'wed', 'thu'];
const FRI = 4;
const SAT = 5;

const armDoneBefore = (key, sessions) => {
  const monday = weekStart(key);
  return sessions.some((s) => s.endedAt && s.routineId === 'arm' && s.date >= monday && s.date < key);
};

// 팔 운동은 금요일이 기본이고, 금요일이 지나도록 안 했으면 토요일로 옮긴다.
export function scheduledRoutine(key, today, sessions) {
  const day = weekday(key);
  if (day < FRI) return WEEKDAYS[day];
  if (day === FRI) return armDoneBefore(key, sessions) ? null : 'arm';
  if (day === SAT && today >= key) return armDoneBefore(key, sessions) ? null : 'arm';
  return null;
}

export function dayStatus(key, today, sessions, startedOn) {
  const done = sessions.find((s) => s.endedAt && s.date === key);
  if (done) return { type: 'done', routineId: done.routineId, mode: done.mode };
  const routineId = scheduledRoutine(key, today, sessions);
  if (!routineId || key < startedOn) return { type: 'rest', routineId: null, mode: null };
  let type = 'planned';
  if (key < today) type = weekday(key) === FRI ? 'moved' : 'missed';
  return { type, routineId, mode: null };
}
