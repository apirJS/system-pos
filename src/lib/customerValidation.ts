export { NAME_MAX_LENGTH as CUSTOMER_NAME_MAX_LENGTH } from './inputValidation';

export function normalizeLocalPhone(input: string): string | null {
  const phone = input.trim();

  if (!/^[\d ().-]+$/.test(phone)) return null;
  const digits = phone.replace(/\D/g, '');

  return /^08\d{8,12}$/.test(digits) ? digits : null;
}
