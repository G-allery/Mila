// Types for The Last Memories expansion:
// Vintage Cinema, Conversation Archive (Style C — WhatsApp-inspired),
// Last Train of 2026, Expansion Settings, and Admin Audit Logs.

export interface CinemaConfig {
  id: string;
  video_title: string;
  video_url: string | null;
  video_path: string | null;
  video_mime_type: string | null;
  video_size_bytes: number | null;
  video_duration_seconds: number | null;
  aspect_ratio: number;
  autoplay_enabled: boolean;
  is_published: boolean;
  updated_at: string;
}

export type ConversationCompletionMode = 'end_of_collection' | 'any_open' | 'auto_if_empty';

export interface ExpansionSettings {
  id: string;
  hub_enabled: boolean;
  cinema_enabled: boolean;
  conversation_enabled: boolean;
  train_enabled: boolean;
  require_both_rooms: boolean;
  conversation_completion_mode: ConversationCompletionMode;
  train_memory_photo_ids: string[];
  updated_at: string;
}

export interface ConversationCollection {
  id: string;
  name: string;
  description: string;
  cover_url: string | null;
  cover_path: string | null;
  display_order: number;
  is_opening: boolean;
  is_published: boolean;
  created_at: string;
  updated_at: string;
}

export type SenderSide = 'mark' | 'milly' | 'system';

export interface ConversationMessage {
  id: string;
  collection_id: string;
  sender: string;
  sender_side: SenderSide;
  body: string;
  sent_at_label: string;
  date_group: string;
  sent_timestamp: string | null;
  display_order: number;
  media_url: string | null;
  media_path: string | null;
  media_type: 'image' | 'video' | null;
  source_screenshot_id: string | null;
  import_batch_id: string | null;
  dedupe_hash: string | null;
  is_published: boolean;
  created_at: string;
  updated_at: string;
}

export type ScreenshotPresentationMode = 'screenshot' | 'recreated';
export type OcrStatus =
  | 'none'
  | 'pending'
  | 'completed'
  | 'manual_review_required'
  | 'failed';

export interface ConversationScreenshot {
  id: string;
  collection_id: string | null;
  title: string;
  description: string;
  image_url: string;
  image_path: string;
  display_order: number;
  presentation_mode: ScreenshotPresentationMode;
  ocr_status: OcrStatus;
  ocr_raw_text: string | null;
  is_published: boolean;
  created_at: string;
  updated_at: string;
}

export interface ConversationImportBatch {
  id: string;
  source_type: 'paste' | 'txt' | 'screenshot';
  source_name: string;
  collection_id: string | null;
  message_count: number;
  duplicate_count: number;
  imported_by: string | null;
  created_at: string;
}

export interface AdminAuditLog {
  id: string;
  admin_user_id: string | null;
  admin_email: string;
  action: string;
  entity_type: string;
  entity_id: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface ExpansionBundle {
  cinema: CinemaConfig;
  settings: ExpansionSettings;
  collections: ConversationCollection[];
  messages: ConversationMessage[];
  screenshots: ConversationScreenshot[];
  storageMode: 'supabase' | 'local';
}

export interface RoomCompletionState {
  cinemaCompleted: boolean;
  conversationCompleted: boolean;
  trainUnlocked: boolean;
}
