/**
 * Frozen backend API contract types for ClinicQueue.
 * All property names use camelCase and timestamps use ISO-8601 strings with +05:30 offset.
 */

export type UserRole = 'PATIENT' | 'DOCTOR' | 'STAFF';

export type AppointmentStatus =
  | 'BOOKED'
  | 'CHECKED_IN'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'NO_SHOW';

export type SummaryStatus = 'PENDING' | 'READY' | 'UNAVAILABLE';

export type QueueEventType =
  | 'BOOKING_CREATED'
  | 'STATUS_UPDATED'
  | 'DELAY_APPLIED'
  | 'SUMMARY_READY'
  | 'BOOKING_CANCELLED';

export type NotificationChannel = 'SMS' | 'WHATSAPP';

export type NotificationDeliveryStatus = 'SENT' | 'DELIVERED' | 'FAILED';

export interface User {
  id: string;
  email: string;
  role: UserRole;
  fullName: string;
  phone?: string;
  doctorId?: string;
}

export interface Doctor {
  id: string;
  fullName: string;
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

export interface DoctorSlot {
  id: string;
  doctorId: string;
  /** Date string in YYYY-MM-DD format. */
  slotDate: string;
  /** ISO-8601 timestamp with +05:30 offset. */
  slotStartTime: string;
  isAvailable: boolean;
}

export type TriageUrgency = 'ROUTINE' | 'PRIORITY' | 'URGENT';

export interface AiSummary {
  status: SummaryStatus;
  chiefComplaint: string | null;
  urgency?: TriageUrgency;
  keySymptoms: string[];
  suggestedPrep: string | null;
  doctorPrep?: string | null;
  modelName?: string;
}

export interface Appointment {
  id: string;
  doctorId: string;
  slotId: string;
  patientName: string;
  patientPhone: string;
  reasonText: string;
  status: AppointmentStatus;
  /** ISO-8601 timestamp with +05:30 offset. */
  scheduledStartTime: string;
  /** ISO-8601 timestamp with +05:30 offset. */
  expectedStartTime: string;
  cumulativeDelayMin: number;
  smsOptIn: boolean;
  bookingToken: string;
  aiSummary?: AiSummary;
}

export interface NotificationLog {
  id: string;
  appointmentId: string;
  channel: NotificationChannel;
  recipientPhone: string;
  messageBody: string;
  deliveryStatus: NotificationDeliveryStatus;
  /** ISO-8601 timestamp with +05:30 offset. */
  createdAt: string;
}

export interface QueueDelayUpdate {
  appointmentId: string;
  /** ISO-8601 timestamp with +05:30 offset. */
  expectedStartTime: string;
  cumulativeDelayMin: number;
}

export interface QueueSsePayload {
  delayMinutes?: number;
  updatedAppointments?: QueueDelayUpdate[];
  appointmentId?: string;
  status?: AppointmentStatus;
}

export interface QueueSseEvent {
  eventId: string;
  type: QueueEventType;
  /** ISO-8601 timestamp with +05:30 offset. */
  timestamp: string;
  doctorId: string;
  payload: QueueSsePayload;
}

export interface ApiErrorResponse {
  error: string;
  message: string;
}
