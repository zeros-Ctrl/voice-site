import type {
  AuthStateResponse,
  DeleteTagResponse,
  PresetsResponse,
  SystemStatus,
  TagCreatePayload,
  TagListResponse,
  TagUpdatePayload,
  UnloadResponse,
  VoiceTag,
  WarmupResponse,
} from "@/types";

const rawApiBase = process.env.NEXT_PUBLIC_API_BASE;

export const API_BASE = (
  rawApiBase !== undefined ? rawApiBase : "http://127.0.0.1:8000"
).replace(/\/+$/, "");

export function resolveApiUrl(path: string): string {
  if (!path) return "";
  if (/^https?:\/\//i.test(path)) return path;
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return `${API_BASE}${normalized}`;
}

export async function apiRequest<T>(
  path: string,
  init: RequestInit = {}
): Promise<T> {
  const url = resolveApiUrl(path);
  const headers: HeadersInit = {
    ...(init.body !== undefined ? { "Content-Type": "application/json" } : {}),
    ...(init.headers ?? {}),
  };

  let res: Response;
  try {
    res = await fetch(url, {
      credentials: "include",
      ...init,
      headers,
    });
  } catch {
    throw new Error(
      `无法连接到后端服务 (${url})，请确认 FastAPI 已启动并检查 NEXT_PUBLIC_API_BASE 与 CORS 配置`
    );
  }

  const data = (await res.json().catch(() => ({}))) as { detail?: string };
  if (!res.ok) {
    throw new Error(data.detail || `请求失败 (${res.status})`);
  }
  return data as T;
}

export function fetchAuthMe(): Promise<AuthStateResponse> {
  return apiRequest<AuthStateResponse>("/api/auth/me");
}

export function loginAdmin(password: string): Promise<AuthStateResponse> {
  return apiRequest<AuthStateResponse>("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ password }),
  });
}

export function logoutAdmin(): Promise<AuthStateResponse> {
  return apiRequest<AuthStateResponse>("/api/auth/logout", {
    method: "POST",
  });
}

export function fetchPresets(): Promise<PresetsResponse> {
  return apiRequest<PresetsResponse>("/api/presets");
}

export function fetchStatus(): Promise<SystemStatus> {
  return apiRequest<SystemStatus>("/api/status");
}

export function fetchTags(params?: {
  voice?: string;
  category?: string;
  q?: string;
}): Promise<TagListResponse> {
  const query = new URLSearchParams();
  query.set("voice", params?.voice ?? "");
  query.set("category", params?.category ?? "");
  query.set("q", params?.q ?? "");
  return apiRequest<TagListResponse>(`/api/tags?${query.toString()}`);
}

export function fetchTagById(id: number): Promise<VoiceTag> {
  return apiRequest<VoiceTag>(`/api/tags/${id}`);
}

export function createTag(payload: TagCreatePayload): Promise<VoiceTag> {
  return apiRequest<VoiceTag>("/api/tags", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function updateTag(
  id: number,
  payload: TagUpdatePayload
): Promise<VoiceTag> {
  return apiRequest<VoiceTag>(`/api/tags/${id}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export function resynthesizeTag(id: number): Promise<VoiceTag> {
  return apiRequest<VoiceTag>(`/api/tags/${id}/resynthesize`, {
    method: "POST",
  });
}

export function deleteTag(id: number): Promise<DeleteTagResponse> {
  return apiRequest<DeleteTagResponse>(`/api/tags/${id}`, {
    method: "DELETE",
  });
}

export function warmupModel(presetId: string): Promise<WarmupResponse> {
  return apiRequest<WarmupResponse>("/api/admin/warmup", {
    method: "POST",
    body: JSON.stringify({ preset_id: presetId }),
  });
}

export function unloadModels(): Promise<UnloadResponse> {
  return apiRequest<UnloadResponse>("/api/admin/unload", {
    method: "POST",
  });
}
