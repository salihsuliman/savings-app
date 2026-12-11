/** When bank access runs out, and what to say about it. Pure, unit-tested. */
import { bankName, RENEWAL_WARNING_DAYS, renewalDaysLeft } from './banks';

type Conn = {
  id: string;
  institution: string;
  status: string;
  consent_renewal_due: string | null;
  accounts: unknown[];
};

export type RenewalNotice = { id: string; text: string };

/** Banks that need attention now. A failed attempt that never linked an account is ignored. */
export function renewalNotices(connections: Conn[], now = new Date()): RenewalNotice[] {
  return connections
    .filter((c) => c.accounts.length > 0)
    .flatMap((c) => {
      const bank = bankName(c.institution);
      if (['expired', 'suspended', 'rejected', 'error'].includes(c.status))
        return [{ id: c.id, text: `${bank} has stopped syncing. Reconnect it in Endute.` }];
      const days = renewalDaysLeft(c.consent_renewal_due, now);
      if (days === null || days > RENEWAL_WARNING_DAYS) return [];
      if (days <= 0)
        return [{ id: c.id, text: `Access to ${bank} needs renewing now, in Endute.` }];
      return [
        {
          id: c.id,
          text: `Access to ${bank} ends in ${days} ${days === 1 ? 'day' : 'days'}. Renew it in Endute.`,
        },
      ];
    });
}

export type Reminder = { id: string; date: Date; title: string; body: string };

export const REMINDER_PREFIX = 'renewal-';
const REMIND_BEFORE_DAYS = [RENEWAL_WARNING_DAYS, 1];
const REMIND_AT_HOUR = 10;

/** The notifications to schedule: 10 days and 1 day before access ends, at 10 in the morning. */
export function reminderPlan(connections: Conn[], now = new Date()): Reminder[] {
  return connections
    .filter((c) => c.status === 'linked' && c.accounts.length > 0 && c.consent_renewal_due)
    .flatMap((c) => {
      const due = new Date(c.consent_renewal_due!);
      if (Number.isNaN(due.getTime())) return [];
      const bank = bankName(c.institution);
      return REMIND_BEFORE_DAYS.map((before) => ({
        id: `${REMINDER_PREFIX}${c.id}-${before}`,
        date: new Date(due.getFullYear(), due.getMonth(), due.getDate() - before, REMIND_AT_HOUR),
        title: `Renew access to ${bank}`,
        body:
          before === 1
            ? `Kitty stops seeing ${bank} tomorrow. Tap to renew.`
            : `Kitty stops seeing ${bank} in ${before} days. Tap to renew.`,
      }));
    })
    .filter((r) => r.date > now);
}
