export type SceneId =
  | 'opening'
  | 'bouquet'
  | 'gallery'
  | 'pink_carpet'
  | 'yes'
  | 'special_journey'
  | 'letter'
  | 'hub'
  | 'cinema'
  | 'conversation_room'
  | 'train_station'
  | 'final';

export const SCENE_ORDER: SceneId[] = [
  'opening',
  'bouquet',
  'gallery',
  'pink_carpet',
  'yes',
  'special_journey',
  'letter',
  'hub',
  'cinema',
  'conversation_room',
  'train_station',
  'final',
];

export type TextSection =
  | 'opening'
  | 'bouquet'
  | 'gallery'
  | 'pink_carpet'
  | 'yes'
  | 'letter'
  | 'final'
  | 'interface';

export interface ExperienceSettings {
  id: string;
  partner_a_name: string;
  partner_b_name: string;
  new_year_number: string;
  experience_title: string;
  music_enabled: boolean;
  autoplay_after_interaction: boolean;
  default_music_volume: number;
  fade_in_duration_ms: number;
  fade_out_duration_ms: number;
  continue_music_between_scenes: boolean;
  play_music_in_opening: boolean;
  play_music_in_letter: boolean;
  play_music_in_final: boolean;
  skip_enabled: boolean;
  replay_enabled: boolean;
  final_scene_enabled: boolean;
  active_music_track_id: string | null;
  active_letter_id: string | null;
  is_published: boolean;
  updated_at: string;
}

export interface TextEntry {
  key: string;
  section: TextSection;
  label: string;
  description: string;
  published_value: string;
  draft_value: string;
  default_value: string;
  is_multiline: boolean;
  is_published: boolean;
  display_order: number;
  updated_at: string;
}

export interface GalleryPhoto {
  id: string;
  title: string;
  caption: string;
  image_path: string;
  image_url: string;
  thumbnail_path: string | null;
  thumbnail_url: string | null;
  media_type?: 'image' | 'video';
  width: number | null;
  height: number | null;
  file_size_bytes: number | null;
  display_order: number;
  is_published: boolean;
  draft_title: string | null;
  draft_caption: string | null;
  created_at: string;
  updated_at: string;
}

export interface Letter {
  id: string;
  title: string;
  intro_text: string;
  body_html: string;
  signature: string;
  is_published: boolean;
  is_active: boolean;
  display_order: number;
  created_at: string;
  updated_at: string;
}

export interface MusicTrack {
  id: string;
  name: string;
  storage_path: string;
  public_url: string;
  mime_type: string;
  file_format: string;
  file_size_bytes: number;
  duration_seconds: number | null;
  is_active: boolean;
  is_published: boolean;
  created_at: string;
  updated_at: string;
}

export type SceneAudioMode = 'continue' | 'track' | 'silent';

export interface SceneAudioConfig {
  scene_id: SceneId;
  scene_label: string;
  mode: SceneAudioMode;
  track_id: string | null;
  volume_override: number | null;
  updated_at: string;
}

export type SoundEffectKey =
  | 'bouquet'
  | 'button_click'
  | 'yes_celebration'
  | 'hearts'
  | 'fireworks';

export interface SoundEffect {
  event_key: SoundEffectKey;
  label: string;
  storage_path: string | null;
  public_url: string | null;
  mime_type: string | null;
  file_size_bytes: number | null;
  enabled: boolean;
  volume: number;
  updated_at: string;
}

export interface ExperienceBundle {
  settings: ExperienceSettings;
  texts: Record<string, string>;
  textEntries: TextEntry[];
  photos: GalleryPhoto[];
  letter: Letter | null;
  letters: Letter[];
  tracks: MusicTrack[];
  sceneAudio: SceneAudioConfig[];
  soundEffects: SoundEffect[];
  isDraftPreview: boolean;
  storageMode: 'supabase' | 'local';
}

export interface AdminUserSession {
  id: string;
  email: string;
  displayName: string;
  mode: 'supabase' | 'local';
}

export interface DashboardStats {
  publishedPhotosCount: number;
  totalPhotosCount: number;
  lettersCount: number;
  publishedLettersCount: number;
  tracksCount: number;
  textsCount: number;
  dirtyDraftTextsCount: number;
  isPublished: boolean;
  lastUpdated: string;
  storageMode: 'supabase' | 'local';
}
