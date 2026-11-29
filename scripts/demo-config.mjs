// Single source of truth for the public demo tenant.
// Used by scripts/reset-demo.mjs (destructive one-off reset) and
// scripts/seed-demo.mjs (idempotent API seeder).

export const DEMO_TENANT = {
  name: "Camera History Demo",
  slug: "demo",
  legacySlug: "sengyeu",
  email: "marek@camera-history.com",
  packageCode: "starter",
  isPilot: true,
  pilotUntil: "2028-12-31T23:59:59Z",
};

export const DEMO_CAMERAS = [
  {
    name: "Longs Peak",
    slug: "longs-peak",
    feedType: "static_url",
    feedUrl: "https://www.nps.gov/webcams-romo/longs_peak.jpg",
    timezone: "America/Denver",
    latitude: 40.255,
    longitude: -105.615,
    daylightOnly: true,
  },
  {
    name: "Malaquite Beach",
    slug: "malaquite-beach",
    feedType: "static_url",
    feedUrl: "https://www.nps.gov/webcams-pais/camera.jpg",
    timezone: "America/Chicago",
    latitude: 27.4236,
    longitude: -97.2875,
    daylightOnly: true,
  },
  {
    name: "Lake McDonald",
    slug: "lake-mcdonald",
    feedType: "static_url",
    feedUrl: "https://www.nps.gov/webcams-glac/LakeMcDonald1.jpg",
    timezone: "America/Denver",
    latitude: 48.602,
    longitude: -113.877,
    daylightOnly: true,
  },
];

export const DEMO_GROUP = {
  name: "Live demo",
  slug: "live",
  cameras: ["Longs Peak", "Malaquite Beach", "Lake McDonald"],
};
