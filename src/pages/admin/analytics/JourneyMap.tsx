import React, { useState } from 'react';
import { ArrowRight, Flag, Lock, RotateCcw, Unlock } from 'lucide-react';
import type { VisitorFrameInteraction, VisitorSession } from '../../../types/analytics';
import { formatDuration, formatLocalTime } from '../../../lib/analyticsHelpers';

interface JourneyMapProps {
  session: VisitorSession;
  frames: VisitorFrameInteraction[];
  totalFrameCount?: number;
}

export const JourneyMap: React.FC<JourneyMapProps> = ({
  session,
  frames,
  totalFrameCount = 16,
}) => {
  const [selectedFrame, setSelectedFrame] = useState<number | null>(null);
  const frameByNum = new Map(frames.map((f) => [f.frame_number, f]));
  const skippedFrames = Array.from({ length: totalFrameCount }, (_, i) => i + 1).filter(
    (n) => !frameByNum.has(n) || frameByNum.get(n)!.open_count === 0
  );

  const steps = session.journey_steps || [];
  const inspected = selectedFrame !== null ? frameByNum.get(selectedFrame) : null;

  return (
    <div className="space-y-4">
      {/* Legend */}
      <div className="flex flex-wrap items-center gap-3 text-[11px] text-cream-200/75">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-gold-400" /> First visit
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-sky-400" /> Revisit
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full border border-emerald-300 bg-emerald-500/40" /> Locked unlocked
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full border border-rose-300 bg-rose-500/40" /> Locked not unlocked
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-burgundy-700 ring-1 ring-gold-300/60" /> Replay boundary
        </span>
      </div>

      {/* Interactive sequence chain */}
      {steps.length === 0 ? (
        <div className="rounded-xl border border-dashed border-gold-400/20 px-4 py-6 text-center text-xs text-cream-300/60">
          No frames were opened during this session (reached scene: <strong>{session.reached_scene}</strong>).
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-gold-400/20 bg-burgundy-950/70 p-4">
          {steps.map((st, idx) => {
            if (st.kind === 'replay') {
              return (
                <React.Fragment key={`rep-${idx}`}>
                  {idx > 0 && <ArrowRight className="h-3.5 w-3.5 text-cream-300/35" />}
                  <span
                    title={`Replay #${st.replayNumber} at ${formatLocalTime(st.at)}`}
                    className="inline-flex items-center gap-1 rounded-full border border-gold-300/60 bg-burgundy-800 px-2.5 py-1 text-[11px] font-semibold text-gold-200"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Replay #{st.replayNumber}
                  </span>
                </React.Fragment>
              );
            }
            const num = st.frameNumber ?? 0;
            const isLocked = Boolean(st.isLocked);
            const isSelected = selectedFrame === num;
            const cls = isLocked
              ? st.unlocked
                ? 'border-emerald-300/70 bg-emerald-500/20 text-emerald-100'
                : 'border-rose-300/70 bg-rose-500/20 text-rose-100'
              : st.isRevisit
              ? 'border-sky-300/65 bg-sky-500/20 text-sky-100'
              : 'border-gold-400/55 bg-gold-400/15 text-gold-100';

            return (
              <React.Fragment key={`fr-${idx}-${num}`}>
                {idx > 0 && <ArrowRight className="h-3.5 w-3.5 text-cream-300/35" />}
                <button
                  type="button"
                  onClick={() => setSelectedFrame(num)}
                  title={`${st.frameTitle || `Frame #${num}`} · ${formatLocalTime(st.at)}`}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold tabular-nums transition hover:scale-105 ${cls} ${
                    isSelected ? 'ring-2 ring-cream-50' : ''
                  }`}
                >
                  {isLocked && (st.unlocked ? <Unlock className="h-3 w-3" /> : <Lock className="h-3 w-3" />)}
                  <span>{num}</span>
                </button>
              </React.Fragment>
            );
          })}
          <ArrowRight className="h-3.5 w-3.5 text-cream-300/35" />
          <span className="inline-flex items-center gap-1 rounded-full border border-cream-200/25 bg-burgundy-900 px-2.5 py-1 text-[11px] text-cream-200/80">
            <Flag className="h-3 w-3 text-gold-300" />
            {session.experience_completed ? 'Completed' : `Stopped at ${session.abandoned_scene || session.reached_scene}`}
          </span>
        </div>
      )}

      {/* Skipped frames bar */}
      {skippedFrames.length > 0 && (
        <div className="rounded-xl border border-cream-200/10 bg-burgundy-950/45 px-4 py-2.5 text-xs text-cream-300/75">
          <span className="font-medium text-cream-200">Skipped frames ({skippedFrames.length}): </span>
          {skippedFrames.map((n) => `#${n}`).join(', ')}
        </div>
      )}

      {/* Extended Post-Gallery Branching Route */}
      <div className="rounded-2xl border border-gold-400/20 bg-burgundy-950/60 p-4">
        <p className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-gold-200/80">
          The Last Memories Progression
        </p>
        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          <span className="rounded-lg border border-gold-400/40 bg-burgundy-900 px-2.5 py-1 text-cream-100">
            Memory Gallery
          </span>
          <ArrowRight className="h-3 w-3 text-cream-300/40" />
          <span
            className={`rounded-lg border px-2.5 py-1 ${
              session.cinema_completed
                ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-100'
                : session.cinema_entered
                ? 'border-amber-400/45 bg-amber-500/15 text-amber-100'
                : 'border-cream-200/15 bg-burgundy-900/50 text-cream-300/50'
            }`}
          >
            Cinema {session.cinema_completed ? '✓' : session.cinema_entered ? '(started)' : '(skipped)'}
          </span>
          <span className="text-cream-300/40">/</span>
          <span
            className={`rounded-lg border px-2.5 py-1 ${
              session.conversation_completed
                ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-100'
                : session.conversation_entered
                ? 'border-amber-400/45 bg-amber-500/15 text-amber-100'
                : 'border-cream-200/15 bg-burgundy-900/50 text-cream-300/50'
            }`}
          >
            Conversations{' '}
            {session.conversation_completed ? '✓' : session.conversation_entered ? '(started)' : '(skipped)'}
          </span>
          <ArrowRight className="h-3 w-3 text-cream-300/40" />
          <span
            className={`rounded-lg border px-2.5 py-1 ${
              session.final_room_unlocked
                ? 'border-gold-300/60 bg-gold-400/15 text-gold-100'
                : 'border-cream-200/15 bg-burgundy-900/50 text-cream-300/50'
            }`}
          >
            Final Room {session.final_room_unlocked ? 'Unlocked' : 'Locked'}
          </span>
          <ArrowRight className="h-3 w-3 text-cream-300/40" />
          <span
            className={`rounded-lg border px-2.5 py-1 ${
              session.train_completed
                ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-100'
                : session.train_boarded
                ? 'border-amber-400/45 bg-amber-500/15 text-amber-100'
                : 'border-cream-200/15 bg-burgundy-900/50 text-cream-300/50'
            }`}
          >
            Last Train {session.train_completed ? 'Arrived ✓' : session.train_boarded ? '(riding)' : '—'}
          </span>
          <ArrowRight className="h-3 w-3 text-cream-300/40" />
          <span
            className={`rounded-lg border px-2.5 py-1 ${
              session.experience_completed
                ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-100'
                : 'border-cream-200/15 bg-burgundy-900/50 text-cream-300/50'
            }`}
          >
            Sunset Finale {session.experience_completed ? '✓' : '—'}
          </span>
        </div>
      </div>

      {/* Clicked frame inspector */}
      {selectedFrame !== null && (
        <div className="rounded-2xl border border-gold-400/35 bg-burgundy-900/90 p-4 text-xs">
          <div className="flex items-center justify-between">
            <p className="font-display text-lg font-semibold text-gold-200">
              Frame #{selectedFrame}: {inspected?.frame_title || `Memory #${selectedFrame}`}
            </p>
            <button
              type="button"
              onClick={() => setSelectedFrame(null)}
              className="text-cream-300/70 hover:text-gold-200"
            >
              Close
            </button>
          </div>
          {inspected ? (
            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div>
                <p className="text-[10px] uppercase tracking-wider text-cream-300/60">Openings</p>
                <p className="mt-0.5 text-sm font-semibold tabular-nums text-cream-50">{inspected.open_count}</p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wider text-cream-300/60">Revisits</p>
                <p className="mt-0.5 text-sm font-semibold tabular-nums text-cream-50">{inspected.revisit_count}</p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wider text-cream-300/60">Total time</p>
                <p className="mt-0.5 text-sm font-semibold tabular-nums text-cream-50">
                  {formatDuration(inspected.total_seconds)}
                </p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wider text-cream-300/60">Longest view</p>
                <p className="mt-0.5 text-sm font-semibold tabular-nums text-cream-50">
                  {formatDuration(inspected.longest_seconds)}
                </p>
              </div>
            </div>
          ) : (
            <p className="mt-2 text-cream-300/70">Frame #{selectedFrame} was not opened in this session.</p>
          )}
        </div>
      )}
    </div>
  );
};
