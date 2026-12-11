#!/usr/bin/env node
/**
 * Contract Smoke Test (Standalone ESM)
 * Verifies 9 endpoint behaviors against http://localhost:3000/api/v1
 * Run with: node scripts/smoke-test.mjs
 */

import fs from 'fs';
import path from 'path';
import process from 'process';

const BASE_URL = 'http://localhost:3000/api/v1';

function resolveJwtSecret() {
  if (process.env.JWT_SECRET) return process.env.JWT_SECRET;
  try {
    const envPath = path.join(process.cwd(), 'backend', '.env');
    if (fs.existsSync(envPath)) {
      const line = fs
        .readFileSync(envPath, 'utf-8')
        .split(/\r?\n/)
        .find((l) => l.startsWith('JWT_SECRET='));
      if (line) return line.slice('JWT_SECRET='.length).trim();
    }
  } catch {
    // Fall back to .env.test default below.
  }
  return 'test-secret-key-that-is-at-least-32-chars-long';
}

const JWT_SECRET = resolveJwtSecret();

let passed = 0;
let failed = 0;

function assert(condition, message) {
  if (condition) {
    console.log(`✅ PASS: ${message}`);
    passed++;
  } else {
    console.log(`❌ FAIL: ${message}`);
    failed++;
  }
}

async function fetchJson(url, options = {}) {
  const res = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });
  const body = await res.json().catch(() => ({}));
  return { status: res.status, body, headers: res.headers };
}

// Simple HS256 JWT signing (matching server's signDemoToken)
async function signDemoToken(payload) {
  const { default: jwt } = await import('jsonwebtoken');
  return jwt.sign({
    sub: payload.id,
    role: payload.role,
    ...(payload.doctorId && { doctorId: payload.doctorId }),
  }, JWT_SECRET, {
    expiresIn: '12h',
    algorithm: 'HS256',
  });
}

async function runSmokeTests() {
  console.log('🔥 Starting Contract Smoke Tests against', BASE_URL, '\n');

  // Create demo tokens for different roles
  const patientToken = await signDemoToken({
    id: 'patient-1',
    email: 'patient-1@clinicqueue.example',
    role: 'PATIENT',
    fullName: 'Test Patient',
  });

  const doctorToken = await signDemoToken({
    id: 'doc-1',
    email: 'doctor-1@clinicqueue.example',
    role: 'DOCTOR',
    fullName: 'Dr. Test',
    doctorId: 'doc-1',
  });

  const staffToken = await signDemoToken({
    id: 'staff-1',
    email: 'staff-1@clinicqueue.example',
    role: 'STAFF',
    fullName: 'Test Staff',
  });

  // ============================================
  // CHECK 1: Health endpoint returns ok
  // ============================================
  console.log('📋 Check 1: GET /health');
  try {
    const { status, body } = await fetchJson(`${BASE_URL}/health`);
    assert(status === 200, 'GET /health returns 200');
    assert(body.status === 'ok', 'Health check returns ok status');
    assert(typeof body.timestamp === 'string', 'Health check returns timestamp');
  } catch (e) {
    assert(false, `GET /health failed: ${e.message}`);
  }

  // ============================================
  // CHECK 2: Demo login returns token and user
  // ============================================
  console.log('\n📋 Check 2: POST /auth/demo-login');
  try {
    const { status, body } = await fetchJson(`${BASE_URL}/auth/demo-login`, {
      method: 'POST',
      body: JSON.stringify({ id: 'test-user', role: 'PATIENT' }),
    });
    assert(status === 200, 'POST /auth/demo-login returns 200');
    assert(typeof body.token === 'string' && body.token.length > 0, 'Returns token');
    assert(body.user && body.user.role === 'PATIENT', 'Returns user with PATIENT role');
  } catch (e) {
    assert(false, `POST /auth/demo-login failed: ${e.message}`);
  }

  // ============================================
  // CHECK 3: GET /doctors route exists (public, may return 500 without DB)
  // ============================================
  console.log('\n📋 Check 3: GET /doctors (public)');
  try {
    const { status, body } = await fetchJson(`${BASE_URL}/doctors`);
    // Route exists (not 404), may return 500 without DB but that's OK
    assert(status !== 404, 'GET /doctors route exists (not 404)');
    // If 200, verify response structure
    if (status === 200) {
      assert(Array.isArray(body.doctors), 'Returns doctors array when DB available');
      assert(body.doctors.length > 0, 'Doctors array not empty');
    }
  } catch (e) {
    assert(false, `GET /doctors failed: ${e.message}`);
  }

  // ============================================
  // CHECK 4: GET /doctors/:id/slots validates doctorId query param
  // ============================================
  console.log('\n📋 Check 4: GET /doctors/:id/slots validation');
  try {
    // Missing doctorId query param should return 400
    const { status, body } = await fetchJson(`${BASE_URL}/doctors/doc-1/slots`);
    assert(status === 400, 'GET /doctors/:id/slots without doctorId returns 400');
    assert(body.error === 'VALIDATION_ERROR', 'Returns VALIDATION_ERROR');
    assert(body.message === 'Validation failed', 'Validation failed message');
  } catch (e) {
    assert(false, `GET /doctors/:id/slots validation failed: ${e.message}`);
  }

  // ============================================
  // CHECK 5: POST /appointments validates required fields
  // ============================================
  console.log('\n📋 Check 5: POST /appointments validation');
  try {
    const { status, body } = await fetchJson(`${BASE_URL}/appointments`, {
      method: 'POST',
      body: JSON.stringify({}),
    });
    assert(status === 400, 'POST /appointments with empty body returns 400');
    assert(body.error === 'VALIDATION_ERROR', 'Returns VALIDATION_ERROR');
    // Check that required fields are validated
    const paths = body.issues.map(i => i.path).flat();
    assert(paths.includes('doctorId'), 'Validates doctorId');
    assert(paths.includes('slotId'), 'Validates slotId');
    assert(paths.includes('patientName'), 'Validates patientName');
    assert(paths.includes('patientPhone'), 'Validates patientPhone');
    assert(paths.includes('reasonText'), 'Validates reasonText');
  } catch (e) {
    assert(false, `POST /appointments validation failed: ${e.message}`);
  }

  // ============================================
  // CHECK 6: GET /appointments/track/:token returns 404 for invalid token
  // ============================================
  console.log('\n📋 Check 6: GET /appointments/track/:token');
  try {
    const { status, body } = await fetchJson(`${BASE_URL}/appointments/track/invalid-token`);
    assert(status === 404, 'GET /appointments/track/invalid-token returns 404');
    assert(body.error === 'NOT_FOUND', 'Returns NOT_FOUND error');
  } catch (e) {
    assert(false, `GET /appointments/track/:token failed: ${e.message}`);
  }

  // ============================================
  // CHECK 7: GET /queue requires DOCTOR or STAFF auth (401 without, 403 with PATIENT)
  // ============================================
  console.log('\n📋 Check 7: GET /queue RBAC');
  try {
    // No auth -> 401
    const { status: statusNoAuth } = await fetchJson(`${BASE_URL}/queue`);
    assert(statusNoAuth === 401, 'GET /queue without auth returns 401');

    // PATIENT token -> 403
    const { status: statusPatient } = await fetchJson(`${BASE_URL}/queue`, {
      headers: { Authorization: `Bearer ${patientToken}` },
    });
    assert(statusPatient === 403, 'GET /queue with PATIENT token returns 403');

    // DOCTOR token -> not 401/403 (may be 200 or 500 without DB)
    const { status: statusDoctor } = await fetchJson(`${BASE_URL}/queue`, {
      headers: { Authorization: `Bearer ${doctorToken}` },
    });
    assert(statusDoctor !== 401 && statusDoctor !== 403, 'GET /queue with DOCTOR token passes auth');

    // STAFF token -> not 401/403
    const { status: statusStaff } = await fetchJson(`${BASE_URL}/queue`, {
      headers: { Authorization: `Bearer ${staffToken}` },
    });
    assert(statusStaff !== 401 && statusStaff !== 403, 'GET /queue with STAFF token passes auth');
  } catch (e) {
    assert(false, `GET /queue RBAC failed: ${e.message}`);
  }

  // ============================================
  // CHECK 8: POST /doctors/:id/delay requires DOCTOR or STAFF (403 for PATIENT)
  // ============================================
  console.log('\n📋 Check 8: POST /doctors/:id/delay RBAC');
  try {
    // PATIENT token -> 403
    const { status: statusPatient, body: bodyPatient } = await fetchJson(`${BASE_URL}/doctors/doc-1/delay`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${patientToken}` },
      body: JSON.stringify({ delayMinutes: 20 }),
    });
    assert(statusPatient === 403, 'POST /doctors/:id/delay with PATIENT returns 403');
    assert(bodyPatient.error === 'FORBIDDEN', 'Returns FORBIDDEN error');

    // DOCTOR token -> not 401/403
    const { status: statusDoctor } = await fetchJson(`${BASE_URL}/doctors/doc-1/delay`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${doctorToken}` },
      body: JSON.stringify({ delayMinutes: 5 }),
    });
    assert(statusDoctor !== 401 && statusDoctor !== 403, 'POST /doctors/:id/delay with DOCTOR passes auth');

    // STAFF token -> not 401/403
    const { status: statusStaff } = await fetchJson(`${BASE_URL}/doctors/doc-1/delay`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${staffToken}` },
      body: JSON.stringify({ delayMinutes: 5 }),
    });
    assert(statusStaff !== 401 && statusStaff !== 403, 'POST /doctors/:id/delay with STAFF passes auth');
  } catch (e) {
    assert(false, `POST /doctors/:id/delay RBAC failed: ${e.message}`);
  }

  // ============================================
  // CHECK 9: POST /webhooks/twilio accessible without auth
  // ============================================
  console.log('\n📋 Check 9: POST /webhooks/twilio (no auth)');
  try {
    const { status } = await fetchJson(`${BASE_URL}/webhooks/twilio`, {
      method: 'POST',
      body: JSON.stringify({ Body: 'HELP', From: '+15551234567' }),
    });
    // Should not be 401, 403, or 404 (Twilio webhook is public)
    assert(status !== 401 && status !== 403 && status !== 404, 'Twilio webhook accessible without auth (not 401/403/404)');
  } catch (e) {
    assert(false, `POST /webhooks/twilio failed: ${e.message}`);
  }

  // ============================================
  // SUMMARY
  // ============================================
  console.log('\n' + '='.repeat(50));
  console.log(`📊 Results: ${passed} passed, ${failed} failed`);
  console.log('='.repeat(50));

  if (failed > 0) {
    process.exitCode = 1;
    console.log('\n❌ Some smoke tests failed');
  } else {
    console.log('\n🎉 All 9 contract smoke tests passed!');
  }
}

runSmokeTests().catch(err => {
  console.error('❌ Smoke test error:', err);
  process.exit(1);
});