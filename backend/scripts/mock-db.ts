/**
 * Mock database for contract smoke tests
 * Provides in-memory test data without requiring PostgreSQL
 * Simulates PostgreSQL FOR UPDATE row locking for concurrency testing
 */

// Mock doctors data
export const mockDoctors = [
  {
    id: 'doc-1',
    userId: 'user-1',
    fullName: 'Dr. Jane Smith',
    specialty: 'Cardiology',
    clinicLocation: 'Main Clinic',
    slotDurationMin: 15,
    rating: 4.8,
    reviewCount: 120,
    yearsExperience: 15,
    patientCountLabel: '500+',
    hoursLabel: 'Mon-Fri 9-5',
    about: 'Experienced cardiologist',
    avatarUrl: 'https://example.com/avatar.jpg',
  },
  {
    id: 'doc-2',
    userId: 'user-2',
    fullName: 'Dr. John Doe',
    specialty: 'Dermatology',
    clinicLocation: 'Main Clinic',
    slotDurationMin: 15,
    rating: 4.5,
    reviewCount: 80,
    yearsExperience: 10,
    patientCountLabel: '300+',
    hoursLabel: 'Tue-Sat 10-6',
    about: 'Dermatology specialist',
    avatarUrl: 'https://example.com/avatar2.jpg',
  },
];

// Mock slots
export const mockSlots = [
  { id: 'slot-1', doctorId: 'doc-1', slotDate: '2026-12-10', slotStartTime: '09:00:00', isAvailable: true },
  { id: 'slot-2', doctorId: 'doc-1', slotDate: '2026-12-10', slotStartTime: '09:15:00', isAvailable: true },
  { id: 'slot-3', doctorId: 'doc-1', slotDate: '2026-12-10', slotStartTime: '09:30:00', isAvailable: true },
  { id: 'slot-4', doctorId: 'doc-2', slotDate: '2026-12-10', slotStartTime: '10:00:00', isAvailable: true },
  { id: 'slot-5', doctorId: 'doc-2', slotDate: '2026-12-10', slotStartTime: '10:15:00', isAvailable: true },
];

// Mock appointments
export const mockAppointments: Record<string, any> = {};

// Mock audit logs
export const mockAuditLogs: any[] = [];

// Track FOR UPDATE locks: slotId -> { clientId, lockedAt }
const slotLocks = new Map<string, { clientId: string; lockedAt: number }>();

// Track client transaction state: clientId -> { inTransaction, lockedSlots: Set }
const clientTransactions = new Map<string, { inTransaction: boolean; lockedSlots: Set<string> }>();

let clientIdCounter = 0;

function generateClientId(): string {
  return `client-${++clientIdCounter}-${Date.now()}`;
}

function getClientTransaction(clientId: string) {
  if (!clientTransactions.has(clientId)) {
    clientTransactions.set(clientId, { inTransaction: false, lockedSlots: new Set() });
  }
  return clientTransactions.get(clientId)!;
}

// Simulate PostgreSQL FOR UPDATE locking behavior
async function handleForUpdateQuery(text: string, params: any[], clientId: string) {
  const slotId = params?.[0];
  const lowerText = text.toLowerCase();
  const slot = mockSlots.find(s => s.id === slotId);

  if (!slot) {
    return { rows: [] };
  }

  const existingLock = slotLocks.get(slotId);
  const clientTx = getClientTransaction(clientId);

  // If this client already holds the lock, return the slot (re-entrant)
  if (existingLock && existingLock.clientId === clientId) {
    return { rows: [slot] };
  }

  // If another client holds the lock, block until released
  if (existingLock && existingLock.clientId !== clientId) {
    console.log(`[MOCK LOCK] Client ${clientId} waiting for lock on ${slotId} held by ${existingLock.clientId}`);

    // Wait for lock to be released (simulate PostgreSQL blocking)
    await new Promise<void>((resolve) => {
      const checkLock = () => {
        const currentLock = slotLocks.get(slotId);
        if (!currentLock || currentLock.clientId === clientId) {
          resolve();
        } else {
          setTimeout(checkLock, 10);
        }
      };
      checkLock();
    });

    console.log(`[MOCK LOCK] Client ${clientId} acquired lock on ${slotId}`);
  }

  // Acquire the lock
  slotLocks.set(slotId, { clientId, lockedAt: Date.now() });
  clientTx.lockedSlots.add(slotId);
  clientTx.inTransaction = true;

  return { rows: [slot] };
}

function releaseClientLocks(clientId: string) {
  const clientTx = clientTransactions.get(clientId);
  if (clientTx) {
    for (const slotId of clientTx.lockedSlots) {
      const lock = slotLocks.get(slotId);
      if (lock && lock.clientId === clientId) {
        slotLocks.delete(slotId);
        console.log(`[MOCK LOCK] Client ${clientId} released lock on ${slotId}`);
      }
    }
    clientTx.lockedSlots.clear();
    clientTx.inTransaction = false;
  }
}

// Mock pool with query method
export const mockPool = {
  query: async (text: string, params: any[]) => {
    console.log('[MOCK QUERY FULL]', text.substring(0, 120), 'params:', params);
    const lowerText = text.toLowerCase();
    console.log('[MOCK] lowerText:', lowerText.substring(0, 60));

    // Doctors
    if (lowerText.includes('from doctors')) {
      return { rows: mockDoctors };
    }

    // Doctor slots - handles multiple query patterns
    if (lowerText.includes('doctor_slots')) {
      // Check if it's a SELECT with FOR UPDATE (locking query)
      if (lowerText.includes('for update')) {
        // For pool.query (no transaction), create a temporary client context
        // This simulates the behavior but won't block properly without a real client
        const slotId = params?.[0];
        const slot = mockSlots.find(s => s.id === slotId);
        return { rows: slot ? [slot] : [] };
      }

      // Check if it's a SELECT by slot ID (availability check)
      // Pattern: SELECT is_available FROM doctor_slots WHERE id = $1
      if (lowerText.includes('where id =') && lowerText.includes('select')) {
        const slotId = params?.[0];
        const slot = mockSlots.find(s => s.id === slotId);
        if (slot) {
          // Return only is_available if that's what's selected, otherwise full slot
          if (lowerText.includes('is_available') && !lowerText.includes('id,')) {
            return { rows: [{ is_available: slot.isAvailable }] };
          }
          return { rows: [slot] };
        }
        return { rows: [] };
      }

      // Update slot availability
      if (lowerText.includes('update doctor_slots')) {
        const slotId = params[0];
        const slot = mockSlots.find(s => s.id === slotId);
        if (slot) slot.isAvailable = false;
        return { rows: [] };
      }

      // Regular select (by doctor/date)
      const doctorId = params?.[0];
      const date = params?.[1];
      const filtered = mockSlots.filter(s =>
        (!doctorId || s.doctorId === doctorId) &&
        (!date || s.slotDate === date)
      );
      return { rows: filtered };
    }

    // Insert appointment - MUST come before Appointments by phone check
    if (lowerText.includes('insert into appointments')) {
      console.log('[MOCK INSERT MATCHED TS] params:', params);
      console.log('[MOCK lowerText TS]:', lowerText.substring(0, 50));
      console.log('[MOCK] lowerText includes check:', lowerText.includes('insert into appointments'));
      const appointment = {
        id: params[0],
        doctor_id: params[1],
        slot_id: params[2],
        patient_name: params[3],
        patient_phone: params[4],
        reason_text: params[5],
        status: 'BOOKED',
        scheduled_start_time: new Date().toISOString(),
        expected_start_time: new Date().toISOString(),
        cumulative_delay_min: 0,
        sms_opt_in: params[6] === 'TRUE' || params[6] === true,
        booking_token: params[7],
      };
      mockAppointments[appointment.id] = appointment;
      return { rows: [appointment] };
    }

    // Appointments by phone
    if (lowerText.includes('patient_phone') && lowerText.includes('appointments')) {
      const phone = params?.[0];
      const today = new Date().toISOString().split('T')[0];
      const filtered = Object.values(mockAppointments).filter((a: any) =>
        a.patientPhone === phone && a.scheduledStartTime.startsWith(today)
      );
      return { rows: filtered };
    }

    // Appointment by token
    if (lowerText.includes('booking_token') && lowerText.includes('appointments')) {
      const token = params?.[0];
      const appt = Object.values(mockAppointments).find((a) => a.bookingToken === token);
      if (appt) {
        const doctor = mockDoctors.find(d => d.id === appt.doctorId);
        return {
          rows: [{
            ...appt,
            full_name: doctor?.fullName,
            specialty: doctor?.specialty,
          }]
        };
      }
      return { rows: [] };
    }

    // Queue
    if (lowerText.includes('appointments a') && lowerText.includes('join doctors')) {
      const doctorId = params?.[0];
      const date = params?.[1];
      let filtered = Object.values(mockAppointments);
      if (doctorId) filtered = filtered.filter((a) => a.doctorId === doctorId);
      if (date) filtered = filtered.filter((a) => a.scheduledStartTime.startsWith(date));
      return { rows: filtered.map(a => {
        const doctor = mockDoctors.find(d => d.id === a.doctorId);
        return {
          ...a,
          doctorName: doctor?.fullName,
          specialty: doctor?.specialty,
        };
      }) };
    }

    // Queue position count
    if (lowerText.includes('count(*)') && lowerText.includes('appointments')) {
      const doctorId = params?.[0];
      const time = params?.[1];
      const count = Object.values(mockAppointments).filter((a) =>
        a.doctorId === doctorId &&
        ['BOOKED', 'CHECKED_IN', 'IN_PROGRESS'].includes(a.status) &&
        new Date(a.scheduledStartTime) < new Date(time)
      ).length;
      return { rows: [{ count: String(count) }] };
    }

    // Update slot availability
    if (lowerText.includes('update doctor_slots')) {
      const slotId = params[0];
      const slot = mockSlots.find(s => s.id === slotId);
      if (slot) slot.isAvailable = false;
      return { rows: [] };
    }

    // Cancel appointment
    if (lowerText.includes("update appointments set status = 'cancelled'")) {
      const apptId = params[0];
      if (mockAppointments[apptId]) {
        mockAppointments[apptId].status = 'CANCELLED';
      }
      return { rows: [] };
    }

    // Update appointment status
    if (lowerText.includes("update appointments set status =") && !lowerText.includes("cancelled")) {
      const status = params[0];
      const apptId = params[1];
      if (mockAppointments[apptId]) {
        mockAppointments[apptId].status = status;
      }
      return { rows: [] };
    }

    // Doctors by id
    if (lowerText.includes('from doctors where id')) {
      const id = params[0];
      const doctor = mockDoctors.find(d => d.id === id);
      return { rows: doctor ? [doctor] : [] };
    }

    // Audit logs
    if (lowerText.includes('insert into audit_logs')) {
      mockAuditLogs.push({ text, params });
      return { rows: [] };
    }

    return { rows: [] };
  },

  connect: async () => {
    const clientId = generateClientId();
    console.log(`[MOCK CONNECT] Created client ${clientId}`);

    const client = {
      query: async (text: string, params: any[]) => {
        const lowerText = text.toLowerCase();

        // Handle BEGIN
        if (lowerText.trim() === 'begin' || lowerText.trim() === 'begin;') {
          getClientTransaction(clientId).inTransaction = true;
          console.log(`[MOCK TX] Client ${clientId} BEGIN`);
          return { rows: [] };
        }

        // Handle COMMIT
        if (lowerText.trim() === 'commit' || lowerText.trim() === 'commit;') {
          console.log(`[MOCK TX] Client ${clientId} COMMIT`);
          releaseClientLocks(clientId);
          return { rows: [] };
        }

        // Handle ROLLBACK
        if (lowerText.trim() === 'rollback' || lowerText.trim() === 'rollback;') {
          console.log(`[MOCK TX] Client ${clientId} ROLLBACK`);
          releaseClientLocks(clientId);
          return { rows: [] };
        }

        // Handle FOR UPDATE queries within transaction
        if (lowerText.includes('doctor_slots') && lowerText.includes('for update')) {
          return handleForUpdateQuery(text, params, clientId);
        }

        // For other queries, delegate to pool but with client context awareness
        // Check if we're in a transaction for slot availability checks
        if (lowerText.includes('doctor_slots') && lowerText.includes('where id =') && lowerText.includes('select') && !lowerText.includes('for update')) {
          const slotId = params?.[0];
          const slot = mockSlots.find(s => s.id === slotId);

          // If this client holds a FOR UPDATE lock on this slot, return the locked data
          const lock = slotLocks.get(slotId);
          if (lock && lock.clientId === clientId && slot) {
            if (lowerText.includes('is_available') && !lowerText.includes('id,')) {
              return { rows: [{ is_available: slot.isAvailable }] };
            }
            return { rows: [slot] };
          }

          if (slot) {
            if (lowerText.includes('is_available') && !lowerText.includes('id,')) {
              return { rows: [{ is_available: slot.isAvailable }] };
            }
            return { rows: [slot] };
          }
          return { rows: [] };
        }

        // Update slot availability within transaction
        if (lowerText.includes('update doctor_slots') && lowerText.includes('is_available')) {
          const slotId = params[0];
          const slot = mockSlots.find(s => s.id === slotId);
          if (slot) slot.isAvailable = false;
          return { rows: [] };
        }

        // Insert appointment
        if (lowerText.includes('insert into appointments')) {
          console.log('[MOCK INSERT MATCHED] params:', params);
          const appointment = {
            id: params[0],
            doctor_id: params[1],
            slot_id: params[2],
            patient_name: params[3],
            patient_phone: params[4],
            reason_text: params[5],
            status: 'BOOKED',
            scheduled_start_time: new Date().toISOString(),
            expected_start_time: new Date().toISOString(),
            cumulative_delay_min: 0,
            sms_opt_in: params[6] === 'TRUE' || params[6] === true,
            booking_token: params[7],
          };
          mockAppointments[appointment.id] = appointment;
          return { rows: [appointment] };
        }

        // Fall back to pool query for other operations
        return mockPool.query(text, params);
      },
      release: () => {
        console.log(`[MOCK RELEASE] Client ${clientId} released`);
        releaseClientLocks(clientId);
        clientTransactions.delete(clientId);
      },
    };

    return client;
  },

  on: () => {},
};

export function resetMockDb() {
  Object.keys(mockAppointments).forEach(k => delete mockAppointments[k]);
  mockAuditLogs.length = 0;
  slotLocks.clear();
  clientTransactions.clear();
  clientIdCounter = 0;
  // Reset slots to available
  for (const slot of mockSlots) {
    slot.isAvailable = true;
  }
}