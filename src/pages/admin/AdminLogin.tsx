import React, { useState } from 'react';
import { Lock, ShieldCheck, Sparkles } from 'lucide-react';
import { isSupabaseConfigured, signInAdmin } from '../../lib/repository';
import type { AdminUserSession } from '../../types/cms';

interface AdminLoginProps {
  onSuccess: (session: AdminUserSession) => void;
}

export const AdminLogin: React.FC<AdminLoginProps> = ({ onSuccess }) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const session = await signInAdmin(email, password);
      onSuccess(session);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-burgundy-950 px-4 py-10">
      <div
        className="pointer-events-none fixed inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 35%, rgba(110,25,50,0.45) 0%, rgba(22,4,9,1) 70%)',
        }}
      />
      <div className="relative z-10 w-full max-w-md rounded-3xl border border-gold-400/35 bg-burgundy-900/90 p-8 shadow-luxury backdrop-blur-xl">
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-gold-400/45 bg-burgundy-800 shadow-gold">
            <Lock className="h-6 w-6 text-gold-300" />
          </div>
          <h1 className="mt-4 font-display text-3xl font-semibold gold-text">
            Private Admin Studio
          </h1>
          <p className="mt-1.5 text-xs tracking-wide text-cream-200/75">
            Mark &amp; Milly — 2027 Experience Management
          </p>
        </div>

        {!isSupabaseConfigured && (
          <div className="mb-5 rounded-2xl border border-gold-400/30 bg-gold-400/10 p-3.5 text-xs leading-relaxed text-gold-100">
            <div className="flex items-center gap-2 font-semibold text-gold-300">
              <Sparkles className="h-3.5 w-3.5" />
              <span>Local Preview Storage Active</span>
            </div>
            <p className="mt-1 text-cream-200/80">
              Supabase keys are not set yet. You can enter any email &amp; 4+ char password to test
              every CMS upload, audio player, and editor locally using IndexedDB. Add{' '}
              <code className="text-gold-200">VITE_SUPABASE_URL</code> &amp;{' '}
              <code className="text-gold-200">VITE_SUPABASE_ANON_KEY</code> to enforce production
              Supabase Auth &amp; PostgreSQL RLS.
            </p>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-gold-200/85">
              Administrator Email
            </label>
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="mark@example.com"
              className="w-full rounded-xl border border-gold-400/30 bg-burgundy-950/80 px-4 py-2.5 text-sm text-cream-100 placeholder:text-cream-300/35 focus:border-gold-300 focus:outline-none focus:ring-1 focus:ring-gold-400/50"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-gold-200/85">
              Password
            </label>
            <input
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full rounded-xl border border-gold-400/30 bg-burgundy-950/80 px-4 py-2.5 text-sm text-cream-100 placeholder:text-cream-300/35 focus:border-gold-300 focus:outline-none focus:ring-1 focus:ring-gold-400/50"
            />
          </div>

          {error && (
            <p className="rounded-xl border border-red-400/40 bg-red-900/40 px-3.5 py-2 text-xs text-red-100">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-gold-300 via-gold-400 to-gold-500 px-4 py-3 text-sm font-semibold text-burgundy-950 shadow-gold transition hover:brightness-105 disabled:opacity-60"
          >
            <ShieldCheck className="h-4 w-4" />
            <span>{loading ? 'Signing in...' : 'Sign In Securely'}</span>
          </button>
        </form>
      </div>
    </div>
  );
};
