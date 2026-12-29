import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  BarChart3,
  CheckCircle2,
  Clock,
  Compass,
  Download,
  Eye,
  GitCompare,
  Lock,
  RefreshCw,
  RotateCcw,
  Search,
  Shield,
  Trash2,
  Unlock,
  Users,
  XCircle,
} from 'lucide-react';
import { ConfirmDialog } from '../../../components/ConfirmDialog';
import {
  computeFrameAggregates,
  exportJsonBundle,
  exportSessionsToCsv,
  formatDuration,
  formatEventLabel,
  formatLocalDate,
  formatLocalDateTime,
  formatLocalTime,
  getEffectiveSessionStatus,
  getFrame16Badge,
} from '../../../lib/analyticsHelpers';
import {
  deleteAllAnalyticsLogs,
  deleteSessions,
  extractSessionDetail,
  loadAnalyticsDataset,
  runAnalyticsRetentionCleanup,
  saveAnalyticsSettings,
} from '../../../lib/analyticsRepository';
import { loadExperienceBundle } from '../../../lib/repository';
import { getSecretFrameIndex, MIN_PICTURE_FRAMES } from '../../../three/GalleryEnvironment';
import type { AnalyticsDataset, VisitorSession } from '../../../types/analytics';
import {
  DonutBreakdownChart,
  HorizontalMetricBars,
  SimpleBarChart,
  TrendLineChart,
} from './AnalyticsCharts';
import { JourneyMap } from './JourneyMap';
import { SessionComparisonView } from './SessionComparisonView';
import { SessionDetailView } from './SessionDetailView';
import {
  AdminAuditLogPanel,
  CinemaAnalyticsPanel,
  ConversationAnalyticsPanel,
  LetterAnalyticsPanel,
  TrainAnalyticsPanel,
} from './ExpansionAnalyticsPanels';
import { BookOpen, Film, MessageSquare, ShieldCheck, TrainFront } from 'lucide-react';

type AnalyticsSubTab =
  | 'overview'
  | 'logs'
  | 'timeline'
  | 'frames'
  | 'letter'
  | 'cinema'
  | 'conversations'
  | 'train'
  | 'security'
  | 'replays'
  | 'journey'
  | 'audit';

type DateRangePreset = 'today' | '7d' | '30d' | 'all' | 'custom';

interface VisitorAnalyticsProps {
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

const SUB_TABS: { id: AnalyticsSubTab; label: string; icon: React.FC<{ className?: string }> }[] = [
  { id: 'overview', label: 'General Analytics', icon: BarChart3 },
  { id: 'logs', label: 'Visitor Logs', icon: Users },
  { id: 'timeline', label: 'Activity Timeline', icon: Activity },
  { id: 'frames', label: 'Frame Analytics', icon: Eye },
  { id: 'letter', label: 'Letter Reading', icon: BookOpen },
  { id: 'cinema', label: 'Cinema', icon: Film },
  { id: 'conversations', label: 'Conversations', icon: MessageSquare },
  { id: 'train', label: 'Last Train', icon: TrainFront },
  { id: 'security', label: 'Frame 16 Security', icon: Shield },
  { id: 'replays', label: 'Replay Analytics', icon: RotateCcw },
  { id: 'journey', label: 'Visitor Journey', icon: Compass },
  { id: 'audit', label: 'Admin Audit', icon: ShieldCheck },
];

const LOGS_PAGE_SIZE = 20;
const TIMELINE_PAGE_SIZE = 40;

export const VisitorAnalytics: React.FC<VisitorAnalyticsProps> = ({ onNotify }) => {
  const [dataset, setDataset] = useState<AnalyticsDataset | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [subTab, setSubTab] = useState<AnalyticsSubTab>('overview');
  const [totalFrameCount, setTotalFrameCount] = useState(MIN_PICTURE_FRAMES);
  const [lockedFrameNumber, setLockedFrameNumber] = useState(MIN_PICTURE_FRAMES);

  // Date filter
  const [datePreset, setDatePreset] = useState<DateRangePreset>('all');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');

  // Log search & filters
  const [searchQuery, setSearchQuery] = useState('');
  const [filterDevice, setFilterDevice] = useState('all');
  const [filterBrowser, setFilterBrowser] = useState('all');
  const [filterStatus, setFilterStatus] = useState('all');
  const [filterReplays, setFilterReplays] = useState('all');
  const [filterFrame16, setFilterFrame16] = useState('all');
  const [filterMinDuration, setFilterMinDuration] = useState('');
  const [filterMinAttempts, setFilterMinAttempts] = useState('');
  const [filterFrameVisited, setFilterFrameVisited] = useState('all');
  const [logsPage, setLogsPage] = useState(1);

  // Timeline filters
  const [timelineTypeFilter, setTimelineTypeFilter] = useState('all');
  const [timelineSessionFilter, setTimelineSessionFilter] = useState('all');
  const [timelinePage, setTimelinePage] = useState(1);

  // Selection, detail, comparison
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [detailSessionId, setDetailSessionId] = useState<string | null>(null);
  const [comparing, setComparing] = useState(false);

  // Journey selected session
  const [journeySessionId, setJourneySessionId] = useState<string>('');

  // Retention settings
  const [retentionDays, setRetentionDays] = useState(0);
  const [autoCleanup, setAutoCleanup] = useState(false);
  const [savingRetention, setSavingRetention] = useState(false);

  // Confirm dialogs
  const [confirmState, setConfirmState] = useState<
    | null
    | { kind: 'single'; id: string; code: string }
    | { kind: 'bulk'; ids: string[] }
    | { kind: 'all' }
  >(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [ds, bundle] = await Promise.all([
        loadAnalyticsDataset(),
        loadExperienceBundle(false),
      ]);
      setDataset(ds);
      setRetentionDays(ds.settings.retention_days);
      setAutoCleanup(ds.settings.auto_cleanup_enabled);
      const count = Math.max(MIN_PICTURE_FRAMES, bundle.photos.length);
      setTotalFrameCount(count);
      setLockedFrameNumber(getSecretFrameIndex(bundle.photos.length) + 1);
      if (ds.sessions.length > 0) {
        setJourneySessionId((prev) => prev || ds.sessions[0].id);
      }
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to load analytics.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();

    // Auto-refresh live when switching back to this tab, when a local visit writes, and every 15s
    const onStorage = (ev: StorageEvent) => {
      if (ev.key === 'mark_milly_analytics_update') void loadData();
    };
    const onFocus = () => {
      void loadData();
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') void loadData();
    };
    const poll = window.setInterval(() => {
      if (document.visibilityState === 'visible') void loadData();
    }, 15_000);

    window.addEventListener('storage', onStorage);
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(poll);
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [loadData]);

  // Apply global date filter
  const dateFilteredSessions = useMemo(() => {
    if (!dataset) return [];
    const now = new Date();
    let startMs = -Infinity;
    let endMs = Infinity;

    if (datePreset === 'today') {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      startMs = d.getTime();
    } else if (datePreset === '7d') {
      startMs = now.getTime() - 7 * 86400 * 1000;
    } else if (datePreset === '30d') {
      startMs = now.getTime() - 30 * 86400 * 1000;
    } else if (datePreset === 'custom') {
      if (customFrom) startMs = new Date(`${customFrom}T00:00:00`).getTime();
      if (customTo) endMs = new Date(`${customTo}T23:59:59.999`).getTime();
    }

    return dataset.sessions.filter((s) => {
      const t = new Date(s.entry_at).getTime();
      return t >= startMs && t <= endMs;
    });
  }, [dataset, datePreset, customFrom, customTo]);

  const dateSessionIds = useMemo(
    () => new Set(dateFilteredSessions.map((s) => s.id)),
    [dateFilteredSessions]
  );

  const dateFrames = useMemo(
    () => (dataset?.frames || []).filter((f) => dateSessionIds.has(f.session_id)),
    [dataset, dateSessionIds]
  );
  const dateReplays = useMemo(
    () => (dataset?.replays || []).filter((r) => dateSessionIds.has(r.session_id)),
    [dataset, dateSessionIds]
  );
  const dateEvents = useMemo(
    () => (dataset?.events || []).filter((e) => dateSessionIds.has(e.session_id)),
    [dataset, dateSessionIds]
  );
  const datePinAttempts = useMemo(
    () => (dataset?.pinAttempts || []).filter((p) => dateSessionIds.has(p.session_id)),
    [dataset, dateSessionIds]
  );

  // Distinct browser options for filter dropdown
  const browserOptions = useMemo(() => {
    const set = new Set<string>();
    for (const s of dataset?.sessions || []) if (s.browser) set.add(s.browser);
    return Array.from(set).sort();
  }, [dataset]);

  // Visitor Logs filtered list
  const filteredSessions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const minDur = Number(filterMinDuration || 0);
    const minAtt = Number(filterMinAttempts || 0);

    return dateFilteredSessions.filter((s) => {
      if (q) {
        const hit =
          s.session_code.toLowerCase().includes(q) ||
          s.visitor_id.toLowerCase().includes(q) ||
          (s.device_model || '').toLowerCase().includes(q) ||
          (s.browser || '').toLowerCase().includes(q);
        if (!hit) return false;
      }
      if (filterDevice !== 'all' && s.device_type !== filterDevice) return false;
      if (filterBrowser !== 'all' && s.browser !== filterBrowser) return false;

      const effStatus = getEffectiveSessionStatus(s);
      if (filterStatus === 'completed' && !s.experience_completed) return false;
      if (filterStatus === 'abandoned' && effStatus !== 'Abandoned') return false;
      if (filterStatus === 'active' && effStatus !== 'Active') return false;
      if (filterStatus === 'interrupted' && effStatus !== 'Interrupted') return false;

      if (filterReplays === 'replayed' && s.replay_count === 0) return false;
      if (filterReplays === 'none' && s.replay_count > 0) return false;
      if (filterReplays === 'multi' && s.replay_count < 2) return false;

      if (filterFrame16 === 'unlocked' && !s.frame16_unlocked) return false;
      if (filterFrame16 === 'locked' && s.frame16_unlocked) return false;
      if (filterFrame16 === 'first_try' && !s.frame16_first_try_success) return false;
      if (filterFrame16 === 'opened_locked' && !(s.frame16_opened && !s.frame16_unlocked)) return false;

      if (minDur > 0 && s.duration_seconds < minDur) return false;
      if (minAtt > 0 && s.frame16_attempt_count < minAtt) return false;

      if (filterFrameVisited !== 'all') {
        const target = Number(filterFrameVisited);
        const visited = (dataset?.frames || []).some(
          (f) => f.session_id === s.id && f.frame_number === target && f.open_count > 0
        );
        if (!visited) return false;
      }
      return true;
    });
  }, [
    dateFilteredSessions,
    searchQuery,
    filterDevice,
    filterBrowser,
    filterStatus,
    filterReplays,
    filterFrame16,
    filterMinDuration,
    filterMinAttempts,
    filterFrameVisited,
    dataset,
  ]);

  useEffect(() => {
    setLogsPage(1);
  }, [searchQuery, filterDevice, filterBrowser, filterStatus, filterReplays, filterFrame16, filterMinDuration, filterMinAttempts, filterFrameVisited, datePreset]);

  const totalLogsPages = Math.max(1, Math.ceil(filteredSessions.length / LOGS_PAGE_SIZE));
  const paginatedSessions = filteredSessions.slice(
    (logsPage - 1) * LOGS_PAGE_SIZE,
    logsPage * LOGS_PAGE_SIZE
  );

  // Overview KPIs (100% real computed values!)
  const kpis = useMemo(() => {
    const totalVisits = dateFilteredSessions.length;
    const uniqueVisitors = new Set(dateFilteredSessions.map((s) => s.visitor_id)).size;
    const totalReplays = dateFilteredSessions.reduce((sum, s) => sum + s.replay_count, 0);
    const avgDuration =
      totalVisits > 0
        ? Math.round(
            dateFilteredSessions.reduce((sum, s) => sum + s.duration_seconds, 0) / totalVisits
          )
        : 0;
    const totalCompleted = dateFilteredSessions.filter((s) => s.experience_completed).length;
    const completionRate = totalVisits > 0 ? Math.round((totalCompleted / totalVisits) * 100) : 0;
    const totalFrameOpenings = dateFilteredSessions.reduce(
      (sum, s) => sum + s.total_frame_openings,
      0
    );
    const totalFrame16Unlocks = dateFilteredSessions.filter((s) => s.frame16_unlocked).length;
    const totalNoClicks = dateFilteredSessions.reduce((sum, s) => sum + (s.no_click_count || 0), 0);
    return {
      totalVisits,
      uniqueVisitors,
      totalReplays,
      avgDuration,
      totalCompleted,
      completionRate,
      totalFrameOpenings,
      totalFrame16Unlocks,
      totalNoClicks,
    };
  }, [dateFilteredSessions]);

  // Dynamic Frame Analytics
  const frameAggs = useMemo(
    () => computeFrameAggregates(dateFrames, totalFrameCount, lockedFrameNumber),
    [dateFrames, totalFrameCount, lockedFrameNumber]
  );

  const frameHighlights = useMemo(() => {
    const opened = frameAggs.filter((f) => f.totalOpenings > 0);
    const mostOpened = [...opened].sort((a, b) => b.totalOpenings - a.totalOpenings)[0] || null;
    const mostRevisited =
      [...opened].filter((f) => f.totalRevisits > 0).sort((a, b) => b.totalRevisits - a.totalRevisits)[0] || null;
    const longestViewed = [...opened].sort((a, b) => b.totalSeconds - a.totalSeconds)[0] || null;
    const leastViewed = [...opened].sort((a, b) => a.totalSeconds - b.totalSeconds)[0] || null;
    const neverVisited = frameAggs.filter((f) => f.totalOpenings === 0);
    const totalUniqueOpenings = frameAggs.reduce((s, f) => s + (f.totalOpenings > 0 ? 1 : 0), 0);
    const avgCompRate =
      opened.length > 0
        ? Math.round(opened.reduce((s, f) => s + f.completionRate, 0) / opened.length)
        : 0;
    return { mostOpened, mostRevisited, longestViewed, leastViewed, neverVisited, totalUniqueOpenings, avgCompRate };
  }, [frameAggs]);

  // Chart series grouped by day
  const chartSeries = useMemo(() => {
    const byDay = new Map<
      string,
      { label: string; visits: number; replays: number; durSum: number }
    >();
    for (const s of dateFilteredSessions) {
      const d = new Date(s.entry_at);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
        d.getDate()
      ).padStart(2, '0')}`;
      const label = d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
      const prev = byDay.get(key) || { label, visits: 0, replays: 0, durSum: 0 };
      prev.visits += 1;
      prev.replays += s.replay_count;
      prev.durSum += s.duration_seconds;
      byDay.set(key, prev);
    }
    const sorted = Array.from(byDay.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([, v]) => v);
    return {
      visits: sorted.map((v) => ({ label: v.label, value: v.visits })),
      replays: sorted.map((v) => ({ label: v.label, value: v.replays })),
      avgDurationMin: sorted.map((v) => ({
        label: v.label,
        value: v.visits > 0 ? Number((v.durSum / v.visits / 60).toFixed(1)) : 0,
      })),
    };
  }, [dateFilteredSessions]);

  const statusBreakdown = useMemo(() => {
    let completed = 0;
    let abandoned = 0;
    let active = 0;
    let interrupted = 0;
    for (const s of dateFilteredSessions) {
      const st = getEffectiveSessionStatus(s);
      if (st === 'Completed') completed++;
      else if (st === 'Abandoned') abandoned++;
      else if (st === 'Active') active++;
      else interrupted++;
    }
    return [
      { label: 'Completed', value: completed, color: '#34d399' },
      { label: 'Abandoned', value: abandoned, color: '#fb7185' },
      { label: 'Interrupted', value: interrupted, color: '#fbbf24' },
      { label: 'Active', value: active, color: '#60a5fa' },
    ];
  }, [dateFilteredSessions]);

  // Global timeline filtered & paginated
  const timelineEventTypes = useMemo(() => {
    const s = new Set<string>();
    for (const e of dateEvents) s.add(e.event_type);
    return Array.from(s).sort();
  }, [dateEvents]);

  const filteredTimeline = useMemo(() => {
    return dateEvents.filter((e) => {
      if (timelineTypeFilter !== 'all' && e.event_type !== timelineTypeFilter) return false;
      if (timelineSessionFilter !== 'all' && e.session_id !== timelineSessionFilter) return false;
      return true;
    });
  }, [dateEvents, timelineTypeFilter, timelineSessionFilter]);

  const totalTimelinePages = Math.max(1, Math.ceil(filteredTimeline.length / TIMELINE_PAGE_SIZE));
  const paginatedTimeline = filteredTimeline.slice(
    (timelinePage - 1) * TIMELINE_PAGE_SIZE,
    timelinePage * TIMELINE_PAGE_SIZE
  );

  // Frame 16 Security stats
  const securityStats = useMemo(() => {
    const opened = dateFilteredSessions.filter((s) => s.frame16_opened).length;
    const unlockedFirst = dateFilteredSessions.filter((s) => s.frame16_unlocked && s.frame16_first_try_success).length;
    const unlockedMulti = dateFilteredSessions.filter((s) => s.frame16_unlocked && !s.frame16_first_try_success).length;
    const attemptedFailed = dateFilteredSessions.filter((s) => s.frame16_attempted && !s.frame16_unlocked).length;
    const openedNotAttempted = dateFilteredSessions.filter((s) => s.frame16_opened && !s.frame16_attempted && !s.frame16_unlocked).length;
    const totalAttempts = datePinAttempts.length;
    const wrongAttempts = datePinAttempts.filter((a) => !a.is_correct).length;
    return {
      opened,
      unlockedFirst,
      unlockedMulti,
      attemptedFailed,
      openedNotAttempted,
      totalAttempts,
      wrongAttempts,
    };
  }, [dateFilteredSessions, datePinAttempts]);

  // Handlers
  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAllVisible = () => {
    const allVisibleSelected =
      paginatedSessions.length > 0 && paginatedSessions.every((s) => selectedIds.has(s.id));
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allVisibleSelected) paginatedSessions.forEach((s) => next.delete(s.id));
      else paginatedSessions.forEach((s) => next.add(s.id));
      return next;
    });
  };

  const handleConfirmDelete = async () => {
    if (!confirmState) return;
    try {
      if (confirmState.kind === 'single') {
        await deleteSessions([confirmState.id]);
        onNotify(`Deleted session ${confirmState.code}.`, 'success');
        if (detailSessionId === confirmState.id) setDetailSessionId(null);
      } else if (confirmState.kind === 'bulk') {
        await deleteSessions(confirmState.ids);
        onNotify(`Deleted ${confirmState.ids.length} session(s).`, 'success');
        setSelectedIds(new Set());
      } else {
        await deleteAllAnalyticsLogs();
        onNotify('All visitor logs permanently deleted.', 'success');
        setSelectedIds(new Set());
        setDetailSessionId(null);
      }
      setConfirmState(null);
      await loadData();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Delete failed.', 'error');
      setConfirmState(null);
    }
  };

  const handleSaveRetention = async () => {
    setSavingRetention(true);
    try {
      await saveAnalyticsSettings({ retention_days: retentionDays, auto_cleanup_enabled: autoCleanup });
      onNotify('Retention policy saved.', 'success');
      await loadData();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save retention policy.', 'error');
    } finally {
      setSavingRetention(false);
    }
  };

  const handleRunCleanupNow = async () => {
    try {
      const deleted = await runAnalyticsRetentionCleanup();
      onNotify(
        deleted > 0
          ? `Retention cleanup removed ${deleted} expired session(s).`
          : 'No sessions matched the retention policy.',
        'success'
      );
      await loadData();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Cleanup failed.', 'error');
    }
  };

  const sessionCodeMap = useMemo(
    () => new Map((dataset?.sessions || []).map((s) => [s.id, s.session_code])),
    [dataset]
  );

  // If viewing Session Detail or Comparison, render those views cleanly
  if (dataset && detailSessionId) {
    const detail = extractSessionDetail(dataset, detailSessionId);
    if (detail) {
      return (
        <>
          <SessionDetailView
            detail={detail}
            totalFrameCount={totalFrameCount}
            onBack={() => setDetailSessionId(null)}
            onDelete={(id) =>
              setConfirmState({ kind: 'single', id, code: detail.session.session_code })
            }
          />
          <ConfirmDialog
            open={Boolean(confirmState)}
            title="Delete session log?"
            message="This permanently removes this session along with all its timeline events, frame interactions, replays, and Frame 16 attempt history."
            confirmLabel="Delete Session"
            danger
            onConfirm={() => void handleConfirmDelete()}
            onCancel={() => setConfirmState(null)}
          />
        </>
      );
    }
  }

  if (dataset && comparing && selectedIds.size >= 2) {
    const chosen = dataset.sessions.filter((s) => selectedIds.has(s.id));
    return (
      <SessionComparisonView
        sessions={chosen}
        dataset={dataset}
        totalFrameCount={totalFrameCount}
        onBack={() => setComparing(false)}
      />
    );
  }

  const badgeClass = (tone: string) => {
    if (tone === 'emerald') return 'bg-emerald-500/15 text-emerald-200 border-emerald-400/35';
    if (tone === 'gold') return 'bg-gold-400/15 text-gold-200 border-gold-400/40';
    if (tone === 'amber') return 'bg-amber-500/15 text-amber-200 border-amber-400/40';
    if (tone === 'rose') return 'bg-rose-500/15 text-rose-200 border-rose-400/40';
    return 'bg-burgundy-950 text-cream-300/65 border-cream-200/15';
  };

  return (
    <div className="space-y-6">
      {/* Page Title & Controls */}
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
        <div>
          <h2 className="font-display text-3xl font-semibold text-cream-50">
            Visitor Analytics &amp; Activity Logs
          </h2>
          <p className="mt-1 text-xs text-cream-200/70">
            Real-time visit tracking, frame interactions, replay history, and Frame 16 security logs.
            {dataset && (
              <span className="ml-2 rounded-full border border-gold-400/25 bg-burgundy-900 px-2 py-0.5 text-[10px] text-gold-200">
                {dataset.storageMode === 'supabase' ? 'Supabase DB' : 'Local IndexedDB'}
              </span>
            )}
          </p>
        </div>

        {/* Date Filter Bar */}
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              ['today', 'Today'],
              ['7d', 'Last 7d'],
              ['30d', 'Last 30d'],
              ['all', 'All time'],
              ['custom', 'Custom'],
            ] as [DateRangePreset, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setDatePreset(id)}
              className={`rounded-xl border px-3 py-1.5 text-xs font-medium transition ${
                datePreset === id
                  ? 'border-gold-300 bg-gold-400 text-burgundy-950'
                  : 'border-gold-400/25 bg-burgundy-900 text-cream-200 hover:border-gold-300/60'
              }`}
            >
              {label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => void loadData()}
            aria-label="Refresh analytics"
            className="rounded-xl border border-gold-400/30 bg-burgundy-900 p-2 text-gold-200 hover:bg-burgundy-800"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {datePreset === 'custom' && (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-gold-400/20 bg-burgundy-900/60 p-3 text-xs">
          <label className="flex items-center gap-2">
            <span className="text-cream-300/70">From</span>
            <input
              type="date"
              value={customFrom}
              onChange={(e) => setCustomFrom(e.target.value)}
              className="rounded-lg border border-gold-400/30 bg-burgundy-950 px-2.5 py-1 text-cream-100"
            />
          </label>
          <label className="flex items-center gap-2">
            <span className="text-cream-300/70">To</span>
            <input
              type="date"
              value={customTo}
              onChange={(e) => setCustomTo(e.target.value)}
              className="rounded-lg border border-gold-400/30 bg-burgundy-950 px-2.5 py-1 text-cream-100"
            />
          </label>
        </div>
      )}

      {/* Sub-navigation pills */}
      <div className="flex flex-wrap gap-2 border-b border-gold-400/15 pb-3">
        {SUB_TABS.map((tab) => {
          const Icon = tab.icon;
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition ${
                active
                  ? 'border-gold-300/70 bg-gold-400/20 text-gold-100'
                  : 'border-gold-400/15 bg-burgundy-900/60 text-cream-200/75 hover:border-gold-400/40 hover:text-cream-50'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {loadError && (
        <div className="rounded-2xl border border-rose-400/45 bg-rose-950/60 p-4 text-xs text-rose-100">
          {loadError}
        </div>
      )}

      {dataset?.storageMode === 'local' && (
        <div className="rounded-2xl border border-amber-400/40 bg-amber-950/50 px-4 py-3 text-xs leading-relaxed text-amber-100">
          <strong className="text-amber-300">Tracking in Local Browser Storage:</strong> Visits made on{' '}
          <strong>other phones or browsers</strong> will not appear here until{' '}
          <code className="text-amber-200">VITE_SUPABASE_URL</code> and{' '}
          <code className="text-amber-200">VITE_SUPABASE_ANON_KEY</code> are set in Vercel and{' '}
          <code className="text-amber-200">supabase/analytics_migration.sql</code> is run in Supabase.
        </div>
      )}

      {loading && !dataset ? (
        <div className="py-16 text-center text-sm text-cream-200/70">
          Loading visitor analytics...
        </div>
      ) : dataset && (
        <>
          {/* ================= SECTION G: GENERAL ANALYTICS ================= */}
          {subTab === 'overview' && (
            <div className="space-y-6">
              {/* 9 KPI Cards */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {[
                  { label: 'Total Visits', val: kpis.totalVisits, icon: Users },
                  { label: 'Unique Visitors', val: kpis.uniqueVisitors, icon: Compass },
                  { label: 'Total Replays', val: kpis.totalReplays, icon: RotateCcw },
                  { label: 'Avg Duration', val: formatDuration(kpis.avgDuration), icon: Clock },
                  { label: 'Completed', val: kpis.totalCompleted, icon: CheckCircle2 },
                  { label: 'Completion Rate', val: `${kpis.completionRate}%`, icon: BarChart3 },
                  { label: 'Frame Openings', val: kpis.totalFrameOpenings, icon: Eye },
                  { label: 'Frame 16 Unlocks', val: kpis.totalFrame16Unlocks, icon: Unlock },
                  { label: '"NO" Clicks', val: kpis.totalNoClicks, icon: XCircle },
                ].map((c) => {
                  const Icon = c.icon;
                  return (
                    <div
                      key={c.label}
                      className="rounded-2xl border border-gold-400/25 bg-burgundy-900/75 p-4"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-medium uppercase tracking-wider text-gold-200/80">
                          {c.label}
                        </span>
                        <Icon className="h-4 w-4 text-gold-300/75" />
                      </div>
                      <p className="mt-2 font-display text-3xl font-semibold tabular-nums text-cream-50">
                        {c.val}
                      </p>
                    </div>
                  );
                })}
              </div>

              {/* Charts Grid */}
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <div className="rounded-2xl border border-gold-400/25 bg-burgundy-900/70 p-5">
                  <h4 className="mb-2 font-display text-xl text-gold-200">Visits Over Time</h4>
                  <TrendLineChart data={chartSeries.visits} emptyText="No visits recorded in this date range" />
                </div>
                <div className="rounded-2xl border border-gold-400/25 bg-burgundy-900/70 p-5">
                  <h4 className="mb-2 font-display text-xl text-gold-200">Replays Over Time</h4>
                  <SimpleBarChart data={chartSeries.replays} color="#f59e0b" emptyText="No replays recorded yet" />
                </div>
                <div className="rounded-2xl border border-gold-400/25 bg-burgundy-900/70 p-5">
                  <h4 className="mb-2 font-display text-xl text-gold-200">Avg Session Duration (min)</h4>
                  <SimpleBarChart data={chartSeries.avgDurationMin} unit="m" color="#60a5fa" emptyText="No session duration data yet" />
                </div>
                <div className="rounded-2xl border border-gold-400/25 bg-burgundy-900/70 p-5">
                  <h4 className="mb-2 font-display text-xl text-gold-200">Completion vs Abandonment</h4>
                  <DonutBreakdownChart segments={statusBreakdown} />
                </div>
                <div className="rounded-2xl border border-gold-400/25 bg-burgundy-900/70 p-5">
                  <h4 className="mb-3 font-display text-xl text-gold-200">Most Visited Frames</h4>
                  <HorizontalMetricBars
                    data={[...frameAggs]
                      .filter((f) => f.totalOpenings > 0)
                      .sort((a, b) => b.totalOpenings - a.totalOpenings)
                      .slice(0, 6)
                      .map((f) => ({
                        label: `#${f.frameNumber} ${f.isLockedFrame ? '🔒' : ''}`,
                        value: f.totalOpenings,
                        display: `${f.totalOpenings} opens`,
                      }))}
                    emptyText="No frames opened yet"
                  />
                </div>
                <div className="rounded-2xl border border-gold-400/25 bg-burgundy-900/70 p-5">
                  <h4 className="mb-3 font-display text-xl text-gold-200">Frame Engagement (Time Spent)</h4>
                  <HorizontalMetricBars
                    data={[...frameAggs]
                      .filter((f) => f.totalSeconds > 0)
                      .sort((a, b) => b.totalSeconds - a.totalSeconds)
                      .slice(0, 6)
                      .map((f) => ({
                        label: `#${f.frameNumber} ${f.isLockedFrame ? '🔒' : ''}`,
                        value: f.totalSeconds,
                        display: formatDuration(f.totalSeconds),
                        accent: '#34d399',
                      }))}
                    emptyText="No frame dwell time recorded yet"
                  />
                </div>
              </div>

              {/* Log Management & Retention Policy */}
              <div className="rounded-2xl border border-gold-400/25 bg-burgundy-900/70 p-5">
                <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
                  <div>
                    <h4 className="font-display text-xl text-gold-200">Log Retention &amp; Export</h4>
                    <p className="mt-0.5 text-xs text-cream-300/65">
                      Configure optional automatic cleanup or export all stored visitor records.
                      {dataset.settings.last_cleanup_at &&
                        ` Last cleanup: ${formatLocalDateTime(dataset.settings.last_cleanup_at)}.`}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={dateFilteredSessions.length === 0}
                      onClick={() => exportSessionsToCsv(dateFilteredSessions)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-gold-400/35 bg-burgundy-950 px-3 py-2 text-xs text-cream-100 hover:bg-burgundy-800 disabled:opacity-40"
                    >
                      <Download className="h-3.5 w-3.5" /> Export All CSV
                    </button>
                    <button
                      type="button"
                      disabled={dateFilteredSessions.length === 0}
                      onClick={() =>
                        exportJsonBundle({
                          sessions: dateFilteredSessions,
                          events: dateEvents,
                          replays: dateReplays,
                          frames: dateFrames,
                          pinAttempts: datePinAttempts,
                        })
                      }
                      className="inline-flex items-center gap-1.5 rounded-xl border border-gold-400/35 bg-burgundy-950 px-3 py-2 text-xs text-cream-100 hover:bg-burgundy-800 disabled:opacity-40"
                    >
                      <Download className="h-3.5 w-3.5" /> Export All JSON
                    </button>
                    <button
                      type="button"
                      disabled={dataset.sessions.length === 0}
                      onClick={() => setConfirmState({ kind: 'all' })}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-rose-400/40 bg-rose-950/60 px-3 py-2 text-xs text-rose-200 hover:bg-rose-900/70 disabled:opacity-40"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Delete All Logs
                    </button>
                  </div>
                </div>
                <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-gold-400/15 pt-4 text-xs">
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={autoCleanup}
                      onChange={(e) => setAutoCleanup(e.target.checked)}
                      className="accent-gold-400"
                    />
                    <span>Enable retention policy</span>
                  </label>
                  <label className="flex items-center gap-2">
                    <span className="text-cream-300/70">Keep logs for</span>
                    <input
                      type="number"
                      min={0}
                      max={3650}
                      value={retentionDays}
                      onChange={(e) => setRetentionDays(Math.max(0, Number(e.target.value) || 0))}
                      className="w-20 rounded-lg border border-gold-400/30 bg-burgundy-950 px-2 py-1 text-center tabular-nums text-cream-100"
                    />
                    <span className="text-cream-300/70">days (0 = forever)</span>
                  </label>
                  <button
                    type="button"
                    disabled={savingRetention}
                    onClick={() => void handleSaveRetention()}
                    className="rounded-xl bg-gold-400 px-3.5 py-1.5 font-semibold text-burgundy-950 hover:brightness-105 disabled:opacity-50"
                  >
                    {savingRetention ? 'Saving...' : 'Save Policy'}
                  </button>
                  <button
                    type="button"
                    disabled={!autoCleanup || retentionDays <= 0}
                    onClick={() => void handleRunCleanupNow()}
                    className="rounded-xl border border-gold-400/30 px-3 py-1.5 text-gold-200 hover:bg-burgundy-800 disabled:opacity-40"
                  >
                    Run Cleanup Now
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ================= SECTION A: VISITOR LOGS ================= */}
          {subTab === 'logs' && (
            <div className="space-y-4">
              {/* Search & Filter Panel */}
              <div className="rounded-2xl border border-gold-400/25 bg-burgundy-900/70 p-4 space-y-3">
                <div className="flex flex-wrap items-center gap-2.5">
                  <div className="relative min-w-[220px] flex-1">
                    <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-cream-300/50" />
                    <input
                      type="text"
                      placeholder="Search session ID, visitor ID, device, browser..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="w-full rounded-xl border border-gold-400/30 bg-burgundy-950 py-2 pl-9 pr-3 text-xs text-cream-100 placeholder:text-cream-300/40"
                    />
                  </div>
                  <select value={filterDevice} onChange={(e) => setFilterDevice(e.target.value)} className="rounded-xl border border-gold-400/25 bg-burgundy-950 px-2.5 py-2 text-xs text-cream-100">
                    <option value="all">All devices</option>
                    <option value="mobile">Mobile</option>
                    <option value="tablet">Tablet</option>
                    <option value="desktop">Desktop</option>
                  </select>
                  <select value={filterBrowser} onChange={(e) => setFilterBrowser(e.target.value)} className="rounded-xl border border-gold-400/25 bg-burgundy-950 px-2.5 py-2 text-xs text-cream-100">
                    <option value="all">All browsers</option>
                    {browserOptions.map((b) => (
                      <option key={b} value={b}>{b}</option>
                    ))}
                  </select>
                  <select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)} className="rounded-xl border border-gold-400/25 bg-burgundy-950 px-2.5 py-2 text-xs text-cream-100">
                    <option value="all">All statuses</option>
                    <option value="completed">Completed</option>
                    <option value="abandoned">Abandoned</option>
                    <option value="interrupted">Interrupted</option>
                    <option value="active">Active</option>
                  </select>
                  <select value={filterReplays} onChange={(e) => setFilterReplays(e.target.value)} className="rounded-xl border border-gold-400/25 bg-burgundy-950 px-2.5 py-2 text-xs text-cream-100">
                    <option value="all">Any replays</option>
                    <option value="none">No replays</option>
                    <option value="replayed">1+ replay</option>
                    <option value="multi">2+ replays</option>
                  </select>
                  <select value={filterFrame16} onChange={(e) => setFilterFrame16(e.target.value)} className="rounded-xl border border-gold-400/25 bg-burgundy-950 px-2.5 py-2 text-xs text-cream-100">
                    <option value="all">Frame 16: Any</option>
                    <option value="unlocked">Unlocked</option>
                    <option value="first_try">1st-try unlock</option>
                    <option value="opened_locked">Opened, not unlocked</option>
                    <option value="locked">Not unlocked</option>
                  </select>
                  <select value={filterFrameVisited} onChange={(e) => setFilterFrameVisited(e.target.value)} className="rounded-xl border border-gold-400/25 bg-burgundy-950 px-2.5 py-2 text-xs text-cream-100">
                    <option value="all">Any frame</option>
                    {Array.from({ length: totalFrameCount }, (_, i) => i + 1).map((n) => (
                      <option key={n} value={String(n)}>Visited #{n}</option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min={0}
                    placeholder="Min sec"
                    value={filterMinDuration}
                    onChange={(e) => setFilterMinDuration(e.target.value)}
                    className="w-24 rounded-xl border border-gold-400/25 bg-burgundy-950 px-2.5 py-2 text-xs text-cream-100 placeholder:text-cream-300/40"
                  />
                  <input
                    type="number"
                    min={0}
                    placeholder="Min PIN tries"
                    value={filterMinAttempts}
                    onChange={(e) => setFilterMinAttempts(e.target.value)}
                    className="w-28 rounded-xl border border-gold-400/25 bg-burgundy-950 px-2.5 py-2 text-xs text-cream-100 placeholder:text-cream-300/40"
                  />
                </div>

                {/* Bulk actions bar */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-gold-400/15 pt-3 text-xs">
                  <span className="text-cream-300/75">
                    Showing <strong>{filteredSessions.length}</strong> session(s)
                    {selectedIds.size > 0 && ` · ${selectedIds.size} selected`}
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    {selectedIds.size >= 2 && (
                      <button
                        type="button"
                        onClick={() => setComparing(true)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-gold-400 px-3 py-1.5 font-semibold text-burgundy-950"
                      >
                        <GitCompare className="h-3.5 w-3.5" /> Compare ({selectedIds.size})
                      </button>
                    )}
                    {selectedIds.size > 0 && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            const list = dataset.sessions.filter((s) => selectedIds.has(s.id));
                            exportSessionsToCsv(list, 'selected-visitor-logs.csv');
                          }}
                          className="inline-flex items-center gap-1 rounded-xl border border-gold-400/30 px-2.5 py-1.5 text-cream-100 hover:bg-burgundy-800"
                        >
                          <Download className="h-3.5 w-3.5" /> CSV Selected
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const list = dataset.sessions.filter((s) => selectedIds.has(s.id));
                            exportJsonBundle({ sessions: list }, 'selected-visitor-logs.json');
                          }}
                          className="inline-flex items-center gap-1 rounded-xl border border-gold-400/30 px-2.5 py-1.5 text-cream-100 hover:bg-burgundy-800"
                        >
                          <Download className="h-3.5 w-3.5" /> JSON Selected
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmState({ kind: 'bulk', ids: Array.from(selectedIds) })
                          }
                          className="inline-flex items-center gap-1 rounded-xl border border-rose-400/40 bg-rose-950/60 px-2.5 py-1.5 text-rose-200 hover:bg-rose-900/70"
                        >
                          <Trash2 className="h-3.5 w-3.5" /> Delete Selected
                        </button>
                      </>
                    )}
                    {filteredSessions.length > 0 && selectedIds.size === 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          setConfirmState({
                            kind: 'bulk',
                            ids: filteredSessions.map((s) => s.id),
                          })
                        }
                        className="inline-flex items-center gap-1 rounded-xl border border-rose-400/35 px-2.5 py-1.5 text-rose-200 hover:bg-rose-950/60"
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Delete Filtered
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Sessions table */}
              {paginatedSessions.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-gold-400/25 py-12 text-center text-xs text-cream-300/65">
                  No visitor sessions match your current filters yet.
                </div>
              ) : (
                <div className="overflow-x-auto rounded-2xl border border-gold-400/25 bg-burgundy-900/75">
                  <table className="w-full min-w-[960px] text-left text-xs">
                    <thead>
                      <tr className="border-b border-gold-400/20 text-[10px] uppercase tracking-wider text-gold-200/80">
                        <th className="p-3">
                          <input
                            type="checkbox"
                            checked={
                              paginatedSessions.length > 0 &&
                              paginatedSessions.every((s) => selectedIds.has(s.id))
                            }
                            onChange={toggleSelectAllVisible}
                            className="accent-gold-400"
                          />
                        </th>
                        <th className="p-3">Session ID</th>
                        <th className="p-3">Date</th>
                        <th className="p-3">Entry</th>
                        <th className="p-3">Exit</th>
                        <th className="p-3">Duration</th>
                        <th className="p-3">Device / Browser</th>
                        <th className="p-3">Frames</th>
                        <th className="p-3">Replays</th>
                        <th className="p-3">NO Clicks</th>
                        <th className="p-3">Frame 16</th>
                        <th className="p-3">Status</th>
                        <th className="p-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gold-400/10">
                      {paginatedSessions.map((s: VisitorSession) => {
                        const f16 = getFrame16Badge(s);
                        const effStatus = getEffectiveSessionStatus(s);
                        return (
                          <tr
                            key={s.id}
                            className="cursor-pointer transition hover:bg-burgundy-800/45"
                            onClick={() => setDetailSessionId(s.id)}
                          >
                            <td className="p-3" onClick={(e) => e.stopPropagation()}>
                              <input
                                type="checkbox"
                                checked={selectedIds.has(s.id)}
                                onChange={() => toggleSelect(s.id)}
                                className="accent-gold-400"
                              />
                            </td>
                            <td className="p-3 font-medium text-gold-200">
                              {s.session_code}
                              {s.is_returning_visitor && (
                                <span className="ml-1.5 rounded bg-burgundy-800 px-1.5 py-0.5 text-[9px] text-cream-200">
                                  Returning
                                </span>
                              )}
                            </td>
                            <td className="p-3 text-cream-200/85">{formatLocalDate(s.entry_at)}</td>
                            <td className="p-3 tabular-nums text-cream-200/80">{formatLocalTime(s.entry_at)}</td>
                            <td className="p-3 tabular-nums text-cream-300/70">{formatLocalTime(s.exit_at)}</td>
                            <td className="p-3 font-medium tabular-nums text-cream-50">
                              {formatDuration(s.duration_seconds)}
                            </td>
                            <td className="p-3 text-cream-200/80 capitalize">
                              {s.device_type} · {s.browser || '—'}
                            </td>
                            <td className="p-3 tabular-nums">{s.unique_frames_opened}/{totalFrameCount}</td>
                            <td className="p-3 tabular-nums">{s.replay_count}</td>
                            <td className="p-3 tabular-nums">
                              {(s.no_click_count || 0) > 0 ? (
                                <span className="font-semibold text-blush-200">{s.no_click_count}×</span>
                              ) : (
                                <span className="text-cream-300/45">0</span>
                              )}
                            </td>
                            <td className="p-3">
                              <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] ${badgeClass(f16.tone)}`}>
                                {s.frame16_unlocked ? <Unlock className="h-2.5 w-2.5" /> : <Lock className="h-2.5 w-2.5" />}
                                {f16.label}
                              </span>
                            </td>
                            <td className="p-3">
                              <span
                                className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                                  effStatus === 'Completed'
                                    ? 'bg-emerald-500/15 text-emerald-200'
                                    : effStatus === 'Active'
                                    ? 'bg-sky-500/15 text-sky-200'
                                    : effStatus === 'Interrupted'
                                    ? 'bg-amber-500/15 text-amber-200'
                                    : 'bg-rose-500/15 text-rose-200'
                                }`}
                              >
                                {effStatus}
                              </span>
                            </td>
                            <td className="p-3 text-right" onClick={(e) => e.stopPropagation()}>
                              <button
                                type="button"
                                onClick={() => setConfirmState({ kind: 'single', id: s.id, code: s.session_code })}
                                aria-label="Delete session"
                                className="rounded-lg p-1.5 text-cream-300/60 hover:bg-rose-950/60 hover:text-rose-200"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Pagination */}
              {totalLogsPages > 1 && (
                <div className="flex items-center justify-between text-xs text-cream-300/75">
                  <span>
                    Page {logsPage} of {totalLogsPages}
                  </span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={logsPage <= 1}
                      onClick={() => setLogsPage((p) => p - 1)}
                      className="rounded-lg border border-gold-400/25 px-3 py-1 disabled:opacity-40"
                    >
                      Previous
                    </button>
                    <button
                      type="button"
                      disabled={logsPage >= totalLogsPages}
                      onClick={() => setLogsPage((p) => p + 1)}
                      className="rounded-lg border border-gold-400/25 px-3 py-1 disabled:opacity-40"
                    >
                      Next
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ================= SECTION B: ACTIVITY TIMELINE ================= */}
          {subTab === 'timeline' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2.5 rounded-2xl border border-gold-400/25 bg-burgundy-900/70 p-4 text-xs">
                <select
                  value={timelineTypeFilter}
                  onChange={(e) => {
                    setTimelineTypeFilter(e.target.value);
                    setTimelinePage(1);
                  }}
                  className="rounded-xl border border-gold-400/25 bg-burgundy-950 px-3 py-2 text-cream-100"
                >
                  <option value="all">All event types</option>
                  {timelineEventTypes.map((et) => (
                    <option key={et} value={et}>{formatEventLabel(et)}</option>
                  ))}
                </select>
                <select
                  value={timelineSessionFilter}
                  onChange={(e) => {
                    setTimelineSessionFilter(e.target.value);
                    setTimelinePage(1);
                  }}
                  className="rounded-xl border border-gold-400/25 bg-burgundy-950 px-3 py-2 text-cream-100"
                >
                  <option value="all">All sessions</option>
                  {dateFilteredSessions.map((s) => (
                    <option key={s.id} value={s.id}>{s.session_code} ({formatLocalDate(s.entry_at)})</option>
                  ))}
                </select>
                <span className="ml-auto text-cream-300/65">{filteredTimeline.length} event(s)</span>
              </div>

              {paginatedTimeline.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-gold-400/25 py-12 text-center text-xs text-cream-300/65">
                  No activity events recorded yet.
                </div>
              ) : (
                <div className="space-y-2">
                  {paginatedTimeline.map((ev) => (
                    <div
                      key={ev.id}
                      onClick={() => setDetailSessionId(ev.session_id)}
                      className="flex cursor-pointer items-start gap-3 rounded-xl border border-gold-400/15 bg-burgundy-900/65 px-4 py-3 text-xs transition hover:border-gold-300/45"
                    >
                      <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-gold-300" />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-medium text-cream-50">
                            {formatEventLabel(ev.event_type)}
                            {ev.frame_number ? ` · Frame #${ev.frame_number}` : ''}
                            {ev.frame_title && ev.frame_number ? ` (${ev.frame_title})` : ''}
                          </span>
                          <span className="tabular-nums text-[11px] text-cream-300/60">
                            {formatLocalDateTime(ev.occurred_at)}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-cream-300/60">
                          Session: <span className="text-gold-200/85">{sessionCodeMap.get(ev.session_id) || '—'}</span>
                          {ev.scene_id ? ` · Scene: ${ev.scene_id}` : ''}
                          {ev.duration_seconds !== null ? ` · ${formatDuration(ev.duration_seconds)}` : ''}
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

              {totalTimelinePages > 1 && (
                <div className="flex items-center justify-between text-xs text-cream-300/75">
                  <span>Page {timelinePage} of {totalTimelinePages}</span>
                  <div className="flex gap-2">
                    <button type="button" disabled={timelinePage <= 1} onClick={() => setTimelinePage((p) => p - 1)} className="rounded-lg border border-gold-400/25 px-3 py-1 disabled:opacity-40">Previous</button>
                    <button type="button" disabled={timelinePage >= totalTimelinePages} onClick={() => setTimelinePage((p) => p + 1)} className="rounded-lg border border-gold-400/25 px-3 py-1 disabled:opacity-40">Next</button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ================= SECTION C: FRAME ANALYTICS ================= */}
          {subTab === 'frames' && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <div className="rounded-2xl border border-gold-400/25 bg-burgundy-900/75 p-4">
                  <p className="text-[10px] uppercase tracking-wider text-cream-300/65">Most Opened</p>
                  <p className="mt-1 font-display text-2xl text-gold-200">
                    {frameHighlights.mostOpened ? `#${frameHighlights.mostOpened.frameNumber}` : '—'}
                  </p>
                  <p className="text-[11px] text-cream-300/60">
                    {frameHighlights.mostOpened ? `${frameHighlights.mostOpened.totalOpenings} opens` : 'No opens yet'}
                  </p>
                </div>
                <div className="rounded-2xl border border-gold-400/25 bg-burgundy-900/75 p-4">
                  <p className="text-[10px] uppercase tracking-wider text-cream-300/65">Most Revisited</p>
                  <p className="mt-1 font-display text-2xl text-gold-200">
                    {frameHighlights.mostRevisited ? `#${frameHighlights.mostRevisited.frameNumber}` : '—'}
                  </p>
                  <p className="text-[11px] text-cream-300/60">
                    {frameHighlights.mostRevisited ? `${frameHighlights.mostRevisited.totalRevisits} revisits` : 'No revisits yet'}
                  </p>
                </div>
                <div className="rounded-2xl border border-gold-400/25 bg-burgundy-900/75 p-4">
                  <p className="text-[10px] uppercase tracking-wider text-cream-300/65">Longest Viewed</p>
                  <p className="mt-1 font-display text-2xl text-gold-200">
                    {frameHighlights.longestViewed ? `#${frameHighlights.longestViewed.frameNumber}` : '—'}
                  </p>
                  <p className="text-[11px] text-cream-300/60">
                    {frameHighlights.longestViewed ? formatDuration(frameHighlights.longestViewed.totalSeconds) : '—'}
                  </p>
                </div>
                <div className="rounded-2xl border border-gold-400/25 bg-burgundy-900/75 p-4">
                  <p className="text-[10px] uppercase tracking-wider text-cream-300/65">Never Visited / Rate</p>
                  <p className="mt-1 font-display text-2xl text-gold-200">
                    {frameHighlights.neverVisited.length} · {frameHighlights.avgCompRate}%
                  </p>
                  <p className="text-[11px] text-cream-300/60">
                    {frameHighlights.totalUniqueOpenings}/{totalFrameCount} frames opened
                  </p>
                </div>
              </div>

              <div className="overflow-x-auto rounded-2xl border border-gold-400/25 bg-burgundy-900/75">
                <table className="w-full min-w-[780px] text-left text-xs">
                  <thead>
                    <tr className="border-b border-gold-400/20 text-[10px] uppercase tracking-wider text-gold-200/80">
                      <th className="p-3">Frame</th>
                      <th className="p-3">Openings</th>
                      <th className="p-3">Unique Visits</th>
                      <th className="p-3">Revisits</th>
                      <th className="p-3">Total Time</th>
                      <th className="p-3">Avg Time</th>
                      <th className="p-3">Longest</th>
                      <th className="p-3">Skipped</th>
                      <th className="p-3">Completion</th>
                      <th className="p-3">First Opened</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gold-400/10">
                    {frameAggs.map((f) => (
                      <tr key={f.frameNumber} className="hover:bg-burgundy-800/40">
                        <td className="p-3 font-medium text-cream-100">
                          #{f.frameNumber} {f.isLockedFrame ? '🔒' : ''}{' '}
                          <span className="text-cream-300/65">{f.frameTitle !== `Memory #${f.frameNumber}` ? `· ${f.frameTitle}` : ''}</span>
                        </td>
                        <td className="p-3 tabular-nums">{f.totalOpenings}</td>
                        <td className="p-3 tabular-nums">{f.uniqueVisits}</td>
                        <td className="p-3 tabular-nums">{f.totalRevisits}</td>
                        <td className="p-3 tabular-nums">{formatDuration(f.totalSeconds)}</td>
                        <td className="p-3 tabular-nums">{formatDuration(f.avgSeconds)}</td>
                        <td className="p-3 tabular-nums">{formatDuration(f.longestSeconds)}</td>
                        <td className="p-3 tabular-nums">{f.skippedCount}</td>
                        <td className="p-3 tabular-nums">{f.completionRate}%</td>
                        <td className="p-3 text-cream-300/70">{formatLocalDate(f.firstOpenedAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ================= EXPANSION ANALYTICS SUBSECTIONS ================= */}
          {subTab === 'letter' && (
            <LetterAnalyticsPanel
              sessions={dateFilteredSessions}
              onOpenSession={(id) => setDetailSessionId(id)}
            />
          )}
          {subTab === 'cinema' && <CinemaAnalyticsPanel sessions={dateFilteredSessions} />}
          {subTab === 'conversations' && (
            <ConversationAnalyticsPanel sessions={dateFilteredSessions} />
          )}
          {subTab === 'train' && <TrainAnalyticsPanel sessions={dateFilteredSessions} />}
          {subTab === 'audit' && <AdminAuditLogPanel />}

          {/* ================= SECTION D: FRAME 16 SECURITY ================= */}
          {subTab === 'security' && (
            <div className="space-y-5">
              <div className="rounded-2xl border border-gold-400/35 bg-burgundy-900/75 px-4 py-3 text-xs text-cream-200/85">
                <strong className="text-gold-200">Security Guarantee:</strong> Frame {lockedFrameNumber} password verification happens securely without ever recording or storing any raw PIN/password inputs. Only timestamps and Correct / Incorrect statuses are logged.
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                {[
                  { label: 'Opened', val: securityStats.opened, tone: 'text-cream-50' },
                  { label: '1st Try Unlock', val: securityStats.unlockedFirst, tone: 'text-emerald-300' },
                  { label: 'Multi-Try Unlock', val: securityStats.unlockedMulti, tone: 'text-gold-200' },
                  { label: 'Never Unlocked', val: securityStats.attemptedFailed + securityStats.openedNotAttempted, tone: 'text-rose-300' },
                  { label: 'Total Attempts', val: `${securityStats.totalAttempts} (${securityStats.wrongAttempts} wrong)`, tone: 'text-cream-100' },
                ].map((c) => (
                  <div key={c.label} className="rounded-2xl border border-gold-400/20 bg-burgundy-900/75 p-4">
                    <p className="text-[10px] uppercase tracking-wider text-cream-300/65">{c.label}</p>
                    <p className={`mt-1 font-display text-2xl font-semibold tabular-nums ${c.tone}`}>{c.val}</p>
                  </div>
                ))}
              </div>

              <div className="rounded-2xl border border-gold-400/25 bg-burgundy-900/70 p-5">
                <h4 className="mb-3 font-display text-xl text-gold-200">Password Attempt History</h4>
                {datePinAttempts.length === 0 ? (
                  <p className="py-6 text-center text-xs text-cream-300/60">
                    No Frame {lockedFrameNumber} password attempts recorded yet.
                  </p>
                ) : (
                  <div className="space-y-2 text-xs">
                    {datePinAttempts.map((pa) => (
                      <div
                        key={pa.id}
                        onClick={() => setDetailSessionId(pa.session_id)}
                        className="flex cursor-pointer flex-wrap items-center justify-between gap-2 rounded-xl border border-gold-400/15 bg-burgundy-950/65 px-4 py-2.5 hover:border-gold-300/45"
                      >
                        <div className="flex items-center gap-2.5">
                          {pa.is_correct ? (
                            <CheckCircle2 className="h-4 w-4 text-emerald-300" />
                          ) : (
                            <XCircle className="h-4 w-4 text-rose-300" />
                          )}
                          <span className="font-medium text-cream-100">
                            Attempt {pa.attempt_number} – {formatLocalTime(pa.attempted_at)} –{' '}
                            <span className={pa.is_correct ? 'text-emerald-300' : 'text-rose-300'}>
                              {pa.is_correct ? 'Correct' : 'Incorrect'}
                            </span>
                          </span>
                        </div>
                        <span className="text-[11px] text-cream-300/65">
                          {sessionCodeMap.get(pa.session_id) || '—'} · {formatLocalDate(pa.attempted_at)}
                          {pa.elapsed_since_previous_seconds !== null
                            ? ` · +${formatDuration(pa.elapsed_since_previous_seconds)} after prev`
                            : ''}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ================= SECTION E: REPLAY ANALYTICS ================= */}
          {subTab === 'replays' && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-2xl border border-gold-400/20 bg-burgundy-900/75 p-4">
                  <p className="text-[10px] uppercase tracking-wider text-cream-300/65">Total Replays</p>
                  <p className="mt-1 font-display text-3xl text-gold-200">{kpis.totalReplays}</p>
                </div>
                <div className="rounded-2xl border border-gold-400/20 bg-burgundy-900/75 p-4">
                  <p className="text-[10px] uppercase tracking-wider text-cream-300/65">Sessions Replayed</p>
                  <p className="mt-1 font-display text-3xl text-cream-50">
                    {dateFilteredSessions.filter((s) => s.replay_count > 0).length}
                  </p>
                </div>
                <div className="rounded-2xl border border-gold-400/20 bg-burgundy-900/75 p-4">
                  <p className="text-[10px] uppercase tracking-wider text-cream-300/65">Avg Replays / Visitor</p>
                  <p className="mt-1 font-display text-3xl text-cream-50">
                    {kpis.uniqueVisitors > 0 ? (kpis.totalReplays / kpis.uniqueVisitors).toFixed(2) : '0.00'}
                  </p>
                </div>
                <div className="rounded-2xl border border-gold-400/20 bg-burgundy-900/75 p-4">
                  <p className="text-[10px] uppercase tracking-wider text-cream-300/65">Section Replays</p>
                  <p className="mt-1 font-display text-3xl text-cream-50">
                    {dateReplays.filter((r) => r.replay_type === 'section').length}
                  </p>
                </div>
              </div>

              <div className="rounded-2xl border border-gold-400/25 bg-burgundy-900/70 p-5">
                <h4 className="mb-3 font-display text-xl text-gold-200">Play &amp; Replay History by Session</h4>
                {dateFilteredSessions.length === 0 ? (
                  <p className="py-6 text-center text-xs text-cream-300/60">No sessions recorded yet.</p>
                ) : (
                  <div className="space-y-3">
                    {dateFilteredSessions.map((s) => {
                      const reps = dateReplays
                        .filter((r) => r.session_id === s.id)
                        .sort((a, b) => a.replay_number - b.replay_number);
                      return (
                        <div
                          key={s.id}
                          onClick={() => setDetailSessionId(s.id)}
                          className="cursor-pointer rounded-xl border border-gold-400/15 bg-burgundy-950/60 p-3.5 text-xs hover:border-gold-300/45"
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-semibold text-gold-200">
                              {s.session_code} · {formatLocalDate(s.entry_at)}
                            </span>
                            <span className="text-cream-300/70">{s.replay_count} full replay(s)</span>
                          </div>
                          <div className="mt-2 flex flex-wrap gap-2">
                            {reps.map((r) => (
                              <span
                                key={r.id}
                                className="rounded-lg border border-gold-400/20 bg-burgundy-900 px-2.5 py-1 text-[11px] tabular-nums text-cream-100"
                              >
                                {r.replay_type === 'section'
                                  ? `${r.section_name}`
                                  : r.replay_number === 0
                                  ? 'First play'
                                  : `Replay #${r.replay_number}`}
                                : <strong className="text-gold-200">{formatDuration(r.duration_seconds)}</strong>
                              </span>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ================= SECTION F: VISITOR JOURNEY ================= */}
          {subTab === 'journey' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-gold-400/25 bg-burgundy-900/70 p-4 text-xs">
                <span className="text-cream-300/75">Select session:</span>
                <select
                  value={journeySessionId}
                  onChange={(e) => setJourneySessionId(e.target.value)}
                  className="rounded-xl border border-gold-400/25 bg-burgundy-950 px-3 py-2 text-cream-100"
                >
                  {dateFilteredSessions.length === 0 && <option value="">No sessions</option>}
                  {dateFilteredSessions.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.session_code} · {formatLocalDateTime(s.entry_at)} ({s.unique_frames_opened} frames)
                    </option>
                  ))}
                </select>
              </div>
              {(() => {
                const chosen =
                  dateFilteredSessions.find((s) => s.id === journeySessionId) ||
                  dateFilteredSessions[0];
                if (!chosen) {
                  return (
                    <div className="rounded-2xl border border-dashed border-gold-400/25 py-12 text-center text-xs text-cream-300/65">
                      No visitor journeys recorded yet.
                    </div>
                  );
                }
                const sFrames = dateFrames.filter((f) => f.session_id === chosen.id);
                return (
                  <div className="rounded-2xl border border-gold-400/25 bg-burgundy-900/70 p-5">
                    <JourneyMap
                      session={chosen}
                      frames={sFrames}
                      totalFrameCount={totalFrameCount}
                    />
                  </div>
                );
              })()}
            </div>
          )}
        </>
      )}

      {/* Confirmation dialog for deletions */}
      <ConfirmDialog
        open={Boolean(confirmState)}
        title={
          confirmState?.kind === 'all'
            ? 'Permanently delete ALL visitor logs?'
            : confirmState?.kind === 'bulk'
            ? `Delete ${confirmState.ids.length} session(s)?`
            : `Delete session ${confirmState?.code || ''}?`
        }
        message={
          confirmState?.kind === 'all'
            ? 'WARNING: This action is irreversible and permanently erases every visitor profile, session, timeline event, frame interaction, replay record, and Frame 16 attempt history.'
            : 'This permanently deletes the selected session record(s) along with all associated timeline events, frame interactions, replays, and Frame 16 attempt history.'
        }
        confirmLabel={confirmState?.kind === 'all' ? 'Yes, Delete Everything' : 'Delete Permanently'}
        danger
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setConfirmState(null)}
      />
    </div>
  );
};
