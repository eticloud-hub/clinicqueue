/// <reference types="vite/client" />

import type {
  AiSummary,
  ApiErrorResponse,
  Appointment,
  AppointmentStatus,
  Doctor,
  DoctorSlot,
  NotificationLog,
  QueueDelayUpdate,
  QueueSseEvent,
  User,
  UserRole,
} from '../types/contract';
import { addMinutesToIso, formatTime12h } from '../utils/time';
import {
  MOCK_APPOINTMENTS,
  MOCK_DOCTORS,
  MOCK_NOTIFICATIONS,
  MOCK_SLOTS,
} from './mockData';

export const AUTH_STORAGE_KEY = 'clinicqueue_auth';
export const AUTH_TOKEN_STORAGE_KEY = 'clinicqueue_auth_token';
export const MOCK_STATE_STORAGE_KEY = 'clinicqueue_mock_state_v1';
export const MOCK_SSE_EVENT_NAME = 'clinicqueue:sse';

const rawApiBaseUrl = import.meta.env?.VITE_API_BASE_URL?.trim() ?? '';
const useMockEnv = import.meta.env?.VITE_USE_MOCK;

export const API_BASE_URL = rawApiBaseUrl.replace(/\/+$/, '');
export const IS_MOCK_MODE = !(Boolean(API_BASE_URL) && useMockEnv === 'false');

export class ApiClientError extends Error {
  readonly status: number;
  readonly error: string;

  constructor(status: number, error: string, message: string) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.error = error;
  }
}

export interface DemoLoginResponse {
  token: string;
  user: User;
}

export interface CreateAppointmentInput {
  doctorId: string;
  slotId: string;
  patientName: string;
  patientPhone: string;
  reasonText: string;
  smsOptIn: boolean;
}

export interface CreateAppointmentResponse {
  appointment: Appointment;
  bookingToken: string;
}

export interface AppointmentByTokenResponse {
  appointment: Appointment;
  queuePosition: number;
}

export interface CancelAppointmentResponse {
  cancelled: true;
}

export interface UpdateAppointmentStatusResponse {
  appointment: Appointment;
}

export interface ApplyDoctorDelayResponse {
  delayEvent: QueueSseEvent;
  affectedCount: number;
  updatedAppointments: QueueDelayUpdate[];
}

export interface ResetDemoResponse {
  reset: true;
  seededCount: number;
}

interface MockDbState {
  doctors: Doctor[];
  slots: DoctorSlot[];
  appointments: Appointment[];
  notifications: NotificationLog[];
  nextSeq: number;
}

const ACTIVE_QUEUE_STATUSES = new Set<AppointmentStatus>([
  'BOOKED',
  'CHECKED_IN',
  'IN_PROGRESS',
]);

const DELAYABLE_STATUSES = new Set<AppointmentStatus>(['BOOKED', 'CHECKED_IN']);

let fallbackMemoryState: MockDbState | null = null;

function cloneData<T>(value: T): T {
  if (typeof structuredClone === 'function') {
    return structuredClone(value);
  }
  return JSON.parse(JSON.stringify(value)) as T;
}

function createInitialMockState(): MockDbState {
  return {
    doctors: cloneData(MOCK_DOCTORS),
    slots: cloneData(MOCK_SLOTS),
    appointments: cloneData(MOCK_APPOINTMENTS),
    notifications: cloneData(MOCK_NOTIFICATIONS),
    nextSeq: 100,
  };
}

function hasSessionStorage(): boolean {
  try {
    return (
      typeof window !== 'undefined' &&
      typeof window.sessionStorage !== 'undefined'
    );
  } catch {
    return false;
  }
}

function loadMockState(): MockDbState {
  if (hasSessionStorage()) {
    try {
      const raw = window.sessionStorage.getItem(MOCK_STATE_STORAGE_KEY);
      if (raw) {
        return JSON.parse(raw) as MockDbState;
      }
    } catch {
      // Fall back to re-seeding if stored JSON is corrupted or inaccessible.
    }
    const seeded = createInitialMockState();
    saveMockState(seeded);
    return seeded;
  }

  if (!fallbackMemoryState) {
    fallbackMemoryState = createInitialMockState();
  }
  return cloneData(fallbackMemoryState);
}

function saveMockState(state: MockDbState): void {
  fallbackMemoryState = cloneData(state);
  if (hasSessionStorage()) {
    try {
      window.sessionStorage.setItem(
        MOCK_STATE_STORAGE_KEY,
        JSON.stringify(state),
      );
    } catch {
      // Ignore storage quota errors while preserving in-memory fallback.
    }
  }
}

function nowIsoIst(): string {
  const istOffsetMs = (5 * 60 + 30) * 60_000;
  const shifted = new Date(Date.now() + istOffsetMs);
  const pad = (n: number) => String(n).padStart(2, '0');

  return `${shifted.getUTCFullYear()}-${pad(shifted.getUTCMonth() + 1)}-${pad(shifted.getUTCDate())}T${pad(shifted.getUTCHours())}:${pad(shifted.getUTCMinutes())}:${pad(shifted.getUTCSeconds())}+05:30`;
}

function emitMockSseEvent(event: QueueSseEvent): void {
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    window.dispatchEvent(
      new CustomEvent<QueueSseEvent>(MOCK_SSE_EVENT_NAME, { detail: event }),
    );
  }
}

function buildSseEvent(
  state: MockDbState,
  type: QueueSseEvent['type'],
  doctorId: string,
  payload: QueueSseEvent['payload'],
): QueueSseEvent {
  state.nextSeq += 1;
  return {
    eventId: `evt_${Date.now()}_${state.nextSeq}`,
    type,
    timestamp: nowIsoIst(),
    doctorId,
    payload,
  };
}

function buildSimulatedAiSummary(reasonText: string): AiSummary {
  const cleanedReason = reasonText.trim();
  const lower = cleanedReason.toLowerCase();
  const clauses = cleanedReason
    .split(/[.;,]+/)
    .map((part) => part.trim())
    .filter((part) => part.length > 0);

  const urgency = /\bchest\b|\bbreath|\bpalpitation|\bfaint|\bsevere\b/i.test(lower)
    ? 'URGENT'
    : /\bfever\b|\bdizz|\bpain\b|\bswell/i.test(lower)
      ? 'PRIORITY'
      : 'ROUTINE';

  const primarySymptom = clauses[0] ?? 'Outpatient consultation requested';
  const secondarySymptom =
    clauses[1] ?? 'Patient self-reported visit reason via intake form';
  const tertiarySymptom =
    clauses[2] ?? 'No emergency red flags flagged during online intake';
  const prep =
    'Verify baseline vitals, review prior medications, and focus exam on chief complaint.';

  return {
    status: 'READY',
    chiefComplaint:
      cleanedReason.length > 90
        ? `${cleanedReason.slice(0, 87)}...`
        : cleanedReason,
    urgency,
    keySymptoms: [primarySymptom, secondarySymptom, tertiarySymptom],
    suggestedPrep: prep,
    doctorPrep: prep,
    modelName: 'gemini-3.8-flash',
  };
}

function scheduleMockAiSummary(appointmentId: string, doctorId: string): void {
  setTimeout(() => {
    const state = loadMockState();
    const target = state.appointments.find((apt) => apt.id === appointmentId);
    if (!target || target.status === 'CANCELLED') {
      return;
    }

    target.aiSummary = buildSimulatedAiSummary(target.reasonText);
    const event = buildSseEvent(state, 'SUMMARY_READY', doctorId, {
      appointmentId: target.id,
      status: target.status,
    });
    saveMockState(state);
    emitMockSseEvent(event);
  }, 1500);
}

function getAuthTokenFromStorage(): string | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return null;
    }
    const authRaw = window.localStorage.getItem(AUTH_STORAGE_KEY);
    if (authRaw) {
      const parsed = JSON.parse(authRaw) as { token?: unknown };
      if (typeof parsed?.token === 'string' && parsed.token.length > 0) {
        return parsed.token;
      }
    }
    return window.localStorage.getItem(AUTH_TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

async function liveFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set('Content-Type', 'application/json');

  const token = getAuthTokenFromStorage();
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers,
  });

  if (!response.ok) {
    let errorCode = 'REQUEST_FAILED';
    let message = `Request failed with status ${response.status}`;

    try {
      const parsed = (await response.json()) as Partial<ApiErrorResponse>;
      if (parsed.error) errorCode = parsed.error;
      if (parsed.message) message = parsed.message;
    } catch {
      // Preserve fallback error payload when body is not JSON.
    }

    throw new ApiClientError(response.status, errorCode, message);
  }

  return (await response.json()) as T;
}

export async function demoLogin(
  role: UserRole,
  doctorId?: string,
): Promise<DemoLoginResponse> {
  if (!IS_MOCK_MODE) {
    const resolvedId =
      role === 'DOCTOR'
        ? (doctorId ?? 'doc_01')
        : role === 'STAFF'
          ? 'usr_staff_01'
          : 'usr_patient_01';
    return liveFetch<DemoLoginResponse>('/auth/demo-login', {
      method: 'POST',
      body: JSON.stringify({ id: resolvedId, role, doctorId }),
    });
  }

  const state = loadMockState();

  if (role === 'DOCTOR') {
    const doctor =
      state.doctors.find((doc) => doc.id === (doctorId ?? 'doc_01')) ??
      state.doctors[0];

    if (!doctor) {
      throw new ApiClientError(404, 'DOCTOR_NOT_FOUND', 'No doctor found.');
    }

    return {
      token: `mock-jwt-doctor-${doctor.id}`,
      user: {
        id: `usr_${doctor.id}`,
        email: `${doctor.id}@clinicqueue.demo`,
        role: 'DOCTOR',
        fullName: doctor.fullName,
        doctorId: doctor.id,
      },
    };
  }

  if (role === 'STAFF') {
    return {
      token: 'mock-jwt-staff-01',
      user: {
        id: 'usr_staff_01',
        email: 'staff@clinicqueue.demo',
        role: 'STAFF',
        fullName: 'Front Desk Coordinator',
      },
    };
  }

  return {
    token: 'mock-jwt-patient-01',
    user: {
      id: 'usr_patient_01',
      email: 'patient@clinicqueue.demo',
      role: 'PATIENT',
      fullName: 'Demo Patient',
      phone: '+919876500199',
    },
  };
}

export async function getDoctors(): Promise<Doctor[]> {
  if (!IS_MOCK_MODE) {
    const data = await liveFetch<Doctor[] | { doctors: Doctor[] }>('/doctors');
    const list = Array.isArray(data) ? data : (data.doctors ?? []);
    return list.map((doc) => ({
      ...doc,
      slotDurationMin: Number(doc.slotDurationMin),
      rating: Number(doc.rating),
      reviewCount: Number(doc.reviewCount),
      yearsExperience: Number(doc.yearsExperience),
    }));
  }

  const state = loadMockState();
  return cloneData(state.doctors);
}

export async function getDoctorSlots(
  doctorId: string,
  date: string,
): Promise<DoctorSlot[]> {
  if (!IS_MOCK_MODE) {
    const params = new URLSearchParams({ doctorId, date });
    const data = await liveFetch<DoctorSlot[] | { slots: DoctorSlot[] }>(
      `/doctors/${encodeURIComponent(doctorId)}/slots?${params.toString()}`,
    );
    return Array.isArray(data) ? data : (data.slots ?? []);
  }

  const state = loadMockState();
  return cloneData(
    state.slots
      .filter((slot) => slot.doctorId === doctorId && slot.slotDate === date)
      .sort((a, b) => a.slotStartTime.localeCompare(b.slotStartTime)),
  );
}

export async function createAppointment(
  input: CreateAppointmentInput,
): Promise<CreateAppointmentResponse> {
  if (!IS_MOCK_MODE) {
    return liveFetch<CreateAppointmentResponse>('/appointments', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  }

  const state = loadMockState();
  const slot = state.slots.find(
    (s) => s.id === input.slotId && s.doctorId === input.doctorId,
  );

  if (!slot) {
    throw new ApiClientError(
      404,
      'SLOT_NOT_FOUND',
      'Selected time slot could not be found.',
    );
  }

  if (!slot.isAvailable) {
    throw new ApiClientError(
      409,
      'SLOT_ALREADY_BOOKED',
      'This time slot was just booked. Please select another slot.',
    );
  }

  slot.isAvailable = false;
  state.nextSeq += 1;

  const idSuffix = String(state.nextSeq).padStart(3, '0');
  const appointmentId = `apt_${idSuffix}`;
  const bookingToken = `CQ-${slot.slotDate.replaceAll('-', '')}-${idSuffix}`;

  const appointment: Appointment = {
    id: appointmentId,
    doctorId: input.doctorId,
    slotId: slot.id,
    patientName: input.patientName.trim(),
    patientPhone: input.patientPhone.trim(),
    reasonText: input.reasonText.trim(),
    status: 'BOOKED',
    scheduledStartTime: slot.slotStartTime,
    expectedStartTime: slot.slotStartTime,
    cumulativeDelayMin: 0,
    smsOptIn: input.smsOptIn,
    bookingToken,
    aiSummary: {
      status: 'PENDING',
      chiefComplaint: null,
      keySymptoms: [],
      suggestedPrep: null,
    },
  };

  state.appointments.push(appointment);

  if (input.smsOptIn) {
    const doctor = state.doctors.find((d) => d.id === input.doctorId);
    const doctorName = doctor?.fullName ?? 'your doctor';
    state.nextSeq += 1;
    state.notifications.unshift({
      id: `notif_${state.nextSeq}`,
      appointmentId: appointment.id,
      channel: 'WHATSAPP',
      recipientPhone: appointment.patientPhone,
      messageBody: `ClinicQueue: Confirmed with ${doctorName} on ${slot.slotDate} at ${formatTime12h(appointment.scheduledStartTime)} (+05:30). Token: ${bookingToken}.`,
      deliveryStatus: 'DELIVERED',
      createdAt: nowIsoIst(),
    });
  }

  const createdEvent = buildSseEvent(
    state,
    'BOOKING_CREATED',
    input.doctorId,
    {
      appointmentId: appointment.id,
      status: appointment.status,
    },
  );

  saveMockState(state);
  emitMockSseEvent(createdEvent);
  scheduleMockAiSummary(appointment.id, input.doctorId);

  return {
    appointment: cloneData(appointment),
    bookingToken,
  };
}

export async function getAppointmentByToken(
  bookingToken: string,
): Promise<AppointmentByTokenResponse> {
  if (!IS_MOCK_MODE) {
    return liveFetch<AppointmentByTokenResponse>(
      `/appointments/track/${encodeURIComponent(bookingToken)}`,
    );
  }

  const state = loadMockState();
  const appointment = state.appointments.find(
    (apt) => apt.bookingToken === bookingToken,
  );

  if (!appointment) {
    throw new ApiClientError(
      404,
      'APPOINTMENT_NOT_FOUND',
      'No appointment found for the provided booking token.',
    );
  }

  let queuePosition = 0;
  if (ACTIVE_QUEUE_STATUSES.has(appointment.status)) {
    queuePosition = state.appointments.filter(
      (other) =>
        other.doctorId === appointment.doctorId &&
        other.id !== appointment.id &&
        ACTIVE_QUEUE_STATUSES.has(other.status) &&
        other.scheduledStartTime < appointment.scheduledStartTime,
    ).length;
  }

  return {
    appointment: cloneData(appointment),
    queuePosition,
  };
}

export async function cancelAppointment(
  appointmentId: string,
  bookingToken?: string,
): Promise<CancelAppointmentResponse> {
  if (!IS_MOCK_MODE) {
    await liveFetch<{ success?: boolean; cancelled?: boolean }>(
      `/appointments/${encodeURIComponent(appointmentId)}`,
      {
        method: 'DELETE',
        body: JSON.stringify({ appointmentId, bookingToken }),
      },
    );
    return { cancelled: true };
  }

  const state = loadMockState();
  const appointment = state.appointments.find(
    (apt) => apt.id === appointmentId,
  );

  if (!appointment) {
    throw new ApiClientError(
      404,
      'APPOINTMENT_NOT_FOUND',
      'Appointment could not be found.',
    );
  }

  if (bookingToken && appointment.bookingToken !== bookingToken) {
    throw new ApiClientError(
      403,
      'INVALID_BOOKING_TOKEN',
      'Booking token does not match this appointment.',
    );
  }

  appointment.status = 'CANCELLED';

  const slot = state.slots.find((s) => s.id === appointment.slotId);
  if (slot) {
    slot.isAvailable = true;
  }

  const cancelledEvent = buildSseEvent(
    state,
    'BOOKING_CANCELLED',
    appointment.doctorId,
    {
      appointmentId: appointment.id,
      status: 'CANCELLED',
    },
  );

  saveMockState(state);
  emitMockSseEvent(cancelledEvent);

  return { cancelled: true };
}

export async function getQueue(
  doctorId?: string,
  date?: string,
): Promise<Appointment[]> {
  if (!IS_MOCK_MODE) {
    const params = new URLSearchParams();
    if (doctorId) params.set('doctorId', doctorId);
    if (date) params.set('date', date);
    const query = params.toString();
    const data = await liveFetch<Appointment[] | { queue: Appointment[] }>(
      `/queue${query ? `?${query}` : ''}`,
    );
    return Array.isArray(data) ? data : (data.queue ?? []);
  }

  const state = loadMockState();
  return cloneData(
    state.appointments
      .filter((apt) => {
        if (doctorId && apt.doctorId !== doctorId) return false;
        if (date && !apt.scheduledStartTime.startsWith(date)) return false;
        return true;
      })
      .sort((a, b) =>
        a.scheduledStartTime.localeCompare(b.scheduledStartTime),
      ),
  );
}

export async function updateAppointmentStatus(
  appointmentId: string,
  status: AppointmentStatus,
): Promise<UpdateAppointmentStatusResponse> {
  if (!IS_MOCK_MODE) {
    return liveFetch<UpdateAppointmentStatusResponse>(
      `/appointments/${encodeURIComponent(appointmentId)}/status`,
      {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      },
    );
  }

  const state = loadMockState();
  const appointment = state.appointments.find(
    (apt) => apt.id === appointmentId,
  );

  if (!appointment) {
    throw new ApiClientError(
      404,
      'APPOINTMENT_NOT_FOUND',
      'Appointment could not be found.',
    );
  }

  appointment.status = status;

  if (status === 'CANCELLED') {
    const slot = state.slots.find((s) => s.id === appointment.slotId);
    if (slot) {
      slot.isAvailable = true;
    }
  }

  const statusEvent = buildSseEvent(
    state,
    'STATUS_UPDATED',
    appointment.doctorId,
    {
      appointmentId: appointment.id,
      status,
    },
  );

  saveMockState(state);
  emitMockSseEvent(statusEvent);

  return {
    appointment: cloneData(appointment),
  };
}

export async function applyDoctorDelay(
  doctorId: string,
  delayMinutes: number,
): Promise<ApplyDoctorDelayResponse> {
  if (!IS_MOCK_MODE) {
    return liveFetch<ApplyDoctorDelayResponse>(
      `/doctors/${encodeURIComponent(doctorId)}/delay`,
      {
        method: 'POST',
        body: JSON.stringify({ delayMinutes }),
      },
    );
  }

  if (
    !Number.isFinite(delayMinutes) ||
    delayMinutes < 1 ||
    delayMinutes > 120
  ) {
    throw new ApiClientError(
      400,
      'INVALID_DELAY_MINUTES',
      'delayMinutes must be between 1 and 120.',
    );
  }

  const state = loadMockState();
  const doctor = state.doctors.find((d) => d.id === doctorId);
  const doctorName = doctor?.fullName ?? 'your doctor';
  const updatedAppointments: QueueDelayUpdate[] = [];

  for (const appointment of state.appointments) {
    if (
      appointment.doctorId !== doctorId ||
      !DELAYABLE_STATUSES.has(appointment.status)
    ) {
      continue;
    }

    appointment.expectedStartTime = addMinutesToIso(
      appointment.expectedStartTime,
      delayMinutes,
    );
    appointment.cumulativeDelayMin += delayMinutes;

    updatedAppointments.push({
      appointmentId: appointment.id,
      expectedStartTime: appointment.expectedStartTime,
      cumulativeDelayMin: appointment.cumulativeDelayMin,
    });

    if (appointment.smsOptIn) {
      state.nextSeq += 1;
      state.notifications.unshift({
        id: `notif_${state.nextSeq}`,
        appointmentId: appointment.id,
        channel: 'WHATSAPP',
        recipientPhone: appointment.patientPhone,
        messageBody: `ClinicQueue Update: ${doctorName}'s clinic is delayed by ${delayMinutes} min. Your updated expected time is ${formatTime12h(appointment.expectedStartTime)} (+05:30).`,
        deliveryStatus: 'DELIVERED',
        createdAt: nowIsoIst(),
      });
    }
  }

  const delayEvent = buildSseEvent(state, 'DELAY_APPLIED', doctorId, {
    delayMinutes,
    updatedAppointments,
  });

  saveMockState(state);
  emitMockSseEvent(delayEvent);

  return {
    delayEvent,
    affectedCount: updatedAppointments.length,
    updatedAppointments,
  };
}

export async function getNotifications(
  limit?: number,
): Promise<NotificationLog[]> {
  if (!IS_MOCK_MODE) {
    const params = new URLSearchParams();
    if (limit !== undefined) {
      params.set('limit', String(limit));
    }
    const query = params.toString();
    const data = await liveFetch<
      NotificationLog[] | { notifications: NotificationLog[] }
    >(`/notifications${query ? `?${query}` : ''}`);
    return Array.isArray(data) ? data : (data.notifications ?? []);
  }

  const state = loadMockState();
  const sorted = [...state.notifications].sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt),
  );

  if (limit !== undefined && limit >= 0) {
    return cloneData(sorted.slice(0, limit));
  }

  return cloneData(sorted);
}

export async function resetDemo(): Promise<ResetDemoResponse> {
  if (!IS_MOCK_MODE) {
    const data = await liveFetch<
      Partial<ResetDemoResponse> & { success?: boolean }
    >('/demo/reset', {
      method: 'POST',
    });
    return {
      reset: true,
      seededCount: data.seededCount ?? 0,
    };
  }

  const fresh = createInitialMockState();
  saveMockState(fresh);

  return {
    reset: true,
    seededCount: fresh.appointments.length,
  };
}

export const apiClient = {
  demoLogin,
  getDoctors,
  getDoctorSlots,
  createAppointment,
  getAppointmentByToken,
  cancelAppointment,
  getQueue,
  updateAppointmentStatus,
  applyDoctorDelay,
  getNotifications,
  resetDemo,
};
