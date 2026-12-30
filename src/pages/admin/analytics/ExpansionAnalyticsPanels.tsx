import React, { useEffect, useState } from 'react';
import { BookOpen, Film, MessageSquare, ShieldCheck, TrainFront } from 'lucide-react';
import { formatDuration, formatLocalDateTime } from '../../../lib/analyticsHelpers';
import { loadAdminAuditLogs } from '../../../lib/expansionRepository';
import type { VisitorSession } from '../../../types/analytics';
import type { AdminAuditLog } from '../../../types/expansion';
import { SimpleBarChart } from './AnalyticsCharts';

const StatCard: React.FC<{ label: string; value: string | number; sub?: string }> = ({
  label,
  value,
  sub,
}) => (
  <div className="rounded-2xl border border-gold-400/20 bg-burgundy-900/75 p-4">
    <p className="text-[10px] font-medium uppercase tracking-wider text-cream-300/65">{label}</p>
    <p className="mt-1.5 font-display text-3xl font-semibold tabular-nums text-cream-50">{value}</p>
    {sub && <p className="mt-0.5 text-[11px] text-cream-300/60">{sub}</p>}
  </div>
);

export const LetterAnalyticsPanel: React.FC<{
  sessions: VisitorSession[];
  onOpenSession: (id: string) => void;
}> = ({ sessions, onOpenSession }) => {
  const opened = sessions.filter((s) => (s.letter_open_count || 0) > 0);
  const totalOpens = sessions.reduce((sum, s) => sum + (s.letter_open_count || 0), 0);
  const uniqueOpeners = opened.length;
  const completedReveals = opened.filter((s) => s.letter_reveal_completed).length;
  const reachedBottom = opened.filter((s) => s.letter_reached_bottom).length;
  const avgActive = uniqueOpeners
    ? Math.round(opened.reduce((sum, s) => sum + (s.letter_active_seconds || 0), 0) / uniqueOpeners)
    : 0;
  const avgTotal = uniqueOpeners
    ? Math.round(opened.reduce((sum, s) => sum + (s.letter_total_seconds || 0), 0) / uniqueOpeners)
    : 0;
  const avgProgress = uniqueOpeners
    ? Math.round(opened.reduce((sum, s) => sum + (s.letter_max_progress || 0), 0) / uniqueOpeners)
    : 0;
  const totalReplays = sessions.reduce((sum, s) => sum + (s.letter_replay_count || 0), 0);
  const abandonRate = uniqueOpeners
    ? Math.round(((uniqueOpeners - reachedBottom) / uniqueOpeners) * 100)
    : 0;
  const returningReaders = opened.filter((s) => (s.letter_open_count || 0) > 1).length;

  const progressBuckets = [
    { label: '0–25%', value: opened.filter((s) => (s.letter_max_progress || 0) <= 25).length },
    { label: '26–50%', value: opened.filter((s) => (s.letter_max_progress || 0) > 25 && (s.letter_max_progress || 0) <= 50).length },
    { label: '51–75%', value: opened.filter((s) => (s.letter_max_progress || 0) > 50 && (s.letter_max_progress || 0) <= 75).length },
    { label: '76–99%', value: opened.filter((s) => (s.letter_max_progress || 0) > 75 && (s.letter_max_progress || 0) < 100).length },
    { label: '100%', value: opened.filter((s) => (s.letter_max_progress || 0) >= 100).length },
  ];

  const durBuckets = [
    { label: '<15s', value: opened.filter((s) => (s.letter_active_seconds || 0) < 15).length },
    { label: '15–45s', value: opened.filter((s) => (s.letter_active_seconds || 0) >= 15 && (s.letter_active_seconds || 0) < 45).length },
    { label: '45–90s', value: opened.filter((s) => (s.letter_active_seconds || 0) >= 45 && (s.letter_active_seconds || 0) < 90).length },
    { label: '90s+', value: opened.filter((s) => (s.letter_active_seconds || 0) >= 90).length },
  ];

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2">
        <BookOpen className="h-5 w-5 text-gold-300" />
        <h3 className="font-display text-2xl text-gold-200">Letter Reading Analytics</h3>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatCard label="Total Opens" value={totalOpens} sub={`${uniqueOpeners} unique session(s)`} />
        <StatCard label="Completed Reveals" value={completedReveals} />
        <StatCard label="Reached Bottom" value={reachedBottom} sub={`Abandonment: ${abandonRate}%`} />
        <StatCard label="Avg Active Reading" value={formatDuration(avgActive)} sub={`Open: ${formatDuration(avgTotal)}`} />
        <StatCard label="Avg Max Progress" value={`${avgProgress}%`} />
        <StatCard label="Total Replays" value={totalReplays} sub={`Avg: ${uniqueOpeners ? (totalReplays / uniqueOpeners).toFixed(2) : '0.00'}/session`} />
        <StatCard label="Returning Readers" value={returningReaders} />
        <StatCard label="Wax Seals Broken" value={opened.filter((s) => s.letter_seal_broken).length} />
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-gold-400/25 bg-burgundy-900/70 p-5">
          <h4 className="mb-2 font-display text-xl text-gold-200">Reading Progress Distribution</h4>
          <SimpleBarChart data={progressBuckets} color="#34d399" emptyText="No letter reading data yet" />
        </div>
        <div className="rounded-2xl border border-gold-400/25 bg-burgundy-900/70 p-5">
          <h4 className="mb-2 font-display text-xl text-gold-200">Active Reading Duration</h4>
          <SimpleBarChart data={durBuckets} color="#d4af37" emptyText="No active reading duration yet" />
        </div>
      </div>
      <div className="overflow-x-auto rounded-2xl border border-gold-400/25 bg-burgundy-900/75">
        <table className="w-full min-w-[640px] text-left text-xs">
          <thead>
            <tr className="border-b border-gold-400/20 text-[10px] uppercase tracking-wider text-gold-200/80">
              <th className="p-3">Session</th>
              <th className="p-3">Active / Open</th>
              <th className="p-3">Progress</th>
              <th className="p-3">Bottom</th>
              <th className="p-3">Replays</th>
              <th className="p-3">Last Opened</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gold-400/10">
            {opened.map((s) => (
              <tr
                key={s.id}
                onClick={() => onOpenSession(s.id)}
                className="cursor-pointer hover:bg-burgundy-800/40"
              >
                <td className="p-3 font-medium text-gold-200">{s.session_code}</td>
                <td className="p-3 tabular-nums">
                  {formatDuration(s.letter_active_seconds)} / {formatDuration(s.letter_total_seconds)}
                </td>
                <td className="p-3 tabular-nums">{s.letter_max_progress || 0}%</td>
                <td className="p-3">{s.letter_reached_bottom ? 'Yes' : 'No'}</td>
                <td className="p-3 tabular-nums">{s.letter_replay_count || 0}</td>
                <td className="p-3 text-cream-300/70">{formatLocalDateTime(s.letter_last_opened_at)}</td>
              </tr>
            ))}
            {opened.length === 0 && (
              <tr>
                <td colSpan={6} className="p-8 text-center text-cream-300/60">
                  No letter reading records yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export const CinemaAnalyticsPanel: React.FC<{ sessions: VisitorSession[] }> = ({ sessions }) => {
  const entered = sessions.filter((s) => s.cinema_entered);
  const started = sessions.filter((s) => s.cinema_movie_started);
  const completed = sessions.filter((s) => s.cinema_completed);
  const movieComp = sessions.filter((s) => s.cinema_movie_completed);
  const povComp = sessions.filter((s) => s.cinema_pov_completed);
  const replays = sessions.reduce((sum, s) => sum + (s.cinema_replay_count || 0), 0);
  const avgSec = started.length
    ? Math.round(started.reduce((sum, s) => sum + (s.cinema_movie_seconds || 0), 0) / started.length)
    : 0;
  const compRate = entered.length ? Math.round((completed.length / entered.length) * 100) : 0;

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <Film className="h-5 w-5 text-gold-300" />
        <h3 className="font-display text-2xl text-gold-200">Vintage Cinema Analytics</h3>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatCard label="Cinema Entries" value={entered.length} />
        <StatCard label="Movies Started" value={started.length} />
        <StatCard label="Movie Completed" value={movieComp.length} />
        <StatCard label="Completion Rate" value={`${compRate}%`} sub={`Abandonment: ${entered.length ? 100 - compRate : 0}%`} />
        <StatCard label="Avg Movie Watch" value={formatDuration(avgSec)} />
        <StatCard label="Movie Replays" value={replays} />
        <StatCard label="POV Sequence Done" value={povComp.length} />
        <StatCard label="Rooms Completed" value={completed.length} />
      </div>
    </div>
  );
};

export const ConversationAnalyticsPanel: React.FC<{ sessions: VisitorSession[] }> = ({ sessions }) => {
  const entered = sessions.filter((s) => s.conversation_entered);
  const completed = sessions.filter((s) => s.conversation_completed);
  const totalCols = sessions.reduce((sum, s) => sum + (s.conversation_collections_opened || 0), 0);
  const totalShots = sessions.reduce((sum, s) => sum + (s.conversation_screenshots_viewed || 0), 0);
  const avgSec = entered.length
    ? Math.round(entered.reduce((sum, s) => sum + (s.conversation_seconds || 0), 0) / entered.length)
    : 0;
  const compRate = entered.length ? Math.round((completed.length / entered.length) * 100) : 0;

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <MessageSquare className="h-5 w-5 text-gold-300" />
        <h3 className="font-display text-2xl text-gold-200">Conversation Archive Analytics</h3>
      </div>
      <p className="text-xs text-cream-300/65">
        Privacy guarantee: actual WhatsApp message contents are never recorded or shown in analytics.
      </p>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatCard label="Archive Visits" value={entered.length} />
        <StatCard label="Collections Opened" value={totalCols} />
        <StatCard label="Screenshots Viewed" value={totalShots} />
        <StatCard label="Completion Rate" value={`${compRate}%`} />
        <StatCard label="Avg Time in Room" value={formatDuration(avgSec)} />
        <StatCard label="Completed Archive" value={completed.length} />
      </div>
    </div>
  );
};

export const TrainAnalyticsPanel: React.FC<{ sessions: VisitorSession[] }> = ({ sessions }) => {
  const unlocked = sessions.filter((s) => s.final_room_unlocked);
  const entered = sessions.filter((s) => s.final_room_entered);
  const boarded = sessions.filter((s) => s.train_boarded);
  const departed = sessions.filter((s) => s.train_departed);
  const arrived = sessions.filter((s) => s.train_arrived);
  const completed = sessions.filter((s) => s.train_completed);
  const avgSec = boarded.length
    ? Math.round(boarded.reduce((sum, s) => sum + (s.train_seconds || 0), 0) / boarded.length)
    : 0;
  const compRate = boarded.length ? Math.round((completed.length / boarded.length) * 100) : 0;

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <TrainFront className="h-5 w-5 text-gold-300" />
        <h3 className="font-display text-2xl text-gold-200">
          Final Room &amp; Last Train Analytics
        </h3>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatCard label="Final Room Unlocks" value={unlocked.length} />
        <StatCard label="Station Entered" value={entered.length} />
        <StatCard label="Train Boarded" value={boarded.length} />
        <StatCard label="Departed" value={departed.length} />
        <StatCard label="Arrived" value={arrived.length} />
        <StatCard label="Journey Completed" value={completed.length} />
        <StatCard label="Completion Rate" value={`${compRate}%`} />
        <StatCard label="Avg Journey Time" value={formatDuration(avgSec)} />
      </div>
    </div>
  );
};

export const SpecialJourneyAnalyticsPanel: React.FC<{
  events: { event_type: string; session_id: string; metadata: Record<string, unknown> }[];
}> = ({ events }) => {
  const gateUnlocks = new Set(events.filter((e) => e.event_type === 'journey_gate_unlocked').map((e) => e.session_id)).size;
  const gateAttempts = events.filter((e) => e.event_type === 'journey_gate_attempt').length;
  const gateWrong = events.filter((e) => e.event_type === 'journey_gate_attempt' && e.metadata?.is_correct === false).length;
  const starsRevealed = events.filter((e) => e.event_type === 'journey_star_revealed').length;
  const messagesSent = events.filter((e) => e.event_type === 'journey_message_sent').length;
  const giftsOpened = new Set(events.filter((e) => e.event_type === 'journey_gift_opened').map((e) => e.session_id)).size;
  const completions = new Set(events.filter((e) => e.event_type === 'journey_completed').map((e) => e.session_id)).size;

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <BookOpen className="h-5 w-5 text-gold-300" />
        <h3 className="font-display text-2xl text-gold-200">Special Post-YES Journey Analytics</h3>
      </div>
      <p className="text-xs text-cream-300/65">
        Privacy guarantee: raw keypad inputs and message bodies are never stored in analytics logs.
      </p>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatCard label="Keypad Unlocked" value={gateUnlocks} sub={`${gateAttempts} attempt(s), ${gateWrong} wrong`} />
        <StatCard label="Stars Revealed" value={starsRevealed} />
        <StatCard label="Messages Sent" value={messagesSent} />
        <StatCard label="Gifts Opened" value={giftsOpened} sub={`${completions} completed full journey`} />
      </div>
    </div>
  );
};

export const AdminAuditLogPanel: React.FC = () => {
  const [logs, setLogs] = useState<AdminAuditLog[]>([]);
  useEffect(() => {
    void loadAdminAuditLogs().then(setLogs);
  }, []);

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <ShieldCheck className="h-5 w-5 text-gold-300" />
        <h3 className="font-display text-2xl text-gold-200">Admin Activity Audit Log</h3>
      </div>
      {logs.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-gold-400/25 py-10 text-center text-xs text-cream-300/60">
          No admin actions recorded yet.
        </div>
      ) : (
        <div className="space-y-2 text-xs">
          {logs.map((l) => (
            <div
              key={l.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-gold-400/15 bg-burgundy-900/70 px-4 py-2.5"
            >
              <div>
                <span className="font-semibold text-gold-200">{l.action.replace(/_/g, ' ')}</span>
                <span className="ml-2 text-cream-300/70">
                  {l.entity_type}
                  {l.entity_id ? ` (${l.entity_id.slice(0, 8)}…)` : ''}
                </span>
              </div>
              <span className="text-[11px] text-cream-300/60">
                {l.admin_email || 'admin'} · {formatLocalDateTime(l.created_at)}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
