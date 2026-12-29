// Generates a high-resolution (1080x1500) keepsake postcard PNG of Mark & Milly's 2027 moment
// featuring the live exact relationship duration since August 5, 2024, the subtle "M" constellation,
// antique-gold borders, and the closing romantic quote.

const START_DATE = new Date(2024, 7, 5, 0, 0, 0);

function getDaysSummary(now: Date) {
  const days = Math.max(0, Math.floor((now.getTime() - START_DATE.getTime()) / 86400_000));
  let years = now.getFullYear() - START_DATE.getFullYear();
  let months = now.getMonth() - START_DATE.getMonth();
  if (now.getDate() < START_DATE.getDate()) months -= 1;
  if (months < 0) {
    years -= 1;
    months += 12;
  }
  const yLabel = `${years} ${years === 1 ? 'year' : 'years'}`;
  const mLabel = `${months} ${months === 1 ? 'month' : 'months'}`;
  return {
    days,
    summary: years > 0 ? `${yLabel} and ${mLabel}` : mLabel,
  };
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const w of words) {
    const test = current ? `${current} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current);
      current = w;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);
  return lines;
}

export interface KeepsakeOptions {
  partnerA: string;
  partnerB: string;
  year: string;
  quote: string;
}

export function downloadKeepsakePostcard(opts: KeepsakeOptions) {
  const W = 1080;
  const H = 1500;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const now = new Date();
  const { days, summary } = getDaysSummary(now);

  // Deep burgundy-to-midnight velvet gradient
  const bg = ctx.createRadialGradient(W / 2, H * 0.28, 60, W / 2, H * 0.55, H * 0.85);
  bg.addColorStop(0, '#3e0e1e');
  bg.addColorStop(0.55, '#1d060f');
  bg.addColorStop(1, '#0c050e');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Soft ambient stars across the upper third
  for (let i = 0; i < 65; i++) {
    const sx = ((i * 197 + 83) % (W - 120)) + 60;
    const sy = ((i * 131 + 47) % 440) + 50;
    const r = (i % 4 === 0 ? 2.4 : 1.4);
    ctx.fillStyle = i % 5 === 0 ? 'rgba(252,229,157,0.72)' : 'rgba(237,243,255,0.52)';
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle "M" constellation centered in the upper sky
  const mPts: [number, number][] = [
    [W / 2 - 120, 310],
    [W / 2 - 84, 185],
    [W / 2, 260],
    [W / 2 + 84, 185],
    [W / 2 + 120, 310],
  ];
  ctx.strokeStyle = 'rgba(242, 214, 128, 0.34)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  mPts.forEach(([x, y], idx) => (idx === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.stroke();

  mPts.forEach(([x, y]) => {
    const glow = ctx.createRadialGradient(x, y, 0, x, y, 22);
    glow.addColorStop(0, 'rgba(255, 244, 200, 0.95)');
    glow.addColorStop(0.35, 'rgba(242, 211, 122, 0.4)');
    glow.addColorStop(1, 'rgba(242, 211, 122, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y, 22, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#fff9e6';
    ctx.beginPath();
    ctx.arc(x, y, 4.2, 0, Math.PI * 2);
    ctx.fill();
  });

  // Double antique-gold hairline border + corner diamonds
  ctx.strokeStyle = 'rgba(212, 175, 55, 0.65)';
  ctx.lineWidth = 3;
  ctx.strokeRect(48, 48, W - 96, H - 96);
  ctx.strokeStyle = 'rgba(242, 222, 160, 0.32)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(66, 66, W - 132, H - 132);

  const corners: [number, number][] = [
    [66, 66],
    [W - 66, 66],
    [66, H - 66],
    [W - 66, H - 66],
  ];
  ctx.fillStyle = '#e6c563';
  for (const [cx, cy] of corners) {
    ctx.beginPath();
    ctx.moveTo(cx, cy - 10);
    ctx.lineTo(cx + 10, cy);
    ctx.lineTo(cx, cy + 10);
    ctx.lineTo(cx - 10, cy);
    ctx.closePath();
    ctx.fill();
  }

  // Names & Year
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(242, 222, 160, 0.85)';
  ctx.font = '600 22px Georgia, serif';
  ctx.fillText(`NEW YEAR  ${opts.year}`, W / 2, 430);

  ctx.fillStyle = '#f8e6a8';
  ctx.font = 'italic 82px Georgia, serif';
  ctx.fillText(`${opts.partnerA} & ${opts.partnerB}`, W / 2, 520);

  // Ornamental hairline
  ctx.strokeStyle = 'rgba(212, 175, 55, 0.45)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(W / 2 - 140, 600);
  ctx.lineTo(W / 2 + 140, 600);
  ctx.stroke();

  // Final romantic quote
  ctx.fillStyle = '#fbf6ec';
  ctx.font = 'italic 44px Georgia, serif';
  const lines = wrapText(ctx, `“${opts.quote}”`, W - 240);
  const startY = 720 - (lines.length - 1) * 32;
  lines.forEach((line, idx) => {
    ctx.fillText(line, W / 2, startY + idx * 66);
  });

  // Live day counter plaque
  ctx.fillStyle = 'rgba(212, 175, 55, 0.08)';
  ctx.strokeStyle = 'rgba(212, 175, 55, 0.38)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(W / 2 - 260, 960, 520, 178, 22);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = 'rgba(242, 222, 160, 0.78)';
  ctx.font = '600 18px system-ui, -apple-system, sans-serif';
  ctx.fillText('TOGETHER SINCE AUGUST 5, 2024', W / 2, 1002);

  ctx.fillStyle = '#fce59d';
  ctx.font = 'bold 58px system-ui, -apple-system, sans-serif';
  ctx.fillText(`${days.toLocaleString()} Days`, W / 2, 1058);

  ctx.fillStyle = 'rgba(251, 246, 236, 0.85)';
  ctx.font = 'italic 26px Georgia, serif';
  ctx.fillText(summary, W / 2, 1106);

  // Wax seal emblem at bottom
  const sealY = 1280;
  const sealGrad = ctx.createRadialGradient(W / 2 - 12, sealY - 12, 6, W / 2, sealY, 54);
  sealGrad.addColorStop(0, '#8f1f3d');
  sealGrad.addColorStop(1, '#4a0b1d');
  ctx.fillStyle = sealGrad;
  ctx.beginPath();
  ctx.arc(W / 2, sealY, 52, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(242, 211, 122, 0.65)';
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.fillStyle = '#f8e6a8';
  ctx.font = 'italic bold 48px Georgia, serif';
  ctx.fillText('M', W / 2, sealY + 4);

  ctx.fillStyle = 'rgba(242, 222, 160, 0.55)';
  ctx.font = '500 18px Georgia, serif';
  ctx.fillText(
    now.toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' }),
    W / 2,
    1376
  );

  // Trigger download cleanly on mobile & desktop
  const safeYear = opts.year.replace(/[^0-9]/g, '') || '2027';
  const filename = `${opts.partnerA}-${opts.partnerB}-${safeYear}-keepsake.png`
    .toLowerCase()
    .replace(/\s+/g, '-');

  canvas.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  }, 'image/png');
}
