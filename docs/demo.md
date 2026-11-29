# Veřejné demo

- **Landing:** `https://camera-history.com/#live-demo`
- **Group widget:** `https://camera-history.com/group/demo/live?theme=midnight`
- **Tenant:** `demo` / „Camera History Demo“ (`starter`, `is_pilot=true`, `pilot_until=2028-12-31`)
- **Login:** `marek@camera-history.com` (heslo se nemění)

## Kamery

| Kategorie | Kamera | Zdroj | Timezone |
|---|---|---|---|
| Hory | Longs Peak | `https://www.nps.gov/webcams-romo/longs_peak.jpg` | `America/Denver` |
| Pláž | Malaquite Beach | `https://www.nps.gov/webcams-pais/camera.jpg` | `America/Chicago` |
| Park | Lake McDonald | `https://www.nps.gov/webcams-glac/LakeMcDonald1.jpg` | `America/Denver` |

Všechny jsou `static_url`, interval 60 min, `daylightOnly=true`, group „Live demo“ (`live`).

## Licence

Zdrojem jsou webkamery **National Park Service**. NPS materiál je obecně public domain; u těchto kamer není third-party credit. Na landingu je uvedeno:

> Demo feeds: Rocky Mountain, Padre Island, and Glacier national parks (NPS, public domain).

NPS logo nepoužívej jako branding a nenaznačuj endorsement. NPS arrowhead je součástí snímku Malaquite Beach; nech ho být.

## Reset a seed

Úplný reset (smaže staré demo tenanty, purge MinIO, přejmenuje owner tenant a založí kamery):

```bash
node scripts/reset-demo.mjs --dry-run
node scripts/reset-demo.mjs --yes
```

Idempotentní srovnání existujícího dema přes API:

```bash
API_BASE=https://camera-history.com/api/v1 \
DEMO_PASSWORD='...' \
node scripts/seed-demo.mjs
```

Konfigurace je v `scripts/demo-config.mjs`.

## Poznámky

- Worker nahrává jen billable tenanty. Demo musí mít `is_pilot=true` a neprošlý `pilot_until`, jinak se nic nenahraje.
- Historie se plní reálným capture; žádný syntetický backfill.
- Pilot outreach screenshoty se aktualizují zvlášť, až bude dost záznamů.
