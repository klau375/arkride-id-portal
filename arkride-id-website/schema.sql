-- Cloudflare D1 schema for Arkride ID Website (MVP)

CREATE TABLE IF NOT EXISTS schools (
  school_id TEXT PRIMARY KEY,
  school_name TEXT NOT NULL,
  region TEXT,
  division TEXT,
  district TEXT,
  school_address TEXT,
  principal_name TEXT,
  principal_position TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS devices (
  device_id TEXT PRIMARY KEY,
  school_id TEXT NOT NULL,
  device_token TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (school_id) REFERENCES schools(school_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_devices_token ON devices(device_token);
CREATE INDEX IF NOT EXISTS idx_devices_school ON devices(school_id);

CREATE TABLE IF NOT EXISTS attendance_events (
  event_id TEXT PRIMARY KEY,
  school_id TEXT NOT NULL,
  student_id TEXT NOT NULL,
  event_date_ph TEXT NOT NULL,
  event_at_ph TEXT NOT NULL,
  event_kind TEXT NOT NULL,
  event_result TEXT NOT NULL,
  approved_by_admin_id TEXT,
  reason TEXT,
  device_id TEXT,
  created_at TEXT,
  received_at TEXT NOT NULL,
  FOREIGN KEY (school_id) REFERENCES schools(school_id)
);

CREATE INDEX IF NOT EXISTS idx_events_school_day ON attendance_events(school_id, event_date_ph, event_at_ph);
CREATE INDEX IF NOT EXISTS idx_events_student_day ON attendance_events(school_id, student_id, event_date_ph, event_at_ph);

CREATE TABLE IF NOT EXISTS master_sessions (
  session_token TEXT PRIMARY KEY,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_master_sessions_expires ON master_sessions(expires_at);

CREATE TABLE IF NOT EXISTS id_templates (
  template_id TEXT PRIMARY KEY,
  school_id TEXT,
  name TEXT NOT NULL,
  template_json TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (school_id) REFERENCES schools(school_id)
);

CREATE INDEX IF NOT EXISTS idx_id_templates_school ON id_templates(school_id, updated_at);

CREATE TABLE IF NOT EXISTS students (
  student_id TEXT PRIMARY KEY,
  school_id TEXT NOT NULL,
  lrn TEXT,
  surname TEXT,
  first_name TEXT,
  middle_name TEXT,
  suffix TEXT,
  grade_level TEXT,
  section TEXT,
  school_year TEXT,
  emergency_contact_name TEXT,
  emergency_contact_number TEXT,
  emergency_contact_address TEXT,
  photo_data_url TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (school_id) REFERENCES schools(school_id)
);

CREATE INDEX IF NOT EXISTS idx_students_school ON students(school_id, grade_level, section, school_year);
