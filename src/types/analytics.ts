export type SessionStatus = 'Active' | 'Completed' | 'Abandoned' | 'Interrupted';
export type DeviceType = 'mobile' | 'tablet' | 'desktop';

export type VisitorEventType =
  | 'website_entered'
  | 'experience_started'
  | 'scene_entered'
  | 'frame_opened'
  | 'frame_closed'
  | 'frame_revisited'
  | 'frame_skipped'
  | 'experience_replayed'
  | 'section_replayed'
  | 'password_prompt_opened'
  | 'password_attempt_submitted'
  | 'password_incorrect'
  | 'password_correct'
  | 'frame16_unlocked'
  | 'music_played'
  | 'music_paused'
  | 'music_resumed'
  | 'volume_changed'
  | 'fullscreen_enabled'
  | 'fullscreen_disabled'
  | 'browser_refreshed'
  | 'nav_forward'
  | 'nav_backward'
  | 'no_button_clicked'
  | 'experience_completed'
  | 'visitor_idle'
  | 'visitor_resumed'
  | 'visitor_left';

export interface JourneyStep {
  kind: 'frame' | 'replay' | 'stop';
  frameNumber?: number;
  frameTitle?: string;
  isRevisit?: boolean;
  isSkipped?: boolean;
  isLocked?: boolean;
  unlocked?: boolean;
  replayNumber?: number;
  label?: string;
  at: string;
}

export interface VisitorProfile {
  visitor_id: string;
  first_seen_at: string;
  last_seen_at: string;
  total_sessions: number;
  total_replays: number;
  total_completed: number;
  last_device_type: string | null;
  last_browser: string | null;
  last_os: string | null;
}

export interface VisitorSession {
  id: string;
  session_code: string;
  visitor_id: string;
  is_returning_visitor: boolean;
  is_draft_preview: boolean;
  entry_at: string;
  last_heartbeat_at: string;
  exit_at: string | null;
  experience_started_at: string | null;
  completed_at: string | null;
  duration_seconds: number;
  active_seconds: number;
  idle_seconds: number;
  longest_idle_seconds: number;
  status: SessionStatus;
  reached_scene: string;
  abandoned_scene: string | null;
  experience_started: boolean;
  experience_completed: boolean;
  was_refreshed: boolean;
  refresh_count: number;
  replay_count: number;
  device_type: DeviceType;
  device_model: string | null;
  os: string | null;
  browser: string | null;
  browser_version: string | null;
  screen_resolution: string | null;
  viewport_size: string | null;
  timezone: string | null;
  music_played: boolean;
  music_play_count: number;
  music_paused_count: number;
  music_volume_changed: boolean;
  music_playing_on_exit: boolean;
  fullscreen_used: boolean;
  fullscreen_enabled_count: number;
  forward_nav_count: number;
  backward_nav_count: number;
  frame_skip_count: number;
  repeated_nav_count: number;
  total_frame_openings: number;
  unique_frames_opened: number;
  no_click_count: number;
  frame16_opened: boolean;
  frame16_first_opened_at: string | null;
  frame16_attempted: boolean;
  frame16_attempt_count: number;
  frame16_wrong_count: number;
  frame16_success_count: number;
  frame16_first_try_success: boolean;
  frame16_unlocked: boolean;
  frame16_unlocked_at: string | null;
  frame16_viewed_after_unlock: boolean;
  frame16_view_seconds: number;
  frame16_time_to_unlock_seconds: number | null;
  journey_steps: JourneyStep[];
  created_at: string;
}

export interface VisitorEvent {
  id: string;
  session_id: string;
  client_event_id: string;
  event_type: VisitorEventType | string;
  scene_id: string | null;
  frame_number: number | null;
  frame_title: string | null;
  replay_number: number;
  duration_seconds: number | null;
  metadata: Record<string, unknown>;
  occurred_at: string;
}

export interface VisitorReplay {
  id: string;
  session_id: string;
  client_replay_id: string;
  replay_number: number;
  replay_type: 'full' | 'section';
  section_name: string | null;
  started_at: string;
  ended_at: string | null;
  duration_seconds: number;
  gap_from_previous_seconds: number | null;
  frames_visited: number[];
}

export interface VisitorFrameInteraction {
  id: string;
  session_id: string;
  frame_number: number;
  frame_title: string;
  is_locked_frame: boolean;
  open_count: number;
  revisit_count: number;
  total_seconds: number;
  longest_seconds: number;
  skipped: boolean;
  returned: boolean;
  completed_interaction: boolean;
  first_opened_at: string | null;
  last_opened_at: string | null;
  open_timestamps: string[];
}

export interface VisitorPinAttempt {
  id: string;
  session_id: string;
  client_attempt_id: string;
  frame_number: number;
  attempt_number: number;
  is_correct: boolean;
  elapsed_since_previous_seconds: number | null;
  attempted_at: string;
}

export interface AnalyticsSettings {
  id: string;
  retention_days: number;
  auto_cleanup_enabled: boolean;
  last_cleanup_at: string | null;
  updated_at: string;
}

export interface AnalyticsDataset {
  profiles: VisitorProfile[];
  sessions: VisitorSession[];
  events: VisitorEvent[];
  replays: VisitorReplay[];
  frames: VisitorFrameInteraction[];
  pinAttempts: VisitorPinAttempt[];
  settings: AnalyticsSettings;
  storageMode: 'supabase' | 'local';
}

export interface SessionDetailBundle {
  session: VisitorSession;
  events: VisitorEvent[];
  replays: VisitorReplay[];
  frames: VisitorFrameInteraction[];
  pinAttempts: VisitorPinAttempt[];
}

export interface IngestBatchPayload {
  session: VisitorSession;
  events: Omit<VisitorEvent, 'id' | 'session_id'>[];
  replays: Omit<VisitorReplay, 'id' | 'session_id'>[];
  frames: Omit<VisitorFrameInteraction, 'id' | 'session_id'>[];
  pin_attempts: Omit<VisitorPinAttempt, 'id' | 'session_id'>[];
}

export interface FrameAggregateStat {
  frameNumber: number;
  frameTitle: string;
  isLockedFrame: boolean;
  totalOpenings: number;
  uniqueVisits: number;
  totalSeconds: number;
  avgSeconds: number;
  longestSeconds: number;
  totalRevisits: number;
  skippedCount: number;
  returnedCount: number;
  completionRate: number;
  firstOpenedAt: string | null;
  lastOpenedAt: string | null;
}
