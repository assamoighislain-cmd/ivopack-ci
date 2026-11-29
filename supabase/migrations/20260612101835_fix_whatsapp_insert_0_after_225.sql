-- Insère un 0 après 225 pour les numéros qui ont exactement 225 + 9 chiffres
-- Résultat : 2250XXXXXXXXX (13 chiffres au total)
UPDATE clients
SET whatsapp = '2250' || substring(whatsapp, 4)
WHERE whatsapp ~ '^225[0-9]{9}$';
