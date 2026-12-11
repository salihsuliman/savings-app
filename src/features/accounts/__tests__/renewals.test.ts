import { reminderPlan, renewalNotices } from '../renewals';

const now = new Date(2026, 11, 11, 12);
const conn = (p: object = {}) => ({
  id: 'c1',
  institution: 'Lloyds Personal',
  status: 'linked',
  consent_renewal_due: new Date(2027, 2, 14, 9).toISOString(),
  accounts: [{}],
  ...p,
});
const dueIn = (days: number) => ({
  consent_renewal_due: new Date(now.getTime() + days * 86_400_000).toISOString(),
});

describe('banner', () => {
  it('stays quiet until 10 days before', () => {
    expect(renewalNotices([conn(), conn(dueIn(11))], now)).toEqual([]);
    expect(renewalNotices([conn(dueIn(10))], now)[0].text).toBe(
      'Access to Lloyds ends in 10 days. Renew it in Endute.',
    );
    expect(renewalNotices([conn(dueIn(1))], now)[0].text).toContain('1 day.');
    expect(renewalNotices([conn(dueIn(-2))], now)[0].text).toContain('needs renewing now');
  });
  it('speaks up when a bank has stopped, but not for an attempt that never linked', () => {
    expect(renewalNotices([conn({ status: 'expired' })], now)[0].text).toContain('stopped syncing');
    expect(renewalNotices([conn({ status: 'error', accounts: [] })], now)).toEqual([]);
  });
});

describe('notifications', () => {
  it('come 10 days and 1 day before, at 10 in the morning', () => {
    expect(reminderPlan([conn()], now).map((r) => r.date)).toEqual([
      new Date(2027, 2, 4, 10),
      new Date(2027, 2, 13, 10),
    ]);
  });
  it('leave out days already gone, broken banks, and banks with no date', () => {
    expect(reminderPlan([conn(dueIn(5))], now)).toHaveLength(1);
    expect(reminderPlan([conn({ status: 'expired' })], now)).toEqual([]);
    expect(reminderPlan([conn({ consent_renewal_due: null })], now)).toEqual([]);
    expect(reminderPlan([conn({ accounts: [] })], now)).toEqual([]);
  });
  it('have an id for each bank and day, so rescheduling never doubles up', () => {
    const ids = reminderPlan([conn(), conn({ id: 'c2' })], now).map((r) => r.id);
    expect(new Set(ids).size).toBe(4);
  });
});
