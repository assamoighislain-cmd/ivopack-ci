import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import type { FneSettings, FneInvoice } from '../lib/types';
import { useAuth } from '../hooks/useAuth';
import { Shield, Save, Loader2, Check, AlertCircle, FileText, QrCode, RotateCcw, Eye } from 'lucide-react';

const TEMPLATES = [
  { value: 'B2B', label: 'B2B - Entreprise (NCC requis)' },
  { value: 'B2C', label: 'B2C - Particulier' },
  { value: 'B2G', label: 'B2G - Institution gouvernementale' },
  { value: 'B2F', label: 'B2F - Client a l\'international' },
];

const PAYMENT_METHODS = [
  { value: 'cash', label: 'Espece' },
  { value: 'card', label: 'Carte bancaire' },
  { value: 'check', label: 'Cheque' },
  { value: 'mobile-money', label: 'Mobile money' },
  { value: 'transfer', label: 'Virement bancaire' },
  { value: 'deferred', label: 'A terme' },
];

const TAX_TYPES = [
  { value: 'TVA', label: 'TVA normal 18%' },
  { value: 'TVAB', label: 'TVA reduit 9%' },
  { value: 'TVAC', label: 'TVA exo. conv. 0%' },
  { value: 'TVAD', label: 'TVA exo. leg. 0% (TEE/RME)' },
];

export default function FneSettings() {
  const { profile } = useAuth();
  const isAdmin = profile?.role === 'admin' || profile?.role === 'assistante_direction';

  const [settings, setSettings] = useState<FneSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [invoices, setInvoices] = useState<FneInvoice[]>([]);
  const [invoicesLoading, setInvoicesLoading] = useState(true);

  useEffect(() => {
    supabase
      .from('fne_settings')
      .select('*')
      .eq('id', true)
      .maybeSingle()
      .then(({ data, error }) => {
        if (!error && data) setSettings(data as FneSettings);
        setLoading(false);
      });

    supabase
      .from('fne_invoices')
      .select('*, orders(id, clients(name))')
      .order('created_at', { ascending: false })
      .limit(50)
      .then(({ data, error }) => {
        if (!error && data) setInvoices(data as unknown as FneInvoice[]);
        setInvoicesLoading(false);
      });
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    setSaving(true);
    setError(null);

    const { error } = await supabase
      .from('fne_settings')
      .update({
        api_url: settings.api_url,
        api_key: settings.api_key,
        company_ncc: settings.company_ncc,
        establishment: settings.establishment,
        point_of_sale: settings.point_of_sale,
        commercial_message: settings.commercial_message,
        footer: settings.footer,
        default_template: settings.default_template,
        default_payment_method: settings.default_payment_method,
        default_tax_type: settings.default_tax_type,
        updated_at: new Date().toISOString(),
      })
      .eq('id', true);

    setSaving(false);
    if (error) {
      setError('Erreur lors de la sauvegarde : ' + error.message);
    } else {
      setSuccess('Parametres sauvegardes avec succes.');
      setTimeout(() => setSuccess(null), 3000);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="w-8 h-8 border-2 border-primary-600 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-slate-800">Facturation FNE</h1>
        <p className="text-slate-500 text-sm mt-0.5">
          Interfacage avec la plateforme Facture Normalisee Electronique de la DGI
        </p>
      </div>

      {/* Info banner */}
      <div className="bg-blue-50 border border-blue-200 rounded-2xl p-5 flex items-start gap-3">
        <div className="w-9 h-9 rounded-lg bg-blue-100 flex items-center justify-center flex-shrink-0">
          <Shield className="w-5 h-5 text-blue-600" />
        </div>
        <div className="text-sm text-blue-800">
          <p className="font-semibold mb-1">Conformite DGI Cote d'Ivoire</p>
          <p className="text-blue-700">
            Depuis le 1er decembre 2025, toutes les entreprises doivent emettre des factures certifiees
            via la plateforme FNE. Configurez vos parametres d'interfacage API pour certifier vos
            commandes directement depuis l'application.
          </p>
        </div>
      </div>

      {/* Settings form (admin only) */}
      {isAdmin && settings && (
        <form onSubmit={handleSave} className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-slate-800 flex items-center gap-2">
              <Shield className="w-4 h-4 text-primary-600" />
              Parametres d'interfacage API
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">URL de l'API FNE *</label>
              <input
                type="url"
                required
                value={settings.api_url ?? ''}
                onChange={(e) => setSettings({ ...settings, api_url: e.target.value })}
                placeholder="https://www.fne.dgi.gouv.ci"
                className="w-full px-3 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 transition-all"
              />
              <p className="text-xs text-slate-400 mt-1">URL de test ou de production fournie par la DGI</p>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Cle API *</label>
              <input
                type="password"
                required
                value={settings.api_key ?? ''}
                onChange={(e) => setSettings({ ...settings, api_key: e.target.value })}
                placeholder="Votre cle API DGI"
                className="w-full px-3 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 transition-all font-mono"
              />
              <p className="text-xs text-slate-400 mt-1">Disponible dans l'espace FNE &gt; Parametrage</p>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">NCC de l'entreprise *</label>
              <input
                type="text"
                required
                value={settings.company_ncc ?? ''}
                onChange={(e) => setSettings({ ...settings, company_ncc: e.target.value })}
                placeholder="9606123E"
                className="w-full px-3 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 transition-all font-mono"
              />
              <p className="text-xs text-slate-400 mt-1">Numero de Compte Contribuable</p>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Etablissement</label>
              <input
                type="text"
                value={settings.establishment ?? ''}
                onChange={(e) => setSettings({ ...settings, establishment: e.target.value })}
                placeholder="Principal"
                className="w-full px-3 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 transition-all"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Point de vente</label>
              <input
                type="text"
                value={settings.point_of_sale ?? ''}
                onChange={(e) => setSettings({ ...settings, point_of_sale: e.target.value })}
                placeholder="1"
                className="w-full px-3 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 transition-all"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Template par defaut</label>
              <select
                value={settings.default_template ?? 'B2B'}
                onChange={(e) => setSettings({ ...settings, default_template: e.target.value })}
                className="w-full px-3 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 transition-all bg-white"
              >
                {TEMPLATES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Methode de paiement par defaut</label>
              <select
                value={settings.default_payment_method ?? 'mobile-money'}
                onChange={(e) => setSettings({ ...settings, default_payment_method: e.target.value })}
                className="w-full px-3 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 transition-all bg-white"
              >
                {PAYMENT_METHODS.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Type de TVA par defaut</label>
              <select
                value={settings.default_tax_type ?? 'TVA'}
                onChange={(e) => setSettings({ ...settings, default_tax_type: e.target.value })}
                className="w-full px-3 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 transition-all bg-white"
              >
                {TAX_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Message commercial</label>
              <input
                type="text"
                value={settings.commercial_message ?? ''}
                onChange={(e) => setSettings({ ...settings, commercial_message: e.target.value })}
                placeholder="Soyez les bienvenus"
                className="w-full px-3 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 transition-all"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Pied de page</label>
              <input
                type="text"
                value={settings.footer ?? ''}
                onChange={(e) => setSettings({ ...settings, footer: e.target.value })}
                placeholder="Merci de votre confiance"
                className="w-full px-3 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 transition-all"
              />
            </div>
          </div>

          {error && (
            <div className="flex items-center gap-2 bg-red-50 text-red-700 border border-red-100 rounded-xl px-4 py-3 text-sm">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              {error}
            </div>
          )}

          {success && (
            <div className="flex items-center gap-2 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-xl px-4 py-3 text-sm">
              <Check className="w-4 h-4 flex-shrink-0" />
              {success}
            </div>
          )}

          <div className="flex justify-end pt-1">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 bg-primary-600 hover:bg-primary-700 text-white font-medium px-5 py-2.5 rounded-xl transition-colors disabled:opacity-50 text-sm"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              {saving ? 'Sauvegarde...' : 'Sauvegarder les parametres'}
            </button>
          </div>
        </form>
      )}

      {/* Sticker balance alert */}
      {!invoicesLoading && invoices.length > 0 && (() => {
        const latest = invoices[0];
        if (latest.balance_sticker != null && latest.balance_sticker <= 20) {
          return (
            <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex items-center gap-3">
              <AlertCircle className="w-5 h-5 text-amber-600 flex-shrink-0" />
              <div className="text-sm text-amber-800">
                <p className="font-semibold">Stock de stickers faible</p>
                <p className="text-amber-700">Il vous reste {latest.balance_sticker} stickers. Pensez a recharger aupres de la DGI.</p>
              </div>
            </div>
          );
        }
        return null;
      })()}

      {/* Certified invoices list */}
      <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <h2 className="font-semibold text-slate-800 flex items-center gap-2">
            <FileText className="w-4 h-4 text-primary-600" />
            Factures certifiees
          </h2>
          <span className="text-sm text-slate-500">{invoices.length} facture{invoices.length !== 1 ? 's' : ''}</span>
        </div>

        {invoicesLoading ? (
          <div className="flex items-center justify-center py-16">
            <div className="w-6 h-6 border-2 border-primary-600 border-t-transparent rounded-full animate-spin" />
          </div>
        ) : invoices.length === 0 ? (
          <div className="text-center py-16">
            <FileText className="w-10 h-10 text-slate-300 mx-auto mb-2" />
            <p className="text-slate-500 text-sm">Aucune facture certifiee pour le moment</p>
            <p className="text-slate-400 text-xs mt-1">Certifiez une commande depuis sa page de detail</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {invoices.map((inv) => {
              const orderData = (inv as unknown as { orders: { id: string; clients: { name: string } | null } | null }).orders;
              const clientName = orderData?.clients?.name ?? '—';
              const isRefund = inv.invoice_type === 'refund';
              const isFailed = inv.status === 'failed';
              return (
                <div key={inv.id} className="px-6 py-4 hover:bg-slate-50 transition-colors">
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap mb-1">
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium ${
                          isFailed ? 'bg-red-100 text-red-700' :
                          isRefund ? 'bg-orange-100 text-orange-700' :
                          inv.status === 'refunded' ? 'bg-slate-100 text-slate-600' :
                          'bg-emerald-100 text-emerald-700'
                        }`}>
                          {isFailed ? <AlertCircle className="w-3 h-3" /> :
                           isRefund ? <RotateCcw className="w-3 h-3" /> :
                           <Check className="w-3 h-3" />}
                          {isFailed ? 'Echec' : isRefund ? 'Avoir' : inv.status === 'refunded' ? 'Annulee' : 'Certifiee'}
                        </span>
                        {inv.fne_reference && (
                          <span className="font-mono text-sm font-semibold text-slate-800">{inv.fne_reference}</span>
                        )}
                      </div>
                      <p className="text-sm text-slate-600 truncate">
                        {clientName} — {new Date(inv.created_at).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' })}
                      </p>
                      {inv.error_message && (
                        <p className="text-xs text-red-600 mt-1">{inv.error_message}</p>
                      )}
                      {inv.amount != null && (
                        <p className="text-xs text-slate-400 mt-0.5">
                          Montant: {inv.amount.toLocaleString('fr-FR')} FCFA
                          {inv.vat_amount != null && ` (TVA: ${inv.vat_amount.toLocaleString('fr-FR')} FCFA)`}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-1 flex-shrink-0">
                      {inv.fne_token && (
                        <a
                          href={inv.fne_token}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="p-2 text-slate-400 hover:text-primary-600 hover:bg-primary-50 rounded-lg transition-colors"
                          title="Verifier la facture sur la plateforme DGI"
                        >
                          <QrCode className="w-4 h-4" />
                        </a>
                      )}
                      {inv.order_id && (
                        <a
                          href={inv.fne_token || '#'}
                          onClick={(e) => { e.preventDefault(); window.open(inv.fne_token || '#', '_blank'); }}
                          className="p-2 text-slate-400 hover:text-primary-600 hover:bg-primary-50 rounded-lg transition-colors"
                          title="Details"
                        >
                          <Eye className="w-4 h-4" />
                        </a>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
