/*
# Fix products self-referencing FK on preform_product_id

## Problème
La contrainte `products_preform_product_id_fkey` (colonne `preform_product_id` qui
pointe vers `products`) avait la règle `NO ACTION` à la suppression. Cela empêche
de supprimer un produit qui est référencé comme préforme par un autre produit.

## Correction
On recrée la contrainte avec `ON DELETE SET NULL` : si la matière première "préforme"
est supprimée, le champ `preform_product_id` du produit fini est simplement mis à NULL
plutôt que de bloquer la suppression.

## Tables modifiées
- `products` : contrainte FK `preform_product_id → products.id` mise à jour
*/

ALTER TABLE products
  DROP CONSTRAINT IF EXISTS products_preform_product_id_fkey;

ALTER TABLE products
  ADD CONSTRAINT products_preform_product_id_fkey
  FOREIGN KEY (preform_product_id)
  REFERENCES products(id)
  ON DELETE SET NULL;
