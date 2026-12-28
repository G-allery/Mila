# Mark & Milly — A 3D Interactive New Year 2027 Experience

A cinematic, mobile-first, fully interactive 3D romantic New Year experience crafted for **Milly**, from **Mark**, complete with a private Supabase-powered content management dashboard at `/admin`.

## Architecture Overview

- **Public 3D Experience (`/`)** — Continuous Three.js / React Three Fiber world featuring the exact supplied Mark & Milly character models, procedural skeletal animation engine (including kneeling bouquet presentation, walking gait, happy/surprised reactions, celebratory motion, and the affectionate side-hug finale), dynamic gold-framed photo gallery, velvet pink carpet with flickering candles, expressive animated cat, unfolding parchment letter, and golden 2027 fireworks.
- **Private Admin Dashboard (`/admin`)** — Responsive CMS styled in the matching burgundy, cream, and antique gold palette with complete editing for:
  - Every user-facing text across all scenes (draft & publish workflow)
  - Real gallery photograph uploads (multi-upload, automatic mobile optimization & thumbnail generation, drag-and-drop reorder, replace, delete, publish toggle)
  - Unlimited rich-text letters with parchment preview and active letter selection
  - Complete Music & Audio system (unlimited MP3/WAV/OGG uploads, working preview player, active track badge, global playback settings, fade durations, per-scene audio switching with crossfades, and sound effects library)
  - Experience settings & live draft preview (`/admin/preview`)

---

## 1. Character Models

The two supplied character models are already copied verbatim into `public/models/` so they load immediately with zero modifications to facial features, clothing, or proportions:

- **Mark**: `public/models/mark.fbx` (loaded via `FBXLoader` and normalized to 1.78m height with feet flush on floor)
- **Milly**: `public/models/milly.fbx` (loaded via `FBXLoader` and normalized to 1.65m height with feet flush on floor)

If you later convert them to `.glb` (for example with Blender or FBX2glTF), place them at `public/models/mark.glb` and `public/models/milly.glb` and set:

```env
VITE_MARK_MODEL_URL=/models/mark.glb
VITE_MILLY_MODEL_URL=/models/milly.glb
```

The character loader (`src/three/modelLoader.ts`) supports both `.fbx` and `.glb` automatically!

---

## 2. Supabase Database & Storage Setup

1. Create a free or pro project at [supabase.com](https://supabase.com).
2. Open the **SQL Editor** in your Supabase dashboard.
3. Run the entire contents of [`supabase/schema.sql`](./supabase/schema.sql).
   - Creates tables: `admin_users`, `experience_settings`, `text_entries`, `gallery_photos`, `letters`, `music_tracks`, `scene_audio_config`, `sound_effects`.
   - Creates `is_admin()` security-definer RLS helper.
   - Enables Row Level Security on every table: public visitors can ONLY read published content; only authorized admins can create, update, delete, or publish.
   - Creates public Storage buckets `gallery` (JPG/PNG/WebP, 15 MB max) and `audio` (MP3/WAV/OGG, 50 MB max) with admin-only write policies.
4. Run [`supabase/seed.sql`](./supabase/seed.sql) to populate all default texts, default letter, scene audio rows, and sound effect slots.

*(If you use the Supabase CLI, `supabase/migrations/20261228000000_init_mark_milly.sql` is also included.)*

---

## 3. Create Mark's Admin Account

1. In Supabase Dashboard, go to **Authentication → Users → Add user → Create new user**.
2. Enter Mark's email and a strong password, and check **Auto Confirm User**.
3. Copy the newly created user's **UUID** (`user_id`).
4. In the **SQL Editor**, authorize Mark as an administrator:

```sql
insert into public.admin_users (user_id, email, display_name, role)
values ('PASTE-USER-UUID-HERE', 'mark@example.com', 'Mark', 'owner');
```

Only users present in `public.admin_users` can sign into `/admin` or modify database/storage records.

---

## 4. Environment Variables

Copy `.env.example` to `.env.local` for local development, and add the same variables in **Vercel → Project Settings → Environment Variables**:

```env
VITE_SUPABASE_URL=https://YOUR_PROJECT_ID.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_PUBLIC_ANON_KEY
```

> **Security:** Never place `SUPABASE_SERVICE_ROLE_KEY` in any `VITE_*` variable. Only the public anon key belongs in frontend code; security is enforced by Supabase Auth and PostgreSQL Row Level Security.

---

## 5. Local Development & Local Preview Fallback

```bash
npm install
npm run dev
```

- Public experience: `http://localhost:5173/`
- Admin dashboard: `http://localhost:5173/admin`
- Draft preview: `http://localhost:5173/admin/preview`

When `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` are not yet set, the app automatically activates a **Local IndexedDB Preview Store** so every upload, photo reorder, letter editor, audio preview player, and text publish workflow works immediately on your machine. Once you add your Supabase variables, the exact same UI connects to production Supabase PostgreSQL + Storage + Auth.

---

## 6. Deploying to Vercel

1. Push this repository to GitHub / GitLab / Bitbucket.
2. Import the project in [vercel.com](https://vercel.com).
3. Framework preset: **Vite** (Build command: `npm run build`, Output directory: `dist`).
4. Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` environment variables.
5. Deploy! `vercel.json` automatically configures SPA routing so `/admin` and `/admin/preview` work on refresh, plus immutable caching for `/models/*` and security headers.

---

## 7. Managing Content After Launch (No Redeploy Needed)

1. Sign in at `https://your-domain.com/admin`.
2. **Gallery**: Upload real photos (multiple at once), add romantic titles/captions, drag cards to reorder the 3D frames, toggle Live/Draft, replace or delete anytime.
3. **Music & Audio**: Upload one or many MP3/WAV/OGG tracks, preview in the built-in player, click **Set Active**, tune fade-in/out & default volume, assign scene-specific tracks (or silence), and upload custom sound effects.
4. **Letters**: Create unlimited letters, format with headings/bold/italic, preview on the parchment card, publish, and pick the **Active Public Letter**.
5. **Texts**: Edit every single caption, button label, cat message, loading text, and New Year greeting. Use **Preview Drafts** before clicking **Publish All**.
6. **Settings**: Update names, year, title, skip/replay toggles, and master music switch.

All changes appear immediately on the public experience without rebuilding or redeploying.
