// 저장 장치(어댑터). 모든 어댑터는 같은 5개 메서드만 가진다:
//   getAll(collection) / get(collection, id) / put(collection, obj) / remove(collection, id) / clear(collection)
// 나중에 클라우드(예: Supabase)로 옮길 때는 같은 메서드를 가진 어댑터를 하나 더 만들어
// app.js 에서 createRepo(new SupabaseAdapter(...)) 로 바꿔 끼우면 된다.

// jobs = 현장/건 (js/lib/job.js 참고)
export const COLLECTIONS = ['clients', 'jobs', 'quotes', 'tax', 'meta'];

/** 브라우저 IndexedDB 에 저장 (기본) */
export class IndexedDbAdapter {
  constructor(dbName = 'jinju-aluminum') {
    this.dbName = dbName;
    this._db = null;
  }

  _open() {
    if (this._db) return this._db;
    this._db = new Promise((resolve, reject) => {
      const req = indexedDB.open(this.dbName, 2); // 새 컬렉션이 생기면 숫자를 올린다
      req.onupgradeneeded = () => {
        const db = req.result;
        for (const c of COLLECTIONS) if (!db.objectStoreNames.contains(c)) db.createObjectStore(c, { keyPath: 'id' });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return this._db;
  }

  async _run(collection, mode, fn) {
    const db = await this._open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(collection, mode);
      const req = fn(tx.objectStore(collection));
      tx.oncomplete = () => resolve(req?.result);
      tx.onerror = () => reject(tx.error);
    });
  }

  getAll(c) { return this._run(c, 'readonly', (s) => s.getAll()); }
  get(c, id) { return this._run(c, 'readonly', (s) => s.get(id)); }
  async put(c, obj) { await this._run(c, 'readwrite', (s) => s.put(obj)); return obj; }
  remove(c, id) { return this._run(c, 'readwrite', (s) => s.delete(id)); }
  clear(c) { return this._run(c, 'readwrite', (s) => s.clear()); }
}

/** 메모리에만 저장 (테스트용, IndexedDB 가 없는 환경 대비) */
export class MemoryAdapter {
  constructor() {
    this.data = Object.fromEntries(COLLECTIONS.map((c) => [c, new Map()]));
  }
  async getAll(c) { return [...this.data[c].values()].map((x) => structuredClone(x)); }
  async get(c, id) { const v = this.data[c].get(id); return v ? structuredClone(v) : undefined; }
  async put(c, obj) { this.data[c].set(obj.id, structuredClone(obj)); return obj; }
  async remove(c, id) { this.data[c].delete(id); }
  async clear(c) { this.data[c].clear(); }
}
