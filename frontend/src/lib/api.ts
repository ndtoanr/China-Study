const API_URL_STORAGE_KEY = "hanlo-backend-url";
const ADMIN_TOKEN_KEY = "hanlo-admin-token";

export function getApiBaseUrl(): string {
  if (typeof window !== "undefined") {
    const saved = localStorage.getItem(API_URL_STORAGE_KEY)?.trim();
    if (saved) return saved.replace(/\/+$/, "");
    // Nếu mở từ iPhone qua IP LAN (vd: http://10.20.28.128:3000) và chưa cấu hình URL riêng,
    // tự động trỏ về cổng 4000 của cùng máy tính đó!
    const host = window.location.hostname;
    if (
      host &&
      host !== "localhost" &&
      host !== "127.0.0.1" &&
      !process.env.NEXT_PUBLIC_API_URL
    ) {
      return `http://${host}:4000`;
    }
    if (
      host &&
      host !== "localhost" &&
      host !== "127.0.0.1" &&
      process.env.NEXT_PUBLIC_API_URL?.includes("localhost")
    ) {
      return `http://${host}:4000`;
    }
  }
  return (process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000").replace(/\/+$/, "");
}

export function setApiBaseUrl(url: string) {
  if (typeof window === "undefined") return;
  const clean = url.trim().replace(/\/+$/, "");
  if (clean) localStorage.setItem(API_URL_STORAGE_KEY, clean);
  else localStorage.removeItem(API_URL_STORAGE_KEY);
}

export function getAdminToken(): string {
  if (typeof window === "undefined") return "";
  return localStorage.getItem(ADMIN_TOKEN_KEY) || "";
}

export function setAdminToken(token: string) {
  if (typeof window === "undefined") return;
  if (token.trim()) localStorage.setItem(ADMIN_TOKEN_KEY, token.trim());
  else localStorage.removeItem(ADMIN_TOKEN_KEY);
}

export function resolveMediaUrl(url?: string): string | undefined {
  if (!url) return undefined;
  if (url.startsWith("http://") || url.startsWith("https://") || url.startsWith("blob:")) {
    return url;
  }
  return `${getApiBaseUrl()}${url.startsWith("/") ? "" : "/"}${url}`;
}

export async function apiFetch<T = unknown>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const base = getApiBaseUrl();
  const headers = new Headers(options.headers || {});
  if (!(options.body instanceof FormData) && !headers.has("Content-Type") && options.body) {
    headers.set("Content-Type", "application/json");
  }
  const token = getAdminToken();
  if (token && !headers.has("x-admin-token")) {
    headers.set("x-admin-token", token);
  }

  const res = await fetch(`${base}${path}`, {
    ...options,
    headers,
    cache: "no-store",
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string })?.error || `Lỗi kết nối backend (${res.status})`);
  }
  return data as T;
}
