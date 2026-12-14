-- Additive, nullable. Existing users keep a null appearance until they save settings.
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "appearance" JSONB;
