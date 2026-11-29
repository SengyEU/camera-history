#!/usr/bin/env node
// Destructive demo reset. Deletes the legacy demo tenants, purges their MinIO
// objects, repurposes Marek's owner tenant as the public demo, and seeds the
// three public NPS cameras.
//
// Usage:
//   node scripts/reset-demo.mjs --dry-run
//   node scripts/reset-demo.mjs --yes
import { readFileSync } from "node:fs";
import { Client as Pg } from "pg";
import { Client as Minio } from "minio";
import { DEMO_TENANT, DEMO_CAMERAS, DEMO_GROUP } from "./demo-config.mjs";

const env = {};
for (const line of readFileSync(new URL("../.env", import.meta.url), "utf8").split("\n")) {
  const m = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
  if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, "");
}

const dry = !process.argv.includes("--yes");
const OLD_SLUGS = ["alpine-summit", "demo-resort", "harbor-kite"];
const db = new Pg({ connectionString: env.DATABASE_URL });
await db.connect();

const minio = new Minio({
  endPoint: env.MINIO_ENDPOINT,
  port: Number(env.MINIO_PORT ?? "9000"),
  useSSL: env.MINIO_USE_SSL === "true",
  accessKey: env.MINIO_ACCESS_KEY,
  secretKey: env.MINIO_SECRET_KEY,
});
const bucket = env.MINIO_BUCKET ?? "org";

async function countObjects(prefix) {
  let count = 0;
  const stream = minio.listObjectsV2(bucket, prefix, true);
  for await (const _ of stream) count += 1;
  return count;
}

async function removePrefix(prefix) {
  const keys = [];
  const stream = minio.listObjectsV2(bucket, prefix, true);
  for await (const obj of stream) keys.push(obj.name);
  if (dry) return keys.length;
  for (let i = 0; i < keys.length; i += 500) {
    await minio.removeObjects(bucket, keys.slice(i, i + 500));
  }
  const remaining = await countObjects(prefix);
  if (remaining > 0) throw new Error(`MinIO purge left ${remaining} objects under ${prefix}`);
  return keys.length;
}

console.log(dry ? "DRY RUN — no changes\n" : "RESET — changes will be applied\n");

for (const slug of OLD_SLUGS) {
  const { rows: tenants } = await db.query("SELECT id FROM tenants WHERE slug = $1", [slug]);
  if (tenants.length === 0) {
    console.log(`- ${slug}: tenant not found, skip`);
    continue;
  }
  const { rows: stats } = await db.query(
    `SELECT count(i.id)::int AS images, coalesce(sum(i.size_bytes), 0)::bigint AS bytes
       FROM images i
       JOIN cameras c ON c.id = i.camera_id
      WHERE c.tenant_id = $1`,
    [tenants[0].id],
  );
  const objects = await removePrefix(`org/${slug}/`);
  console.log(`- ${slug}: ${stats[0].images} DB images, ${objects} MinIO objects (${stats[0].bytes} bytes)`);
  if (!dry) {
    const deleted = await db.query("DELETE FROM tenants WHERE id = $1", [tenants[0].id]);
    console.log(`  tenant deleted: ${deleted.rowCount}`);
  }
}

const { rows: demoRows } = await db.query(
  "SELECT id, slug FROM tenants WHERE slug = ANY($1::text[]) ORDER BY slug",
  [[DEMO_TENANT.slug, DEMO_TENANT.legacySlug]],
);
if (demoRows.length === 0) {
  throw new Error(
    `Neither ${DEMO_TENANT.slug} nor ${DEMO_TENANT.legacySlug} tenant exists; create the owner account first`,
  );
}
if (demoRows.length > 1) {
  throw new Error(`Both ${DEMO_TENANT.slug} and ${DEMO_TENANT.legacySlug} tenants exist; resolve the slug conflict first`);
}
const demo = demoRows[0];
console.log(`\nDemo tenant: ${demo.slug} (${demo.id})`);

if (!dry) {
  await db.query(
    `UPDATE tenants
        SET name = $1, slug = $2, package_code = $3, is_pilot = $4, pilot_until = $5, updated_at = now()
      WHERE id = $6`,
    [DEMO_TENANT.name, DEMO_TENANT.slug, DEMO_TENANT.packageCode, DEMO_TENANT.isPilot, new Date(DEMO_TENANT.pilotUntil), demo.id],
  );
}

const cameraIds = new Map();
for (const cam of DEMO_CAMERAS) {
  if (dry) {
    console.log(`  camera: ${cam.name} (${cam.slug}) -> ${cam.feedUrl}`);
    continue;
  }
  const { rows } = await db.query(
    `INSERT INTO cameras
       (tenant_id, name, slug, feed_type, feed_url, feed_config, interval_minutes,
        active_from, active_to, timezone, enabled, theme, time_format, latitude,
        longitude, daylight_only, show_night, status)
     VALUES ($1,$2,$3,$4,$5,'{}'::jsonb,60,'00:00','23:59',$6,true,'light','12h',$7,$8,true,false,'operational')
     ON CONFLICT (tenant_id, slug) DO UPDATE
       SET name = EXCLUDED.name,
           feed_type = EXCLUDED.feed_type,
           feed_url = EXCLUDED.feed_url,
           timezone = EXCLUDED.timezone,
           latitude = EXCLUDED.latitude,
           longitude = EXCLUDED.longitude,
           daylight_only = EXCLUDED.daylight_only,
           enabled = EXCLUDED.enabled,
           updated_at = now()
     RETURNING id`,
    [demo.id, cam.name, cam.slug, cam.feedType, cam.feedUrl, cam.timezone, cam.latitude, cam.longitude],
  );
  cameraIds.set(cam.name, rows[0].id);
  console.log(`  camera upserted: ${cam.name} (${rows[0].id})`);
}

if (dry) {
  console.log(`  group: ${DEMO_GROUP.name} (${DEMO_GROUP.slug}) with ${DEMO_GROUP.cameras.length} cameras`);
} else {
  const { rows: groupRows } = await db.query(
    `INSERT INTO camera_groups (tenant_id, name, slug)
     VALUES ($1,$2,$3)
     ON CONFLICT (tenant_id, slug) DO UPDATE SET name = EXCLUDED.name
     RETURNING id`,
    [demo.id, DEMO_GROUP.name, DEMO_GROUP.slug],
  );
  const groupId = groupRows[0].id;
  await db.query("DELETE FROM camera_group_members WHERE camera_group_id = $1", [groupId]);
  for (const [position, name] of DEMO_GROUP.cameras.entries()) {
    const cameraId = cameraIds.get(name);
    if (!cameraId) throw new Error(`Group references missing camera ${name}`);
    await db.query(
      `INSERT INTO camera_group_members (camera_group_id, camera_id, position)
       VALUES ($1,$2,$3)`,
      [groupId, cameraId, position],
    );
  }
  console.log(`  group upserted: ${DEMO_GROUP.name} (${groupId}) with ${DEMO_GROUP.cameras.length} cameras`);
}

console.log(
  `\nDemo URL: https://camera-history.com/group/${DEMO_TENANT.slug}/${DEMO_GROUP.slug}?theme=midnight`,
);
if (dry) console.log("Dry run — nothing changed. Re-run with --yes to apply.");
await db.end();
