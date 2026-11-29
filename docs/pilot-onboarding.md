# Pilot onboarding — runbook

> **Stav 29. 11. 2026.** Cíl: zapojit prvního pilota za 30–60 minut, bez improvizace.
> Právní minimum (privacy, DPA, AUP, cookies, clickwrap) je samostatná karta a ještě není hotové.
> Do té doby ber tento runbook jako produktový a provozní postup, ne jako finální právní text.

## 0. Předpoklady

Před prvním krokem mít:

- [ ] firmu, kontaktní osobu a e-mail pilota,
- [ ] počet kamer a jejich URL (nebo veřejnou stránku, ze které je vezmeme),
- [ ] jestli má WordPress, nebo čisté iframe,
- [ ] jestli chce jednu skupinu na jedné stránce, nebo widget na každé stránce,
- [ ] timezone kamer a jestli mají být snímky jen za denního světla,
- [ ] odsouhlasenou akceptaci a DPA/privacy (až bude finální text),
- [ ] balíček podle počtu kamer (viz níže).

## 1. Balíček

| Kamer | Balíček |
| ---: | --- |
| 1 | Solo |
| 2–3 | Starter |
| 4–5 | Plus |
| 6–10 | Pro |
| 11–25 | Network |
| 26+ | Custom |

Pilot má **3 měsíce zdarma**, potom stejný balíček za měsíční cenu. Billing je při pilotu vypnutý.

## 2. Vytvoření přístupu

### 2a. Self-serve (preferované)

Poslat pilotovi osobní odkaz:

```text
https://camera-history.com/admin/#/register?invite=<PILOT_INVITE_CODE>&package=<package>
```

`<PILOT_INVITE_CODE>` je `PILOT_INVITE_CODE` z produkčního `.env`. Nikdy ho nedávej do veřejného dokumentu ani na landing.

Co pilot uvidí:

- „Early access — 3 months free.“
- „Selected package: …“ podle parametru `package`.
- Formulář Company name, Workspace URL, Email, Password.

Po odeslání:

1. Účet vznikne jako neověřený, bez session.
2. Přijde „Confirm your email — Camera History“ s odkazem platným 24 hodin.
3. Po kliknutí se účet ověří a přijde welcome e-mail.
4. Pilot se přihlásí a je v adminu.

Když e-mail nedorazí: zkontrolovat spam, pak použít „Resend“ na obrazovce Check your email.

### 2b. Assisted

V adminu je interní stránka **Internal → New tenant** (`#/internal/tenants/new`) dostupná jen pro `INTERNAL_EMAILS`:

1. Vyplnit název, workspace URL, e-mail, balíček.
2. Nechat zaškrtnutý **Pilot** (3 měsíce zdarma), nebo vypnout.
3. Admin vygeneruje demo heslo a zobrazí ho jednou. E-mail se neposílá a uživatel je rovnou ověřený.
4. Pilotovi předat přihlašovací e-mail a demo heslo; po přihlášení si ho může změnit v Account.

Pro úpravy používá admin **Internal → Tenants**, najde tenanta podle e-mailu a klikne **Open tenant**. Přepne se do jeho kamer a skupin; nahoře je banner s **Exit tenant**. Billing je v tomto režimu skrytý.

## 3. Kamery

V adminu: **Cameras → New camera**.

Vyplnit:

- název a slug,
- feed URL,
- feed type (`static_url`, `mjpeg`, `hls`, `rtsp`, `ipcamlive`, `whatsupcams`, …),
- timezone,
- active from/to (default 00:00–23:59),
- daylight only + latitude/longitude, pokud má worker snímat jen ve dne,
- show night, pokud má widget ukazovat i noční snímky,
- theme a time format.

Interval je pevně 60 minut. Balíček omezuje počet kamer; další kamera vrátí `camera_limit_reached`.

Před uložením ověřit feed URL v prohlížeči nebo `curl`:

```bash
curl -sS -L -o /tmp/feed.jpg -w '%{http_code} %{content_type} %{size_download}\n' '<FEED_URL>'
```

Očekávej `200 image/jpeg` (nebo odpovídající typ). Když kamera ještě nemá uložený snímek, editor zkusí stáhnout živý feed. U `mjpeg`, `hls` a `rtsp` zobrazí „Live preview not available yet“.

## 4. První snímek

Worker tickuje každých 60 sekund. Nová kamera je zpravidla vyfocena do 1–2 minut, pokud je právě v aktivním okně.

- U `daylightOnly` kamer se první snímek uloží až za místního denního světla.
- Když je první snímek v noci a `showNight=false`, widget zobrazí „No daylight captures for this date.“ To není chyba feedu.
- Pro test v noci dočasně zapnout `showNight`, nebo počkat na denní světlo.

Ověření:

- `GET /api/v1/admin/cameras` → `imageCount > 0`, `lastCaptureAt` není null,
- `GET /api/v1/admin/cameras/:id/preview` → `latest.url`,
- otevřít `latest.url` a zkontrolovat, že je to reálný snímek.

## 5. Skupina a embed

V adminu: **Groups → New group**, přidat kamery, zvolit theme.

Výstupy:

- group API: `GET /api/v1/groups/<tenant>/<group>`,
- widget: `https://camera-history.com/group/<tenant>/<group>?theme=midnight`,
- iframe snippet z adminu,
- WordPress plugin (Plugins → Camera History for WordPress).

Ověřit:

- group API vrací 200 a správný počet kamer,
- widget v prohlížeči zobrazí snímky a spodní ovládání (den, šipky),
- vložený embed na testovací stránce funguje,
- pokud je to WordPress, plugin je nainstalovaný a aktivní.

Pozor: widget stránka vrací 200 i pro neexistující skupinu, protože je to SPA shell. Rozhodující je group API a obsah widgetu.

## 6. Předání pilotovi

Poslat ručně z `marek@camera-history.com` (žádné automatické pilotní e-maily):

- přihlašovací e-mail a odkaz na admin,
- group nebo single embed,
- `support@camera-history.com` pro podporu,
- co čekáme: feedback po pár týdnech a svolení s uvedením v „Who is using Camera History?“,
- termíny check-inů.

## 7. Check-iny

- **1. týden:** funguje embed, chodí snímky, něco nechybí?
- **1. měsíc:** feedback, první čísla (dny archivu, zobrazení), jestli má smysl case study.
- **Před koncem pilotu:** přechod na placený balíček, nebo vypnutí.

Vše zapisovat do CRM: status, poslední kontakt, next follow-up, poznámky.

## 8. Dry run 29. 11. 2026

Testováno na produkci s dočasným tenantem `Dry Run Pilot` (poté smazán):

| Krok | Výsledek |
| --- | --- |
| Registrace s `?invite=…&package=starter` | 201, `verification_sent`, e-mail odeslán |
| Doručení verifikačního e-mailu | ~5 s do `support@camera-history.com` |
| Ověření e-mailu | 200, welcome e-mail odeslán |
| Login | 200, cookies `ch_access` + `ch_refresh` |
| Tenant | Starter, limit 3, `isPilot=true`, pilot do 2027-02-27 (90 dní) |
| 3 kamery | 201 |
| 4. kamera | 409 `camera_limit_reached` |
| Skupina + 3 kamery | 201 / 204 |
| Group API | 200, 3 kamery |
| Widget stránka | 200 |
| První snímek | ~2 min po vytvoření (worker tick), `imageCount=1` |
| Cleanup | tenant, user, kamery i MinIO objekt smazány; group API 404 |

### Co fungovalo

- invite odkaz předvyplní balíček a zobrazí „3 months free“,
- verifikační e-mail dorazil rychle a odkaz fungoval,
- limit kamer a chybová hláška jsou správné,
- group API i widget fungují,
- worker uložil snímek a `preview` vrátil URL.

### Gaps a třecí místa

1. **Noční snímek je ve widgetu skrytý.** První snímek před svítáním se uloží, ale při `showNight=false` widget ukáže prázdný stav. Pro první piloty plánovat onboarding na denní čas, nebo na začátku zapnout `showNight`.
2. ~~**Admin nemá náhled feedu před prvním snímkem.**~~ Opraveno: editor zobrazí živý feed, dokud není uložený snímek.
3. ~~**Widget stránka vrací 200 i pro neexistující skupinu.**~~ Opraveno: nginx ověří skupinu přes API a vrátí branded 404.
4. ~~**Assisted onboarding nemá admin UI.**~~ Opraveno: Internal → New tenant a Open tenant.
5. **Invite kód je jeden globální.** Pro 10–20 pilotů to jde, ale není per-lead; kdo kód zná, může si založit pilotní tenant.
6. **Deliverability:** notifikace z kontaktního formuláře skončily u `marek@` ve spamu. DKIM CNAME pro `szn1/2/3` už v Cloudflare jsou; maily mezi schránkami na Seznamu DKIM nemají, takže u `marek@` může pomoct whitelist/filtr.
7. **Právní minimum chybí.** Runbook používá placeholdery; před prvním pilotem doplnit privacy, DPA, AUP, cookies a clickwrap.

## 9. Cleanup po dry runu

Dočasný tenant byl smazán včetně uživatele, kamer, skupiny, snímku v DB i MinIO objektu. Testovací e-maily byly odstraněny ze schránky `support@`. Před dalším dry runem použít nový slug a zkontrolovat, že v `support@` nezůstaly staré verifikační odkazy.
