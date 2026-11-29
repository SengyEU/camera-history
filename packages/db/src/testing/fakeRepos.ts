import { randomUUID } from "node:crypto";
import type {
  AdminCameraGroup,
  BillingPatch,
  BillingStatus,
  Camera,
  CameraGroup,
  CameraPatch,
  ImageRecord,
  Lead,
  LeadActivity,
  LeadPatch,
  NewCamera,
  NewCameraGroup,
  NewImage,
  NewLead,
  NewLeadActivity,
  NewTenant,
  NewUser,
  PublicCamera,
  PublicGroupWithCameras,
  Tenant,
  User,
} from "@ch/core";
import { DEFAULT_PACKAGE, RETENTION_MONTHS, isTenantBillable, slugify } from "@ch/core";
import type { Repos } from "../repos.types.js";

export interface FakeDb {
  tenants: Tenant[];
  users: User[];
  cameras: Camera[];
  images: ImageRecord[];
  cameraGroups: CameraGroup[];
  cameraGroupMembers: { cameraGroupId: string; cameraId: string; position: number }[];
  emailVerificationTokens: {
    id: string;
    userId: string;
    tokenHash: string;
    expiresAt: Date;
    usedAt: Date | null;
    createdAt: Date;
  }[];
  passwordResetTokens: {
    id: string;
    userId: string;
    tokenHash: string;
    expiresAt: Date;
    usedAt: Date | null;
    createdAt: Date;
  }[];
  leads: Lead[];
  leadActivities: LeadActivity[];
}

export function createFakeRepos(seed: Partial<FakeDb> = {}): Repos & { db: FakeDb } {
  const db: FakeDb = {
    tenants: seed.tenants ?? [],
    users: seed.users ?? [],
    cameras: seed.cameras ?? [],
    images: seed.images ?? [],
    cameraGroups: seed.cameraGroups ?? [],
    cameraGroupMembers: seed.cameraGroupMembers ?? [],
    emailVerificationTokens: seed.emailVerificationTokens ?? [],
    passwordResetTokens: seed.passwordResetTokens ?? [],
    leads: seed.leads ?? [],
    leadActivities: seed.leadActivities ?? [],
  };

  const repos: Repos = {
    async createTenant(input: NewTenant): Promise<Tenant> {
      const tenant: Tenant = {
        id: randomUUID(),
        slug: input.slug,
        name: input.name,
        packageCode: input.packageCode ?? DEFAULT_PACKAGE,
        stripeCustomerId: null,
        stripeSubscriptionId: null,
        billingStatus: input.billingStatus ?? "none",
        billingGraceUntil: input.billingGraceUntil ?? null,
        isPilot: input.isPilot ?? false,
        pilotUntil: input.pilotUntil ?? null,
        createdAt: new Date(),
      };
      db.tenants.push(tenant);
      return tenant;
    },
    async createTenantWithUser({ tenant: tenantInput, user: userInput }) {
      const tenant: Tenant = {
        id: randomUUID(),
        slug: tenantInput.slug,
        name: tenantInput.name,
        packageCode: tenantInput.packageCode ?? DEFAULT_PACKAGE,
        stripeCustomerId: null,
        stripeSubscriptionId: null,
        billingStatus: tenantInput.billingStatus ?? "none",
        billingGraceUntil: tenantInput.billingGraceUntil ?? null,
        isPilot: tenantInput.isPilot ?? false,
        pilotUntil: tenantInput.pilotUntil ?? null,
        createdAt: new Date(),
      };
      const user: User = {
        id: randomUUID(),
        tenantId: tenant.id,
        email: userInput.email,
        passwordHash: userInput.passwordHash,
        role: userInput.role ?? "owner",
        emailVerifiedAt: null,
        welcomeSentAt: null,
        passwordChangedAt: null,
      };
      db.tenants.push(tenant);
      db.users.push(user);
      return { tenant, user };
    },
    async getTenantById(id: string) {
      return db.tenants.find((t) => t.id === id) ?? null;
    },
    async getTenantBySlug(slug: string) {
      return db.tenants.find((t) => t.slug === slug) ?? null;
    },
    async listTenantsWithOwners(query = "") {
      const q = query.trim().toLowerCase();
      return db.tenants
        .filter((tenant) => {
          if (!q) return true;
          const owner = db.users.find((user) => user.tenantId === tenant.id);
          return (
            tenant.name.toLowerCase().includes(q) ||
            tenant.slug.toLowerCase().includes(q) ||
            (owner?.email.toLowerCase().includes(q) ?? false)
          );
        })
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
        .slice(0, 50)
        .map((tenant) => {
          const owner = db.users.find((user) => user.tenantId === tenant.id) ?? null;
          return {
            id: tenant.id,
            name: tenant.name,
            slug: tenant.slug,
            packageCode: tenant.packageCode,
            isPilot: tenant.isPilot,
            pilotUntil: tenant.pilotUntil,
            billingStatus: tenant.billingStatus,
            ownerEmail: owner?.email ?? null,
            cameraCount: db.cameras.filter((camera) => camera.tenantId === tenant.id).length,
            createdAt: tenant.createdAt,
          };
        });
    },
    async getTenantOwner(tenantId: string) {
      return db.users.find((user) => user.tenantId === tenantId) ?? null;
    },
    async createUser(input: NewUser): Promise<User> {
      const user: User = {
        id: randomUUID(),
        tenantId: input.tenantId,
        email: input.email,
        passwordHash: input.passwordHash,
        role: input.role ?? "owner",
        emailVerifiedAt: null,
        welcomeSentAt: null,
        passwordChangedAt: null,
      };
      db.users.push(user);
      return user;
    },
    async getUserById(id: string) {
      return db.users.find((u) => u.id === id) ?? null;
    },
    async getUserByEmail(email: string) {
      return db.users.find((u) => u.email === email) ?? null;
    },
    async updateUserPassword(id: string, passwordHash: string) {
      const user = db.users.find((u) => u.id === id);
      if (user) {
        user.passwordHash = passwordHash;
        user.passwordChangedAt = new Date();
      }
    },
    async markEmailVerified(id: string, at: Date) {
      const user = db.users.find((u) => u.id === id);
      if (!user) return null;
      user.emailVerifiedAt = at;
      return user;
    },
    async markWelcomeSent(id: string, at: Date) {
      const user = db.users.find((u) => u.id === id);
      if (user) user.welcomeSentAt = at;
    },
    async deleteEmailVerificationTokensForUser(userId: string) {
      db.emailVerificationTokens = db.emailVerificationTokens.filter((t) => t.userId !== userId);
    },
    async createEmailVerificationToken({ userId, tokenHash, expiresAt }) {
      db.emailVerificationTokens.push({
        id: randomUUID(),
        userId,
        tokenHash,
        expiresAt,
        usedAt: null,
        createdAt: new Date(),
      });
    },
    async consumeEmailVerificationToken(tokenHash, now) {
      const token = db.emailVerificationTokens.find(
        (t) => t.tokenHash === tokenHash && !t.usedAt && t.expiresAt > now,
      );
      if (!token) return null;
      token.usedAt = now;
      return { userId: token.userId };
    },
    async deletePasswordResetTokensForUser(userId: string) {
      db.passwordResetTokens = db.passwordResetTokens.filter((t) => t.userId !== userId);
    },
    async createPasswordResetToken({ userId, tokenHash, expiresAt }) {
      db.passwordResetTokens.push({
        id: randomUUID(),
        userId,
        tokenHash,
        expiresAt,
        usedAt: null,
        createdAt: new Date(),
      });
    },
    async consumePasswordResetToken(tokenHash, now) {
      const token = db.passwordResetTokens.find(
        (t) => t.tokenHash === tokenHash && !t.usedAt && t.expiresAt > now,
      );
      if (!token) return null;
      token.usedAt = now;
      return { userId: token.userId };
    },
    async createCamera(tenantId: string, input: NewCamera): Promise<Camera> {
      const camera: Camera = {
        id: randomUUID(),
        tenantId,
        name: input.name,
        slug: input.slug ?? slugify(input.name),
        feedType: input.feedType,
        feedUrl: input.feedUrl,
        feedConfig: input.feedConfig ?? {},
        intervalMinutes: input.intervalMinutes,
        activeFrom: input.activeFrom,
        activeTo: input.activeTo,
        timezone: input.timezone,
        enabled: input.enabled ?? true,
        theme: input.theme ?? "light",
        themeColors: input.themeColors ?? null,
        timeFormat: input.timeFormat ?? "12h",
        latitude: input.latitude ?? null,
        longitude: input.longitude ?? null,
        daylightOnly: input.daylightOnly ?? false,
        showNight: input.showNight ?? false,
        lastCaptureAt: null,
        lastError: null,
        status: "operational",
      };
      db.cameras.push(camera);
      return camera;
    },
    async createCameraWithLimit(tenantId, input, limit) {
      const cameraCount = db.cameras.filter((c) => c.tenantId === tenantId).length;
      if (cameraCount >= limit) return { camera: null, cameraCount };
      return { camera: await this.createCamera(tenantId, input) };
    },
    async getCameraById(id: string) {
      return db.cameras.find((c) => c.id === id) ?? null;
    },
    async listCameras(tenantId: string) {
      return db.cameras.filter((c) => c.tenantId === tenantId);
    },
    async updateCamera(id: string, patch: CameraPatch) {
      const idx = db.cameras.findIndex((c) => c.id === id);
      if (idx === -1) return null;
      const updated: Camera = { ...db.cameras[idx]!, ...patch, id };
      db.cameras[idx] = updated;
      return updated;
    },
    async deleteCamera(id: string) {
      db.cameras = db.cameras.filter((c) => c.id !== id);
      db.images = db.images.filter((i) => i.cameraId !== id);
    },
    async listEnabledCameras(now: Date) {
      return db.cameras.filter((c) => {
        const tenant = db.tenants.find((t) => t.id === c.tenantId);
        return c.enabled && tenant !== undefined && isTenantBillable(tenant, now);
      });
    },
    async getPublicCamera(cameraId: string): Promise<PublicCamera | null> {
      const cam = db.cameras.find((c) => c.id === cameraId);
      if (!cam || !cam.enabled) return null;
      const tenant = db.tenants.find((t) => t.id === cam.tenantId);
      if (tenant && ["unpaid", "canceled"].includes(tenant.billingStatus)) return null;
      return {
        id: cam.id,
        name: cam.name,
        slug: cam.slug,
        theme: cam.theme,
        themeColors: cam.themeColors ?? null,
        timezone: cam.timezone,
        timeFormat: cam.timeFormat,
        retentionMonths: RETENTION_MONTHS,
        latitude: cam.latitude,
        longitude: cam.longitude,
        showNight: cam.showNight,
      };
    },
    async getPublicCameraBySlug(
      tenantSlug: string,
      cameraSlug: string,
    ): Promise<PublicCamera | null> {
      const tenant = db.tenants.find((t) => t.slug === tenantSlug);
      if (!tenant || ["unpaid", "canceled"].includes(tenant.billingStatus)) return null;
      const cam = db.cameras.find(
        (c) => c.tenantId === tenant.id && c.slug === cameraSlug && c.enabled,
      );
      if (!cam) return null;
      return {
        id: cam.id,
        name: cam.name,
        slug: cam.slug,
        theme: cam.theme,
        themeColors: cam.themeColors ?? null,
        timezone: cam.timezone,
        timeFormat: cam.timeFormat,
        retentionMonths: RETENTION_MONTHS,
        latitude: cam.latitude,
        longitude: cam.longitude,
        showNight: cam.showNight,
      };
    },
    async listPublicCamerasByTenantSlug(tenantSlug: string) {
      const tenant = db.tenants.find((t) => t.slug === tenantSlug);
      if (!tenant || ["unpaid", "canceled"].includes(tenant.billingStatus)) return null;
      return db.cameras
        .filter((c) => c.tenantId === tenant.id && c.enabled)
        .map((c) => ({ id: c.id, name: c.name, slug: c.slug }))
        .sort((a, b) => a.name.localeCompare(b.name));
    },
    async listPublicGroupsByTenantSlug(tenantSlug: string) {
      const tenant = db.tenants.find((t) => t.slug === tenantSlug);
      if (!tenant || ["unpaid", "canceled"].includes(tenant.billingStatus)) return null;
      return db.cameraGroups
        .filter((g) => g.tenantId === tenant.id)
        .map((group) => {
          const cameraCount = db.cameraGroupMembers.filter((m) => {
            if (m.cameraGroupId !== group.id) return false;
            const camera = db.cameras.find((c) => c.id === m.cameraId);
            return Boolean(camera?.enabled);
          }).length;
          return { id: group.id, name: group.name, slug: group.slug, cameraCount };
        })
        .filter((group) => group.cameraCount > 0)
        .sort((a, b) => a.name.localeCompare(b.name));
    },
    async insertImage(input: NewImage): Promise<ImageRecord> {
      const rec: ImageRecord = {
        id: randomUUID(),
        cameraId: input.cameraId,
        timestamp: input.timestamp,
        storageKey: input.storageKey,
        sizeBytes: input.sizeBytes,
      };
      db.images.push(rec);
      return rec;
    },
    async imagesForCameraDay(cameraId: string, from: Date, to: Date) {
      return db.images
        .filter((i) => i.cameraId === cameraId)
        .filter((i) => {
          const ts = i.timestamp.getTime();
          return ts >= from.getTime() && ts < to.getTime();
        })
        .sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
    },
    async getImageById(id: string) {
      return db.images.find((i) => i.id === id) ?? null;
    },
    async latestImageForCamera(cameraId: string) {
      return (
        db.images
          .filter((i) => i.cameraId === cameraId)
          .sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime())[0] ?? null
      );
    },
    async listImagesBefore(cutoff: Date, limit: number) {
      return db.images
        .filter((i) => i.timestamp.getTime() < cutoff.getTime())
        .sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime())
        .slice(0, limit)
        .map((i) => ({ id: i.id, storageKey: i.storageKey }));
    },
    async deleteImages(ids: string[]) {
      const wanted = new Set(ids);
      db.images = db.images.filter((i) => !wanted.has(i.id));
    },
    async listImagesForCamera(cameraId: string) {
      return db.images
        .filter((i) => i.cameraId === cameraId)
        .map((i) => ({ id: i.id, storageKey: i.storageKey }));
    },
    async countCameras(tenantId: string) {
      return db.cameras.filter((c) => c.tenantId === tenantId).length;
    },
    async usageStats(tenantId: string) {
      const cameraIds = new Set(db.cameras.filter((c) => c.tenantId === tenantId).map((c) => c.id));
      const owned = db.images.filter((i) => cameraIds.has(i.cameraId));
      if (owned.length === 0) return { usageBytes: 0, spanDays: 0 };
      const usageBytes = owned.reduce((sum, i) => sum + i.sizeBytes, 0);
      const times = owned.map((i) => i.timestamp.getTime());
      const spanDays = Math.max(1, Math.ceil((Math.max(...times) - Math.min(...times)) / 86_400_000));
      return { usageBytes, spanDays };
    },
    async cameraStats(tenantId: string) {
      const cameraIds = new Set(db.cameras.filter((c) => c.tenantId === tenantId).map((c) => c.id));
      const stats = new Map<
        string,
        { imageCount: number; totalBytes: number; firstCaptureAt: string | null; lastCaptureAt: string | null }
      >();
      for (const cameraId of cameraIds) {
        const owned = db.images.filter((i) => i.cameraId === cameraId);
        if (owned.length === 0) continue;
        const times = owned.map((i) => i.timestamp.getTime());
        stats.set(cameraId, {
          imageCount: owned.length,
          totalBytes: owned.reduce((sum, i) => sum + i.sizeBytes, 0),
          firstCaptureAt: new Date(Math.min(...times)).toISOString(),
          lastCaptureAt: new Date(Math.max(...times)).toISOString(),
        });
      }
      return stats;
    },
    async setTenantCamerasEnabled(tenantId: string, enabled: boolean) {
      for (let i = 0; i < db.cameras.length; i += 1) {
        if (db.cameras[i]!.tenantId === tenantId) db.cameras[i] = { ...db.cameras[i]!, enabled };
      }
    },
    async setBillingState(tenantId: string, patch: BillingPatch) {
      const idx = db.tenants.findIndex((t) => t.id === tenantId);
      if (idx === -1) return null;
      const updated: Tenant = { ...db.tenants[idx]!, ...patch, id: tenantId };
      db.tenants[idx] = updated;
      return updated;
    },
    async listTenantsByBillingStatus(status: BillingStatus) {
      return db.tenants.filter((t) => t.billingStatus === status);
    },
    async createGroup(tenantId: string, input: NewCameraGroup): Promise<CameraGroup> {
      const group: CameraGroup = { id: randomUUID(), tenantId, name: input.name, slug: input.slug };
      db.cameraGroups.push(group);
      return group;
    },
    async listGroups(tenantId: string): Promise<AdminCameraGroup[]> {
      return db.cameraGroups
        .filter((g) => g.tenantId === tenantId)
        .map((g) => ({
          id: g.id,
          name: g.name,
          slug: g.slug,
          cameraIds: db.cameraGroupMembers
            .filter((m) => m.cameraGroupId === g.id)
            .sort((a, b) => a.position - b.position)
            .map((m) => m.cameraId),
        }));
    },
    async getGroup(id: string) {
      return db.cameraGroups.find((g) => g.id === id) ?? null;
    },
    async updateGroup(id: string, patch: { name?: string; slug?: string }) {
      const idx = db.cameraGroups.findIndex((g) => g.id === id);
      if (idx === -1) return null;
      const updated: CameraGroup = { ...db.cameraGroups[idx]!, ...patch, id };
      db.cameraGroups[idx] = updated;
      return updated;
    },
    async deleteGroup(id: string) {
      db.cameraGroups = db.cameraGroups.filter((g) => g.id !== id);
      db.cameraGroupMembers = db.cameraGroupMembers.filter((m) => m.cameraGroupId !== id);
    },
    async setGroupCameras(groupId: string, cameraIds: string[]) {
      db.cameraGroupMembers = db.cameraGroupMembers.filter((m) => m.cameraGroupId !== groupId);
      for (const [position, cameraId] of cameraIds.entries()) {
        db.cameraGroupMembers.push({ cameraGroupId: groupId, cameraId, position });
      }
    },
    async getGroupBySlug(tenantSlug: string, groupSlug: string): Promise<PublicGroupWithCameras | null> {
      const tenant = db.tenants.find((t) => t.slug === tenantSlug);
      if (!tenant) return null;
      if (["unpaid", "canceled"].includes(tenant.billingStatus)) return null;
      const group = db.cameraGroups.find((g) => g.tenantId === tenant.id && g.slug === groupSlug);
      if (!group) return null;
      const cams = db.cameraGroupMembers
        .filter((m) => m.cameraGroupId === group.id)
        .sort((a, b) => a.position - b.position)
        .map((m) => db.cameras.find((c) => c.id === m.cameraId))
        .filter((c): c is Camera => !!c && c.enabled)
        .map((c) => ({
          id: c.id,
          name: c.name,
          theme: c.theme,
          themeColors: c.themeColors ?? null,
          timezone: c.timezone,
          timeFormat: c.timeFormat,
          retentionMonths: RETENTION_MONTHS,
          showNight: c.showNight,
        }));
      return { group: { id: group.id, name: group.name, slug: group.slug }, cameras: cams };
    },
    async listLeads() {
      return db.leads
        .slice()
        .sort(
          (a, b) =>
            orderForPriority(a.priority) - orderForPriority(b.priority) ||
            (a.nextFollowUpAt?.getTime() ?? Number.MAX_SAFE_INTEGER) -
              (b.nextFollowUpAt?.getTime() ?? Number.MAX_SAFE_INTEGER) ||
            a.company.localeCompare(b.company),
        )
        .map((lead) => ({ ...lead }));
    },
    async getLead(id) {
      const lead = db.leads.find((item) => item.id === id);
      return lead ? { ...lead } : null;
    },
    async getLeadBySlug(slug) {
      const lead = db.leads.find((item) => item.slug === slug);
      return lead ? { ...lead } : null;
    },
    async createLead(input: NewLead) {
      const now = new Date();
      const lead: Lead = {
        id: randomUUID(),
        slug: input.slug,
        company: input.company,
        website: input.website,
        country: input.country ?? "",
        segment: input.segment ?? "",
        priority: input.priority ?? "medium",
        cameraCount: input.cameraCount ?? 1,
        cameraLocations: input.cameraLocations ?? "",
        packageCode: input.packageCode ?? "solo",
        wordpress: input.wordpress ?? true,
        layout: input.layout ?? "separate-pages",
        feedType: input.feedType ?? "unknown",
        feedUrl: input.feedUrl ?? "",
        archiveable: input.archiveable ?? "maybe",
        archiveReason: input.archiveReason ?? "",
        contactName: input.contactName ?? "",
        email: input.email ?? "",
        phone: input.phone ?? "",
        language: input.language ?? "",
        status: input.status ?? "new",
        source: input.source ?? "",
        sourceUrl: input.sourceUrl ?? "",
        liveCamUrl: input.liveCamUrl ?? "",
        notes: input.notes ?? "",
        lastContactAt: input.lastContactAt ?? null,
        nextFollowUpAt: input.nextFollowUpAt ?? null,
        proposalStatus: input.proposalStatus ?? "none",
        pilotStartedAt: input.pilotStartedAt ?? null,
        pilotEndsAt: input.pilotEndsAt ?? null,
        feedback: input.feedback ?? "",
        caseStudyConsent: input.caseStudyConsent ?? false,
        lostReason: input.lostReason ?? "",
        tenantId: input.tenantId ?? null,
        createdAt: now,
        updatedAt: now,
      };
      db.leads.push(lead);
      return { ...lead };
    },
    async updateLead(id, patch: LeadPatch) {
      const index = db.leads.findIndex((lead) => lead.id === id);
      if (index === -1) return null;
      const current = db.leads[index]!;
      const updated: Lead = {
        ...current,
        ...patch,
        id,
        updatedAt: new Date(),
      };
      db.leads[index] = updated;
      return { ...updated };
    },
    async deleteLead(id) {
      db.leads = db.leads.filter((lead) => lead.id !== id);
      db.leadActivities = db.leadActivities.filter((activity) => activity.leadId !== id);
    },
    async listLeadActivities(leadId) {
      return db.leadActivities
        .filter((activity) => activity.leadId === leadId)
        .sort((a, b) => b.occurredAt.getTime() - a.occurredAt.getTime())
        .map((activity) => ({ ...activity }));
    },
    async createLeadActivity(input: NewLeadActivity) {
      const now = new Date();
      const activity: LeadActivity = {
        id: randomUUID(),
        leadId: input.leadId,
        type: input.type,
        body: input.body ?? "",
        occurredAt: input.occurredAt ?? now,
        createdBy: input.createdBy ?? "",
        createdAt: now,
      };
      db.leadActivities.push(activity);
      return { ...activity };
    },
  };

  return { ...repos, db };
}

function orderForPriority(priority: Lead["priority"]): number {
  return priority === "high" ? 0 : priority === "medium" ? 1 : 2;
}