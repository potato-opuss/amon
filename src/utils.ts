export function formatBytes(bytes: number): string {
  if (!bytes || bytes < 0) return '0 MB';
  const mb = bytes / (1024 * 1024);
  if (mb >= 1024) return `${(mb / 1024).toFixed(2)} GB`;
  return `${mb.toFixed(1)} MB`;
}

export function formatSpeed(bytesPerSecond: number): string {
  if (!bytesPerSecond || bytesPerSecond <= 0) return '';
  const mb = bytesPerSecond / (1024 * 1024);
  if (mb >= 1) return `${mb.toFixed(1)} MB/sn`;
  return `${(bytesPerSecond / 1024).toFixed(0)} KB/sn`;
}

export function percent(bytes: number, total: number): number {
  if (!total) return 0;
  return Math.max(0, Math.min(100, (bytes / total) * 100));
}
