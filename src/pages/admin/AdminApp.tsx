import React, { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  CheckCircle2,
  ExternalLink,
  FileText,
  Film,
  Image as ImageIcon,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Music,
  Settings,
  Type,
  X,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { getCurrentAdminSession, isSupabaseConfigured, signOutAdmin } from '../../lib/repository';
import type { AdminUserSession } from '../../types/cms';
import { AdminLogin } from './AdminLogin';
import { AdminOverview } from './AdminOverview';
import { TextsManager } from './TextsManager';
import { GalleryManager } from './GalleryManager';
import { LettersManager } from './LettersManager';
import { MusicManager } from './MusicManager';
import { SettingsManager } from './SettingsManager';
import { VisitorAnalytics } from './analytics/VisitorAnalytics';
import { ConversationsManager } from './ConversationsManager';
import { CinemaManager } from './CinemaManager';

type AdminTab =
  | 'overview'
  | 'analytics'
  | 'texts'
  | 'gallery'
  | 'conversations'
  | 'cinema'
  | 'letters'
  | 'music'
  | 'settings';

const NAV_ITEMS: { id: AdminTab; label: string; icon: React.FC<{ className?: string }> }[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'analytics', label: 'Visitor Analytics', icon: BarChart3 },
  { id: 'conversations', label: 'Conversations', icon: MessageSquare },
  { id: 'cinema', label: 'Cinema & Train', icon: Film },
  { id: 'texts', label: 'Texts', icon: Type },
  { id: 'gallery', label: 'Gallery', icon: ImageIcon },
  { id: 'letters', label: 'Letters', icon: FileText },
  { id: 'music', label: 'Music & Audio', icon: Music },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export const AdminApp: React.FC = () => {
  const [session, setSession] = useState<AdminUserSession | null>(null);
  const [checking, setChecking] = useState(true);
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' } | null>(null);

  useEffect(() => {
    getCurrentAdminSession()
      .then(setSession)
      .finally(() => setChecking(false));
  }, []);

  const notify = useCallback((msg: string, type: 'success' | 'error' = 'success') => {
    setToast({ msg, type });
    window.setTimeout(() => {
      setToast((prev) => (prev?.msg === msg ? null : prev));
    }, 3400);
  }, []);

  const handleLogout = async () => {
    await signOutAdmin();
    setSession(null);
  };

  if (checking) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-burgundy-950 text-sm text-cream-200/75">
        Verifying session...
      </div>
    );
  }

  if (!session) {
    return <AdminLogin onSuccess={setSession} />;
  }

  return (
    <div className="flex min-h-screen bg-burgundy-950 text-cream-100">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-gold-400/20 bg-burgundy-900/90 lg:flex">
        <div className="border-b border-gold-400/20 p-5">
          <p className="font-script text-3xl text-gold-300">M &amp; M</p>
          <p className="text-[11px] font-medium uppercase tracking-[0.22em] text-cream-200/65">
            Admin Dashboard
          </p>
        </div>
        <nav className="flex-1 space-y-1 p-3">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                  active
                    ? 'bg-gradient-to-r from-gold-400/25 to-gold-400/10 text-gold-200 border border-gold-400/35'
                    : 'text-cream-200/75 hover:bg-burgundy-800/70 hover:text-cream-50'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
        <div className="space-y-2 border-t border-gold-400/20 p-4">
          <Link
            to="/"
            target="_blank"
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-gold-400/30 py-2 text-xs font-medium text-gold-200 transition hover:bg-burgundy-800"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            <span>Open Public Site</span>
          </Link>
          <button
            type="button"
            onClick={() => void handleLogout()}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-cream-200/15 py-2 text-xs text-cream-300/80 transition hover:bg-burgundy-800"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Mobile Bar */}
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-gold-400/20 bg-burgundy-950/90 px-4 py-3 backdrop-blur-md lg:hidden">
          <div className="flex items-center gap-2.5">
            <span className="font-script text-2xl text-gold-300">M &amp; M</span>
            <span className="text-xs uppercase tracking-widest text-cream-200/70">Admin</span>
          </div>
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="rounded-lg border border-gold-400/30 p-2 text-gold-200"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </header>

        {/* Mobile drawer */}
        {mobileMenuOpen && (
          <div className="border-b border-gold-400/20 bg-burgundy-900 p-3 lg:hidden">
            <div className="grid grid-cols-2 gap-2">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`flex items-center gap-2 rounded-xl px-3 py-2.5 text-xs font-medium ${
                      activeTab === item.id
                        ? 'bg-gold-400 text-burgundy-950'
                        : 'border border-gold-400/20 text-cream-200'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
            <div className="mt-2 flex gap-2">
              <Link
                to="/"
                target="_blank"
                className="flex-1 rounded-xl border border-gold-400/30 py-2 text-center text-xs text-gold-200"
              >
                Public Site
              </Link>
              <button
                type="button"
                onClick={() => void handleLogout()}
                className="flex-1 rounded-xl border border-cream-200/20 py-2 text-xs text-cream-200"
              >
                Sign Out
              </button>
            </div>
          </div>
        )}

        <main className="luxury-scroll flex-1 overflow-y-auto px-4 py-6 sm:px-8 sm:py-8">
          <div className="mx-auto max-w-6xl">
            {!isSupabaseConfigured && (
              <div className="mb-5 rounded-2xl border border-amber-400/45 bg-amber-950/55 px-4 py-3 text-xs leading-relaxed text-amber-100">
                <strong className="text-amber-300">Local Browser Storage Mode:</strong>{' '}
                <code className="text-amber-200">VITE_SUPABASE_URL</code> and{' '}
                <code className="text-amber-200">VITE_SUPABASE_ANON_KEY</code> are not detected in
                this build. Changes made here only save inside <strong>this browser</strong> and
                will not appear on other phones or devices until those two variables are added in
                Vercel → Settings → Environment Variables and redeployed.
              </div>
            )}
            {activeTab === 'overview' && (
              <AdminOverview onNavigate={setActiveTab} onNotify={notify} />
            )}
            {activeTab === 'analytics' && <VisitorAnalytics onNotify={notify} />}
            {activeTab === 'conversations' && <ConversationsManager onNotify={notify} />}
            {activeTab === 'cinema' && <CinemaManager onNotify={notify} />}
            {activeTab === 'texts' && <TextsManager onNotify={notify} />}
            {activeTab === 'gallery' && <GalleryManager onNotify={notify} />}
            {activeTab === 'letters' && <LettersManager onNotify={notify} />}
            {activeTab === 'music' && <MusicManager onNotify={notify} />}
            {activeTab === 'settings' && <SettingsManager onNotify={notify} />}
          </div>
        </main>
      </div>

      {/* Toast notification */}
      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-2xl border px-4 py-3 text-xs font-medium shadow-luxury backdrop-blur-md ${
            toast.type === 'error'
              ? 'border-red-400/50 bg-red-950/95 text-red-100'
              : 'border-gold-300/60 bg-burgundy-900/95 text-gold-100'
          }`}
        >
          <CheckCircle2 className="h-4 w-4 text-gold-300" />
          <span>{toast.msg}</span>
        </div>
      )}
    </div>
  );
};
