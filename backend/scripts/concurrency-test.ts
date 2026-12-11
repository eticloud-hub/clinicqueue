#!/usr/bin/env npx tsx
/**
 * Automated Concurrency Test
 * Tests race conditions in booking flow with concurrent requests
 */

import { mockPool, resetMockDb, mockSlots } from './mock-db.js';
import { v4 as uuidv4 } from 'uuid';

// Import the config/db module first to get the pool instance
const dbModule = await import('../src/config/db.js');
const realPool = dbModule.pool;

console.log('[DEBUG] realPool:', Object.keys(realPool));
console.log('[DEBUG] realPool.query:', typeof realPool.query);
console.log('[DEBUG] mockPool.query:', typeof mockPool.query);
console.log('[DEBUG] realPool.connect:', typeof realPool.connect);
console.log('[DEBUG] mockPool.connect:', typeof mockPool.connect);

// Replace the query and connect methods on the real pool
realPool.query = mockPool.query.bind(mockPool);
realPool.connect = mockPool.connect.bind(mockPool);
realPool.on = mockPool.on.bind(mockPool);

console.log('[DEBUG] After patch, realPool.query:', typeof realPool.query);
console.log('[DEBUG] After patch, realPool.connect:', typeof realPool.connect);

// Test the patched connect
const testClient = await realPool.connect();
console.log('[DEBUG] testClient:', Object.keys(testClient));
console.log('[DEBUG] testClient.query:', typeof testClient.query);

// Now test a simple query
const testResult = await testClient.query('SELECT * FROM doctor_slots WHERE id = $1', ['slot-1']);
console.log('[DEBUG] test query result:', testResult.rows);

// Test FOR UPDATE query
const testResult2 = await testClient.query('SELECT id, doctor_id, slot_start_time, is_available FROM doctor_slots WHERE id = $1 FOR UPDATE', ['slot-1']);
console.log('[DEBUG] FOR UPDATE query result:', testResult2.rows);

// Test availability check
const testResult3 = await testClient.query('SELECT is_available FROM doctor_slots WHERE id = $1', ['slot-1']);
console.log('[DEBUG] availability query result:', testResult3.rows);

// Test insert appointment
const testResult4 = await testClient.query(
  `INSERT INTO appointments (id, doctor_id, slot_id, patient_name, patient_phone, reason_text, status, scheduled_start_time, expected_start_time, sms_opt_in, booking_token, created_at)
   VALUES ($1, $2, $3, $4, $5, $6, 'BOOKED', now(), now(), $7, $8, now())
   RETURNING *`,
  ['test-apt', 'doc-1', 'slot-1', 'Test Patient', '+15551234567', 'Test reason', 'TRUE', 'test-token']
);
console.log('[DEBUG] insert appointment result:', testResult4.rows);

// Test what the mock receives
const testResult5 = await testClient.query('SELECT * FROM appointments WHERE id = $1', ['test-apt']);
console.log('[DEBUG] verify insert:', testResult5.rows);

// Release test client and reset mock state before running concurrency test
await testClient.release();
resetMockDb();

console.log('\n[SETUP COMPLETE] Starting actual concurrency test...\n');

// Import the services module AFTER patching
const bookingService = await import('../src/services/bookingService.js');

// Verify the booking service uses the patched pool
const bsPool = bookingService.default?.pool || bookingService.pool;
console.log('[DEBUG] bookingService pool:', bsPool ? Object.keys(bsPool) : 'undefined');

const { createAppointment } = bookingService;

const CONCURRENT_REQUESTS = 10;
const SLOT_ID = 'slot-1';

async function runConcurrencyTest() {
  console.log('🏁 Starting Concurrency Test...\n');
  console.log(`📋 Simulating ${CONCURRENT_REQUESTS} concurrent booking requests for slot: ${SLOT_ID}\n`);

  let successCount = 0;
  let conflictCount = 0;
  let errorCount = 0;
  const errors: string[] = [];

  // Run concurrent booking attempts
  const promises = Array.from({ length: CONCURRENT_REQUESTS }, (_, i) =>
    createAppointment({
      doctorId: 'doc-1',
      slotId: SLOT_ID,
      patientName: `Patient ${i + 1}`,
      patientPhone: `+1555000${String(i + 1).padStart(4, '0')}`,
      reasonText: 'Concurrency test appointment',
      smsOptIn: true,
    })
      .then(result => {
        successCount++;
        console.log(`✅ Request ${i + 1}: SUCCESS - Appointment ${result.appointment.id}, Token ${result.bookingToken}`);
        return { success: true, result };
      })
      .catch(err => {
        const msg = err?.message || String(err) || 'Unknown error';
        if (msg.includes('no longer available') || msg.includes('Slot conflict')) {
          conflictCount++;
          console.log(`⚠️  Request ${i + 1}: CONFLICT - ${msg}`);
        } else {
          errorCount++;
          errors.push(`Request ${i + 1}: ${msg}`);
          console.log(`❌ Request ${i + 1}: ERROR - ${msg}`);
          console.log(`   Stack: ${err?.stack || 'no stack'}`);
        }
        return { success: false, error: msg };
      })
  );

  const results = await Promise.all(promises);

  console.log('\n' + '='.repeat(50));
  console.log('📊 CONCURRENCY TEST RESULTS');
  console.log('='.repeat(50));
  console.log(`✅ Successful bookings: ${successCount}`);
  console.log(`⚠️  Slot conflicts (expected): ${conflictCount}`);
  console.log(`❌ Other errors: ${errorCount}`);
  console.log(`📋 Total requests: ${CONCURRENT_REQUESTS}`);

  // Verify exactly ONE booking succeeded (slot should only be booked once)
  if (successCount === 1) {
    console.log('\n🎉 PASS: Exactly one booking succeeded - race condition handled correctly!');
  } else if (successCount === 0) {
    console.log('\n❌ FAIL: No bookings succeeded - slot may have been marked unavailable incorrectly');
    process.exit(1);
  } else {
    console.log(`\n❌ FAIL: ${successCount} bookings succeeded - RACE CONDITION DETECTED!`);
    console.log('   Multiple requests booked the same slot simultaneously.');
    process.exit(1);
  }

  // Verify all other requests got proper conflict errors
  if (conflictCount === CONCURRENT_REQUESTS - 1) {
    console.log('🎉 PASS: All other requests received proper slot conflict errors');
  } else {
    console.log(`⚠️  WARNING: Expected ${CONCURRENT_REQUESTS - 1} conflicts, got ${conflictCount}`);
  }

  // Verify no unexpected errors
  if (errorCount === 0) {
    console.log('🎉 PASS: No unexpected errors');
  } else {
    console.log('❌ FAIL: Unexpected errors occurred:');
    errors.forEach(e => console.log(`   - ${e}`));
    process.exit(1);
  }

  // Verify slot is now unavailable
  const slot = mockSlots.find(s => s.id === SLOT_ID);
  if (slot && !slot.isAvailable) {
    console.log('🎉 PASS: Slot correctly marked as unavailable after booking');
  } else {
    console.log('❌ FAIL: Slot not marked unavailable');
    process.exit(1);
  }

  console.log('\n✅ All concurrency checks passed!');
}

runConcurrencyTest().catch(err => {
  console.error('❌ Concurrency test error:', err);
  process.exit(1);
});