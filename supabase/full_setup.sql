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


-- =============================================================================
-- MARK & MILLY — DEFAULT SEED DATA
-- Run AFTER schema.sql in Supabase SQL Editor.
-- =============================================================================

insert into public.experience_settings (id)
values ('default')
on conflict (id) do nothing;

insert into public.scene_audio_config (scene_id, scene_label, mode)
values
  ('opening', 'Opening', 'continue'),
  ('bouquet', 'The Bouquet', 'continue'),
  ('gallery', 'Memory Gallery', 'continue'),
  ('pink_carpet', 'The Pink Carpet', 'continue'),
  ('yes', 'Celebration (YES)', 'continue'),
  ('letter', 'The Letter', 'continue'),
  ('final', 'Fireworks Finale', 'continue')
on conflict (scene_id) do nothing;

insert into public.sound_effects (event_key, label, enabled, volume)
values
  ('bouquet', 'Bouquet Presentation', true, 0.55),
  ('button_click', 'Button Interactions', true, 0.40),
  ('yes_celebration', 'YES Celebration', true, 0.70),
  ('hearts', 'Heart Effects', true, 0.50),
  ('fireworks', 'Fireworks Bursts', true, 0.65)
on conflict (event_key) do nothing;

insert into public.text_entries (key, section, label, description, published_value, draft_value, default_value, is_multiline, display_order)
values
  -- Opening
  ('opening.main_message', 'opening', 'Main Message', 'First romantic line shown on the opening screen', 'Before the year begins...', 'Before the year begins...', 'Before the year begins...', false, 1),
  ('opening.secondary_message', 'opening', 'Secondary Message', 'Second line revealed right after the main message', 'I have something special for you.', 'I have something special for you.', 'I have something special for you.', false, 2),
  ('opening.button_label', 'opening', 'Opening Button', 'Button label that starts music and enters the 3D gallery', 'Step into 2027', 'Step into 2027', 'Step into 2027', false, 3),

  -- Bouquet
  ('bouquet.caption_1', 'bouquet', 'First Caption', 'Shown as Mark approaches Milly', 'I got you something...', 'I got you something...', 'I got you something...', false, 10),
  ('bouquet.caption_2', 'bouquet', 'Second Caption', 'Shown as Mark kneels with the bouquet', 'Just for you.', 'Just for you.', 'Just for you.', false, 11),
  ('bouquet.dialogue', 'bouquet', 'Additional Dialogue', 'Optional gentle line after Milly receives the bouquet', 'Every flower reminds me of the warmth you bring into my life.', 'Every flower reminds me of the warmth you bring into my life.', 'Every flower reminds me of the warmth you bring into my life.', true, 12),

  -- Gallery
  ('gallery.intro', 'gallery', 'Gallery Introduction', 'Shown briefly when Mark and Milly begin walking', 'Every frame holds a moment I never want to forget.', 'Every frame holds a moment I never want to forget.', 'Every frame holds a moment I never want to forget.', false, 20),
  ('gallery.empty_title', 'gallery', 'Empty Gallery Fallback Title', 'Displayed only if no photos are published yet', 'Our Gallery Awaits', 'Our Gallery Awaits', 'Our Gallery Awaits', false, 21),
  ('gallery.empty_caption', 'gallery', 'Empty Gallery Fallback Caption', 'Displayed only if no photos are published yet', 'Upload your favorite memories together in the admin dashboard.', 'Upload your favorite memories together in the admin dashboard.', 'Upload your favorite memories together in the admin dashboard.', false, 22),

  -- Pink Carpet
  ('pink_carpet.question', 'pink_carpet', 'Main Question', 'Displayed on the grand screen at the end of the gallery', 'Do you want me in your 2027? ❤️', 'Do you want me in your 2027? ❤️', 'Do you want me in your 2027? ❤️', false, 30),
  ('pink_carpet.yes_button', 'pink_carpet', 'YES Button', 'Affirmative button label', 'YES ❤️', 'YES ❤️', 'YES ❤️', false, 31),
  ('pink_carpet.no_button', 'pink_carpet', 'NO Button', 'Playful button label', 'NO', 'NO', 'NO', false, 32),
  ('pink_carpet.no_msg_1', 'pink_carpet', 'NO Reaction 1', 'First playful prompt after clicking NO', 'Wait... are you sure?', 'Wait... are you sure?', 'Wait... are you sure?', false, 33),
  ('pink_carpet.no_msg_2', 'pink_carpet', 'NO Reaction 2', 'Second playful prompt', 'Try again.', 'Try again.', 'Try again.', false, 34),
  ('pink_carpet.no_msg_3', 'pink_carpet', 'NO Reaction 3', 'Third playful prompt', 'Okay, now you''re just playing...', 'Okay, now you''re just playing...', 'Okay, now you''re just playing...', false, 35),
  ('pink_carpet.no_msg_4', 'pink_carpet', 'NO Reaction 4', 'Fourth playful prompt', 'Okay, last chance...', 'Okay, last chance...', 'Okay, last chance...', false, 36),
  ('pink_carpet.no_msg_5', 'pink_carpet', 'NO Reaction 5', 'Extra playful prompt', 'Even the cat knows the answer is YES!', 'Even the cat knows the answer is YES!', 'Even the cat knows the answer is YES!', false, 37),
  ('pink_carpet.cat_idle', 'pink_carpet', 'Cat Idle Message', 'Cute cat bubble before interaction', 'Mrrp... tap carefully!', 'Mrrp... tap carefully!', 'Mrrp... tap carefully!', false, 38),
  ('pink_carpet.cat_no_1', 'pink_carpet', 'Cat Reaction 1', 'Cat reaction on first NO', 'Wait... what?!', 'Wait... what?!', 'Wait... what?!', false, 39),
  ('pink_carpet.cat_no_2', 'pink_carpet', 'Cat Reaction 2', 'Cat reaction on second NO', '*judges softly*', '*judges softly*', '*judges softly*', false, 40),
  ('pink_carpet.cat_no_3', 'pink_carpet', 'Cat Reaction 3', 'Cat reaction on third NO', 'My paws are begging...', 'My paws are begging...', 'My paws are begging...', false, 41),
  ('pink_carpet.cat_no_4', 'pink_carpet', 'Cat Reaction 4', 'Cat reaction on fourth NO', 'Press the golden one!', 'Press the golden one!', 'Press the golden one!', false, 42),

  -- YES Scene
  ('yes.celebration_message', 'yes', 'Celebration Message', 'Displayed immediately after YES is tapped', 'I knew it. ❤️', 'I knew it. ❤️', 'I knew it. ❤️', false, 50),
  ('yes.transition_message', 'yes', 'Transition Message', 'Displayed as camera approaches the letter', 'Then let''s make another year worth remembering.', 'Then let''s make another year worth remembering.', 'Then let''s make another year worth remembering.', false, 51),
  ('yes.cat_celebrate', 'yes', 'Cat Celebration Message', 'Cat bubble after YES', 'Yay!! Best decision ever! 🎉', 'Yay!! Best decision ever! 🎉', 'Yay!! Best decision ever! 🎉', false, 52),

  -- Letter
  ('letter.heading', 'letter', 'Letter Heading', 'Default heading above the letter', 'To my favorite person', 'To my favorite person', 'To my favorite person', false, 60),
  ('letter.intro_text', 'letter', 'Decorative Card Text', 'Small card beside the screen', 'A letter for you', 'A letter for you', 'A letter for you', false, 61),
  ('letter.signature', 'letter', 'Default Signature', 'Handwritten-style closing signature', 'With love, Mark', 'With love, Mark', 'With love, Mark', false, 62),
  ('letter.continue_button', 'letter', 'Continue Button', 'Proceed from the letter to the sunset finale', 'Watch the sunset', 'Watch the sunset', 'Watch the sunset', false, 63),
  ('letter.replay_button', 'letter', 'Replay Letter Button', 'Replays the letter reveal animation', 'Replay letter', 'Replay letter', 'Replay letter', false, 64),

  -- Final Scene
  ('final.quote', 'final', 'Final Ending Sentence', 'Centered minimal sentence faded in over black at the end of the movie', 'Out of all the places in the universe, I''m glad our paths crossed.', 'Out of all the places in the universe, I''m glad our paths crossed.', 'Out of all the places in the universe, I''m glad our paths crossed.', true, 69),
  ('final.greeting', 'final', 'New Year Greeting', 'Optional headline (legacy)', 'Happy New Year 2027 ❤️', 'Happy New Year 2027 ❤️', 'Happy New Year 2027 ❤️', false, 70),
  ('final.secondary_message', 'final', 'Secondary Message', 'Emotional line beneath the greeting', 'Here''s to another year of memories, moments and us.', 'Here''s to another year of memories, moments and us.', 'Here''s to another year of memories, moments and us.', false, 71),
  ('final.closing_message', 'final', 'Closing Message', 'Subtle sign-off message', 'Forever grateful to step into every tomorrow beside you.', 'Forever grateful to step into every tomorrow beside you.', 'Forever grateful to step into every tomorrow beside you.', false, 72),

  -- Interface
  ('ui.loading_1', 'interface', 'Loading Message 1', 'Shown while initializing the 3D gallery', 'Preparing our gallery...', 'Preparing our gallery...', 'Preparing our gallery...', false, 80),
  ('ui.loading_2', 'interface', 'Loading Message 2', 'Shown while loading character models', 'Bringing Mark & Milly to life...', 'Bringing Mark & Milly to life...', 'Bringing Mark & Milly to life...', false, 81),
  ('ui.loading_3', 'interface', 'Loading Message 3', 'Shown while lighting the candles', 'Lighting the candles for 2027...', 'Lighting the candles for 2027...', 'Lighting the candles for 2027...', false, 82),
  ('ui.rotate_title', 'interface', 'Rotate Phone Title', 'Portrait mode prompt headline', 'Turn your phone sideways', 'Turn your phone sideways', 'Turn your phone sideways', false, 83),
  ('ui.rotate_subtitle', 'interface', 'Rotate Phone Subtitle', 'Portrait mode prompt description', 'This experience was crafted in cinema landscape just for you.', 'This experience was crafted in cinema landscape just for you.', 'This experience was crafted in cinema landscape just for you.', false, 84),
  ('ui.skip_button', 'interface', 'Skip Button', 'Subtle scene skip label', 'Continue', 'Continue', 'Continue', false, 85),
  ('ui.replay_button', 'interface', 'Replay Button', 'Restart experience from beginning', 'Replay from beginning', 'Replay from beginning', 'Replay from beginning', false, 86),
  ('ui.music_on', 'interface', 'Music Playing Label', 'Audio pill tooltip/aria label when unmuted', 'Sound on', 'Sound on', 'Sound on', false, 87),
  ('ui.music_off', 'interface', 'Music Muted Label', 'Audio pill tooltip/aria label when muted', 'Sound muted', 'Sound muted', 'Sound muted', false, 88),
  ('ui.error_asset', 'interface', 'Asset Error Message', 'Graceful fallback message if media fails to load', 'Some assets took a moment to load. Please tap to continue.', 'Some assets took a moment to load. Please tap to continue.', 'Some assets took a moment to load. Please tap to continue.', false, 89),
  ('social.title', 'interface', 'Social Link Title', 'Headline shown when sharing the link on WhatsApp / Instagram', 'Mark & Milly — Stepping into 2027', 'Mark & Milly — Stepping into 2027', 'Mark & Milly — Stepping into 2027', false, 90),
  ('social.description', 'interface', 'Social Link Description', 'Short description shown under the link preview image', 'Before the year begins... step into a private 3D New Year gallery crafted just for you.', 'Before the year begins... step into a private 3D New Year gallery crafted just for you.', 'Before the year begins... step into a private 3D New Year gallery crafted just for you.', true, 91),
  ('social.image_url', 'interface', 'Social Link Image URL', 'Preview image URL shown in WhatsApp / social cards (1200x630 recommended)', 'https://mila79.vercel.app/og-image.png', 'https://mila79.vercel.app/og-image.png', 'https://mila79.vercel.app/og-image.png', false, 92)
on conflict (key) do nothing;

insert into public.letters (title, intro_text, body_html, signature, is_published, is_active, display_order)
select
  'To my favorite person',
  'A letter for you',
  '<p>My dearest Milly,</p><p>As the last hours of the year quietly fade, I find myself looking back at every laugh, every quiet moment, and every small memory we shared. Somehow, you turned an ordinary year into something I will cherish forever.</p><p>I built this little gallery for us because you deserve a place that feels as warm, thoughtful, and unforgettable as you make every single day feel. Thank you for your kindness, your smile, and the way you light up every room you walk into.</p><p>As we step into 2027 together, I only have one wish: to keep choosing you, laughing with you, and creating a hundred more memories worth framing side by side.</p>',
  'With love, Mark',
  true,
  true,
  0
where not exists (select 1 from public.letters);

-- =============================================================================
-- MARK & MILLY — 2027 ADMIN ACTIVITY & VISITOR TRACKING SYSTEM
-- Supabase PostgreSQL Migration (Additive — preserves all existing tables)
-- Security: NEVER stores passwords, raw PIN inputs, or public-readable logs!
-- =============================================================================

create extension if not exists "pgcrypto";

-- Ensure helper exists (safe if schema.sql already created it)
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

-- -----------------------------------------------------------------------------
-- 1. VISITOR PROFILES (Privacy-conscious persistent visitor UUID)
-- -----------------------------------------------------------------------------
create table if not exists public.visitor_profiles (
  visitor_id uuid primary key,
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  total_sessions integer not null default 1,
  total_replays integer not null default 0,
  total_completed integer not null default 0,
  last_device_type text,
  last_browser text,
  last_os text
);

create index if not exists idx_visitor_profiles_last_seen on public.visitor_profiles(last_seen_at desc);

-- -----------------------------------------------------------------------------
-- 2. VISITOR SESSIONS (One record per visit; survives page refreshes)
-- -----------------------------------------------------------------------------
create table if not exists public.visitor_sessions (
  id uuid primary key default gen_random_uuid(),
  session_code text not null unique,
  visitor_id uuid not null references public.visitor_profiles(visitor_id) on delete cascade,
  is_returning_visitor boolean not null default false,
  is_draft_preview boolean not null default false,
  entry_at timestamptz not null default now(),
  last_heartbeat_at timestamptz not null default now(),
  exit_at timestamptz,
  experience_started_at timestamptz,
  completed_at timestamptz,
  duration_seconds integer not null default 0 check (duration_seconds >= 0),
  active_seconds integer not null default 0 check (active_seconds >= 0),
  idle_seconds integer not null default 0 check (idle_seconds >= 0),
  longest_idle_seconds integer not null default 0 check (longest_idle_seconds >= 0),
  status text not null default 'Active' check (status in ('Active', 'Completed', 'Abandoned', 'Interrupted')),
  reached_scene text not null default 'opening',
  abandoned_scene text,
  experience_started boolean not null default false,
  experience_completed boolean not null default false,
  was_refreshed boolean not null default false,
  refresh_count integer not null default 0,
  replay_count integer not null default 0,
  device_type text not null default 'desktop' check (device_type in ('mobile', 'tablet', 'desktop')),
  device_model text,
  os text,
  browser text,
  browser_version text,
  screen_resolution text,
  viewport_size text,
  timezone text,
  music_played boolean not null default false,
  music_play_count integer not null default 0,
  music_paused_count integer not null default 0,
  music_volume_changed boolean not null default false,
  music_playing_on_exit boolean not null default false,
  fullscreen_used boolean not null default false,
  fullscreen_enabled_count integer not null default 0,
  forward_nav_count integer not null default 0,
  backward_nav_count integer not null default 0,
  frame_skip_count integer not null default 0,
  repeated_nav_count integer not null default 0,
  total_frame_openings integer not null default 0,
  unique_frames_opened integer not null default 0,
  no_click_count integer not null default 0,
  frame16_opened boolean not null default false,
  frame16_first_opened_at timestamptz,
  frame16_attempted boolean not null default false,
  frame16_attempt_count integer not null default 0,
  frame16_wrong_count integer not null default 0,
  frame16_success_count integer not null default 0,
  frame16_first_try_success boolean not null default false,
  frame16_unlocked boolean not null default false,
  frame16_unlocked_at timestamptz,
  frame16_viewed_after_unlock boolean not null default false,
  frame16_view_seconds integer not null default 0,
  frame16_time_to_unlock_seconds integer,
  journey_steps jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

-- Ensure new columns exist when re-running migration on an existing database
alter table public.visitor_sessions
  add column if not exists no_click_count integer not null default 0;

create index if not exists idx_vs_entry_at on public.visitor_sessions(entry_at desc);
create index if not exists idx_vs_visitor_id on public.visitor_sessions(visitor_id);
create index if not exists idx_vs_status on public.visitor_sessions(status);
create index if not exists idx_vs_device_type on public.visitor_sessions(device_type);
create index if not exists idx_vs_frame16 on public.visitor_sessions(frame16_unlocked, frame16_attempt_count);
create index if not exists idx_vs_replay_count on public.visitor_sessions(replay_count);

-- -----------------------------------------------------------------------------
-- 3. CHRONOLOGICAL ACTIVITY TIMELINE EVENTS (deduped by client_event_id)
-- -----------------------------------------------------------------------------
create table if not exists public.visitor_events (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.visitor_sessions(id) on delete cascade,
  client_event_id text not null unique,
  event_type text not null,
  scene_id text,
  frame_number integer,
  frame_title text,
  replay_number integer not null default 0,
  duration_seconds integer,
  metadata jsonb not null default '{}'::jsonb,
  occurred_at timestamptz not null default now()
);

create index if not exists idx_ve_session_time on public.visitor_events(session_id, occurred_at asc);
create index if not exists idx_ve_type_time on public.visitor_events(event_type, occurred_at desc);
create index if not exists idx_ve_frame on public.visitor_events(frame_number);

-- -----------------------------------------------------------------------------
-- 4. REPLAY RECORDS (Tracks initial play + every explicit replay)
-- -----------------------------------------------------------------------------
create table if not exists public.visitor_replays (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.visitor_sessions(id) on delete cascade,
  client_replay_id text not null unique,
  replay_number integer not null default 0,
  replay_type text not null default 'full' check (replay_type in ('full', 'section')),
  section_name text,
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  duration_seconds integer not null default 0 check (duration_seconds >= 0),
  gap_from_previous_seconds integer,
  frames_visited integer[] not null default '{}'::integer[]
);

create index if not exists idx_vr_session_num on public.visitor_replays(session_id, replay_number asc);
create index if not exists idx_vr_started_at on public.visitor_replays(started_at desc);

-- -----------------------------------------------------------------------------
-- 5. FRAME INTERACTION AGGREGATES PER SESSION (Dynamic frame count)
-- -----------------------------------------------------------------------------
create table if not exists public.visitor_frame_interactions (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.visitor_sessions(id) on delete cascade,
  frame_number integer not null,
  frame_title text not null default '',
  is_locked_frame boolean not null default false,
  open_count integer not null default 0,
  revisit_count integer not null default 0,
  total_seconds integer not null default 0,
  longest_seconds integer not null default 0,
  skipped boolean not null default false,
  returned boolean not null default false,
  completed_interaction boolean not null default false,
  first_opened_at timestamptz,
  last_opened_at timestamptz,
  open_timestamps timestamptz[] not null default '{}'::timestamptz[],
  unique (session_id, frame_number)
);

create index if not exists idx_vfi_frame on public.visitor_frame_interactions(frame_number);
create index if not exists idx_vfi_session on public.visitor_frame_interactions(session_id);

-- -----------------------------------------------------------------------------
-- 6. FRAME 16 SECURITY ATTEMPT METADATA
-- SECURITY: NEVER stores actual password or raw PIN inputs! Only boolean result.
-- -----------------------------------------------------------------------------
create table if not exists public.visitor_pin_attempts (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.visitor_sessions(id) on delete cascade,
  client_attempt_id text not null unique,
  frame_number integer not null,
  attempt_number integer not null,
  is_correct boolean not null,
  elapsed_since_previous_seconds integer,
  attempted_at timestamptz not null default now()
);

create index if not exists idx_vpa_session_num on public.visitor_pin_attempts(session_id, attempt_number asc);
create index if not exists idx_vpa_attempted_at on public.visitor_pin_attempts(attempted_at desc);

-- -----------------------------------------------------------------------------
-- 7. RETENTION POLICY SETTINGS
-- -----------------------------------------------------------------------------
create table if not exists public.analytics_settings (
  id text primary key default 'default',
  retention_days integer not null default 0 check (retention_days >= 0 and retention_days <= 3650),
  auto_cleanup_enabled boolean not null default false,
  last_cleanup_at timestamptz,
  updated_at timestamptz not null default now()
);

insert into public.analytics_settings (id, retention_days, auto_cleanup_enabled)
values ('default', 0, false)
on conflict (id) do nothing;

-- -----------------------------------------------------------------------------
-- 8. ROW LEVEL SECURITY — STRICT ADMIN-ONLY READ/UPDATE/DELETE
-- -----------------------------------------------------------------------------
alter table public.visitor_profiles enable row level security;
alter table public.visitor_sessions enable row level security;
alter table public.visitor_events enable row level security;
alter table public.visitor_replays enable row level security;
alter table public.visitor_frame_interactions enable row level security;
alter table public.visitor_pin_attempts enable row level security;
alter table public.analytics_settings enable row level security;

drop policy if exists "vp_admin_all" on public.visitor_profiles;
create policy "vp_admin_all" on public.visitor_profiles
  for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "vs_admin_all" on public.visitor_sessions;
create policy "vs_admin_all" on public.visitor_sessions
  for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "ve_admin_all" on public.visitor_events;
create policy "ve_admin_all" on public.visitor_events
  for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "vr_admin_all" on public.visitor_replays;
create policy "vr_admin_all" on public.visitor_replays
  for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "vfi_admin_all" on public.visitor_frame_interactions;
create policy "vfi_admin_all" on public.visitor_frame_interactions
  for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "vpa_admin_all" on public.visitor_pin_attempts;
create policy "vpa_admin_all" on public.visitor_pin_attempts
  for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "as_admin_all" on public.analytics_settings;
create policy "as_admin_all" on public.analytics_settings
  for all using (public.is_admin()) with check (public.is_admin());

-- -----------------------------------------------------------------------------
-- 9. SAFE PUBLIC INGESTION RPC (SECURITY DEFINER)
-- Public visitors can ONLY submit their own session snapshot & deduped events.
-- They can NEVER read logs, delete logs, or submit raw password fields.
-- -----------------------------------------------------------------------------
create or replace function public.ingest_visitor_batch(payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_visitor_id uuid;
  v_session_id uuid;
  v_sess jsonb;
  v_ev jsonb;
  v_rep jsonb;
  v_fi jsonb;
  v_pa jsonb;
  v_existing_session boolean;
  v_is_returning boolean;
  v_now timestamptz := now();
  v_entry_at timestamptz;
  v_exit_at timestamptz;
  v_event_time timestamptz;
  v_sanitized_meta jsonb;
begin
  if payload is null or jsonb_typeof(payload) <> 'object' then
    return jsonb_build_object('ok', false, 'error', 'Invalid payload');
  end if;

  v_sess := payload->'session';
  if v_sess is null or jsonb_typeof(v_sess) <> 'object' then
    return jsonb_build_object('ok', false, 'error', 'Missing session');
  end if;

  v_visitor_id := nullif(v_sess->>'visitor_id', '')::uuid;
  v_session_id := nullif(v_sess->>'id', '')::uuid;
  if v_visitor_id is null or v_session_id is null then
    return jsonb_build_object('ok', false, 'error', 'Missing identifiers');
  end if;

  select exists(select 1 from public.visitor_sessions where id = v_session_id)
    into v_existing_session;

  select exists(select 1 from public.visitor_profiles where visitor_id = v_visitor_id)
    into v_is_returning;

  -- Clamp client timestamps within [now - 30d, now + 5m]
  v_entry_at := coalesce(
    least(v_now + interval '5 minutes', greatest(v_now - interval '30 days', nullif(v_sess->>'entry_at', '')::timestamptz)),
    v_now
  );
  v_exit_at := case
    when nullif(v_sess->>'exit_at', '') is not null then
      least(v_now + interval '5 minutes', greatest(v_entry_at, (v_sess->>'exit_at')::timestamptz))
    else null
  end;

  -- Upsert visitor profile
  insert into public.visitor_profiles (
    visitor_id, first_seen_at, last_seen_at, total_sessions, last_device_type, last_browser, last_os
  ) values (
    v_visitor_id, v_entry_at, v_now, 1,
    left(coalesce(v_sess->>'device_type', 'desktop'), 20),
    left(coalesce(v_sess->>'browser', ''), 80),
    left(coalesce(v_sess->>'os', ''), 80)
  )
  on conflict (visitor_id) do update set
    last_seen_at = greatest(public.visitor_profiles.last_seen_at, excluded.last_seen_at),
    total_sessions = case
      when not v_existing_session then public.visitor_profiles.total_sessions + 1
      else public.visitor_profiles.total_sessions
    end,
    last_device_type = excluded.last_device_type,
    last_browser = excluded.last_browser,
    last_os = excluded.last_os;

  -- Upsert session record (never downgrade Completed back to Active!)
  insert into public.visitor_sessions (
    id, session_code, visitor_id, is_returning_visitor, is_draft_preview,
    entry_at, last_heartbeat_at, exit_at, experience_started_at, completed_at,
    duration_seconds, active_seconds, idle_seconds, longest_idle_seconds,
    status, reached_scene, abandoned_scene,
    experience_started, experience_completed, was_refreshed, refresh_count, replay_count,
    device_type, device_model, os, browser, browser_version,
    screen_resolution, viewport_size, timezone,
    music_played, music_play_count, music_paused_count, music_volume_changed, music_playing_on_exit,
    fullscreen_used, fullscreen_enabled_count,
    forward_nav_count, backward_nav_count, frame_skip_count, repeated_nav_count,
    total_frame_openings, unique_frames_opened, no_click_count,
    frame16_opened, frame16_first_opened_at, frame16_attempted, frame16_attempt_count,
    frame16_wrong_count, frame16_success_count, frame16_first_try_success,
    frame16_unlocked, frame16_unlocked_at, frame16_viewed_after_unlock,
    frame16_view_seconds, frame16_time_to_unlock_seconds,
    journey_steps
  ) values (
    v_session_id,
    left(coalesce(nullif(v_sess->>'session_code', ''), 'S-' || upper(substr(v_session_id::text, 1, 8))), 40),
    v_visitor_id,
    coalesce((v_sess->>'is_returning_visitor')::boolean, v_is_returning),
    coalesce((v_sess->>'is_draft_preview')::boolean, false),
    v_entry_at,
    v_now,
    v_exit_at,
    nullif(v_sess->>'experience_started_at', '')::timestamptz,
    nullif(v_sess->>'completed_at', '')::timestamptz,
    greatest(0, coalesce((v_sess->>'duration_seconds')::integer, 0)),
    greatest(0, coalesce((v_sess->>'active_seconds')::integer, 0)),
    greatest(0, coalesce((v_sess->>'idle_seconds')::integer, 0)),
    greatest(0, coalesce((v_sess->>'longest_idle_seconds')::integer, 0)),
    case when (v_sess->>'status') in ('Active', 'Completed', 'Abandoned', 'Interrupted') then v_sess->>'status' else 'Active' end,
    left(coalesce(v_sess->>'reached_scene', 'opening'), 30),
    left(nullif(v_sess->>'abandoned_scene', ''), 30),
    coalesce((v_sess->>'experience_started')::boolean, false),
    coalesce((v_sess->>'experience_completed')::boolean, false),
    coalesce((v_sess->>'was_refreshed')::boolean, false),
    greatest(0, coalesce((v_sess->>'refresh_count')::integer, 0)),
    greatest(0, coalesce((v_sess->>'replay_count')::integer, 0)),
    case when (v_sess->>'device_type') in ('mobile', 'tablet', 'desktop') then v_sess->>'device_type' else 'desktop' end,
    left(nullif(v_sess->>'device_model', ''), 120),
    left(nullif(v_sess->>'os', ''), 80),
    left(nullif(v_sess->>'browser', ''), 80),
    left(nullif(v_sess->>'browser_version', ''), 40),
    left(nullif(v_sess->>'screen_resolution', ''), 40),
    left(nullif(v_sess->>'viewport_size', ''), 40),
    left(nullif(v_sess->>'timezone', ''), 80),
    coalesce((v_sess->>'music_played')::boolean, false),
    greatest(0, coalesce((v_sess->>'music_play_count')::integer, 0)),
    greatest(0, coalesce((v_sess->>'music_paused_count')::integer, 0)),
    coalesce((v_sess->>'music_volume_changed')::boolean, false),
    coalesce((v_sess->>'music_playing_on_exit')::boolean, false),
    coalesce((v_sess->>'fullscreen_used')::boolean, false),
    greatest(0, coalesce((v_sess->>'fullscreen_enabled_count')::integer, 0)),
    greatest(0, coalesce((v_sess->>'forward_nav_count')::integer, 0)),
    greatest(0, coalesce((v_sess->>'backward_nav_count')::integer, 0)),
    greatest(0, coalesce((v_sess->>'frame_skip_count')::integer, 0)),
    greatest(0, coalesce((v_sess->>'repeated_nav_count')::integer, 0)),
    greatest(0, coalesce((v_sess->>'total_frame_openings')::integer, 0)),
    greatest(0, coalesce((v_sess->>'unique_frames_opened')::integer, 0)),
    greatest(0, coalesce((v_sess->>'no_click_count')::integer, 0)),
    coalesce((v_sess->>'frame16_opened')::boolean, false),
    nullif(v_sess->>'frame16_first_opened_at', '')::timestamptz,
    coalesce((v_sess->>'frame16_attempted')::boolean, false),
    greatest(0, coalesce((v_sess->>'frame16_attempt_count')::integer, 0)),
    greatest(0, coalesce((v_sess->>'frame16_wrong_count')::integer, 0)),
    greatest(0, coalesce((v_sess->>'frame16_success_count')::integer, 0)),
    coalesce((v_sess->>'frame16_first_try_success')::boolean, false),
    coalesce((v_sess->>'frame16_unlocked')::boolean, false),
    nullif(v_sess->>'frame16_unlocked_at', '')::timestamptz,
    coalesce((v_sess->>'frame16_viewed_after_unlock')::boolean, false),
    greatest(0, coalesce((v_sess->>'frame16_view_seconds')::integer, 0)),
    case when nullif(v_sess->>'frame16_time_to_unlock_seconds', '') is not null then greatest(0, (v_sess->>'frame16_time_to_unlock_seconds')::integer) else null end,
    case when jsonb_typeof(v_sess->'journey_steps') = 'array' then v_sess->'journey_steps' else '[]'::jsonb end
  )
  on conflict (id) do update set
    last_heartbeat_at = v_now,
    exit_at = coalesce(excluded.exit_at, public.visitor_sessions.exit_at),
    experience_started_at = coalesce(public.visitor_sessions.experience_started_at, excluded.experience_started_at),
    completed_at = coalesce(public.visitor_sessions.completed_at, excluded.completed_at),
    duration_seconds = greatest(public.visitor_sessions.duration_seconds, excluded.duration_seconds),
    active_seconds = greatest(public.visitor_sessions.active_seconds, excluded.active_seconds),
    idle_seconds = greatest(public.visitor_sessions.idle_seconds, excluded.idle_seconds),
    longest_idle_seconds = greatest(public.visitor_sessions.longest_idle_seconds, excluded.longest_idle_seconds),
    status = case
      when public.visitor_sessions.experience_completed or excluded.experience_completed then 'Completed'
      else excluded.status
    end,
    reached_scene = excluded.reached_scene,
    abandoned_scene = excluded.abandoned_scene,
    experience_started = public.visitor_sessions.experience_started or excluded.experience_started,
    experience_completed = public.visitor_sessions.experience_completed or excluded.experience_completed,
    was_refreshed = public.visitor_sessions.was_refreshed or excluded.was_refreshed,
    refresh_count = greatest(public.visitor_sessions.refresh_count, excluded.refresh_count),
    replay_count = greatest(public.visitor_sessions.replay_count, excluded.replay_count),
    viewport_size = coalesce(excluded.viewport_size, public.visitor_sessions.viewport_size),
    music_played = public.visitor_sessions.music_played or excluded.music_played,
    music_play_count = greatest(public.visitor_sessions.music_play_count, excluded.music_play_count),
    music_paused_count = greatest(public.visitor_sessions.music_paused_count, excluded.music_paused_count),
    music_volume_changed = public.visitor_sessions.music_volume_changed or excluded.music_volume_changed,
    music_playing_on_exit = excluded.music_playing_on_exit,
    fullscreen_used = public.visitor_sessions.fullscreen_used or excluded.fullscreen_used,
    fullscreen_enabled_count = greatest(public.visitor_sessions.fullscreen_enabled_count, excluded.fullscreen_enabled_count),
    forward_nav_count = greatest(public.visitor_sessions.forward_nav_count, excluded.forward_nav_count),
    backward_nav_count = greatest(public.visitor_sessions.backward_nav_count, excluded.backward_nav_count),
    frame_skip_count = greatest(public.visitor_sessions.frame_skip_count, excluded.frame_skip_count),
    repeated_nav_count = greatest(public.visitor_sessions.repeated_nav_count, excluded.repeated_nav_count),
    total_frame_openings = greatest(public.visitor_sessions.total_frame_openings, excluded.total_frame_openings),
    unique_frames_opened = greatest(public.visitor_sessions.unique_frames_opened, excluded.unique_frames_opened),
    no_click_count = greatest(public.visitor_sessions.no_click_count, excluded.no_click_count),
    frame16_opened = public.visitor_sessions.frame16_opened or excluded.frame16_opened,
    frame16_first_opened_at = coalesce(public.visitor_sessions.frame16_first_opened_at, excluded.frame16_first_opened_at),
    frame16_attempted = public.visitor_sessions.frame16_attempted or excluded.frame16_attempted,
    frame16_attempt_count = greatest(public.visitor_sessions.frame16_attempt_count, excluded.frame16_attempt_count),
    frame16_wrong_count = greatest(public.visitor_sessions.frame16_wrong_count, excluded.frame16_wrong_count),
    frame16_success_count = greatest(public.visitor_sessions.frame16_success_count, excluded.frame16_success_count),
    frame16_first_try_success = public.visitor_sessions.frame16_first_try_success or excluded.frame16_first_try_success,
    frame16_unlocked = public.visitor_sessions.frame16_unlocked or excluded.frame16_unlocked,
    frame16_unlocked_at = coalesce(public.visitor_sessions.frame16_unlocked_at, excluded.frame16_unlocked_at),
    frame16_viewed_after_unlock = public.visitor_sessions.frame16_viewed_after_unlock or excluded.frame16_viewed_after_unlock,
    frame16_view_seconds = greatest(public.visitor_sessions.frame16_view_seconds, excluded.frame16_view_seconds),
    frame16_time_to_unlock_seconds = coalesce(public.visitor_sessions.frame16_time_to_unlock_seconds, excluded.frame16_time_to_unlock_seconds),
    journey_steps = case
      when jsonb_array_length(excluded.journey_steps) >= jsonb_array_length(public.visitor_sessions.journey_steps)
      then excluded.journey_steps
      else public.visitor_sessions.journey_steps
    end;

  -- Upsert timeline events (strip any potential sensitive keys from metadata!)
  if jsonb_typeof(payload->'events') = 'array' then
    for v_ev in select * from jsonb_array_elements(payload->'events') limit 200 loop
      if coalesce(v_ev->>'client_event_id', '') = '' or coalesce(v_ev->>'event_type', '') = '' then
        continue;
      end if;
      v_event_time := coalesce(
        least(v_now + interval '5 minutes', greatest(v_now - interval '30 days', nullif(v_ev->>'occurred_at', '')::timestamptz)),
        v_now
      );
      v_sanitized_meta := coalesce(v_ev->'metadata', '{}'::jsonb) - 'password' - 'pin' - 'input' - 'raw_pin' - 'code' - 'secret';
      insert into public.visitor_events (
        session_id, client_event_id, event_type, scene_id, frame_number, frame_title,
        replay_number, duration_seconds, metadata, occurred_at
      ) values (
        v_session_id,
        left(v_ev->>'client_event_id', 120),
        left(v_ev->>'event_type', 60),
        left(nullif(v_ev->>'scene_id', ''), 40),
        case when nullif(v_ev->>'frame_number', '') is not null then (v_ev->>'frame_number')::integer else null end,
        left(nullif(v_ev->>'frame_title', ''), 160),
        greatest(0, coalesce((v_ev->>'replay_number')::integer, 0)),
        case when nullif(v_ev->>'duration_seconds', '') is not null then greatest(0, (v_ev->>'duration_seconds')::integer) else null end,
        v_sanitized_meta,
        v_event_time
      ) on conflict (client_event_id) do nothing;
    end loop;
  end if;

  -- Upsert replays
  if jsonb_typeof(payload->'replays') = 'array' then
    for v_rep in select * from jsonb_array_elements(payload->'replays') limit 100 loop
      if coalesce(v_rep->>'client_replay_id', '') = '' then continue; end if;
      insert into public.visitor_replays (
        session_id, client_replay_id, replay_number, replay_type, section_name,
        started_at, ended_at, duration_seconds, gap_from_previous_seconds, frames_visited
      ) values (
        v_session_id,
        left(v_rep->>'client_replay_id', 120),
        greatest(0, coalesce((v_rep->>'replay_number')::integer, 0)),
        case when (v_rep->>'replay_type') = 'section' then 'section' else 'full' end,
        left(nullif(v_rep->>'section_name', ''), 80),
        coalesce(nullif(v_rep->>'started_at', '')::timestamptz, v_now),
        nullif(v_rep->>'ended_at', '')::timestamptz,
        greatest(0, coalesce((v_rep->>'duration_seconds')::integer, 0)),
        case when nullif(v_rep->>'gap_from_previous_seconds', '') is not null then greatest(0, (v_rep->>'gap_from_previous_seconds')::integer) else null end,
        coalesce(
          (select array_agg((x)::integer) from jsonb_array_elements_text(
            case when jsonb_typeof(v_rep->'frames_visited') = 'array' then v_rep->'frames_visited' else '[]'::jsonb end
          ) x),
          '{}'::integer[]
        )
      ) on conflict (client_replay_id) do update set
        ended_at = coalesce(excluded.ended_at, public.visitor_replays.ended_at),
        duration_seconds = greatest(public.visitor_replays.duration_seconds, excluded.duration_seconds),
        frames_visited = case
          when coalesce(array_length(excluded.frames_visited, 1), 0) >= coalesce(array_length(public.visitor_replays.frames_visited, 1), 0)
          then excluded.frames_visited
          else public.visitor_replays.frames_visited
        end;
    end loop;
  end if;

  -- Upsert per-frame interactions
  if jsonb_typeof(payload->'frames') = 'array' then
    for v_fi in select * from jsonb_array_elements(payload->'frames') limit 120 loop
      if nullif(v_fi->>'frame_number', '') is null then continue; end if;
      insert into public.visitor_frame_interactions (
        session_id, frame_number, frame_title, is_locked_frame,
        open_count, revisit_count, total_seconds, longest_seconds,
        skipped, returned, completed_interaction,
        first_opened_at, last_opened_at, open_timestamps
      ) values (
        v_session_id,
        (v_fi->>'frame_number')::integer,
        left(coalesce(v_fi->>'frame_title', ''), 160),
        coalesce((v_fi->>'is_locked_frame')::boolean, false),
        greatest(0, coalesce((v_fi->>'open_count')::integer, 0)),
        greatest(0, coalesce((v_fi->>'revisit_count')::integer, 0)),
        greatest(0, coalesce((v_fi->>'total_seconds')::integer, 0)),
        greatest(0, coalesce((v_fi->>'longest_seconds')::integer, 0)),
        coalesce((v_fi->>'skipped')::boolean, false),
        coalesce((v_fi->>'returned')::boolean, false),
        coalesce((v_fi->>'completed_interaction')::boolean, false),
        nullif(v_fi->>'first_opened_at', '')::timestamptz,
        nullif(v_fi->>'last_opened_at', '')::timestamptz,
        coalesce(
          (select array_agg((x)::timestamptz) from jsonb_array_elements_text(
            case when jsonb_typeof(v_fi->'open_timestamps') = 'array' then v_fi->'open_timestamps' else '[]'::jsonb end
          ) x),
          '{}'::timestamptz[]
        )
      ) on conflict (session_id, frame_number) do update set
        frame_title = case when excluded.frame_title <> '' then excluded.frame_title else public.visitor_frame_interactions.frame_title end,
        is_locked_frame = public.visitor_frame_interactions.is_locked_frame or excluded.is_locked_frame,
        open_count = greatest(public.visitor_frame_interactions.open_count, excluded.open_count),
        revisit_count = greatest(public.visitor_frame_interactions.revisit_count, excluded.revisit_count),
        total_seconds = greatest(public.visitor_frame_interactions.total_seconds, excluded.total_seconds),
        longest_seconds = greatest(public.visitor_frame_interactions.longest_seconds, excluded.longest_seconds),
        skipped = case when excluded.open_count > 0 then false else public.visitor_frame_interactions.skipped or excluded.skipped end,
        returned = public.visitor_frame_interactions.returned or excluded.returned,
        completed_interaction = public.visitor_frame_interactions.completed_interaction or excluded.completed_interaction,
        first_opened_at = coalesce(public.visitor_frame_interactions.first_opened_at, excluded.first_opened_at),
        last_opened_at = greatest(public.visitor_frame_interactions.last_opened_at, excluded.last_opened_at),
        open_timestamps = case
          when coalesce(array_length(excluded.open_timestamps, 1), 0) >= coalesce(array_length(public.visitor_frame_interactions.open_timestamps, 1), 0)
          then excluded.open_timestamps
          else public.visitor_frame_interactions.open_timestamps
        end;
    end loop;
  end if;

  -- Upsert Frame 16 password attempt metadata (NEVER stores password/PIN!)
  if jsonb_typeof(payload->'pin_attempts') = 'array' then
    for v_pa in select * from jsonb_array_elements(payload->'pin_attempts') limit 100 loop
      if coalesce(v_pa->>'client_attempt_id', '') = '' then continue; end if;
      insert into public.visitor_pin_attempts (
        session_id, client_attempt_id, frame_number, attempt_number,
        is_correct, elapsed_since_previous_seconds, attempted_at
      ) values (
        v_session_id,
        left(v_pa->>'client_attempt_id', 120),
        coalesce((v_pa->>'frame_number')::integer, 16),
        greatest(1, coalesce((v_pa->>'attempt_number')::integer, 1)),
        coalesce((v_pa->>'is_correct')::boolean, false),
        case when nullif(v_pa->>'elapsed_since_previous_seconds', '') is not null then greatest(0, (v_pa->>'elapsed_since_previous_seconds')::integer) else null end,
        coalesce(nullif(v_pa->>'attempted_at', '')::timestamptz, v_now)
      ) on conflict (client_attempt_id) do nothing;
    end loop;
  end if;

  -- Refresh rolled-up counters on visitor profile
  update public.visitor_profiles vp
  set
    total_replays = coalesce((select sum(s.replay_count) from public.visitor_sessions s where s.visitor_id = v_visitor_id), 0),
    total_completed = coalesce((select count(*) from public.visitor_sessions s where s.visitor_id = v_visitor_id and s.experience_completed), 0)
  where vp.visitor_id = v_visitor_id;

  return jsonb_build_object('ok', true, 'server_time', v_now);
end;
$$;

revoke all on function public.ingest_visitor_batch(jsonb) from public;
grant usage on schema public to anon, authenticated;
grant execute on function public.ingest_visitor_batch(jsonb) to anon, authenticated;

-- -----------------------------------------------------------------------------
-- 10. ADMIN-ONLY RETENTION CLEANUP RPC
-- -----------------------------------------------------------------------------
create or replace function public.apply_analytics_retention()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_days integer;
  v_enabled boolean;
  v_deleted integer := 0;
begin
  if not public.is_admin() then
    raise exception 'Unauthorized';
  end if;

  select retention_days, auto_cleanup_enabled
    into v_days, v_enabled
  from public.analytics_settings
  where id = 'default';

  if not coalesce(v_enabled, false) or coalesce(v_days, 0) <= 0 then
    return 0;
  end if;

  delete from public.visitor_sessions
  where entry_at < now() - make_interval(days => v_days);
  get diagnostics v_deleted = row_count;

  -- Clean up orphan visitor profiles with no sessions left
  delete from public.visitor_profiles vp
  where not exists (select 1 from public.visitor_sessions s where s.visitor_id = vp.visitor_id);

  update public.analytics_settings
  set last_cleanup_at = now(), updated_at = now()
  where id = 'default';

  return v_deleted;
end;
$$;

revoke all on function public.apply_analytics_retention() from public;
grant execute on function public.apply_analytics_retention() to authenticated;

-- Immediately refresh PostgREST schema cache so the RPC and new columns are live right away
notify pgrst, 'reload schema';
