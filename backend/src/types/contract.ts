/**
 * Frozen backend API contract types for ClinicQueue.
 * All property names use camelCase and timestamps use ISO-8601 strings with +05:30 offset.
 * Mirrored from frontend/src/types/contract.ts - DO NOT MODIFY INDEPENDENTLY.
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
  status?: AppointmentStatus | SummaryStatus;
  bookingToken?: string;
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

/**
 * Internal backend row types - not exported in API DTOs
 * These represent database records and may contain additional fields
 */

export interface UserRow extends User {
  passwordHash: string;
  createdAt: string;
  updatedAt: string;
}

export interface DoctorRow extends Doctor {
  userId: string;
  createdAt: string;
  updatedAt: string;
}

export interface DoctorSlotRow extends DoctorSlot {
  createdAt: string;
  updatedAt: string;
}

export interface AppointmentRow extends Appointment {
  patientId: string;
  createdAt: string;
  updatedAt: string;
}

export interface NotificationLogRow extends NotificationLog {
  sentAt: string | null;
  deliveredAt: string | null;
  failedAt: string | null;
  errorMessage: string | null;
}