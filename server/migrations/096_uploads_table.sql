-- 096 — الصور في القاعدة (bytea) بدل disk مؤقت على Render Free.
-- نظام ملفات خدمة Render المجانية مؤقت: كل نشر بيمسح uploads، فالصور كانت بتضيع.
CREATE TABLE IF NOT EXISTS uploads (
  id UUID PRIMARY KEY,
  gym_id UUID NULL,
  mime VARCHAR(100) NOT NULL,
  byte_size INTEGER NOT NULL,
  data BYTEA NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_uploads_created_at ON uploads (created_at);
