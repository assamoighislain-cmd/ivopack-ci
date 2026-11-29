import { useEffect, useState, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../hooks/useAuth';
import type { Client } from '../lib/types';
import { Search, Plus, MapPin, Building2, Phone, Mail, MoreHorizontal, Trash2, Eye, MessageSquare, Calendar } from 'lucide-react';

interface Props {
  onNavigate: (page: string, data?: Record<string, string>) => void;
}

function openWhatsapp(number: string) {
  const digits = number.replace(/\D/g, '');
  const normalized = digits.startsWith('225') ? digits : digits.startsWith('0') ? '225' + digits.slice(1) : digits;
  window.open(`https://wa.me/${normalized}`, '_blank', 'noopener,noreferrer');
}

// Module-level: persists filter + target client across navigation to/from detail
let _savedClientId: string | null = null;
let _savedSearch = '';
let _savedFilter = 'all';
let _hasRestoreState = false;

export default function ClientList({ onNavigate }: Props) {
  const { user } = useAuth();
  const [clients, setClients] = useState<Client[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState(_hasRestoreState ? _savedSearch : '');
  const [statusFilter, setStatusFilter] = useState(_hasRestoreState ? _savedFilter : 'all');
  const [menuOpen, setMenuOpen] = useState<string | null>(null);

  const fetchClients = useCallback(async () => {
    setLoading(true);
    let allData: Client[] = [];
    let rangeStart = 0;
    const pageSize = 1000;

    while (true) {
      let query = supabase
        .from('clients')
        .select('*')
        .order('created_at', { ascending: false })
        .range(rangeStart, rangeStart + pageSize - 1);

      if (statusFilter !== 'all') {
        query = query.eq('status', statusFilter);
      }

      const { data, error } = await query;
      if (error || !data) break;

      allData = allData.concat(data as Client[]);
      if (data.length < pageSize) break;
      rangeStart += pageSize;
    }

    setClients(allData);
    setLoading(false);
  }, [statusFilter]);

  useEffect(() => {
    fetchClients();
  }, [fetchClients]);

  // Scroll the previously viewed client card into view when returning from detail
  useEffect(() => {
    if (!loading && _hasRestoreState && _savedClientId) {
      const clientId = _savedClientId;
      _hasRestoreState = false;
      _savedClientId = null;
      // Double rAF ensures React has committed all items to the DOM
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          const el = document.querySelector(`[data-client-id="${clientId}"]`);
          if (el) el.scrollIntoView({ block: 'center', behavior: 'instant' });
        });
      });
    }
  }, [loading]);

  const navigateToDetail = (id: string) => {
    _savedSearch = search;
    _savedFilter = statusFilter;
    _savedClientId = id;
    _hasRestoreState = true;
    onNavigate('client-detail', { id });
  };

  const navigateToEdit = (id: string) => {
    _savedSearch = search;
    _savedFilter = statusFilter;
    _savedClientId = id;
    _hasRestoreState = true;
    onNavigate('client-form', { id });
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Supprimer ce client ? Cette action est irréversible.')) { setMenuOpen(null); return; }
    const { error } = await supabase.from('clients').delete().eq('id', id);
    if (!error) {
      setClients(prev => prev.filter(c => c.id !== id));
    }
    setMenuOpen(null);
  };

  const filtered = clients.filter(c => {
    if (!search) return true;
    const q = search.toLowerCase();
    return (
      (c.name?.toLowerCase() ?? '').includes(q) ||
      (c.company?.toLowerCase() ?? '').includes(q) ||
      (c.email?.toLowerCase() ?? '').includes(q) ||
      (c.commune?.toLowerCase() ?? '').includes(q) ||
      (c.address?.toLowerCase() ?? '').includes(q) ||
      (c.phone ?? '').includes(q) ||
      (c.whatsapp ?? '').includes(q)
    );
  });

  const statusColors: Record<string, string> = {
    active: 'bg-green-100 text-green-700',
    inactive: 'bg-red-100 text-red-700',
    prospect: 'bg-amber-100 text-amber-700',
  };

  const statusLabels: Record<string, string> = {
    active: 'Actif',
    inactive: 'Inactif',
    prospect: 'Prospect',
  };

  return (
    <div className="animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Clients</h1>
          <p className="text-slate-500 text-sm mt-0.5">{clients.length} client{clients.length !== 1 ? 's' : ''} enregistre{clients.length !== 1 ? 's' : ''}</p>
        </div>
        <div className="flex gap-2 flex-wrap">
          <button
            onClick={() => onNavigate('whatsapp-campaign')}
            className="inline-flex items-center gap-2 border border-green-200 hover:border-green-300 bg-green-50 text-green-700 font-medium px-4 py-2.5 rounded-xl transition-colors"
          >
            <MessageSquare className="w-4 h-4" />
            Message groupe
          </button>
          <button
            onClick={() => onNavigate('client-form')}
            className="inline-flex items-center gap-2 bg-primary-600 hover:bg-primary-700 text-white font-medium px-4 py-2.5 rounded-xl transition-colors shadow-sm"
          >
            <Plus className="w-4 h-4" />
            Nouveau client
          </button>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-3 mb-6">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
          <input
            type="text"
            placeholder="Rechercher par nom, entreprise, email, ville, adresse..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent transition-all"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="bg-white border border-slate-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
        >
          <option value="all">Tous les statuts</option>
          <option value="active">Actif</option>
          <option value="inactive">Inactif</option>
          <option value="prospect">Prospect</option>
        </select>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <div className="w-8 h-8 border-2 border-primary-600 border-t-transparent rounded-full animate-spin" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-20">
          <Users className="w-12 h-12 text-slate-300 mx-auto mb-3" />
          <p className="text-slate-500 text-sm">Aucun client trouve</p>
          <button onClick={() => onNavigate('client-form')} className="mt-3 text-primary-600 hover:text-primary-700 text-sm font-medium">
            Ajouter votre premier client
          </button>
        </div>
      ) : (
        <div className="grid gap-3">
          {filtered.map((client) => (
            <div
              key={client.id}
              data-client-id={client.id}
              onClick={() => navigateToDetail(client.id)}
              className="bg-white rounded-xl border border-slate-200 p-4 hover:shadow-md hover:border-slate-300 transition-all group cursor-pointer"
            >
              <div className="flex items-start gap-4">
                <div className="w-10 h-10 rounded-xl flex-shrink-0 overflow-hidden">
                  {client.photo_url ? (
                    <img src={client.photo_url} alt={client.name} className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full bg-primary-100 flex items-center justify-center text-primary-700 font-semibold text-sm">
                      {client.name.charAt(0).toUpperCase()}
                    </div>
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="font-semibold text-slate-800 truncate">{client.name}</h3>
                    <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium ${statusColors[client.status]}`}>
                      {statusLabels[client.status]}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-1.5 text-sm text-slate-500">
                    {client.company && (
                      <span className="flex items-center gap-1"><Building2 className="w-3.5 h-3.5" />{client.company}</span>
                    )}
                    {client.email && (
                      <span className="flex items-center gap-1"><Mail className="w-3.5 h-3.5" />{client.email}</span>
                    )}
                    {client.phone && (
                      <span className="flex items-center gap-1"><Phone className="w-3.5 h-3.5" />{client.phone}</span>
                    )}
                    {client.address && (
                      <span className="flex items-center gap-1"><MapPin className="w-3.5 h-3.5" />{client.address}{client.commune ? `, ${client.commune}` : ''}</span>
                    )}
                    {!client.address && client.commune && (
                      <span className="flex items-center gap-1"><MapPin className="w-3.5 h-3.5" />{client.commune}</span>
                    )}
                    <span className="flex items-center gap-1 text-slate-400">
                      <Calendar className="w-3.5 h-3.5" />
                      {new Date(client.created_at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })}
                    </span>
                  </div>
                </div>
                <div className="relative flex-shrink-0 flex items-center gap-1" onClick={e => e.stopPropagation()}>
                  {client.whatsapp && (
                    <button
                      onClick={(e) => { e.stopPropagation(); openWhatsapp(client.whatsapp!); }}
                      title={`WhatsApp: ${client.whatsapp}`}
                      className="p-2 text-green-600 hover:bg-green-50 rounded-lg transition-colors"
                    >
                      <MessageSquare className="w-4 h-4" />
                    </button>
                  )}
                  <button
                    onClick={() => setMenuOpen(menuOpen === client.id ? null : client.id)}
                    className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
                  >
                    <MoreHorizontal className="w-4 h-4" />
                  </button>
                  {menuOpen === client.id && (
                    <div className="absolute right-0 top-10 bg-white border border-slate-200 rounded-xl shadow-lg py-1 z-10 min-w-[160px]">
                      <button onClick={() => { navigateToDetail(client.id); setMenuOpen(null); }} className="w-full flex items-center gap-2 px-3 py-2 text-sm text-slate-700 hover:bg-slate-50">
                        <Eye className="w-4 h-4" />Voir
                      </button>
                      <button onClick={() => { navigateToEdit(client.id); setMenuOpen(null); }} className="w-full flex items-center gap-2 px-3 py-2 text-sm text-slate-700 hover:bg-slate-50">
                        <Building2 className="w-4 h-4" />Modifier
                      </button>
                      <hr className="my-1 border-slate-100" />
                      <button onClick={() => handleDelete(client.id)} className="w-full flex items-center gap-2 px-3 py-2 text-sm text-red-600 hover:bg-red-50">
                        <Trash2 className="w-4 h-4" />Supprimer
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

    </div>
  );
}

function Users(props: React.SVGProps<SVGSVGElement> & { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>
    </svg>
  );
}
