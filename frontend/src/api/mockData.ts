import type {
  Appointment,
  Doctor,
  DoctorSlot,
  NotificationLog,
} from '../types/contract';

export const MOCK_CLINIC_DATE = '2026-12-08';

export const CLINIC_DATES = [
  '2026-12-08',
  '2026-12-09',
  '2026-12-10',
  '2026-12-11',
  '2026-12-12',
  '2026-12-13',
  '2026-12-14',
] as const;

export const MOCK_DOCTORS: Doctor[] = [
  {
    id: 'doc_01',
    fullName: 'Dr. Ali Uzair',
    specialty: 'Senior Cardiologist',
    clinicLocation: 'ClinicQueue Heart & Vascular Wing, Suite 204',
    slotDurationMin: 20,
    rating: 4.9,
    reviewCount: 218,
    yearsExperience: 14,
    patientCountLabel: '3,400+',
    hoursLabel: '09:00 AM - 01:00 PM',
    about:
      'Board-certified cardiologist specializing in preventive cardiology, hypertension management, arrhythmia evaluation, and non-invasive cardiac diagnostics.',
    avatarUrl:
      'https://ui-avatars.com/api/?name=Ali+Uzair&background=EEF2FF&color=3B66F5&size=256&bold=true',
  },
  {
    id: 'doc_02',
    fullName: 'Dr. Alina Fatima',
    specialty: 'General Physician',
    clinicLocation: 'ClinicQueue Primary Care Center, Suite 102',
    slotDurationMin: 20,
    rating: 4.8,
    reviewCount: 164,
    yearsExperience: 9,
    patientCountLabel: '2,100+',
    hoursLabel: '09:00 AM - 01:00 PM',
    about:
      'Experienced general physician focused on acute outpatient care, chronic disease follow-ups, metabolic screening, and holistic family medicine.',
    avatarUrl:
      'https://ui-avatars.com/api/?name=Alina+Fatima&background=EEF2FF&color=3B66F5&size=256&bold=true',
  },
  {
    id: 'doc_03',
    fullName: 'Dr. Rajesh Kulkarni',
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
    avatarUrl:
      'https://ui-avatars.com/api/?name=Rajesh+Kulkarni&background=EEF2FF&color=3B66F5&size=256&bold=true',
  },
  {
    id: 'doc_04',
    fullName: 'Dr. Sneha Deshmukh',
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
    avatarUrl:
      'https://ui-avatars.com/api/?name=Sneha+Deshmukh&background=EEF2FF&color=3B66F5&size=256&bold=true',
  },
  {
    id: 'doc_05',
    fullName: 'Dr. Vikramaditya Nair',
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
    avatarUrl:
      'https://ui-avatars.com/api/?name=Vikramaditya+Nair&background=EEF2FF&color=3B66F5&size=256&bold=true',
  },
  {
    id: 'doc_06',
    fullName: 'Dr. Siddharth Joshi',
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
    avatarUrl:
      'https://ui-avatars.com/api/?name=Siddharth+Joshi&background=EEF2FF&color=3B66F5&size=256&bold=true',
  },
  {
    id: 'doc_07',
    fullName: 'Dr. Ananya Menon',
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
    avatarUrl:
      'https://ui-avatars.com/api/?name=Ananya+Menon&background=EEF2FF&color=3B66F5&size=256&bold=true',
  },
  {
    id: 'doc_08',
    fullName: 'Dr. Arjun Malhotra',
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
    avatarUrl:
      'https://ui-avatars.com/api/?name=Arjun+Malhotra&background=EEF2FF&color=3B66F5&size=256&bold=true',
  },
  {
    id: 'doc_09',
    fullName: 'Dr. Kavita Rao',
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
    avatarUrl:
      'https://ui-avatars.com/api/?name=Kavita+Rao&background=EEF2FF&color=3B66F5&size=256&bold=true',
  },
  {
    id: 'doc_10',
    fullName: 'Dr. Rohan Verma',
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
    avatarUrl:
      'https://ui-avatars.com/api/?name=Rohan+Verma&background=EEF2FF&color=3B66F5&size=256&bold=true',
  },
];

const DOC_01_DAY1_SLOTS: DoctorSlot[] = [
  {
    id: 'slot_01',
    doctorId: 'doc_01',
    slotDate: '2026-12-08',
    slotStartTime: '2026-12-08T09:00:00+05:30',
    isAvailable: false,
  },
  {
    id: 'slot_02',
    doctorId: 'doc_01',
    slotDate: '2026-12-08',
    slotStartTime: '2026-12-08T09:20:00+05:30',
    isAvailable: false,
  },
  {
    id: 'slot_03',
    doctorId: 'doc_01',
    slotDate: '2026-12-08',
    slotStartTime: '2026-12-08T09:40:00+05:30',
    isAvailable: false,
  },
  {
    id: 'slot_04',
    doctorId: 'doc_01',
    slotDate: '2026-12-08',
    slotStartTime: '2026-12-08T10:00:00+05:30',
    isAvailable: false,
  },
  {
    id: 'slot_05',
    doctorId: 'doc_01',
    slotDate: '2026-12-08',
    slotStartTime: '2026-12-08T10:20:00+05:30',
    isAvailable: false,
  },
  {
    id: 'slot_06',
    doctorId: 'doc_01',
    slotDate: '2026-12-08',
    slotStartTime: '2026-12-08T10:40:00+05:30',
    isAvailable: false,
  },
  {
    id: 'slot_07',
    doctorId: 'doc_01',
    slotDate: '2026-12-08',
    slotStartTime: '2026-12-08T11:00:00+05:30',
    isAvailable: false,
  },
  {
    id: 'slot_08',
    doctorId: 'doc_01',
    slotDate: '2026-12-08',
    slotStartTime: '2026-12-08T11:20:00+05:30',
    isAvailable: false,
  },
  {
    id: 'slot_09',
    doctorId: 'doc_01',
    slotDate: '2026-12-08',
    slotStartTime: '2026-12-08T11:40:00+05:30',
    isAvailable: true,
  },
  {
    id: 'slot_10',
    doctorId: 'doc_01',
    slotDate: '2026-12-08',
    slotStartTime: '2026-12-08T12:00:00+05:30',
    isAvailable: true,
  },
  {
    id: 'slot_11',
    doctorId: 'doc_01',
    slotDate: '2026-12-08',
    slotStartTime: '2026-12-08T12:20:00+05:30',
    isAvailable: true,
  },
];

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

function buildMockSlots(): DoctorSlot[] {
  const slots: DoctorSlot[] = [...DOC_01_DAY1_SLOTS];

  // doc_01 across 2026-12-09 through 2026-12-14
  for (const date of CLINIC_DATES.slice(1)) {
    const compactDate = date.replaceAll('-', '');
    DAILY_SLOT_TIMES.forEach((time, idx) => {
      slots.push({
        id: `slot_doc_01_${compactDate}_${String(idx + 1).padStart(2, '0')}`,
        doctorId: 'doc_01',
        slotDate: date,
        slotStartTime: `${date}T${time}+05:30`,
        isAvailable: true,
      });
    });
  }

  // doc_02 through doc_10 across all 7 dates
  for (const doc of MOCK_DOCTORS.slice(1)) {
    for (const date of CLINIC_DATES) {
      const compactDate = date.replaceAll('-', '');
      DAILY_SLOT_TIMES.forEach((time, idx) => {
        slots.push({
          id: `slot_${doc.id}_${compactDate}_${String(idx + 1).padStart(2, '0')}`,
          doctorId: doc.id,
          slotDate: date,
          slotStartTime: `${date}T${time}+05:30`,
          isAvailable: true,
        });
      });
    }
  }

  return slots;
}

export const MOCK_SLOTS: DoctorSlot[] = buildMockSlots();

export const MOCK_APPOINTMENTS: Appointment[] = [
  {
    id: 'apt_01',
    doctorId: 'doc_01',
    slotId: 'slot_01',
    patientName: 'Aarav Mehta',
    patientPhone: '+919876500101',
    reasonText: 'Quarterly blood pressure review and antihypertensive dose check',
    status: 'COMPLETED',
    scheduledStartTime: '2026-12-08T09:00:00+05:30',
    expectedStartTime: '2026-12-08T09:00:00+05:30',
    cumulativeDelayMin: 0,
    smsOptIn: true,
    bookingToken: 'CQ-20261208-001',
    aiSummary: {
      status: 'READY',
      chiefComplaint: 'Quarterly hypertension follow-up and medication review',
      urgency: 'ROUTINE',
      keySymptoms: ['Routine blood pressure check', 'No acute cardiac distress'],
      suggestedPrep: 'Review home BP log and confirm antihypertensive adherence.',
      doctorPrep: 'Review home BP log and confirm antihypertensive adherence.',
      modelName: 'gemini-3.8-flash',
    },
  },
  {
    id: 'apt_02',
    doctorId: 'doc_01',
    slotId: 'slot_02',
    patientName: 'Neha Kapoor',
    patientPhone: '+919876500102',
    reasonText: 'Follow-up on lipid profile lab results and statin tolerance',
    status: 'COMPLETED',
    scheduledStartTime: '2026-12-08T09:20:00+05:30',
    expectedStartTime: '2026-12-08T09:20:00+05:30',
    cumulativeDelayMin: 0,
    smsOptIn: true,
    bookingToken: 'CQ-20261208-002',
    aiSummary: {
      status: 'READY',
      chiefComplaint: 'Lipid panel follow-up and statin tolerance assessment',
      urgency: 'ROUTINE',
      keySymptoms: ['Lab review visit', 'Statin therapy follow-up'],
      suggestedPrep: 'Open latest lipid profile and hepatic panel before visit.',
      doctorPrep: 'Open latest lipid profile and hepatic panel before visit.',
      modelName: 'gemini-3.8-flash',
    },
  },
  {
    id: 'apt_03',
    doctorId: 'doc_01',
    slotId: 'slot_03',
    patientName: 'Rohan Sharma',
    patientPhone: '+919876500103',
    reasonText:
      'Intermittent palpitations over the past 5 days, especially in the evening with mild lightheadedness',
    status: 'IN_PROGRESS',
    scheduledStartTime: '2026-12-08T09:40:00+05:30',
    expectedStartTime: '2026-12-08T09:40:00+05:30',
    cumulativeDelayMin: 0,
    smsOptIn: true,
    bookingToken: 'CQ-20261208-003',
    aiSummary: {
      status: 'READY',
      chiefComplaint: 'Recurrent evening palpitations for 5 days',
      urgency: 'PRIORITY',
      keySymptoms: [
        'Irregular rapid heartbeat episodes lasting 5-10 minutes',
        'Mild lightheadedness during episodes',
        'No resting chest pain or syncope reported',
      ],
      suggestedPrep:
        'Obtain 12-lead resting ECG, check orthostatic vitals, and review caffeine/medication history.',
      doctorPrep:
        'Obtain 12-lead resting ECG, check orthostatic vitals, and review caffeine/medication history.',
      modelName: 'gemini-3.8-flash',
    },
  },
  {
    id: 'apt_04',
    doctorId: 'doc_01',
    slotId: 'slot_04',
    patientName: 'Priya Nair',
    patientPhone: '+919876500104',
    reasonText:
      'Mild chest tightness when climbing stairs for the last 2 weeks and shortness of breath on brisk walks',
    status: 'CHECKED_IN',
    scheduledStartTime: '2026-12-08T10:00:00+05:30',
    expectedStartTime: '2026-12-08T10:00:00+05:30',
    cumulativeDelayMin: 0,
    smsOptIn: true,
    bookingToken: 'CQ-20261208-004',
    aiSummary: {
      status: 'READY',
      chiefComplaint: 'Exertional chest tightness and dyspnea for 2 weeks',
      urgency: 'URGENT',
      keySymptoms: [
        'Chest tightness triggered by climbing stairs',
        'Mild exertional shortness of breath on brisk walking',
        'Symptoms resolve within minutes of resting',
      ],
      suggestedPrep:
        'Review baseline ECG, verify blood pressure and SpO2, and assess candidacy for stress echocardiography.',
      doctorPrep:
        'Review baseline ECG, verify blood pressure and SpO2, and assess candidacy for stress echocardiography.',
      modelName: 'gemini-3.8-flash',
    },
  },
  {
    id: 'apt_05',
    doctorId: 'doc_01',
    slotId: 'slot_05',
    patientName: 'Vikram Joshi',
    patientPhone: '+919876500105',
    reasonText: 'Bilateral ankle swelling noticed at the end of the workday',
    status: 'BOOKED',
    scheduledStartTime: '2026-12-08T10:20:00+05:30',
    expectedStartTime: '2026-12-08T10:20:00+05:30',
    cumulativeDelayMin: 0,
    smsOptIn: true,
    bookingToken: 'CQ-20261208-005',
    aiSummary: {
      status: 'READY',
      chiefComplaint: 'Dependent bilateral lower-extremity edema',
      urgency: 'PRIORITY',
      keySymptoms: ['Bilateral ankle swelling', 'Worse at end of workday'],
      suggestedPrep: 'Check pedal edema grade, JVP, and recent renal/cardiac labs.',
      doctorPrep: 'Check pedal edema grade, JVP, and recent renal/cardiac labs.',
      modelName: 'gemini-3.8-flash',
    },
  },
  {
    id: 'apt_06',
    doctorId: 'doc_01',
    slotId: 'slot_06',
    patientName: 'Sanya Verma',
    patientPhone: '+919876500106',
    reasonText: 'Elevated morning home blood pressure readings (148/94 mmHg)',
    status: 'BOOKED',
    scheduledStartTime: '2026-12-08T10:40:00+05:30',
    expectedStartTime: '2026-12-08T10:40:00+05:30',
    cumulativeDelayMin: 0,
    smsOptIn: true,
    bookingToken: 'CQ-20261208-006',
    aiSummary: {
      status: 'READY',
      chiefComplaint: 'Elevated morning home blood pressure readings',
      urgency: 'PRIORITY',
      keySymptoms: ['Home BP 148/94 mmHg', 'Morning blood pressure elevation'],
      suggestedPrep: 'Repeat bilateral seated BP and review sodium/medication timing.',
      doctorPrep: 'Repeat bilateral seated BP and review sodium/medication timing.',
      modelName: 'gemini-3.8-flash',
    },
  },
  {
    id: 'apt_07',
    doctorId: 'doc_01',
    slotId: 'slot_07',
    patientName: 'Kabir Malhotra',
    patientPhone: '+919876500107',
    reasonText: 'Pre-operative cardiac clearance ahead of elective knee surgery',
    status: 'BOOKED',
    scheduledStartTime: '2026-12-08T11:00:00+05:30',
    expectedStartTime: '2026-12-08T11:00:00+05:30',
    cumulativeDelayMin: 0,
    smsOptIn: true,
    bookingToken: 'CQ-20261208-007',
    aiSummary: {
      status: 'READY',
      chiefComplaint: 'Pre-operative cardiovascular risk evaluation',
      urgency: 'ROUTINE',
      keySymptoms: ['Elective knee surgery clearance', 'Functional capacity review'],
      suggestedPrep: 'Review baseline ECG, surgical checklist, and exercise tolerance.',
      doctorPrep: 'Review baseline ECG, surgical checklist, and exercise tolerance.',
      modelName: 'gemini-3.8-flash',
    },
  },
  {
    id: 'apt_08',
    doctorId: 'doc_01',
    slotId: 'slot_08',
    patientName: 'Meera Iyer',
    patientPhone: '+919876500108',
    reasonText: 'Annual echocardiogram review and prescription renewal',
    status: 'BOOKED',
    scheduledStartTime: '2026-12-08T11:20:00+05:30',
    expectedStartTime: '2026-12-08T11:20:00+05:30',
    cumulativeDelayMin: 0,
    smsOptIn: true,
    bookingToken: 'CQ-20261208-008',
    aiSummary: {
      status: 'READY',
      chiefComplaint: 'Annual echocardiogram review and prescription renewal',
      urgency: 'ROUTINE',
      keySymptoms: ['Echocardiogram follow-up', 'Maintenance medication renewal'],
      suggestedPrep: 'Compare current echo LVEF/valvular findings with prior baseline.',
      doctorPrep: 'Compare current echo LVEF/valvular findings with prior baseline.',
      modelName: 'gemini-3.8-flash',
    },
  },
];

export const MOCK_NOTIFICATIONS: NotificationLog[] = [
  {
    id: 'notif_01',
    appointmentId: 'apt_04',
    channel: 'WHATSAPP',
    recipientPhone: '+919876500104',
    messageBody:
      'ClinicQueue: Confirmed with Dr. Ali Uzair on 2026-12-08 at 10:00 AM (+05:30). Token: CQ-20261208-004.',
    deliveryStatus: 'DELIVERED',
    createdAt: '2026-12-08T08:35:00+05:30',
  },
];
