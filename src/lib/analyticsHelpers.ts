import type {
  DeviceType,
  FrameAggregateStat,
  VisitorEvent,
  VisitorFrameInteraction,
  VisitorPinAttempt,
  VisitorReplay,
  VisitorSession,
} from '../types/analytics';

export interface ParsedDeviceInfo {
  device_type: DeviceType;
  device_model: string | null;
  os: string;
  browser: string;
  browser_version: string | null;
  screen_resolution: string;
  viewport_size: string;
  timezone: string;
}

export function detectDeviceInfo(): ParsedDeviceInfo {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const nav = typeof navigator !== 'undefined'
    ? (navigator as Navigator & { userAgentData?: { model?: string; mobile?: boolean; platform?: string } })
    : undefined;

  // Device type
  const isTablet = /iPad|Tablet|PlayBook|Silk|(Android(?!.*Mobile))/i.test(ua);
  const isMobile =
    !isTablet &&
    (/iPhone|iPod|Android.*Mobile|Windows Phone|BlackBerry|IEMobile|Opera Mini/i.test(ua) ||
      Boolean(nav?.userAgentData?.mobile));
  const device_type: DeviceType = isTablet ? 'tablet' : isMobile ? 'mobile' : 'desktop';

  // OS detection
  let os = 'Unknown OS';
  if (/Windows NT 10\.0/i.test(ua)) os = 'Windows 10/11';
  else if (/Windows NT 6\.3/i.test(ua)) os = 'Windows 8.1';
  else if (/Windows NT/i.test(ua)) os = 'Windows';
  else if (/iPhone|iPad|iPod/i.test(ua)) {
    const m = ua.match(/OS (\d+[_\d]*)/i);
    os = m ? `iOS ${m[1].replace(/_/g, '.')}` : 'iOS';
  } else if (/Android/i.test(ua)) {
    const m = ua.match(/Android (\d+(?:\.\d+)?)/i);
    os = m ? `Android ${m[1]}` : 'Android';
  } else if (/Mac OS X/i.test(ua)) {
    const m = ua.match(/Mac OS X (\d+[_\d]*)/i);
    os = m ? `macOS ${m[1].replace(/_/g, '.')}` : 'macOS';
  } else if (/CrOS/i.test(ua)) os = 'ChromeOS';
  else if (/Linux/i.test(ua)) os = 'Linux';

  // Browser + version
  let browser = 'Unknown';
  let browser_version: string | null = null;
  const patterns: [string, RegExp][] = [
    ['Edge', /Edg(?:A|iOS)?\/([\d.]+)/i],
    ['Samsung Internet', /SamsungBrowser\/([\d.]+)/i],
    ['Opera', /(?:OPR|Opera)\/([\d.]+)/i],
    ['Firefox', /(?:Firefox|FxiOS)\/([\d.]+)/i],
    ['Chrome', /(?:Chrome|CriOS)\/([\d.]+)/i],
    ['Safari', /Version\/([\d.]+).*Safari/i],
  ];
  for (const [name, rx] of patterns) {
    const m = ua.match(rx);
    if (m) {
      browser = name;
      browser_version = m[1].split('.').slice(0, 2).join('.');
      break;
    }
  }

  // Ordinary browser device model hint (when available)
  let device_model: string | null = nav?.userAgentData?.model || null;
  if (!device_model) {
    if (/iPhone/i.test(ua)) device_model = 'Apple iPhone';
    else if (/iPad/i.test(ua)) device_model = 'Apple iPad';
    else if (/Android/i.test(ua)) {
      const m = ua.match(/;\s*([^;)]+?)\s+Build\//i);
      if (m && m[1]) device_model = m[1].trim();
    } else if (/Macintosh/i.test(ua)) device_model = 'Apple Mac';
  }

  const screen_resolution =
    typeof window !== 'undefined' ? `${window.screen.width}×${window.screen.height}` : '';
  const viewport_size =
    typeof window !== 'undefined' ? `${window.innerWidth}×${window.innerHeight}` : '';
  let timezone = 'UTC';
  try {
    timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    // ignore
  }

  return {
    device_type,
    device_model,
    os,
    browser,
    browser_version,
    screen_resolution,
    viewport_size,
    timezone,
  };
}

export function formatDuration(seconds: number | null | undefined): string {
  const s = Math.max(0, Math.round(seconds || 0));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  const remS = s % 60;
  if (m < 60) return remS > 0 ? `${m}m ${remS}s` : `${m}m`;
  const h = Math.floor(m / 60);
  const remM = m % 60;
  return `${h}h ${remM}m`;
}

export function formatLocalDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

export function formatLocalTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit', second: '2-digit' });
}

export function formatLocalDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  return `${formatLocalDate(iso)} · ${formatLocalTime(iso)}`;
}

export function getEffectiveSessionStatus(session: VisitorSession): VisitorSession['status'] {
  if (session.experience_completed) return 'Completed';
  if (session.status === 'Abandoned' || session.status === 'Interrupted') return session.status;
  // Treat Active sessions with no heartbeat for >2 minutes as Interrupted/Abandoned
  const lastMs = new Date(session.last_heartbeat_at || session.entry_at).getTime();
  const staleSec = (Date.now() - lastMs) / 1000;
  if (staleSec > 180) {
    return session.experience_started ? 'Abandoned' : 'Interrupted';
  }
  return 'Active';
}

export function getFrame16Badge(session: VisitorSession): {
  label: string;
  tone: 'emerald' | 'gold' | 'amber' | 'rose' | 'muted';
} {
  if (session.frame16_unlocked && session.frame16_first_try_success) {
    return { label: 'Unlocked (1st try)', tone: 'emerald' };
  }
  if (session.frame16_unlocked) {
    return {
      label: `Unlocked (${session.frame16_attempt_count} tries)`,
      tone: 'gold',
    };
  }
  if (session.frame16_attempted) {
    return {
      label: `Failed (${session.frame16_wrong_count} wrong)`,
      tone: 'rose',
    };
  }
  if (session.frame16_opened) {
    return { label: 'Opened, not unlocked', tone: 'amber' };
  }
  return { label: 'Not opened', tone: 'muted' };
}

export function formatEventLabel(eventType: string): string {
  const map: Record<string, string> = {
    website_entered: 'Website entered',
    experience_started: 'Experience started',
    scene_entered: 'Scene entered',
    frame_opened: 'Frame opened',
    frame_closed: 'Frame closed',
    frame_revisited: 'Frame revisited',
    frame_skipped: 'Frame skipped',
    experience_replayed: 'Experience replayed',
    section_replayed: 'Section replayed',
    password_prompt_opened: 'Password prompt opened',
    password_attempt_submitted: 'Password attempt submitted',
    password_incorrect: 'Password incorrect',
    password_correct: 'Password correct',
    frame16_unlocked: 'Frame 16 unlocked',
    music_played: 'Music played',
    music_paused: 'Music paused',
    music_resumed: 'Music resumed',
    volume_changed: 'Volume changed',
    fullscreen_enabled: 'Fullscreen enabled',
    fullscreen_disabled: 'Fullscreen disabled',
    browser_refreshed: 'Browser refreshed',
    nav_forward: 'Navigated forward',
    nav_backward: 'Navigated backward',
    no_button_clicked: 'NO button clicked',
    experience_completed: 'Experience completed',
    visitor_idle: 'Visitor went idle',
    visitor_resumed: 'Visitor resumed',
    visitor_left: 'Visitor left website',
  };
  return map[eventType] || eventType.replace(/_/g, ' ');
}

export function computeFrameAggregates(
  interactions: VisitorFrameInteraction[],
  totalFrameCount: number,
  lockedFrameNumber: number
): FrameAggregateStat[] {
  const map = new Map<number, FrameAggregateStat>();

  // Seed every actual frame in the gallery dynamically (no hardcoding except locked Frame marker)
  for (let n = 1; n <= totalFrameCount; n++) {
    map.set(n, {
      frameNumber: n,
      frameTitle: n === lockedFrameNumber ? `Memory #${n} (Locked Secret)` : `Memory #${n}`,
      isLockedFrame: n === lockedFrameNumber,
      totalOpenings: 0,
      uniqueVisits: 0,
      totalSeconds: 0,
      avgSeconds: 0,
      longestSeconds: 0,
      totalRevisits: 0,
      skippedCount: 0,
      returnedCount: 0,
      completionRate: 0,
      firstOpenedAt: null,
      lastOpenedAt: null,
    });
  }

  const completedMap = new Map<number, number>();
  const rowCountMap = new Map<number, number>();

  for (const row of interactions) {
    let agg = map.get(row.frame_number);
    if (!agg) {
      agg = {
        frameNumber: row.frame_number,
        frameTitle: row.frame_title || `Memory #${row.frame_number}`,
        isLockedFrame: row.is_locked_frame || row.frame_number === lockedFrameNumber,
        totalOpenings: 0,
        uniqueVisits: 0,
        totalSeconds: 0,
        avgSeconds: 0,
        longestSeconds: 0,
        totalRevisits: 0,
        skippedCount: 0,
        returnedCount: 0,
        completionRate: 0,
        firstOpenedAt: null,
        lastOpenedAt: null,
      };
      map.set(row.frame_number, agg);
    }
    if (row.frame_title && !agg.frameTitle.includes(row.frame_title) && row.open_count > 0) {
      agg.frameTitle = row.frame_title;
    }
    agg.isLockedFrame = agg.isLockedFrame || row.is_locked_frame;
    agg.totalOpenings += row.open_count;
    if (row.open_count > 0) agg.uniqueVisits += 1;
    agg.totalSeconds += row.total_seconds;
    if (row.longest_seconds > agg.longestSeconds) agg.longestSeconds = row.longest_seconds;
    agg.totalRevisits += row.revisit_count;
    if (row.skipped && row.open_count === 0) agg.skippedCount += 1;
    if (row.returned) agg.returnedCount += 1;
    rowCountMap.set(row.frame_number, (rowCountMap.get(row.frame_number) || 0) + 1);
    if (row.completed_interaction) {
      completedMap.set(row.frame_number, (completedMap.get(row.frame_number) || 0) + 1);
    }
    if (row.first_opened_at && (!agg.firstOpenedAt || row.first_opened_at < agg.firstOpenedAt)) {
      agg.firstOpenedAt = row.first_opened_at;
    }
    if (row.last_opened_at && (!agg.lastOpenedAt || row.last_opened_at > agg.lastOpenedAt)) {
      agg.lastOpenedAt = row.last_opened_at;
    }
  }

  for (const [fn, agg] of map) {
    agg.avgSeconds = agg.totalOpenings > 0 ? Math.round(agg.totalSeconds / agg.totalOpenings) : 0;
    const denom = agg.uniqueVisits || rowCountMap.get(fn) || 0;
    const comp = completedMap.get(fn) || 0;
    agg.completionRate = denom > 0 ? Math.round((comp / denom) * 100) : 0;
  }

  return Array.from(map.values()).sort((a, b) => a.frameNumber - b.frameNumber);
}

function csvCell(val: unknown): string {
  const s = val === null || val === undefined ? '' : String(val);
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function exportSessionsToCsv(sessions: VisitorSession[], filename = 'mila-visitor-logs.csv') {
  const headers = [
    'Session ID',
    'Visitor ID',
    'Returning',
    'Status',
    'Entry (UTC)',
    'Exit (UTC)',
    'Duration (s)',
    'Active (s)',
    'Idle (s)',
    'Device',
    'Model',
    'OS',
    'Browser',
    'Screen',
    'Viewport',
    'Timezone',
    'Refreshes',
    'Replays',
    'Frame Openings',
    'Unique Frames',
    'NO Clicks',
    'Letter Active (s)',
    'Letter Progress (%)',
    'Letter Replays',
    'Cinema Completed',
    'Cinema Movie (s)',
    'Cinema Replays',
    'Conversation Completed',
    'Conversation (s)',
    'Collections Opened',
    'Train Unlocked',
    'Train Completed',
    'Frame 16 Opened',
    'Frame 16 Attempts',
    'Frame 16 Wrong',
    'Frame 16 Unlocked',
    'Frame 16 1st Try',
    'Frame 16 View (s)',
    'Music Played',
    'Fullscreen Used',
    'Completed',
    'Reached Scene',
  ];
  const rows = sessions.map((s) =>
    [
      s.session_code,
      s.visitor_id,
      s.is_returning_visitor ? 'Yes' : 'No',
      getEffectiveSessionStatus(s),
      s.entry_at,
      s.exit_at || '',
      s.duration_seconds,
      s.active_seconds,
      s.idle_seconds,
      s.device_type,
      s.device_model || '',
      s.os || '',
      `${s.browser || ''} ${s.browser_version || ''}`.trim(),
      s.screen_resolution || '',
      s.viewport_size || '',
      s.timezone || '',
      s.refresh_count,
      s.replay_count,
      s.total_frame_openings,
      s.unique_frames_opened,
      s.no_click_count || 0,
      s.letter_active_seconds || 0,
      s.letter_max_progress || 0,
      s.letter_replay_count || 0,
      s.cinema_completed ? 'Yes' : 'No',
      s.cinema_movie_seconds || 0,
      s.cinema_replay_count || 0,
      s.conversation_completed ? 'Yes' : 'No',
      s.conversation_seconds || 0,
      s.conversation_collections_opened || 0,
      s.final_room_unlocked ? 'Yes' : 'No',
      s.train_completed ? 'Yes' : 'No',
      s.frame16_opened ? 'Yes' : 'No',
      s.frame16_attempt_count,
      s.frame16_wrong_count,
      s.frame16_unlocked ? 'Yes' : 'No',
      s.frame16_first_try_success ? 'Yes' : 'No',
      s.frame16_view_seconds,
      s.music_played ? 'Yes' : 'No',
      s.fullscreen_used ? 'Yes' : 'No',
      s.experience_completed ? 'Yes' : 'No',
      s.reached_scene,
    ]
      .map(csvCell)
      .join(',')
  );
  triggerDownload([headers.join(','), ...rows].join('\r\n'), filename, 'text/csv;charset=utf-8;');
}

export function exportJsonBundle(
  data: {
    sessions: VisitorSession[];
    events?: VisitorEvent[];
    replays?: VisitorReplay[];
    frames?: VisitorFrameInteraction[];
    pinAttempts?: VisitorPinAttempt[];
  },
  filename = 'mila-visitor-logs.json'
) {
  triggerDownload(JSON.stringify(data, null, 2), filename, 'application/json;charset=utf-8;');
}

function triggerDownload(content: string, filename: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
