// 설정: 소리, 백업, 버전.
import { dateKey } from '../core/schedule.js';
import { makeBackup, readBackup } from '../core/state.js';
import { beep, prepareSound, saveFile } from '../device.js';
import { CHANGES, VERSION } from '../version.js';
import { button, dayText, h } from './dom.js';

async function backup(app) {
  const now = app.now();
  try {
    if (!(await saveFile(`workout-backup-${dateKey(now)}.json`, makeBackup(app.getState(), now)))) {
      app.say('백업을 취소했습니다.');
      return;
    }
  } catch {
    app.say('백업 파일을 만들지 못했습니다. 다시 눌러 주세요.');
    return;
  }
  const ok = await app.update((s) => ({ ...s, settings: { ...s.settings, lastBackupAt: now } }));
  if (ok) app.say('백업을 저장했습니다.');
}

async function restore(app, input) {
  const [file] = input.files;
  if (!file) return;
  let next;
  try {
    next = readBackup(await file.text());
  } catch (error) {
    app.say(error.message);
    input.value = '';
    return;
  }
  input.value = '';
  if (!confirm(`운동 기록 ${next.sessions.length}개가 든 백업입니다. 지금 폰의 기록과 루틴을 모두 이 내용으로 바꿀까요?`)) return;
  const ok = await app.update((s) => (s.active ? s : next));
  if (ok) app.say(app.getState() === next ? '백업을 불러왔습니다.' : '운동을 끝낸 뒤 불러와 주세요.');
}

export function render(root, app) {
  const { settings, sessions, active } = app.getState();
  const sound = h('input', { type: 'checkbox', checked: settings.sound });
  sound.addEventListener('change', () => {
    const on = sound.checked;
    app.update((s) => ({ ...s, settings: { ...s.settings, sound: on } })).then((ok) => { if (!ok) sound.checked = !on; });
  });
  const file = h('input', { type: 'file', id: 'restore', accept: '.json,application/json', disabled: Boolean(active), onchange: () => restore(app, file) });
  root.append(
    h('h1', {}, '설정'),
    h('h2', {}, '소리'),
    h('label', { class: 'check' }, sound, '휴식이 끝나면 소리로 알리기'),
    button('소리 들어 보기', () => { prepareSound(); beep(); }),
    h('h2', {}, '내 기록 보기'),
    h('p', {}, '날짜별로 무게, 세트, 횟수를 표로 보고 파일로 저장할 수 있어요.'),
    button('기록 모아 보기', () => app.go('calendar', { records: true })),
    h('h2', {}, '백업'),
    h('p', {}, `운동 기록 ${sessions.length}개가 이 폰에만 있어요. 홈 화면에서 앱을 지우면 기록도 지워지니 일주일에 한 번 백업해 주세요. 백업 파일은 앱이 다시 불러올 때 쓰는 것이라 열어 보면 복잡해 보여요.`),
    h('p', { class: 'soft' }, `마지막 백업: ${settings.lastBackupAt ? dayText(dateKey(settings.lastBackupAt)) : '없음'}`),
    button('백업 저장', () => backup(app), { class: 'primary' }),
    h('h2', {}, '백업 불러오기'),
    active ? h('p', {}, '운동을 끝낸 뒤 불러올 수 있어요.') : '',
    h('label', {}, '백업 파일 고르기', file),
    h('h2', {}, `버전 ${VERSION}`),
    ...CHANGES.map((c) => h('div', {}, h('p', { class: 'soft' }, `${c.version} · ${c.date}`), h('ul', {}, c.items.map((t) => h('li', {}, t))))),
  );
  return null;
}
