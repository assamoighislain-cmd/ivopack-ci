-- Normalise tous les numéros WhatsApp :
-- 1. Supprime les espaces
-- 2. Si commence par "0" (format local) → remplace par "225" + reste
-- 3. Si ne commence pas déjà par "225" → préfixe avec "225"

UPDATE clients
SET whatsapp = CASE
  WHEN regexp_replace(whatsapp, '\s+', '', 'g') LIKE '225%'
    THEN regexp_replace(whatsapp, '\s+', '', 'g')
  WHEN regexp_replace(whatsapp, '\s+', '', 'g') LIKE '0%'
    THEN '225' || substring(regexp_replace(whatsapp, '\s+', '', 'g'), 2)
  ELSE
    '225' || regexp_replace(whatsapp, '\s+', '', 'g')
END
WHERE whatsapp IS NOT NULL AND whatsapp != '';
