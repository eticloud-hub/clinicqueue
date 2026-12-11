import fs from 'fs';
import path from 'path';
import { describe, it, beforeAll, afterAll, beforeEach, expect } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';
import { pool } from '../src/config/db.js';
import { signDemoToken } from '../src/middleware/auth.js';

const BASE_URL = '/api/v1';

beforeAll(async () => {
  const migrationPath = path.join(
    process.cwd(),
    'src',
    'db',
    'migrations',
    '001_init.sql',
  );
  const sql = fs.readFileSync(migrationPath, 'utf-8');
  await pool.query(sql);
});

afterAll(async () => {
  await pool.end();
});

beforeEach(async () => {
  await pool.query('DELETE FROM audit_logs');
  await pool.query('DELETE FROM notification_logs');
  await pool.query('DELETE FROM delay_events');
  await pool.query('DELETE FROM ai_summaries');
  await pool.query('DELETE FROM appointments');
  await pool.query('DELETE FROM doctor_slots');
  await pool.query('DELETE FROM doctors');
  await pool.query('DELETE FROM users');

  const userRes = await pool.query(`
    INSERT INTO users (id, email, password_hash, role, full_name)
    VALUES (gen_random_uuid(), 'test-doc@clinicqueue.demo', 'hash', 'DOCTOR', 'Dr. Test')
    RETURNING id
  `);
  const userId = userRes.rows[0].id;

  await pool.query(
    `INSERT INTO doctors (id, user_id, full_name, specialty, clinic_location, slot_duration_min)
     VALUES ('doc-01', $1, 'Dr. Test', 'Cardiology', 'Test Clinic', 20)`,
    [userId],
  );
});

describe('ClinicQueue API Integration Tests', () => {
  const patientToken = signDemoToken({
    id: 'patient-1',
    role: 'PATIENT',
  });

  const doctorToken = signDemoToken({
    id: 'doctor-1',
    role: 'DOCTOR',
    doctorId: 'doc-01',
  });

  const staffToken = signDemoToken({
    id: 'staff-1',
    role: 'STAFF',
  });

  describe('Concurrency Double-Booking Test', () => {
    beforeEach(async () => {
      await pool.query(`
        INSERT INTO doctor_slots (id, doctor_id, slot_date, slot_start_time, is_available)
        VALUES ('slot-09', 'doc-01', '2026-12-10', '2026-12-10T09:00:00Z', TRUE)
      `);
    });

    it('should prevent double-booking: exactly 1 success, 19 conflicts, 1 active appointment', async () => {
      const promises = Array.from({ length: 20 }, (_, i) =>
        request(app)
          .post(`${BASE_URL}/appointments`)
          .set('Authorization', `Bearer ${patientToken}`)
          .send({
            doctorId: 'doc-01',
            slotId: 'slot-09',
            patientName: `Patient ${i + 1}`,
            patientPhone: `+91987650${String(i + 1).padStart(4, '0')}`,
            reasonText: 'Concurrency test',
            smsOptIn: false,
          }),
      );

      const results = await Promise.all(promises);

      let successCount = 0;
      let conflictCount = 0;

      for (const res of results) {
        if (res.status === 201) {
          successCount++;
        } else if (res.status === 409) {
          conflictCount++;
        }
      }

      expect(successCount).toBe(1);
      expect(conflictCount).toBe(19);

      const { rows: appointments } = await pool.query(`
        SELECT * FROM appointments WHERE slot_id = 'slot-09' AND status != 'CANCELLED'
      `);
      expect(appointments.length).toBe(1);
    });
  });

  describe('Live Delay Test', () => {
    const bookedStart = '2026-12-10T09:00:00.000Z';
    const checkedInStart = '2026-12-10T09:20:00.000Z';
    const inProgressStart = '2026-12-10T09:40:00.000Z';
    const completedStart = '2026-12-10T10:00:00.000Z';

    beforeEach(async () => {
      await pool.query(`
        INSERT INTO doctor_slots (id, doctor_id, slot_date, slot_start_time, is_available)
        VALUES
          ('slot-10', 'doc-01', '2026-12-10', '2026-12-10T09:00:00Z', FALSE),
          ('slot-11', 'doc-01', '2026-12-10', '2026-12-10T09:20:00Z', FALSE),
          ('slot-12', 'doc-01', '2026-12-10', '2026-12-10T09:40:00Z', FALSE),
          ('slot-13', 'doc-01', '2026-12-10', '2026-12-10T10:00:00Z', FALSE)
      `);

      await pool.query(`
        INSERT INTO appointments (id, doctor_id, slot_id, patient_name, patient_phone, reason_text, status, scheduled_start_time, expected_start_time, sms_opt_in, booking_token)
        VALUES
          ('apt-booked', 'doc-01', 'slot-10', 'Booked Patient', '+919876500100', 'Booked reason', 'BOOKED', '2026-12-10T09:00:00Z', '2026-12-10T09:00:00Z', FALSE, 'token-booked'),
          ('apt-checked', 'doc-01', 'slot-11', 'Checked Patient', '+919876500200', 'Checked reason', 'CHECKED_IN', '2026-12-10T09:20:00Z', '2026-12-10T09:20:00Z', FALSE, 'token-checked'),
          ('apt-progress', 'doc-01', 'slot-12', 'In Progress Patient', '+919876500300', 'Progress reason', 'IN_PROGRESS', '2026-12-10T09:40:00Z', '2026-12-10T09:40:00Z', FALSE, 'token-progress'),
          ('apt-completed', 'doc-01', 'slot-13', 'Completed Patient', '+919876500400', 'Completed reason', 'COMPLETED', '2026-12-10T10:00:00Z', '2026-12-10T10:00:00Z', FALSE, 'token-completed')
      `);
    });

    it('should apply delay: COMPLETED and IN_PROGRESS keep original expectedStartTime, BOOKED and CHECKED_IN shift forward', async () => {
      const delayRes = await request(app)
        .post(`${BASE_URL}/doctors/doc-01/delay`)
        .set('Authorization', `Bearer ${doctorToken}`)
        .send({ delayMinutes: 20 });

      expect(delayRes.status).toBe(200);
      expect(delayRes.body.affectedCount).toBe(2);

      const { rows: allApts } = await pool.query(`
        SELECT id, status, expected_start_time, cumulative_delay_min
        FROM appointments
      `);
      const byId = new Map(allApts.map((r) => [r.id, r]));

      expect(new Date(byId.get('apt-booked').expected_start_time).getTime()).toBe(
        new Date(bookedStart).getTime() + 20 * 60_000,
      );
      expect(byId.get('apt-booked').cumulative_delay_min).toBe(20);

      expect(new Date(byId.get('apt-checked').expected_start_time).getTime()).toBe(
        new Date(checkedInStart).getTime() + 20 * 60_000,
      );
      expect(byId.get('apt-checked').cumulative_delay_min).toBe(20);

      expect(new Date(byId.get('apt-progress').expected_start_time).getTime()).toBe(
        new Date(inProgressStart).getTime(),
      );
      expect(byId.get('apt-progress').cumulative_delay_min).toBe(0);

      expect(new Date(byId.get('apt-completed').expected_start_time).getTime()).toBe(
        new Date(completedStart).getTime(),
      );
      expect(byId.get('apt-completed').cumulative_delay_min).toBe(0);
    });
  });

  describe('RBAC Tests', () => {
    it('should reject POST /api/v1/doctors/doc_01/delay with PATIENT token (HTTP 403)', async () => {
      const res = await request(app)
        .post(`${BASE_URL}/doctors/doc-01/delay`)
        .set('Authorization', `Bearer ${patientToken}`)
        .send({ delayMinutes: 20 });

      expect(res.status).toBe(403);
    });

    it('should allow POST /api/v1/doctors/doc_01/delay with DOCTOR token', async () => {
      const res = await request(app)
        .post(`${BASE_URL}/doctors/doc-01/delay`)
        .set('Authorization', `Bearer ${doctorToken}`)
        .send({ delayMinutes: 5 });

      expect(res.status).toBe(200);
    });

    it('should allow POST /api/v1/doctors/doc_01/delay with STAFF token', async () => {
      const res = await request(app)
        .post(`${BASE_URL}/doctors/doc-01/delay`)
        .set('Authorization', `Bearer ${staffToken}`)
        .send({ delayMinutes: 5 });

      expect(res.status).toBe(200);
    });
  });
});
