/** Bank branding and connection status wording. */
import type { ImageSourcePropType } from 'react-native';

export type BankKey = 'amex' | 'lloyds' | 'hsbc' | 'monzo';

const patterns: [BankKey, RegExp][] = [
  ['amex', /\b(amex|american express)\b/i],
  ['lloyds', /\blloyds\b/i],
  ['hsbc', /\bhsbc\b/i],
  ['monzo', /\bmonzo\b/i],
];

export function bankKey(institution: string | null | undefined): BankKey | null {
  if (!institution) return null;
  return patterns.find(([, re]) => re.test(institution))?.[0] ?? null;
}

/** Wordmarks in assets/banks (transparent PNGs, not squares). */
export const bankLogos: Record<BankKey, ImageSourcePropType> = {
  amex: require('../../../assets/banks/amex.png'),
  lloyds: require('../../../assets/banks/lloyds.png'),
  hsbc: require('../../../assets/banks/hsbc.png'),
  monzo: require('../../../assets/banks/monzo.png'),
};

/**
 * Card colours taken from the logo files themselves (their background), so a logo sits on its
 * card without a visible edge.
 */
export const bankColors: Record<BankKey, string> = {
  amex: '#006CB8',
  lloyds: '#12B779',
  hsbc: '#FFFFFF',
  monzo: '#FF4F42',
};
export const fallbackBankColor = '#3A3F4B';

/** Text on a bank's card: whichever of near-black or white reads better on it. */
export const bankForegrounds: Record<BankKey, string> = {
  amex: '#FFFFFF',
  lloyds: '#0B0B0F',
  hsbc: '#0B0B0F',
  monzo: '#0B0B0F',
};
const fallbackBankForeground = '#FFFFFF';

export function bankForeground(institution: string | null | undefined) {
  const key = bankKey(institution);
  return key ? bankForegrounds[key] : fallbackBankForeground;
}

export function bankColor(institution: string | null | undefined) {
  const key = bankKey(institution);
  return key ? bankColors[key] : fallbackBankColor;
}

/** "Lloyds Personal" → "Lloyds"; unknown banks keep their name. */
export function bankName(institution: string): string {
  const key = bankKey(institution);
  const names: Record<BankKey, string> = {
    amex: 'American Express',
    lloyds: 'Lloyds',
    hsbc: 'HSBC',
    monzo: 'Monzo',
  };
  return key ? names[key] : institution;
}

export type StatusTone = 'ok' | 'warning' | 'error';

/** Endute connection statuses in plain words, with what the user should do. */
export function connectionStatus(status: string): {
  label: string;
  tone: StatusTone;
  help?: string;
} {
  switch (status) {
    case 'linked':
      return { label: 'Connected', tone: 'ok' };
    case 'awaiting_auth':
    case 'initiated':
      return {
        label: 'Waiting for approval',
        tone: 'warning',
        help: 'Finish approving access in your banking app or the Endute portal.',
      };
    case 'expired':
      return {
        label: 'Access expired',
        tone: 'error',
        help: 'Reconnect this bank in the Endute portal to start syncing again.',
      };
    case 'suspended':
      return {
        label: 'Paused by the bank',
        tone: 'error',
        help: 'Reconnect this bank in the Endute portal.',
      };
    case 'rejected':
      return {
        label: 'Not approved',
        tone: 'error',
        help: 'Link this bank again in the Endute portal.',
      };
    case 'error':
      return {
        label: 'Connection problem',
        tone: 'error',
        help: 'If this is an old attempt, you can ignore it. Otherwise reconnect in the Endute portal.',
      };
    default:
      return { label: status, tone: 'warning' };
  }
}

/** Show a renewal warning this many days before consent_renewal_due. */
export const RENEWAL_WARNING_DAYS = 10;

export function renewalDaysLeft(due: string | null | undefined, now = new Date()): number | null {
  if (!due) return null;
  const ms = new Date(due).getTime() - now.getTime();
  if (Number.isNaN(ms)) return null;
  return Math.ceil(ms / 86_400_000);
}

export const ENDUTE_PORTAL_URL = 'https://connect.endute.com';
