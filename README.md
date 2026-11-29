# Camera History — SaaS

Multi-tenant SaaS pro resorty a skiareály: periodické snímkování venkovních kamer + veřejná embedovatelná historie.

- Capture cadence: **hourly** (one image per camera per hour, fixed at 60 minutes).
- Monorepo: `packages/{core,db,worker,api,web}` (design doc: `docs/superpowers/specs/2026-09-18-camera-history-saas-design.md`)
- UI design system: `docs/design-system.md` (`@ch/design` tokens, Montserrat, `npm run design:check`)
- Stack: TypeScript, Node (Fastify), Postgres (drizzle), MinIO, React (Vite)
- Legacy kód z původní single-camera verze: `legacy/`

## Dev setup

1. `npm install`
2. `docker compose up -d postgres minio` (Postgres :5432, MinIO :9000/API a :9001/console, jen na 127.0.0.1)
3. `npm run db:migrate` (vyžaduje běžící Postgres; nastavení přes `.env` → `.env.example`)
4. `npm run dev:api` (port 3000) a `npm run dev:web` (port 8080, proxy `/api` → API), každý v samostatném terminálu
5. `npm run dev:worker` (capture snímků)

## Checks

```bash
npm run typecheck   # tsc ve všech balíčcích
npm run test        # vitest (core/db/worker/api/web)
npm run lint        # eslint
npm run build       # dist pro core/db/api/worker/web
npm run design:check # design systém: tokeny, fonty, barvy
npm run e2e --workspace @ch/web   # Playwright widget smoke (API mockováno)
```

Integrační testy proti reálnému Postgres se spustí přes `RUN_INTEGRATION=1 npm run test --workspace @ch/api` (jinak jsou přeskočené).

## Embed widgetu

Pokud API a web běží na stejném origin (např. `camera-history.com`), vloží se widget jako iframe:

```html
<iframe
  src="https://camera-history.com/widget/{tenant_slug}/{camera_id}"
  style="width:100%;height:600px;border:0;"
  frameborder="0" allowfullscreen></iframe>
```

Odkaz na konkrétní hodinu lze sestavit přes query parametry `?date=YYYY-MM-DD&hour=HH`.

## M2 — Admin dashboard a feed types

### Admin dashboard

- V deploy verzi admin dashboard běží na `/admin/` (nginx `location /admin/` → `packages/admin/dist/`).
- Lokálně se spustí `npm run dev:admin` na portu **8081** (vite dev server s `base: "/admin/"`, proxy `/api` → API na `127.0.0.1:3000`).

Přihlášení probíhá přes admin endpoints (`/api/v1/admin/...`), JWT access/refresh tokeny se ukládají do httpOnly cookies (`ch_access`, `ch_refresh`).

### Feed types

Podporované feed types (`cameras.feed_type`) a povinné schéma URL (`cameras.feed_url`):

| feed_type | povinné schéma feed_url |
|---|---|
| `static_url` | `http://` nebo `https://` |
| `mjpeg` | `http://` nebo `https://` |
| `hls` | `http://` nebo `https://` |
| `rtsp` | `rtsp://` |
| `custom` | `wss://` |
| `ipcamlive` | alias (`hotelpuntascario`) nebo `http(s)` player URL |
| `whatsupcams` | ID (`si_vogel3`), widget URL nebo `http(s)` stránka kamery |

Adaptér `ipcamlive` si z player stránky při každém capture zjistí aktuální snapshot shard (`sNN.ipcamlive.com`), takže přežije přesun kamery na jiný shard. Adaptér `whatsupcams` bere ID/widget/stránku a použije veřejný `cdn.whatsupcams.com/snapshot/<id>.jpg`. Adaptéry pro `hls` a `rtsp` dekódují stream přes nástroj `ffmpeg` (jehož binárka se volá ze sledovacího procesu). Na serveru proto musí být nainstalovaný:

```bash
sudo apt-get install -y ffmpeg
```

### `cameras.status`

| hodnota | význam |
|---|---|
| `operational` | poslední snímek se podařilo zachytit a uložit (výchozí hodnota) |
| `delayed` | poslední pokus o snímek selhal (po jednom retry s backoffem); do `lastError` se zapíše chyba |
| `offline` | selhání dvou po sobě jdoucích pokusů (kamera už byla `delayed` a selhala znovu) |

## M3 — WordPress plugin

Thin WP plugin, který embeduje widget jako iframe přes shortcode. Zdroj: `packages/wp-plugin/camera-history/`
(čisté PHP, žádný Composer). Není součástí npm workspace.

### Build distribučního ZIP

```bash
node scripts/zip-wp-plugin.mjs   # → packages/wp-plugin/dist/camera-history.zip
```

### Instalace a konfigurace (manuální smoke, mimo repo)

1. Nahrajte `packages/wp-plugin/dist/camera-history.zip` přes **Plugins → Add New → Upload Plugin** a aktivujte.
2. **Settings → Camera History**: vyplňte API URL (např. `https://camera-history.com`), e-mail a heslo
   do SaaS admin účtu a tenant slug.
3. Vyberte kameru z dropdownu (seznam z `GET /api/v1/admin/cameras`) a zkopírujte shortcode
   `[camera-history camera="…"]`.
4. Vložte shortcode do stránky/příspěvku. Volitelné atributy: `width` (100%), `height` (600), `theme`.

### Testy pluginu

```bash
php packages/wp-plugin/test/harness.php   # stub harness clienta + shortcodu (bez PHPUnit/WP)
php -l packages/wp-plugin/camera-history/*.php packages/wp-plugin/camera-history/includes/*.php
```
## M4 — Billing (Stripe, camera-count packages)

Platba je za **balíček podle počtu kamer**, ne za jednotlivou kameru. Každý balíček obsahuje
**12 měsíců historie**. Ceny jsou měsíční, v EUR a včetně DPH.

| Balíček | Max. kamer | Cena / měsíc |
|---|---:|---:|
| Solo | 1 | €7.99 |
| Starter | 3 | €13.99 |
| Plus | 5 | €19.99 |
| Pro | 10 | €29.99 |
| Network | 25 | €49.99 |

Stripe model: **jedna subscription na tenanta s jednou package cenou a quantity 1**. Změna balíčku
mění price subscription itemu; žádný hodinový sync quantities už neexistuje. Checkout vytváří jednu
položku, bez trialu. Limit kamer se vynucuje v API transakcí; čtvrtá kamera na Starteru vrátí
`409 camera_limit_reached`. Downgrade je blokovaný, dokud zákazník nesmaže kamery
(`409 camera_limit_exceeded`). Smazání kamery smaže i její historii a uvolní slot.

Billing stránka ukazuje aktuální balíček, cenu, `X / Y` kamer, obsazenost a karty všech balíčků.
Faktury, cancel a resume zůstávají ve Stripe portálu; změna balíčku je v aplikaci.

### Zapnutí sandboxu

1. `node --env-file=.env scripts/seed-stripe.mjs` — vytvoří produkt, 5 package cen a archivuje staré retenční ceny.
2. Do `.env` zkopíruj `STRIPE_PRICE_SOLO` … `STRIPE_PRICE_NETWORK`, `STRIPE_PORTAL_CONFIG_ID`
   a nastav `STRIPE_ENABLED=true`. Staré `STRIPE_PRICE_0_5`…`36` smaž.
3. Stripe → Developers → Webhooks → endpoint `https://camera-history.com/api/v1/billing/webhook`
   s událostmi `checkout.session.completed`, `customer.subscription.updated`,
   `customer.subscription.deleted`; nastav `STRIPE_WEBHOOK_SECRET`.
4. Restartuj API/worker (`docker compose build api worker && docker compose up -d api worker`).
   API při startu aplikuje migraci `0011`. Přidej kameru a v Billingu klikni na **Start billing**.
5. **Trial neexistuje.** Pilotní účty jsou zdarma; samoobsluha platí od prvního dne.

Managed Payments / Stripe Tax je zapnuté; produkt má tax code `txcd_10103001` (SaaS, business use).
Ceny jsou uvedené **včetně DPH**; Stripe z nich daň vypočte a odvede.

### Pilotní účty

Pilotní design partneři jsou zdarma a neprocházejí checkoutem. Platby se vypínají v DB:

```sql
UPDATE tenants
SET is_pilot = true, pilot_until = '2027-04-01', package_code = 'network'
WHERE slug = 'nazev-tenanta';
```

- `is_pilot` — checkout vrátí `409 pilot_account`, billing stránka ukáže pilot stav.
- `package_code` — i pilot má balíček, aby platil limit kamer; `network` je bezpečný default pro flexibilitu.
- `pilot_until` — konec pilotu; po něm přepni `is_pilot = false` a nech ho projít checkoutem.
  Žádný `trial_claimed_at` už neexistuje.

Sekce „Who is using Camera History“ na landingu je ručně psaný obsah, ne data z DB.
Přidává se v `packages/site/src/pilots.ts` (jméno, popisek, odkaz, screenshot) a screenshoty
patří do `packages/site/public/pilots/`. Dokud je pole prázdné, sekce se vůbec nezobrazí.

### Hard stop

`past_due` + 7 dní grace (`BILLING_GRACE_DAYS`) → worker zruší subscription a tenant přejde do
`canceled`. Widget a captures se zastaví, ale kamery a historie zůstanou v dashboardu. Pokud se
platba během grace opraví, webhook `active` vrátí stav na `active` a vše pokračuje.
Starší snímky než 12 měsíců maže denní retention job z DB i MinIO; selhání objektu se loguje jako orphan.

## M5 — Widget themes

Presetová témata widgetu: `light` (výchozí), `dark`, `forest`, `midnight`. Téma se nastavuje per kamera
v adminu (dropdown v editoru kamery). Embed URL `?theme=midnight` přebije téma kamery; neznámé hodnoty
spadnou na téma kamery. WP plugin shortcode `theme="dark"` už tento parametr přidává (viz M3).

## M6 — Nasazení (docker compose)

### Build a start

```bash
docker compose build
docker compose up -d
```

Servisy: `postgres` + `minio` (infra, porty jen na 127.0.0.1), `api` (127.0.0.1:3000, migrace DB při startu),
`worker` (capture, bez portu), `web` (127.0.0.1:8080 — widget `/widget/...` + admin `/admin/`).
Healthcheck API: http://127.0.0.1:3000/api/v1/health, web: http://127.0.0.1:8080/.

### Produkční .env (klíčové hodnoty)

| Proměnná | Hodnota |
|---|---|
| DATABASE_URL | hostname `postgres` (compose síť), např. `postgres://camera:heslo@postgres:5432/camera_history` |
| MINIO_ENDPOINT | `minio` |
| MINIO_ACCESS_KEY / MINIO_SECRET_KEY | silné hodnoty |
| PUBLIC_BASE_URL | `https://camera-history.com` |
| JWT_SECRET | dlouhý náhodný řetězec |
| STRIPE_* / BILLING_GRACE_DAYS | dle sekce M4 |

### Deploy na VPS (runbook — vyžaduje credentials)

1. `git clone` repozitáře na VPS, vytvoř `.env` (viz tabulka) a spusť `docker compose up -d`.
2. Hostitelský nginx — použij `deploy/nginx/camera-history.com.conf` (Cloudflare Origin CA, `listen 443`, `www` → apex). Starý `camera.sengycraft.cz` má v `deploy/nginx/camera.sengycraft.cz.conf` už jen 301 redirect.
3. Cloudflare: A `@` → IP VPS (orange cloud), CNAME `www` → `camera-history.com`, SSL režim **Full (strict)**. Origin cert je v `/etc/cloudflare/cert/camera-history.com.pem`.
4. Starý `camera.sengycraft.cz` necháváme 12 měsíců jako 301; `/demo/` vrací 410.
