import React from 'react';
import { ArrowLeft, CheckCircle2, Lock, Unlock, XCircle } from 'lucide-react';
import type { AnalyticsDataset, VisitorSession } from '../../../types/analytics';
import {
  formatDuration,
  formatLocalDateTime,
  getEffectiveSessionStatus,
  getFrame16Badge,
} from '../../../lib/analyticsHelpers';

interface SessionComparisonViewProps {
  sessions: VisitorSession[];
  dataset: AnalyticsDataset;
  totalFrameCount: number;
  onBack: () => void;
}

export const SessionComparisonView: React.FC<SessionComparisonViewProps> = ({
  sessions,
  dataset,
  totalFrameCount,
  onBack,
}) => {
  const frameNums = Array.from({ length: totalFrameCount }, (_, i) => i + 1);
  const frameMap = new Map<string, number>();
  let maxFrameSec = 1;
  for (const s of sessions) {
    const rows = dataset.frames.filter((f) => f.session_id === s.id);
    for (const r of rows) {
      frameMap.set(`${s.id}:${r.frame_number}`, r.total_seconds);
      if (r.total_seconds > maxFrameSec) maxFrameSec = r.total_seconds;
    }
  }

  const metrics: { label: string; render: (s: VisitorSession) => React.ReactNode }[] = [
    { label: 'Entry Time', render: (s) => formatLocalDateTime(s.entry_at) },
    { label: 'Device / Browser', render: (s) => `${s.device_type} · ${s.browser || '—'}` },
    { label: 'Completion Status', render: (s) => (
      <span className="inline-flex items-center gap-1">
        {s.experience_completed ? <CheckCircle2 className="h-3.5 w-3.5 text-emerald-300" /> : <XCircle className="h-3.5 w-3.5 text-cream-300/60" />}
        {getEffectiveSessionStatus(s)}
      </span>
    )},
    { label: 'Total Duration', render: (s) => <span className="font-semibold text-gold-200">{formatDuration(s.duration_seconds)}</span> },
    { label: 'Active / Idle Time', render: (s) => `${formatDuration(s.active_seconds)} / ${formatDuration(s.idle_seconds)}` },
    { label: 'Frames Opened (Unique)', render: (s) => `${s.unique_frames_opened} / ${totalFrameCount}` },
    { label: 'Total Frame Openings', render: (s) => s.total_frame_openings },
    {
      label: 'Total Frame Revisits',
      render: (s) =>
        dataset.frames
          .filter((f) => f.session_id === s.id)
          .reduce((sum, f) => sum + f.revisit_count, 0),
    },
    { label: 'Replay Count', render: (s) => s.replay_count },
    { label: '"NO" Button Clicks', render: (s) => `${s.no_click_count || 0}×` },
    { label: 'Letter Active Reading', render: (s) => `${formatDuration(s.letter_active_seconds)} (${s.letter_max_progress || 0}%)` },
    { label: 'Cinema', render: (s) => (s.cinema_completed ? `Done (${formatDuration(s.cinema_movie_seconds)}, ${s.cinema_replay_count || 0} replay)` : s.cinema_entered ? 'Started' : '—') },
    { label: 'Conversations', render: (s) => (s.conversation_completed ? `Done (${s.conversation_collections_opened || 0} col, ${formatDuration(s.conversation_seconds)})` : s.conversation_entered ? 'Started' : '—') },
    { label: 'Final Room / Train', render: (s) => (s.train_completed ? 'Arrived ✓' : s.final_room_unlocked ? 'Unlocked' : 'Locked') },
    { label: 'Refreshes', render: (s) => s.refresh_count },
    { label: 'Frame 16 Attempts', render: (s) => `${s.frame16_attempt_count} (${s.frame16_wrong_count} wrong)` },
    {
      label: 'Frame 16 Result',
      render: (s) => {
        const b = getFrame16Badge(s);
        return (
          <span className="inline-flex items-center gap-1">
            {s.frame16_unlocked ? <Unlock className="h-3.5 w-3.5 text-emerald-300" /> : <Lock className="h-3.5 w-3.5 text-cream-300/60" />}
            {b.label}
          </span>
        );
      },
    },
    { label: 'Frame 16 View Time', render: (s) => formatDuration(s.frame16_view_seconds) },
    { label: 'Music Played', render: (s) => (s.music_played ? 'Yes' : 'No') },
  ];

  const palette = ['#d4af37', '#60a5fa', '#34d399', '#f472b6'];

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 rounded-xl border border-gold-400/35 bg-burgundy-900 px-3 py-2 text-xs text-gold-200 hover:bg-burgundy-800"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back
        </button>
        <div>
          <h3 className="font-display text-2xl font-semibold text-cream-50">
            Session Comparison ({sessions.length} sessions)
          </h3>
          <p className="text-xs text-cream-300/65">
            Side-by-side comparison of engagement, replays, Frame 16 unlocking, and per-frame viewing time.
          </p>
        </div>
      </div>

      {/* Overview table */}
      <div className="overflow-x-auto rounded-2xl border border-gold-400/25 bg-burgundy-900/75 p-4">
        <table className="w-full min-w-[580px] text-left text-xs">
          <thead>
            <tr className="border-b border-gold-400/20">
              <th className="py-2.5 pr-4 text-[10px] uppercase tracking-wider text-gold-200/75">Metric</th>
              {sessions.map((s, idx) => (
                <th key={s.id} className="px-3 py-2.5 font-semibold text-cream-50">
                  <span
                    className="mr-1.5 inline-block h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: palette[idx % palette.length] }}
                  />
                  {s.session_code}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gold-400/10">
            {metrics.map((m) => (
              <tr key={m.label}>
                <td className="py-2.5 pr-4 text-cream-300/75">{m.label}</td>
                {sessions.map((s) => (
                  <td key={`${m.label}-${s.id}`} className="px-3 py-2.5 tabular-nums text-cream-100">
                    {m.render(s)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Per-frame viewing time visual bar comparison */}
      <div className="rounded-2xl border border-gold-400/25 bg-burgundy-900/75 p-5">
        <h4 className="mb-4 font-display text-xl text-gold-200">Time Spent per Frame</h4>
        <div className="space-y-3">
          {frameNums.map((num) => (
            <div key={num} className="space-y-1">
              <p className="text-[11px] font-medium text-cream-200/80">Frame #{num}</p>
              <div className="space-y-1">
                {sessions.map((s, idx) => {
                  const sec = frameMap.get(`${s.id}:${num}`) || 0;
                  const pct = sec > 0 ? Math.max(3, Math.round((sec / maxFrameSec) * 100)) : 0;
                  return (
                    <div key={`${s.id}-${num}`} className="flex items-center gap-2 text-[10px]">
                      <span className="w-24 shrink-0 truncate text-cream-300/65">{s.session_code}</span>
                      <div className="h-2 flex-1 overflow-hidden rounded-full bg-burgundy-950">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{
                            width: `${pct}%`,
                            backgroundColor: palette[idx % palette.length],
                          }}
                        />
                      </div>
                      <span className="w-12 shrink-0 text-right tabular-nums text-cream-200">
                        {formatDuration(sec)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
