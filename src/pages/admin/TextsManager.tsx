import React, { useEffect, useState } from 'react';
import { RotateCcw, Save, Search, UploadCloud } from 'lucide-react';
import { TEXT_SECTION_META } from '../../data/defaults';
import {
  loadExperienceBundle,
  publishAllTexts,
  resetTextToDefault,
  saveTextDraft,
} from '../../lib/repository';
import type { TextEntry, TextSection } from '../../types/cms';

interface TextsManagerProps {
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

export const TextsManager: React.FC<TextsManagerProps> = ({ onNotify }) => {
  const [entries, setEntries] = useState<TextEntry[]>([]);
  const [activeSection, setActiveSection] = useState<TextSection | 'all'>('opening');
  const [search, setSearch] = useState('');
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [publishing, setPublishing] = useState(false);

  const reload = async () => {
    const bundle = await loadExperienceBundle(true);
    setEntries(bundle.textEntries);
  };

  useEffect(() => {
    void reload();
  }, []);

  const filtered = entries.filter((e) => {
    const matchesSection = activeSection === 'all' || e.section === activeSection;
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q ||
      e.label.toLowerCase().includes(q) ||
      e.draft_value.toLowerCase().includes(q) ||
      e.key.toLowerCase().includes(q);
    return matchesSection && matchesSearch;
  });

  const dirtyCount = entries.filter((e) => e.draft_value !== e.published_value).length;

  const handleChange = (key: string, val: string) => {
    setEntries((prev) => prev.map((e) => (e.key === key ? { ...e, draft_value: val } : e)));
  };

  const handleSaveDraft = async (entry: TextEntry) => {
    setSavingKey(entry.key);
    try {
      await saveTextDraft(entry.key, entry.draft_value);
      onNotify(`Saved draft for "${entry.label}".`, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Save failed.', 'error');
    } finally {
      setSavingKey(null);
    }
  };

  const handleReset = async (key: string) => {
    try {
      const updated = await resetTextToDefault(key);
      if (updated) {
        setEntries((prev) => prev.map((e) => (e.key === key ? updated : e)));
        onNotify('Reset draft to default text.', 'success');
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Reset failed.', 'error');
    }
  };

  const handlePublishAll = async () => {
    setPublishing(true);
    try {
      await publishAllTexts(entries);
      await reload();
      onNotify('All text changes published live!', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Publish failed.', 'error');
    } finally {
      setPublishing(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="font-display text-3xl font-semibold text-cream-50">Text Management</h2>
          <p className="mt-1 text-sm text-cream-200/70">
            Edit every single user-facing word across all scenes. Save drafts or publish live.
          </p>
        </div>
        <button
          type="button"
          disabled={publishing}
          onClick={handlePublishAll}
          className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-b from-gold-300 to-gold-500 px-5 py-2.5 text-xs font-semibold text-burgundy-950 shadow-gold transition hover:brightness-105 disabled:opacity-50"
        >
          <UploadCloud className="h-4 w-4" />
          <span>
            {publishing
              ? 'Publishing...'
              : dirtyCount > 0
              ? `Publish All (${dirtyCount} draft${dirtyCount === 1 ? '' : 's'})`
              : 'Publish All Texts'}
          </span>
        </button>
      </div>

      {/* Section tabs + search */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-1.5">
          {TEXT_SECTION_META.map((sec) => (
            <button
              key={sec.id}
              type="button"
              onClick={() => setActiveSection(sec.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                activeSection === sec.id
                  ? 'bg-gold-400 text-burgundy-950'
                  : 'border border-gold-400/20 bg-burgundy-900/70 text-cream-200/80 hover:border-gold-400/45'
              }`}
            >
              {sec.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setActiveSection('all')}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
              activeSection === 'all'
                ? 'bg-gold-400 text-burgundy-950'
                : 'border border-gold-400/20 bg-burgundy-900/70 text-cream-200/80 hover:border-gold-400/45'
            }`}
          >
            All ({entries.length})
          </button>
        </div>

        <div className="relative w-full lg:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-cream-300/50" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search any text..."
            className="w-full rounded-xl border border-gold-400/25 bg-burgundy-900/80 py-2 pl-9 pr-3 text-xs text-cream-100 placeholder:text-cream-300/40 focus:border-gold-300 focus:outline-none"
          />
        </div>
      </div>

      {/* Entry editors */}
      <div className="space-y-3">
        {filtered.map((entry) => {
          const isDirty = entry.draft_value !== entry.published_value;
          return (
            <div
              key={entry.key}
              className="rounded-2xl border border-gold-400/25 bg-burgundy-900/75 p-4 transition hover:border-gold-400/40"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-semibold text-cream-50">{entry.label}</h3>
                    {isDirty && (
                      <span className="rounded-full bg-gold-400/20 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-gold-200">
                        Draft
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-cream-200/60">{entry.description}</p>
                </div>
                <code className="rounded bg-burgundy-950/70 px-2 py-0.5 text-[10px] text-gold-300/75">
                  {entry.key}
                </code>
              </div>

              <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-start">
                {entry.is_multiline ? (
                  <textarea
                    rows={3}
                    value={entry.draft_value}
                    onChange={(e) => handleChange(entry.key, e.target.value)}
                    className="flex-1 rounded-xl border border-gold-400/25 bg-burgundy-950/80 px-3.5 py-2.5 text-sm text-cream-100 focus:border-gold-300 focus:outline-none"
                  />
                ) : (
                  <input
                    type="text"
                    value={entry.draft_value}
                    onChange={(e) => handleChange(entry.key, e.target.value)}
                    className="flex-1 rounded-xl border border-gold-400/25 bg-burgundy-950/80 px-3.5 py-2.5 text-sm text-cream-100 focus:border-gold-300 focus:outline-none"
                  />
                )}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={savingKey === entry.key}
                    onClick={() => void handleSaveDraft(entry)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-gold-400/35 bg-burgundy-800 px-3.5 py-2.5 text-xs font-medium text-gold-100 transition hover:bg-burgundy-700"
                  >
                    <Save className="h-3.5 w-3.5" />
                    <span>{savingKey === entry.key ? 'Saving...' : 'Save Draft'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleReset(entry.key)}
                    title="Reset to default"
                    className="inline-flex items-center justify-center rounded-xl border border-gold-400/20 bg-burgundy-950/60 p-2.5 text-cream-300/70 transition hover:text-gold-200"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
