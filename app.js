// 시작점: 상태 보관, 저장, 메뉴 이동, 휴식 알림, 업데이트.
import { openStore } from './store.js';
import { newState } from './core/state.js';
import { dateKey } from './core/schedule.js';
import { buildPlans } from './core/progression.js';
import { isPaused, restLeft } from './core/session.js';
import { beep, keepAwake } from './device.js';
import { button, h } from './ui/dom.js';
import * as today from './ui/today.js';
import * as calendar from './ui/calendar.js';
import * as routine from './ui/routine.js';
import * as settings from './ui/settings.js';

const SCREENS = { calendar: ['캘린더', calendar], today: ['오늘', today], routine: ['루틴', routine], settings: ['설정', settings] };
const $ = (id) => document.getElementById(id);

let store;
let state;
let screen = 'today';
let tick = null;
let queue = Promise.resolve();
let alerted = null; // 이미 알린 휴식의 종료 시각
let registration = null;
let updating = false;
let shownDay = null; // 화면이 기준으로 삼은 날짜

const say = (text) => { $('message').textContent = text; };

const app = {
  view: {}, // 지금 화면에서만 쓰는 값. 메뉴를 옮기면 비운다.
  wakeFailed: false,
  getState: () => state,
  now: () => Date.now(),
  today: () => dateKey(Date.now()),
  plansOf: (s) => buildPlans(s.sessions, s.overrides),
  plans: () => app.plansOf(state),
  // 키보드가 안내 글을 가리지 않게 입력을 끝내고 보여 준다.
  say(text) {
    if (text) document.activeElement?.blur();
    say(text);
  },
  redraw: render,
  go(name, view = {}) {
    screen = name;
    app.view = view;
    say('');
    render();
    scrollTo(0, 0);
  },
  // 차례대로 저장하고, 저장까지 됐을 때만 화면을 바꾼다. 실패하면 입력한 값이 화면에 그대로 남는다.
  update(change, { quiet = false } = {}) {
    const job = queue.then(async () => {
      const next = change(state);
      if (next === state) return true;
      try {
        await store.save(next);
      } catch {
        say('저장하지 못했습니다. 입력한 값은 그대로 있으니 다시 눌러 주세요.');
        return false;
      }
      state = next;
      if (!quiet) { say(''); render(); }
      return true;
    });
    queue = job.catch(() => {});
    return job;
  },
};

function render() {
  document.body.className = '';
  const root = $('main');
  root.className = '';
  root.replaceChildren();
  tick = SCREENS[screen][1].render(root, app) || null;
  $('tabs').replaceChildren(...Object.entries(SCREENS).map(([name, [text]]) =>
    button(text, () => app.go(name), { 'aria-current': name === screen ? 'page' : null })));
  renderUpdate();
  stayAwake();
}

async function stayAwake() {
  const { active } = state;
  const on = Boolean(active) && !isPaused(active);
  app.wakeFailed = !(await keepAwake(on));
  tick?.();
}

// 앱을 켜 둔 채 날이 바뀌면 어제 고른 루틴을 버리고 새로 그린다. 운동, 결과, 기록 고치기 중에는 기다린다.
function followDay() {
  const day = app.today();
  if (day === shownDay || state.active || app.view.summaryId || app.view.editing) return;
  shownDay = day;
  if (screen === 'today' || screen === 'calendar') { app.view = {}; render(); }
}

function everySecond() {
  followDay();
  const rest = state.active?.rest;
  if (rest && restLeft(state.active, app.now()) === 0 && alerted !== rest.endsAt) {
    alerted = rest.endsAt;
    if (state.settings.sound) beep();
    if (screen === 'today') render();
    else say('휴식 끝! 오늘 화면에서 다음 세트를 시작하세요.');
  }
  tick?.();
}

function renderUpdate() {
  const ready = registration?.waiting && !state.active;
  $('update').replaceChildren(...(ready ? [h('div', { class: 'notice' },
    h('p', {}, '새 버전이 있어요. 기록과 루틴은 그대로 남습니다.'),
    button('업데이트', () => { updating = true; registration.waiting?.postMessage('update'); }))] : []));
}

async function watchUpdates() {
  if (!('serviceWorker' in navigator)) return;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (updating) location.reload(); });
  try {
    registration = await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' });
  } catch { return; }
  if (!registration) return;
  registration.addEventListener('updatefound', () => {
    registration.installing?.addEventListener('statechange', renderUpdate);
  });
  renderUpdate();
}

function showLoadError(error) {
  $('main').replaceChildren(
    h('h1', {}, '기록을 열지 못했습니다'),
    h('p', {}, '기록은 지우지 않았습니다. 다시 시도하거나 앱을 완전히 닫았다 열어 주세요.'),
    h('p', { class: 'soft' }, String(error?.message || error)),
    button('다시 시도', () => location.reload(), { class: 'primary' }),
  );
}

async function start() {
  try {
    store = await openStore();
    state = (await store.load()) || newState(app.today());
  } catch (error) {
    showLoadError(error);
    return;
  }
  const { active } = state;
  if (active?.rest && restLeft(active, app.now()) === 0) alerted = active.rest.endsAt;
  shownDay = app.today();
  render();
  setInterval(everySecond, 500);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    everySecond();
    stayAwake();
    registration?.update().catch(() => {});
  });
  navigator.storage?.persist?.().catch(() => {});
  watchUpdates();
}

start();
