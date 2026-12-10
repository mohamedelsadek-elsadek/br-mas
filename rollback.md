# Rollback: every step is reversible without touching data

## The three things that can change, and how each returns
1. The client file: revert to the previous file, or set `SYNC2_ENABLED=false` in the changed file. The old sync code is still in the file, untouched behind that flag.
2. The rules: restore the exact text copied from the Console before the change. Nothing else is needed.
3. The data root: the client reads and writes `erp2`. Pointing it back at `erp` restores the old behavior. `erp` is never written by the new path.

## Step by step
### A. Client released, something is wrong
1. Set `SYNC2_ENABLED=false` in `index.html`, or restore the previous file.
2. Reload on one device and confirm the badge returns to the old sync behavior.
3. No data action needed: local storage was never rewritten by the new path except by the normal `save()`.

### B. Rules deployed, sync denied
1. Open the Rules tab, paste back the saved original text, publish.
2. Devices reconnect on their own; the local database was never touched.

### C. Migration written into `erp2`, cutover looks wrong
1. Point the client back at `erp` (one constant).
2. Leave `erp2` in place, read-only, for diagnosis. Do not delete it.
3. Run `compare-roots.js erp.json erp2.json` and read the missing/extra/changed lists.

### D. Sync stops mid-change with unsynced local work
1. Do not clear browser data on any device.
2. Take a backup first: `makeBackup` + `verifyBackup` from `android-preserve.js`.
3. Restore cloud sync only after the counts in the backup are confirmed.

## What must never happen during a rollback
- No deletion of `erp`, `erp2`, or `backups/<day>`.
- No "fix" that rewrites a device's local database.
- No rules change without the saved original text in hand.
