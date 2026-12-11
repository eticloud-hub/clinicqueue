import { pathToFileURL } from 'url';
import { pool } from '../config/db.js';

export const CLINIC_DATES = [
  '2026-12-08',
  '2026-12-09',
  '2026-12-10',
  '2026-12-11',
  '2026-12-12',
  '2026-12-13',
  '2026-12-14',
] as const;

// Bcrypt-hashed password for demo accounts ('password123')
const DEMO_PASSWORD_HASH =
  '$2a$10$KJldp.aRmR92QkSq0JiGkeu6W4ewGzQyW.cpJzZCy.LnFhB2NObHC';

interface SeedDoctorSpec {
  id: string;
  email: string;
  fullName: string;
  phone: string;
  specialty: string;
  clinicLocation: string;
  slotDurationMin: number;
  rating: number;
  reviewCount: number;
  yearsExperience: number;
  patientCountLabel: string;
  hoursLabel: string;
  about: string;
  avatarUrl: string;
}

const EXTRA_DOCTORS: readonly SeedDoctorSpec[] = [
  {
    id: 'doc_03',
    email: 'doctor3@clinicqueue.demo',
    fullName: 'Dr. Rajesh Kulkarni',
    phone: '+91-98200-10003',
    specialty: 'General Physician',
    clinicLocation: 'Wing A, Room 103',
    slotDurationMin: 20,
    rating: 4.8,
    reviewCount: 142,
    yearsExperience: 11,
    patientCountLabel: '1,200+',
    hoursLabel: '09:00 AM-01:00 PM',
    about:
      'Internal medicine and primary care physician focused on acute fever evaluation, respiratory infections, and diabetes management.',
    avatarUrl: 'https://example.com/avatars/rajesh-kulkarni.jpg',
  },
  {
    id: 'doc_04',
    email: 'doctor4@clinicqueue.demo',
    fullName: 'Dr. Sneha Deshmukh',
    phone: '+91-98200-10004',
    specialty: 'General Physician',
    clinicLocation: 'Wing A, Room 104',
    slotDurationMin: 20,
    rating: 4.9,
    reviewCount: 168,
    yearsExperience: 9,
    patientCountLabel: '950+',
    hoursLabel: '09:00 AM-01:00 PM',
    about:
      'Family and outpatient general physician specializing in preventive health checkups, thyroid disorders, and chronic care coordination.',
    avatarUrl: 'https://example.com/avatars/sneha-deshmukh.jpg',
  },
  {
    id: 'doc_05',
    email: 'doctor5@clinicqueue.demo',
    fullName: 'Dr. Vikramaditya Nair',
    phone: '+91-98200-10005',
    specialty: 'General Physician',
    clinicLocation: 'Wing A, Room 105',
    slotDurationMin: 20,
    rating: 4.7,
    reviewCount: 119,
    yearsExperience: 8,
    patientCountLabel: '800+',
    hoursLabel: '09:00 AM-01:00 PM',
    about:
      'Outpatient physician experienced in gastrointestinal complaints, seasonal viral illnesses, and adult immunization counseling.',
    avatarUrl: 'https://example.com/avatars/vikramaditya-nair.jpg',
  },
  {
    id: 'doc_06',
    email: 'doctor6@clinicqueue.demo',
    fullName: 'Dr. Siddharth Joshi',
    phone: '+91-98200-10006',
    specialty: 'Orthopedics',
    clinicLocation: 'Wing B, Room 201',
    slotDurationMin: 20,
    rating: 4.9,
    reviewCount: 210,
    yearsExperience: 14,
    patientCountLabel: '1,800+',
    hoursLabel: '09:00 AM-01:00 PM',
    about:
      'Senior orthopedic specialist focusing on knee and shoulder injuries, sports rehabilitation, and joint preservation.',
    avatarUrl: 'https://example.com/avatars/siddharth-joshi.jpg',
  },
  {
    id: 'doc_07',
    email: 'doctor7@clinicqueue.demo',
    fullName: 'Dr. Ananya Menon',
    phone: '+91-98200-10007',
    specialty: 'Orthopedics',
    clinicLocation: 'Wing B, Room 202',
    slotDurationMin: 20,
    rating: 4.8,
    reviewCount: 134,
    yearsExperience: 10,
    patientCountLabel: '1,100+',
    hoursLabel: '09:00 AM-01:00 PM',
    about:
      'Orthopedic consultant managing spine care, fracture follow-ups, osteoarthritis, and ergonomic musculoskeletal pain.',
    avatarUrl: 'https://example.com/avatars/ananya-menon.jpg',
  },
  {
    id: 'doc_08',
    email: 'doctor8@clinicqueue.demo',
    fullName: 'Dr. Arjun Malhotra',
    phone: '+91-98200-10008',
    specialty: 'General Surgery',
    clinicLocation: 'Surgical Block, Room 301',
    slotDurationMin: 20,
    rating: 4.9,
    reviewCount: 245,
    yearsExperience: 16,
    patientCountLabel: '2,100+',
    hoursLabel: '09:00 AM-01:00 PM',
    about:
      'Consultant general and laparoscopic surgeon providing pre-operative evaluations, hernia consultations, and post-surgical follow-up.',
    avatarUrl: 'https://example.com/avatars/arjun-malhotra.jpg',
  },
  {
    id: 'doc_09',
    email: 'doctor9@clinicqueue.demo',
    fullName: 'Dr. Kavita Rao',
    phone: '+91-98200-10009',
    specialty: 'General Surgery',
    clinicLocation: 'Surgical Block, Room 302',
    slotDurationMin: 20,
    rating: 4.8,
    reviewCount: 176,
    yearsExperience: 12,
    patientCountLabel: '1,400+',
    hoursLabel: '09:00 AM-01:00 PM',
    about:
      'General surgeon specializing in minimally invasive abdominal procedures, wound care, and outpatient surgical screenings.',
    avatarUrl: 'https://example.com/avatars/kavita-rao.jpg',
  },
  {
    id: 'doc_10',
    email: 'doctor10@clinicqueue.demo',
    fullName: 'Dr. Rohan Verma',
    phone: '+91-98200-10010',
    specialty: 'Emergency Medicine',
    clinicLocation: 'Trauma & Emergency Bay 1',
    slotDurationMin: 20,
    rating: 4.9,
    reviewCount: 195,
    yearsExperience: 11,
    patientCountLabel: '2,500+',
    hoursLabel: '09:00 AM-01:00 PM',
    about:
      'Emergency medicine specialist overseeing rapid outpatient triage, acute chest or trauma stabilization, and urgent care.',
    avatarUrl: 'https://example.com/avatars/rohan-verma.jpg',
  },
];

// 12 consecutive 20-minute slots from 09:00 AM to 12:40 PM (+05:30)
const DAILY_SLOT_TIMES = [
  '09:00:00',
  '09:20:00',
  '09:40:00',
  '10:00:00',
  '10:20:00',
  '10:40:00',
  '11:00:00',
  '11:20:00',
  '11:40:00',
  '12:00:00',
  '12:20:00',
  '12:40:00',
] as const;

function buildGeneratedSlots(): Array<{
  id: string;
  doctorId: string;
  slotDate: string;
  slotStartTime: string;
  isAvailable: boolean;
}> {
  const rows: Array<{
    id: string;
    doctorId: string;
    slotDate: string;
    slotStartTime: string;
    isAvailable: boolean;
  }> = [];

  // doc_01 across remaining 6 dates (2026-12-09 through 2026-12-14)
  for (const date of CLINIC_DATES.slice(1)) {
    const compactDate = date.replaceAll('-', '');
    DAILY_SLOT_TIMES.forEach((time, idx) => {
      const slotNum = String(idx + 1).padStart(2, '0');
      rows.push({
        id: `slot_doc_01_${compactDate}_${slotNum}`,
        doctorId: 'doc_01',
        slotDate: date,
        slotStartTime: `${date}T${time}+05:30`,
        isAvailable: true,
      });
    });
  }

  // doc_02 through doc_10 across all 7 dates (2026-12-08 through 2026-12-14)
  const otherDoctorIds = [
    'doc_02',
    ...EXTRA_DOCTORS.map((doctor) => doctor.id),
  ];

  for (const doctorId of otherDoctorIds) {
    for (const date of CLINIC_DATES) {
      const compactDate = date.replaceAll('-', '');
      DAILY_SLOT_TIMES.forEach((time, idx) => {
        const slotNum = String(idx + 1).padStart(2, '0');
        rows.push({
          id: `slot_${doctorId}_${compactDate}_${slotNum}`,
          doctorId,
          slotDate: date,
          slotStartTime: `${date}T${time}+05:30`,
          isAvailable: true,
        });
      });
    }
  }

  return rows;
}

async function resetAndSeedDatabase(): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Truncate all tables in reverse dependency order with CASCADE
    await client.query(`
      TRUNCATE TABLE
        audit_logs,
        notification_logs,
        delay_events,
        ai_summaries,
        appointments,
        doctor_slots,
        doctors,
        users
      CASCADE
    `);

    // Insert core demo users (unchanged)
    const staffResult = await client.query(
      `INSERT INTO users (id, email, password_hash, role, full_name, phone, created_at)
       VALUES (gen_random_uuid(), 'staff@clinicqueue.demo', $1, 'STAFF', 'System Staff', NULL, now())
       RETURNING id`,
      [DEMO_PASSWORD_HASH],
    );
    const doc1Result = await client.query(
      `INSERT INTO users (id, email, password_hash, role, full_name, phone, created_at)
       VALUES (gen_random_uuid(), 'ali@clinicqueue.demo', $1, 'DOCTOR', 'Dr. Ali Uzair', '+1-555-0100', now())
       RETURNING id`,
      [DEMO_PASSWORD_HASH],
    );
    const doc2Result = await client.query(
      `INSERT INTO users (id, email, password_hash, role, full_name, phone, created_at)
       VALUES (gen_random_uuid(), 'alina@clinicqueue.demo', $1, 'DOCTOR', 'Dr. Alina Fatima', '+1-555-0101', now())
       RETURNING id`,
      [DEMO_PASSWORD_HASH],
    );
    await client.query(
      `INSERT INTO users (id, email, password_hash, role, full_name, phone, created_at)
       VALUES (gen_random_uuid(), 'patient@clinicqueue.demo', $1, 'PATIENT', 'John Patient', '+1-555-0102', now())
       RETURNING id`,
      [DEMO_PASSWORD_HASH],
    );

    const _staffId = staffResult.rows[0].id;
    const doc1Id = doc1Result.rows[0].id;
    const doc2Id = doc2Result.rows[0].id;

    // Insert doc_01 and doc_02 (unchanged)
    await client.query(
      `INSERT INTO doctors (id, user_id, full_name, specialty, clinic_location, slot_duration_min, rating, review_count, years_experience, patient_count_label, hours_label, about, avatar_url)
       VALUES
         ('doc_01', $1, 'Dr. Ali Uzair', 'General Practice', 'Downtown Clinic', 20, 4.9, 156, 8, '100+', '09:00 AM-05:00 PM', 'Experienced general practitioner with 8 years practice.', 'https://example.com/avatars/ali-uzair.jpg'),
         ('doc_02', $2, 'Dr. Alina Fatima', 'Cardiology', 'Heart Institute', 15, 4.8, 89, 5, '50+', '10:00 AM-04:00 PM', 'Cardiologist specializing in preventative care.', 'https://example.com/avatars/alina-fatima.jpg')`,
      [doc1Id, doc2Id],
    );

    // Insert doctor3..doctor10 user accounts and doc_03..doc_10 rows
    for (const doc of EXTRA_DOCTORS) {
      const userRes = await client.query(
        `INSERT INTO users (id, email, password_hash, role, full_name, phone, created_at)
         VALUES (gen_random_uuid(), $1, $2, 'DOCTOR', $3, $4, now())
         RETURNING id`,
        [doc.email, DEMO_PASSWORD_HASH, doc.fullName, doc.phone],
      );
      const userId = userRes.rows[0].id;

      await client.query(
        `INSERT INTO doctors (id, user_id, full_name, specialty, clinic_location, slot_duration_min, rating, review_count, years_experience, patient_count_label, hours_label, about, avatar_url)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)`,
        [
          doc.id,
          userId,
          doc.fullName,
          doc.specialty,
          doc.clinicLocation,
          doc.slotDurationMin,
          doc.rating,
          doc.reviewCount,
          doc.yearsExperience,
          doc.patientCountLabel,
          doc.hoursLabel,
          doc.about,
          doc.avatarUrl,
        ],
      );
    }

    // Preserve doc_01's exact 2026-12-08 slots (slot_01 through slot_11)
    await client.query(
      `INSERT INTO doctor_slots (id, doctor_id, slot_date, slot_start_time, is_available)
       VALUES
         ('slot_01', 'doc_01', '2026-12-08', '2026-12-08T09:00:00+05:30', FALSE),
         ('slot_02', 'doc_01', '2026-12-08', '2026-12-08T09:30:00+05:30', FALSE),
         ('slot_03', 'doc_01', '2026-12-08', '2026-12-08T10:00:00+05:30', FALSE),
         ('slot_04', 'doc_01', '2026-12-08', '2026-12-08T10:30:00+05:30', FALSE),
         ('slot_05', 'doc_01', '2026-12-08', '2026-12-08T11:00:00+05:30', FALSE),
         ('slot_06', 'doc_01', '2026-12-08', '2026-12-08T11:30:00+05:30', FALSE),
         ('slot_07', 'doc_01', '2026-12-08', '2026-12-08T14:00:00+05:30', FALSE),
         ('slot_08', 'doc_01', '2026-12-08', '2026-12-08T14:30:00+05:30', FALSE),
         ('slot_09', 'doc_01', '2026-12-08', '2026-12-08T15:00:00+05:30', TRUE),
         ('slot_10', 'doc_01', '2026-12-08', '2026-12-08T15:30:00+05:30', TRUE),
         ('slot_11', 'doc_01', '2026-12-08', '2026-12-08T16:00:00+05:30', TRUE)`,
    );

    // Batch-insert generated 7-day slots for doc_01 (Dec 9-14) and doc_02..doc_10 (Dec 8-14)
    const generatedSlots = buildGeneratedSlots();
    const slotIds = generatedSlots.map((s) => s.id);
    const slotDoctorIds = generatedSlots.map((s) => s.doctorId);
    const slotDates = generatedSlots.map((s) => s.slotDate);
    const slotStartTimes = generatedSlots.map((s) => s.slotStartTime);
    const slotAvailableFlags = generatedSlots.map((s) => s.isAvailable);

    await client.query(
      `INSERT INTO doctor_slots (id, doctor_id, slot_date, slot_start_time, is_available)
       SELECT * FROM UNNEST($1::text[], $2::text[], $3::date[], $4::timestamptz[], $5::boolean[])`,
      [slotIds, slotDoctorIds, slotDates, slotStartTimes, slotAvailableFlags],
    );

    // Preserve all 8 seeded appointments for doc_01 on 2026-12-08
    const nowTs = new Date().toISOString();
    await client.query(
      `INSERT INTO appointments (id, doctor_id, slot_id, patient_name, patient_phone, reason_text, status, scheduled_start_time, expected_start_time, cumulative_delay_min, sms_opt_in, booking_token, created_at)
       VALUES
         ('apt_01', 'doc_01', 'slot_01', 'Alice Johnson', '+1-555-0200', 'Routine checkup', 'COMPLETED', '2026-12-08T09:00:00+05:30', '2026-12-08T09:00:00+05:30', 0, FALSE, 'booking_01', $1),
         ('apt_02', 'doc_01', 'slot_02', 'Bob Smith', '+1-555-0201', 'Follow-up visit', 'COMPLETED', '2026-12-08T09:30:00+05:30', '2026-12-08T09:30:00+05:30', 0, FALSE, 'booking_02', $1),
         ('apt_03', 'doc_01', 'slot_03', 'Carol Davis', '+1-555-0202', 'Tooth pain', 'IN_PROGRESS', '2026-12-08T10:00:00+05:30', '2026-12-08T10:00:00+05:30', 0, TRUE, 'booking_03', $1),
         ('apt_04', 'doc_01', 'slot_04', 'David Wilson', '+1-555-0203', 'Cleaning', 'CHECKED_IN', '2026-12-08T10:30:00+05:30', '2026-12-08T10:30:00+05:30', 0, FALSE, 'booking_04', $1),
         ('apt_05', 'doc_01', 'slot_05', 'Emma Brown', '+1-555-0204', 'Annual exam', 'BOOKED', '2026-12-08T11:00:00+05:30', '2026-12-08T11:00:00+05:30', 0, FALSE, 'booking_05', $1),
         ('apt_06', 'doc_01', 'slot_06', 'Frank Miller', '+1-555-0205', 'Wisdom teeth', 'BOOKED', '2026-12-08T11:30:00+05:30', '2026-12-08T11:30:00+05:30', 0, FALSE, 'booking_06', $1),
         ('apt_07', 'doc_01', 'slot_07', 'Grace Lee', '+1-555-0206', 'Gum disease', 'BOOKED', '2026-12-08T14:00:00+05:30', '2026-12-08T14:00:00+05:30', 0, FALSE, 'booking_07', $1),
         ('apt_08', 'doc_01', 'slot_08', 'Hank Taylor', '+1-555-0207', 'Root canal', 'BOOKED', '2026-12-08T14:30:00+05:30', '2026-12-08T14:30:00+05:30', 0, FALSE, 'booking_08', $1)`,
      [nowTs],
    );

    // Insert READY AI summaries for all 8 pre-seeded appointments
    await client.query(`
      INSERT INTO ai_summaries (id, appointment_id, status, chief_complaint, key_symptoms_json, suggested_prep, model_name, created_at)
      VALUES
        (gen_random_uuid(), 'apt_01', 'READY', '[ROUTINE] Annual routine preventive health checkup', '["Routine wellness screening", "No acute symptoms reported"]', 'Review baseline vitals, immunization history, and preventive lab panels.', 'gemini-3.8-flash', now()),
        (gen_random_uuid(), 'apt_02', 'READY', '[ROUTINE] Outpatient clinical follow-up evaluation', '["Medication adherence check", "Progress review since last visit"]', 'Compare current vitals with prior visit note and confirm prescription refills.', 'gemini-3.8-flash', now()),
        (gen_random_uuid(), 'apt_03', 'READY', '[PRIORITY] Acute dental pain and thermal sensitivity', '["Localized tooth pain", "Thermal sensitivity", "Discomfort on chewing"]', 'Perform focused oral exam, check percussion tenderness, and plan pain relief.', 'gemini-3.8-flash', now()),
        (gen_random_uuid(), 'apt_04', 'READY', '[ROUTINE] Scheduled dental prophylaxis and oral checkup', '["Routine dental cleaning", "No acute oral pain reported"]', 'Verify oral hygiene baseline and check for gingival inflammation.', 'gemini-3.8-flash', now()),
        (gen_random_uuid(), 'apt_05', 'READY', '[ROUTINE] Comprehensive annual physical examination', '["Preventive physical exam", "Annual wellness screening"]', 'Record height, weight, blood pressure, and review annual screening labs.', 'gemini-3.8-flash', now()),
        (gen_random_uuid(), 'apt_06', 'READY', '[PRIORITY] Symptomatic third molar evaluation', '["Posterior jaw discomfort", "Possible impacted wisdom tooth", "Mild gum tenderness"]', 'Inspect posterior molars for impaction or swelling and review dental X-rays.', 'gemini-3.8-flash', now()),
        (gen_random_uuid(), 'apt_07', 'READY', '[PRIORITY] Periodontal inflammation evaluation', '["Gingival swelling", "Bleeding while brushing", "Gum sensitivity"]', 'Perform periodontal pocket assessment and review daily oral hygiene care.', 'gemini-3.8-flash', now()),
        (gen_random_uuid(), 'apt_08', 'READY', '[URGENT] Suspected pulpitis requiring endodontic review', '["Deep throbbing toothache", "Severe temperature sensitivity", "Nighttime pain"]', 'Assess periapical tenderness, check recent radiograph, and prepare endodontic care.', 'gemini-3.8-flash', now())
    `);

    // Insert 1 initial notification log
    await client.query(`
      INSERT INTO notification_logs (id, appointment_id, channel, recipient_phone, message_body, delivery_status, created_at)
      VALUES (gen_random_uuid(), 'apt_01', 'SMS', '+1-555-0200', 'Your appointment is confirmed for today at 09:00 AM', 'DELIVERED', now())
    `);

    await client.query('COMMIT');
    console.log('Database reset and seeded successfully');
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Failed to reset and seed database', error);
    throw error;
  } finally {
    client.release();
  }
}

// Allow running directly via: npx tsx src/db/seed.ts
const entryHref = process.argv[1] ? pathToFileURL(process.argv[1]).href : '';
if (import.meta.url === entryHref) {
  resetAndSeedDatabase()
    .then(async () => {
      await pool.end();
      console.log('Seed complete');
      process.exit(0);
    })
    .catch(async (err) => {
      await pool.end();
      console.error('Seed failed', err);
      process.exit(1);
    });
}

export { resetAndSeedDatabase };
