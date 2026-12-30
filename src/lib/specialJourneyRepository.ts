import {
  DEFAULT_SPECIAL_JOURNEY_CONFIG,
  type JourneyMessage,
  type SpecialJourneyBundle,
  type SpecialJourneyConfig,
} from '../types/specialJourney';
import { optimizeGalleryImage } from './imageOptimize';
import { deleteLocalBlob, getLocalBlobUrl, putLocalBlob } from './localDb';
import { getSupabase } from './supabase';

const LOCAL_CONFIG_KEY = 'mm_special_journey_config_v1';
const LOCAL_MESSAGES_KEY = 'mm_special_journey_messages_v1';

const uid = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `sj_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;

function notifyPublicUpdate() {
  try {
    localStorage.setItem('mark_milly_last_update', String(Date.now()));
  } catch {
    // ignore
  }
}

function readLocalConfig(): SpecialJourneyConfig {
  try {
    const raw = localStorage.getItem(LOCAL_CONFIG_KEY);
    if (!raw) return DEFAULT_SPECIAL_JOURNEY_CONFIG();
    return { ...DEFAULT_SPECIAL_JOURNEY_CONFIG(), ...JSON.parse(raw) };
  } catch {
    return DEFAULT_SPECIAL_JOURNEY_CONFIG();
  }
}

function writeLocalConfig(cfg: SpecialJourneyConfig) {
  try {
    localStorage.setItem(LOCAL_CONFIG_KEY, JSON.stringify(cfg));
  } catch {
    // ignore
  }
}

function readLocalMessages(): JourneyMessage[] {
  try {
    const raw = localStorage.getItem(LOCAL_MESSAGES_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

function writeLocalMessages(msgs: JourneyMessage[]) {
  try {
    localStorage.setItem(LOCAL_MESSAGES_KEY, JSON.stringify(msgs));
  } catch {
    // ignore
  }
}

export async function loadSpecialJourneyBundle(): Promise<SpecialJourneyBundle> {
  const supabase = getSupabase();
  if (supabase) {
    try {
      const [cfgRes, msgRes] = await Promise.all([
        supabase.from('special_journey_config').select('*').eq('id', 'default').maybeSingle(),
        supabase.from('journey_messages').select('*').order('created_at', { ascending: true }),
      ]);

      const mergedCfg: SpecialJourneyConfig = cfgRes.data
        ? {
            ...DEFAULT_SPECIAL_JOURNEY_CONFIG(),
            ...cfgRes.data,
            star_reasons: Array.isArray(cfgRes.data.star_reasons)
              ? cfgRes.data.star_reasons
              : DEFAULT_SPECIAL_JOURNEY_CONFIG().star_reasons,
            timeline_events: Array.isArray(cfgRes.data.timeline_events)
              ? cfgRes.data.timeline_events
              : DEFAULT_SPECIAL_JOURNEY_CONFIG().timeline_events,
          }
        : readLocalConfig();

      const messages: JourneyMessage[] =
        !msgRes.error && Array.isArray(msgRes.data)
          ? (msgRes.data as JourneyMessage[])
          : readLocalMessages();

      if (mergedCfg.gift_photo_path?.startsWith('local:')) {
        const localUrl = await getLocalBlobUrl(mergedCfg.gift_photo_path);
        if (localUrl) mergedCfg.gift_photo_url = localUrl;
      }

      return { config: mergedCfg, messages };
    } catch {
      // Fallback cleanly to local storage if migration hasn't run yet
    }
  }

  const cfg = readLocalConfig();
  if (cfg.gift_photo_path?.startsWith('local:')) {
    const localUrl = await getLocalBlobUrl(cfg.gift_photo_path);
    if (localUrl) cfg.gift_photo_url = localUrl;
  }
  return { config: cfg, messages: readLocalMessages() };
}

export async function saveSpecialJourneyConfig(
  cfg: SpecialJourneyConfig
): Promise<SpecialJourneyConfig> {
  const next: SpecialJourneyConfig = {
    ...cfg,
    id: 'default',
    gate_code: cfg.gate_code.replace(/\D/g, '').slice(0, 10) || '582024',
    updated_at: new Date().toISOString(),
  };

  const supabase = getSupabase();
  if (supabase) {
    const { error } = await supabase.from('special_journey_config').upsert(next, { onConflict: 'id' });
    if (error) {
      // Still save locally so Mark never loses edits if SQL migration hasn't been executed yet
      writeLocalConfig(next);
      notifyPublicUpdate();
      throw new Error(
        `Saved locally, but Supabase returned: ${error.message}. Run supabase/special_journey_migration.sql in Supabase SQL Editor.`
      );
    }
  }

  writeLocalConfig(next);
  notifyPublicUpdate();
  return next;
}

export async function addJourneyMessage(input: {
  sender_side: 'one' | 'two';
  sender_name: string;
  body: string;
}): Promise<JourneyMessage> {
  const trimmed = input.body.trim().slice(0, 1000);
  if (!trimmed) throw new Error('Message cannot be empty.');
  const msg: JourneyMessage = {
    id: uid(),
    sender_side: input.sender_side,
    sender_name: input.sender_name.trim().slice(0, 40) || (input.sender_side === 'one' ? 'Mark' : 'Milly'),
    body: trimmed,
    created_at: new Date().toISOString(),
  };

  const supabase = getSupabase();
  if (supabase) {
    const { data, error } = await supabase
      .from('journey_messages')
      .insert({
        id: msg.id,
        sender_side: msg.sender_side,
        sender_name: msg.sender_name,
        body: msg.body,
      })
      .select('*')
      .single();
    if (!error && data) {
      const saved = data as JourneyMessage;
      writeLocalMessages([...readLocalMessages().filter((m) => m.id !== saved.id), saved]);
      return saved;
    }
  }

  const all = [...readLocalMessages(), msg];
  writeLocalMessages(all);
  return msg;
}

export async function deleteJourneyMessage(id: string): Promise<void> {
  const supabase = getSupabase();
  if (supabase) {
    await supabase.from('journey_messages').delete().eq('id', id);
  }
  writeLocalMessages(readLocalMessages().filter((m) => m.id !== id));
}

export async function uploadGiftPhoto(
  file: File,
  oldPath?: string | null
): Promise<{ url: string; path: string }> {
  const opt = await optimizeGalleryImage(file);
  const path = `special-gift/${uid()}.${opt.extension}`;

  const supabase = getSupabase();
  if (supabase) {
    const { error } = await supabase.storage
      .from('gallery')
      .upload(path, opt.fullBlob, { contentType: opt.mimeType, upsert: false });
    if (!error) {
      if (oldPath && !oldPath.startsWith('local:')) {
        void supabase.storage.from('gallery').remove([oldPath]);
      }
      const { data } = supabase.storage.from('gallery').getPublicUrl(path);
      return { url: data.publicUrl, path };
    }
  }

  // Local IndexedDB fallback
  if (oldPath?.startsWith('local:')) {
    await deleteLocalBlob(oldPath).catch(() => {});
  }
  const localKey = `local:gift:${uid()}`;
  await putLocalBlob(localKey, opt.fullBlob);
  const url = (await getLocalBlobUrl(localKey)) || '';
  return { url, path: localKey };
}
