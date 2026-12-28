// 운동 기록을 사람이 보기 좋은 표로 정리한다.
import { weekday } from './schedule.js';
import { elapsed } from './session.js';
import { clockText, wordOf } from './summary.js';

const DAYS = '월화수목금토일';

// 같은 무게끼리 묶는다. 처음 쓴 무게부터 차례대로 보여 준다.
export function recordRows({ slot, sets }) {
  const groups = new Map();
  for (const s of sets) groups.set(s.weight, [...(groups.get(s.weight) || []), s.reps]);
  const unit = slot.unit ? `${slot.unit} ` : '';
  return [...groups].map(([weight, reps]) => ({
    weight: weight === null ? '맨몸' : `${unit}${weight}kg`,
    sets: `${reps.length}세트`,
    reps: `${weight === null ? unit : ''}${reps.join('/')}${wordOf(slot)}`,
  }));
}

export function reportDays(sessions) {
  return sessions.filter((s) => s.endedAt).sort((a, b) => b.startedAt - a.startedAt).map((s) => {
    const [y, m, d] = s.date.split('-').map(Number);
    const done = s.entries.filter((e) => e.sets.length);
    const total = done.reduce((n, e) => n + e.sets.length, 0);
    return {
      id: s.id,
      heading: `${y}년 ${m}월 ${d}일 ${DAYS[weekday(s.date)]}요일`,
      about: [s.title, s.mode === 'home' && '맨몸', clockText(elapsed(s)), `${total}세트`].filter(Boolean).join(' · '),
      note: s.note,
      exercises: done.map((e) => ({ name: `${e.slot.name}${e.status === 'pain' ? ' (통증으로 중단)' : ''}`, rows: recordRows(e) })),
    };
  });
}

const safe = (text) => String(text).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export function reportHtml(sessions) {
  const days = reportDays(sessions).map((d) => `<h2>${safe(d.heading)}</h2>
<p>${safe(d.about)}</p>
<table><tr><th>종목</th><th>무게</th><th>세트</th><th>횟수</th></tr>
${d.exercises.flatMap((e) => e.rows.map((r, i) => `<tr><td>${i ? '' : safe(e.name)}</td><td>${safe(r.weight)}</td><td>${r.sets}</td><td>${safe(r.reps)}</td></tr>`)).join('\n')}
</table>${d.note ? `\n<p>느낀 점: ${safe(d.note)}</p>` : ''}`);
  return `<!DOCTYPE html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>운동 기록</title>
<style>body{font:16px/1.5 -apple-system,"Malgun Gothic",sans-serif;max-width:640px;margin:0 auto;padding:16px;color:#111;background:#fff}h2{font-size:19px;margin:28px 0 0}p{margin:4px 0 8px;color:#555}table{width:100%;border-collapse:collapse}th,td{border:1px solid #ccc;padding:6px 8px;text-align:left;word-break:keep-all}th{background:#eef7f0}</style>
</head><body><h1>운동 기록</h1>
${days.join('\n')}
</body></html>
`;
}
