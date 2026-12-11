-- +goose Up
-- +goose StatementBegin
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'user_role') THEN
        CREATE TYPE user_role AS ENUM ('PATIENT', 'DOCTOR', 'STAFF');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'appointment_status') THEN
        CREATE TYPE appointment_status AS ENUM ('BOOKED', 'CHECKED_IN', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'NO_SHOW');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'summary_status') THEN
        CREATE TYPE summary_status AS ENUM ('PENDING', 'READY', 'UNAVAILABLE');
    END IF;
END$$;

-- Users table
CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    role user_role NOT NULL DEFAULT 'PATIENT',
    full_name TEXT NOT NULL,
    phone TEXT,
    created_at TIMESTAMPTZ DEFAULT now()
);

-- Doctors table
CREATE TABLE IF NOT EXISTS doctors (
    id TEXT PRIMARY KEY NOT NULL,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    full_name TEXT NOT NULL,
    specialty TEXT NOT NULL,
    clinic_location TEXT NOT NULL,
    slot_duration_min INT NOT NULL DEFAULT 20,
    rating NUMERIC(2,1) NOT NULL DEFAULT 4.9,
    review_count INT NOT NULL DEFAULT 0,
    years_experience INT NOT NULL DEFAULT 5,
    patient_count_label TEXT NOT NULL DEFAULT '100+',
    hours_label TEXT NOT NULL DEFAULT '09:00 AM-01:00 PM',
    about TEXT NOT NULL DEFAULT '',
    avatar_url TEXT NOT NULL DEFAULT ''
);

-- Doctor slots table
CREATE TABLE IF NOT EXISTS doctor_slots (
    id TEXT PRIMARY KEY NOT NULL,
    doctor_id TEXT NOT NULL REFERENCES doctors(id) ON DELETE CASCADE,
    slot_date DATE NOT NULL,
    slot_start_time TIMESTAMPTZ NOT NULL,
    is_available BOOLEAN NOT NULL DEFAULT TRUE,
    UNIQUE (doctor_id, slot_date, slot_start_time)
);

-- Appointments table
CREATE TABLE IF NOT EXISTS appointments (
    id TEXT PRIMARY KEY NOT NULL,
    doctor_id TEXT NOT NULL REFERENCES doctors(id) ON DELETE CASCADE,
    slot_id TEXT NOT NULL REFERENCES doctor_slots(id) ON DELETE CASCADE,
    patient_name TEXT NOT NULL,
    patient_phone TEXT NOT NULL,
    reason_text TEXT NOT NULL CHECK (char_length(reason_text) <= 500),
    status appointment_status NOT NULL DEFAULT 'BOOKED',
    scheduled_start_time TIMESTAMPTZ NOT NULL,
    expected_start_time TIMESTAMPTZ NOT NULL,
    cumulative_delay_min INT NOT NULL DEFAULT 0,
    sms_opt_in BOOLEAN NOT NULL DEFAULT FALSE,
    booking_token TEXT UNIQUE NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Partial unique index for active slots per doctor
CREATE UNIQUE INDEX IF NOT EXISTS idx_unique_active_slot
    ON appointments (doctor_id, scheduled_start_time)
    WHERE status IN ('BOOKED', 'CHECKED_IN', 'IN_PROGRESS');

-- AI Summaries table
CREATE TABLE IF NOT EXISTS ai_summaries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    appointment_id TEXT UNIQUE NOT NULL REFERENCES appointments(id) ON DELETE CASCADE,
    status summary_status NOT NULL DEFAULT 'PENDING',
    chief_complaint TEXT,
    key_symptoms_json JSONB,
    suggested_prep TEXT,
    model_name TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Delay events table
CREATE TABLE IF NOT EXISTS delay_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    doctor_id TEXT NOT NULL REFERENCES doctors(id) ON DELETE CASCADE,
    delay_minutes INT NOT NULL CHECK (delay_minutes BETWEEN 1 AND 120),
    triggered_by UUID REFERENCES users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Notification logs table
CREATE TABLE IF NOT EXISTS notification_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    appointment_id TEXT NOT NULL REFERENCES appointments(id) ON DELETE CASCADE,
    channel TEXT NOT NULL,
    recipient_phone TEXT NOT NULL,
    message_body TEXT NOT NULL,
    provider_sid TEXT,
    delivery_status TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Audit logs table
CREATE TABLE IF NOT EXISTS audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    actor_user_id UUID REFERENCES users(id),
    action TEXT NOT NULL,
    entity_type TEXT NOT NULL,
    entity_id TEXT,
    metadata_json JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);