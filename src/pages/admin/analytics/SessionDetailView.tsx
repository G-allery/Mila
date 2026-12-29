import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  Lock,
  Monitor,
  Music,
  RotateCcw,
  ShieldAlert,
  Smartphone,
  Sparkles,
  Trash2,
  Unlock,
  XCircle,
} from 'lucide-react';
import type { SessionDetailBundle } from '../../../types/analytics';
import {
  exportJsonBundle,
  exportSessionsToCsv,
  formatDuration,
  formatEventLabel,
  formatLocalDateTime,
  formatLocalTime,
  getEffectiveSessionStatus,
  getFrame16Badge,
} from '../../../lib/analyticsHelpers';
import { JourneyMap } from './JourneyMap';

interface SessionDetailViewProps {
  detail: SessionDetailBundle;
  totalFrameCount: number;
  onBack: () => void;
  onDelete: (sessionId: string) => void;
}

export const SessionDetailView: React.FC<SessionDetailViewProps> = ({
  detail,
  totalFrameCount,
  onBack,
  onDelete,
}) => {
  const { session, events, replays, frames, pinAttempts } = detail;
  const effStatus = getEffectiveSessionStatus(session);
  const f16 = getFrame16Badge(session);
  const [copiedSummary, setCopiedSummary] = useState(false);

  // Human-readable "Journey Summary" recap generated directly from real session data
  const journeySummaryText = useMemo(() => {
    const parts: string[] = [];
    const devLabel = session.device_model || `${session.device_type}`;
    const browserLabel = `${session.browser || 'Unknown browser'}${session.browser_version ? ` ${session.browser_version}` : ''}`;
    parts.push(
      `${session.is_returning_visitor ? 'Returning' : 'New'} visitor on ${devLabel} (${browserLabel}) stayed ${formatDuration(
        session.duration_seconds
      )} (${formatDuration(session.active_seconds)} active).`
    );

    if (session.unique_frames_opened > 0) {
      const mostRevisited = [...frames]
        .filter((f) => f.revisit_count > 0)
        .sort((a, b) => b.revisit_count - a.revisit_count)[0];
      const longestFrame = [...frames]
        .filter((f) => f.total_seconds > 0)
        .sort((a, b) => b.total_seconds - a.total_seconds)[0];
      let fLine = `Opened ${session.unique_frames_opened} of ${totalFrameCount} frames (${session.total_frame_openings} total views)`;
      if (mostRevisited) {
        fLine += `, revisited Frame #${mostRevisited.frame_number} ${mostRevisited.revisit_count} time${
          mostRevisited.revisit_count === 1 ? '' : 's'
        }`;
      }
      if (longestFrame) {
        fLine += `, and lingered longest on Frame #${longestFrame.frame_number} (${formatDuration(longestFrame.total_seconds)})`;
      }
      parts.push(`${fLine}.`);
    } else {
      parts.push('Did not open any gallery frames during this visit.');
    }

    if ((session.no_click_count || 0) > 0) {
      parts.push(
        `Playfully clicked "NO" ${session.no_click_count} time${session.no_click_count === 1 ? '' : 's'} before moving on.`
      );
    }

    if (session.frame16_unlocked) {
      parts.push(
        session.frame16_first_try_success
          ? `Unlocked Frame ${totalFrameCount} on the very first attempt!`
          : `Unlocked Frame ${totalFrameCount} after ${session.frame16_attempt_count} attempts.`
      );
    } else if (session.frame16_attempted) {
      parts.push(
        `Tried to unlock Frame ${totalFrameCount} (${session.frame16_wrong_count} incorrect attempt${
          session.frame16_wrong_count === 1 ? '' : 's'
        }) without unlocking it.`
      );
    } else if (session.frame16_opened) {
      parts.push(`Opened Frame ${totalFrameCount}'s lock screen without entering a PIN.`);
    }

    const tail: string[] = [];
    if (session.music_played) tail.push('listened to the music');
    if (session.experience_completed) tail.push('completed the entire experience');
    else tail.push(`stopped at the "${session.abandoned_scene || session.reached_scene}" scene`);
    if (session.replay_count > 0) {
      tail.push(`replayed it ${session.replay_count} time${session.replay_count === 1 ? '' : 's'}`);
    }
    if (tail.length > 0) {
      const joined =
        tail.length === 1
          ? tail[0]
          : `${tail.slice(0, -1).join(', ')}, and ${tail[tail.length - 1]}`;
      parts.push(`They ${joined}.`);
    }

    return parts.join(' ');
  }, [session, frames, totalFrameCount]);

  const handleCopySummary = async () => {
    try {
      await navigator.clipboard.writeText(journeySummaryText);
      setCopiedSummary(true);
      window.setTimeout(() => setCopiedSummary(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const badgeTone = (tone: string) => {
    switch (tone) {
      case 'emerald':
        return 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200';
      case 'gold':
        return 'border-gold-400/45 bg-gold-400/15 text-gold-200';
      case 'amber':
        return 'border-amber-400/45 bg-amber-500/15 text-amber-200';
      case 'rose':
        return 'border-rose-400/45 bg-rose-500/15 text-rose-200';
      default:
        return 'border-cream-200/20 bg-burgundy-950 text-cream-300/75';
    }
  };

  return (
    <div className="space-y-6">
      {/* Header actions */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 rounded-xl border border-gold-400/35 bg-burgundy-900 px-3 py-2 text-xs text-gold-200 hover:bg-burgundy-800"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back</span>
          </button>
          <div>
            <h3 className="font-display text-2xl font-semibold text-cream-50">
              Session {session.session_code}
            </h3>
            <p className="text-[11px] text-cream-300/65">
              Visitor ID: <code className="text-gold-200/80">{session.visitor_id.slice(0, 12)}…</code>
              {session.is_returning_visitor ? ' · Returning visitor' : ' · First-time visitor'}
              {session.is_draft_preview ? ' · Draft preview' : ''}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => exportSessionsToCsv([session], `${session.session_code}.csv`)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-gold-400/30 bg-burgundy-900 px-3 py-2 text-xs text-cream-100 hover:bg-burgundy-800"
          >
            <Download className="h-3.5 w-3.5" /> CSV
          </button>
          <button
            type="button"
            onClick={() =>
              exportJsonBundle(
                { sessions: [session], events, replays, frames, pinAttempts },
                `${session.session_code}.json`
              )
            }
            className="inline-flex items-center gap-1.5 rounded-xl border border-gold-400/30 bg-burgundy-900 px-3 py-2 text-xs text-cream-100 hover:bg-burgundy-800"
          >
            <Download className="h-3.5 w-3.5" /> JSON
          </button>
          <button
            type="button"
            onClick={() => onDelete(session.id)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-400/40 bg-rose-950/60 px-3 py-2 text-xs text-rose-200 hover:bg-rose-900/70"
          >
            <Trash2 className="h-3.5 w-3.5" /> Delete
          </button>
        </div>
      </div>

      {/* "Her Journey Summary" natural-language recap card */}
      <div className="rounded-2xl border border-gold-400/40 bg-gradient-to-br from-burgundy-900/95 via-burgundy-900/80 to-burgundy-950 p-5 shadow-luxury">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-gold-300" />
            <h4 className="font-display text-xl font-semibold text-gold-200">Journey Summary</h4>
          </div>
          <button
            type="button"
            onClick={() => void handleCopySummary()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-gold-400/30 bg-burgundy-950/70 px-3 py-1.5 text-[11px] font-medium text-gold-200 transition hover:bg-burgundy-800"
          >
            {copiedSummary ? <Check className="h-3.5 w-3.5 text-emerald-300" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copiedSummary ? 'Copied' : 'Copy Summary'}</span>
          </button>
        </div>
        <p className="mt-2.5 font-display text-lg leading-relaxed text-cream-100">
          {journeySummaryText}
        </p>
      </div>

      {/* Summary pills */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-gold-400/20 bg-burgundy-900/75 p-4">
          <p className="text-[10px] uppercase tracking-wider text-cream-300/65">Status</p>
          <p className="mt-1 text-base font-semibold text-gold-200">{effStatus}</p>
          <p className="text-[11px] text-cream-300/60">Reached: {session.reached_scene}</p>
        </div>
        <div className="rounded-2xl border border-gold-400/20 bg-burgundy-900/75 p-4">
          <p className="text-[10px] uppercase tracking-wider text-cream-300/65">Duration</p>
          <p className="mt-1 text-base font-semibold tabular-nums text-cream-50">
            {formatDuration(session.duration_seconds)}
          </p>
          <p className="text-[11px] text-cream-300/60">
            Active {formatDuration(session.active_seconds)} · Idle {formatDuration(session.idle_seconds)}
          </p>
        </div>
        <div className="rounded-2xl border border-gold-400/20 bg-burgundy-900/75 p-4">
          <p className="text-[10px] uppercase tracking-wider text-cream-300/65">Frames / Replays</p>
          <p className="mt-1 text-base font-semibold tabular-nums text-cream-50">
            {session.unique_frames_opened}/{totalFrameCount} · {session.replay_count} replay(s)
          </p>
          <p className="text-[11px] text-cream-300/60">
            {session.total_frame_openings} total openings
          </p>
        </div>
        <div className="rounded-2xl border border-gold-400/20 bg-burgundy-900/75 p-4">
          <p className="text-[10px] uppercase tracking-wider text-cream-300/65">Frame 16 Status</p>
          <span className={`mt-1 inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${badgeTone(f16.tone)}`}>
            {session.frame16_unlocked ? <Unlock className="h-3 w-3" /> : <Lock className="h-3 w-3" />}
            {f16.label}
          </span>
        </div>
      </div>

      {/* Device, Browser, Music & Navigation Grid */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="rounded-2xl border border-gold-400/20 bg-burgundy-900/70 p-4 text-xs space-y-1.5">
          <p className="mb-2 flex items-center gap-2 font-display text-lg text-gold-200">
            {session.device_type === 'mobile' ? <Smartphone className="h-4 w-4" /> : <Monitor className="h-4 w-4" />}
            Device &amp; Browser
          </p>
          <div className="flex justify-between"><span className="text-cream-300/65">Type</span><span className="capitalize">{session.device_type}</span></div>
          <div className="flex justify-between"><span className="text-cream-300/65">Model</span><span>{session.device_model || '—'}</span></div>
          <div className="flex justify-between"><span className="text-cream-300/65">OS</span><span>{session.os || '—'}</span></div>
          <div className="flex justify-between"><span className="text-cream-300/65">Browser</span><span>{`${session.browser || '—'} ${session.browser_version || ''}`.trim()}</span></div>
          <div className="flex justify-between"><span className="text-cream-300/65">Screen</span><span>{session.screen_resolution || '—'}</span></div>
          <div className="flex justify-between"><span className="text-cream-300/65">Viewport</span><span>{session.viewport_size || '—'}</span></div>
          <div className="flex justify-between"><span className="text-cream-300/65">Timezone</span><span>{session.timezone || '—'}</span></div>
        </div>

        <div className="rounded-2xl border border-gold-400/20 bg-burgundy-900/70 p-4 text-xs space-y-1.5">
          <p className="mb-2 flex items-center gap-2 font-display text-lg text-gold-200">
            <Clock className="h-4 w-4" /> Timestamps &amp; Navigation
          </p>
          <div className="flex justify-between"><span className="text-cream-300/65">Entry</span><span>{formatLocalDateTime(session.entry_at)}</span></div>
          <div className="flex justify-between"><span className="text-cream-300/65">Exit</span><span>{formatLocalDateTime(session.exit_at)}</span></div>
          <div className="flex justify-between"><span className="text-cream-300/65">Last heartbeat</span><span>{formatLocalTime(session.last_heartbeat_at)}</span></div>
          <div className="flex justify-between"><span className="text-cream-300/65">Longest idle</span><span>{formatDuration(session.longest_idle_seconds)}</span></div>
          <div className="flex justify-between"><span className="text-cream-300/65">Refreshes</span><span>{session.refresh_count}</span></div>
          <div className="flex justify-between"><span className="text-cream-300/65">"NO" button clicks</span><span className={session.no_click_count > 0 ? 'font-semibold text-blush-200' : ''}>{session.no_click_count || 0}×</span></div>
          <div className="flex justify-between"><span className="text-cream-300/65">Fwd / Back nav</span><span>{session.forward_nav_count} / {session.backward_nav_count}</span></div>
          <div className="flex justify-between"><span className="text-cream-300/65">Fullscreen used</span><span>{session.fullscreen_used ? `Yes (${session.fullscreen_enabled_count}×)` : 'No'}</span></div>
        </div>

        <div className="rounded-2xl border border-gold-400/20 bg-burgundy-900/70 p-4 text-xs space-y-1.5">
          <p className="mb-2 flex items-center gap-2 font-display text-lg text-gold-200">
            <Music className="h-4 w-4" /> Music &amp; Sound
          </p>
          <div className="flex justify-between"><span className="text-cream-300/65">Music played</span><span>{session.music_played ? 'Yes' : 'No'}</span></div>
          <div className="flex justify-between"><span className="text-cream-300/65">Play / Resume</span><span>{session.music_play_count}×</span></div>
          <div className="flex justify-between"><span className="text-cream-300/65">Paused</span><span>{session.music_paused_count}×</span></div>
          <div className="flex justify-between"><span className="text-cream-300/65">Volume changed</span><span>{session.music_volume_changed ? 'Yes' : 'No'}</span></div>
          <div className="flex justify-between"><span className="text-cream-300/65">Playing on exit</span><span>{session.music_playing_on_exit ? 'Yes' : 'No'}</span></div>
          {session.frame16_unlocked && (
            <>
              <div className="my-2 h-px bg-gold-400/15" />
              <div className="flex justify-between"><span className="text-cream-300/65">Frame 16 viewed</span><span>{session.frame16_viewed_after_unlock ? formatDuration(session.frame16_view_seconds) : 'Not viewed after unlock'}</span></div>
              <div className="flex justify-between"><span className="text-cream-300/65">Time to unlock</span><span>{formatDuration(session.frame16_time_to_unlock_seconds)}</span></div>
            </>
          )}
        </div>
      </div>

      {/* Visitor Journey Map */}
      <div className="rounded-2xl border border-gold-400/25 bg-burgundy-900/70 p-5">
        <h4 className="mb-3 font-display text-xl text-gold-200">Visitor Journey Map</h4>
        <JourneyMap session={session} frames={frames} totalFrameCount={totalFrameCount} />
      </div>

      {/* Letter Reading, Cinema, Conversation & Train Detail Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 text-xs">
        <div className="rounded-2xl border border-gold-400/20 bg-burgundy-900/70 p-4 space-y-1">
          <p className="font-display text-lg text-gold-200">Letter Reading</p>
          <p>Opens: {session.letter_open_count || 0}</p>
          <p>Active / Open: {formatDuration(session.letter_active_seconds)} / {formatDuration(session.letter_total_seconds)}</p>
          <p>Max progress: {session.letter_max_progress || 0}%</p>
          <p>Reached bottom: {session.letter_reached_bottom ? 'Yes' : 'No'}</p>
          <p>Seal broken: {session.letter_seal_broken ? 'Yes' : 'No'} · Replays: {session.letter_replay_count || 0}</p>
        </div>
        <div className="rounded-2xl border border-gold-400/20 bg-burgundy-900/70 p-4 space-y-1">
          <p className="font-display text-lg text-gold-200">Vintage Cinema</p>
          <p>Entered: {session.cinema_entered ? 'Yes' : 'No'}</p>
          <p>Movie watch: {formatDuration(session.cinema_movie_seconds)}</p>
          <p>POV completed: {session.cinema_pov_completed ? 'Yes' : 'No'}</p>
          <p>Replays: {session.cinema_replay_count || 0}</p>
          <p>Completed: {session.cinema_completed ? 'Yes' : 'No'}</p>
        </div>
        <div className="rounded-2xl border border-gold-400/20 bg-burgundy-900/70 p-4 space-y-1">
          <p className="font-display text-lg text-gold-200">Conversations</p>
          <p>Entered: {session.conversation_entered ? 'Yes' : 'No'}</p>
          <p>Time in room: {formatDuration(session.conversation_seconds)}</p>
          <p>Collections opened: {session.conversation_collections_opened || 0}</p>
          <p>Screenshots viewed: {session.conversation_screenshots_viewed || 0}</p>
          <p>Completed: {session.conversation_completed ? 'Yes' : 'No'}</p>
        </div>
        <div className="rounded-2xl border border-gold-400/20 bg-burgundy-900/70 p-4 space-y-1">
          <p className="font-display text-lg text-gold-200">Last Train of 2026</p>
          <p>Unlocked: {session.final_room_unlocked ? 'Yes' : 'No'}</p>
          <p>Boarded: {session.train_boarded ? 'Yes' : 'No'}</p>
          <p>Departed: {session.train_departed ? 'Yes' : 'No'}</p>
          <p>Arrived: {session.train_arrived ? 'Yes' : 'No'}</p>
          <p>Journey time: {formatDuration(session.train_seconds)}</p>
        </div>
      </div>

      {/* Replay History + Frame 16 Security Attempt History */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-gold-400/25 bg-burgundy-900/70 p-5">
          <h4 className="mb-3 flex items-center gap-2 font-display text-xl text-gold-200">
            <RotateCcw className="h-4 w-4" /> Replay History
          </h4>
          {replays.length === 0 ? (
            <p className="text-xs text-cream-300/60">No play records yet.</p>
          ) : (
            <div className="space-y-2 text-xs">
              {replays.map((r) => (
                <div
                  key={r.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-gold-400/15 bg-burgundy-950/60 px-3.5 py-2.5"
                >
                  <div>
                    <p className="font-semibold text-cream-100">
                      {r.replay_type === 'section'
                        ? `Section replay: ${r.section_name || 'Section'}`
                        : r.replay_number === 0
                        ? 'First play'
                        : `Replay #${r.replay_number}`}
                    </p>
                    <p className="text-[11px] text-cream-300/60">
                      {formatLocalTime(r.started_at)}
                      {r.gap_from_previous_seconds !== null && r.replay_number > 0
                        ? ` · ${formatDuration(r.gap_from_previous_seconds)} after previous`
                        : ''}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-semibold tabular-nums text-gold-200">
                      {formatDuration(r.duration_seconds)}
                    </p>
                    {r.frames_visited.length > 0 && (
                      <p className="text-[10px] text-cream-300/60">
                        Frames: {r.frames_visited.join(', ')}
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-gold-400/25 bg-burgundy-900/70 p-5">
          <h4 className="mb-3 flex items-center gap-2 font-display text-xl text-gold-200">
            <ShieldAlert className="h-4 w-4" /> Frame 16 Security Attempt History
          </h4>
          <p className="mb-3 text-[11px] text-cream-300/60">
            Only timestamps and correct/incorrect statuses are recorded. Passwords are never stored.
          </p>
          {pinAttempts.length === 0 ? (
            <p className="text-xs text-cream-300/60">No password attempts submitted in this session.</p>
          ) : (
            <div className="space-y-2 text-xs">
              {pinAttempts.map((pa) => (
                <div
                  key={pa.id}
                  className="flex items-center justify-between rounded-xl border border-gold-400/15 bg-burgundy-950/60 px-3.5 py-2"
                >
                  <div className="flex items-center gap-2">
                    {pa.is_correct ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-300" />
                    ) : (
                      <XCircle className="h-4 w-4 text-rose-300" />
                    )}
                    <span className="font-medium text-cream-100">
                      Attempt {pa.attempt_number} – {formatLocalTime(pa.attempted_at)}
                    </span>
                  </div>
                  <div className="text-right">
                    <span className={pa.is_correct ? 'font-semibold text-emerald-300' : 'font-semibold text-rose-300'}>
                      {pa.is_correct ? 'Correct' : 'Incorrect'}
                    </span>
                    {pa.elapsed_since_previous_seconds !== null && (
                      <p className="text-[10px] text-cream-300/55">
                        +{formatDuration(pa.elapsed_since_previous_seconds)}
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Frame Interaction Breakdown Table */}
      <div className="rounded-2xl border border-gold-400/25 bg-burgundy-900/70 p-5">
        <h4 className="mb-3 font-display text-xl text-gold-200">Frame Interaction Breakdown</h4>
        {frames.length === 0 ? (
          <p className="text-xs text-cream-300/60">No frame interactions recorded in this session.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-xs">
              <thead>
                <tr className="border-b border-gold-400/20 text-[10px] uppercase tracking-wider text-gold-200/75">
                  <th className="py-2 pr-3">Frame</th>
                  <th className="py-2 px-3">Openings</th>
                  <th className="py-2 px-3">Revisits</th>
                  <th className="py-2 px-3">Total Time</th>
                  <th className="py-2 px-3">Longest</th>
                  <th className="py-2 px-3">Status</th>
                  <th className="py-2 pl-3">First Opened</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gold-400/10">
                {frames.map((f) => (
                  <tr key={f.id} className="hover:bg-burgundy-800/40">
                    <td className="py-2.5 pr-3 font-medium text-cream-100">
                      #{f.frame_number} {f.frame_title && f.frame_title !== `Memory #${f.frame_number}` ? `· ${f.frame_title}` : ''}
                    </td>
                    <td className="py-2.5 px-3 tabular-nums">{f.open_count}</td>
                    <td className="py-2.5 px-3 tabular-nums">{f.revisit_count}</td>
                    <td className="py-2.5 px-3 tabular-nums">{formatDuration(f.total_seconds)}</td>
                    <td className="py-2.5 px-3 tabular-nums">{formatDuration(f.longest_seconds)}</td>
                    <td className="py-2.5 px-3">
                      {f.open_count === 0 ? (
                        <span className="text-cream-300/50">Skipped</span>
                      ) : f.returned ? (
                        <span className="text-sky-300">Returned</span>
                      ) : (
                        <span className="text-emerald-300">Viewed</span>
                      )}
                    </td>
                    <td className="py-2.5 pl-3 text-cream-300/70">{formatLocalTime(f.first_opened_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Complete Chronological Activity Timeline */}
      <div className="rounded-2xl border border-gold-400/25 bg-burgundy-900/70 p-5">
        <h4 className="mb-3 font-display text-xl text-gold-200">
          Complete Activity Timeline ({events.length})
        </h4>
        {events.length === 0 ? (
          <p className="text-xs text-cream-300/60">No events recorded yet.</p>
        ) : (
          <div className="luxury-scroll max-h-[420px] space-y-2 overflow-y-auto pr-1">
            {events.map((ev) => (
              <div
                key={ev.id}
                className="flex items-start gap-3 rounded-xl border border-gold-400/10 bg-burgundy-950/60 px-3.5 py-2.5 text-xs"
              >
                <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-gold-300" />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium text-cream-100">
                      {formatEventLabel(ev.event_type)}
                      {ev.frame_number ? ` · Frame #${ev.frame_number}` : ''}
                      {ev.frame_title && ev.frame_number ? ` (${ev.frame_title})` : ''}
                    </span>
                    <span className="shrink-0 tabular-nums text-[11px] text-cream-300/60">
                      {formatLocalTime(ev.occurred_at)}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-cream-300/60">
                    {ev.scene_id ? `Scene: ${ev.scene_id}` : ''}
                    {ev.duration_seconds !== null ? ` · Duration: ${formatDuration(ev.duration_seconds)}` : ''}
                    {ev.event_type === 'no_button_clicked' && typeof ev.metadata?.click_number === 'number'
                      ? ` · Click #${ev.metadata.click_number}`
                      : ''}
                    {ev.replay_number > 0 ? ` · Replay #${ev.replay_number}` : ''}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
