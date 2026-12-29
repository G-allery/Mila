-- =============================================================================
-- MARK & MILLY — 2027: THE LAST MEMORIES EXPANSION MIGRATION
-- Adds: Vintage Cinema, Conversation Archive, Last Train of 2026,
--       Letter/Cinema/Conversation/Train Analytics & Admin Audit Logs.
-- Additive only — NEVER drops or modifies existing data!
-- =============================================================================

create extension if not exists "pgcrypto";

-- -----------------------------------------------------------------------------
-- 1. VINTAGE CINEMA CONFIGURATION (Single row)
-- -----------------------------------------------------------------------------
create table if not exists public.cinema_config (
  id text primary key default 'default',
  video_title text not null default 'Our Film',
  video_url text,
  video_path text,
  video_mime_type text,
  video_size_bytes bigint,
  video_duration_seconds numeric(10,2),
  aspect_ratio numeric(6,3) not null default 1.778,
  autoplay_enabled boolean not null default true,
  is_published boolean not null default true,
  updated_at timestamptz not null default now()
);

insert into public.cinema_config (id, video_title)
values ('default', 'Our Film')
on conflict (id) do nothing;

-- -----------------------------------------------------------------------------
-- 2. EXPANSION SETTINGS (Room completion & Train 2026 memory selection)
-- -----------------------------------------------------------------------------
create table if not exists public.expansion_settings (
  id text primary key default 'default',
  hub_enabled boolean not null default true,
  cinema_enabled boolean not null default true,
  conversation_enabled boolean not null default true,
  train_enabled boolean not null default true,
  require_both_rooms boolean not null default true,
  conversation_completion_mode text not null default 'end_of_collection'
    check (conversation_completion_mode in ('end_of_collection', 'any_open', 'auto_if_empty')),
  train_memory_photo_ids uuid[] not null default '{}'::uuid[],
  updated_at timestamptz not null default now()
);

insert into public.expansion_settings (id)
values ('default')
on conflict (id) do nothing;

-- -----------------------------------------------------------------------------
-- 3. CONVERSATION COLLECTIONS (Unlimited, editable, reorderable)
-- -----------------------------------------------------------------------------
create table if not exists public.conversation_collections (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text not null default '',
  cover_url text,
  cover_path text,
  display_order integer not null default 0,
  is_opening boolean not null default false,
  is_published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_cc_order on public.conversation_collections(is_published, display_order);

-- -----------------------------------------------------------------------------
-- 4. CONVERSATION IMPORT BATCHES (Tracks paste, TXT, screenshot imports)
-- -----------------------------------------------------------------------------
create table if not exists public.conversation_imports (
  id uuid primary key default gen_random_uuid(),
  source_type text not null check (source_type in ('paste', 'txt', 'screenshot')),
  source_name text not null default 'Import',
  collection_id uuid references public.conversation_collections(id) on delete set null,
  message_count integer not null default 0,
  duplicate_count integer not null default 0,
  imported_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- 5. CONVERSATION SCREENSHOTS (Original always preserved + optional OCR)
-- -----------------------------------------------------------------------------
create table if not exists public.conversation_screenshots (
  id uuid primary key default gen_random_uuid(),
  collection_id uuid references public.conversation_collections(id) on delete set null,
  title text not null default '',
  description text not null default '',
  image_url text not null,
  image_path text not null,
  display_order integer not null default 0,
  presentation_mode text not null default 'screenshot'
    check (presentation_mode in ('screenshot', 'recreated')),
  ocr_status text not null default 'none'
    check (ocr_status in ('none', 'pending', 'completed', 'manual_review_required', 'failed')),
  ocr_raw_text text,
  is_published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_cs_collection on public.conversation_screenshots(collection_id, display_order);

-- -----------------------------------------------------------------------------
-- 6. CONVERSATION MESSAGES (Real imported messages only; never auto-published)
-- -----------------------------------------------------------------------------
create table if not exists public.conversation_messages (
  id uuid primary key default gen_random_uuid(),
  collection_id uuid not null references public.conversation_collections(id) on delete cascade,
  sender text not null default 'Unknown',
  sender_side text not null default 'milly' check (sender_side in ('mark', 'milly', 'system')),
  body text not null,
  sent_at_label text not null default '',
  date_group text not null default '',
  sent_timestamp timestamptz,
  display_order integer not null default 0,
  media_url text,
  media_path text,
  media_type text check (media_type is null or media_type in ('image', 'video')),
  source_screenshot_id uuid references public.conversation_screenshots(id) on delete set null,
  import_batch_id uuid references public.conversation_imports(id) on delete set null,
  dedupe_hash text,
  is_published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_cm_collection_order on public.conversation_messages(collection_id, is_published, display_order);
create index if not exists idx_cm_dedupe on public.conversation_messages(dedupe_hash);

-- -----------------------------------------------------------------------------
-- 7. ADMIN AUDIT LOGS (No passwords, tokens, or private message text!)
-- -----------------------------------------------------------------------------
create table if not exists public.admin_audit_logs (
  id uuid primary key default gen_random_uuid(),
  admin_user_id uuid references auth.users(id) on delete set null,
  admin_email text not null default '',
  action text not null,
  entity_type text not null,
  entity_id text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_aal_created_at on public.admin_audit_logs(created_at desc);

-- -----------------------------------------------------------------------------
-- 8. ROW LEVEL SECURITY (Admin-only writes; public reads ONLY published rows)
-- -----------------------------------------------------------------------------
alter table public.cinema_config enable row level security;
alter table public.expansion_settings enable row level security;
alter table public.conversation_collections enable row level security;
alter table public.conversation_imports enable row level security;
alter table public.conversation_screenshots enable row level security;
alter table public.conversation_messages enable row level security;
alter table public.admin_audit_logs enable row level security;

drop policy if exists "cinema_public_read" on public.cinema_config;
create policy "cinema_public_read" on public.cinema_config
  for select using (is_published = true or public.is_admin());
drop policy if exists "cinema_admin_all" on public.cinema_config;
create policy "cinema_admin_all" on public.cinema_config
  for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "exp_settings_public_read" on public.expansion_settings;
create policy "exp_settings_public_read" on public.expansion_settings
  for select using (true);
drop policy if exists "exp_settings_admin_all" on public.expansion_settings;
create policy "exp_settings_admin_all" on public.expansion_settings
  for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "cc_public_read" on public.conversation_collections;
create policy "cc_public_read" on public.conversation_collections
  for select using (is_published = true or public.is_admin());
drop policy if exists "cc_admin_all" on public.conversation_collections;
create policy "cc_admin_all" on public.conversation_collections
  for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "ci_admin_all" on public.conversation_imports;
create policy "ci_admin_all" on public.conversation_imports
  for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "cs_public_read" on public.conversation_screenshots;
create policy "cs_public_read" on public.conversation_screenshots
  for select using (is_published = true or public.is_admin());
drop policy if exists "cs_admin_all" on public.conversation_screenshots;
create policy "cs_admin_all" on public.conversation_screenshots
  for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "cm_public_read" on public.conversation_messages;
create policy "cm_public_read" on public.conversation_messages
  for select using (is_published = true or public.is_admin());
drop policy if exists "cm_admin_all" on public.conversation_messages;
create policy "cm_admin_all" on public.conversation_messages
  for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "aal_admin_all" on public.admin_audit_logs;
create policy "aal_admin_all" on public.admin_audit_logs
  for all using (public.is_admin()) with check (public.is_admin());

-- -----------------------------------------------------------------------------
-- 9. STORAGE BUCKETS (Cinema movies up to 150 MB & Conversation media up to 50 MB)
-- -----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('cinema', 'cinema', true, 157286400, array['video/mp4','video/webm','video/quicktime','video/ogg']),
  ('conversations', 'conversations', true, 52428800, array['image/jpeg','image/png','image/webp','video/mp4','video/webm','video/quicktime'])
on conflict (id) do update
set file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "cinema_public_select" on storage.objects;
create policy "cinema_public_select" on storage.objects
  for select using (bucket_id = 'cinema');
drop policy if exists "cinema_admin_write" on storage.objects;
create policy "cinema_admin_write" on storage.objects
  for all using (bucket_id = 'cinema' and public.is_admin())
  with check (bucket_id = 'cinema' and public.is_admin());

drop policy if exists "conv_public_select" on storage.objects;
create policy "conv_public_select" on storage.objects
  for select using (bucket_id = 'conversations');
drop policy if exists "conv_admin_write" on storage.objects;
create policy "conv_admin_write" on storage.objects
  for all using (bucket_id = 'conversations' and public.is_admin())
  with check (bucket_id = 'conversations' and public.is_admin());

-- -----------------------------------------------------------------------------
-- 10. EXTEND visitor_sessions WITH LETTER, CINEMA, CONVERSATION & TRAIN METRICS
-- -----------------------------------------------------------------------------
alter table public.visitor_sessions
  add column if not exists letter_open_count integer not null default 0,
  add column if not exists letter_total_seconds integer not null default 0,
  add column if not exists letter_active_seconds integer not null default 0,
  add column if not exists letter_pause_count integer not null default 0,
  add column if not exists letter_max_progress integer not null default 0,
  add column if not exists letter_reached_bottom boolean not null default false,
  add column if not exists letter_reveal_completed boolean not null default false,
  add column if not exists letter_replay_count integer not null default 0,
  add column if not exists letter_seal_broken boolean not null default false,
  add column if not exists letter_first_opened_at timestamptz,
  add column if not exists letter_last_opened_at timestamptz,
  add column if not exists cinema_entered boolean not null default false,
  add column if not exists cinema_completed boolean not null default false,
  add column if not exists cinema_movie_started boolean not null default false,
  add column if not exists cinema_movie_completed boolean not null default false,
  add column if not exists cinema_movie_seconds integer not null default 0,
  add column if not exists cinema_replay_count integer not null default 0,
  add column if not exists cinema_pov_completed boolean not null default false,
  add column if not exists conversation_entered boolean not null default false,
  add column if not exists conversation_completed boolean not null default false,
  add column if not exists conversation_seconds integer not null default 0,
  add column if not exists conversation_collections_opened integer not null default 0,
  add column if not exists conversation_screenshots_viewed integer not null default 0,
  add column if not exists final_room_unlocked boolean not null default false,
  add column if not exists final_room_entered boolean not null default false,
  add column if not exists train_boarded boolean not null default false,
  add column if not exists train_departed boolean not null default false,
  add column if not exists train_arrived boolean not null default false,
  add column if not exists train_completed boolean not null default false,
  add column if not exists train_seconds integer not null default 0;

-- Helper RPC to persist extended expansion metrics safely on existing sessions
create or replace function public.update_expansion_metrics(
  p_session_id uuid,
  p_metrics jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_session_id is null or p_metrics is null or jsonb_typeof(p_metrics) <> 'object' then
    return jsonb_build_object('ok', false);
  end if;

  update public.visitor_sessions set
    letter_open_count = greatest(letter_open_count, coalesce((p_metrics->>'letter_open_count')::integer, 0)),
    letter_total_seconds = greatest(letter_total_seconds, coalesce((p_metrics->>'letter_total_seconds')::integer, 0)),
    letter_active_seconds = greatest(letter_active_seconds, coalesce((p_metrics->>'letter_active_seconds')::integer, 0)),
    letter_pause_count = greatest(letter_pause_count, coalesce((p_metrics->>'letter_pause_count')::integer, 0)),
    letter_max_progress = least(100, greatest(letter_max_progress, coalesce((p_metrics->>'letter_max_progress')::integer, 0))),
    letter_reached_bottom = letter_reached_bottom or coalesce((p_metrics->>'letter_reached_bottom')::boolean, false),
    letter_reveal_completed = letter_reveal_completed or coalesce((p_metrics->>'letter_reveal_completed')::boolean, false),
    letter_replay_count = greatest(letter_replay_count, coalesce((p_metrics->>'letter_replay_count')::integer, 0)),
    letter_seal_broken = letter_seal_broken or coalesce((p_metrics->>'letter_seal_broken')::boolean, false),
    letter_first_opened_at = coalesce(letter_first_opened_at, nullif(p_metrics->>'letter_first_opened_at', '')::timestamptz),
    letter_last_opened_at = coalesce(nullif(p_metrics->>'letter_last_opened_at', '')::timestamptz, letter_last_opened_at),
    cinema_entered = cinema_entered or coalesce((p_metrics->>'cinema_entered')::boolean, false),
    cinema_completed = cinema_completed or coalesce((p_metrics->>'cinema_completed')::boolean, false),
    cinema_movie_started = cinema_movie_started or coalesce((p_metrics->>'cinema_movie_started')::boolean, false),
    cinema_movie_completed = cinema_movie_completed or coalesce((p_metrics->>'cinema_movie_completed')::boolean, false),
    cinema_movie_seconds = greatest(cinema_movie_seconds, coalesce((p_metrics->>'cinema_movie_seconds')::integer, 0)),
    cinema_replay_count = greatest(cinema_replay_count, coalesce((p_metrics->>'cinema_replay_count')::integer, 0)),
    cinema_pov_completed = cinema_pov_completed or coalesce((p_metrics->>'cinema_pov_completed')::boolean, false),
    conversation_entered = conversation_entered or coalesce((p_metrics->>'conversation_entered')::boolean, false),
    conversation_completed = conversation_completed or coalesce((p_metrics->>'conversation_completed')::boolean, false),
    conversation_seconds = greatest(conversation_seconds, coalesce((p_metrics->>'conversation_seconds')::integer, 0)),
    conversation_collections_opened = greatest(conversation_collections_opened, coalesce((p_metrics->>'conversation_collections_opened')::integer, 0)),
    conversation_screenshots_viewed = greatest(conversation_screenshots_viewed, coalesce((p_metrics->>'conversation_screenshots_viewed')::integer, 0)),
    final_room_unlocked = final_room_unlocked or coalesce((p_metrics->>'final_room_unlocked')::boolean, false),
    final_room_entered = final_room_entered or coalesce((p_metrics->>'final_room_entered')::boolean, false),
    train_boarded = train_boarded or coalesce((p_metrics->>'train_boarded')::boolean, false),
    train_departed = train_departed or coalesce((p_metrics->>'train_departed')::boolean, false),
    train_arrived = train_arrived or coalesce((p_metrics->>'train_arrived')::boolean, false),
    train_completed = train_completed or coalesce((p_metrics->>'train_completed')::boolean, false),
    train_seconds = greatest(train_seconds, coalesce((p_metrics->>'train_seconds')::integer, 0))
  where id = p_session_id;

  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function public.update_expansion_metrics(uuid, jsonb) from public;
grant usage on schema public to anon, authenticated;
grant execute on function public.update_expansion_metrics(uuid, jsonb) to anon, authenticated;

notify pgrst, 'reload schema';
