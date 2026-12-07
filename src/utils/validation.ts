import { CONFIG } from '../constants/config';

/**
 * Email must look like name@domain.tld — e.g. ravi@gmail.com, sales@xyz.in, a.b@mail.company.co.in.
 * - name: letters, digits and . _ % + - (no leading/trailing/double dots)
 * - domain: one or more labels of letters/digits/hyphens (not starting or ending with a hyphen)
 * - ending: a real extension of at least 2 letters (.com, .in, .co.in, .org …)
 */
const EMAIL_RX =
  /^[A-Za-z0-9_%+-]+(?:\.[A-Za-z0-9_%+-]+)*@(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,24}$/;

/** Common misspellings of popular mail domains → the correct one. */
const DOMAIN_TYPOS: Record<string, string> = {
  'gmial.com': 'gmail.com',
  'gmai.com': 'gmail.com',
  'gamil.com': 'gmail.com',
  'gnail.com': 'gmail.com',
  'gmail.co': 'gmail.com',
  'gmail.con': 'gmail.com',
  'gmail.cm': 'gmail.com',
  'gmail.in': 'gmail.com',
  'gmaill.com': 'gmail.com',
  'yaho.com': 'yahoo.com',
  'yahoo.con': 'yahoo.com',
  'yahooo.com': 'yahoo.com',
  'hotmial.com': 'hotmail.com',
  'hotmail.con': 'hotmail.com',
  'outlok.com': 'outlook.com',
  'outlook.con': 'outlook.com',
  'rediffmail.con': 'rediffmail.com',
  'icloud.con': 'icloud.com',
};

/**
 * Returns an error message for an invalid email, or null if it is valid.
 * Valid examples: ravi@gmail.com, sales@xyz.in, owner@pure-springs.co.in
 */
export function emailError(raw: string): string | null {
  const email = String(raw || '').trim();
  if (!email) return 'Please enter your email address';
  if (/\s/.test(email)) return 'Email address cannot contain spaces';
  if ((email.match(/@/g) || []).length !== 1) return 'Email address must contain exactly one @ (e.g. name@gmail.com)';

  const domain = email.split('@')[1].toLowerCase();
  const fix = DOMAIN_TYPOS[domain];
  if (fix) return `Did you mean ${email.split('@')[0]}@${fix}?`;

  if (email.split('@')[0].length > 64 || !EMAIL_RX.test(email)) return 'Please enter a valid email address (e.g. name@gmail.com or name@company.in)';
  return null;
}

export const isValidEmail = (raw: string) => emailError(raw) === null;

export function passwordError(raw: string): string | null {
  if (!raw) return 'Enter a password.';
  const minLength = CONFIG.VALIDATION_RULES?.minPasswordLength;
  if (typeof minLength === 'number' && minLength > 0 && raw.length < minLength) {
    return `Password must be at least ${minLength} characters.`;
  }
  return null;
}
