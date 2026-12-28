// Unified CMS Repository:
// - Uses real Supabase PostgreSQL + Storage + Auth when VITE_SUPABASE_URL &
//   VITE_SUPABASE_ANON_KEY are configured.
// - Falls back to persistent IndexedDB local storage for immediate local testing
//   with zero non-functional buttons.

import {
  buildTextMap,
  DEFAULT_LETTERS,
  DEFAULT_SCENE_AUDIO,
  DEFAULT_SETTINGS,
  DEFAULT_SOUND_EFFECTS,
  DEFAULT_TEXT_ENTRIES,
} from '../data/defaults';
import type {
  AdminUserSession,
  DashboardStats,
  ExperienceBundle,
  ExperienceSettings,
  GalleryPhoto,
  Letter,
  MusicTrack,
  SceneAudioConfig,
  SoundEffect,
  SoundEffectKey,
  TextEntry,
} from '../types/cms';
import {
  captureVideoThumbnail,
  isVideoFile,
  isVideoMediaUrl,
  optimizeGalleryImage,
  probeAudioDuration,
  validateAudioFile,
  validateVideoFile,
} from './imageOptimize';
import {
  deleteLocalBlob,
  getLocalAdminSession,
  loadLocalState,
  putLocalBlob,
  saveLocalState,
  setLocalAdminSession,
} from './localDb';
import { getSupabase, isSupabaseConfigured } from './supabase';

const uid = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `id_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;

// -----------------------------------------------------------------------------
// AUTHENTICATION
// -----------------------------------------------------------------------------
export async function getCurrentAdminSession(): Promise<AdminUserSession | null> {
  const sb = getSupabase();
  if (sb) {
    const { data, error } = await sb.auth.getSession();
    if (error || !data.session?.user) return null;
    const user = data.session.user;
    const { data: adminRow } = await sb
      .from('admin_users')
      .select('display_name, email')
      .eq('user_id', user.id)
      .maybeSingle();
    if (!adminRow) return null;
    return {
      id: user.id,
      email: adminRow.email || user.email || '',
      displayName: adminRow.display_name || 'Mark',
      mode: 'supabase',
    };
  }
  const local = getLocalAdminSession();
  if (!local) return null;
  return { id: 'local-admin', email: local.email, displayName: local.displayName, mode: 'local' };
}

export async function signInAdmin(email: string, password: string): Promise<AdminUserSession> {
  const sb = getSupabase();
  if (sb) {
    const { data, error } = await sb.auth.signInWithPassword({ email, password });
    if (error || !data.user) {
      throw new Error(error?.message || 'Invalid email or password.');
    }
    const { data: adminRow, error: adminErr } = await sb
      .from('admin_users')
      .select('display_name, email')
      .eq('user_id', data.user.id)
      .maybeSingle();
    if (adminErr || !adminRow) {
      await sb.auth.signOut();
      throw new Error('This account is not authorized as an administrator.');
    }
    return {
      id: data.user.id,
      email: adminRow.email || data.user.email || email,
      displayName: adminRow.display_name || 'Mark',
      mode: 'supabase',
    };
  }

  // Local preview mode (before Supabase credentials are configured)
  if (!email.trim()) throw new Error('Please enter an email to open local preview studio.');
  if (password.length < 4) throw new Error('Please enter at least 4 characters for local preview mode.');
  const session = { email: email.trim(), displayName: 'Mark' };
  setLocalAdminSession(session);
  return { id: 'local-admin', email: session.email, displayName: session.displayName, mode: 'local' };
}

export async function signOutAdmin(): Promise<void> {
  const sb = getSupabase();
  if (sb) {
    await sb.auth.signOut();
  }
  setLocalAdminSession(null);
}

// -----------------------------------------------------------------------------
// LOAD EXPERIENCE BUNDLE (PUBLIC OR DRAFT PREVIEW)
// -----------------------------------------------------------------------------
export async function loadExperienceBundle(draftPreview = false): Promise<ExperienceBundle> {
  const sb = getSupabase();
  if (sb) {
    try {
      const [settingsRes, textsRes, photosRes, lettersRes, tracksRes, sceneAudioRes, sfxRes] =
        await Promise.all([
          sb.from('experience_settings').select('*').eq('id', 'default').maybeSingle(),
          sb.from('text_entries').select('*').order('display_order', { ascending: true }),
          (draftPreview
            ? sb.from('gallery_photos').select('*').order('display_order', { ascending: true })
            : sb
                .from('gallery_photos')
                .select('*')
                .eq('is_published', true)
                .order('display_order', { ascending: true })),
          (draftPreview
            ? sb.from('letters').select('*').order('display_order', { ascending: true })
            : sb
                .from('letters')
                .select('*')
                .eq('is_published', true)
                .order('display_order', { ascending: true })),
          (draftPreview
            ? sb.from('music_tracks').select('*').order('created_at', { ascending: false })
            : sb
                .from('music_tracks')
                .select('*')
                .eq('is_published', true)
                .order('created_at', { ascending: false })),
          sb.from('scene_audio_config').select('*'),
          sb.from('sound_effects').select('*'),
        ]);

      const settings = (settingsRes.data as ExperienceSettings | null) || DEFAULT_SETTINGS;
      if (settingsRes.error) console.warn('[CMS] settings error:', settingsRes.error.message);
      if (textsRes.error) console.warn('[CMS] text_entries error:', textsRes.error.message);
      if (photosRes.error) console.warn('[CMS] gallery_photos error:', photosRes.error.message);
      if (lettersRes.error) console.warn('[CMS] letters error:', lettersRes.error.message);
      if (tracksRes.error) console.warn('[CMS] music_tracks error:', tracksRes.error.message);
      if (sceneAudioRes.error) console.warn('[CMS] scene_audio error:', sceneAudioRes.error.message);
      if (sfxRes.error) console.warn('[CMS] sound_effects error:', sfxRes.error.message);
      const textEntries = (textsRes.data as TextEntry[] | null)?.length
        ? (textsRes.data as TextEntry[])
        : DEFAULT_TEXT_ENTRIES;
      const photos = ((photosRes.data as GalleryPhoto[] | null) || []).map((p) => {
        const inferredType: 'image' | 'video' = isVideoMediaUrl(p.image_url, p.media_type, p.image_path)
          ? 'video'
          : 'image';
        return draftPreview
          ? {
              ...p,
              media_type: inferredType,
              title: p.draft_title ?? p.title,
              caption: p.draft_caption ?? p.caption,
            }
          : { ...p, media_type: inferredType };
      });
      const letters = (lettersRes.data as Letter[] | null)?.length
        ? (lettersRes.data as Letter[])
        : DEFAULT_LETTERS;
      const activeLetter =
        letters.find((l) => l.id === settings.active_letter_id) ||
        letters.find((l) => l.is_active) ||
        letters[0] ||
        null;
      const tracks = (tracksRes.data as MusicTrack[] | null) || [];
      const sceneAudio = (sceneAudioRes.data as SceneAudioConfig[] | null)?.length
        ? (sceneAudioRes.data as SceneAudioConfig[])
        : DEFAULT_SCENE_AUDIO;
      const soundEffects = (sfxRes.data as SoundEffect[] | null)?.length
        ? (sfxRes.data as SoundEffect[])
        : DEFAULT_SOUND_EFFECTS;

      return {
        settings,
        texts: buildTextMap(textEntries, draftPreview),
        textEntries,
        photos,
        letter: activeLetter,
        letters,
        tracks,
        sceneAudio,
        soundEffects,
        isDraftPreview: draftPreview,
        storageMode: 'supabase',
      };
    } catch (err) {
      console.warn('[CMS] Falling back to defaults after Supabase read error:', err);
      return {
        settings: DEFAULT_SETTINGS,
        texts: buildTextMap(DEFAULT_TEXT_ENTRIES, draftPreview),
        textEntries: DEFAULT_TEXT_ENTRIES,
        photos: [],
        letter: DEFAULT_LETTERS[0],
        letters: DEFAULT_LETTERS,
        tracks: [],
        sceneAudio: DEFAULT_SCENE_AUDIO,
        soundEffects: DEFAULT_SOUND_EFFECTS,
        isDraftPreview: draftPreview,
        storageMode: 'supabase',
      };
    }
  }

  const state = await loadLocalState();
  const photos = (draftPreview ? state.photos : state.photos.filter((p) => p.is_published))
    .slice()
    .sort((a, b) => a.display_order - b.display_order)
    .map((p) =>
      draftPreview
        ? { ...p, title: p.draft_title ?? p.title, caption: p.draft_caption ?? p.caption }
        : p
    );
  const letters = (draftPreview ? state.letters : state.letters.filter((l) => l.is_published))
    .slice()
    .sort((a, b) => a.display_order - b.display_order);
  const activeLetter =
    letters.find((l) => l.id === state.settings.active_letter_id) ||
    letters.find((l) => l.is_active) ||
    letters[0] ||
    null;
  const tracks = draftPreview ? state.tracks : state.tracks.filter((t) => t.is_published);

  return {
    settings: state.settings,
    texts: buildTextMap(state.textEntries, draftPreview),
    textEntries: state.textEntries,
    photos,
    letter: activeLetter,
    letters,
    tracks,
    sceneAudio: state.sceneAudio,
    soundEffects: state.soundEffects,
    isDraftPreview: draftPreview,
    storageMode: 'local',
  };
}

// -----------------------------------------------------------------------------
// DASHBOARD OVERVIEW
// -----------------------------------------------------------------------------
export async function getDashboardStats(): Promise<DashboardStats> {
  const bundle = await loadExperienceBundle(true);
  const dirtyDraftTextsCount = bundle.textEntries.filter(
    (t) => t.draft_value !== t.published_value
  ).length;
  return {
    publishedPhotosCount: bundle.photos.filter((p) => p.is_published).length,
    totalPhotosCount: bundle.photos.length,
    lettersCount: bundle.letters.length,
    publishedLettersCount: bundle.letters.filter((l) => l.is_published).length,
    tracksCount: bundle.tracks.length,
    textsCount: bundle.textEntries.length,
    dirtyDraftTextsCount,
    isPublished: bundle.settings.is_published,
    lastUpdated: bundle.settings.updated_at,
    storageMode: bundle.storageMode,
  };
}

// -----------------------------------------------------------------------------
// SETTINGS
// -----------------------------------------------------------------------------
function broadcastCmsUpdate() {
  try {
    localStorage.setItem('mark_milly_last_update', String(Date.now()));
  } catch {
    // ignore
  }
}

export async function saveSettings(patch: Partial<ExperienceSettings>): Promise<ExperienceSettings> {
  const now = new Date().toISOString();
  const sb = getSupabase();
  if (sb) {
    const { data, error } = await sb
      .from('experience_settings')
      .upsert({ id: 'default', ...patch, updated_at: now })
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    broadcastCmsUpdate();
    return data as ExperienceSettings;
  }
  const state = await loadLocalState();
  state.settings = { ...state.settings, ...patch, updated_at: now };
  await saveLocalState(state);
  broadcastCmsUpdate();
  return state.settings;
}

// -----------------------------------------------------------------------------
// TEXT MANAGEMENT (DRAFT & PUBLISH)
// -----------------------------------------------------------------------------
// Save or upsert a text entry (creates the row cleanly if newly introduced!)
export async function saveTextDraft(key: string, draftValue: string): Promise<void> {
  const now = new Date().toISOString();
  const sb = getSupabase();
  if (sb) {
    const def = DEFAULT_TEXT_ENTRIES.find((d) => d.key === key);
    if (def) {
      const { error } = await sb.from('text_entries').upsert({
        key,
        section: def.section,
        label: def.label,
        description: def.description,
        published_value: def.published_value,
        draft_value: draftValue,
        default_value: def.default_value,
        is_multiline: def.is_multiline,
        is_published: true,
        display_order: def.display_order,
        updated_at: now,
      });
      if (error) throw new Error(error.message);
      return;
    }
    const { error } = await sb
      .from('text_entries')
      .update({ draft_value: draftValue, updated_at: now })
      .eq('key', key);
    if (error) throw new Error(error.message);
    return;
  }
  const state = await loadLocalState();
  const entry = state.textEntries.find((t) => t.key === key);
  if (entry) {
    entry.draft_value = draftValue;
    entry.updated_at = now;
    state.settings.updated_at = now;
    await saveLocalState(state);
  }
}

export async function uploadSocialPreviewImage(file: File): Promise<string> {
  const opt = await optimizeGalleryImage(file);
  const sb = getSupabase();
  if (sb) {
    const path = `social/og_${Date.now()}.${opt.extension}`;
    const up = await sb.storage
      .from('gallery')
      .upload(path, opt.fullBlob, { contentType: opt.mimeType, upsert: true });
    if (up.error) throw new Error(up.error.message);
    const url = sb.storage.from('gallery').getPublicUrl(path).data.publicUrl;
    await saveTextDraft('social.image_url', url);
    broadcastCmsUpdate();
    return url;
  }
  const key = 'local:social:og';
  const url = await putLocalBlob(key, opt.fullBlob);
  await saveTextDraft('social.image_url', url);
  broadcastCmsUpdate();
  return url;
}

export async function publishAllTexts(entries?: TextEntry[]): Promise<void> {
  const now = new Date().toISOString();
  const sb = getSupabase();
  if (sb) {
    const list =
      entries ||
      ((await sb.from('text_entries').select('*')).data as TextEntry[] | null) ||
      [];
    for (const e of list) {
      await sb
        .from('text_entries')
        .update({
          published_value: e.draft_value,
          is_published: true,
          updated_at: now,
        })
        .eq('key', e.key);
    }
    await sb.from('experience_settings').update({ updated_at: now }).eq('id', 'default');
    return;
  }
  const state = await loadLocalState();
  for (const e of state.textEntries) {
    const override = entries?.find((x) => x.key === e.key);
    if (override) e.draft_value = override.draft_value;
    e.published_value = e.draft_value;
    e.is_published = true;
    e.updated_at = now;
  }
  state.settings.updated_at = now;
  await saveLocalState(state);
}

export async function resetTextToDefault(key: string): Promise<TextEntry | null> {
  const now = new Date().toISOString();
  const sb = getSupabase();
  if (sb) {
    const { data: row } = await sb.from('text_entries').select('*').eq('key', key).single();
    if (!row) return null;
    const { data, error } = await sb
      .from('text_entries')
      .update({ draft_value: row.default_value, updated_at: now })
      .eq('key', key)
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return data as TextEntry;
  }
  const state = await loadLocalState();
  const entry = state.textEntries.find((t) => t.key === key);
  if (!entry) return null;
  entry.draft_value = entry.default_value;
  entry.updated_at = now;
  await saveLocalState(state);
  return { ...entry };
}

// -----------------------------------------------------------------------------
// GALLERY PHOTOGRAPHS
// -----------------------------------------------------------------------------
export async function uploadGalleryPhoto(
  file: File,
  title?: string,
  caption?: string,
  publishImmediately = true
): Promise<GalleryPhoto> {
  const now = new Date().toISOString();
  const id = uid();
  const baseName = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
  const finalTitle = title?.trim() || baseName || 'Untitled Memory';
  const finalCaption = caption?.trim() || '';
  const isVid = isVideoFile(file);

  const sb = getSupabase();

  if (isVid) {
    const vErr = validateVideoFile(file);
    if (vErr) throw new Error(vErr);
    const ext = (file.name.split('.').pop() || 'mp4').toLowerCase();
    const mimeType = file.type || (ext === 'webm' ? 'video/webm' : ext === 'mov' ? 'video/quicktime' : 'video/mp4');
    const thumb = await captureVideoThumbnail(file);

    if (sb) {
      const fullPath = `videos/${id}.${ext}`;
      const up1 = await sb.storage
        .from('gallery')
        .upload(fullPath, file, { contentType: mimeType, upsert: true });
      if (up1.error) throw new Error(up1.error.message);
      const imageUrl = sb.storage.from('gallery').getPublicUrl(fullPath).data.publicUrl;

      let thumbPath: string | null = null;
      let thumbUrl: string | null = null;
      if (thumb.blob) {
        thumbPath = `thumbs/${id}.jpg`;
        const up2 = await sb.storage
          .from('gallery')
          .upload(thumbPath, thumb.blob, { contentType: 'image/jpeg', upsert: true });
        if (!up2.error) {
          thumbUrl = sb.storage.from('gallery').getPublicUrl(thumbPath).data.publicUrl;
        }
      }

      const { data: existing } = await sb
        .from('gallery_photos')
        .select('display_order')
        .order('display_order', { ascending: false })
        .limit(1);
      const nextOrder = ((existing?.[0]?.display_order as number | undefined) ?? -1) + 1;

      const { data, error } = await sb
        .from('gallery_photos')
        .insert({
          id,
          title: finalTitle,
          caption: finalCaption,
          draft_title: finalTitle,
          draft_caption: finalCaption,
          image_path: fullPath,
          image_url: imageUrl,
          thumbnail_path: thumbPath,
          thumbnail_url: thumbUrl,
          width: thumb.width,
          height: thumb.height,
          file_size_bytes: file.size,
          display_order: nextOrder,
          is_published: publishImmediately,
        })
        .select('*')
        .single();
      if (error) throw new Error(error.message);
      broadcastCmsUpdate();
      return { ...(data as GalleryPhoto), media_type: 'video' };
    }

    const fullKey = `local:video:${id}`;
    const thumbKey = thumb.blob ? `local:thumb:${id}` : null;
    const imageUrl = await putLocalBlob(fullKey, file);
    const thumbUrl = thumb.blob && thumbKey ? await putLocalBlob(thumbKey, thumb.blob) : null;
    const state = await loadLocalState();
    const nextOrder = state.photos.reduce((m, p) => Math.max(m, p.display_order), -1) + 1;
    const photo: GalleryPhoto = {
      id,
      title: finalTitle,
      caption: finalCaption,
      draft_title: finalTitle,
      draft_caption: finalCaption,
      image_path: fullKey,
      image_url: imageUrl,
      thumbnail_path: thumbKey,
      thumbnail_url: thumbUrl,
      media_type: 'video',
      width: thumb.width,
      height: thumb.height,
      file_size_bytes: file.size,
      display_order: nextOrder,
      is_published: publishImmediately,
      created_at: now,
      updated_at: now,
    };
    state.photos.push(photo);
    state.settings.updated_at = now;
    await saveLocalState(state);
    broadcastCmsUpdate();
    return photo;
  }

  const opt = await optimizeGalleryImage(file);

  if (sb) {
    const fullPath = `photos/${id}.${opt.extension}`;
    const thumbPath = `thumbs/${id}.${opt.extension}`;
    const up1 = await sb.storage
      .from('gallery')
      .upload(fullPath, opt.fullBlob, { contentType: opt.mimeType, upsert: true });
    if (up1.error) throw new Error(up1.error.message);
    const up2 = await sb.storage
      .from('gallery')
      .upload(thumbPath, opt.thumbBlob, { contentType: opt.mimeType, upsert: true });
    if (up2.error) throw new Error(up2.error.message);

    const imageUrl = sb.storage.from('gallery').getPublicUrl(fullPath).data.publicUrl;
    const thumbUrl = sb.storage.from('gallery').getPublicUrl(thumbPath).data.publicUrl;

    const { data: existing } = await sb
      .from('gallery_photos')
      .select('display_order')
      .order('display_order', { ascending: false })
      .limit(1);
    const nextOrder = ((existing?.[0]?.display_order as number | undefined) ?? -1) + 1;

    const { data, error } = await sb
      .from('gallery_photos')
      .insert({
        id,
        title: finalTitle,
        caption: finalCaption,
        draft_title: finalTitle,
        draft_caption: finalCaption,
        image_path: fullPath,
        image_url: imageUrl,
        thumbnail_path: thumbPath,
        thumbnail_url: thumbUrl,
        width: opt.width,
        height: opt.height,
        file_size_bytes: opt.fullBlob.size,
        display_order: nextOrder,
        is_published: publishImmediately,
      })
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return data as GalleryPhoto;
  }

  const fullKey = `local:photo:${id}`;
  const thumbKey = `local:thumb:${id}`;
  const imageUrl = await putLocalBlob(fullKey, opt.fullBlob);
  const thumbUrl = await putLocalBlob(thumbKey, opt.thumbBlob);
  const state = await loadLocalState();
  const nextOrder = state.photos.reduce((m, p) => Math.max(m, p.display_order), -1) + 1;
  const photo: GalleryPhoto = {
    id,
    title: finalTitle,
    caption: finalCaption,
    draft_title: finalTitle,
    draft_caption: finalCaption,
    image_path: fullKey,
    image_url: imageUrl,
    thumbnail_path: thumbKey,
    thumbnail_url: thumbUrl,
    width: opt.width,
    height: opt.height,
    file_size_bytes: opt.fullBlob.size,
    display_order: nextOrder,
    is_published: publishImmediately,
    created_at: now,
    updated_at: now,
  };
  state.photos.push(photo);
  state.settings.updated_at = now;
  await saveLocalState(state);
  return photo;
}

export async function replaceGalleryPhoto(photoId: string, file: File): Promise<GalleryPhoto> {
  const opt = await optimizeGalleryImage(file);
  const now = new Date().toISOString();
  const sb = getSupabase();
  if (sb) {
    const stamp = Date.now();
    const fullPath = `photos/${photoId}_${stamp}.${opt.extension}`;
    const thumbPath = `thumbs/${photoId}_${stamp}.${opt.extension}`;
    const up1 = await sb.storage
      .from('gallery')
      .upload(fullPath, opt.fullBlob, { contentType: opt.mimeType, upsert: true });
    if (up1.error) throw new Error(up1.error.message);
    await sb.storage
      .from('gallery')
      .upload(thumbPath, opt.thumbBlob, { contentType: opt.mimeType, upsert: true });
    const imageUrl = sb.storage.from('gallery').getPublicUrl(fullPath).data.publicUrl;
    const thumbUrl = sb.storage.from('gallery').getPublicUrl(thumbPath).data.publicUrl;

    const { data, error } = await sb
      .from('gallery_photos')
      .update({
        image_path: fullPath,
        image_url: imageUrl,
        thumbnail_path: thumbPath,
        thumbnail_url: thumbUrl,
        width: opt.width,
        height: opt.height,
        file_size_bytes: opt.fullBlob.size,
        updated_at: now,
      })
      .eq('id', photoId)
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return data as GalleryPhoto;
  }

  const state = await loadLocalState();
  const p = state.photos.find((x) => x.id === photoId);
  if (!p) throw new Error('Photo not found.');
  p.image_url = await putLocalBlob(p.image_path, opt.fullBlob);
  if (p.thumbnail_path) p.thumbnail_url = await putLocalBlob(p.thumbnail_path, opt.thumbBlob);
  p.width = opt.width;
  p.height = opt.height;
  p.file_size_bytes = opt.fullBlob.size;
  p.updated_at = now;
  state.settings.updated_at = now;
  await saveLocalState(state);
  return { ...p };
}

export async function updateGalleryPhoto(
  photoId: string,
  patch: Partial<Pick<GalleryPhoto, 'title' | 'caption' | 'draft_title' | 'draft_caption' | 'is_published'>>
): Promise<GalleryPhoto> {
  const now = new Date().toISOString();
  const sb = getSupabase();
  if (sb) {
    const { data, error } = await sb
      .from('gallery_photos')
      .update({ ...patch, updated_at: now })
      .eq('id', photoId)
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return data as GalleryPhoto;
  }
  const state = await loadLocalState();
  const p = state.photos.find((x) => x.id === photoId);
  if (!p) throw new Error('Photo not found.');
  Object.assign(p, patch, { updated_at: now });
  state.settings.updated_at = now;
  await saveLocalState(state);
  return { ...p };
}

export async function deleteGalleryPhoto(photo: GalleryPhoto): Promise<void> {
  const sb = getSupabase();
  if (sb) {
    const paths = [photo.image_path, photo.thumbnail_path].filter(Boolean) as string[];
    if (paths.length) await sb.storage.from('gallery').remove(paths);
    const { error } = await sb.from('gallery_photos').delete().eq('id', photo.id);
    if (error) throw new Error(error.message);
    return;
  }
  await deleteLocalBlob(photo.image_path);
  if (photo.thumbnail_path) await deleteLocalBlob(photo.thumbnail_path);
  const state = await loadLocalState();
  state.photos = state.photos.filter((x) => x.id !== photo.id);
  state.settings.updated_at = new Date().toISOString();
  await saveLocalState(state);
}

export async function reorderGalleryPhotos(orderedIds: string[]): Promise<void> {
  const now = new Date().toISOString();
  const sb = getSupabase();
  if (sb) {
    await Promise.all(
      orderedIds.map((id, idx) =>
        sb.from('gallery_photos').update({ display_order: idx, updated_at: now }).eq('id', id)
      )
    );
    return;
  }
  const state = await loadLocalState();
  orderedIds.forEach((id, idx) => {
    const p = state.photos.find((x) => x.id === id);
    if (p) {
      p.display_order = idx;
      p.updated_at = now;
    }
  });
  state.photos.sort((a, b) => a.display_order - b.display_order);
  state.settings.updated_at = now;
  await saveLocalState(state);
}

// -----------------------------------------------------------------------------
// LETTERS
// -----------------------------------------------------------------------------
export async function saveLetter(letter: Partial<Letter> & { id?: string }): Promise<Letter> {
  const now = new Date().toISOString();
  const sb = getSupabase();
  if (sb) {
    if (letter.id) {
      const { data, error } = await sb
        .from('letters')
        .update({
          title: letter.title,
          intro_text: letter.intro_text,
          body_html: letter.body_html,
          signature: letter.signature,
          is_published: letter.is_published,
          is_active: letter.is_active,
          updated_at: now,
        })
        .eq('id', letter.id)
        .select('*')
        .single();
      if (error) throw new Error(error.message);
      return data as Letter;
    }
    const { data, error } = await sb
      .from('letters')
      .insert({
        title: letter.title || 'To my favorite person',
        intro_text: letter.intro_text || 'A letter for you',
        body_html: letter.body_html || '<p></p>',
        signature: letter.signature || 'With love, Mark',
        is_published: letter.is_published ?? false,
        is_active: letter.is_active ?? false,
      })
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return data as Letter;
  }

  const state = await loadLocalState();
  if (letter.id) {
    const existing = state.letters.find((l) => l.id === letter.id);
    if (existing) {
      Object.assign(existing, letter, { updated_at: now });
      state.settings.updated_at = now;
      await saveLocalState(state);
      return { ...existing };
    }
  }
  const created: Letter = {
    id: uid(),
    title: letter.title || 'To my favorite person',
    intro_text: letter.intro_text || 'A letter for you',
    body_html: letter.body_html || '<p></p>',
    signature: letter.signature || 'With love, Mark',
    is_published: letter.is_published ?? false,
    is_active: letter.is_active ?? false,
    display_order: state.letters.length,
    created_at: now,
    updated_at: now,
  };
  state.letters.push(created);
  state.settings.updated_at = now;
  await saveLocalState(state);
  return created;
}

export async function setActiveLetter(letterId: string): Promise<void> {
  const now = new Date().toISOString();
  const sb = getSupabase();
  if (sb) {
    await sb.from('letters').update({ is_active: false }).neq('id', letterId);
    await sb.from('letters').update({ is_active: true, updated_at: now }).eq('id', letterId);
    await sb
      .from('experience_settings')
      .update({ active_letter_id: letterId, updated_at: now })
      .eq('id', 'default');
    return;
  }
  const state = await loadLocalState();
  for (const l of state.letters) {
    l.is_active = l.id === letterId;
  }
  state.settings.active_letter_id = letterId;
  state.settings.updated_at = now;
  await saveLocalState(state);
}

export async function deleteLetter(letterId: string): Promise<void> {
  const sb = getSupabase();
  if (sb) {
    const { error } = await sb.from('letters').delete().eq('id', letterId);
    if (error) throw new Error(error.message);
    return;
  }
  const state = await loadLocalState();
  state.letters = state.letters.filter((l) => l.id !== letterId);
  if (state.settings.active_letter_id === letterId) {
    state.settings.active_letter_id = state.letters[0]?.id || null;
  }
  state.settings.updated_at = new Date().toISOString();
  await saveLocalState(state);
}

// -----------------------------------------------------------------------------
// MUSIC TRACKS
// -----------------------------------------------------------------------------
export async function uploadMusicTrack(file: File, customName?: string): Promise<MusicTrack> {
  const err = validateAudioFile(file);
  if (err) throw new Error(err);

  const duration = await probeAudioDuration(file);
  const ext = (file.name.split('.').pop() || 'mp3').toLowerCase();
  const name = customName?.trim() || file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
  const mimeType = file.type || (ext === 'wav' ? 'audio/wav' : ext === 'ogg' ? 'audio/ogg' : 'audio/mpeg');
  const now = new Date().toISOString();
  const id = uid();

  const sb = getSupabase();
  if (sb) {
    const storagePath = `music/${id}.${ext}`;
    const up = await sb.storage
      .from('audio')
      .upload(storagePath, file, { contentType: mimeType, upsert: true });
    if (up.error) throw new Error(up.error.message);
    const publicUrl = sb.storage.from('audio').getPublicUrl(storagePath).data.publicUrl;

    const { data, error } = await sb
      .from('music_tracks')
      .insert({
        id,
        name,
        storage_path: storagePath,
        public_url: publicUrl,
        mime_type: mimeType,
        file_format: ext.toUpperCase(),
        file_size_bytes: file.size,
        duration_seconds: duration,
        is_active: false,
        is_published: true,
      })
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return data as MusicTrack;
  }

  const key = `local:music:${id}`;
  const url = await putLocalBlob(key, file);
  const state = await loadLocalState();
  const track: MusicTrack = {
    id,
    name,
    storage_path: key,
    public_url: url,
    mime_type: mimeType,
    file_format: ext.toUpperCase(),
    file_size_bytes: file.size,
    duration_seconds: duration,
    is_active: state.tracks.length === 0,
    is_published: true,
    created_at: now,
    updated_at: now,
  };
  state.tracks.unshift(track);
  if (track.is_active) state.settings.active_music_track_id = track.id;
  state.settings.updated_at = now;
  await saveLocalState(state);
  return track;
}

export async function replaceMusicTrack(trackId: string, file: File): Promise<MusicTrack> {
  const err = validateAudioFile(file);
  if (err) throw new Error(err);
  const duration = await probeAudioDuration(file);
  const ext = (file.name.split('.').pop() || 'mp3').toLowerCase();
  const mimeType = file.type || (ext === 'wav' ? 'audio/wav' : ext === 'ogg' ? 'audio/ogg' : 'audio/mpeg');
  const now = new Date().toISOString();

  const sb = getSupabase();
  if (sb) {
    const storagePath = `music/${trackId}_${Date.now()}.${ext}`;
    const up = await sb.storage
      .from('audio')
      .upload(storagePath, file, { contentType: mimeType, upsert: true });
    if (up.error) throw new Error(up.error.message);
    const publicUrl = sb.storage.from('audio').getPublicUrl(storagePath).data.publicUrl;
    const { data, error } = await sb
      .from('music_tracks')
      .update({
        storage_path: storagePath,
        public_url: publicUrl,
        mime_type: mimeType,
        file_format: ext.toUpperCase(),
        file_size_bytes: file.size,
        duration_seconds: duration,
        updated_at: now,
      })
      .eq('id', trackId)
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return data as MusicTrack;
  }

  const state = await loadLocalState();
  const tr = state.tracks.find((x) => x.id === trackId);
  if (!tr) throw new Error('Track not found.');
  tr.public_url = await putLocalBlob(tr.storage_path, file);
  tr.mime_type = mimeType;
  tr.file_format = ext.toUpperCase();
  tr.file_size_bytes = file.size;
  tr.duration_seconds = duration;
  tr.updated_at = now;
  state.settings.updated_at = now;
  await saveLocalState(state);
  return { ...tr };
}

export async function renameMusicTrack(trackId: string, name: string): Promise<void> {
  const now = new Date().toISOString();
  const sb = getSupabase();
  if (sb) {
    const { error } = await sb
      .from('music_tracks')
      .update({ name: name.trim(), updated_at: now })
      .eq('id', trackId);
    if (error) throw new Error(error.message);
    return;
  }
  const state = await loadLocalState();
  const tr = state.tracks.find((x) => x.id === trackId);
  if (tr) {
    tr.name = name.trim();
    tr.updated_at = now;
    await saveLocalState(state);
  }
}

export async function setActiveMusicTrack(trackId: string | null): Promise<void> {
  const now = new Date().toISOString();
  const sb = getSupabase();
  if (sb) {
    await sb.from('music_tracks').update({ is_active: false }).not('id', 'is', null);
    if (trackId) {
      await sb.from('music_tracks').update({ is_active: true, updated_at: now }).eq('id', trackId);
    }
    await sb
      .from('experience_settings')
      .update({ active_music_track_id: trackId, updated_at: now })
      .eq('id', 'default');
    broadcastCmsUpdate();
    return;
  }
  const state = await loadLocalState();
  for (const t of state.tracks) {
    t.is_active = t.id === trackId;
  }
  state.settings.active_music_track_id = trackId;
  state.settings.updated_at = now;
  await saveLocalState(state);
  broadcastCmsUpdate();
}

export async function deleteMusicTrack(track: MusicTrack): Promise<void> {
  const sb = getSupabase();
  if (sb) {
    await sb.storage.from('audio').remove([track.storage_path]);
    const { error } = await sb.from('music_tracks').delete().eq('id', track.id);
    if (error) throw new Error(error.message);
    return;
  }
  await deleteLocalBlob(track.storage_path);
  const state = await loadLocalState();
  state.tracks = state.tracks.filter((x) => x.id !== track.id);
  if (state.settings.active_music_track_id === track.id) {
    state.settings.active_music_track_id = state.tracks[0]?.id || null;
    if (state.tracks[0]) state.tracks[0].is_active = true;
  }
  state.settings.updated_at = new Date().toISOString();
  await saveLocalState(state);
}

// -----------------------------------------------------------------------------
// SCENE-SPECIFIC AUDIO CONFIG
// -----------------------------------------------------------------------------
export async function saveSceneAudioConfig(cfg: SceneAudioConfig): Promise<void> {
  const now = new Date().toISOString();
  const sb = getSupabase();
  if (sb) {
    const { error } = await sb
      .from('scene_audio_config')
      .upsert({ ...cfg, updated_at: now });
    if (error) throw new Error(error.message);
    return;
  }
  const state = await loadLocalState();
  const idx = state.sceneAudio.findIndex((s) => s.scene_id === cfg.scene_id);
  if (idx >= 0) state.sceneAudio[idx] = { ...cfg, updated_at: now };
  else state.sceneAudio.push({ ...cfg, updated_at: now });
  state.settings.updated_at = now;
  await saveLocalState(state);
}

// -----------------------------------------------------------------------------
// SOUND EFFECTS LIBRARY
// -----------------------------------------------------------------------------
export async function uploadSoundEffect(eventKey: SoundEffectKey, file: File): Promise<SoundEffect> {
  const err = validateAudioFile(file);
  if (err) throw new Error(err);
  const ext = (file.name.split('.').pop() || 'mp3').toLowerCase();
  const mimeType = file.type || 'audio/mpeg';
  const now = new Date().toISOString();

  const sb = getSupabase();
  if (sb) {
    const storagePath = `sfx/${eventKey}_${Date.now()}.${ext}`;
    const up = await sb.storage
      .from('audio')
      .upload(storagePath, file, { contentType: mimeType, upsert: true });
    if (up.error) throw new Error(up.error.message);
    const publicUrl = sb.storage.from('audio').getPublicUrl(storagePath).data.publicUrl;
    const { data, error } = await sb
      .from('sound_effects')
      .update({
        storage_path: storagePath,
        public_url: publicUrl,
        mime_type: mimeType,
        file_size_bytes: file.size,
        updated_at: now,
      })
      .eq('event_key', eventKey)
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return data as SoundEffect;
  }

  const key = `local:sfx:${eventKey}`;
  const url = await putLocalBlob(key, file);
  const state = await loadLocalState();
  const sfx = state.soundEffects.find((s) => s.event_key === eventKey);
  if (!sfx) throw new Error('Sound effect slot not found.');
  sfx.storage_path = key;
  sfx.public_url = url;
  sfx.mime_type = mimeType;
  sfx.file_size_bytes = file.size;
  sfx.updated_at = now;
  state.settings.updated_at = now;
  await saveLocalState(state);
  return { ...sfx };
}

export async function updateSoundEffect(
  eventKey: SoundEffectKey,
  patch: Partial<Pick<SoundEffect, 'enabled' | 'volume'>>
): Promise<void> {
  const now = new Date().toISOString();
  const sb = getSupabase();
  if (sb) {
    const { error } = await sb
      .from('sound_effects')
      .update({ ...patch, updated_at: now })
      .eq('event_key', eventKey);
    if (error) throw new Error(error.message);
    return;
  }
  const state = await loadLocalState();
  const sfx = state.soundEffects.find((s) => s.event_key === eventKey);
  if (sfx) {
    Object.assign(sfx, patch, { updated_at: now });
    state.settings.updated_at = now;
    await saveLocalState(state);
  }
}

export async function clearSoundEffect(eventKey: SoundEffectKey): Promise<void> {
  const now = new Date().toISOString();
  const sb = getSupabase();
  if (sb) {
    const { data: row } = await sb
      .from('sound_effects')
      .select('storage_path')
      .eq('event_key', eventKey)
      .maybeSingle();
    if (row?.storage_path) await sb.storage.from('audio').remove([row.storage_path]);
    await sb
      .from('sound_effects')
      .update({ storage_path: null, public_url: null, mime_type: null, file_size_bytes: null, updated_at: now })
      .eq('event_key', eventKey);
    return;
  }
  const state = await loadLocalState();
  const sfx = state.soundEffects.find((s) => s.event_key === eventKey);
  if (sfx) {
    if (sfx.storage_path) await deleteLocalBlob(sfx.storage_path);
    sfx.storage_path = null;
    sfx.public_url = null;
    sfx.mime_type = null;
    sfx.file_size_bytes = null;
    sfx.updated_at = now;
    await saveLocalState(state);
  }
}

export { isSupabaseConfigured };
