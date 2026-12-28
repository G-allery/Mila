// Local IndexedDB persistence engine used automatically when Supabase env vars
// are not yet configured, so uploads, audio playback, letters, reordering, and
// draft/publish workflows are 100% functional immediately during development.

import {
  DEFAULT_LETTERS,
  DEFAULT_SCENE_AUDIO,
  DEFAULT_SETTINGS,
  DEFAULT_SOUND_EFFECTS,
  DEFAULT_TEXT_ENTRIES,
} from '../data/defaults';
import type {
  ExperienceSettings,
  GalleryPhoto,
  Letter,
  MusicTrack,
  SceneAudioConfig,
  SoundEffect,
  TextEntry,
} from '../types/cms';

const DB_NAME = 'mark_milly_2027_cms';
const DB_VERSION = 1;
const BLOB_STORE = 'blobs';
const STATE_STORE = 'state';
const STATE_KEY = 'cms_state_v1';
const LOCAL_AUTH_KEY = 'mark_milly_local_admin_session';

export interface LocalCmsState {
  settings: ExperienceSettings;
  textEntries: TextEntry[];
  photos: GalleryPhoto[];
  letters: Letter[];
  tracks: MusicTrack[];
  sceneAudio: SceneAudioConfig[];
  soundEffects: SoundEffect[];
}

function defaultState(): LocalCmsState {
  return {
    settings: { ...DEFAULT_SETTINGS },
    textEntries: DEFAULT_TEXT_ENTRIES.map((t) => ({ ...t })),
    photos: [],
    letters: DEFAULT_LETTERS.map((l) => ({ ...l })),
    tracks: [],
    sceneAudio: DEFAULT_SCENE_AUDIO.map((s) => ({ ...s })),
    soundEffects: DEFAULT_SOUND_EFFECTS.map((s) => ({ ...s })),
  };
}

let dbPromise: Promise<IDBDatabase> | null = null;
const blobUrlCache = new Map<string, string>();

function resetDbConnection() {
  dbPromise = null;
}

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(BLOB_STORE)) {
        db.createObjectStore(BLOB_STORE);
      }
      if (!db.objectStoreNames.contains(STATE_STORE)) {
        db.createObjectStore(STATE_STORE);
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onclose = resetDbConnection;
      db.onversionchange = () => {
        try {
          db.close();
        } catch {
          // ignore
        }
        resetDbConnection();
      };
      resolve(db);
    };
    req.onerror = () => {
      resetDbConnection();
      reject(req.error);
    };
    req.onblocked = () => {
      resetDbConnection();
    };
  });
  return dbPromise;
}

// Auto-reopen IndexedDB connection cleanly if browser closed it in the background
async function withDb<T>(fn: (db: IDBDatabase) => Promise<T>): Promise<T> {
  try {
    const db = await openDb();
    return await fn(db);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (
      msg.includes('closing') ||
      msg.includes('InvalidStateError') ||
      msg.includes('closed')
    ) {
      resetDbConnection();
      const db = await openDb();
      return await fn(db);
    }
    throw err;
  }
}

export async function putLocalBlob(key: string, blob: Blob): Promise<string> {
  await withDb(
    (db) =>
      new Promise<void>((resolve, reject) => {
        const tx = db.transaction(BLOB_STORE, 'readwrite');
        tx.objectStore(BLOB_STORE).put(blob, key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      })
  );
  const oldUrl = blobUrlCache.get(key);
  if (oldUrl) URL.revokeObjectURL(oldUrl);
  const url = URL.createObjectURL(blob);
  blobUrlCache.set(key, url);
  return url;
}

export async function getLocalBlobUrl(key: string): Promise<string | null> {
  const cached = blobUrlCache.get(key);
  if (cached) return cached;
  const blob = await withDb(
    (db) =>
      new Promise<Blob | undefined>((resolve, reject) => {
        const tx = db.transaction(BLOB_STORE, 'readonly');
        const req = tx.objectStore(BLOB_STORE).get(key);
        req.onsuccess = () => resolve(req.result as Blob | undefined);
        req.onerror = () => reject(req.error);
      })
  );
  if (!blob) return null;
  const url = URL.createObjectURL(blob);
  blobUrlCache.set(key, url);
  return url;
}

export async function deleteLocalBlob(key: string): Promise<void> {
  await withDb(
    (db) =>
      new Promise<void>((resolve, reject) => {
        const tx = db.transaction(BLOB_STORE, 'readwrite');
        tx.objectStore(BLOB_STORE).delete(key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      })
  );
  const oldUrl = blobUrlCache.get(key);
  if (oldUrl) {
    URL.revokeObjectURL(oldUrl);
    blobUrlCache.delete(key);
  }
}

export async function loadLocalState(): Promise<LocalCmsState> {
  try {
    const raw = await withDb(
      (db) =>
        new Promise<LocalCmsState | undefined>((resolve, reject) => {
          const tx = db.transaction(STATE_STORE, 'readonly');
          const req = tx.objectStore(STATE_STORE).get(STATE_KEY);
          req.onsuccess = () => resolve(req.result as LocalCmsState | undefined);
          req.onerror = () => reject(req.error);
        })
    );
    if (!raw) {
      const fresh = defaultState();
      await saveLocalState(fresh);
      return fresh;
    }
    const textMap = new Map(raw.textEntries.map((t) => [t.key, t]));
    for (const def of DEFAULT_TEXT_ENTRIES) {
      if (!textMap.has(def.key)) textMap.set(def.key, { ...def });
    }
    raw.textEntries = Array.from(textMap.values()).sort((a, b) => a.display_order - b.display_order);

    for (const p of raw.photos) {
      if (p.image_path.startsWith('local:')) {
        const u = await getLocalBlobUrl(p.image_path);
        if (u) p.image_url = u;
      }
      if (p.thumbnail_path?.startsWith('local:')) {
        const t = await getLocalBlobUrl(p.thumbnail_path);
        if (t) p.thumbnail_url = t;
      }
    }
    for (const tr of raw.tracks) {
      if (tr.storage_path.startsWith('local:')) {
        const u = await getLocalBlobUrl(tr.storage_path);
        if (u) tr.public_url = u;
      }
    }
    for (const sfx of raw.soundEffects) {
      if (sfx.storage_path?.startsWith('local:')) {
        const u = await getLocalBlobUrl(sfx.storage_path);
        if (u) sfx.public_url = u;
      }
    }
    return raw;
  } catch {
    return defaultState();
  }
}

export async function saveLocalState(state: LocalCmsState): Promise<void> {
  await withDb(
    (db) =>
      new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STATE_STORE, 'readwrite');
        tx.objectStore(STATE_STORE).put(state, STATE_KEY);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      })
  );
  try {
    localStorage.setItem('mark_milly_last_update', String(Date.now()));
  } catch {
    // ignore quota errors
  }
}

export function getLocalAdminSession(): { email: string; displayName: string } | null {
  try {
    const raw = localStorage.getItem(LOCAL_AUTH_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function setLocalAdminSession(session: { email: string; displayName: string } | null): void {
  try {
    if (session) localStorage.setItem(LOCAL_AUTH_KEY, JSON.stringify(session));
    else localStorage.removeItem(LOCAL_AUTH_KEY);
  } catch {
    // ignore
  }
}
