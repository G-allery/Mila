// Non-blocking, privacy-conscious Visitor Activity Tracker for Mark & Milly 2027
// - Single session per tab visit (survives page refreshes via sessionStorage!)
// - Persistent anonymous visitor UUID across sessions (localStorage) for returning visitors
// - Heartbeat every 15s + visibilitychange + pagehide/beforeunload keepalive flush
// - Offline retry queue persisted to localStorage (never blocks animations or UI!)
// - SECURITY: NEVER captures, stores, or transmits passwords or raw PIN inputs!

import type {
  IngestBatchPayload,
  JourneyStep,
  VisitorEvent,
  VisitorEventType,
  VisitorFrameInteraction,
  VisitorPinAttempt,
  VisitorReplay,
  VisitorSession,
} from '../types/analytics';
import { detectDeviceInfo } from './analyticsHelpers';
import { ingestVisitorBatch } from './analyticsRepository';

const VISITOR_ID_KEY = 'mm_analytics_visitor_id_v1';
const SESSION_STATE_KEY = 'mm_analytics_session_state_v1';
const QUEUE_KEY = 'mm_analytics_pending_queue_v1';
const IDLE_THRESHOLD_MS = 45_000;
const HEARTBEAT_INTERVAL_MS = 15_000;
const FLUSH_DEBOUNCE_MS = 1_200;

const newUuid = (): string =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
        const r = (Math.random() * 16) | 0;
        return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
      });

function makeSessionCode(id: string): string {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const d = String(now.getUTCDate()).padStart(2, '0');
  return `S-${y}${m}${d}-${id.replace(/-/g, '').slice(0, 5).toUpperCase()}`;
}

interface PersistedTabState {
  session: VisitorSession;
  frames: Record<number, Omit<VisitorFrameInteraction, 'id' | 'session_id'>>;
  replays: Omit<VisitorReplay, 'id' | 'session_id'>[];
  pinAttempts: Omit<VisitorPinAttempt, 'id' | 'session_id'>[];
  currentReplayIndex: number;
  currentReplayStartMs: number;
  visitedFrameSet: number[];
  lastSceneId: string;
  lastFrameNumber: number | null;
  lastPinAttemptMs: number | null;
  lastTabSaveMs: number;
  activeMsAcc: number;
  idleMsAcc: number;
  currentIdleStreakMs: number;
  longestIdleStreakMs: number;
}

class VisitorAnalyticsTracker {
  private initialized = false;
  private initDraftPreview = false;
  private session!: VisitorSession;
  private frames = new Map<number, Omit<VisitorFrameInteraction, 'id' | 'session_id'>>();
  private replays: Omit<VisitorReplay, 'id' | 'session_id'>[] = [];
  private pinAttempts: Omit<VisitorPinAttempt, 'id' | 'session_id'>[] = [];
  private pendingEvents: Omit<VisitorEvent, 'id' | 'session_id'>[] = [];
  private visitedFrameSet = new Set<number>();

  private currentReplayIndex = 0;
  private currentReplayStartMs = Date.now();
  private currentOpenFrame: { frameNumber: number; frameTitle: string; openedAtMs: number; isLocked: boolean } | null = null;
  private lastSceneId = 'opening';
  private lastFrameNumber: number | null = null;
  private lastPinAttemptMs: number | null = null;
  private musicCurrentlyPlaying = false;
  private isIdle = false;
  private lastUserActivityMs = Date.now();
  private lastTickMs = Date.now();
  private activeMsAcc = 0;
  private idleMsAcc = 0;
  private currentIdleStreakMs = 0;
  private longestIdleStreakMs = 0;

  private heartbeatTimer: number | null = null;
  private tickTimer: number | null = null;
  private flushTimer: number | null = null;
  private flushing = false;
  private totalFramesKnown = 16;
  private lockedFrameNumber = 16;

  private isAdminRoute(): boolean {
    if (typeof window === 'undefined') return true;
    const p = window.location.pathname || '';
    return p.startsWith('/admin') && !p.startsWith('/admin/preview');
  }

  public init(opts: { draftPreview?: boolean; totalFrames?: number; lockedFrameNumber?: number } = {}) {
    if (typeof window === 'undefined') return;
    if (this.isAdminRoute() && !opts.draftPreview) return;
    if (opts.totalFrames) this.totalFramesKnown = Math.max(1, opts.totalFrames);
    if (opts.lockedFrameNumber) this.lockedFrameNumber = opts.lockedFrameNumber;

    if (this.initialized) return;
    this.initialized = true;
    this.initDraftPreview = Boolean(opts.draftPreview);

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    this.lastUserActivityMs = nowMs;
    this.lastTickMs = nowMs;

    // Load or create privacy-conscious persistent visitor UUID
    let visitorId = '';
    let isReturningVisitor = false;
    try {
      const existing = window.localStorage.getItem(VISITOR_ID_KEY);
      if (existing) {
        visitorId = existing;
        isReturningVisitor = true;
      } else {
        visitorId = newUuid();
        window.localStorage.setItem(VISITOR_ID_KEY, visitorId);
      }
    } catch {
      visitorId = newUuid();
    }

    // Detect page refresh vs genuinely new visit using sessionStorage!
    let restored = false;
    try {
      const rawTab = window.sessionStorage.getItem(SESSION_STATE_KEY);
      if (rawTab) {
        const parsed = JSON.parse(rawTab) as PersistedTabState;
        const tabAgeMs = nowMs - (parsed?.lastTabSaveMs || 0);
        const sameUtcDay =
          parsed?.session?.entry_at &&
          parsed.session.entry_at.slice(0, 10) === nowIso.slice(0, 10);
        // Only treat as a refresh if saved within last 30 min on the same UTC day;
        // otherwise count as a genuinely new visit session!
        if (parsed?.session?.id && tabAgeMs < 30 * 60 * 1000 && sameUtcDay) {
          this.session = parsed.session;
          this.session.was_refreshed = true;
          this.session.refresh_count = (this.session.refresh_count || 0) + 1;
          this.session.no_click_count = this.session.no_click_count || 0;
          this.session.status = this.session.experience_completed ? 'Completed' : 'Active';
          this.session.exit_at = null;
          this.session.viewport_size = `${window.innerWidth}×${window.innerHeight}`;

          this.frames = new Map(
            Object.entries(parsed.frames || {}).map(([k, v]) => [Number(k), v])
          );
          this.replays = parsed.replays || [];
          this.pinAttempts = parsed.pinAttempts || [];
          this.visitedFrameSet = new Set(parsed.visitedFrameSet || []);
          this.currentReplayIndex = parsed.currentReplayIndex || 0;
          this.currentReplayStartMs = parsed.currentReplayStartMs || nowMs;
          this.lastSceneId = parsed.lastSceneId || 'opening';
          this.lastFrameNumber = parsed.lastFrameNumber ?? null;
          this.lastPinAttemptMs = parsed.lastPinAttemptMs ?? null;
          this.activeMsAcc = parsed.activeMsAcc || 0;
          this.idleMsAcc = parsed.idleMsAcc || 0;
          this.currentIdleStreakMs = parsed.currentIdleStreakMs || 0;
          this.longestIdleStreakMs = parsed.longestIdleStreakMs || 0;
          restored = true;
        }
      }
    } catch {
      // ignore corrupted sessionStorage
    }

    if (!restored) {
      const dev = detectDeviceInfo();
      const sessionId = newUuid();
      this.session = {
        id: sessionId,
        session_code: makeSessionCode(sessionId),
        visitor_id: visitorId,
        is_returning_visitor: isReturningVisitor,
        is_draft_preview: this.initDraftPreview,
        entry_at: nowIso,
        last_heartbeat_at: nowIso,
        exit_at: null,
        experience_started_at: null,
        completed_at: null,
        duration_seconds: 0,
        active_seconds: 0,
        idle_seconds: 0,
        longest_idle_seconds: 0,
        status: 'Active',
        reached_scene: 'opening',
        abandoned_scene: null,
        experience_started: false,
        experience_completed: false,
        was_refreshed: false,
        refresh_count: 0,
        replay_count: 0,
        device_type: dev.device_type,
        device_model: dev.device_model,
        os: dev.os,
        browser: dev.browser,
        browser_version: dev.browser_version,
        screen_resolution: dev.screen_resolution,
        viewport_size: dev.viewport_size,
        timezone: dev.timezone,
        music_played: false,
        music_play_count: 0,
        music_paused_count: 0,
        music_volume_changed: false,
        music_playing_on_exit: false,
        fullscreen_used: false,
        fullscreen_enabled_count: 0,
        forward_nav_count: 0,
        backward_nav_count: 0,
        frame_skip_count: 0,
        repeated_nav_count: 0,
        total_frame_openings: 0,
        unique_frames_opened: 0,
        no_click_count: 0,
        frame16_opened: false,
        frame16_first_opened_at: null,
        frame16_attempted: false,
        frame16_attempt_count: 0,
        frame16_wrong_count: 0,
        frame16_success_count: 0,
        frame16_first_try_success: false,
        frame16_unlocked: false,
        frame16_unlocked_at: null,
        frame16_viewed_after_unlock: false,
        frame16_view_seconds: 0,
        frame16_time_to_unlock_seconds: null,
        journey_steps: [],
        created_at: nowIso,
      };
      // Seed initial "First play" replay record (replay_number = 0)
      this.replays = [
        {
          client_replay_id: `${sessionId}_rep_0`,
          replay_number: 0,
          replay_type: 'full',
          section_name: 'First play',
          started_at: nowIso,
          ended_at: null,
          duration_seconds: 0,
          gap_from_previous_seconds: null,
          frames_visited: [],
        },
      ];
      this.currentReplayIndex = 0;
      this.currentReplayStartMs = nowMs;

      this.pushEvent('website_entered', {
        scene_id: 'opening',
        metadata: {
          returning: isReturningVisitor,
          device_type: dev.device_type,
          browser: dev.browser,
          os: dev.os,
        },
      });
    } else {
      // Refresh MUST NOT count as a new visit or new replay!
      this.pushEvent('browser_refreshed', {
        scene_id: this.lastSceneId,
        metadata: { refresh_count: this.session.refresh_count },
      });
    }

    this.restoreOfflineQueue();
    this.bindLifecycleListeners();
    this.startTimers();
    this.persistTabState();
    this.scheduleFlush(250);
  }

  public setFrameConfig(totalFrames: number, lockedFrameNumber: number) {
    this.totalFramesKnown = Math.max(1, totalFrames);
    this.lockedFrameNumber = lockedFrameNumber;
  }

  private pushEvent(
    eventType: VisitorEventType,
    extra: Partial<Omit<VisitorEvent, 'id' | 'session_id' | 'client_event_id' | 'event_type' | 'occurred_at'>> = {}
  ) {
    if (!this.initialized || !this.session) return;
    const ev: Omit<VisitorEvent, 'id' | 'session_id'> = {
      client_event_id: `${this.session.id}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      event_type: eventType,
      scene_id: extra.scene_id ?? this.lastSceneId,
      frame_number: extra.frame_number ?? null,
      frame_title: extra.frame_title ?? null,
      replay_number: extra.replay_number ?? this.session.replay_count,
      duration_seconds: extra.duration_seconds ?? null,
      metadata: extra.metadata ?? {},
      occurred_at: new Date().toISOString(),
    };
    this.pendingEvents.push(ev);
    if (this.pendingEvents.length > 180) {
      this.pendingEvents = this.pendingEvents.slice(-180);
    }
  }

  private pushJourney(step: Omit<JourneyStep, 'at'>) {
    if (!this.session) return;
    this.session.journey_steps.push({ ...step, at: new Date().toISOString() });
    if (this.session.journey_steps.length > 250) {
      this.session.journey_steps = this.session.journey_steps.slice(-250);
    }
  }

  // ---------------------------------------------------------------------------
  // PUBLIC TRACKING HOOKS (Called silently from UI — zero blocking!)
  // ---------------------------------------------------------------------------
  public markExperienceStarted() {
    if (!this.initialized) return;
    this.touchActivity();
    if (!this.session.experience_started) {
      const nowIso = new Date().toISOString();
      this.session.experience_started = true;
      this.session.experience_started_at = nowIso;
      if (this.replays[0]) {
        this.replays[0].started_at = nowIso;
        this.currentReplayStartMs = Date.now();
      }
      this.pushEvent('experience_started', { scene_id: 'bouquet' });
      this.persistTabState();
      this.scheduleFlush(300);
    }
  }

  public trackSceneChange(sceneId: string) {
    if (!this.initialized || !sceneId) return;
    if (sceneId === this.lastSceneId) return;

    // Close any lingering frame dwell if leaving gallery
    if (this.lastSceneId === 'gallery' && sceneId !== 'gallery') {
      this.closeActiveFrame();
      this.markUnvisitedFramesSkipped();
    }

    const prevScene = this.lastSceneId;
    this.lastSceneId = sceneId;
    this.session.reached_scene = sceneId;

    if (sceneId !== 'opening') {
      this.pushEvent('scene_entered', {
        scene_id: sceneId,
        metadata: { from: prevScene },
      });
    }

    // Track reaching the finale as experience completion
    if (sceneId === 'final' && !this.session.experience_completed) {
      this.markExperienceCompleted();
    }

    this.persistTabState();
    this.scheduleFlush(500);
  }

  public markExperienceCompleted() {
    if (!this.initialized) return;
    if (!this.session.experience_completed) {
      this.session.experience_completed = true;
      this.session.completed_at = new Date().toISOString();
      this.session.status = 'Completed';
      this.session.abandoned_scene = null;
      this.closeActiveReplayDuration();
      this.pushEvent('experience_completed', {
        scene_id: this.lastSceneId,
        duration_seconds: this.session.duration_seconds,
      });
      this.persistTabState();
      this.scheduleFlush(300);
    }
  }

  public trackFullReplay() {
    if (!this.initialized) return;
    this.touchActivity();
    this.closeActiveFrame();

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const prevRep = this.replays[this.currentReplayIndex];
    let gapSec = 0;
    if (prevRep) {
      const prevEndMs = prevRep.ended_at ? new Date(prevRep.ended_at).getTime() : nowMs;
      prevRep.ended_at = new Date(prevEndMs).toISOString();
      prevRep.duration_seconds = Math.max(
        prevRep.duration_seconds,
        Math.round((prevEndMs - this.currentReplayStartMs) / 1000)
      );
      gapSec = Math.max(0, Math.round((nowMs - prevEndMs) / 1000));
    }

    this.session.replay_count += 1;
    const repNum = this.session.replay_count;
    this.replays.push({
      client_replay_id: `${this.session.id}_rep_${repNum}_${nowMs}`,
      replay_number: repNum,
      replay_type: 'full',
      section_name: `Replay #${repNum}`,
      started_at: nowIso,
      ended_at: null,
      duration_seconds: 0,
      gap_from_previous_seconds: gapSec,
      frames_visited: [],
    });
    this.currentReplayIndex = this.replays.length - 1;
    this.currentReplayStartMs = nowMs;
    this.lastFrameNumber = null;

    this.pushJourney({ kind: 'replay', replayNumber: repNum, label: `Replay #${repNum}` });
    this.pushEvent('experience_replayed', {
      scene_id: 'opening',
      replay_number: repNum,
      metadata: { gap_seconds: gapSec, replay_type: 'full' },
    });
    this.persistTabState();
    this.scheduleFlush(300);
  }

  public trackSectionReplay(sectionName: string) {
    if (!this.initialized) return;
    this.touchActivity();
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    this.replays.push({
      client_replay_id: `${this.session.id}_sec_${nowMs}_${Math.random().toString(36).slice(2, 6)}`,
      replay_number: this.session.replay_count,
      replay_type: 'section',
      section_name: sectionName,
      started_at: nowIso,
      ended_at: nowIso,
      duration_seconds: 0,
      gap_from_previous_seconds: null,
      frames_visited: [],
    });
    this.pushEvent('section_replayed', {
      scene_id: this.lastSceneId,
      metadata: { section: sectionName },
    });
    this.persistTabState();
    this.scheduleFlush(600);
  }

  public trackFrameOpen(frameNumber: number, frameTitle: string, isLocked: boolean) {
    if (!this.initialized) return;
    this.touchActivity();
    if (this.currentOpenFrame && this.currentOpenFrame.frameNumber === frameNumber) return;
    if (this.currentOpenFrame) this.closeActiveFrame();

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const isRevisit = this.visitedFrameSet.has(frameNumber);

    // Track navigation direction
    if (this.lastFrameNumber !== null) {
      if (frameNumber > this.lastFrameNumber) {
        this.session.forward_nav_count += 1;
        if (frameNumber - this.lastFrameNumber > 1) {
          this.session.frame_skip_count += frameNumber - this.lastFrameNumber - 1;
        }
        this.pushEvent('nav_forward', {
          scene_id: 'gallery',
          frame_number: frameNumber,
          metadata: { from_frame: this.lastFrameNumber, to_frame: frameNumber },
        });
      } else if (frameNumber < this.lastFrameNumber) {
        this.session.backward_nav_count += 1;
        this.session.repeated_nav_count += 1;
        this.pushEvent('nav_backward', {
          scene_id: 'gallery',
          frame_number: frameNumber,
          metadata: { from_frame: this.lastFrameNumber, to_frame: frameNumber },
        });
      }
    }

    const existing = this.frames.get(frameNumber) || {
      frame_number: frameNumber,
      frame_title: frameTitle || `Memory #${frameNumber}`,
      is_locked_frame: isLocked || frameNumber === this.lockedFrameNumber,
      open_count: 0,
      revisit_count: 0,
      total_seconds: 0,
      longest_seconds: 0,
      skipped: false,
      returned: false,
      completed_interaction: false,
      first_opened_at: null,
      last_opened_at: null,
      open_timestamps: [],
    };
    existing.frame_title =
      isLocked && !this.session.frame16_unlocked
        ? `Memory #${frameNumber} (Locked)`
        : frameTitle || existing.frame_title;
    existing.open_count += 1;
    if (isRevisit) {
      existing.revisit_count += 1;
      existing.returned = true;
    }
    existing.skipped = false;
    existing.first_opened_at = existing.first_opened_at || nowIso;
    existing.last_opened_at = nowIso;
    existing.open_timestamps = [...existing.open_timestamps, nowIso].slice(-50);
    this.frames.set(frameNumber, existing);

    this.visitedFrameSet.add(frameNumber);
    this.session.total_frame_openings += 1;
    this.session.unique_frames_opened = this.visitedFrameSet.size;
    this.lastFrameNumber = frameNumber;

    // Record inside current replay
    const curRep = this.replays[this.currentReplayIndex];
    if (curRep && !curRep.frames_visited.includes(frameNumber)) {
      curRep.frames_visited.push(frameNumber);
    }

    // Track locked Frame 16 open after unlock
    if (isLocked || frameNumber === this.lockedFrameNumber) {
      this.session.frame16_opened = true;
      this.session.frame16_first_opened_at = this.session.frame16_first_opened_at || nowIso;
      if (this.session.frame16_unlocked) {
        this.session.frame16_viewed_after_unlock = true;
      }
    }

    this.currentOpenFrame = { frameNumber, frameTitle: existing.frame_title, openedAtMs: nowMs, isLocked };

    this.pushJourney({
      kind: 'frame',
      frameNumber,
      frameTitle: existing.frame_title,
      isRevisit,
      isLocked: isLocked || frameNumber === this.lockedFrameNumber,
      unlocked: isLocked || frameNumber === this.lockedFrameNumber ? this.session.frame16_unlocked : undefined,
    });
    this.pushEvent(isRevisit ? 'frame_revisited' : 'frame_opened', {
      scene_id: 'gallery',
      frame_number: frameNumber,
      frame_title: existing.frame_title,
    });
    this.persistTabState();
    this.scheduleFlush(900);
  }

  public closeActiveFrame() {
    if (!this.initialized || !this.currentOpenFrame) return;
    const { frameNumber, frameTitle, openedAtMs, isLocked } = this.currentOpenFrame;
    this.currentOpenFrame = null;

    const dwellSec = Math.max(1, Math.round((Date.now() - openedAtMs) / 1000));
    const existing = this.frames.get(frameNumber);
    if (existing) {
      existing.total_seconds += dwellSec;
      if (dwellSec > existing.longest_seconds) existing.longest_seconds = dwellSec;
      if (dwellSec >= 2) existing.completed_interaction = true;
      this.frames.set(frameNumber, existing);
    }
    if ((isLocked || frameNumber === this.lockedFrameNumber) && this.session.frame16_unlocked) {
      this.session.frame16_view_seconds += dwellSec;
    }

    this.pushEvent('frame_closed', {
      scene_id: 'gallery',
      frame_number: frameNumber,
      frame_title: frameTitle,
      duration_seconds: dwellSec,
    });
    this.persistTabState();
    this.scheduleFlush(1000);
  }

  private markUnvisitedFramesSkipped() {
    for (let n = 1; n <= this.totalFramesKnown; n++) {
      if (this.visitedFrameSet.has(n)) continue;
      if (this.frames.has(n)) continue;
      this.frames.set(n, {
        frame_number: n,
        frame_title: n === this.lockedFrameNumber ? `Memory #${n} (Locked)` : `Memory #${n}`,
        is_locked_frame: n === this.lockedFrameNumber,
        open_count: 0,
        revisit_count: 0,
        total_seconds: 0,
        longest_seconds: 0,
        skipped: true,
        returned: false,
        completed_interaction: false,
        first_opened_at: null,
        last_opened_at: null,
        open_timestamps: [],
      });
      this.pushEvent('frame_skipped', {
        scene_id: 'gallery',
        frame_number: n,
      });
    }
  }

  // SECURITY: ONLY records boolean result + timestamp — NEVER password/PIN input!
  public trackPinPromptOpened(frameNumber: number) {
    if (!this.initialized) return;
    this.touchActivity();
    const nowIso = new Date().toISOString();
    this.session.frame16_opened = true;
    this.session.frame16_first_opened_at = this.session.frame16_first_opened_at || nowIso;

    const existing = this.frames.get(frameNumber) || {
      frame_number: frameNumber,
      frame_title: `Memory #${frameNumber} (Locked)`,
      is_locked_frame: true,
      open_count: 0,
      revisit_count: 0,
      total_seconds: 0,
      longest_seconds: 0,
      skipped: false,
      returned: false,
      completed_interaction: false,
      first_opened_at: nowIso,
      last_opened_at: nowIso,
      open_timestamps: [],
    };
    existing.is_locked_frame = true;
    existing.first_opened_at = existing.first_opened_at || nowIso;
    existing.last_opened_at = nowIso;
    this.frames.set(frameNumber, existing);

    this.pushEvent('password_prompt_opened', {
      scene_id: 'gallery',
      frame_number: frameNumber,
    });
    this.persistTabState();
    this.scheduleFlush(500);
  }

  public trackPinAttempt(frameNumber: number, isCorrect: boolean) {
    if (!this.initialized) return;
    this.touchActivity();
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const elapsedPrev =
      this.lastPinAttemptMs !== null
        ? Math.max(0, Math.round((nowMs - this.lastPinAttemptMs) / 1000))
        : null;
    this.lastPinAttemptMs = nowMs;

    this.session.frame16_opened = true;
    this.session.frame16_attempted = true;
    this.session.frame16_attempt_count += 1;
    const attemptNum = this.session.frame16_attempt_count;

    if (isCorrect) {
      this.session.frame16_success_count += 1;
      if (!this.session.frame16_unlocked) {
        this.session.frame16_unlocked = true;
        this.session.frame16_unlocked_at = nowIso;
        this.session.frame16_first_try_success = attemptNum === 1;
        const firstAttemptRef = this.pinAttempts[0]?.attempted_at || this.session.frame16_first_opened_at || nowIso;
        this.session.frame16_time_to_unlock_seconds = Math.max(
          0,
          Math.round((nowMs - new Date(firstAttemptRef).getTime()) / 1000)
        );
      }
      const existing = this.frames.get(frameNumber);
      if (existing) {
        existing.completed_interaction = true;
        this.frames.set(frameNumber, existing);
      }
    } else {
      this.session.frame16_wrong_count += 1;
    }

    this.pinAttempts.push({
      client_attempt_id: `${this.session.id}_pin_${attemptNum}_${nowMs}`,
      frame_number: frameNumber,
      attempt_number: attemptNum,
      is_correct: isCorrect,
      elapsed_since_previous_seconds: elapsedPrev,
      attempted_at: nowIso,
    });

    this.pushEvent('password_attempt_submitted', {
      scene_id: 'gallery',
      frame_number: frameNumber,
      metadata: { attempt_number: attemptNum, result: isCorrect ? 'correct' : 'incorrect' },
    });
    this.pushEvent(isCorrect ? 'password_correct' : 'password_incorrect', {
      scene_id: 'gallery',
      frame_number: frameNumber,
      metadata: { attempt_number: attemptNum, elapsed_since_previous_seconds: elapsedPrev },
    });
    if (isCorrect) {
      this.pushEvent('frame16_unlocked', {
        scene_id: 'gallery',
        frame_number: frameNumber,
        metadata: {
          first_try: attemptNum === 1,
          attempts: attemptNum,
          time_to_unlock_seconds: this.session.frame16_time_to_unlock_seconds,
        },
      });
    }

    this.persistTabState();
    this.scheduleFlush(300);
  }

  public trackNoClick() {
    if (!this.initialized) return;
    this.touchActivity();
    this.session.no_click_count = (this.session.no_click_count || 0) + 1;
    this.pushEvent('no_button_clicked', {
      scene_id: 'pink_carpet',
      metadata: { click_number: this.session.no_click_count },
    });
    this.persistTabState();
    this.scheduleFlush(400);
  }

  // ---------------------------------------------------------------------------
  // EXPANSION: Generic event logger + Letter / Cinema / Conversation / Train
  // SECURITY: Never pass letter body text or WhatsApp message contents here!
  // ---------------------------------------------------------------------------
  public logExpansionEvent(
    eventType: VisitorEventType,
    sceneId: string,
    metadata: Record<string, unknown> = {},
    durationSeconds?: number
  ) {
    if (!this.initialized) return;
    this.touchActivity();
    const safeMeta: Record<string, unknown> = { ...metadata };
    for (const bad of ['body', 'message', 'text', 'password', 'pin', 'secret', 'raw_text']) {
      delete safeMeta[bad];
    }
    this.pushEvent(eventType, {
      scene_id: sceneId,
      duration_seconds: durationSeconds ?? null,
      metadata: safeMeta,
    });
    this.persistTabState();
    this.scheduleFlush(900);
  }

  public updateLetterMetrics(patch: {
    openInc?: boolean;
    totalSecInc?: number;
    activeSecInc?: number;
    pauseInc?: boolean;
    progressPct?: number;
    reachedBottom?: boolean;
    revealCompleted?: boolean;
    replayInc?: boolean;
    sealBroken?: boolean;
  }) {
    if (!this.initialized) return;
    const nowIso = new Date().toISOString();
    if (patch.openInc) {
      this.session.letter_open_count = (this.session.letter_open_count || 0) + 1;
      this.session.letter_first_opened_at = this.session.letter_first_opened_at || nowIso;
      this.session.letter_last_opened_at = nowIso;
    }
    if (patch.totalSecInc) {
      this.session.letter_total_seconds = (this.session.letter_total_seconds || 0) + Math.max(0, Math.round(patch.totalSecInc));
    }
    if (patch.activeSecInc) {
      this.session.letter_active_seconds = (this.session.letter_active_seconds || 0) + Math.max(0, Math.round(patch.activeSecInc));
    }
    if (patch.pauseInc) {
      this.session.letter_pause_count = (this.session.letter_pause_count || 0) + 1;
    }
    if (typeof patch.progressPct === 'number') {
      this.session.letter_max_progress = Math.max(
        this.session.letter_max_progress || 0,
        Math.min(100, Math.round(patch.progressPct))
      );
    }
    if (patch.reachedBottom) this.session.letter_reached_bottom = true;
    if (patch.revealCompleted) this.session.letter_reveal_completed = true;
    if (patch.replayInc) this.session.letter_replay_count = (this.session.letter_replay_count || 0) + 1;
    if (patch.sealBroken) this.session.letter_seal_broken = true;
    this.persistTabState();
    this.scheduleFlush(1000);
  }

  public updateCinemaMetrics(patch: {
    entered?: boolean;
    completed?: boolean;
    movieStarted?: boolean;
    movieCompleted?: boolean;
    movieSecSet?: number;
    replayInc?: boolean;
    povCompleted?: boolean;
  }) {
    if (!this.initialized) return;
    if (patch.entered) this.session.cinema_entered = true;
    if (patch.completed) this.session.cinema_completed = true;
    if (patch.movieStarted) this.session.cinema_movie_started = true;
    if (patch.movieCompleted) this.session.cinema_movie_completed = true;
    if (typeof patch.movieSecSet === 'number') {
      this.session.cinema_movie_seconds = Math.max(this.session.cinema_movie_seconds || 0, Math.round(patch.movieSecSet));
    }
    if (patch.replayInc) this.session.cinema_replay_count = (this.session.cinema_replay_count || 0) + 1;
    if (patch.povCompleted) this.session.cinema_pov_completed = true;
    this.persistTabState();
    this.scheduleFlush(800);
  }

  public updateConversationMetrics(patch: {
    entered?: boolean;
    completed?: boolean;
    secInc?: number;
    collectionOpenInc?: boolean;
    screenshotViewInc?: boolean;
  }) {
    if (!this.initialized) return;
    if (patch.entered) this.session.conversation_entered = true;
    if (patch.completed) this.session.conversation_completed = true;
    if (patch.secInc) {
      this.session.conversation_seconds = (this.session.conversation_seconds || 0) + Math.max(0, Math.round(patch.secInc));
    }
    if (patch.collectionOpenInc) {
      this.session.conversation_collections_opened = (this.session.conversation_collections_opened || 0) + 1;
    }
    if (patch.screenshotViewInc) {
      this.session.conversation_screenshots_viewed = (this.session.conversation_screenshots_viewed || 0) + 1;
    }
    this.persistTabState();
    this.scheduleFlush(900);
  }

  public updateTrainMetrics(patch: {
    unlocked?: boolean;
    entered?: boolean;
    boarded?: boolean;
    departed?: boolean;
    arrived?: boolean;
    completed?: boolean;
    secInc?: number;
  }) {
    if (!this.initialized) return;
    if (patch.unlocked) this.session.final_room_unlocked = true;
    if (patch.entered) this.session.final_room_entered = true;
    if (patch.boarded) this.session.train_boarded = true;
    if (patch.departed) this.session.train_departed = true;
    if (patch.arrived) this.session.train_arrived = true;
    if (patch.completed) this.session.train_completed = true;
    if (patch.secInc) {
      this.session.train_seconds = (this.session.train_seconds || 0) + Math.max(0, Math.round(patch.secInc));
    }
    this.persistTabState();
    this.scheduleFlush(800);
  }

  public trackMusicPlay(trackName?: string | null) {
    if (!this.initialized) return;
    const wasPlaying = this.musicCurrentlyPlaying;
    this.musicCurrentlyPlaying = true;
    this.session.music_played = true;
    this.session.music_play_count += 1;
    this.session.music_playing_on_exit = true;
    this.pushEvent(wasPlaying ? 'music_played' : this.session.music_play_count > 1 ? 'music_resumed' : 'music_played', {
      metadata: trackName ? { track: trackName } : {},
    });
    this.persistTabState();
    this.scheduleFlush(900);
  }

  public trackMusicPause() {
    if (!this.initialized) return;
    this.musicCurrentlyPlaying = false;
    this.session.music_paused_count += 1;
    this.session.music_playing_on_exit = false;
    this.pushEvent('music_paused');
    this.persistTabState();
    this.scheduleFlush(900);
  }

  public trackVolumeChange(volume: number) {
    if (!this.initialized) return;
    this.session.music_volume_changed = true;
    this.pushEvent('volume_changed', { metadata: { volume_pct: Math.round(volume * 100) } });
    this.persistTabState();
    this.scheduleFlush(1200);
  }

  public trackFullscreenChange(enabled: boolean) {
    if (!this.initialized) return;
    if (enabled) {
      this.session.fullscreen_used = true;
      this.session.fullscreen_enabled_count += 1;
    }
    this.pushEvent(enabled ? 'fullscreen_enabled' : 'fullscreen_disabled');
    this.persistTabState();
    this.scheduleFlush(900);
  }

  // ---------------------------------------------------------------------------
  // HEARTBEAT, ACTIVE VS IDLE ENGAGEMENT & LIFECYCLE
  // ---------------------------------------------------------------------------
  private touchActivity = () => {
    const now = Date.now();
    this.lastUserActivityMs = now;
    if (this.isIdle) {
      this.isIdle = false;
      this.currentIdleStreakMs = 0;
      this.pushEvent('visitor_resumed');
    }
  };

  private updateEngagementClock() {
    const now = Date.now();
    const dt = Math.max(0, Math.min(10_000, now - this.lastTickMs));
    this.lastTickMs = now;

    const tabHidden = document.visibilityState === 'hidden';
    const userInactive = now - this.lastUserActivityMs > IDLE_THRESHOLD_MS;

    if (tabHidden || userInactive) {
      this.idleMsAcc += dt;
      this.currentIdleStreakMs += dt;
      if (this.currentIdleStreakMs > this.longestIdleStreakMs) {
        this.longestIdleStreakMs = this.currentIdleStreakMs;
      }
      if (!this.isIdle && !tabHidden) {
        this.isIdle = true;
        this.pushEvent('visitor_idle');
      }
    } else {
      this.activeMsAcc += dt;
      this.currentIdleStreakMs = 0;
    }

    const entryMs = new Date(this.session.entry_at).getTime();
    this.session.duration_seconds = Math.max(0, Math.round((now - entryMs) / 1000));
    this.session.active_seconds = Math.round(this.activeMsAcc / 1000);
    this.session.idle_seconds = Math.round(this.idleMsAcc / 1000);
    this.session.longest_idle_seconds = Math.round(this.longestIdleStreakMs / 1000);
    this.session.last_heartbeat_at = new Date(now).toISOString();
    this.session.music_playing_on_exit = this.musicCurrentlyPlaying;

    const curRep = this.replays[this.currentReplayIndex];
    if (curRep && !curRep.ended_at) {
      curRep.duration_seconds = Math.max(0, Math.round((now - this.currentReplayStartMs) / 1000));
    }
  }

  private closeActiveReplayDuration() {
    const curRep = this.replays[this.currentReplayIndex];
    if (curRep) {
      const now = Date.now();
      curRep.ended_at = new Date(now).toISOString();
      curRep.duration_seconds = Math.max(
        curRep.duration_seconds,
        Math.round((now - this.currentReplayStartMs) / 1000)
      );
    }
  }

  private startTimers() {
    if (this.tickTimer !== null) window.clearInterval(this.tickTimer);
    if (this.heartbeatTimer !== null) window.clearInterval(this.heartbeatTimer);

    this.tickTimer = window.setInterval(() => {
      this.updateEngagementClock();
      this.persistTabState();
    }, 3000);

    this.heartbeatTimer = window.setInterval(() => {
      this.updateEngagementClock();
      this.persistTabState();
      void this.flush(false);
    }, HEARTBEAT_INTERVAL_MS);
  }

  private bindLifecycleListeners() {
    const events: (keyof WindowEventMap)[] = ['pointerdown', 'keydown', 'touchstart', 'wheel'];
    events.forEach((ev) => window.addEventListener(ev, this.touchActivity, { passive: true }));

    document.addEventListener('visibilitychange', () => {
      this.updateEngagementClock();
      if (document.visibilityState === 'hidden') {
        this.persistTabState();
        void this.flush(true);
      } else {
        this.touchActivity();
      }
    });

    const handleExit = () => {
      this.closeActiveFrame();
      this.updateEngagementClock();
      this.session.exit_at = new Date().toISOString();
      if (!this.session.experience_completed) {
        this.session.abandoned_scene = this.lastSceneId;
        this.session.status = this.session.experience_started ? 'Abandoned' : 'Interrupted';
      }
      this.pushEvent('visitor_left', {
        scene_id: this.lastSceneId,
        duration_seconds: this.session.duration_seconds,
      });
      this.persistTabState();
      void this.flush(true);
    };

    window.addEventListener('pagehide', handleExit);
    window.addEventListener('beforeunload', handleExit);
    window.addEventListener('online', () => {
      void this.flush(false);
    });
  }

  private persistTabState() {
    try {
      const obj: Record<number, Omit<VisitorFrameInteraction, 'id' | 'session_id'>> = {};
      this.frames.forEach((v, k) => {
        obj[k] = v;
      });
      const state: PersistedTabState = {
        session: this.session,
        frames: obj,
        replays: this.replays,
        pinAttempts: this.pinAttempts,
        currentReplayIndex: this.currentReplayIndex,
        currentReplayStartMs: this.currentReplayStartMs,
        visitedFrameSet: Array.from(this.visitedFrameSet),
        lastSceneId: this.lastSceneId,
        lastFrameNumber: this.lastFrameNumber,
        lastPinAttemptMs: this.lastPinAttemptMs,
        lastTabSaveMs: Date.now(),
        activeMsAcc: this.activeMsAcc,
        idleMsAcc: this.idleMsAcc,
        currentIdleStreakMs: this.currentIdleStreakMs,
        longestIdleStreakMs: this.longestIdleStreakMs,
      };
      window.sessionStorage.setItem(SESSION_STATE_KEY, JSON.stringify(state));
    } catch {
      // ignore storage quota
    }
  }

  private restoreOfflineQueue() {
    try {
      const raw = window.localStorage.getItem(QUEUE_KEY);
      if (!raw) return;
      const queued = JSON.parse(raw) as Omit<VisitorEvent, 'id' | 'session_id'>[];
      if (Array.isArray(queued) && queued.length > 0) {
        this.pendingEvents = [...queued, ...this.pendingEvents].slice(-180);
      }
      window.localStorage.removeItem(QUEUE_KEY);
    } catch {
      // ignore
    }
  }

  private saveOfflineQueue(events: Omit<VisitorEvent, 'id' | 'session_id'>[]) {
    try {
      if (!events.length) return;
      window.localStorage.setItem(QUEUE_KEY, JSON.stringify(events.slice(-180)));
    } catch {
      // ignore
    }
  }

  private scheduleFlush(delayMs = FLUSH_DEBOUNCE_MS) {
    if (this.flushTimer !== null) return;
    this.flushTimer = window.setTimeout(() => {
      this.flushTimer = null;
      void this.flush(false);
    }, delayMs);
  }

  public async flush(keepalive = false) {
    if (!this.initialized || !this.session) return;
    if (this.flushing && !keepalive) return;
    this.flushing = true;

    const batchEvents = this.pendingEvents.splice(0, this.pendingEvents.length);
    const payload: IngestBatchPayload = {
      session: { ...this.session, journey_steps: [...this.session.journey_steps] },
      events: batchEvents,
      replays: this.replays.map((r) => ({ ...r, frames_visited: [...r.frames_visited] })),
      frames: Array.from(this.frames.values()).map((f) => ({
        ...f,
        open_timestamps: [...f.open_timestamps],
      })),
      pin_attempts: this.pinAttempts.map((p) => ({ ...p })),
    };

    try {
      const ok = await ingestVisitorBatch(payload, keepalive);
      if (!ok) {
        if (batchEvents.length > 0) {
          this.pendingEvents = [...batchEvents, ...this.pendingEvents].slice(-180);
          this.saveOfflineQueue(this.pendingEvents);
        }
        // Retry automatically after a short delay when an ingest fails
        if (!keepalive && this.flushTimer === null) {
          this.scheduleFlush(4500);
        }
      }
    } finally {
      this.flushing = false;
    }
  }
}

export const analyticsTracker = new VisitorAnalyticsTracker();
