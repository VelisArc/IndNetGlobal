export const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001";
export const DEMO_TOKEN_KEY = "indnet-demo-token";

export class ApiError extends Error {
  status: number;
  body: unknown;

  constructor(message: string, status: number, body?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.body = body;
  }
}

function getAuthHeaders(): Record<string, string> {
  if (typeof window === "undefined") {
    return {};
  }

  const token = window.localStorage.getItem(DEMO_TOKEN_KEY);
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export async function apiFetch<T>(path: string, options?: RequestInit): Promise<T> {
  const headers = new Headers(options?.headers);
  headers.set("Content-Type", "application/json");

  for (const [key, value] of Object.entries(getAuthHeaders())) {
    headers.set(key, value);
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
    cache: options?.cache ?? "no-store",
  });

  const contentType = res.headers.get("content-type") || "";
  const isJson = contentType.includes("application/json");
  const payload = isJson ? await res.json() : await res.text();

  if (!res.ok) {
    const message =
      typeof payload === "object" &&
      payload !== null &&
      "message" in payload &&
      typeof payload.message === "string"
        ? payload.message
        : `API error: ${res.status}`;
    throw new ApiError(message, res.status, payload);
  }

  return payload as T;
}

export async function postJson<TResponse, TBody>(path: string, body: TBody): Promise<TResponse> {
  return apiFetch<TResponse>(path, {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export async function putJson<TResponse, TBody>(path: string, body: TBody): Promise<TResponse> {
  return apiFetch<TResponse>(path, {
    method: "PUT",
    body: JSON.stringify(body),
  });
}
