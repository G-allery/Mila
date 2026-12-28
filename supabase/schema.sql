-- =============================================================================
-- MARK & MILLY — 2027 INTERACTIVE 3D NEW YEAR EXPERIENCE
-- Complete Supabase PostgreSQL Schema, RLS Policies & Storage Setup
-- =============================================================================

-- Enable UUID extension
create extension if not exists "pgcrypto";

-- -----------------------------------------------------------------------------
-- 1. ADMIN USERS TABLE
-- Links Supabase Auth users authorized to manage the private /admin dashboard.
-- -----------------------------------------------------------------------------
create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  display_name text not null default 'Mark',
  role text not null default 'admin' check (role in ('admin', 'owner')),
  created_at timestamptz not null default now()
);

-- Security-definer helper for RLS checks (prevents recursive RLS issues)
create or replace function public.is_admin()
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1
    from public.admin_users
    where user_id = auth.uid()
  );
$$;

-- Helper trigger function for updated_at timestamps
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- 2. EXPERIENCE SETTINGS (Single row configuration)
-- -----------------------------------------------------------------------------
create table if not exists public.experience_settings (
  id text primary key default 'default',
  partner_a_name text not null default 'Mark',
  partner_b_name text not null default 'Milly',
  new_year_number text not null default '2027',
  experience_title text not null default 'Mark & Milly — Stepping into 2027',
  music_enabled boolean not null default true,
  autoplay_after_interaction boolean not null default true,
  default_music_volume numeric(3,2) not null default 0.70 check (default_music_volume >= 0 and default_music_volume <= 1),
  fade_in_duration_ms integer not null default 1800 check (fade_in_duration_ms >= 0 and fade_in_duration_ms <= 15000),
  fade_out_duration_ms integer not null default 1400 check (fade_out_duration_ms >= 0 and fade_out_duration_ms <= 15000),
  continue_music_between_scenes boolean not null default true,
  play_music_in_opening boolean not null default true,
  play_music_in_letter boolean not null default true,
  play_music_in_final boolean not null default true,
  skip_enabled boolean not null default true,
  replay_enabled boolean not null default true,
  final_scene_enabled boolean not null default true,
  active_music_track_id uuid,
  active_letter_id uuid,
  is_published boolean not null default true,
  draft_json jsonb,
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_experience_settings_updated on public.experience_settings;
create trigger trg_experience_settings_updated
before update on public.experience_settings
for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 3. EDITABLE TEXT CONTENT (Every user-facing string)
-- -----------------------------------------------------------------------------
create table if not exists public.text_entries (
  key text primary key,
  section text not null,
  label text not null,
  description text default '',
  published_value text not null,
  draft_value text not null,
  default_value text not null,
  is_multiline boolean not null default false,
  is_published boolean not null default true,
  display_order integer not null default 0,
  updated_at timestamptz not null default now()
);

create index if not exists idx_text_entries_section on public.text_entries(section, display_order);

drop trigger if exists trg_text_entries_updated on public.text_entries;
create trigger trg_text_entries_updated
before update on public.text_entries
for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 4. GALLERY PHOTOGRAPHS (Dynamic count, drag-and-drop ordered)
-- -----------------------------------------------------------------------------
create table if not exists public.gallery_photos (
  id uuid primary key default gen_random_uuid(),
  title text not null default '',
  caption text not null default '',
  image_path text not null,
  image_url text not null,
  thumbnail_path text,
  thumbnail_url text,
  width integer,
  height integer,
  file_size_bytes integer,
  display_order integer not null default 0,
  is_published boolean not null default false,
  draft_title text,
  draft_caption text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_gallery_photos_order on public.gallery_photos(is_published, display_order);

drop trigger if exists trg_gallery_photos_updated on public.gallery_photos;
create trigger trg_gallery_photos_updated
before update on public.gallery_photos
for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 5. LETTERS (Unlimited rich-text letters, one active published)
-- -----------------------------------------------------------------------------
create table if not exists public.letters (
  id uuid primary key default gen_random_uuid(),
  title text not null default 'To my favorite person',
  intro_text text not null default 'A letter for you',
  body_html text not null default '<p></p>',
  signature text not null default 'With love, Mark',
  is_published boolean not null default false,
  is_active boolean not null default false,
  display_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_letters_active on public.letters(is_published, is_active);

drop trigger if exists trg_letters_updated on public.letters;
create trigger trg_letters_updated
before update on public.letters
for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 6. MUSIC TRACKS (Unlimited uploads: MP3, WAV, OGG)
-- -----------------------------------------------------------------------------
create table if not exists public.music_tracks (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  storage_path text not null,
  public_url text not null,
  mime_type text not null,
  file_format text not null,
  file_size_bytes integer not null default 0,
  duration_seconds numeric(10,2),
  is_active boolean not null default false,
  is_published boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_music_tracks_updated on public.music_tracks;
create trigger trg_music_tracks_updated
before update on public.music_tracks
for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 7. SCENE-SPECIFIC AUDIO CONFIGURATION
-- -----------------------------------------------------------------------------
create table if not exists public.scene_audio_config (
  scene_id text primary key check (scene_id in ('opening', 'bouquet', 'gallery', 'pink_carpet', 'yes', 'letter', 'final')),
  scene_label text not null,
  mode text not null default 'continue' check (mode in ('continue', 'track', 'silent')),
  track_id uuid references public.music_tracks(id) on delete set null,
  volume_override numeric(3,2) check (volume_override is null or (volume_override >= 0 and volume_override <= 1)),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_scene_audio_config_updated on public.scene_audio_config;
create trigger trg_scene_audio_config_updated
before update on public.scene_audio_config
for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 8. SOUND EFFECTS LIBRARY
-- -----------------------------------------------------------------------------
create table if not exists public.sound_effects (
  event_key text primary key check (event_key in ('bouquet', 'button_click', 'yes_celebration', 'hearts', 'fireworks')),
  label text not null,
  storage_path text,
  public_url text,
  mime_type text,
  file_size_bytes integer,
  enabled boolean not null default true,
  volume numeric(3,2) not null default 0.60 check (volume >= 0 and volume <= 1),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_sound_effects_updated on public.sound_effects;
create trigger trg_sound_effects_updated
before update on public.sound_effects
for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 9. ROW LEVEL SECURITY (RLS)
-- -----------------------------------------------------------------------------
alter table public.admin_users enable row level security;
alter table public.experience_settings enable row level security;
alter table public.text_entries enable row level security;
alter table public.gallery_photos enable row level security;
alter table public.letters enable row level security;
alter table public.music_tracks enable row level security;
alter table public.scene_audio_config enable row level security;
alter table public.sound_effects enable row level security;

-- admin_users: only self or admin can read
drop policy if exists "admin_users_select_self" on public.admin_users;
create policy "admin_users_select_self" on public.admin_users
  for select using (auth.uid() = user_id or public.is_admin());

-- experience_settings: public reads published row; admin full access
drop policy if exists "settings_public_read" on public.experience_settings;
create policy "settings_public_read" on public.experience_settings
  for select using (is_published = true or public.is_admin());
drop policy if exists "settings_admin_all" on public.experience_settings;
create policy "settings_admin_all" on public.experience_settings
  for all using (public.is_admin()) with check (public.is_admin());

-- text_entries: public reads published entries; admin full access
drop policy if exists "texts_public_read" on public.text_entries;
create policy "texts_public_read" on public.text_entries
  for select using (is_published = true or public.is_admin());
drop policy if exists "texts_admin_all" on public.text_entries;
create policy "texts_admin_all" on public.text_entries
  for all using (public.is_admin()) with check (public.is_admin());

-- gallery_photos: public reads ONLY published photos; admin full access
drop policy if exists "photos_public_read" on public.gallery_photos;
create policy "photos_public_read" on public.gallery_photos
  for select using (is_published = true or public.is_admin());
drop policy if exists "photos_admin_all" on public.gallery_photos;
create policy "photos_admin_all" on public.gallery_photos
  for all using (public.is_admin()) with check (public.is_admin());

-- letters: public reads ONLY published letters; admin full access
drop policy if exists "letters_public_read" on public.letters;
create policy "letters_public_read" on public.letters
  for select using (is_published = true or public.is_admin());
drop policy if exists "letters_admin_all" on public.letters;
create policy "letters_admin_all" on public.letters
  for all using (public.is_admin()) with check (public.is_admin());

-- music_tracks: public reads ONLY published tracks; admin full access
drop policy if exists "tracks_public_read" on public.music_tracks;
create policy "tracks_public_read" on public.music_tracks
  for select using (is_published = true or public.is_admin());
drop policy if exists "tracks_admin_all" on public.music_tracks;
create policy "tracks_admin_all" on public.music_tracks
  for all using (public.is_admin()) with check (public.is_admin());

-- scene_audio_config: public read; admin write
drop policy if exists "scene_audio_public_read" on public.scene_audio_config;
create policy "scene_audio_public_read" on public.scene_audio_config
  for select using (true);
drop policy if exists "scene_audio_admin_all" on public.scene_audio_config;
create policy "scene_audio_admin_all" on public.scene_audio_config
  for all using (public.is_admin()) with check (public.is_admin());

-- sound_effects: public read; admin write
drop policy if exists "sfx_public_read" on public.sound_effects;
create policy "sfx_public_read" on public.sound_effects
  for select using (true);
drop policy if exists "sfx_admin_all" on public.sound_effects;
create policy "sfx_admin_all" on public.sound_effects
  for all using (public.is_admin()) with check (public.is_admin());

-- -----------------------------------------------------------------------------
-- 10. SUPABASE STORAGE BUCKETS & POLICIES
-- -----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('gallery', 'gallery', true, 52428800, array['image/jpeg','image/png','image/webp','video/mp4','video/webm','video/quicktime']),
  ('audio', 'audio', true, 52428800, array['audio/mpeg','audio/mp3','audio/wav','audio/x-wav','audio/ogg'])
on conflict (id) do update
set file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

-- Public read for gallery & audio buckets
drop policy if exists "gallery_public_select" on storage.objects;
create policy "gallery_public_select" on storage.objects
  for select using (bucket_id = 'gallery');

drop policy if exists "audio_public_select" on storage.objects;
create policy "audio_public_select" on storage.objects
  for select using (bucket_id = 'audio');

-- Admin-only insert/update/delete for gallery & audio buckets
drop policy if exists "gallery_admin_write" on storage.objects;
create policy "gallery_admin_write" on storage.objects
  for all using (bucket_id = 'gallery' and public.is_admin())
  with check (bucket_id = 'gallery' and public.is_admin());

drop policy if exists "audio_admin_write" on storage.objects;
create policy "audio_admin_write" on storage.objects
  for all using (bucket_id = 'audio' and public.is_admin())
  with check (bucket_id = 'audio' and public.is_admin());
