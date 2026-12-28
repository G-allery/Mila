import React, { useEffect, useState } from 'react';
import { Save } from 'lucide-react';
import {
  loadExperienceBundle,
  publishAllTexts,
  saveSettings,
  saveTextDraft,
} from '../../lib/repository';
import type { ExperienceSettings } from '../../types/cms';

interface SettingsManagerProps {
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

export const SettingsManager: React.FC<SettingsManagerProps> = ({ onNotify }) => {
  const [settings, setSettings] = useState<ExperienceSettings | null>(null);
  const [loading1, setLoading1] = useState('');
  const [loading2, setLoading2] = useState('');
  const [loading3, setLoading3] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    loadExperienceBundle(true).then((b) => {
      setSettings(b.settings);
      setLoading1(b.texts['ui.loading_1'] || '');
      setLoading2(b.texts['ui.loading_2'] || '');
      setLoading3(b.texts['ui.loading_3'] || '');
    });
  }, []);

  const handleSave = async () => {
    if (!settings) return;
    setSaving(true);
    try {
      await saveSettings(settings);
      await saveTextDraft('ui.loading_1', loading1);
      await saveTextDraft('ui.loading_2', loading2);
      await saveTextDraft('ui.loading_3', loading3);
      await publishAllTexts();
      onNotify('Experience settings saved and published!', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save settings.', 'error');
    } finally {
      setSaving(false);
    }
  };

  if (!settings) {
    return <div className="p-6 text-sm text-cream-200/70">Loading settings...</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="font-display text-3xl font-semibold text-cream-50">
            Experience Settings
          </h2>
          <p className="mt-1 text-sm text-cream-200/70">
            Personalize names, year, experience title, controls, and loading screen messages.
          </p>
        </div>
        <button
          type="button"
          disabled={saving}
          onClick={() => void handleSave()}
          className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-b from-gold-300 to-gold-500 px-5 py-2.5 text-xs font-semibold text-burgundy-950 shadow-gold transition hover:brightness-105 disabled:opacity-50"
        >
          <Save className="h-4 w-4" />
          <span>{saving ? 'Saving...' : 'Save & Publish Settings'}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 rounded-2xl border border-gold-400/25 bg-burgundy-900/75 p-5 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-xs uppercase tracking-wider text-gold-200/85">
            His Name
          </label>
          <input
            type="text"
            value={settings.partner_a_name}
            onChange={(e) => setSettings({ ...settings, partner_a_name: e.target.value })}
            className="w-full rounded-xl border border-gold-400/25 bg-burgundy-950/80 px-3.5 py-2.5 text-sm text-cream-100"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs uppercase tracking-wider text-gold-200/85">
            Her Name
          </label>
          <input
            type="text"
            value={settings.partner_b_name}
            onChange={(e) => setSettings({ ...settings, partner_b_name: e.target.value })}
            className="w-full rounded-xl border border-gold-400/25 bg-burgundy-950/80 px-3.5 py-2.5 text-sm text-cream-100"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs uppercase tracking-wider text-gold-200/85">
            New Year Number
          </label>
          <input
            type="text"
            value={settings.new_year_number}
            onChange={(e) => setSettings({ ...settings, new_year_number: e.target.value })}
            className="w-full rounded-xl border border-gold-400/25 bg-burgundy-950/80 px-3.5 py-2.5 text-sm text-cream-100"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs uppercase tracking-wider text-gold-200/85">
            Experience Title (Browser Tab)
          </label>
          <input
            type="text"
            value={settings.experience_title}
            onChange={(e) => setSettings({ ...settings, experience_title: e.target.value })}
            className="w-full rounded-xl border border-gold-400/25 bg-burgundy-950/80 px-3.5 py-2.5 text-sm text-cream-100"
          />
        </div>
      </div>

      <div className="space-y-3 rounded-2xl border border-gold-400/25 bg-burgundy-900/75 p-5">
        <h3 className="font-display text-2xl text-cream-100">Feature Toggles</h3>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {[
            { key: 'music_enabled', label: 'Enable Background Music' },
            { key: 'skip_enabled', label: 'Show Skip / Continue Button' },
            { key: 'replay_enabled', label: 'Allow Replay at Finale' },
            { key: 'final_scene_enabled', label: 'Enable Final Fireworks Scene' },
            { key: 'is_published', label: 'Public Experience Published' },
          ].map((item) => {
            const k = item.key as keyof ExperienceSettings;
            return (
              <label
                key={item.key}
                className="flex cursor-pointer items-center justify-between rounded-xl border border-gold-400/20 bg-burgundy-950/60 px-4 py-3 text-sm text-cream-100"
              >
                <span>{item.label}</span>
                <input
                  type="checkbox"
                  checked={Boolean(settings[k])}
                  onChange={(e) =>
                    setSettings({ ...settings, [k]: e.target.checked } as ExperienceSettings)
                  }
                  className="h-4 w-4 accent-gold-400"
                />
              </label>
            );
          })}
        </div>
      </div>

      <div className="space-y-3 rounded-2xl border border-gold-400/25 bg-burgundy-900/75 p-5">
        <h3 className="font-display text-2xl text-cream-100">Loading Screen Messages</h3>
        <div className="space-y-2.5">
          <input
            type="text"
            value={loading1}
            onChange={(e) => setLoading1(e.target.value)}
            placeholder="Loading message 1"
            className="w-full rounded-xl border border-gold-400/25 bg-burgundy-950/80 px-3.5 py-2.5 text-sm text-cream-100"
          />
          <input
            type="text"
            value={loading2}
            onChange={(e) => setLoading2(e.target.value)}
            placeholder="Loading message 2"
            className="w-full rounded-xl border border-gold-400/25 bg-burgundy-950/80 px-3.5 py-2.5 text-sm text-cream-100"
          />
          <input
            type="text"
            value={loading3}
            onChange={(e) => setLoading3(e.target.value)}
            placeholder="Loading message 3"
            className="w-full rounded-xl border border-gold-400/25 bg-burgundy-950/80 px-3.5 py-2.5 text-sm text-cream-100"
          />
        </div>
      </div>
    </div>
  );
};
