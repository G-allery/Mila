import React, { useEffect, useRef, useState } from 'react';
import {
  Eye,
  EyeOff,
  GripVertical,
  ImagePlus,
  RefreshCw,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import {
  deleteGalleryPhoto,
  loadExperienceBundle,
  reorderGalleryPhotos,
  replaceGalleryPhoto,
  updateGalleryPhoto,
  uploadGalleryPhoto,
} from '../../lib/repository';
import { formatBytes, isVideoMediaUrl } from '../../lib/imageOptimize';
import type { GalleryPhoto } from '../../types/cms';
import { ConfirmDialog } from '../../components/ConfirmDialog';

interface GalleryManagerProps {
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

export const GalleryManager: React.FC<GalleryManagerProps> = ({ onNotify }) => {
  const [photos, setPhotos] = useState<GalleryPhoto[]>([]);
  const [uploading, setUploading] = useState(false);
  const [uploadStatus, setUploadStatus] = useState('');
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [previewPhoto, setPreviewPhoto] = useState<GalleryPhoto | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<GalleryPhoto | null>(null);
  const [editingMeta, setEditingMeta] = useState<Record<string, { title: string; caption: string }>>({});
  const [orderInputs, setOrderInputs] = useState<Record<string, string>>({});
  const replaceInputRef = useRef<HTMLInputElement | null>(null);
  const [replaceId, setReplaceId] = useState<string | null>(null);

  const reload = async () => {
    const bundle = await loadExperienceBundle(true);
    setPhotos(bundle.photos);
    const meta: Record<string, { title: string; caption: string }> = {};
    const ord: Record<string, string> = {};
    bundle.photos.forEach((p, idx) => {
      meta[p.id] = { title: p.title, caption: p.caption };
      ord[p.id] = String(idx + 1);
    });
    setEditingMeta(meta);
    setOrderInputs(ord);
  };

  useEffect(() => {
    void reload();
  }, []);

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploading(true);
    try {
      const list = Array.from(files);
      for (let i = 0; i < list.length; i++) {
        setUploadStatus(`Optimizing & uploading ${i + 1} of ${list.length}...`);
        await uploadGalleryPhoto(list[i], undefined, undefined, true);
      }
      await reload();
      onNotify(`Uploaded ${list.length} photo${list.length === 1 ? '' : 's'} to the gallery!`, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Upload failed.', 'error');
    } finally {
      setUploading(false);
      setUploadStatus('');
    }
  };

  const handleReplaceFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !replaceId) return;
    setUploading(true);
    setUploadStatus('Replacing photo...');
    try {
      await replaceGalleryPhoto(replaceId, file);
      await reload();
      onNotify('Photo replaced successfully!', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Replace failed.', 'error');
    } finally {
      setUploading(false);
      setUploadStatus('');
      setReplaceId(null);
      e.target.value = '';
    }
  };

  const handleSaveMeta = async (photo: GalleryPhoto) => {
    const m = editingMeta[photo.id];
    if (!m) return;
    try {
      await updateGalleryPhoto(photo.id, {
        title: m.title,
        caption: m.caption,
        draft_title: m.title,
        draft_caption: m.caption,
      });
      await reload();
      onNotify(`Saved "${m.title}".`, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Save failed.', 'error');
    }
  };

  const handleTogglePublish = async (photo: GalleryPhoto) => {
    try {
      await updateGalleryPhoto(photo.id, { is_published: !photo.is_published });
      await reload();
      onNotify(photo.is_published ? 'Photo moved to draft.' : 'Photo published to gallery!', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Update failed.', 'error');
    }
  };

  const handleDrop = async (targetIdx: number) => {
    if (dragIndex === null || dragIndex === targetIdx) {
      setDragIndex(null);
      return;
    }
    const next = [...photos];
    const [moved] = next.splice(dragIndex, 1);
    next.splice(targetIdx, 0, moved);
    setPhotos(next);
    setDragIndex(null);
    const ord: Record<string, string> = {};
    next.forEach((p, i) => {
      ord[p.id] = String(i + 1);
    });
    setOrderInputs(ord);
    try {
      await reorderGalleryPhotos(next.map((p) => p.id));
      onNotify('Gallery order updated!', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Reorder failed.', 'error');
      await reload();
    }
  };

  const handleMoveToNumber = async (photoId: string, currentIdx: number) => {
    const raw = parseInt(orderInputs[photoId] ?? '', 10);
    if (!Number.isFinite(raw)) {
      setOrderInputs((prev) => ({ ...prev, [photoId]: String(currentIdx + 1) }));
      return;
    }
    const targetIdx = Math.max(0, Math.min(photos.length - 1, raw - 1));
    if (targetIdx === currentIdx) {
      setOrderInputs((prev) => ({ ...prev, [photoId]: String(currentIdx + 1) }));
      return;
    }
    const next = [...photos];
    const [moved] = next.splice(currentIdx, 1);
    next.splice(targetIdx, 0, moved);
    setPhotos(next);
    const ord: Record<string, string> = {};
    next.forEach((p, i) => {
      ord[p.id] = String(i + 1);
    });
    setOrderInputs(ord);
    try {
      await reorderGalleryPhotos(next.map((p) => p.id));
      onNotify(`Moved "${moved.title}" to frame #${targetIdx + 1}!`, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Reorder failed.', 'error');
      await reload();
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteGalleryPhoto(deleteTarget);
      setDeleteTarget(null);
      await reload();
      onNotify('Photo deleted from gallery.', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Delete failed.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="font-display text-3xl font-semibold text-cream-50">Gallery Management</h2>
          <p className="mt-1 text-sm text-cream-200/70">
            Upload real memories of Mark &amp; Milly. Drag cards to reorder the 3D gallery frames.
          </p>
        </div>

        <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-gradient-to-b from-gold-300 to-gold-500 px-5 py-2.5 text-xs font-semibold text-burgundy-950 shadow-gold transition hover:brightness-105">
          <ImagePlus className="h-4 w-4" />
          <span>{uploading ? uploadStatus || 'Uploading...' : 'Upload Photos / Videos'}</span>
          <input
            type="file"
            multiple
            accept="image/jpeg,image/jpg,image/png,image/webp,video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov"
            className="hidden"
            disabled={uploading}
            onChange={(e) => {
              void handleFiles(e.target.files);
              e.target.value = '';
            }}
          />
        </label>
      </div>

      <input
        ref={replaceInputRef}
        type="file"
        accept="image/jpeg,image/jpg,image/png,image/webp"
        className="hidden"
        onChange={handleReplaceFile}
      />

      {photos.length > 0 && (
        <div className="rounded-xl border border-gold-400/20 bg-burgundy-900/60 px-4 py-2.5 text-xs text-cream-200/80">
          Tip: Enter a frame number (<strong className="text-gold-200">1–{photos.length}</strong>) on any item and press Enter (or tap Set) to move it immediately — or drag cards. The last frame in the aisle is the locked secret frame.
        </div>
      )}

      {photos.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-gold-400/35 bg-burgundy-900/50 px-6 py-16 text-center">
          <ImagePlus className="h-10 w-10 text-gold-300/75" />
          <p className="mt-4 font-display text-2xl text-cream-100">No photographs uploaded yet</p>
          <p className="mt-1 max-w-sm text-xs text-cream-200/70">
            Upload one or multiple JPG, PNG, or WebP images. Each image is automatically optimized
            for smooth mobile 3D rendering while keeping crisp quality in the gold frames.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {photos.map((photo, idx) => {
            const meta = editingMeta[photo.id] || { title: photo.title, caption: photo.caption };
            return (
              <div
                key={photo.id}
                draggable
                onDragStart={() => setDragIndex(idx)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => void handleDrop(idx)}
                className={`flex flex-col gap-4 rounded-2xl border bg-burgundy-900/80 p-4 transition sm:flex-row ${
                  dragIndex === idx ? 'border-gold-300 opacity-70' : 'border-gold-400/25 hover:border-gold-400/50'
                }`}
              >
                {/* Drag handle + thumbnail + frame number editor */}
                <div className="flex flex-col items-center gap-2 shrink-0">
                  <div className="flex items-start gap-2">
                    <div
                      className="cursor-grab pt-1 text-gold-300/60 hover:text-gold-200 active:cursor-grabbing"
                      title="Drag to reorder"
                    >
                      <GripVertical className="h-5 w-5" />
                    </div>
                    <button
                      type="button"
                      onClick={() => setPreviewPhoto(photo)}
                      className="group relative h-28 w-28 overflow-hidden rounded-xl border border-gold-400/35 bg-burgundy-950"
                    >
                      {isVideoMediaUrl(photo.image_url, photo.media_type, photo.image_path) &&
                      !photo.thumbnail_url ? (
                        <video
                          src={photo.image_url}
                          muted
                          playsInline
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <img
                          src={photo.thumbnail_url || photo.image_url}
                          alt={photo.title}
                          className="h-full w-full object-cover transition group-hover:scale-105"
                        />
                      )}
                      <span className="absolute left-1.5 top-1.5 rounded bg-burgundy-950/85 px-1.5 py-0.5 text-[10px] font-semibold text-gold-200">
                        #{idx + 1}
                      </span>
                      {isVideoMediaUrl(photo.image_url, photo.media_type, photo.image_path) && (
                        <span className="absolute bottom-1.5 right-1.5 rounded bg-gold-400 px-1.5 py-0.5 text-[9px] font-bold text-burgundy-950">
                          VIDEO
                        </span>
                      )}
                    </button>
                  </div>

                  {/* Direct frame-number input for effortless ordering on phone & desktop */}
                  <div className="flex items-center gap-1.5 pl-6">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-gold-200/75">
                      #
                    </span>
                    <input
                      type="number"
                      min={1}
                      max={photos.length}
                      value={orderInputs[photo.id] ?? String(idx + 1)}
                      onChange={(e) =>
                        setOrderInputs((prev) => ({ ...prev, [photo.id]: e.target.value }))
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          void handleMoveToNumber(photo.id, idx);
                        }
                      }}
                      aria-label={`Frame position for ${photo.title}`}
                      className="w-14 rounded-lg border border-gold-400/35 bg-burgundy-950 px-2 py-1 text-center font-sans text-xs font-semibold tabular-nums text-gold-100 focus:border-gold-300 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => void handleMoveToNumber(photo.id, idx)}
                      className="rounded-lg border border-gold-400/40 bg-gold-400/20 px-2 py-1 text-[10px] font-semibold text-gold-200 transition hover:bg-gold-400/35 active:scale-95"
                    >
                      Set
                    </button>
                  </div>
                </div>

                {/* Metadata & actions */}
                <div className="flex flex-1 flex-col gap-2.5">
                  <input
                    type="text"
                    value={meta.title}
                    placeholder="Photo title..."
                    onChange={(e) =>
                      setEditingMeta((prev) => ({
                        ...prev,
                        [photo.id]: { ...meta, title: e.target.value },
                      }))
                    }
                    className="w-full rounded-xl border border-gold-400/25 bg-burgundy-950/80 px-3 py-1.5 text-sm font-medium text-cream-100 focus:border-gold-300 focus:outline-none"
                  />
                  <textarea
                    rows={2}
                    value={meta.caption}
                    placeholder="Romantic caption shown beside the frame..."
                    onChange={(e) =>
                      setEditingMeta((prev) => ({
                        ...prev,
                        [photo.id]: { ...meta, caption: e.target.value },
                      }))
                    }
                    className="w-full rounded-xl border border-gold-400/20 bg-burgundy-950/80 px-3 py-1.5 text-xs text-cream-200 focus:border-gold-300 focus:outline-none"
                  />

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-cream-300/60">
                    <span>
                      {photo.width && photo.height ? `${photo.width}×${photo.height} • ` : ''}
                      {formatBytes(photo.file_size_bytes)}
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handleSaveMeta(photo)}
                        className="inline-flex items-center gap-1 rounded-lg bg-gold-400/20 px-2.5 py-1 text-gold-200 transition hover:bg-gold-400/35"
                      >
                        <Save className="h-3 w-3" /> Save
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setReplaceId(photo.id);
                          replaceInputRef.current?.click();
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-gold-400/25 px-2.5 py-1 text-cream-200 transition hover:bg-burgundy-800"
                      >
                        <RefreshCw className="h-3 w-3" /> Replace
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleTogglePublish(photo)}
                        className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-medium transition ${
                          photo.is_published
                            ? 'bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30'
                            : 'bg-cream-200/15 text-cream-200 hover:bg-cream-200/25'
                        }`}
                      >
                        {photo.is_published ? (
                          <>
                            <Eye className="h-3 w-3" /> Live
                          </>
                        ) : (
                          <>
                            <EyeOff className="h-3 w-3" /> Draft
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(photo)}
                        className="inline-flex items-center justify-center rounded-lg border border-red-400/30 p-1.5 text-red-300 transition hover:bg-red-900/40"
                        title="Delete photo"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Fullscreen Photo Preview Modal */}
      {previewPhoto && (
        <div
          onClick={() => setPreviewPhoto(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-h-[90vh] max-w-3xl overflow-hidden rounded-2xl border border-gold-400/40 bg-burgundy-950 p-3 shadow-luxury"
          >
            <button
              type="button"
              onClick={() => setPreviewPhoto(null)}
              className="absolute right-4 top-4 rounded-full bg-burgundy-950/85 p-2 text-cream-100 hover:text-gold-200"
            >
              <X className="h-4 w-4" />
            </button>
            {isVideoMediaUrl(previewPhoto.image_url, previewPhoto.media_type, previewPhoto.image_path) ? (
              <video
                src={previewPhoto.image_url}
                controls
                autoPlay
                playsInline
                className="max-h-[75vh] w-auto rounded-xl"
              />
            ) : (
              <img
                src={previewPhoto.image_url}
                alt={previewPhoto.title}
                className="max-h-[75vh] w-auto rounded-xl object-contain"
              />
            )}
            <div className="px-2 pt-3">
              <p className="font-display text-xl text-cream-50">{previewPhoto.title}</p>
              {previewPhoto.caption && (
                <p className="text-xs text-cream-200/75">{previewPhoto.caption}</p>
              )}
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete photograph?"
        message={`Remove "${deleteTarget?.title}" permanently from the gallery and storage?`}
        confirmLabel="Delete Photo"
        onConfirm={() => void confirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
