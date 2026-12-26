export function shouldTriggerTimerExpire(params: {
  durationSec: number | null;
  remainingSec: number | null;
  paused: boolean;
  hasExpired: boolean;
}): boolean {
  if (params.durationSec === null || params.remainingSec === null) return false;
  if (params.paused || params.hasExpired) return false;
  return params.remainingSec <= 0;
}
