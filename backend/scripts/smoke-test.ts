#!/usr/bin/env npx tsx
/**
 * Contract Smoke Test
 * Validates all routes against backend/src/types/contract.ts
 * Tests auth, validation, RBAC without requiring a database
 */

import { app } from '../src/app.js';
import { signDemoToken } from '../src/middleware/auth.js';
import request from 'supertest';

const BASE_URL = '/api/v1';

async function runSmokeTests() {
  console.log('🔥 Starting Contract Smoke Tests...\n');

  let passed = 0;
  let failed = 0;

  function assert(condition: boolean, message: string) {
    if (condition) {
      console.log(`✅ PASS: ${message}`);
      passed++;
    } else {
      console.log(`❌ FAIL: ${message}`);
      failed++;
    }
  }

  function assertStatus(res: request.Response, expectedStatus: number, message: string) {
    if (res.status === expectedStatus) {
      console.log(`✅ PASS: ${message}`);
      passed++;
    } else {
      console.log(`❌ FAIL: ${message} (got ${res.status}, expected ${expectedStatus})`);
      failed++;
    }
  }

  // Create demo tokens for different roles
  const patientToken = signDemoToken({
    id: 'patient-1',
    email: 'patient-1@clinicqueue.example',
    role: 'PATIENT',
    fullName: 'Test Patient',
  });

  const doctorToken = signDemoToken({
    id: 'doc-1',
    email: 'doctor-1@clinicqueue.example',
    role: 'DOCTOR',
    fullName: 'Dr. Test',
    doctorId: 'doc-1',
  });

  const staffToken = signDemoToken({
    id: 'staff-1',
    email: 'staff-1@clinicqueue.example',
    role: 'STAFF',
    fullName: 'Test Staff',
  });

  // ============================================
  // AUTH ROUTES (no DB required)
  // ============================================
  console.log('\n📋 Testing Auth Routes:');

  // POST /api/v1/auth/demo-login
  const signinRes = await request(app)
    .post(`${BASE_URL}/auth/demo-login`)
    .send({ id: 'test-user', role: 'PATIENT' })
    .expect(200);
  assert(signinRes.body.token && signinRes.body.user, 'POST /auth/demo-login returns token and user');
  assert(signinRes.body.user.role === 'PATIENT', 'User role is PATIENT');
  assert(typeof signinRes.body.token === 'string', 'Token is string');

  // GET /api/v1/health (no auth)
  const healthRes = await request(app)
    .get(`${BASE_URL}/health`)
    .expect(200);
  assert(healthRes.body.status === 'ok', 'GET /health returns ok status');
  assert(healthRes.body.timestamp, 'GET /health returns timestamp');

  // ============================================
  // PUBLIC PATIENT ROUTES (optional JWT for tracking)
  // ============================================
  console.log('\n📋 Testing Public Patient Routes (validation):');

  // GET /api/v1/doctors - optional auth, just check route exists
  const doctorsRes = await request(app)
    .get(`${BASE_URL}/doctors`);
  assert(doctorsRes.status !== 404 && doctorsRes.status !== 401 && doctorsRes.status !== 403, 'GET /doctors route exists (optional auth)');

  // GET /api/v1/doctors/:id/slots (missing doctorId query)
  const slotsMissingRes = await request(app)
    .get(`${BASE_URL}/doctors/doc-1/slots`)
    .expect(400);
  assert(slotsMissingRes.body.error === 'VALIDATION_ERROR', 'GET /doctors/:id/slots requires doctorId query');

  // POST /api/v1/appointments (missing fields)
  const bookMissingRes = await request(app)
    .post(`${BASE_URL}/appointments`)
    .send({})
    .expect(400);
  assert(bookMissingRes.body.error === 'VALIDATION_ERROR', 'POST /appointments validates required fields');

  // GET /api/v1/appointments/track/:bookingToken - optional auth, just check route exists
  const trackRes = await request(app)
    .get(`${BASE_URL}/appointments/track/invalid-token`);
  assert(trackRes.status !== 404 && trackRes.status !== 401 && trackRes.status !== 403, 'GET /appointments/track/:token route exists (optional auth)');

  // ============================================
  // AUTHENTICATED PATIENT ROUTES (require JWT)
  // ============================================
  console.log('\n📋 Testing Authenticated Patient Routes (auth):');

  // PATCH /api/v1/appointments/:id/status (no auth - should be 401)
  await request(app)
    .patch(`${BASE_URL}/appointments/apt_123/status`)
    .send({ status: 'CANCELLED' })
    .expect(401);

  // PATCH /api/v1/appointments/:id/status (with patient token - auth passed, may fail DB)
  const patchRes = await request(app)
    .patch(`${BASE_URL}/appointments/apt_123/status`)
    .send({ status: 'CANCELLED' })
    .set('Authorization', `Bearer ${patientToken}`);
  assert(patchRes.status !== 401 && patchRes.status !== 403, 'PATCH /appointments/:id/status allows PATIENT role');

  // DELETE /api/v1/appointments/:id (no auth - should be 401)
  await request(app)
    .delete(`${BASE_URL}/appointments/apt_123`)
    .send({})
    .expect(401);

  // DELETE /api/v1/appointments/:id (with patient token - auth passed, may fail DB)
  const deleteRes = await request(app)
    .delete(`${BASE_URL}/appointments/apt_123`)
    .send({ bookingToken: 'tok_123' })
    .set('Authorization', `Bearer ${patientToken}`);
  assert(deleteRes.status !== 401 && deleteRes.status !== 403, 'DELETE /appointments/:id allows PATIENT role');

  // ============================================
  // DOCTOR/STAFF ROUTES (require DOCTOR or STAFF)
  // ============================================
  console.log('\n📋 Testing Doctor/Staff Routes (RBAC):');

  // GET /api/v1/queue (no auth - should be 401)
  await request(app)
    .get(`${BASE_URL}/queue`)
    .expect(401);

  // GET /api/v1/queue (with patient token - should be 403)
  await request(app)
    .get(`${BASE_URL}/queue`)
    .set('Authorization', `Bearer ${patientToken}`)
    .expect(403);

  // GET /api/v1/queue (with doctor token - auth passed)
  const queueRes = await request(app)
    .get(`${BASE_URL}/queue`)
    .set('Authorization', `Bearer ${doctorToken}`);
  assert(queueRes.status !== 401 && queueRes.status !== 403, 'GET /queue allows DOCTOR role');

  // GET /api/v1/queue (with staff token - auth passed)
  const staffQueueRes = await request(app)
    .get(`${BASE_URL}/queue`)
    .set('Authorization', `Bearer ${staffToken}`);
  assert(staffQueueRes.status !== 401 && staffQueueRes.status !== 403, 'GET /queue allows STAFF role');

  // POST /api/v1/doctors/:id/delay (no auth - should be 401)
  await request(app)
    .post(`${BASE_URL}/doctors/doc-1/delay`)
    .send({ delayMinutes: 5 })
    .expect(401);

  // POST /api/v1/doctors/:id/delay (with patient token - should be 403)
  await request(app)
    .post(`${BASE_URL}/doctors/doc-1/delay`)
    .send({ delayMinutes: 5 })
    .set('Authorization', `Bearer ${patientToken}`)
    .expect(403);

  // POST /api/v1/doctors/:id/delay (with doctor token - auth passed)
  const delayRes = await request(app)
    .post(`${BASE_URL}/doctors/doc-1/delay`)
    .send({ delayMinutes: 5 })
    .set('Authorization', `Bearer ${doctorToken}`);
  assert(delayRes.status !== 401 && delayRes.status !== 403, 'POST /doctors/:id/delay allows DOCTOR role');

  // POST /api/v1/doctors/:id/delay (with staff token - auth passed)
  const staffDelayRes = await request(app)
    .post(`${BASE_URL}/doctors/doc-1/delay`)
    .send({ delayMinutes: 5 })
    .set('Authorization', `Bearer ${staffToken}`);
  assert(staffDelayRes.status !== 401 && staffDelayRes.status !== 403, 'POST /doctors/:id/delay allows STAFF role');

  // POST /api/v1/doctors/:id/delay (missing delayMinutes)
  const delayMissingRes = await request(app)
    .post(`${BASE_URL}/doctors/doc-1/delay`)
    .send({})
    .set('Authorization', `Bearer ${doctorToken}`)
    .expect(400);
  assert(delayMissingRes.body.error === 'VALIDATION_ERROR', 'POST /doctors/:id/delay validates delayMinutes');

  // ============================================
  // STAFF ONLY ROUTES
  // ============================================
  console.log('\n📋 Testing Staff Only Routes (RBAC):');

  // GET /api/v1/notifications (no auth - should be 401)
  await request(app)
    .get(`${BASE_URL}/notifications`)
    .expect(401);

  // GET /api/v1/notifications (with doctor token - should be 403)
  await request(app)
    .get(`${BASE_URL}/notifications`)
    .set('Authorization', `Bearer ${doctorToken}`)
    .expect(403);

  // GET /api/v1/notifications (with staff token - auth passed)
  const notifRes = await request(app)
    .get(`${BASE_URL}/notifications`)
    .set('Authorization', `Bearer ${staffToken}`);
  assert(notifRes.status !== 401 && notifRes.status !== 403, 'GET /notifications allows STAFF role');

  // POST /api/v1/demo/reset (no auth - should be 401)
  await request(app)
    .post(`${BASE_URL}/demo/reset`)
    .expect(401);

  // POST /api/v1/demo/reset (with doctor token - should be 403)
  await request(app)
    .post(`${BASE_URL}/demo/reset`)
    .set('Authorization', `Bearer ${doctorToken}`)
    .expect(403);

  // POST /api/v1/demo/reset (with staff token - auth passed)
  const resetRes = await request(app)
    .post(`${BASE_URL}/demo/reset`)
    .set('Authorization', `Bearer ${staffToken}`);
  assert(resetRes.status !== 401 && resetRes.status !== 403, 'POST /demo/reset allows STAFF role');

  // ============================================
  // TWILIO WEBHOOK (no auth)
  // ============================================
  console.log('\n📋 Testing Twilio Webhook:');

  const webhookRes = await request(app)
    .post('/webhook/twilio')
    .send({ Body: 'HELP', From: '+15551234567' });
  // Should not be 401/403/404
  assert(webhookRes.status !== 401 && webhookRes.status !== 403 && webhookRes.status !== 404, 'Twilio webhook accessible without auth');

  // Also test /api/v1/webhooks/twilio
  const webhookRes2 = await request(app)
    .post(`${BASE_URL}/webhooks/twilio`)
    .send({ Body: 'HELP', From: '+15551234567' });
  assert(webhookRes2.status !== 401 && webhookRes2.status !== 403 && webhookRes2.status !== 404, 'Twilio webhook at /api/v1/webhooks/twilio accessible without auth');

  // ============================================
  // SSE ENDPOINT
  // ============================================
  console.log('\n📋 Testing SSE Endpoint:');

  const sseRes = await request(app)
    .get(`${BASE_URL}/events/stream`);
  assert(sseRes.status !== 404 && sseRes.status !== 401 && sseRes.status !== 403, 'GET /events/stream route exists (optional auth)');

  // ============================================
  // ROUTE PATH VALIDATION
  // ============================================
  console.log('\n📋 Testing Route Paths Exist:');

  // Test all expected routes return something other than 404
  const routesToTest = [
    { method: 'get', path: '/api/v1/health' },
    { method: 'post', path: '/api/v1/auth/demo-login', body: { id: 'x', role: 'PATIENT' } },
    { method: 'get', path: '/api/v1/doctors', auth: undefined },
    { method: 'get', path: '/api/v1/doctors/doc-1/slots', expectedStatus: 400 },
    { method: 'post', path: '/api/v1/appointments', body: {}, expectedStatus: 400 },
    { method: 'get', path: '/api/v1/appointments/track/test', auth: undefined },
    { method: 'patch', path: '/api/v1/appointments/apt_123/status', body: { status: 'CANCELLED' }, auth: patientToken },
    { method: 'delete', path: '/api/v1/appointments/apt_123', body: { bookingToken: 'tok_123' }, auth: patientToken },
    { method: 'get', path: '/api/v1/queue', auth: doctorToken },
    { method: 'post', path: '/api/v1/doctors/doc-1/delay', body: { delayMinutes: 5 }, auth: doctorToken },
    { method: 'get', path: '/api/v1/notifications', auth: staffToken },
    { method: 'post', path: '/api/v1/demo/reset', auth: staffToken },
    { method: 'get', path: '/api/v1/events/stream', auth: undefined },
    { method: 'post', path: '/webhook/twilio', body: { Body: 'HELP', From: '+15551234567' } },
    { method: 'post', path: '/api/v1/webhooks/twilio', body: { Body: 'HELP', From: '+15551234567' } },
  ];

  for (const route of routesToTest) {
    const req = request(app)[route.method](route.path);
    if (route.auth) req.set('Authorization', `Bearer ${route.auth}`);
    if (route.body) req.send(route.body);

    const res = await req;

    if (res.status !== 404) {
      assert(true, `${route.method.toUpperCase()} ${route.path} - route exists`);
    } else {
      assert(false, `${route.method.toUpperCase()} ${route.path} - route NOT FOUND (404)`);
    }
  }

  // ============================================
  // ERROR FORMAT VALIDATION
  // ============================================
  console.log('\n📋 Testing Error Response Format:');

  // Test 400 validation error format
  const valErr = await request(app)
    .post(`${BASE_URL}/appointments`)
    .send({});
  assert(valErr.body.error === 'VALIDATION_ERROR', 'Validation error has error=VALIDATION_ERROR');
  assert(valErr.body.message === 'Validation failed', 'Validation error has message');
  assert(Array.isArray(valErr.body.issues), 'Validation error has issues array');

  // Test 401 error format
  const authErr = await request(app)
    .get(`${BASE_URL}/queue`);
  assert(authErr.body.error === 'Unauthorized: No token provided' || authErr.body.error === 'Unauthorized: Invalid token', '401 error has proper format');

  // Test 403 error format
  const forbidErr = await request(app)
    .get(`${BASE_URL}/queue`)
    .set('Authorization', `Bearer ${patientToken}`);
  assert(forbidErr.body.error === 'FORBIDDEN', '403 error has error=FORBIDDEN');
  assert(typeof forbidErr.body.message === 'string', '403 error has message');

  // ============================================
  // SUMMARY
  // ============================================
  console.log('\n' + '='.repeat(50));
  console.log(`📊 Results: ${passed} passed, ${failed} failed`);
  console.log('='.repeat(50));

  if (failed > 0) {
    process.exit(1);
  }
  console.log('\n🎉 All contract smoke tests passed!');
}

runSmokeTests().catch(err => {
  console.error('❌ Smoke test error:', err);
  process.exit(1);
});