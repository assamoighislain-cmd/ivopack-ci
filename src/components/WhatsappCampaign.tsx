import { useEffect, useState, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import type { Client, Commercial } from '../lib/types';
import {
  ArrowLeft, MessageSquare, Send, ChevronLeft, ChevronRight,
  CheckCircle2, Circle, Users, Phone, Filter, Eye, AlertCircle
} from 'lucide-react';

interface Props {
  onNavigate: (page: string, data?: Record<string, string>) => void;
}

type Mode = 'compose' | 'sending' | 'done';

function normalizeWhatsapp(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.startsWith('225') && digits.length >= 11) return digits;
  if (digits.startsWith('0') && digits.length === 10) return '225' + digits.slice(1);
  return digits;
}

function buildWhatsappUrl(number: string, message: string): string {
  return `https://wa.me/${normalizeWhatsapp(number)}?text=${encodeURIComponent(message)}`;
}

function personalizeMessage(template: string, client: Client): string {
  return template.replace(/\{nom\}/gi, client.name);
}

export default function WhatsappCampaign({ onNavigate }: Props) {
  const [clients, setClients] = useState<Client[]>([]);
  const [commercials, setCommercials] = useState<Commercial[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [commercialFilter, setCommercialFilter] = useState<string>('all');
  const [mode, setMode] = useState<Mode>('compose');
  const [currentIndex, setCurrentIndex] = useState(0);
  const [sent, setSent] = useState<Set<string>>(new Set());
  const [showPreview, setShowPreview] = useState(false);

  const fetchData = useCallback(async () => {
    setLoading(true);
    const [clientsRes, commercialsRes] = await Promise.all([
      supabase.from('clients').select('*').order('name'),
      supabase.from('commercials').select('*').order('name'),
    ]);
    if (clientsRes.data) setClients(clientsRes.data as Client[]);
    if (commercialsRes.data) setCommercials(commercialsRes.data as Commercial[]);
    setLoading(false);
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  const allWithWhatsapp = clients.filter(c => c.whatsapp?.trim());

  const recipients = allWithWhatsapp.filter(c => {
    const matchStatus = statusFilter === 'all' || c.status === statusFilter;
    const matchComm = commercialFilter === 'all' || c.commercial_id === commercialFilter;
    return matchStatus && matchComm;
  });

  const startSending = () => {
    if (!message.trim()) return;
    if (recipients.length === 0) return;
    setCurrentIndex(0);
    setSent(new Set());
    setMode('sending');
  };

  const openWhatsapp = (client: Client) => {
    const url = buildWhatsappUrl(client.whatsapp!, personalizeMessage(message, client));
    if (!url.startsWith('https://wa.me/')) return;
    window.open(url, '_blank', 'noopener,noreferrer');
    setSent(prev => new Set([...prev, client.id]));
  };

  const goNext = () => {
    if (currentIndex < recipients.length - 1) {
      setCurrentIndex(i => i + 1);
    } else {
      setMode('done');
    }
  };

  const goPrev = () => {
    if (currentIndex > 0) setCurrentIndex(i => i - 1);
  };

  const current = recipients[currentIndex];

  const statusColors: Record<string, string> = {
    active: 'bg-green-100 text-green-700',
    inactive: 'bg-red-100 text-red-700',
    prospect: 'bg-amber-100 text-amber-700',
  };
  const statusLabels: Record<string, string> = {
    active: 'Actif', inactive: 'Inactif', prospect: 'Prospect',
  };

  return (
    <div className="animate-fade-in">
      {/* Header */}
      <div className="flex items-center gap-4 mb-6">
        <button
          onClick={() => onNavigate('clients')}
          className="p-2 text-slate-500 hover:text-slate-700 hover:bg-slate-100 rounded-xl transition-colors"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Message WhatsApp groupe</h1>
          <p className="text-slate-500 text-sm mt-0.5">Envoyez un message personnalise a plusieurs clients</p>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <div className="w-8 h-8 border-2 border-primary-600 border-t-transparent rounded-full animate-spin" />
        </div>
      ) : mode === 'compose' ? (
        <div className="grid lg:grid-cols-5 gap-6">
          {/* Left: compose form */}
          <div className="lg:col-span-3 space-y-5">
            {/* Message */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5">
              <label className="block text-sm font-semibold text-slate-800 mb-3 flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-primary-600" />
                Message
              </label>
              <textarea
                rows={6}
                value={message}
                onChange={e => setMessage(e.target.value)}
                placeholder="Bonjour {nom}, nous avons une offre speciale pour vous..."
                className="w-full px-4 py-3 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent resize-none"
              />
              <div className="flex items-center justify-between mt-2">
                <p className="text-xs text-slate-400">
                  Utilisez <code className="bg-slate-100 px-1.5 py-0.5 rounded font-mono text-slate-600">{'{nom}'}</code> pour personnaliser avec le nom du client
                </p>
                <span className="text-xs text-slate-400">{message.length} caracteres</span>
              </div>
            </div>

            {/* Filters */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5">
              <label className="block text-sm font-semibold text-slate-800 mb-3 flex items-center gap-2">
                <Filter className="w-4 h-4 text-primary-600" />
                Filtrer les destinataires
              </label>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-500 mb-1.5">Statut</label>
                  <select
                    value={statusFilter}
                    onChange={e => setStatusFilter(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 bg-white"
                  >
                    <option value="all">Tous les statuts</option>
                    <option value="active">Actif</option>
                    <option value="inactive">Inactif</option>
                    <option value="prospect">Prospect</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-500 mb-1.5">Commercial</label>
                  <select
                    value={commercialFilter}
                    onChange={e => setCommercialFilter(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 bg-white"
                  >
                    <option value="all">Tous les commerciaux</option>
                    {commercials.map(c => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {/* Preview message */}
            {message && recipients.length > 0 && (
              <div className="bg-white rounded-2xl border border-slate-200 p-5">
                <div className="flex items-center justify-between mb-3">
                  <label className="text-sm font-semibold text-slate-800 flex items-center gap-2">
                    <Eye className="w-4 h-4 text-primary-600" />
                    Apercu du message
                  </label>
                  <button
                    onClick={() => setShowPreview(!showPreview)}
                    className="text-xs text-primary-600 hover:text-primary-700 font-medium"
                  >
                    {showPreview ? 'Masquer' : 'Afficher'}
                  </button>
                </div>
                {showPreview && (
                  <div className="bg-[#dcf8c6] rounded-xl p-4 text-sm text-slate-800 max-w-sm shadow-sm border border-green-100">
                    <p className="whitespace-pre-wrap">{personalizeMessage(message, recipients[0])}</p>
                    <p className="text-[10px] text-slate-500 mt-2 text-right">Ex: {recipients[0].name}</p>
                  </div>
                )}
              </div>
            )}

            {/* Action */}
            <button
              onClick={startSending}
              disabled={!message.trim() || recipients.length === 0}
              className="w-full flex items-center justify-center gap-2 bg-green-600 hover:bg-green-700 text-white font-semibold py-3.5 rounded-xl transition-colors shadow-sm disabled:opacity-40 disabled:cursor-not-allowed text-sm"
            >
              <Send className="w-5 h-5" />
              Commencer l'envoi — {recipients.length} destinataire{recipients.length !== 1 ? 's' : ''}
            </button>
          </div>

          {/* Right: recipients list */}
          <div className="lg:col-span-2">
            <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
              <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Users className="w-4 h-4 text-slate-500" />
                  <span className="text-sm font-semibold text-slate-700">Destinataires</span>
                </div>
                <span className="text-sm font-bold text-green-700">{recipients.length}</span>
              </div>

              {recipients.length === 0 ? (
                <div className="flex flex-col items-center py-10 px-4 text-center">
                  <AlertCircle className="w-8 h-8 text-slate-300 mb-2" />
                  <p className="text-sm text-slate-500">Aucun client avec WhatsApp</p>
                  <p className="text-xs text-slate-400 mt-1">
                    {allWithWhatsapp.length === 0
                      ? 'Ajoutez des numeros WhatsApp aux clients'
                      : 'Modifiez les filtres ci-dessus'}
                  </p>
                </div>
              ) : (
                <div className="max-h-96 overflow-y-auto divide-y divide-slate-100">
                  {recipients.map(c => (
                    <div key={c.id} className="flex items-center gap-3 px-4 py-2.5">
                      <div className="w-8 h-8 rounded-lg bg-primary-100 flex items-center justify-center flex-shrink-0 text-primary-700 font-semibold text-xs">
                        {c.name.charAt(0).toUpperCase()}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-slate-800 truncate">{c.name}</p>
                        <p className="text-xs text-slate-500 flex items-center gap-1">
                          <Phone className="w-3 h-3" />{c.whatsapp}
                        </p>
                      </div>
                      <span className={`text-xs font-medium px-2 py-0.5 rounded-full flex-shrink-0 ${statusColors[c.status]}`}>
                        {statusLabels[c.status]}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {allWithWhatsapp.length > 0 && (
                <div className="px-4 py-3 bg-slate-50 border-t border-slate-200">
                  <p className="text-xs text-slate-500">
                    {clients.length - allWithWhatsapp.length > 0 && (
                      <span className="text-amber-600">
                        {clients.length - allWithWhatsapp.length} client{clients.length - allWithWhatsapp.length !== 1 ? 's' : ''} sans WhatsApp exclus
                      </span>
                    )}
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      ) : mode === 'sending' ? (
        <div className="max-w-2xl mx-auto">
          {/* Progress */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 mb-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-medium text-slate-600">Progression</span>
              <span className="text-sm font-bold text-slate-800">{sent.size} / {recipients.length}</span>
            </div>
            <div className="w-full bg-slate-100 rounded-full h-2">
              <div
                className="bg-green-500 h-2 rounded-full transition-all duration-300"
                style={{ width: `${(sent.size / recipients.length) * 100}%` }}
              />
            </div>
          </div>

          {/* Current client card */}
          {current && (
            <div className="bg-white rounded-2xl border-2 border-green-200 shadow-lg p-6 mb-4">
              <div className="flex items-center gap-4 mb-5">
                <div className="w-14 h-14 rounded-2xl bg-primary-100 flex items-center justify-center text-primary-700 font-bold text-xl">
                  {current.name.charAt(0).toUpperCase()}
                </div>
                <div className="flex-1">
                  <h2 className="text-xl font-bold text-slate-800">{current.name}</h2>
                  <div className="flex items-center gap-3 mt-1">
                    <span className="text-sm text-slate-500 flex items-center gap-1">
                      <Phone className="w-3.5 h-3.5" />{current.whatsapp}
                    </span>
                    <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${statusColors[current.status]}`}>
                      {statusLabels[current.status]}
                    </span>
                  </div>
                </div>
                {sent.has(current.id) && (
                  <CheckCircle2 className="w-7 h-7 text-green-500 flex-shrink-0" />
                )}
              </div>

              {/* Message preview */}
              <div className="bg-[#ece5dd] rounded-xl p-1 mb-5">
                <div className="bg-[#dcf8c6] rounded-lg p-4 shadow-sm max-w-sm">
                  <p className="text-sm text-slate-800 whitespace-pre-wrap">
                    {personalizeMessage(message, current)}
                  </p>
                  <p className="text-[10px] text-slate-400 mt-1 text-right">Apercu</p>
                </div>
              </div>

              {/* Open WhatsApp button */}
              <button
                onClick={() => openWhatsapp(current)}
                className={`w-full flex items-center justify-center gap-2 font-semibold py-3.5 rounded-xl transition-colors text-sm ${
                  sent.has(current.id)
                    ? 'bg-green-50 text-green-700 border-2 border-green-200 hover:bg-green-100'
                    : 'bg-green-600 hover:bg-green-700 text-white shadow-md'
                }`}
              >
                <MessageSquare className="w-5 h-5" />
                {sent.has(current.id) ? 'Rouvrir WhatsApp' : 'Ouvrir WhatsApp'}
              </button>
            </div>
          )}

          {/* Navigation */}
          <div className="flex items-center gap-3">
            <button
              onClick={goPrev}
              disabled={currentIndex === 0}
              className="flex items-center gap-2 px-4 py-2.5 border border-slate-200 text-slate-600 font-medium rounded-xl hover:bg-slate-50 transition-colors disabled:opacity-30"
            >
              <ChevronLeft className="w-4 h-4" />
              Precedent
            </button>

            <div className="flex-1 flex justify-center gap-1.5 overflow-x-auto py-1">
              {recipients.map((c, i) => (
                <button
                  key={c.id}
                  onClick={() => setCurrentIndex(i)}
                  title={c.name}
                  className={`w-3 h-3 rounded-full flex-shrink-0 transition-all ${
                    i === currentIndex
                      ? 'bg-green-600 w-5'
                      : sent.has(c.id)
                      ? 'bg-green-300'
                      : 'bg-slate-200'
                  }`}
                />
              ))}
            </div>

            <button
              onClick={goNext}
              className={`flex items-center gap-2 px-4 py-2.5 font-medium rounded-xl transition-colors text-sm ${
                currentIndex === recipients.length - 1
                  ? 'bg-primary-600 hover:bg-primary-700 text-white'
                  : 'border border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              {currentIndex === recipients.length - 1 ? 'Terminer' : 'Suivant'}
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* Side list */}
          <div className="mt-5 bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="px-4 py-3 bg-slate-50 border-b border-slate-200">
              <span className="text-xs font-semibold text-slate-600 uppercase tracking-wider">Tous les destinataires</span>
            </div>
            <div className="max-h-48 overflow-y-auto divide-y divide-slate-100">
              {recipients.map((c, i) => (
                <button
                  key={c.id}
                  onClick={() => setCurrentIndex(i)}
                  className={`w-full flex items-center gap-3 px-4 py-2.5 text-left transition-colors ${i === currentIndex ? 'bg-green-50' : 'hover:bg-slate-50'}`}
                >
                  {sent.has(c.id)
                    ? <CheckCircle2 className="w-4 h-4 text-green-500 flex-shrink-0" />
                    : <Circle className="w-4 h-4 text-slate-300 flex-shrink-0" />
                  }
                  <span className={`text-sm flex-1 truncate ${i === currentIndex ? 'font-semibold text-slate-800' : 'text-slate-600'}`}>
                    {c.name}
                  </span>
                  <span className="text-xs text-slate-400">{c.whatsapp}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : (
        /* Done screen */
        <div className="max-w-md mx-auto text-center py-16">
          <div className="w-20 h-20 rounded-full bg-green-100 flex items-center justify-center mx-auto mb-5">
            <CheckCircle2 className="w-10 h-10 text-green-600" />
          </div>
          <h2 className="text-2xl font-bold text-slate-800 mb-2">Campagne terminee !</h2>
          <p className="text-slate-500 mb-2">
            <span className="font-semibold text-green-700">{sent.size}</span> message{sent.size !== 1 ? 's' : ''} envoye{sent.size !== 1 ? 's' : ''} sur {recipients.length} destinataire{recipients.length !== 1 ? 's' : ''}
          </p>
          {sent.size < recipients.length && (
            <p className="text-sm text-amber-600 mb-6">
              {recipients.length - sent.size} non ouvert{recipients.length - sent.size !== 1 ? 's' : ''}
            </p>
          )}
          <div className="flex flex-col gap-3 mt-8">
            <button
              onClick={() => { setMode('compose'); setSent(new Set()); }}
              className="w-full flex items-center justify-center gap-2 border border-slate-200 text-slate-700 font-medium py-3 rounded-xl hover:bg-slate-50 transition-colors"
            >
              <MessageSquare className="w-4 h-4" />
              Nouvelle campagne
            </button>
            <button
              onClick={() => onNavigate('clients')}
              className="w-full flex items-center justify-center gap-2 bg-primary-600 hover:bg-primary-700 text-white font-medium py-3 rounded-xl transition-colors"
            >
              Retour aux clients
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
