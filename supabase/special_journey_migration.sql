-- =============================================================================
-- Mark & Milly 2027 — Special Post-YES Journey Migration
-- Features:
--   1. Keypad gate ("اكتب الرمز / اليوم اللي بدينا فيه") with editable hint
--   2. Circular live counter ("بدايتنا")
--   3. Heart constellation of reasons ("تدري؟")
--   4. Relationship timeline ("اهم التواريخ بتاعتنا")
--   5. Interactive chat bubbles (sender toggle + "إرسال ❤️")
--   6. Surprise gift box ("مفاجأة صغيرة")
-- SAFE & IDEMPOTENT: safe to run multiple times in Supabase SQL Editor.
-- =============================================================================

create table if not exists public.special_journey_config (
  id text primary key default 'default',
  enabled boolean not null default true,
  gate_title text not null default 'اكتب الرمز',
  gate_subtitle text not null default 'اليوم اللي بدينا فيه',
  gate_code text not null default '582024',
  gate_hint text not null default 'تلميح: أول يوم بدأت فيه قصتنا (يوم شهر سنة)',
  counter_title text not null default 'بدايتنا',
  counter_subtitle text not null default 'كل ثانية معاكي هي أحلى هدية',
  start_date text not null default '2024-08-05',
  stars_title text not null default 'تدري؟',
  stars_subtitle text not null default 'اضغطي على كل نجمة عشان تشوفي سبب بحبك عشانه ✨',
  star_reasons jsonb not null default '[]'::jsonb,
  timeline_title text not null default 'اهم التواريخ بتاعتنا',
  timeline_subtitle text not null default 'كل محطة جمعتنا كانت تستاهل نعيشها مرتين',
  timeline_events jsonb not null default '[]'::jsonb,
  messages_title text not null default 'رسايلنا',
  messages_subtitle text not null default 'سيبيلي رسالة هنا تفضل ذكرى بيننا 💌',
  sender_one_name text not null default 'Mark',
  sender_two_name text not null default 'Milly',
  chat_threads jsonb not null default '[]'::jsonb,
  gift_title text not null default 'مفاجأة صغيرة',
  gift_subtitle text not null default 'اضغطي على الهدية عشان تفتحيها 🎁',
  gift_photo_url text,
  gift_photo_path text,
  gift_caption text not null default 'من أول يوم لحد النهاردة، وإنتي أحلى صدفة وأجمل نعمة في حياتي ❤️',
  final_button_label text not null default 'افتحي الرسالة 💌',
  updated_at timestamptz not null default now()
);

create table if not exists public.journey_messages (
  id text primary key,
  chat_id text not null default 'general',
  sender_side text not null check (sender_side in ('one', 'two')),
  sender_name text not null,
  body text not null,
  created_at timestamptz not null default now()
);

-- Safe upgrade if tables already existed before multi-chat support
alter table public.special_journey_config
  add column if not exists chat_threads jsonb not null default '[]'::jsonb;
alter table public.journey_messages
  add column if not exists chat_id text not null default 'general';

create index if not exists idx_journey_messages_chat on public.journey_messages (chat_id, created_at asc);

create index if not exists idx_journey_messages_created on public.journey_messages (created_at asc);

alter table public.special_journey_config enable row level security;
alter table public.journey_messages enable row level security;

-- Public read of config
drop policy if exists "Public can read special journey config" on public.special_journey_config;
create policy "Public can read special journey config"
  on public.special_journey_config for select
  using (true);

-- Authenticated admin full CRUD on config
drop policy if exists "Admins can manage special journey config" on public.special_journey_config;
create policy "Admins can manage special journey config"
  on public.special_journey_config for all
  using (auth.role() = 'authenticated')
  with check (auth.role() = 'authenticated');

-- Public read & insert of interactive messages (so Milly can send a reply!)
drop policy if exists "Public can read journey messages" on public.journey_messages;
create policy "Public can read journey messages"
  on public.journey_messages for select
  using (true);

drop policy if exists "Public can send journey messages" on public.journey_messages;
create policy "Public can send journey messages"
  on public.journey_messages for insert
  with check (char_length(body) between 1 and 1000 and sender_side in ('one', 'two'));

drop policy if exists "Admins can delete journey messages" on public.journey_messages;
create policy "Admins can delete journey messages"
  on public.journey_messages for delete
  using (auth.role() = 'authenticated');

drop policy if exists "Admins can update journey messages" on public.journey_messages;
create policy "Admins can update journey messages"
  on public.journey_messages for update
  using (auth.role() = 'authenticated')
  with check (auth.role() = 'authenticated');

-- Seed default row if empty
insert into public.special_journey_config (id)
values ('default')
on conflict (id) do nothing;

-- Notify PostgREST to reload schema immediately
notify pgrst, 'reload schema';
