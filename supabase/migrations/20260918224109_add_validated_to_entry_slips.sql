-- Add validation columns to entry_slips, mirroring delivery_slips
ALTER TABLE entry_slips ADD COLUMN IF NOT EXISTS validated BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE entry_slips ADD COLUMN IF NOT EXISTS validated_at TIMESTAMPTZ;
ALTER TABLE entry_slips ADD COLUMN IF NOT EXISTS validated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL;