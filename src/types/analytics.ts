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
  | 'visitor_left'
  // Letter Reading Analytics
  | 'letter_opened'
  | 'letter_seal_started'
  | 'letter_seal_broken'
  | 'letter_reveal_started'
  | 'letter_reveal_completed'
  | 'letter_reading_started'
  | 'letter_reading_paused'
  | 'letter_reading_resumed'
  | 'letter_reading_completed'
  | 'letter_scrolled'
  | 'letter_reached_bottom'
  | 'letter_replayed'
  | 'letter_closed'
  | 'letter_continue_clicked'
  // Vintage Cinema Analytics
  | 'cinema_entered'
  | 'cinema_doors_closed'
  | 'cinema_walking'
  | 'cinema_seated'
  | 'cinema_projector_started'
  | 'cinema_movie_started'
  | 'cinema_movie_progress'
  | 'cinema_movie_paused'
  | 'cinema_movie_resumed'
  | 'cinema_movie_completed'
  | 'cinema_movie_skipped_to_pov'
  | 'cinema_movie_replayed'
  | 'cinema_mark_pov_started'
  | 'cinema_mark_pov_completed'
  | 'cinema_milly_pov_started'
  | 'cinema_milly_pov_completed'
  | 'cinema_third_person_restored'
  | 'cinema_stood_up'
  | 'cinema_exited'
  | 'cinema_completed'
  // Conversation Archive Analytics (NEVER logs message text!)
  | 'conversation_room_entered'
  | 'conversation_archive_activated'
  | 'conversation_collection_opened'
  | 'conversation_collection_closed'
  | 'conversation_message_displayed'
  | 'conversation_screenshot_opened'
  | 'conversation_screenshot_viewed'
  | 'conversation_media_opened'
  | 'conversation_collection_end_reached'
  | 'conversation_room_completed'
  | 'conversation_room_exited'
  // Final Room & Last Train Analytics
  | 'final_room_inspected'
  | 'final_room_locked'
  | 'final_room_unlocked'
  | 'final_room_entered'
  | 'train_approached'
  | 'train_doors_opened'
  | 'train_boarded'
  | 'train_seated'
  | 'train_departed'
  | 'train_milestone'
  | 'train_arrived'
  | 'train_exited'
  | 'train_sunset_transition_started'
  | 'finale_reached'
  // Special Post-YES Journey (NEVER logs raw keypad codes or message contents!)
  | 'journey_gate_opened'
  | 'journey_gate_attempt'
  | 'journey_gate_unlocked'
  | 'journey_chapter_viewed'
  | 'journey_star_revealed'
  | 'journey_message_sent'
  | 'journey_gift_opened'
  | 'journey_completed';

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
  // Optional expansion analytics metrics (defaulted safely on older records)
  letter_open_count?: number;
  letter_total_seconds?: number;
  letter_active_seconds?: number;
  letter_pause_count?: number;
  letter_max_progress?: number;
  letter_reached_bottom?: boolean;
  letter_reveal_completed?: boolean;
  letter_replay_count?: number;
  letter_seal_broken?: boolean;
  letter_first_opened_at?: string | null;
  letter_last_opened_at?: string | null;
  cinema_entered?: boolean;
  cinema_completed?: boolean;
  cinema_movie_started?: boolean;
  cinema_movie_completed?: boolean;
  cinema_movie_seconds?: number;
  cinema_replay_count?: number;
  cinema_pov_completed?: boolean;
  conversation_entered?: boolean;
  conversation_completed?: boolean;
  conversation_seconds?: number;
  conversation_collections_opened?: number;
  conversation_screenshots_viewed?: number;
  final_room_unlocked?: boolean;
  final_room_entered?: boolean;
  train_boarded?: boolean;
  train_departed?: boolean;
  train_arrived?: boolean;
  train_completed?: boolean;
  train_seconds?: number;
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
