import React, { useCallback, useEffect, useState } from 'react';
import { TrainFront } from 'lucide-react';
import { loadExpansionBundle, saveExpansionSettings } from '../../lib/expansionRepository';
import { loadExperienceBundle } from '../../lib/repository';
import type { GalleryPhoto } from '../../types/cms';
import type { ExpansionSettings } from '../../types/expansion';

interface CinemaManagerProps {
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

export const CinemaManager: React.FC<CinemaManagerProps> = ({ onNotify }) => {
  const [settings, setSettings] = useState<ExpansionSettings | null>(null);
  const [galleryPhotos, setGalleryPhotos] = useState<GalleryPhoto[]>([]);

  const reload = useCallback(async () => {
    const [exp, main] = await Promise.all([loadExpansionBundle(true), loadExperienceBundle(true)]);
    setSettings(exp.settings);
    setGalleryPhotos(main.photos);
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const toggleTrainPhoto = (photoId: string) => {
    if (!settings) return;
    const cur = settings.train_memory_photo_ids || [];
    const next = cur.includes(photoId)
      ? cur.filter((id) => id !== photoId)
      : cur.length < 5
      ? [...cur, photoId]
      : cur;
    setSettings({ ...settings, train_memory_photo_ids: next });
  };

  if (!settings) {
    return <div className="p-6 text-sm text-cream-200/70">Loading train settings...</div>;
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-3xl font-semibold text-cream-50">
          The Last Train of 2026
        </h2>
        <p className="mt-1 text-xs text-cream-200/70">
          Enable or disable the train scene between the Letter and the Sunset Finale, and choose
          which 2026 memories appear outside the train windows.
        </p>
      </div>

      {/* Last Train Settings */}
      <div className="space-y-4 rounded-2xl border border-gold-400/25 bg-burgundy-900/75 p-5 text-xs">
        <div className="flex items-center gap-2">
          <TrainFront className="h-5 w-5 text-gold-300" />
          <h3 className="font-display text-2xl text-gold-200">Last Train Settings</h3>
        </div>

        <label className="flex items-center gap-2.5 rounded-xl border border-gold-400/35 bg-burgundy-950/70 p-3 sm:max-w-md">
          <input
            type="checkbox"
            checked={settings.train_enabled}
            onChange={(e) => setSettings({ ...settings, train_enabled: e.target.checked })}
            className="accent-gold-400"
          />
          <span>Enable Train scene (off = jump straight to sunset finale)</span>
        </label>

        <div className="space-y-2">
          <p className="text-cream-300/80">
            Select up to 5 gallery photos to appear outside the Train windows (
            {settings.train_memory_photo_ids.length}/5 selected):
          </p>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
            {galleryPhotos
              .filter((p) => !p.image_url.match(/\.(mp4|webm|mov)(\?|$)/i))
              .slice(0, 18)
              .map((p) => {
                const picked = settings.train_memory_photo_ids.includes(p.id);
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => toggleTrainPhoto(p.id)}
                    className={`overflow-hidden rounded-xl border-2 transition ${
                      picked ? 'border-gold-300 scale-[0.98]' : 'border-transparent opacity-65 hover:opacity-100'
                    }`}
                  >
                    <img
                      src={p.thumbnail_url || p.image_url}
                      alt={p.title}
                      className="h-20 w-full object-cover"
                    />
                  </button>
                );
              })}
          </div>
        </div>

        <button
          type="button"
          onClick={() =>
            void saveExpansionSettings(settings).then(() =>
              onNotify('Saved Last Train settings!', 'success')
            )
          }
          className="rounded-xl bg-gradient-to-b from-gold-300 to-gold-500 px-5 py-2 font-semibold text-burgundy-950"
        >
          Save Settings
        </button>
      </div>
    </div>
  );
};
