import { describe, expect, it } from 'vitest';
import { jakartaDayBounds } from '../lib/jakartaCalendar';
import { selectBookingStatistics, selectHourlyRevenue } from './dashboardSelectors';

const day = '2026-12-28';
const [start, end] = jakartaDayBounds(day);

describe('Jakarta dashboards', () => {
  it('counts bookings on the selected WIB date', () => {
    expect(selectBookingStatistics([
      { appointment_ts: '2026-12-27T16:59:59Z', status: 'Done' },
      { appointment_ts: start, status: 'Scheduled' },
      { appointment_ts: '2026-12-28T16:59:59Z', status: 'In Progress' },
      { appointment_ts: end, status: 'Done' },
    ], day)).toEqual({ total: 2, done: 0, scheduled: 1, inProgress: 1 });
  });

  it('includes all WIB hours and counts queued sales only once on the right day', () => {
    const hours = selectHourlyRevenue([
      { id: 'posted', created_at: start, total_amount: 20_000 },
      { id: 'last-hour', created_at: '2026-12-28T16:59:00Z', total_amount: 40_000 },
    ], [
      { type: 'CREATE_TRANSACTION', id: 'posted', created_at: start, metadata: { total_amount: 20_000 } },
      { type: 'CREATE_TRANSACTION', id: 'pending', created_at: '2026-12-27T18:00:00Z', metadata: { total_amount: 10_000 } },
      { type: 'CREATE_TRANSACTION', id: 'tomorrow', created_at: end, metadata: { total_amount: 90_000 } },
    ], [start, end]);

    expect(hours).toHaveLength(24);
    expect(hours.filter(hour => hour.value)).toEqual([
      { label: '00:00', value: 20_000 },
      { label: '01:00', value: 10_000 },
      { label: '23:00', value: 40_000 },
    ]);
  });
});
