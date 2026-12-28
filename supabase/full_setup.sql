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
  ('letter.continue_button', 'letter', 'Continue Button', 'Proceed from the letter to the fireworks finale', 'Watch the fireworks', 'Watch the fireworks', 'Watch the fireworks', false, 63),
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
