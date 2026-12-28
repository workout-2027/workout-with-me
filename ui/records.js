// 기록 모아 보기: 날짜별로 종목, 무게, 세트, 횟수를 표로 보여 주고 파일로 저장한다.
import { reportDays, reportHtml } from '../core/report.js';
import { saveFile } from '../device.js';
import { button, h } from './dom.js';

async function save(app) {
  try {
    const done = await saveFile(`운동기록-${app.today()}.html`, reportHtml(app.getState().sessions), 'text/html');
    app.say(done ? '파일로 저장했습니다.' : '저장을 취소했습니다.');
  } catch {
    app.say('파일을 만들지 못했습니다. 다시 눌러 주세요.');
  }
}

const table = (day) => h('table', {},
  h('tr', {}, ['종목', '무게', '세트', '횟수'].map((t) => h('th', {}, t))),
  day.exercises.flatMap((e) => e.rows.map((r, i) =>
    h('tr', {}, h('td', {}, i ? '' : e.name), h('td', {}, r.weight), h('td', {}, r.sets), h('td', {}, r.reps)))));

export function render(root, app) {
  const days = reportDays(app.getState().sessions);
  root.append(
    h('h1', {}, '운동 기록 모음'),
    h('div', { class: 'row' }, button('캘린더로 돌아가기', () => app.go('calendar'))),
    days.length ? button('보기 좋은 파일로 저장', () => save(app), { class: 'primary' }) : h('p', {}, '아직 기록이 없습니다.'),
    ...days.map((d) => h('section', { class: 'report' },
      h('h2', {}, d.heading), h('p', { class: 'soft' }, d.about), table(d), d.note && h('p', {}, `느낀 점: ${d.note}`))),
  );
  return null;
}
