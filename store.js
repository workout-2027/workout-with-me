// 폰 안의 저장소(IndexedDB). 상태 전체를 한 번에 써서 일부만 저장되는 일이 없게 한다.
import { migrate, SCHEMA } from './core/state.js';

const DB = 'workout-app';
const TABLE = 'state';

const open = () => new Promise((resolve, reject) => {
  const request = indexedDB.open(DB, 1);
  request.onupgradeneeded = () => request.result.createObjectStore(TABLE);
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});

function run(db, mode, work) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(TABLE, mode);
    const request = work(tx.objectStore(TABLE));
    tx.oncomplete = () => resolve(request.result);
    tx.onabort = () => reject(tx.error || new Error('저장이 취소됐습니다.'));
  });
}

export async function openStore() {
  let db = await open();
  let queue = Promise.resolve();

  // 앱이 오래 쉬면 연결이 끊길 수 있어 한 번 다시 연다.
  async function withRetry(mode, work) {
    try {
      return await run(db, mode, work);
    } catch {
      db = await open();
      return run(db, mode, work);
    }
  }

  return {
    // 저장된 것이 없으면 null, 읽지 못하면 오류.
    async load() {
      const saved = await withRetry('readonly', (t) => t.get('current'));
      if (saved === undefined) return null;
      const state = migrate(saved);
      if (saved.schema !== SCHEMA) await withRetry('readwrite', (t) => t.put(saved, 'previous'));
      return state;
    },
    save(state) {
      const job = queue.then(() => withRetry('readwrite', (t) => t.put(state, 'current')));
      queue = job.catch(() => {});
      return job;
    },
  };
}
