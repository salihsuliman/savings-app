import { emailSchema, friendlyAuthError, parseCallbackParams } from '../magicLink';

jest.mock('expo-linking', () => ({
  createURL: (p: string) => `savingsrework://${p.replace(/^\//, '')}`,
}));

describe('emailSchema', () => {
  it('trims and lowercases', () => {
    expect(emailSchema.parse('  Me@Example.COM ')).toBe('me@example.com');
  });
  it('rejects junk', () => {
    expect(emailSchema.safeParse('not-an-email').success).toBe(false);
  });
});

describe('parseCallbackParams', () => {
  it('returns the code', () => {
    expect(parseCallbackParams({ code: 'abc' })).toEqual({ kind: 'code', code: 'abc' });
  });
  it('prefers an error over a code', () => {
    expect(
      parseCallbackParams({ code: 'abc', error_description: 'Email+link+is+invalid' }),
    ).toEqual({
      kind: 'error',
      message: 'Email link is invalid',
    });
  });
  it('handles array params and missing values', () => {
    expect(parseCallbackParams({ code: ['x', 'y'] })).toEqual({ kind: 'code', code: 'x' });
    expect(parseCallbackParams({})).toEqual({ kind: 'missing' });
  });
});

describe('friendlyAuthError', () => {
  it('maps rate limits', () => {
    expect(friendlyAuthError('email rate limit exceeded')).toMatch(/Too many attempts/);
  });
  it('passes unknown messages through', () => {
    expect(friendlyAuthError('Something odd')).toBe('Something odd');
  });
});
