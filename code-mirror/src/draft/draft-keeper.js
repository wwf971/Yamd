// A draft keeper: where a host keeps text that was typed and not saved yet,
// so that it is still there after a reload, a crash or a closed tab.
// Design: code-mirror/doc/README.md#drafts
//
// The text of a document is the host's (the editor reports a change and
// shows what it is given). A host that saves on a button, not on every
// keystroke, has text between two saves that lives nowhere but in the page.
// The keeper is a small place for it, in the browser:
//
//   const keeper = draftKeeperCreate({ name: 'my-notes' });
//   await keeper.set('vault-1/note-9', { text, base: 12 });     as it is typed (the host decides how often)
//   const draft = await keeper.get('vault-1/note-9');           when the note is opened: { text, base, timeMs, extra } | null
//   await keeper.remove('vault-1/note-9');                      once it is saved, or given up
//   const draftList = await keeper.list('vault-1/');            what is not saved yet: [{ key, text, base, timeMs, extra }]
//
//   key      any text; a host names its documents with it ("{vault}/{note}"), so
//            list(prefix) answers the drafts of one vault
//   text     the text not saved yet
//   base     what the text was typed over: the version, the hash or the time of
//            the saved document the host read. the host compares it when the
//            document is opened again: when the saved one has changed since,
//            the draft and the document differ in two ways, and the host asks
//   timeMs   when the draft was last kept (now, when not given)
//   extra    anything else the host keeps with it (JSON): a name not saved yet
//
// Where it keeps them: IndexedDB; where that is not there or refuses (a
// private window, a blocked store), localStorage; where that refuses too,
// the memory of the page (the drafts are then lost with the page:
// storageKindGet() says which, so a host can tell). A host may hand a
// storage of its own instead ({ get, set, remove, keyList }, all async).

const STORE_NAME = 'draft';
const DB_PREFIX = 'live-editor-draft:';

// ---- storages: get(key) -> value | null, set(key, value), remove(key), keyList(prefix) -> [key] ----

export function draftStorageMemoryCreate() {
  const valueByKey = new Map();
  return {
    kind: 'memory',
    get: async (key) => (valueByKey.has(key) ? structuredCloneOf(valueByKey.get(key)) : null),
    set: async (key, value) => { valueByKey.set(key, structuredCloneOf(value)); },
    remove: async (key) => { valueByKey.delete(key); },
    keyList: async (prefix) => [...valueByKey.keys()].filter((key) => key.startsWith(prefix)).sort(),
  };
}

const structuredCloneOf = (value) => JSON.parse(JSON.stringify(value));

//   storage   a Storage of the browser (localStorage)
export function draftStorageLocalCreate(name, storage) {
  const head = `${DB_PREFIX}${name}:`;
  return {
    kind: 'localStorage',
    async get(key) {
      const text = storage.getItem(head + key);
      if (text === null) return null;
      try {
        return JSON.parse(text);
      } catch {
        return null;
      }
    },
    async set(key, value) {
      storage.setItem(head + key, JSON.stringify(value));
    },
    async remove(key) {
      storage.removeItem(head + key);
    },
    async keyList(prefix) {
      const keyList = [];
      for (let index = 0; index < storage.length; index += 1) {
        const key = storage.key(index);
        if (key !== null && key.startsWith(head + prefix)) keyList.push(key.slice(head.length));
      }
      return keyList.sort();
    },
  };
}

const requestWait = (request) => new Promise((resolve, reject) => {
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error || new Error('the store of drafts refused'));
});

//   factory   an IDBFactory (indexedDB). answers a Promise of the storage: it is
//             rejected when the database cannot be opened
export async function draftStorageIndexedCreate(name, factory) {
  const open = factory.open(`${DB_PREFIX}${name}`, 1);
  open.onupgradeneeded = () => {
    if (!open.result.objectStoreNames.contains(STORE_NAME)) open.result.createObjectStore(STORE_NAME);
  };
  const db = await new Promise((resolve, reject) => {
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => reject(open.error || new Error('the store of drafts could not be opened'));
    open.onblocked = () => reject(new Error('the store of drafts is held by another page'));
  });
  const store = (mode) => db.transaction(STORE_NAME, mode).objectStore(STORE_NAME);
  return {
    kind: 'indexedDB',
    get: async (key) => (await requestWait(store('readonly').get(key))) ?? null,
    set: async (key, value) => { await requestWait(store('readwrite').put(value, key)); },
    remove: async (key) => { await requestWait(store('readwrite').delete(key)); },
    keyList: async (prefix) => {
      const range = prefix === '' ? undefined : globalThis.IDBKeyRange.bound(prefix, `${prefix}￿`);
      return (await requestWait(store('readonly').getAllKeys(range))).map(String);
    },
  };
}

// the first storage of the browser that works: IndexedDB, localStorage, memory
async function draftStorageDefaultGet(name) {
  try {
    if (globalThis.indexedDB) {
      const storage = await draftStorageIndexedCreate(name, globalThis.indexedDB);
      // a store that opens but refuses to write (some private windows) is no store
      await storage.keyList('');
      return storage;
    }
  } catch {
    // the next one
  }
  try {
    const local = globalThis.localStorage;
    if (local) {
      const probe = `${DB_PREFIX}${name}:\u0000probe`;
      local.setItem(probe, '1');
      local.removeItem(probe);
      return draftStorageLocalCreate(name, local);
    }
  } catch {
    // the next one
  }
  return draftStorageMemoryCreate();
}

// a draft as it is kept: what is not text or a number is left out
export function draftNormalize(draft, timeMsNow) {
  const timeMs = Number(draft?.timeMs);
  return {
    text: String(draft?.text ?? ''),
    base: draft?.base === undefined ? null : draft.base,
    timeMs: Number.isFinite(timeMs) && timeMs > 0 ? timeMs : timeMsNow,
    extra: draft?.extra && typeof draft.extra === 'object' ? draft.extra : {},
  };
}

//   name      what the drafts of this host are kept under: two hosts of one
//             origin with two names never see each other's drafts
//   storage   optional: a storage of the host's own, or a Promise of one
//   timeMsGet optional: the clock (tests)
export function draftKeeperCreate({ name, storage, timeMsGet = () => Date.now() } = {}) {
  const nameText = String(name || '').trim();
  if (!/^[\w.-]+$/.test(nameText)) throw new Error(`draftKeeperCreate: "${nameText}" is not a name (letters, digits, "_", "-" and ".")`);
  let storagePromise;
  const storageGet = () => {
    if (!storagePromise) storagePromise = Promise.resolve(storage || draftStorageDefaultGet(nameText));
    return storagePromise;
  };
  const keyCheck = (key) => {
    const text = String(key ?? '');
    if (text === '') throw new Error('a draft needs a key');
    return text;
  };
  return {
    name: nameText,
    // 'indexedDB' | 'localStorage' | 'memory' (lost with the page) | what a storage of the host says
    async storageKindGet() {
      return (await storageGet()).kind || 'host';
    },
    async get(key) {
      const value = await (await storageGet()).get(keyCheck(key));
      return value ? draftNormalize(value, 0) : null;
    },
    async set(key, draft) {
      const value = draftNormalize(draft, timeMsGet());
      await (await storageGet()).set(keyCheck(key), value);
      return value;
    },
    async remove(key) {
      await (await storageGet()).remove(keyCheck(key));
    },
    // the drafts whose key starts with a text ('': all of them), the last kept first
    async list(prefix = '') {
      const store = await storageGet();
      const keyList = await store.keyList(String(prefix ?? ''));
      const draftList = [];
      for (const key of keyList) {
        const value = await store.get(key);
        if (value) draftList.push({ key, ...draftNormalize(value, 0) });
      }
      return draftList.sort((a, b) => b.timeMs - a.timeMs || (a.key < b.key ? -1 : 1));
    },
  };
}
