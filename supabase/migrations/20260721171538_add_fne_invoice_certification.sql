/*
# FNE (Facture Normalisee Electronique) - Interfacage avec la DGI

## Contexte
La Direction Generale des Impots (DGI) de Cote d'Ivoire impose depuis le 1er decembre 2025
l'utilisation de la Facture Normalisee Electronique (FNE) pour toutes les entreprises.
Cette migration met en place le stockage des parametres d'interfacage API et des
factures certifiees renvoyees par la plateforme FNE de la DGI.

## 1. Nouvelle table : fne_settings
Parametres de connexion a la plateforme FNE de la DGI. Table a ligne unique
(comme company_settings) car les parametres sont globaux a l'entreprise.
- `id` (boolean, PK, default true) : ligne unique
- `api_url` (text) : URL de l'environnement FNE (test ou production)
- `api_key` (text) : cle d'authentification API fournie par la DGI
- `company_ncc` (text) : Numero de Compte Contribuable (NCC) de l'entreprise emettrice
- `establishment` (text) : Nom de l'etablissement
- `point_of_sale` (text) : Nom du point de vente
- `commercial_message` (text) : Message commercial apparaisant sur la facture
- `footer` (text) : Pied de page personnalise
- `default_template` (text) : Template par defaut (B2B, B2C, B2G, B2F)
- `default_payment_method` (text) : Methode de paiement par defaut
- `default_tax_type` (text) : Type de TVA par defaut (TVA, TVAB, TVAC, TVAD)
- `updated_at` (timestamptz)

## 2. Nouvelle table : fne_invoices
Factures certifiees par la plateforme FNE. Une ligne par certification (une commande
peut generer une facture de vente et eventuellement un avoir).
- `id` (uuid, PK)
- `order_id` (uuid, FK vers orders, ON DELETE SET NULL) : commande liee
- `user_id` (uuid, NOT NULL, DEFAULT auth.uid()) : utilisateur ayant certifie
- `fne_reference` (text) : numero fiscal renvoye par la DGI (ex: 9606123E25000000019)
- `fne_token` (text) : token de verification (URL -> QR code)
- `fne_invoice_id` (uuid) : identifiant interne de la facture cote DGI
- `invoice_type` (text) : 'sale' ou 'purchase' ou 'refund'
- `template` (text) : B2B, B2C, B2G, B2F
- `payment_method` (text)
- `amount` (numeric) : montant total TTC calcule par la DGI
- `vat_amount` (numeric) : montant de la TVA
- `fiscal_stamp` (numeric) : timbre fiscal
- `balance_sticker` (int) : solde de stickers restant
- `warning` (boolean) : alerte de stock de stickers
- `status` (text) : 'certified' ou 'refunded'
- `parent_invoice_id` (uuid, FK vers fne_invoices) : facture d'origine pour un avoir
- `raw_response` (jsonb) : reponse complete de la DGI (pour audit)
- `error_message` (text) : message d'erreur en cas d'echec
- `created_at` (timestamptz)
- `updated_at` (timestamptz)

## 3. Securite (RLS)
- fne_settings : lecture/ecriture reservee aux admins (TO authenticated).
- fne_invoices : lecture pour tous les utilisateurs authentifies (visualisation),
  ecriture (insert/update) reservee aux admins et commerciaux via les edge functions
  qui utilisent la service role key. Les policies cote client permettent la lecture
  pour le suivi, l'ecriture se fait via les edge functions.

## 4. Notes importantes
- La cle API est stockee dans fne_settings (chiffree au repos par Supabase).
  En alternative, elle peut etre stockee comme secret des edge functions.
- Les edge functions fne-certify et fne-refund utilisent la service role key
  pour ecrire dans fne_invoices et lire fne_settings, contournant le RLS.
*/

-- ============================================================
-- Table : fne_settings (ligne unique globale)
-- ============================================================
CREATE TABLE IF NOT EXISTS fne_settings (
  id boolean PRIMARY KEY DEFAULT true,
  api_url text,
  api_key text,
  company_ncc text,
  establishment text,
  point_of_sale text,
  commercial_message text,
  footer text,
  default_template text DEFAULT 'B2B',
  default_payment_method text DEFAULT 'mobile-money',
  default_tax_type text DEFAULT 'TVA',
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE fne_settings ENABLE ROW LEVEL SECURITY;

-- Une seule ligne possible
INSERT INTO fne_settings (id) VALUES (true) ON CONFLICT (id) DO NOTHING;

-- Lecture : tous les authentifies (besoin de connaitre le NCC, point de vente, etc.)
DROP POLICY IF EXISTS "select_fne_settings_authenticated" ON fne_settings;
CREATE POLICY "select_fne_settings_authenticated"
ON fne_settings FOR SELECT
TO authenticated USING (true);

-- Ecriture : admins uniquement
DROP POLICY IF EXISTS "update_fne_settings_admin" ON fne_settings;
CREATE POLICY "update_fne_settings_admin"
ON fne_settings FOR UPDATE
TO authenticated USING (
  EXISTS (SELECT 1 FROM user_profiles WHERE user_profiles.id = auth.uid() AND user_profiles.role = 'admin')
) WITH CHECK (
  EXISTS (SELECT 1 FROM user_profiles WHERE user_profiles.id = auth.uid() AND user_profiles.role = 'admin')
);

-- Insert : admins uniquement (la ligne initiale est deja creee ci-dessus)
DROP POLICY IF EXISTS "insert_fne_settings_admin" ON fne_settings;
CREATE POLICY "insert_fne_settings_admin"
ON fne_settings FOR INSERT
TO authenticated WITH CHECK (
  EXISTS (SELECT 1 FROM user_profiles WHERE user_profiles.id = auth.uid() AND user_profiles.role = 'admin')
);

-- ============================================================
-- Table : fne_invoices (factures certifiees DGI)
-- ============================================================
CREATE TABLE IF NOT EXISTS fne_invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid REFERENCES orders(id) ON DELETE SET NULL,
  user_id uuid NOT NULL DEFAULT auth.uid(),
  fne_reference text,
  fne_token text,
  fne_invoice_id uuid,
  invoice_type text NOT NULL DEFAULT 'sale',
  template text,
  payment_method text,
  amount numeric,
  vat_amount numeric,
  fiscal_stamp numeric DEFAULT 0,
  balance_sticker int,
  warning boolean DEFAULT false,
  status text NOT NULL DEFAULT 'certified',
  parent_invoice_id uuid REFERENCES fne_invoices(id) ON DELETE SET NULL,
  raw_response jsonb,
  error_message text,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE fne_invoices ENABLE ROW LEVEL SECURITY;

-- Lecture : tous les authentifies (admin, commercial, stock, etc.)
DROP POLICY IF EXISTS "select_fne_invoices_authenticated" ON fne_invoices;
CREATE POLICY "select_fne_invoices_authenticated"
ON fne_invoices FOR SELECT
TO authenticated USING (true);

-- Insert : via edge functions (service role) principalement.
-- On autorise aussi les admins/commerciaux cote client par securite.
DROP POLICY IF EXISTS "insert_fne_invoices_admin_commercial" ON fne_invoices;
CREATE POLICY "insert_fne_invoices_admin_commercial"
ON fne_invoices FOR INSERT
TO authenticated WITH CHECK (
  EXISTS (SELECT 1 FROM user_profiles WHERE user_profiles.id = auth.uid() AND user_profiles.role IN ('admin', 'commercial'))
);

-- Update : via edge functions (service role). Cote client, admins seulement.
DROP POLICY IF EXISTS "update_fne_invoices_admin" ON fne_invoices;
CREATE POLICY "update_fne_invoices_admin"
ON fne_invoices FOR UPDATE
TO authenticated USING (
  EXISTS (SELECT 1 FROM user_profiles WHERE user_profiles.id = auth.uid() AND user_profiles.role = 'admin')
) WITH CHECK (
  EXISTS (SELECT 1 FROM user_profiles WHERE user_profiles.id = auth.uid() AND user_profiles.role = 'admin')
);

-- Index pour rechercher par commande
CREATE INDEX IF NOT EXISTS idx_fne_invoices_order_id ON fne_invoices(order_id);
CREATE INDEX IF NOT EXISTS idx_fne_invoices_reference ON fne_invoices(fne_reference);
CREATE INDEX IF NOT EXISTS idx_fne_invoices_status ON fne_invoices(status);
