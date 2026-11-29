/*
# Fonction set_client_gps — mise à jour GPS client par les livreurs

## Objectif
Permettre aux livreurs de mettre à jour les coordonnées GPS (latitude/longitude)
d'un client pendant une livraison, sans pouvoir modifier les autres champs du client.

## Mécanisme de sécurité
La fonction est SECURITY DEFINER : elle s'exécute avec les privilèges du propriétaire
(le système) et non ceux de l'appelant. Elle effectue elle-même la vérification
d'autorisation avant d'agir.

## Conditions d'autorisation
Le livreur appelant doit avoir une commande ACTIVE (statut 'confirmed' ou 'delivering')
assignée à ce client. Sans cela, la fonction lève une exception 'Permission refusée'.

## Paramètres
- p_client_id : UUID du client dont on met à jour les coordonnées
- p_lat       : Latitude WGS-84 (DOUBLE PRECISION)
- p_lng       : Longitude WGS-84 (DOUBLE PRECISION)

## Colonnes mises à jour
Uniquement latitude et longitude dans la table clients.
Aucun autre champ n'est modifiable via cette fonction.

## Notes
- Seule cette fonction peut être appelée via supabase.rpc('set_client_gps', {...})
- L'admin et les commerciaux peuvent déjà modifier les clients via les politiques RLS existantes
- La fonction est idempotente — peut être appelée plusieurs fois sans effet de bord
*/

CREATE OR REPLACE FUNCTION set_client_gps(
  p_client_id UUID,
  p_lat       DOUBLE PRECISION,
  p_lng       DOUBLE PRECISION
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_caller UUID := auth.uid();
BEGIN
  -- Vérifier que l'appelant est un livreur avec une commande active sur ce client
  IF NOT EXISTS (
    SELECT 1
    FROM orders o
    JOIN livreurs l ON l.id = o.livreur_id
    WHERE o.client_id  = p_client_id
      AND l.auth_user_id = v_caller
      AND o.status IN ('confirmed', 'delivering')
  ) THEN
    RAISE EXCEPTION 'Permission refusée : aucune livraison active pour ce client';
  END IF;

  UPDATE clients
  SET latitude  = p_lat,
      longitude = p_lng
  WHERE id = p_client_id;
END;
$$;
