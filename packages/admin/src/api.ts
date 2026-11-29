export type FeedType =
  | "static_url"
  | "mjpeg"
  | "hls"
  | "rtsp"
  | "custom"
  | "ipcamlive"
  | "whatsupcams";
export type CameraStatus = "operational" | "delayed" | "offline";

export interface ThemeColors {
  surface: string;
  ink: string;
  muted: string;
  line: string;
  accent: string;
  onAccent: string;
  pine: string;
  onPine: string;
}

export interface AdminCamera {
  id: string;
  name: string;
  slug: string;
  feedType: FeedType;
  feedUrl: string;
  intervalMinutes: number;
  activeFrom: string;
  activeTo: string;
  timezone: string;
  enabled: boolean;
  theme: string;
  themeColors: ThemeColors | null;
  timeFormat: "12h" | "24h";
  latitude: number | null;
  longitude: number | null;
  daylightOnly: boolean;
  showNight: boolean;
  status: CameraStatus;
  lastCaptureAt: string | null;
  lastError: string | null;
  imageCount?: number;
  totalBytes?: number;
  firstCaptureAt?: string | null;
}

export interface CameraInput {
  name: string;
  slug: string;
  feedType: FeedType;
  feedUrl: string;
  intervalMinutes: number;
  activeFrom: string;
  activeTo: string;
  timezone: string;
  theme: string;
  themeColors: ThemeColors | null;
  timeFormat: "12h" | "24h";
  latitude: number | null;
  longitude: number | null;
  daylightOnly: boolean;
  showNight: boolean;
}

export interface PreviewDto {
  latest: { id: string; timestamp: string; url: string } | null;
}

export interface InternalTenant {
  id: string;
  name: string;
  slug: string;
  packageCode: string;
  isPilot: boolean;
  pilotUntil: string | null;
  billingStatus: BillingStatus;
  ownerEmail: string | null;
  cameraCount: number;
  createdAt: string;
}

export interface CreateInternalTenantResult {
  tenant: {
    id: string;
    name: string;
    slug: string;
    packageCode: string;
    isPilot: boolean;
    pilotUntil: string | null;
  };
  user: { id: string; email: string };
  password: string;
}

export type BillingStatus = "none" | "active" | "past_due" | "unpaid" | "canceled";

export interface BillingPackageDto {
  code: "solo" | "starter" | "plus" | "pro" | "network";
  name: string;
  maxCameras: number;
  eurPerMonth: number;
  current: boolean;
  available: boolean;
}

export interface BillingDto {
  packageCode: BillingPackageDto["code"];
  packageName: string;
  cameraLimit: number;
  cameraCount: number;
  price: number | null;
  billingStatus: BillingStatus;
  stripeCustomerId: string | null;
  hasSubscription: boolean;
  graceUntil: string | null;
  isPilot: boolean;
  pilotUntil: string | null;
  billingEnabled: boolean;
  pricesConfigured: boolean;
  monthlyTotal: number;
  packages: BillingPackageDto[];
}

export interface AdminGroup {
  id: string;
  name: string;
  slug: string;
  cameraIds: string[];
}

export const FEED_LABELS: Record<FeedType, string> = {
  static_url: "Static image (HTTP)",
  mjpeg: "MJPEG stream",
  hls: "HLS (ffmpeg)",
  rtsp: "RTSP (ffmpeg)",
  custom: "Custom WebSocket",
  ipcamlive: "IPCamlive (snapshot)",
  whatsupcams: "Whatsupcams (snapshot)",
};

export const FEED_TYPES = Object.keys(FEED_LABELS) as FeedType[];

export const THEME_LABELS: Record<string, string> = {
  light: "Light",
  dark: "Dark",
  forest: "Forest",
  midnight: "Midnight",
  custom: "Custom",
};

export const THEMES = Object.keys(THEME_LABELS);

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

const AUTH_PATHS = [
  "/api/v1/auth/login",
  "/api/v1/auth/register",
  "/api/v1/auth/verify-email",
  "/api/v1/auth/resend-verification",
  "/api/v1/auth/forgot-password",
  "/api/v1/auth/reset-password",
  "/api/v1/auth/refresh",
  "/api/v1/auth/logout",
];
export const SESSION_EXPIRED_EVENT = "ch:session-expired";
let refreshInFlight: Promise<boolean> | null = null;

async function refreshSession(): Promise<boolean> {
  if (!refreshInFlight) {
    refreshInFlight = fetch("/api/v1/auth/refresh", { method: "POST", credentials: "include" })
      .then((res) => res.ok)
      .catch(() => false)
      .finally(() => {
        refreshInFlight = null;
      });
  }
  return refreshInFlight;
}

async function json<T>(url: string, init: RequestInit = {}): Promise<T> {
  const request = () => {
    const headers = new Headers(init.headers);
    if (init.body != null && !headers.has("Content-Type")) {
      headers.set("Content-Type", "application/json");
    }
    return fetch(url, { credentials: "include", ...init, headers });
  };

  let res = await request();
  if (res.status === 401 && !AUTH_PATHS.some((path) => url.startsWith(path))) {
    if (await refreshSession()) res = await request();
    if (res.status === 401 && typeof window !== "undefined") {
      window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
    }
  }
  if (!res.ok) {
    let detail = `HTTP ${res.status}`;
    try {
      const body = (await res.json()) as { detail?: string };
      if (typeof body.detail === "string") detail = body.detail;
    } catch {
      // non-json error body
    }
    throw new ApiError(detail, res.status);
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export const api = {
  login: (email: string, password: string) =>
    json<{ status?: string }>("/api/v1/auth/login", { method: "POST", body: JSON.stringify({ email, password }) }),
  register: (input: {
    name: string;
    slug: string;
    email: string;
    password: string;
    packageCode?: string;
    pilotCode?: string;
  }) =>
    json<{ status: string; tenantId?: string; email?: string; emailSent?: boolean; pilot?: boolean }>(
      "/api/v1/auth/register",
      { method: "POST", body: JSON.stringify(input) },
    ),
  verifyEmail: (token: string) =>
    json<{ status: string; email: string }>("/api/v1/auth/verify-email", {
      method: "POST",
      body: JSON.stringify({ token }),
    }),
  resendVerification: (email: string) =>
    json<{ status: string }>("/api/v1/auth/resend-verification", {
      method: "POST",
      body: JSON.stringify({ email }),
    }),
  forgotPassword: (email: string) =>
    json<{ status: string }>("/api/v1/auth/forgot-password", {
      method: "POST",
      body: JSON.stringify({ email }),
    }),
  resetPassword: (token: string, newPassword: string) =>
    json<{ status: string }>("/api/v1/auth/reset-password", {
      method: "POST",
      body: JSON.stringify({ token, newPassword }),
    }),
  logout: () => json<{ status?: string }>("/api/v1/auth/logout", { method: "POST" }),
  changePassword: (currentPassword: string, newPassword: string) =>
    json<{ status?: string }>("/api/v1/auth/password", {
      method: "POST",
      body: JSON.stringify({ currentPassword, newPassword }),
    }),
  listCameras: () => json<{ cameras: AdminCamera[] }>("/api/v1/admin/cameras").then((r) => r.cameras),
  createCamera: (input: CameraInput) =>
    json<{ camera: AdminCamera }>("/api/v1/admin/cameras", { method: "POST", body: JSON.stringify(input) }).then((r) => r.camera),
  updateCamera: (id: string, patch: Partial<CameraInput> & { enabled?: boolean }) =>
    json<{ camera: AdminCamera }>(`/api/v1/admin/cameras/${id}`, { method: "PUT", body: JSON.stringify(patch) }).then(
      (r) => r.camera,
    ),
  deleteCamera: (id: string) => json<undefined>(`/api/v1/admin/cameras/${id}`, { method: "DELETE" }),
  preview: (id: string) => json<PreviewDto>(`/api/v1/admin/cameras/${id}/preview`),
  getBilling: () => json<BillingDto>("/api/v1/admin/billing"),
  billingCheckout: (packageCode: string) =>
    json<{ url?: string; status?: string }>("/api/v1/admin/billing/checkout", {
      method: "POST",
      body: JSON.stringify({ packageCode }),
    }),
  billingPackage: (packageCode: string) =>
    json<{ status: string; packageCode: string }>("/api/v1/admin/billing/package", {
      method: "POST",
      body: JSON.stringify({ packageCode }),
    }),
  billingPortal: () => json<{ url: string }>("/api/v1/admin/billing/portal", { method: "POST" }),
  listGroups: () => json<{ groups: AdminGroup[] }>("/api/v1/admin/groups").then((r) => r.groups),
  createGroup: (input: { name: string; slug: string }) =>
    json<{ group: AdminGroup }>("/api/v1/admin/groups", { method: "POST", body: JSON.stringify(input) }).then((r) => r.group),
  updateGroup: (id: string, patch: { name?: string; slug?: string }) =>
    json<{ group: AdminGroup }>(`/api/v1/admin/groups/${id}`, { method: "PATCH", body: JSON.stringify(patch) }).then((r) => r.group),
  deleteGroup: (id: string) => json<undefined>(`/api/v1/admin/groups/${id}`, { method: "DELETE" }),
  setGroupCameras: (id: string, cameraIds: string[]) =>
    json<undefined>(`/api/v1/admin/groups/${id}/cameras`, { method: "PUT", body: JSON.stringify({ cameraIds }) }),
  getTenant: () =>
    json<{
      tenant: {
        id: string;
        name: string;
        slug: string;
        email?: string;
        packageCode: string;
        cameraLimit: number;
        billingStatus: BillingStatus;
        isPilot: boolean;
        pilotUntil: string | null;
        impersonatedBy?: string | null;
      };
    }>("/api/v1/admin/tenant").then((r) => r.tenant),
  internalMe: () => json<{ email: string }>("/api/v1/internal/me"),
  listInternalTenants: (query = "") =>
    json<{ tenants: InternalTenant[] }>(
      `/api/v1/internal/tenants${query.trim() ? `?q=${encodeURIComponent(query.trim())}` : ""}`,
    ).then((r) => r.tenants),
  createInternalTenant: (input: {
    name: string;
    slug: string;
    email: string;
    packageCode: string;
    isPilot: boolean;
  }) =>
    json<CreateInternalTenantResult>("/api/v1/internal/tenants", {
      method: "POST",
      body: JSON.stringify(input),
    }),
  impersonateTenant: (id: string) =>
    json<{ tenant: { id: string; name: string; slug: string }; user: { email: string } }>(
      `/api/v1/internal/tenants/${id}/impersonate`,
      { method: "POST" },
    ),
  stopImpersonation: () =>
    json<undefined>("/api/v1/internal/impersonation/stop", { method: "POST" }),
};