/*
# Add monthly revenue target to company settings

1. Modified Tables
- `company_settings`: add `monthly_revenue_target` (integer, FCFA) — the monthly revenue goal
  that the dashboard uses to show progress toward the target.

2. Security
- No new tables. The UPDATE policy on `company_settings` already restricts writes to admin.
  SELECT is available to all authenticated users.

3. Notes
- `monthly_revenue_target` defaults to NULL — admin sets it from the dashboard.
  When NULL, the dashboard shows the field as "Non defini" and offers a button to set it.
*/

ALTER TABLE company_settings
  ADD COLUMN IF NOT EXISTS monthly_revenue_target INTEGER;
