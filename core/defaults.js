// 첫 실행 때 넣어 주는 기본 루틴. 폰에서 이미 쓰고 있는 루틴은 여기를 고쳐도 바뀌지 않는다.

// 무게 종목: [이름, 세트, 최저, 최고, 휴식(초), 증가 단위(kg), 단위 글, 준비 세트]
const weight = (name, sets, min, max, rest, step, unit = '', warmup = false) =>
  ({ name, kind: 'weight', sets, min, max, rest, step, unit, warmup });
const reps = (name, sets = 3, min = 8, max = 20, rest = 75, unit = '') =>
  ({ name, kind: 'reps', sets, min, max, rest, step: 0, unit, warmup: false });
const hold = (name, sets, min, max, rest) =>
  ({ name, kind: 'hold', sets, min, max, rest, step: 5, unit: '', warmup: false });

const ONE = '한 손';
const SIDE = '한쪽';

const ROUTINES = [
  {
    id: 'mon', title: '가슴+삼두', short: '가',
    gym: [
      weight('벤치프레스', 4, 8, 12, 150, 2.5, '', true),
      weight('인클라인 덤벨프레스', 3, 8, 12, 120, 2, ONE),
      weight('케이블 플라이', 3, 12, 15, 75, 2.5),
      weight('케이블 푸시다운', 3, 10, 15, 75, 2.5),
      weight('케이블 크런치', 3, 12, 20, 60, 2.5),
    ],
    home: [reps('푸시업'), reps('발 올린 푸시업'), reps('의자 딥스'), reps('크런치')],
  },
  {
    id: 'tue', title: '등+이두', short: '등',
    gym: [
      weight('랫풀다운', 4, 8, 12, 120, 5, '', true),
      weight('바벨 로우', 3, 8, 12, 150, 2.5, '', true),
      weight('시티드 케이블 로우', 3, 8, 12, 120, 5),
      weight('덤벨 컬', 3, 8, 12, 75, 1, ONE),
      reps('행잉 레그레이즈', 3, 8, 15, 60),
    ],
    home: [reps('턱걸이'), reps('수건 로우'), reps('슈퍼맨'), reps('레그레이즈')],
  },
  {
    id: 'wed', title: '하체+복근', short: '하',
    gym: [
      weight('스쿼트', 4, 6, 10, 180, 2.5, '', true),
      weight('루마니안 데드리프트', 3, 8, 12, 150, 2.5, '', true),
      weight('레그프레스', 3, 10, 15, 120, 5),
      weight('레그컬', 3, 10, 15, 75, 5),
      hold('플랭크', 3, 30, 60, 60),
    ],
    home: [reps('스쿼트'), reps('불가리안 스쿼트', 3, 8, 20, 75, SIDE), reps('힙브릿지'), hold('플랭크', 3, 20, 60, 75)],
  },
  {
    id: 'thu', title: '어깨+가슴 보조', short: '어',
    gym: [
      weight('덤벨 숄더프레스', 4, 8, 12, 120, 2, ONE, true),
      weight('사이드 레터럴 레이즈', 4, 12, 20, 60, 1, ONE),
      weight('리어 델트 플라이', 3, 12, 20, 60, 1, ONE),
      weight('머신 체스트프레스', 3, 8, 12, 120, 5),
      reps('리버스 크런치', 3, 12, 20, 60),
    ],
    home: [reps('파이크 푸시업'), reps('푸시업'), reps('엎드려 Y 레이즈'), reps('리버스 크런치')],
  },
  {
    id: 'arm', title: '팔 집중', short: '팔',
    gym: [
      weight('클로즈그립 벤치프레스', 3, 8, 12, 120, 2.5, '', true),
      weight('바벨 컬', 3, 8, 12, 90, 2.5),
      weight('케이블 오버헤드 익스텐션', 3, 10, 15, 75, 2.5),
      weight('인클라인 덤벨 컬', 3, 10, 15, 75, 1, ONE),
      weight('해머 컬', 3, 10, 15, 60, 1, ONE),
      weight('케이블 크런치', 3, 12, 20, 60, 2.5),
    ],
    home: [reps('좁은 푸시업'), reps('의자 딥스'), reps('가방 컬'), reps('크런치')],
  },
];

const withIds = (list, prefix) =>
  list.map((slot, i) => ({ id: `${prefix}-${i + 1}`, ...slot, abs: i === list.length - 1 }));

export function defaultRoutines() {
  return ROUTINES.map((r) => ({
    id: r.id, title: r.title, short: r.short,
    gym: withIds(r.gym, `${r.id}-gym`),
    home: withIds(r.home, `${r.id}-home`),
  }));
}
