import {
  dayLabel,
  daysLeftInPeriod,
  formatMoney,
  formatMoneyShort,
  longDate,
  moneyLabel,
  moneyParts,
  relativeTime,
  sumPence,
  toPence,
} from '../format';

describe('toPence', () => {
  it('handles numbers, strings and nulls without float drift', () => {
    expect(toPence(2410.6)).toBe(241060);
    expect(toPence('-4.35')).toBe(-435);
    expect(toPence(0.1 + 0.2)).toBe(30);
    expect(toPence(null)).toBe(0);
    expect(toPence('abc')).toBe(0);
    expect(sumPence([0.1, 0.2, '-0.05'])).toBe(25);
  });
});

describe('money formatting', () => {
  it('splits pounds and pence with thousands separators', () => {
    expect(moneyParts(241060)).toEqual({ sign: '', symbol: '£', whole: '2,410', fraction: '60' });
    expect(moneyParts(123456789).whole).toBe('1,234,567');
    expect(moneyParts(5).whole).toBe('0');
  });
  it('signs money out, and money in only when asked', () => {
    expect(formatMoney(-435)).toBe('−£4.35');
    expect(formatMoney(280000)).toBe('£2,800.00');
    expect(formatMoney(280000, 'GBP', 'always')).toBe('+£2,800.00');
    expect(formatMoney(-435, 'GBP', 'never')).toBe('£4.35');
    expect(formatMoney(0, 'GBP', 'always')).toBe('£0.00');
  });
  it('rounds headlines to whole pounds', () => {
    expect(formatMoneyShort(162749)).toBe('£1,627');
    expect(formatMoneyShort(162750)).toBe('£1,628');
  });
  it('reads naturally to a screen reader', () => {
    expect(moneyLabel(241060)).toBe('2,410 pounds 60');
    expect(moneyLabel(-500)).toBe('minus 5 pounds');
  });
  it('uses the currency code when there is no symbol', () => {
    expect(formatMoney(100, 'CHF')).toBe('CHF 1.00');
  });
});

describe('dates', () => {
  const now = new Date(2026, 11, 11, 15, 0); // 11 Dec 2026, local time
  it('labels days relative to today', () => {
    expect(dayLabel('2026-12-11', now)).toBe('Today');
    expect(dayLabel('2026-12-10', now)).toBe('Yesterday');
    expect(dayLabel('2026-12-08', now)).toBe('Tue 8 Dec');
    expect(dayLabel('2025-12-08', now)).toBe('Mon 8 Dec 2025');
  });
  it('formats long dates', () => {
    expect(longDate('2026-03-01')).toBe('1 March 2026');
  });
  it('describes how long ago something happened', () => {
    expect(relativeTime(new Date(2026, 11, 11, 14, 59, 30).toISOString(), now)).toBe('just now');
    expect(relativeTime(new Date(2026, 11, 11, 14, 55).toISOString(), now)).toBe('5 min ago');
    expect(relativeTime(new Date(2026, 11, 11, 12, 0).toISOString(), now)).toBe('3 h ago');
    expect(relativeTime(new Date(2026, 11, 10, 9, 0).toISOString(), now)).toBe('yesterday');
    expect(relativeTime(new Date(2026, 11, 7, 9, 0).toISOString(), now)).toBe('4 days ago');
    expect(relativeTime(new Date(2026, 10, 20, 9, 0).toISOString(), now)).toBe('20 Nov');
    expect(relativeTime(null, now)).toBeNull();
    expect(relativeTime('nonsense', now)).toBeNull();
  });
  it('counts days left in the period, including today', () => {
    expect(daysLeftInPeriod('2026-12-31', now)).toBe(21);
    expect(daysLeftInPeriod('2026-12-11', now)).toBe(1);
    expect(daysLeftInPeriod('2026-12-01', now)).toBe(0);
  });
});
