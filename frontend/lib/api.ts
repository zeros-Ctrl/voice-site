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

export interface ApiRequestOptions {
  signal?: AbortSignal;
}

const rawApiBase = process.env.NEXT_PUBLIC_API_BASE;

// Empty or unset NEXT_PUBLIC_API_BASE resolves to relative `/api/...` for same-origin deployment.
export const API_BASE = (rawApiBase ?? "").trim().replace(/\/+$/, "");

export function resolveApiUrl(path: string): string {
  if (!path) return "";
  if (/^https?:\/\//i.test(path)) return path;
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return `${API_BASE}${normalized}`;
}

function isAbortError(err: unknown): boolean {
  return (
    (err instanceof DOMException && err.name === "AbortError") ||
    (err instanceof Error && err.name === "AbortError")
  );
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
  } catch (err) {
    if (isAbortError(err) || init.signal?.aborted) {
      throw err;
    }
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

export function fetchAuthMe(
  options?: ApiRequestOptions
): Promise<AuthStateResponse> {
  return apiRequest<AuthStateResponse>("/api/auth/me", {
    signal: options?.signal,
  });
}

export function loginAdmin(
  password: string,
  options?: ApiRequestOptions
): Promise<AuthStateResponse> {
  return apiRequest<AuthStateResponse>("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ password }),
    signal: options?.signal,
  });
}

export function logoutAdmin(
  options?: ApiRequestOptions
): Promise<AuthStateResponse> {
  return apiRequest<AuthStateResponse>("/api/auth/logout", {
    method: "POST",
    signal: options?.signal,
  });
}

export function fetchPresets(
  options?: ApiRequestOptions
): Promise<PresetsResponse> {
  return apiRequest<PresetsResponse>("/api/presets", {
    signal: options?.signal,
  });
}

export function fetchStatus(
  options?: ApiRequestOptions
): Promise<SystemStatus> {
  return apiRequest<SystemStatus>("/api/status", {
    signal: options?.signal,
  });
}

export function fetchTags(
  params?: {
    voice?: string;
    category?: string;
    q?: string;
  },
  options?: ApiRequestOptions
): Promise<TagListResponse> {
  const query = new URLSearchParams();
  query.set("voice", params?.voice ?? "");
  query.set("category", params?.category ?? "");
  query.set("q", params?.q ?? "");
  return apiRequest<TagListResponse>(`/api/tags?${query.toString()}`, {
    signal: options?.signal,
  });
}

export function fetchTagById(
  id: number,
  options?: ApiRequestOptions
): Promise<VoiceTag> {
  return apiRequest<VoiceTag>(`/api/tags/${id}`, {
    signal: options?.signal,
  });
}

export function createTag(
  payload: TagCreatePayload,
  options?: ApiRequestOptions
): Promise<VoiceTag> {
  return apiRequest<VoiceTag>("/api/tags", {
    method: "POST",
    body: JSON.stringify(payload),
    signal: options?.signal,
  });
}

export function updateTag(
  id: number,
  payload: TagUpdatePayload,
  options?: ApiRequestOptions
): Promise<VoiceTag> {
  return apiRequest<VoiceTag>(`/api/tags/${id}`, {
    method: "PUT",
    body: JSON.stringify(payload),
    signal: options?.signal,
  });
}

export function resynthesizeTag(
  id: number,
  options?: ApiRequestOptions
): Promise<VoiceTag> {
  return apiRequest<VoiceTag>(`/api/tags/${id}/resynthesize`, {
    method: "POST",
    signal: options?.signal,
  });
}

export function deleteTag(
  id: number,
  options?: ApiRequestOptions
): Promise<DeleteTagResponse> {
  return apiRequest<DeleteTagResponse>(`/api/tags/${id}`, {
    method: "DELETE",
    signal: options?.signal,
  });
}

export function warmupModel(
  presetId: string,
  options?: ApiRequestOptions
): Promise<WarmupResponse> {
  return apiRequest<WarmupResponse>("/api/admin/warmup", {
    method: "POST",
    body: JSON.stringify({ preset_id: presetId }),
    signal: options?.signal,
  });
}

export function unloadModels(
  options?: ApiRequestOptions
): Promise<UnloadResponse> {
  return apiRequest<UnloadResponse>("/api/admin/unload", {
    method: "POST",
    signal: options?.signal,
  });
}
