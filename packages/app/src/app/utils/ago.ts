/** The translation key and its parameters for "1 min 20 s ago", to the second. */
export function ago(ms: number): { key: string; params: { minutes: number; seconds: number } } {
  const total = Math.max(0, Math.round(ms / 1000));
  const params = { minutes: Math.floor(total / 60), seconds: total % 60 };
  const form = !total ? 'now' : !params.minutes ? 'seconds' : params.seconds ? 'both' : 'minutes';
  return { key: `general.ago.${form}`, params };
}
