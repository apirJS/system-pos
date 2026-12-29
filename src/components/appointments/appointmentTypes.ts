import type { Appointment } from '../../types';

export interface RenderedAppointment {
  id: string;
  customerName: string;
  barberId: string;
  barberName: string;
  treatmentName: string;
  day: string;
  timeSlot: string;
  duration: number;
  status: Appointment['status'];
  isConflict: boolean;
  isDashed?: boolean;
  category: string;
}

export const BOOKING_HOURS = [
  '09:00', '10:00', '11:00', '12:00', '13:00', '14:00', '15:00', '16:00', '17:00'
];
