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
