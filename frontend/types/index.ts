export type AccentPalette = "sky" | "violet" | "emerald" | "rose" | "amber";

export type AccentType = AccentPalette | (string & {});

export type TagStatus = "ready" | "queued" | "synthesizing" | "failed";

export interface CharacterMeta {
  id: string;
  label: string;
  accent: AccentType;
}

export interface ModelGroupMeta {
  id: string;
  label: string;
  default_preset_id: string;
}

export interface VoicePreset {
  id: string;
  name: string;
  short_name: string;
  badge: string;
  character: string;
  character_label: string;
  model_group: string;
  model_group_label: string;
  accent: AccentType;
  description: string;
  default_text_lang: string;
  version: string;
}

export interface VoiceTag {
  id: number;
  title: string;
  text: string;
  voice_preset: string;
  text_lang: string;
  speed_factor: number;
  category: string;
  status: TagStatus;
  error_msg: string;
  audio_file: string;
  audio_duration: number;
  synth_seconds: number;
  synth_version?: number;
  created_at: number;
  updated_at: number;
  preset_name: string;
  preset_short: string;
  preset_badge: string;
  character?: string;
  character_label?: string;
  model_group?: string;
  accent: AccentType;
  audio_url: string;
  live_elapsed_sec?: number;
  queue_position?: number;
}

export interface QueueSnapshot {
  active_tag_id: number | null;
  active_elapsed_sec: number;
  pending_ids: number[];
}

export interface SystemStatus {
  authenticated: boolean;
  device: string;
  cpu_percent: number;
  ram_used_gb: number;
  ram_total_gb: number;
  ram_percent: number;
  disk_free_gb: number;
  disk_total_gb: number;
  loaded_models: string[];
  queue: QueueSnapshot;
  tags_total: number;
  tags_ready: number;
}

export interface TagListResponse {
  tags: VoiceTag[];
  categories: string[];
}

export interface PresetsResponse {
  presets: VoicePreset[];
  characters: CharacterMeta[];
  model_groups: ModelGroupMeta[];
}

export interface AuthStateResponse {
  authenticated: boolean;
}

export interface TagCreatePayload {
  title: string;
  text: string;
  voice_preset: string;
  text_lang: string;
  speed_factor: number;
  category: string;
}

export interface TagUpdatePayload {
  title?: string;
  text?: string;
  voice_preset?: string;
  text_lang?: string;
  speed_factor?: number;
  category?: string;
  resynthesize?: boolean;
}

export interface WarmupResponse {
  status: string;
  preset_id: string;
  load_seconds: number;
  loaded_models: string[];
}

export interface UnloadResponse {
  status: string;
  loaded_models: string[];
}

export interface DeleteTagResponse {
  deleted: boolean;
  id: number;
}

export interface ToastItem {
  id: number;
  message: string;
  closing: boolean;
}
