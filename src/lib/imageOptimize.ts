// Client-side image validation & optimization for gallery uploads.
// Produces a crisp mobile-friendly WebP/JPEG (max 1600px) for 3D gallery frames
// and a lightweight 360px thumbnail for the admin dashboard.

const ALLOWED_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
const ALLOWED_VIDEO_TYPES = ['video/mp4', 'video/webm', 'video/quicktime', 'video/x-m4v'];
const MAX_INPUT_BYTES = 20 * 1024 * 1024; // 20 MB raw image limit
const MAX_VIDEO_BYTES = 50 * 1024 * 1024; // 50 MB video limit

export function isVideoFile(file: File): boolean {
  const lower = file.name.toLowerCase();
  return (
    ALLOWED_VIDEO_TYPES.includes(file.type.toLowerCase()) ||
    lower.endsWith('.mp4') ||
    lower.endsWith('.webm') ||
    lower.endsWith('.mov') ||
    lower.endsWith('.m4v')
  );
}

export function isVideoMediaUrl(url?: string, mediaType?: 'image' | 'video', path?: string): boolean {
  if (mediaType === 'video') return true;
  if (path && (path.includes('/videos/') || path.includes(':video:'))) return true;
  if (!url) return false;
  return /\.(mp4|webm|mov|m4v)(\?|$)/i.test(url);
}

export function validateVideoFile(file: File): string | null {
  if (!isVideoFile(file)) {
    return `Unsupported video format "${file.name}". Please upload MP4, WebM, or MOV.`;
  }
  if (file.size > MAX_VIDEO_BYTES) {
    return `"${file.name}" exceeds the 50 MB video limit.`;
  }
  return null;
}

export async function captureVideoThumbnail(
  file: File
): Promise<{ blob: Blob | null; width: number | null; height: number | null }> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.muted = true;
    video.playsInline = true;
    const cleanup = () => URL.revokeObjectURL(url);
    const timer = window.setTimeout(() => {
      cleanup();
      resolve({ blob: null, width: null, height: null });
    }, 5000);
    video.onloadeddata = () => {
      video.currentTime = Math.min(0.4, (video.duration || 1) * 0.1);
    };
    video.onseeked = () => {
      window.clearTimeout(timer);
      const vw = video.videoWidth || 640;
      const vh = video.videoHeight || 360;
      try {
        const scale = Math.min(1, 420 / Math.max(vw, vh));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(vw * scale));
        canvas.height = Math.max(1, Math.round(vh * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          cleanup();
          resolve({ blob: null, width: vw, height: vh });
          return;
        }
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        canvas.toBlob(
          (blob) => {
            cleanup();
            resolve({ blob, width: vw, height: vh });
          },
          'image/jpeg',
          0.8
        );
      } catch {
        cleanup();
        resolve({ blob: null, width: vw, height: vh });
      }
    };
    video.onerror = () => {
      window.clearTimeout(timer);
      cleanup();
      resolve({ blob: null, width: null, height: null });
    };
    video.src = url;
  });
}

export interface OptimizedImageResult {
  fullBlob: Blob;
  thumbBlob: Blob;
  width: number;
  height: number;
  extension: string;
  mimeType: string;
}

export function validateImageFile(file: File): string | null {
  if (!ALLOWED_TYPES.includes(file.type.toLowerCase())) {
    return `Unsupported format "${file.name}". Please upload JPG, JPEG, PNG, or WebP.`;
  }
  if (file.size > MAX_INPUT_BYTES) {
    return `"${file.name}" is too large (max 20 MB).`;
  }
  return null;
}

function loadImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error(`Failed to decode image "${file.name}".`));
    };
    img.src = url;
  });
}

function drawResized(
  img: HTMLImageElement,
  maxDimension: number,
  mimeType: string,
  quality: number
): Promise<{ blob: Blob; width: number; height: number }> {
  const ratio = Math.min(1, maxDimension / Math.max(img.naturalWidth, img.naturalHeight));
  const width = Math.max(1, Math.round(img.naturalWidth * ratio));
  const height = Math.max(1, Math.round(img.naturalHeight * ratio));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context unavailable.');
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, width, height);

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) return reject(new Error('Image compression failed.'));
        resolve({ blob, width, height });
      },
      mimeType,
      quality
    );
  });
}

export async function optimizeGalleryImage(file: File): Promise<OptimizedImageResult> {
  const err = validateImageFile(file);
  if (err) throw new Error(err);

  const img = await loadImageElement(file);

  // Use WebP when supported (smaller & crisp), else JPEG
  let mimeType = 'image/webp';
  let extension = 'webp';
  try {
    const probe = document.createElement('canvas');
    probe.width = 2;
    probe.height = 2;
    if (!probe.toDataURL('image/webp').startsWith('data:image/webp')) {
      mimeType = 'image/jpeg';
      extension = 'jpg';
    }
  } catch {
    mimeType = 'image/jpeg';
    extension = 'jpg';
  }

  const full = await drawResized(img, 1440, mimeType, 0.86);
  const thumb = await drawResized(img, 360, mimeType, 0.78);

  return {
    fullBlob: full.blob,
    thumbBlob: thumb.blob,
    width: full.width,
    height: full.height,
    extension,
    mimeType,
  };
}

export function formatBytes(bytes: number | null | undefined): string {
  if (!bytes || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const i = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  return `${(bytes / Math.pow(1024, i)).toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}

export function formatDuration(seconds: number | null | undefined): string {
  if (!seconds || !Number.isFinite(seconds)) return '--:--';
  const s = Math.max(0, Math.round(seconds));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r.toString().padStart(2, '0')}`;
}

export function validateAudioFile(file: File): string | null {
  const name = file.name.toLowerCase();
  const validExt = name.endsWith('.mp3') || name.endsWith('.wav') || name.endsWith('.ogg');
  const validMime =
    ['audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/x-wav', 'audio/ogg', 'audio/webm'].includes(
      file.type.toLowerCase()
    ) || validExt;
  if (!validMime) {
    return `Unsupported audio format "${file.name}". Please upload MP3, WAV, or OGG.`;
  }
  if (file.size > 50 * 1024 * 1024) {
    return `"${file.name}" exceeds the 50 MB limit.`;
  }
  return null;
}

export function probeAudioDuration(file: File): Promise<number | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const audio = new Audio();
    const timer = window.setTimeout(() => {
      URL.revokeObjectURL(url);
      resolve(null);
    }, 5000);
    audio.preload = 'metadata';
    audio.onloadedmetadata = () => {
      window.clearTimeout(timer);
      const dur = Number.isFinite(audio.duration) ? Math.round(audio.duration * 10) / 10 : null;
      URL.revokeObjectURL(url);
      resolve(dur);
    };
    audio.onerror = () => {
      window.clearTimeout(timer);
      URL.revokeObjectURL(url);
      resolve(null);
    };
    audio.src = url;
  });
}
