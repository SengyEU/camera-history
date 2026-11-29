# Camera History — backup a restore

> **Stav 29. 11. 2026.** Hetzner Storage Box BX11 (Helsinki), systemd timery, restic + rclone.
> Restic heslo je v `/root/.config/camera-history/restic-password`. Bez něj jsou zálohy nečitelné — ulož si ho do password manageru.

## Úložiště

| Co | Kam |
|---|---|
| Restic repo (DB + config) | `sftp:u733398@u733398.your-storagebox.de:/backups/restic` |
| MinIO mirror | `storagebox:backups/minio` (objekty pod `org/`) |
| Smazané/změněné objekty | `storagebox:backups/versions/YYYY-MM-DD` |
| SSH klíč | `/root/.ssh/ch_storagebox_ed25519` |
| Restic heslo | `/root/.config/camera-history/restic-password` (0600) |
| Rclone config | `/root/.config/rclone/rclone.conf` (0600) |

Storage Box: BX11, 1 TB, Helsinki, unlimited traffic, 10 snapshotů. Účet: `u733398` (main; sub-account `ch-backup` je doporučený další krok).

## Co se zálohuje

| Data | Jak | Frekvence | Retence |
|---|---|---|---|
| Postgres | `pg_dump -Fc` → restic | 15 min | 96×15 min, 14 denních, 8 týdenních, 12 měsíčních |
| Config a secrety | restic | denně 03:30 | 30 denních, 12 měsíčních |
| MinIO snímky | `rclone sync` | 30 min | aktuální mirror + 30 dní verzí |
| Restore test | izolovaný Postgres + MinIO | měsíčně | poslední výsledek v `/var/lib/camera-history/restore-test.status` |

Lokální DB dumpy: `/var/backups/camera-history/db/`, drží se 4 hodiny pro rychlý restore. Doménová záloha není na stejném disku.

## Systemd

| Unit | Kdy |
|---|---|
| `camera-history-backup-db.timer` | každých 15 min |
| `camera-history-backup-minio.timer` | každých 30 min |
| `camera-history-backup-config.timer` | denně 03:30 |
| `camera-history-backup-prune.timer` | denně 04:30 |
| `camera-history-backup-check.timer` | denně 08:00 |
| `camera-history-restore-test.timer` | 1. den v měsíci 05:30 |

Stav posledních běhů:

```bash
cat /var/lib/camera-history/db.status
cat /var/lib/camera-history/minio.status
cat /var/lib/camera-history/config.status
cat /var/lib/camera-history/prune.status
cat /var/lib/camera-history/check.status
cat /var/lib/camera-history/restore-test.status
```

Logy:

```bash
journalctl -u camera-history-backup-db.service -n 100 --no-pager
journalctl -u camera-history-backup-minio.service -n 100 --no-pager
```

## Manuální spuštění

```bash
systemctl start camera-history-backup-db.service
systemctl start camera-history-backup-minio.service
systemctl start camera-history-backup-config.service
systemctl start camera-history-backup-prune.service
systemctl start camera-history-backup-check.service
systemctl start camera-history-restore-test.service
```

Nebo přímo:

```bash
/home/ubuntu/camera-history/scripts/backup/backup-db.sh
/home/ubuntu/camera-history/scripts/backup/backup-minio.sh
/home/ubuntu/camera-history/scripts/backup/restore-test.sh
```

## Restore

### DB + config

```bash
export RESTIC_REPOSITORY='sftp:u733398@u733398.your-storagebox.de:/backups/restic'
export RESTIC_PASSWORD_FILE=/root/.config/camera-history/restic-password

restic snapshots --tag db
restic restore latest --tag db --target /tmp/ch-restore
restic restore latest --tag config --target /tmp/ch-restore-config
```

Dump najdeš v `/tmp/ch-restore/var/backups/camera-history/db/`. Obnovení do nového Postgresu:

```bash
docker run -d --rm --name ch-restore-pg \
  -e POSTGRES_USER=camera -e POSTGRES_PASSWORD=restore-test \
  -e POSTGRES_DB=camera_history -p 127.0.0.1:55432:5432 postgres:16-alpine

docker exec -i ch-restore-pg pg_restore -U camera -d camera_history \
  --clean --if-exists --no-owner --no-privileges < /tmp/ch-restore/var/backups/camera-history/db/<dump>
```

### MinIO

```bash
rclone copy storagebox:backups/minio /tmp/ch-restore-minio --fast-list
```

Pro plný restore do MinIO použij `rclone copy` do dočasného MinIO nebo `mc mirror` z lokálního adresáře.

### Ověření

```bash
docker exec ch-restore-pg psql -U camera -d camera_history -tAc \
  "select (select count(*) from tenants)||'|'||(select count(*) from users)||'|'||(select count(*) from cameras)||'|'||(select count(*) from camera_groups);"
```

Poslední restore test: **11 s**, DB counts `1|1|3|1`, obnoveno 5 snímků, vzorek WebP ověřen.

## Co ještě doladit

- **Automatické snapshoty:** v Hetzner Console → Storage Box → Snapshots nastav daily 03:00, max 10. Při prvním setupu nebyl `/.zfs/snapshot` ještě vidět.
- **Sub-account `ch-backup`:** teď se používá main účet `u733398`; sub-account omezí přístup jen na `/backups`.
- **Restic heslo:** uložit do password manageru; ztráta = nečitelná záloha.
- **Storage Box kapacita:** hlídat přes `rclone about storagebox:`; při >80 % řešit BX21 nebo retenci.

## RPO / RTO

| Data | RPO | RTO |
|---|---:|---:|
| DB | 15 min | minuty (malá DB) |
| MinIO | 30 min | hodiny podle objemu |
| Config | 24 h | minuty |
