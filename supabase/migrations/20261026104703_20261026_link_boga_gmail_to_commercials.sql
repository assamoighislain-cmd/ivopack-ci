/*
# Fix: Lier le compte boga@gmail.com à une entrée commercial

## Problème
YOHORE Boga Armand a deux comptes utilisateur :
- boga@gmail.com (d8463bd3) — NON lié à la table commercials
- commercial3@ivopack-ci.com (cd2602b7) — lié au commercial a6fa92cb

Avec le compte boga@gmail.com, la politique RLS sur `clients` ne renvoie aucun client,
empêchant toute création de commande.

## Correction
On crée une nouvelle entrée commercial pour le compte boga@gmail.com,
avec user_id = auth_user_id (le compte lui-même).
*/

INSERT INTO commercials (id, user_id, name, auth_user_id, email, created_at)
SELECT
  gen_random_uuid(),
  'd8463bd3-49f3-4ee4-8bd5-282631d24951',
  'YOHORE Boga Armand',
  'd8463bd3-49f3-4ee4-8bd5-282631d24951',
  'boga@gmail.com',
  now()
WHERE NOT EXISTS (
  SELECT 1 FROM commercials WHERE auth_user_id = 'd8463bd3-49f3-4ee4-8bd5-282631d24951'
);
