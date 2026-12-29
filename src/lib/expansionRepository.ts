// Unified Repository for The Last Memories Expansion:
// - Vintage Cinema Config & Movie Uploads
// - Conversation Collections, Messages, Screenshots & Import Batches
// - Expansion / Completion / Train 2026 Memory Settings
// - Admin Audit Logs (NEVER stores passwords, tokens, or message bodies!)
// Supports Supabase PostgreSQL + Storage AND persistent Local IndexedDB fallback.

import type {
  AdminAuditLog,
  CinemaConfig,
  ConversationCollection,
  ConversationImportBatch,
  ConversationMessage,
  ConversationScreenshot,
  ExpansionBundle,
  ExpansionSettings,
} from '../types/expansion';
import { deleteLocalBlob, getLocalBlobUrl, putLocalBlob } from './localDb';
import { getSupabase } from './supabase';

const LOCAL_IDB_NAME = 'mark_milly_2027_expansion';
const LOCAL_IDB_VERSION = 1;
const STORE = 'data';
const KEY = 'expansion_v1';

const uid = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `exp_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;

const defaultCinema = (): CinemaConfig => ({
  id: 'default',
  video_title: 'Our Film',
  video_url: null,
  video_path: null,
  video_mime_type: null,
  video_size_bytes: null,
  video_duration_seconds: null,
  aspect_ratio: 1.778,
  autoplay_enabled: true,
  is_published: true,
  updated_at: new Date().toISOString(),
});

const defaultExpansionSettings = (): ExpansionSettings => ({
  id: 'default',
  hub_enabled: true,
  cinema_enabled: true,
  conversation_enabled: true,
  train_enabled: true,
  require_both_rooms: true,
  conversation_completion_mode: 'end_of_collection',
  train_memory_photo_ids: [],
  updated_at: new Date().toISOString(),
});

interface LocalExpansionState {
  cinema: CinemaConfig;
  settings: ExpansionSettings;
  collections: ConversationCollection[];
  messages: ConversationMessage[];
  screenshots: ConversationScreenshot[];
  imports: ConversationImportBatch[];
  auditLogs: AdminAuditLog[];
}

const emptyLocal = (): LocalExpansionState => ({
  cinema: defaultCinema(),
  settings: defaultExpansionSettings(),
  collections: [],
  messages: [],
  screenshots: [],
  imports: [],
  auditLogs: [],
});

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(LOCAL_IDB_NAME, LOCAL_IDB_VERSION);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE)) {
        req.result.createObjectStore(STORE);
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onclose = () => {
        dbPromise = null;
      };
      resolve(db);
    };
    req.onerror = () => {
      dbPromise = null;
      reject(req.error);
    };
  });
  return dbPromise;
}

async function readLocal(): Promise<LocalExpansionState> {
  try {
    const db = await openDb();
    const raw = await new Promise<LocalExpansionState | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readonly');
      const r = tx.objectStore(STORE).get(KEY);
      r.onsuccess = () => resolve(r.result as LocalExpansionState | undefined);
      r.onerror = () => reject(r.error);
    });
    const st: LocalExpansionState = raw ? { ...emptyLocal(), ...raw } : emptyLocal();

    // Hydrate local blob URLs
    if (st.cinema.video_path?.startsWith('local:')) {
      const u = await getLocalBlobUrl(st.cinema.video_path);
      if (u) st.cinema.video_url = u;
    }
    for (const sc of st.screenshots) {
      if (sc.image_path.startsWith('local:')) {
        const u = await getLocalBlobUrl(sc.image_path);
        if (u) sc.image_url = u;
      }
    }
    for (const m of st.messages) {
      if (m.media_path?.startsWith('local:')) {
        const u = await getLocalBlobUrl(m.media_path);
        if (u) m.media_url = u;
      }
    }
    return st;
  } catch {
    return emptyLocal();
  }
}

async function writeLocal(st: LocalExpansionState): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(st, KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  try {
    localStorage.setItem('mark_milly_expansion_update', String(Date.now()));
  } catch {
    // ignore
  }
}

// -----------------------------------------------------------------------------
// ADMIN AUDIT LOGGING (Never records passwords, tokens, or message bodies!)
// -----------------------------------------------------------------------------
export async function logAdminAction(
  action: string,
  entityType: string,
  entityId: string | null = null,
  metadata: Record<string, unknown> = {}
): Promise<void> {
  try {
    // Strip any potential sensitive keys defensively
    const safeMeta: Record<string, unknown> = { ...metadata };
    for (const bad of ['password', 'pin', 'token', 'secret', 'body', 'message', 'text', 'raw_text']) {
      delete safeMeta[bad];
    }
    const sb = getSupabase();
    if (sb) {
      const { data: userRes } = await sb.auth.getUser();
      const user = userRes?.user;
      await sb.from('admin_audit_logs').insert({
        admin_user_id: user?.id || null,
        admin_email: user?.email || '',
        action,
        entity_type: entityType,
        entity_id: entityId,
        metadata: safeMeta,
      });
      return;
    }
    const st = await readLocal();
    st.auditLogs.unshift({
      id: uid(),
      admin_user_id: 'local-admin',
      admin_email: 'local@preview',
      action,
      entity_type: entityType,
      entity_id: entityId,
      metadata: safeMeta,
      created_at: new Date().toISOString(),
    });
    st.auditLogs = st.auditLogs.slice(0, 500);
    await writeLocal(st);
  } catch {
    // audit failures must never block admin saves
  }
}

export async function loadAdminAuditLogs(): Promise<AdminAuditLog[]> {
  const sb = getSupabase();
  if (sb) {
    const { data, error } = await sb
      .from('admin_audit_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(300);
    if (error) return [];
    return (data || []) as AdminAuditLog[];
  }
  return (await readLocal()).auditLogs;
}

// -----------------------------------------------------------------------------
// LOAD FULL EXPANSION BUNDLE (Public: published only | Draft Preview: all)
// -----------------------------------------------------------------------------
export async function loadExpansionBundle(includeDrafts = false): Promise<ExpansionBundle> {
  const sb = getSupabase();
  if (sb) {
    const [cinRes, setRes, colRes, msgRes, scrRes] = await Promise.all([
      sb.from('cinema_config').select('*').eq('id', 'default').maybeSingle(),
      sb.from('expansion_settings').select('*').eq('id', 'default').maybeSingle(),
      includeDrafts
        ? sb.from('conversation_collections').select('*').order('display_order', { ascending: true })
        : sb
            .from('conversation_collections')
            .select('*')
            .eq('is_published', true)
            .order('display_order', { ascending: true }),
      includeDrafts
        ? sb.from('conversation_messages').select('*').order('display_order', { ascending: true })
        : sb
            .from('conversation_messages')
            .select('*')
            .eq('is_published', true)
            .order('display_order', { ascending: true }),
      includeDrafts
        ? sb.from('conversation_screenshots').select('*').order('display_order', { ascending: true })
        : sb
            .from('conversation_screenshots')
            .select('*')
            .eq('is_published', true)
            .order('display_order', { ascending: true }),
    ]);

    return {
      cinema: (cinRes.data as CinemaConfig | null) || defaultCinema(),
      settings: (setRes.data as ExpansionSettings | null) || defaultExpansionSettings(),
      collections: (colRes.data || []) as ConversationCollection[],
      messages: (msgRes.data || []) as ConversationMessage[],
      screenshots: (scrRes.data || []) as ConversationScreenshot[],
      storageMode: 'supabase',
    };
  }

  const st = await readLocal();
  const collections = [...st.collections]
    .filter((c) => includeDrafts || c.is_published)
    .sort((a, b) => a.display_order - b.display_order);
  const pubColIds = new Set(collections.map((c) => c.id));
  const messages = [...st.messages]
    .filter((m) => includeDrafts || (m.is_published && pubColIds.has(m.collection_id)))
    .sort((a, b) => a.display_order - b.display_order);
  const screenshots = [...st.screenshots]
    .filter((s) => includeDrafts || s.is_published)
    .sort((a, b) => a.display_order - b.display_order);

  return {
    cinema: st.cinema,
    settings: st.settings,
    collections,
    messages,
    screenshots,
    storageMode: 'local',
  };
}

// -----------------------------------------------------------------------------
// CINEMA CONFIG & VIDEO UPLOAD
// -----------------------------------------------------------------------------
export async function probeVideoMeta(file: File): Promise<{ duration: number; aspect: number }> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const v = document.createElement('video');
    v.preload = 'metadata';
    v.onloadedmetadata = () => {
      const dur = Number.isFinite(v.duration) ? Number(v.duration.toFixed(2)) : 0;
      const asp = v.videoWidth > 0 && v.videoHeight > 0 ? Number((v.videoWidth / v.videoHeight).toFixed(3)) : 1.778;
      URL.revokeObjectURL(url);
      resolve({ duration: dur, aspect: asp });
    };
    v.onerror = () => {
      URL.revokeObjectURL(url);
      resolve({ duration: 0, aspect: 1.778 });
    };
    v.src = url;
  });
}

export async function uploadCinemaVideo(file: File, title: string): Promise<CinemaConfig> {
  if (!/^video\/(mp4|webm|quicktime|ogg)$/i.test(file.type) && !/\.(mp4|webm|mov|ogg)$/i.test(file.name)) {
    throw new Error('Please upload an MP4, WebM, MOV, or OGG video file.');
  }
  if (file.size > 150 * 1024 * 1024) {
    throw new Error('Video must be 150 MB or smaller.');
  }
  const meta = await probeVideoMeta(file);
  const ext = file.name.split('.').pop()?.toLowerCase() || 'mp4';
  const nowIso = new Date().toISOString();

  const sb = getSupabase();
  if (sb) {
    const path = `movie_${Date.now()}.${ext}`;
    const { error: upErr } = await sb.storage.from('cinema').upload(path, file, {
      contentType: file.type || 'video/mp4',
      upsert: true,
    });
    if (upErr) throw new Error(upErr.message);
    const { data: pub } = sb.storage.from('cinema').getPublicUrl(path);
    const next: CinemaConfig = {
      id: 'default',
      video_title: title || file.name.replace(/\.[^.]+$/, ''),
      video_url: pub.publicUrl,
      video_path: path,
      video_mime_type: file.type || 'video/mp4',
      video_size_bytes: file.size,
      video_duration_seconds: meta.duration,
      aspect_ratio: meta.aspect,
      autoplay_enabled: true,
      is_published: true,
      updated_at: nowIso,
    };
    const { data, error } = await sb.from('cinema_config').upsert(next).select().single();
    if (error) throw new Error(error.message);
    await logAdminAction('cinema_video_uploaded', 'cinema_config', 'default', {
      size_bytes: file.size,
      duration_seconds: meta.duration,
    });
    return data as CinemaConfig;
  }

  const key = `local:cinema_${Date.now()}`;
  const url = await putLocalBlob(key, file);
  const st = await readLocal();
  if (st.cinema.video_path?.startsWith('local:')) {
    await deleteLocalBlob(st.cinema.video_path).catch(() => {});
  }
  st.cinema = {
    ...st.cinema,
    video_title: title || file.name.replace(/\.[^.]+$/, ''),
    video_url: url,
    video_path: key,
    video_mime_type: file.type || 'video/mp4',
    video_size_bytes: file.size,
    video_duration_seconds: meta.duration,
    aspect_ratio: meta.aspect,
    updated_at: nowIso,
  };
  await writeLocal(st);
  await logAdminAction('cinema_video_uploaded', 'cinema_config', 'default', {
    size_bytes: file.size,
    duration_seconds: meta.duration,
  });
  return st.cinema;
}

export async function saveCinemaConfig(patch: Partial<CinemaConfig>): Promise<CinemaConfig> {
  const nowIso = new Date().toISOString();
  const sb = getSupabase();
  if (sb) {
    const { data, error } = await sb
      .from('cinema_config')
      .upsert({ id: 'default', ...patch, updated_at: nowIso })
      .select()
      .single();
    if (error) throw new Error(error.message);
    await logAdminAction('cinema_settings_changed', 'cinema_config', 'default', {
      is_published: patch.is_published,
    });
    return data as CinemaConfig;
  }
  const st = await readLocal();
  st.cinema = { ...st.cinema, ...patch, updated_at: nowIso };
  await writeLocal(st);
  await logAdminAction('cinema_settings_changed', 'cinema_config', 'default', {
    is_published: patch.is_published,
  });
  return st.cinema;
}

export async function deleteCinemaVideo(): Promise<CinemaConfig> {
  const sb = getSupabase();
  if (sb) {
    const { data: cur } = await sb.from('cinema_config').select('video_path').eq('id', 'default').maybeSingle();
    if (cur?.video_path) {
      await sb.storage.from('cinema').remove([cur.video_path]).catch(() => {});
    }
    const { data, error } = await sb
      .from('cinema_config')
      .upsert({
        id: 'default',
        video_url: null,
        video_path: null,
        video_mime_type: null,
        video_size_bytes: null,
        video_duration_seconds: null,
        updated_at: new Date().toISOString(),
      })
      .select()
      .single();
    if (error) throw new Error(error.message);
    await logAdminAction('cinema_video_deleted', 'cinema_config', 'default');
    return data as CinemaConfig;
  }
  const st = await readLocal();
  if (st.cinema.video_path?.startsWith('local:')) {
    await deleteLocalBlob(st.cinema.video_path).catch(() => {});
  }
  st.cinema = { ...defaultCinema(), video_title: st.cinema.video_title };
  await writeLocal(st);
  await logAdminAction('cinema_video_deleted', 'cinema_config', 'default');
  return st.cinema;
}

// -----------------------------------------------------------------------------
// EXPANSION SETTINGS (Completion modes & Train memory photos)
// -----------------------------------------------------------------------------
export async function saveExpansionSettings(patch: Partial<ExpansionSettings>): Promise<ExpansionSettings> {
  const nowIso = new Date().toISOString();
  const sb = getSupabase();
  if (sb) {
    const { data, error } = await sb
      .from('expansion_settings')
      .upsert({ id: 'default', ...patch, updated_at: nowIso })
      .select()
      .single();
    if (error) throw new Error(error.message);
    await logAdminAction('completion_settings_changed', 'expansion_settings', 'default', {
      require_both_rooms: patch.require_both_rooms,
      conversation_completion_mode: patch.conversation_completion_mode,
    });
    return data as ExpansionSettings;
  }
  const st = await readLocal();
  st.settings = { ...st.settings, ...patch, updated_at: nowIso };
  await writeLocal(st);
  await logAdminAction('completion_settings_changed', 'expansion_settings', 'default', {
    require_both_rooms: patch.require_both_rooms,
    conversation_completion_mode: patch.conversation_completion_mode,
  });
  return st.settings;
}

// -----------------------------------------------------------------------------
// CONVERSATION COLLECTIONS CRUD
// -----------------------------------------------------------------------------
export async function saveCollection(
  input: Partial<ConversationCollection> & { name: string }
): Promise<ConversationCollection> {
  const nowIso = new Date().toISOString();
  const isNew = !input.id;
  const sb = getSupabase();
  if (sb) {
    const row = {
      id: input.id || uid(),
      name: input.name.trim(),
      description: (input.description || '').trim(),
      cover_url: input.cover_url ?? null,
      cover_path: input.cover_path ?? null,
      display_order: input.display_order ?? 0,
      is_opening: Boolean(input.is_opening),
      is_published: Boolean(input.is_published),
      updated_at: nowIso,
    };
    const { data, error } = await sb
      .from('conversation_collections')
      .upsert(row)
      .select()
      .single();
    if (error) throw new Error(error.message);
    await logAdminAction(
      isNew ? 'collection_created' : 'collection_edited',
      'conversation_collection',
      row.id,
      { is_published: row.is_published }
    );
    return data as ConversationCollection;
  }
  const st = await readLocal();
  const row: ConversationCollection = {
    id: input.id || uid(),
    name: input.name.trim(),
    description: (input.description || '').trim(),
    cover_url: input.cover_url ?? null,
    cover_path: input.cover_path ?? null,
    display_order: input.display_order ?? st.collections.length,
    is_opening: Boolean(input.is_opening),
    is_published: Boolean(input.is_published),
    created_at: nowIso,
    updated_at: nowIso,
  };
  const idx = st.collections.findIndex((c) => c.id === row.id);
  if (idx >= 0) st.collections[idx] = { ...st.collections[idx], ...row };
  else st.collections.push(row);
  await writeLocal(st);
  await logAdminAction(
    isNew ? 'collection_created' : 'collection_edited',
    'conversation_collection',
    row.id,
    { is_published: row.is_published }
  );
  return row;
}

export async function deleteCollection(id: string): Promise<void> {
  const sb = getSupabase();
  if (sb) {
    const { error } = await sb.from('conversation_collections').delete().eq('id', id);
    if (error) throw new Error(error.message);
  } else {
    const st = await readLocal();
    st.collections = st.collections.filter((c) => c.id !== id);
    st.messages = st.messages.filter((m) => m.collection_id !== id);
    st.screenshots = st.screenshots.filter((s) => s.collection_id !== id);
    await writeLocal(st);
  }
  await logAdminAction('collection_deleted', 'conversation_collection', id);
}

// -----------------------------------------------------------------------------
// CONVERSATION MESSAGES CRUD + SAFE IMPORT (Duplicate Detection, Draft First!)
// -----------------------------------------------------------------------------
export async function importConversationMessages(params: {
  sourceType: 'paste' | 'txt' | 'screenshot';
  sourceName: string;
  collectionId: string;
  messages: Array<
    Pick<
      ConversationMessage,
      'sender' | 'sender_side' | 'body' | 'sent_at_label' | 'date_group' | 'sent_timestamp' | 'dedupe_hash'
    > & { source_screenshot_id?: string | null }
  >;
  skipDuplicates?: boolean;
}): Promise<{ importedCount: number; duplicateCount: number; batchId: string }> {
  const nowIso = new Date().toISOString();
  const batchId = uid();
  const skipDupes = params.skipDuplicates !== false;

  const sb = getSupabase();
  if (sb) {
    // Load existing dedupe hashes inside target collection
    const { data: existingRows } = await sb
      .from('conversation_messages')
      .select('dedupe_hash, display_order')
      .eq('collection_id', params.collectionId);
    const hashSet = new Set((existingRows || []).map((r) => r.dedupe_hash).filter(Boolean));
    let nextOrder =
      (existingRows || []).reduce((max, r) => Math.max(max, Number(r.display_order || 0)), -1) + 1;

    const toInsert: Array<Record<string, unknown>> = [];
    let duplicateCount = 0;
    for (const m of params.messages) {
      if (skipDupes && m.dedupe_hash && hashSet.has(m.dedupe_hash)) {
        duplicateCount++;
        continue;
      }
      if (m.dedupe_hash) hashSet.add(m.dedupe_hash);
      toInsert.push({
        id: uid(),
        collection_id: params.collectionId,
        sender: m.sender || 'Unknown',
        sender_side: m.sender_side || 'milly',
        body: m.body,
        sent_at_label: m.sent_at_label || '',
        date_group: m.date_group || '',
        sent_timestamp: m.sent_timestamp || null,
        display_order: nextOrder++,
        source_screenshot_id: m.source_screenshot_id || null,
        import_batch_id: batchId,
        dedupe_hash: m.dedupe_hash || null,
        is_published: false, // NEVER auto-publish imported content!
        created_at: nowIso,
        updated_at: nowIso,
      });
    }

    await sb.from('conversation_imports').insert({
      id: batchId,
      source_type: params.sourceType,
      source_name: params.sourceName,
      collection_id: params.collectionId,
      message_count: toInsert.length,
      duplicate_count: duplicateCount,
      created_at: nowIso,
    });

    if (toInsert.length > 0) {
      const { error } = await sb.from('conversation_messages').insert(toInsert);
      if (error) throw new Error(error.message);
    }

    await logAdminAction('messages_imported', 'conversation_import', batchId, {
      source_type: params.sourceType,
      imported_count: toInsert.length,
      duplicate_count: duplicateCount,
      collection_id: params.collectionId,
    });
    return { importedCount: toInsert.length, duplicateCount, batchId };
  }

  const st = await readLocal();
  const hashSet = new Set(
    st.messages.filter((m) => m.collection_id === params.collectionId).map((m) => m.dedupe_hash).filter(Boolean)
  );
  let nextOrder =
    st.messages
      .filter((m) => m.collection_id === params.collectionId)
      .reduce((max, r) => Math.max(max, r.display_order), -1) + 1;
  let duplicateCount = 0;
  let importedCount = 0;

  for (const m of params.messages) {
    if (skipDupes && m.dedupe_hash && hashSet.has(m.dedupe_hash)) {
      duplicateCount++;
      continue;
    }
    if (m.dedupe_hash) hashSet.add(m.dedupe_hash);
    st.messages.push({
      id: uid(),
      collection_id: params.collectionId,
      sender: m.sender || 'Unknown',
      sender_side: m.sender_side || 'milly',
      body: m.body,
      sent_at_label: m.sent_at_label || '',
      date_group: m.date_group || '',
      sent_timestamp: m.sent_timestamp || null,
      display_order: nextOrder++,
      media_url: null,
      media_path: null,
      media_type: null,
      source_screenshot_id: m.source_screenshot_id || null,
      import_batch_id: batchId,
      dedupe_hash: m.dedupe_hash || null,
      is_published: false,
      created_at: nowIso,
      updated_at: nowIso,
    });
    importedCount++;
  }
  st.imports.unshift({
    id: batchId,
    source_type: params.sourceType,
    source_name: params.sourceName,
    collection_id: params.collectionId,
    message_count: importedCount,
    duplicate_count: duplicateCount,
    imported_by: 'local-admin',
    created_at: nowIso,
  });
  await writeLocal(st);
  await logAdminAction('messages_imported', 'conversation_import', batchId, {
    source_type: params.sourceType,
    imported_count: importedCount,
    duplicate_count: duplicateCount,
    collection_id: params.collectionId,
  });
  return { importedCount, duplicateCount, batchId };
}

export async function saveMessage(msg: ConversationMessage): Promise<ConversationMessage> {
  const nowIso = new Date().toISOString();
  const next = { ...msg, updated_at: nowIso };
  const sb = getSupabase();
  if (sb) {
    const { data, error } = await sb.from('conversation_messages').upsert(next).select().single();
    if (error) throw new Error(error.message);
    await logAdminAction('message_edited', 'conversation_message', next.id, {
      is_published: next.is_published,
      collection_id: next.collection_id,
    });
    return data as ConversationMessage;
  }
  const st = await readLocal();
  const idx = st.messages.findIndex((m) => m.id === next.id);
  if (idx >= 0) st.messages[idx] = next;
  else st.messages.push(next);
  await writeLocal(st);
  await logAdminAction('message_edited', 'conversation_message', next.id, {
    is_published: next.is_published,
    collection_id: next.collection_id,
  });
  return next;
}

export async function bulkUpdateMessagesPublish(ids: string[], isPublished: boolean): Promise<void> {
  if (!ids.length) return;
  const sb = getSupabase();
  if (sb) {
    const { error } = await sb
      .from('conversation_messages')
      .update({ is_published: isPublished, updated_at: new Date().toISOString() })
      .in('id', ids);
    if (error) throw new Error(error.message);
  } else {
    const idSet = new Set(ids);
    const st = await readLocal();
    st.messages.forEach((m) => {
      if (idSet.has(m.id)) m.is_published = isPublished;
    });
    await writeLocal(st);
  }
  await logAdminAction(
    isPublished ? 'conversations_published' : 'conversations_unpublished',
    'conversation_message',
    null,
    { count: ids.length }
  );
}

export async function deleteMessages(ids: string[]): Promise<void> {
  if (!ids.length) return;
  const sb = getSupabase();
  if (sb) {
    const { error } = await sb.from('conversation_messages').delete().in('id', ids);
    if (error) throw new Error(error.message);
  } else {
    const idSet = new Set(ids);
    const st = await readLocal();
    st.messages = st.messages.filter((m) => !idSet.has(m.id));
    await writeLocal(st);
  }
  await logAdminAction('messages_deleted', 'conversation_message', null, { count: ids.length });
}

// -----------------------------------------------------------------------------
// CONVERSATION SCREENSHOTS UPLOAD & MANAGEMENT
// -----------------------------------------------------------------------------
export async function uploadScreenshot(
  file: File,
  collectionId: string | null,
  ocrMeta: { status: ConversationScreenshot['ocr_status']; rawText: string }
): Promise<ConversationScreenshot> {
  if (!/^image\/(jpeg|png|webp)$/i.test(file.type)) {
    throw new Error('Only JPG, PNG, or WebP screenshots are supported.');
  }
  if (file.size > 20 * 1024 * 1024) {
    throw new Error('Screenshot must be under 20 MB.');
  }
  const nowIso = new Date().toISOString();
  const id = uid();
  const ext = file.name.split('.').pop()?.toLowerCase() || 'png';
  const sb = getSupabase();
  if (sb) {
    const path = `shot_${id}.${ext}`;
    const { error: upErr } = await sb.storage.from('conversations').upload(path, file, {
      contentType: file.type,
    });
    if (upErr) throw new Error(upErr.message);
    const { data: pub } = sb.storage.from('conversations').getPublicUrl(path);
    const row: ConversationScreenshot = {
      id,
      collection_id: collectionId,
      title: file.name.replace(/\.[^.]+$/, ''),
      description: '',
      image_url: pub.publicUrl,
      image_path: path,
      display_order: Date.now() % 100000,
      presentation_mode: 'screenshot',
      ocr_status: ocrMeta.status,
      ocr_raw_text: ocrMeta.rawText || null,
      is_published: false,
      created_at: nowIso,
      updated_at: nowIso,
    };
    const { data, error } = await sb.from('conversation_screenshots').insert(row).select().single();
    if (error) throw new Error(error.message);
    await logAdminAction('screenshot_uploaded', 'conversation_screenshot', id, {
      ocr_status: ocrMeta.status,
    });
    return data as ConversationScreenshot;
  }

  const key = `local:shot_${id}`;
  const url = await putLocalBlob(key, file);
  const st = await readLocal();
  const row: ConversationScreenshot = {
    id,
    collection_id: collectionId,
    title: file.name.replace(/\.[^.]+$/, ''),
    description: '',
    image_url: url,
    image_path: key,
    display_order: st.screenshots.length,
    presentation_mode: 'screenshot',
    ocr_status: ocrMeta.status,
    ocr_raw_text: ocrMeta.rawText || null,
    is_published: false,
    created_at: nowIso,
    updated_at: nowIso,
  };
  st.screenshots.push(row);
  await writeLocal(st);
  await logAdminAction('screenshot_uploaded', 'conversation_screenshot', id, {
    ocr_status: ocrMeta.status,
  });
  return row;
}

export async function saveScreenshot(shot: ConversationScreenshot): Promise<ConversationScreenshot> {
  const next = { ...shot, updated_at: new Date().toISOString() };
  const sb = getSupabase();
  if (sb) {
    const { data, error } = await sb.from('conversation_screenshots').upsert(next).select().single();
    if (error) throw new Error(error.message);
    await logAdminAction('screenshot_updated', 'conversation_screenshot', next.id, {
      presentation_mode: next.presentation_mode,
      is_published: next.is_published,
    });
    return data as ConversationScreenshot;
  }
  const st = await readLocal();
  const idx = st.screenshots.findIndex((s) => s.id === next.id);
  if (idx >= 0) st.screenshots[idx] = next;
  await writeLocal(st);
  await logAdminAction('screenshot_updated', 'conversation_screenshot', next.id, {
    presentation_mode: next.presentation_mode,
    is_published: next.is_published,
  });
  return next;
}

export async function deleteScreenshot(id: string): Promise<void> {
  const sb = getSupabase();
  if (sb) {
    const { data: row } = await sb
      .from('conversation_screenshots')
      .select('image_path')
      .eq('id', id)
      .maybeSingle();
    if (row?.image_path) {
      await sb.storage.from('conversations').remove([row.image_path]).catch(() => {});
    }
    const { error } = await sb.from('conversation_screenshots').delete().eq('id', id);
    if (error) throw new Error(error.message);
  } else {
    const st = await readLocal();
    const row = st.screenshots.find((s) => s.id === id);
    if (row?.image_path.startsWith('local:')) {
      await deleteLocalBlob(row.image_path).catch(() => {});
    }
    st.screenshots = st.screenshots.filter((s) => s.id !== id);
    await writeLocal(st);
  }
  await logAdminAction('screenshot_deleted', 'conversation_screenshot', id);
}

export async function loadImportBatches(): Promise<ConversationImportBatch[]> {
  const sb = getSupabase();
  if (sb) {
    const { data } = await sb
      .from('conversation_imports')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100);
    return (data || []) as ConversationImportBatch[];
  }
  return (await readLocal()).imports;
}
