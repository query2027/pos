export interface BackupStatus {
  lastBackupAt: string | null;
  canRestore: boolean;
}

const BACKUP_REMINDER_DAYS = 30;

export function backupIsStale(s: BackupStatus | undefined, now = Date.now()): boolean {
  if (!s || s.canRestore) return false;
  return !s.lastBackupAt || now - Date.parse(s.lastBackupAt) > BACKUP_REMINDER_DAYS * 86400000;
}
