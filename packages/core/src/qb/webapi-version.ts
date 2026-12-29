/** Whether a server's WebAPI version is known and not older than `min`. */
export function isWebapiAtLeast(version: string | null, min: readonly number[]): boolean {
  if (!version) return false;
  const parts = version.split('.').map((n) => Number.parseInt(n, 10) || 0);
  for (let i = 0; i < min.length; i++) {
    const diff = (parts[i] ?? 0) - min[i];
    if (diff !== 0) return diff > 0;
  }
  return true;
}
