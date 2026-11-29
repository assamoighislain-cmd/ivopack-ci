/*
# Nomenclature produit (product_bom)

## Objectif
Permettre de définir sur chaque fiche produit fini (produit_fini) une liste de
matières premières et d'emballages consommés par unité produite, qui seront
automatiquement ajoutés aux matières nécessaires lors de la création d'un
ordre de fabrication.

## Nouvelle table : product_bom

| Colonne            | Type      | Description                                                          |
|--------------------|-----------|----------------------------------------------------------------------|
| id                 | UUID      | Clé primaire                                                         |
| user_id            | UUID      | Propriétaire (lié à auth.users)                                      |
| product_id         | UUID      | Produit fini concerné (FK → products, suppression en cascade)        |
| material_id        | UUID      | Matière première ou emballage (FK → products, suppression en cascade)|
| quantity_per_unit  | NUMERIC   | Quantité de cette matière par unité (bouteille) produite             |
| unit               | TEXT      | Unité de mesure (ex : u., kg, L, m)                                  |
| created_at         | TIMESTAMPTZ | Date de création                                                   |

## Contrainte
- Une même matière ne peut apparaître qu'une seule fois par produit fini
  (`UNIQUE (product_id, material_id)`).

## Sécurité (RLS)
- SELECT : tous les utilisateurs authentifiés (catalogue partagé en lecture)
- INSERT / UPDATE / DELETE : uniquement le propriétaire (auth.uid() = user_id)

## Notes
1. Si un produit fini a à la fois un `preform_product_id` (ancien champ) ET
   une entrée BOM pour la même préforme, le système donne la priorité à la BOM
   et n'ajoute pas de doublon dans l'ordre de fabrication.
2. Les quantités sont exprimées par unité de produit fini (1 bouteille).
   Lors de la création d'un OF, elles sont multipliées par le nombre
   de bouteilles planifiées.
*/

CREATE TABLE IF NOT EXISTS product_bom (
  id              UUID         DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id         UUID         NOT NULL DEFAULT auth.uid() REFERENCES auth.users ON DELETE CASCADE,
  product_id      UUID         NOT NULL REFERENCES products ON DELETE CASCADE,
  material_id     UUID         NOT NULL REFERENCES products ON DELETE CASCADE,
  quantity_per_unit NUMERIC    NOT NULL CHECK (quantity_per_unit > 0),
  unit            TEXT         NOT NULL DEFAULT 'unité',
  created_at      TIMESTAMPTZ  DEFAULT now(),
  CONSTRAINT product_bom_unique UNIQUE (product_id, material_id)
);

ALTER TABLE product_bom ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_bom" ON product_bom;
CREATE POLICY "select_bom" ON product_bom FOR SELECT
  TO authenticated USING (true);

DROP POLICY IF EXISTS "insert_bom" ON product_bom;
CREATE POLICY "insert_bom" ON product_bom FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "update_bom" ON product_bom;
CREATE POLICY "update_bom" ON product_bom FOR UPDATE
  TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "delete_bom" ON product_bom;
CREATE POLICY "delete_bom" ON product_bom FOR DELETE
  TO authenticated USING (auth.uid() = user_id);
