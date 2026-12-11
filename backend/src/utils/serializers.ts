import { type Doctor, type DoctorSlot, type Appointment, type AiSummary, type NotificationLog, type AppointmentStatus, type SummaryStatus, type NotificationChannel, type NotificationDeliveryStatus } from '../types/contract.js';

// Doctor: maps db row (snake_case) -> frontend contract (camelCase)
export function serializeDoctor(row: {
  id: string;
  user_id: string;
  full_name: string;
  specialty: string;
  clinic_location: string;
  slot_duration_min: number;
  rating: number;
  review_count: number;
  years_experience: number;
  patient_count_label: string;
  hours_label: string;
  about: string;
  avatar_url: string;
}): Doctor {
  return {
    id: row.id,
    fullName: row.full_name,
    specialty: row.specialty,
    clinicLocation: row.clinic_location,
    slotDurationMin: row.slot_duration_min,
    rating: row.rating,
    reviewCount: row.review_count,
    yearsExperience: row.years_experience,
    patientCountLabel: row.patient_count_label,
    hoursLabel: row.hours_label,
    about: row.about,
    avatarUrl: row.avatar_url,
  };
}

// DoctorSlot: maps db row (snake_case) -> frontend contract (camelCase)
export function serializeDoctorSlot(row: {
  id: string;
  doctor_id: string;
  slot_date: string;
  slot_start_time: string;
  is_available: boolean;
}): DoctorSlot {
  return {
    id: row.id,
    doctorId: row.doctor_id,
    slotDate: row.slot_date,
    slotStartTime: row.slot_start_time,
    isAvailable: row.is_available,
  };
}

// Appointment: maps db row (snake_case) -> frontend contract (camelCase)
export function serializeAppointment(row: {
  id: string;
  doctor_id: string;
  slot_id: string;
  patient_name: string;
  patient_phone: string;
  reason_text: string;
  status: string;
  scheduled_start_time: string;
  expected_start_time: string;
  cumulative_delay_min: number;
  sms_opt_in: boolean;
  booking_token: string;
  created_at: string;
}): Appointment {
  return {
    id: row.id,
    doctorId: row.doctor_id,
    slotId: row.slot_id,
    patientName: row.patient_name,
    patientPhone: row.patient_phone,
    reasonText: row.reason_text,
    status: row.status as AppointmentStatus,
    scheduledStartTime: row.scheduled_start_time,
    expectedStartTime: row.expected_start_time,
    cumulativeDelayMin: row.cumulative_delay_min,
    smsOptIn: row.sms_opt_in,
    bookingToken: row.booking_token,
    aiSummary: undefined,
  };
}

// AiSummary: maps db row (snake_case) -> frontend contract (camelCase)
export function serializeAiSummary(row: {
  id: string;
  appointment_id: string;
  status: string;
  chief_complaint: string | null;
  key_symptoms_json: string | string[] | null;
  suggested_prep: string | null;
  model_name: string | null;
  created_at: string;
}): AiSummary {
  let keySymptoms: string[] = [];
  if (Array.isArray(row.key_symptoms_json)) {
    keySymptoms = row.key_symptoms_json;
  } else if (typeof row.key_symptoms_json === 'string' && row.key_symptoms_json.trim().length > 0) {
    try {
      const parsed = JSON.parse(row.key_symptoms_json);
      keySymptoms = Array.isArray(parsed) ? parsed : [row.key_symptoms_json];
    } catch {
      keySymptoms = [row.key_symptoms_json];
    }
  }

  return {
    status: row.status as SummaryStatus,
    chiefComplaint: row.chief_complaint,
    keySymptoms,
    suggestedPrep: row.suggested_prep,
    modelName: row.model_name ?? undefined,
  };
}

// DelayEvent: maps db row (snake_case) -> API response (camelCase)
export function serializeDelayEvent(row: {
  id: string;
  doctor_id: string;
  delay_minutes: number;
  triggered_by: string | null;
  created_at: string;
}) {
  return {
    id: row.id,
    doctorId: row.doctor_id,
    delayMinutes: row.delay_minutes,
    triggeredBy: row.triggered_by,
    createdAt: row.created_at,
  };
}

// NotificationLog: maps db row (snake_case) -> frontend contract (camelCase)
export function serializeNotificationLog(row: {
  id: string;
  appointment_id: string;
  channel: string;
  recipient_phone: string;
  message_body: string;
  delivery_status: string;
  created_at: string;
}): NotificationLog {
  return {
    id: row.id,
    appointmentId: row.appointment_id,
    channel: row.channel as NotificationChannel,
    recipientPhone: row.recipient_phone,
    messageBody: row.message_body,
    deliveryStatus: row.delivery_status as NotificationDeliveryStatus,
    createdAt: row.created_at,
  };
}