export const EMAIL_MAX_LENGTH = 255;
export const NAME_MAX_LENGTH = 150;

const EMAIL_PATTERN = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*$/i;

export function isValidEmail(value: string): boolean {
  const email = value.trim();

  return email.length <= EMAIL_MAX_LENGTH && EMAIL_PATTERN.test(email);
}

export function isOwnerPin(value: string): boolean {
  return /^[0-9]{6}$/.test(value);
}
