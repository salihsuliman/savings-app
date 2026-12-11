import { monthBounds, monthLabel, monthOf, monthsBack, shiftMonth } from '../month';

it('knows which month a date is in', () => {
  expect(monthOf(new Date(2026, 11, 31, 23, 59))).toBe('2026-12');
  expect(monthOf(new Date(2026, 0, 1))).toBe('2026-01');
});

it('steps across years', () => {
  expect(shiftMonth('2026-01', -1)).toBe('2025-12');
  expect(shiftMonth('2026-12', 1)).toBe('2027-01');
});

it('covers the whole month, leap years too', () => {
  expect(monthBounds('2026-12')).toEqual({ from: '2026-12-01', to: '2026-12-31' });
  expect(monthBounds('2026-02').to).toBe('2026-02-28');
  expect(monthBounds('2028-02').to).toBe('2028-02-29');
});

it('names months', () => {
  expect(monthLabel('2026-09')).toBe('September 2026');
});

it('lists months newest first, and always at least this one', () => {
  expect(monthsBack('2026-11', '2027-01')).toEqual(['2027-01', '2026-12', '2026-11']);
  expect(monthsBack('2026-12', '2026-12')).toEqual(['2026-12']);
  // A bank that dates something in the future doesn't break the list.
  expect(monthsBack('2027-02', '2026-12')).toEqual(['2026-12']);
});
