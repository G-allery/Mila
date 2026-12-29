// Unified persistent Analytics Repository
// - Production: Supabase PostgreSQL with strict admin-only RLS + SECURITY DEFINER ingest RPC
// - Local preview mode (when Supabase env vars are absent): persistent IndexedDB store
// - ZERO dummy/fake data! When empty, returns empty arrays.

import type {
  AnalyticsDataset,
  AnalyticsSettings,
  IngestBatchPayload,
  SessionDetailBundle,
  VisitorEvent,
  VisitorFrameInteraction,
  VisitorPinAttempt,
  VisitorProfile,
  VisitorReplay,
  VisitorSession,
} from '../types/analytics';
import { getSupabase } from './supabase';

const LOCAL_IDB_NAME = 'mark_milly_2027_analytics';
const LOCAL_IDB_VERSION = 1;
const LOCAL_STORE = 'data';
const LOCAL_KEY = 'analytics_v1';

interface LocalAnalyticsStore {
  profiles: Record<string, VisitorProfile>;
  sessions: Record<string, VisitorSession>;
  events: Record<string, VisitorEvent>;
  replays: Record<string, VisitorReplay>;
  frames: Record<string, VisitorFrameInteraction>;
  pinAttempts: Record<string, VisitorPinAttempt>;
  settings: AnalyticsSettings;
}

const defaultAnalyticsSettings = (): AnalyticsSettings => ({
  id: 'default',
  retention_days: 0,
  auto_cleanup_enabled: false,
  last_cleanup_at: null,
  updated_at: new Date().toISOString(),
});

const emptyLocalStore = (): LocalAnalyticsStore => ({
  profiles: {},
  sessions: {},
  events: {},
  replays: {},
  frames: {},
  pinAttempts: {},
  settings: defaultAnalyticsSettings(),
});

let localDbPromise: Promise<IDBDatabase> | null = null;

function openLocalDb(): Promise<IDBDatabase> {
  if (localDbPromise) return localDbPromise;
  localDbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(LOCAL_IDB_NAME, LOCAL_IDB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(LOCAL_STORE)) db.createObjectStore(LOCAL_STORE);
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onclose = () => {
        localDbPromise = null;
      };
      db.onversionchange = () => {
        try {
          db.close();
        } catch {
          // ignore
        }
        localDbPromise = null;
      };
      resolve(db);
    };
    req.onerror = () => {
      localDbPromise = null;
      reject(req.error);
    };
  });
  return localDbPromise;
}

async function withLocalDb<T>(fn: (db: IDBDatabase) => Promise<T>): Promise<T> {
  try {
    const db = await openLocalDb();
    return await fn(db);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('closing') || msg.includes('closed') || msg.includes('InvalidStateError')) {
      localDbPromise = null;
      const db = await openLocalDb();
      return await fn(db);
    }
    throw err;
  }
}

async function readLocalStore(): Promise<LocalAnalyticsStore> {
  try {
    const raw = await withLocalDb(
      (db) =>
        new Promise<LocalAnalyticsStore | undefined>((resolve, reject) => {
          const tx = db.transaction(LOCAL_STORE, 'readonly');
          const r = tx.objectStore(LOCAL_STORE).get(LOCAL_KEY);
          r.onsuccess = () => resolve(r.result as LocalAnalyticsStore | undefined);
          r.onerror = () => reject(r.error);
        })
    );
    return raw ? { ...emptyLocalStore(), ...raw } : emptyLocalStore();
  } catch {
    return emptyLocalStore();
  }
}

async function writeLocalStore(store: LocalAnalyticsStore): Promise<void> {
  await withLocalDb(
    (db) =>
      new Promise<void>((resolve, reject) => {
        const tx = db.transaction(LOCAL_STORE, 'readwrite');
        tx.objectStore(LOCAL_STORE).put(store, LOCAL_KEY);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      })
  );
  try {
    localStorage.setItem('mark_milly_analytics_update', String(Date.now()));
  } catch {
    // ignore quota errors
  }
}

let lastIngestError: string | null = null;
export function getLastIngestError(): string | null {
  return lastIngestError;
}

// -----------------------------------------------------------------------------
// PUBLIC INGESTION (Supabase RPC with keepalive support, or local IndexedDB)
// -----------------------------------------------------------------------------
export async function ingestVisitorBatch(
  payload: IngestBatchPayload,
  keepalive = false
): Promise<boolean> {
  const sb = getSupabase();
  if (sb) {
    try {
      if (keepalive) {
        const url = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim();
        const key = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim();
        const bodyStr = JSON.stringify({ payload });
        // Only use fetch keepalive when body fits safely under the browser 64 KB limit
        if (url && key && bodyStr.length < 58_000) {
          const res = await fetch(`${url}/rest/v1/rpc/ingest_visitor_batch`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              apikey: key,
              Authorization: `Bearer ${key}`,
            },
            body: bodyStr,
            keepalive: true,
          });
          if (!res.ok) {
            lastIngestError = `HTTP ${res.status}: ${await res.text().catch(() => 'Ingest error')}`;
            console.warn('[Analytics] Keepalive ingest failed:', lastIngestError);
            return false;
          }
          lastIngestError = null;
          return true;
        }
      }
      const { error } = await sb.rpc('ingest_visitor_batch', { payload });
      if (error) {
        lastIngestError = `${error.code ? `[${error.code}] ` : ''}${error.message}`;
        console.warn('[Analytics] Ingest failed:', lastIngestError);
        return false;
      }
      // Best-effort sync of expansion metrics if expansion_migration.sql is installed
      void sb
        .rpc('update_expansion_metrics', {
          p_session_id: payload.session.id,
          p_metrics: {
            letter_open_count: payload.session.letter_open_count || 0,
            letter_total_seconds: payload.session.letter_total_seconds || 0,
            letter_active_seconds: payload.session.letter_active_seconds || 0,
            letter_pause_count: payload.session.letter_pause_count || 0,
            letter_max_progress: payload.session.letter_max_progress || 0,
            letter_reached_bottom: Boolean(payload.session.letter_reached_bottom),
            letter_reveal_completed: Boolean(payload.session.letter_reveal_completed),
            letter_replay_count: payload.session.letter_replay_count || 0,
            letter_seal_broken: Boolean(payload.session.letter_seal_broken),
            letter_first_opened_at: payload.session.letter_first_opened_at || null,
            letter_last_opened_at: payload.session.letter_last_opened_at || null,
            cinema_entered: Boolean(payload.session.cinema_entered),
            cinema_completed: Boolean(payload.session.cinema_completed),
            cinema_movie_started: Boolean(payload.session.cinema_movie_started),
            cinema_movie_completed: Boolean(payload.session.cinema_movie_completed),
            cinema_movie_seconds: payload.session.cinema_movie_seconds || 0,
            cinema_replay_count: payload.session.cinema_replay_count || 0,
            cinema_pov_completed: Boolean(payload.session.cinema_pov_completed),
            conversation_entered: Boolean(payload.session.conversation_entered),
            conversation_completed: Boolean(payload.session.conversation_completed),
            conversation_seconds: payload.session.conversation_seconds || 0,
            conversation_collections_opened: payload.session.conversation_collections_opened || 0,
            conversation_screenshots_viewed: payload.session.conversation_screenshots_viewed || 0,
            final_room_unlocked: Boolean(payload.session.final_room_unlocked),
            final_room_entered: Boolean(payload.session.final_room_entered),
            train_boarded: Boolean(payload.session.train_boarded),
            train_departed: Boolean(payload.session.train_departed),
            train_arrived: Boolean(payload.session.train_arrived),
            train_completed: Boolean(payload.session.train_completed),
            train_seconds: payload.session.train_seconds || 0,
          },
        })
        .then(() => undefined, () => undefined);
      lastIngestError = null;
      return true;
    } catch (err) {
      lastIngestError = err instanceof Error ? err.message : String(err);
      return false;
    }
  }

  // Local IndexedDB ingestion fallback (identical semantics, deduped!)
  try {
    const store = await readLocalStore();
    const s = payload.session;
    const isNewSession = !store.sessions[s.id];
    const nowIso = new Date().toISOString();

    const prevProf = store.profiles[s.visitor_id];
    store.profiles[s.visitor_id] = prevProf
      ? {
          ...prevProf,
          last_seen_at: nowIso,
          total_sessions: prevProf.total_sessions + (isNewSession ? 1 : 0),
          last_device_type: s.device_type,
          last_browser: s.browser,
          last_os: s.os,
        }
      : {
          visitor_id: s.visitor_id,
          first_seen_at: s.entry_at,
          last_seen_at: nowIso,
          total_sessions: 1,
          total_replays: 0,
          total_completed: 0,
          last_device_type: s.device_type,
          last_browser: s.browser,
          last_os: s.os,
        };

    const prev = store.sessions[s.id];
    store.sessions[s.id] = prev
      ? {
          ...prev,
          ...s,
          last_heartbeat_at: nowIso,
          duration_seconds: Math.max(prev.duration_seconds, s.duration_seconds),
          active_seconds: Math.max(prev.active_seconds, s.active_seconds),
          idle_seconds: Math.max(prev.idle_seconds, s.idle_seconds),
          longest_idle_seconds: Math.max(prev.longest_idle_seconds, s.longest_idle_seconds),
          experience_completed: prev.experience_completed || s.experience_completed,
          status: prev.experience_completed || s.experience_completed ? 'Completed' : s.status,
          completed_at: prev.completed_at || s.completed_at,
          experience_started: prev.experience_started || s.experience_started,
          experience_started_at: prev.experience_started_at || s.experience_started_at,
          was_refreshed: prev.was_refreshed || s.was_refreshed,
          refresh_count: Math.max(prev.refresh_count, s.refresh_count),
          replay_count: Math.max(prev.replay_count, s.replay_count),
          no_click_count: Math.max(prev.no_click_count || 0, s.no_click_count || 0),
          frame16_opened: prev.frame16_opened || s.frame16_opened,
          frame16_attempted: prev.frame16_attempted || s.frame16_attempted,
          frame16_unlocked: prev.frame16_unlocked || s.frame16_unlocked,
          frame16_first_try_success: prev.frame16_first_try_success || s.frame16_first_try_success,
          frame16_viewed_after_unlock:
            prev.frame16_viewed_after_unlock || s.frame16_viewed_after_unlock,
          frame16_attempt_count: Math.max(prev.frame16_attempt_count, s.frame16_attempt_count),
          frame16_wrong_count: Math.max(prev.frame16_wrong_count, s.frame16_wrong_count),
          frame16_success_count: Math.max(prev.frame16_success_count, s.frame16_success_count),
          frame16_view_seconds: Math.max(prev.frame16_view_seconds, s.frame16_view_seconds),
          journey_steps:
            s.journey_steps.length >= prev.journey_steps.length
              ? s.journey_steps
              : prev.journey_steps,
        }
      : { ...s, last_heartbeat_at: nowIso };

    for (const ev of payload.events) {
      if (!store.events[ev.client_event_id]) {
        store.events[ev.client_event_id] = {
          ...ev,
          id: ev.client_event_id,
          session_id: s.id,
        };
      }
    }

    for (const rep of payload.replays) {
      const existing = store.replays[rep.client_replay_id];
      store.replays[rep.client_replay_id] = existing
        ? {
            ...existing,
            ...rep,
            duration_seconds: Math.max(existing.duration_seconds, rep.duration_seconds),
            frames_visited:
              rep.frames_visited.length >= existing.frames_visited.length
                ? rep.frames_visited
                : existing.frames_visited,
          }
        : { ...rep, id: rep.client_replay_id, session_id: s.id };
    }

    for (const fi of payload.frames) {
      const key = `${s.id}:${fi.frame_number}`;
      const existing = store.frames[key];
      store.frames[key] = existing
        ? {
            ...existing,
            ...fi,
            frame_title: fi.frame_title || existing.frame_title,
            open_count: Math.max(existing.open_count, fi.open_count),
            revisit_count: Math.max(existing.revisit_count, fi.revisit_count),
            total_seconds: Math.max(existing.total_seconds, fi.total_seconds),
            longest_seconds: Math.max(existing.longest_seconds, fi.longest_seconds),
            skipped: fi.open_count > 0 ? false : existing.skipped || fi.skipped,
            returned: existing.returned || fi.returned,
            completed_interaction: existing.completed_interaction || fi.completed_interaction,
            open_timestamps:
              fi.open_timestamps.length >= existing.open_timestamps.length
                ? fi.open_timestamps
                : existing.open_timestamps,
          }
        : { ...fi, id: key, session_id: s.id };
    }

    for (const pa of payload.pin_attempts) {
      if (!store.pinAttempts[pa.client_attempt_id]) {
        store.pinAttempts[pa.client_attempt_id] = {
          ...pa,
          id: pa.client_attempt_id,
          session_id: s.id,
        };
      }
    }

    // Recompute profile rollups
    const visitorSessions = Object.values(store.sessions).filter(
      (x) => x.visitor_id === s.visitor_id
    );
    store.profiles[s.visitor_id].total_replays = visitorSessions.reduce(
      (sum, x) => sum + x.replay_count,
      0
    );
    store.profiles[s.visitor_id].total_completed = visitorSessions.filter(
      (x) => x.experience_completed
    ).length;

    await writeLocalStore(store);
    return true;
  } catch {
    return false;
  }
}

// -----------------------------------------------------------------------------
// ADMIN-ONLY READS (Protected by Supabase RLS!)
// -----------------------------------------------------------------------------
export async function loadAnalyticsDataset(): Promise<AnalyticsDataset> {
  const sb = getSupabase();
  if (sb) {
    const [profilesRes, sessionsRes, eventsRes, replaysRes, framesRes, pinRes, settingsRes] =
      await Promise.all([
        sb.from('visitor_profiles').select('*').order('last_seen_at', { ascending: false }),
        sb.from('visitor_sessions').select('*').order('entry_at', { ascending: false }),
        sb.from('visitor_events').select('*').order('occurred_at', { ascending: false }).limit(2000),
        sb.from('visitor_replays').select('*').order('started_at', { ascending: true }),
        sb.from('visitor_frame_interactions').select('*').order('frame_number', { ascending: true }),
        sb.from('visitor_pin_attempts').select('*').order('attempted_at', { ascending: true }),
        sb.from('analytics_settings').select('*').eq('id', 'default').maybeSingle(),
      ]);

    const firstErr =
      sessionsRes.error ||
      eventsRes.error ||
      profilesRes.error ||
      replaysRes.error ||
      framesRes.error ||
      pinRes.error;
    if (firstErr) {
      throw new Error(
        firstErr.message.includes('does not exist') || firstErr.message.includes('schema cache')
          ? 'Analytics tables are not yet created in Supabase. Run supabase/analytics_migration.sql in SQL Editor (click "Run without RLS" if prompted).'
          : firstErr.message
      );
    }

    return {
      profiles: (profilesRes.data || []) as VisitorProfile[],
      sessions: ((sessionsRes.data || []) as VisitorSession[]).map((s) => ({
        ...s,
        no_click_count: s.no_click_count || 0,
        journey_steps: Array.isArray(s.journey_steps) ? s.journey_steps : [],
      })),
      events: (eventsRes.data || []) as VisitorEvent[],
      replays: (replaysRes.data || []) as VisitorReplay[],
      frames: (framesRes.data || []) as VisitorFrameInteraction[],
      pinAttempts: (pinRes.data || []) as VisitorPinAttempt[],
      settings: (settingsRes.data as AnalyticsSettings | null) || defaultAnalyticsSettings(),
      storageMode: 'supabase',
    };
  }

  const store = await readLocalStore();
  return {
    profiles: Object.values(store.profiles).sort((a, b) =>
      b.last_seen_at.localeCompare(a.last_seen_at)
    ),
    sessions: Object.values(store.sessions).sort((a, b) => b.entry_at.localeCompare(a.entry_at)),
    events: Object.values(store.events).sort((a, b) => b.occurred_at.localeCompare(a.occurred_at)),
    replays: Object.values(store.replays).sort((a, b) => a.started_at.localeCompare(b.started_at)),
    frames: Object.values(store.frames).sort((a, b) => a.frame_number - b.frame_number),
    pinAttempts: Object.values(store.pinAttempts).sort((a, b) =>
      a.attempted_at.localeCompare(b.attempted_at)
    ),
    settings: store.settings || defaultAnalyticsSettings(),
    storageMode: 'local',
  };
}

export function extractSessionDetail(
  dataset: AnalyticsDataset,
  sessionId: string
): SessionDetailBundle | null {
  const session = dataset.sessions.find((s) => s.id === sessionId);
  if (!session) return null;
  return {
    session,
    events: dataset.events
      .filter((e) => e.session_id === sessionId)
      .sort((a, b) => a.occurred_at.localeCompare(b.occurred_at)),
    replays: dataset.replays
      .filter((r) => r.session_id === sessionId)
      .sort((a, b) => a.replay_number - b.replay_number || a.started_at.localeCompare(b.started_at)),
    frames: dataset.frames
      .filter((f) => f.session_id === sessionId)
      .sort((a, b) => a.frame_number - b.frame_number),
    pinAttempts: dataset.pinAttempts
      .filter((p) => p.session_id === sessionId)
      .sort((a, b) => a.attempt_number - b.attempt_number),
  };
}

// -----------------------------------------------------------------------------
// ADMIN LOG MANAGEMENT (Single delete, Bulk delete, Delete all, Retention)
// -----------------------------------------------------------------------------
export async function deleteSessions(sessionIds: string[]): Promise<void> {
  if (!sessionIds.length) return;
  const sb = getSupabase();
  if (sb) {
    const { error } = await sb.from('visitor_sessions').delete().in('id', sessionIds);
    if (error) throw new Error(error.message);
    return;
  }
  const store = await readLocalStore();
  const idSet = new Set(sessionIds);
  for (const id of idSet) delete store.sessions[id];
  for (const [k, v] of Object.entries(store.events)) if (idSet.has(v.session_id)) delete store.events[k];
  for (const [k, v] of Object.entries(store.replays)) if (idSet.has(v.session_id)) delete store.replays[k];
  for (const [k, v] of Object.entries(store.frames)) if (idSet.has(v.session_id)) delete store.frames[k];
  for (const [k, v] of Object.entries(store.pinAttempts)) if (idSet.has(v.session_id)) delete store.pinAttempts[k];
  // Clean up orphan profiles
  const remainingVisitors = new Set(Object.values(store.sessions).map((s) => s.visitor_id));
  for (const vid of Object.keys(store.profiles)) {
    if (!remainingVisitors.has(vid)) delete store.profiles[vid];
  }
  await writeLocalStore(store);
}

export async function deleteAllAnalyticsLogs(): Promise<void> {
  const sb = getSupabase();
  if (sb) {
    const { error } = await sb
      .from('visitor_sessions')
      .delete()
      .neq('id', '00000000-0000-0000-0000-000000000000');
    if (error) throw new Error(error.message);
    await sb
      .from('visitor_profiles')
      .delete()
      .neq('visitor_id', '00000000-0000-0000-0000-000000000000');
    return;
  }
  const store = await readLocalStore();
  await writeLocalStore({
    ...emptyLocalStore(),
    settings: store.settings || defaultAnalyticsSettings(),
  });
}

export async function saveAnalyticsSettings(
  next: Pick<AnalyticsSettings, 'retention_days' | 'auto_cleanup_enabled'>
): Promise<AnalyticsSettings> {
  const updated: AnalyticsSettings = {
    id: 'default',
    retention_days: Math.max(0, Math.min(3650, Math.round(next.retention_days))),
    auto_cleanup_enabled: Boolean(next.auto_cleanup_enabled),
    last_cleanup_at: null,
    updated_at: new Date().toISOString(),
  };
  const sb = getSupabase();
  if (sb) {
    const { data, error } = await sb
      .from('analytics_settings')
      .upsert(updated, { onConflict: 'id' })
      .select()
      .single();
    if (error) throw new Error(error.message);
    return data as AnalyticsSettings;
  }
  const store = await readLocalStore();
  store.settings = { ...store.settings, ...updated, last_cleanup_at: store.settings.last_cleanup_at };
  await writeLocalStore(store);
  return store.settings;
}

export async function runAnalyticsRetentionCleanup(): Promise<number> {
  const sb = getSupabase();
  if (sb) {
    const { data, error } = await sb.rpc('apply_analytics_retention');
    if (error) throw new Error(error.message);
    return Number(data || 0);
  }
  const store = await readLocalStore();
  if (!store.settings.auto_cleanup_enabled || store.settings.retention_days <= 0) return 0;
  const cutoff = Date.now() - store.settings.retention_days * 86400 * 1000;
  const expiredIds = Object.values(store.sessions)
    .filter((s) => new Date(s.entry_at).getTime() < cutoff)
    .map((s) => s.id);
  if (expiredIds.length > 0) {
    await deleteSessions(expiredIds);
  }
  const fresh = await readLocalStore();
  fresh.settings.last_cleanup_at = new Date().toISOString();
  await writeLocalStore(fresh);
  return expiredIds.length;
}
