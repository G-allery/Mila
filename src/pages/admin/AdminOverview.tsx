import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  CheckCircle2,
  ExternalLink,
  Eye,
  FileText,
  Image as ImageIcon,
  Music,
  Settings,
  Type,
  UploadCloud,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { getDashboardStats, publishAllTexts } from '../../lib/repository';
import type { DashboardStats } from '../../types/cms';

type AdminTab =
  | 'overview'
  | 'analytics'
  | 'special_journey'
  | 'train'
  | 'texts'
  | 'gallery'
  | 'letters'
  | 'music'
  | 'settings';

interface AdminOverviewProps {
  onNavigate: (tab: AdminTab) => void;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

export const AdminOverview: React.FC<AdminOverviewProps> = ({ onNavigate, onNotify }) => {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [publishing, setPublishing] = useState(false);

  const load = () => {
    getDashboardStats().then(setStats);
  };

  useEffect(() => {
    load();
  }, []);

  const handlePublishAll = async () => {
    setPublishing(true);
    try {
      await publishAllTexts();
      onNotify('All draft changes published to the live experience!', 'success');
      load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to publish.', 'error');
    } finally {
      setPublishing(false);
    }
  };

  if (!stats) {
    return <div className="p-8 text-sm text-cream-200/70">Loading dashboard overview...</div>;
  }

  const cards = [
    {
      label: 'Published Photos',
      value: stats.publishedPhotosCount,
      sub: `${stats.totalPhotosCount} total uploaded`,
      icon: ImageIcon,
      tab: 'gallery' as AdminTab,
    },
    {
      label: 'Letters',
      value: stats.lettersCount,
      sub: `${stats.publishedLettersCount} published`,
      icon: FileText,
      tab: 'letters' as AdminTab,
    },
    {
      label: 'Music Tracks',
      value: stats.tracksCount,
      sub: 'Audio library ready',
      icon: Music,
      tab: 'music' as AdminTab,
    },
    {
      label: 'Editable Texts',
      value: stats.textsCount,
      sub: stats.dirtyDraftTextsCount
        ? `${stats.dirtyDraftTextsCount} unpublished draft(s)`
        : 'All published',
      icon: Type,
      tab: 'texts' as AdminTab,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="font-display text-3xl font-semibold text-cream-50">Welcome back, Mark</h2>
          <p className="mt-1 text-sm text-cream-200/70">
            Manage every photo, letter, word, and song inside Milly&apos;s 2027 gallery without
            redeploying.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            to="/admin/preview"
            target="_blank"
            className="inline-flex items-center gap-2 rounded-xl border border-gold-400/40 bg-burgundy-800/80 px-4 py-2 text-xs font-medium text-gold-200 transition hover:bg-burgundy-800"
          >
            <Eye className="h-3.5 w-3.5" />
            <span>Preview Drafts</span>
          </Link>
          <Link
            to="/"
            target="_blank"
            className="inline-flex items-center gap-2 rounded-xl border border-gold-400/40 bg-burgundy-800/80 px-4 py-2 text-xs font-medium text-cream-100 transition hover:bg-burgundy-800"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            <span>Open Public Site</span>
          </Link>
          <button
            type="button"
            disabled={publishing || stats.dirtyDraftTextsCount === 0}
            onClick={handlePublishAll}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-b from-gold-300 to-gold-500 px-4 py-2 text-xs font-semibold text-burgundy-950 shadow-gold transition hover:brightness-105 disabled:opacity-45"
          >
            <UploadCloud className="h-3.5 w-3.5" />
            <span>{publishing ? 'Publishing...' : 'Publish All Drafts'}</span>
          </button>
        </div>
      </div>

      {/* Status pill bar */}
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-gold-400/25 bg-burgundy-900/70 px-4 py-3 text-xs">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-3 py-1 font-medium text-emerald-300">
          <CheckCircle2 className="h-3.5 w-3.5" />
          {stats.isPublished ? 'Experience Published' : 'Experience Draft'}
        </span>
        <span className="rounded-full bg-burgundy-800 px-3 py-1 text-cream-200/80">
          Backend: {stats.storageMode === 'supabase' ? 'Supabase PostgreSQL + Storage' : 'Local IndexedDB Preview'}
        </span>
        <span className="text-cream-300/65">
          Last updated: {new Date(stats.lastUpdated).toLocaleString()}
        </span>
      </div>

      {/* Metric cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.label}
              type="button"
              onClick={() => onNavigate(card.tab)}
              className="group flex flex-col items-start rounded-2xl border border-gold-400/25 bg-burgundy-900/75 p-5 text-left transition hover:border-gold-300/60 hover:bg-burgundy-800/80"
            >
              <div className="flex w-full items-center justify-between">
                <span className="text-xs font-medium uppercase tracking-wider text-gold-200/80">
                  {card.label}
                </span>
                <Icon className="h-5 w-5 text-gold-300/80 transition group-hover:scale-110" />
              </div>
              <p className="mt-3 font-display text-4xl font-semibold text-cream-50">{card.value}</p>
              <p className="mt-1 text-xs text-cream-200/65">{card.sub}</p>
            </button>
          );
        })}
      </div>

      {/* Quick actions */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        <button
          type="button"
          onClick={() => onNavigate('gallery')}
          className="rounded-2xl border border-gold-400/25 bg-burgundy-900/60 p-5 text-left transition hover:border-gold-300/50"
        >
          <ImageIcon className="h-5 w-5 text-gold-300" />
          <h3 className="mt-3 font-display text-xl text-cream-100">Upload Gallery Photos</h3>
          <p className="mt-1 text-xs text-cream-200/70">
            Add real memories of Mark &amp; Milly, write captions, and drag to reorder the 3D frames.
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('music')}
          className="rounded-2xl border border-gold-400/25 bg-burgundy-900/60 p-5 text-left transition hover:border-gold-300/50"
        >
          <Music className="h-5 w-5 text-gold-300" />
          <h3 className="mt-3 font-display text-xl text-cream-100">Manage Music &amp; Audio</h3>
          <p className="mt-1 text-xs text-cream-200/70">
            Upload unlimited MP3/WAV/OGG tracks, preview, set active song, crossfades &amp; SFX.
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('analytics')}
          className="rounded-2xl border border-gold-400/25 bg-burgundy-900/60 p-5 text-left transition hover:border-gold-300/50"
        >
          <BarChart3 className="h-5 w-5 text-gold-300" />
          <h3 className="mt-3 font-display text-xl text-cream-100">Visitor Analytics &amp; Logs</h3>
          <p className="mt-1 text-xs text-cream-200/70">
            Track visits, frame views, replays, journey maps, and Frame 16 security attempts.
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('settings')}
          className="rounded-2xl border border-gold-400/25 bg-burgundy-900/60 p-5 text-left transition hover:border-gold-300/50"
        >
          <Settings className="h-5 w-5 text-gold-300" />
          <h3 className="mt-3 font-display text-xl text-cream-100">Experience Settings</h3>
          <p className="mt-1 text-xs text-cream-200/70">
            Edit names, year, title, skip/replay buttons, and master audio preferences.
          </p>
        </button>
      </div>
    </div>
  );
};
