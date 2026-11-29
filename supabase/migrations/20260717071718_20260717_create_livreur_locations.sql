/*
# Suivi GPS des livreurs en temps réel

## Objectif
Permettre aux livreurs de partager leur position GPS en temps réel,
et aux administrateurs / commerciaux de la consulter sur une carte.

## Nouvelle table : livreur_locations

Stocke la dernière position GPS connue de chaque livreur.
La clé primaire est livreur_id (une seule ligne par livreur) — l'UPSERT
met à jour la position existante plutôt que d'en créer une nouvelle.

### Colonnes
- livreur_id  : UUID, clé primaire, référence livreurs(id)
- latitude    : DOUBLE PRECISION, coordonnée latitude WGS-84
- longitude   : DOUBLE PRECISION, coordonnée longitude WGS-84
- accuracy    : REAL, précision en mètres (optionnel, fourni par l'API Geolocation)
- updated_at  : TIMESTAMPTZ, horodatage de la dernière mise à jour

## Sécurité (RLS)
- SELECT  : tous les utilisateurs authentifiés peuvent lire toutes les positions
            (admin, commercial, livreur)
- INSERT  : un livreur ne peut insérer que sa propre position
            (via livreurs.auth_user_id = auth.uid())
- UPDATE  : un livreur ne peut modifier que sa propre position
- DELETE  : aucune politique — les positions ne sont pas supprimées manuellement ;
            elles sont cascadées à la suppression du livreur

## Notes
- La table utilise ON DELETE CASCADE depuis livreurs(id), donc si un livreur
  est supprimé, sa position l'est aussi automatiquement.
- Les politiques INSERT/UPDATE utilisent une sous-requête vers livreurs pour
  vérifier que l'utilisateur authentifié est bien le propriétaire du livreur.
*/

CREATE TABLE IF NOT EXISTS livreur_locations (
  livreur_id  UUID PRIMARY KEY REFERENCES livreurs(id) ON DELETE CASCADE,
  latitude    DOUBLE PRECISION NOT NULL,
  longitude   DOUBLE PRECISION NOT NULL,
  accuracy    REAL,
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE livreur_locations ENABLE ROW LEVEL SECURITY;

-- Tous les utilisateurs authentifiés peuvent voir les positions
DROP POLICY IF EXISTS "select_livreur_locations" ON livreur_locations;
CREATE POLICY "select_livreur_locations" ON livreur_locations
  FOR SELECT TO authenticated USING (true);

-- Un livreur ne peut insérer que sa propre position
DROP POLICY IF EXISTS "insert_own_location" ON livreur_locations;
CREATE POLICY "insert_own_location" ON livreur_locations
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM livreurs
      WHERE livreurs.id = livreur_locations.livreur_id
        AND livreurs.auth_user_id = auth.uid()
    )
  );

-- Un livreur ne peut modifier que sa propre position
DROP POLICY IF EXISTS "update_own_location" ON livreur_locations;
CREATE POLICY "update_own_location" ON livreur_locations
  FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM livreurs
      WHERE livreurs.id = livreur_locations.livreur_id
        AND livreurs.auth_user_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM livreurs
      WHERE livreurs.id = livreur_locations.livreur_id
        AND livreurs.auth_user_id = auth.uid()
    )
  );
