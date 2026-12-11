import { bankColor, bankKey, bankName, connectionStatus, renewalDaysLeft } from '../banks';

describe('banks', () => {
  it('recognises the institution names Endute uses', () => {
    expect(bankKey('American Express')).toBe('amex');
    expect(bankKey('Lloyds Personal')).toBe('lloyds');
    expect(bankKey('HSBC UK Personal')).toBe('hsbc');
    expect(bankKey('Monzo')).toBe('monzo');
    expect(bankKey('Endute Sandbox Bank')).toBeNull();
    expect(bankKey(null)).toBeNull();
  });
  it('names and colours banks, with a fallback', () => {
    expect(bankName('Lloyds Personal')).toBe('Lloyds');
    expect(bankName('Endute Sandbox Bank')).toBe('Endute Sandbox Bank');
    expect(bankColor('American Express')).toBe('#006FCF');
    expect(bankColor('Somewhere Else')).toBe('#3A3F4B');
  });
  it('explains every Endute connection status', () => {
    for (const s of [
      'linked',
      'awaiting_auth',
      'initiated',
      'expired',
      'suspended',
      'rejected',
      'error',
    ]) {
      expect(connectionStatus(s).label).not.toBe(s);
    }
    expect(connectionStatus('linked').tone).toBe('ok');
    expect(connectionStatus('expired').tone).toBe('error');
    expect(connectionStatus('something_new').label).toBe('something_new');
  });
  it('counts days to consent renewal', () => {
    const now = new Date('2026-12-11T12:00:00Z');
    expect(renewalDaysLeft('2026-12-21T12:00:00Z', now)).toBe(10);
    expect(renewalDaysLeft(null, now)).toBeNull();
  });
});
