import { mockPool } from './scripts/mock-db.js';

async function test() {
  const result = await mockPool.query(
    `INSERT INTO appointments (id, doctor_id, slot_id, patient_name, patient_phone, reason_text, status, scheduled_start_time, expected_start_time, sms_opt_in, booking_token, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, 'BOOKED', now(), now(), $7, $8, now())
     RETURNING *`,
    ['test', 'doc', 'slot', 'pat', 'phone', 'reason', 'TRUE', 'token']
  );
  console.log('Result:', JSON.stringify(result, null, 2));
}

test().catch(console.error);