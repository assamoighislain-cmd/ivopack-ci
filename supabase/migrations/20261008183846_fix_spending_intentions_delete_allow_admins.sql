/*
# Allow admins and assistante_direction to delete any spending intention

## Problem
The DELETE policy on spending_intentions only allows the original submitter to delete
their own intentions. Admins cannot delete intentions submitted by others, including
validated ones that may need cleanup.

## Changes
- Replace the DELETE policy to allow:
  - The original submitter to delete their own pending intentions
  - Admins and assistante_direction to delete any intention (any status, any user)
*/

DROP POLICY IF EXISTS "delete_spending_intentions" ON spending_intentions;
CREATE POLICY "delete_spending_intentions"
ON spending_intentions FOR DELETE
TO authenticated
USING (
  auth.uid() = user_id
  OR EXISTS (
    SELECT 1 FROM user_profiles up
    WHERE up.id = auth.uid() AND up.role IN ('admin', 'assistante_direction')
  )
);