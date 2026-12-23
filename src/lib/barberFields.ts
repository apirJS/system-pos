// Older encrypted sales and browser caches can still use the previous field names.
export function readBarberFields<T extends object>(record: T): T {
  const legacy = record as T & {
    therapist_id?: string | null;
    therapist_name?: string | null;
    therapistName?: string;
    barber_id?: string | null;
    barber_name?: string | null;
    barberName?: string;
  };
  const { therapist_id, therapist_name, therapistName, ...fields } = legacy;
  return {
    ...fields,
    ...(fields.barber_id === undefined && therapist_id !== undefined ? { barber_id: therapist_id } : {}),
    ...(fields.barber_name === undefined && therapist_name !== undefined ? { barber_name: therapist_name } : {}),
    ...(fields.barberName === undefined && therapistName !== undefined ? { barberName: therapistName } : {}),
  } as T;
}
