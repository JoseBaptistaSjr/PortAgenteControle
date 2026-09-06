import type { Clock, WorkDate } from '@portagentecontrole/domain';
import { WorkDates, fixedClock } from '@portagentecontrole/domain';

/**
 * The real clock, built here because the domain is not allowed to have one.
 *
 * `DEMO_TODAY` exists for the demonstration and for nothing else: the seed has
 * a fixed calendar, so without pinning today the open fortnight drifts into the
 * past and every pending day turns into an absence — hiding the one rule the
 * demo is there to show. In production the variable is simply absent.
 */
export function systemClock(): Clock {
  const pinned = process.env['DEMO_TODAY'];
  if (pinned !== undefined && pinned !== '') {
    return fixedClock(WorkDates.workDate(pinned));
  }

  return {
    today: (): WorkDate => {
      const now = new Date();
      return WorkDates.of(now.getFullYear(), now.getMonth() + 1, now.getDate());
    },
  };
}
