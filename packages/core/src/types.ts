import type { PackageCode } from "./billing.js";
import type { ThemeColors } from "./themes.js";

export type FeedType =
  | "static_url"
  | "mjpeg"
  | "hls"
  | "rtsp"
  | "custom"
  | "ipcamlive"
  | "whatsupcams";
export type UserRole = "owner" | "admin";
export type CameraStatus = "operational" | "delayed" | "offline";
export type TimeFormat = "12h" | "24h";
export type BillingStatus = "none" | "active" | "past_due" | "unpaid" | "canceled";

export interface Tenant {
  id: string;
  slug: string;
  name: string;
  packageCode: PackageCode;
  stripeCustomerId: string | null;
  stripeSubscriptionId: string | null;
  billingStatus: BillingStatus;
  billingGraceUntil: Date | null;
  isPilot: boolean;
  pilotUntil: Date | null;
  createdAt: Date;
}

export interface BillingPatch {
  stripeCustomerId?: string | null;
  stripeSubscriptionId?: string | null;
  billingStatus?: BillingStatus;
  billingGraceUntil?: Date | null;
  packageCode?: PackageCode;
}

export interface User {
  id: string;
  tenantId: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  emailVerifiedAt: Date | null;
  welcomeSentAt: Date | null;
  passwordChangedAt: Date | null;
}

export interface Camera {
  id: string;
  tenantId: string;
  name: string;
  slug: string;
  feedType: FeedType;
  feedUrl: string;
  feedConfig: Record<string, unknown>;
  intervalMinutes: number;
  activeFrom: string;
  activeTo: string;
  timezone: string;
  enabled: boolean;
  theme: string;
  themeColors: ThemeColors | null;
  timeFormat: TimeFormat;
  latitude: number | null;
  longitude: number | null;
  daylightOnly: boolean;
  showNight: boolean;
  lastCaptureAt: Date | null;
  lastError: string | null;
  status: CameraStatus;
}

export interface ImageRecord {
  id: string;
  cameraId: string;
  timestamp: Date;
  storageKey: string;
  sizeBytes: number;
}

export interface PublicCamera {
  id: string;
  name: string;
  slug: string;
  theme: string;
  themeColors: ThemeColors | null;
  timezone: string;
  timeFormat: TimeFormat;
  retentionMonths: number;
  latitude: number | null;
  longitude: number | null;
  showNight: boolean;
}

export interface NewTenant {
  name: string;
  slug: string;
  packageCode?: PackageCode;
  billingStatus?: BillingStatus;
  billingGraceUntil?: Date | null;
  isPilot?: boolean;
  pilotUntil?: Date | null;
}

export interface NewUser {
  tenantId: string;
  email: string;
  passwordHash: string;
  role?: UserRole;
}

export interface NewCamera {
  name: string;
  slug?: string;
  feedType: FeedType;
  feedUrl: string;
  feedConfig?: Record<string, unknown>;
  intervalMinutes: number;
  activeFrom: string;
  activeTo: string;
  timezone: string;
  enabled?: boolean;
  theme?: string;
  themeColors?: ThemeColors | null;
  timeFormat?: TimeFormat;
  latitude?: number | null;
  longitude?: number | null;
  daylightOnly?: boolean;
  showNight?: boolean;
}

export interface CameraPatch {
  name?: string;
  slug?: string;
  feedType?: FeedType;
  feedUrl?: string;
  feedConfig?: Record<string, unknown>;
  intervalMinutes?: number;
  activeFrom?: string;
  activeTo?: string;
  timezone?: string;
  enabled?: boolean;
  theme?: string;
  themeColors?: ThemeColors | null;
  timeFormat?: TimeFormat;
  latitude?: number | null;
  longitude?: number | null;
  daylightOnly?: boolean;
  showNight?: boolean;
  lastCaptureAt?: Date | null;
  lastError?: string | null;
  status?: CameraStatus;
}

export interface NewImage {
  cameraId: string;
  timestamp: Date;
  storageKey: string;
  sizeBytes: number;
}

export interface CameraGroup {
  id: string;
  tenantId: string;
  name: string;
  slug: string;
}

export interface NewCameraGroup {
  name: string;
  slug: string;
}

export interface AdminCameraGroup {
  id: string;
  name: string;
  slug: string;
  cameraIds: string[];
}

export interface PublicGroupCamera {
  id: string;
  name: string;
  theme: string;
  themeColors: ThemeColors | null;
  timezone: string;
  timeFormat: TimeFormat;
  retentionMonths: number;
  showNight: boolean;
}

export interface PublicGroupWithCameras {
  group: { id: string; name: string; slug: string };
  cameras: PublicGroupCamera[];
}