import { useEffect, useState, useRef } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../hooks/useAuth';
import type { Client, Commercial, Product, DiscountCoupon, DiscountCouponAssignment } from '../lib/types';
import { ArrowLeft, Plus, Trash2, Loader2, Save, Search, Check, Calendar, Ticket, Percent } from 'lucide-react';

interface Props {
  onNavigate: (page: string, data?: Record<string, string>) => void;
}

interface ItemRow {
  product_id: string;
  product_name: string;
  volume: string;
  quantity: number;
  unit_price: number;
  subtotal: number;
  bottles_per_pack: number | null;
}

export default function OrderForm({ onNavigate }: Props) {
  const { user, myCommercialId, role } = useAuth();
  const [clients, setClients] = useState<Client[]>([]);
  const [commercials, setCommercials] = useState<Commercial[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [fermetures, setFermetures] = useState<Product[]>([]);
  const [fermetureId, setFermetureId] = useState('');
  const [clientId, setClientId] = useState('');
  const [couponId, setCouponId] = useState('');
  const [availableCoupons, setAvailableCoupons] = useState<(DiscountCoupon & { assignment_id: string })[]>([]);
  const [clientSearch, setClientSearch] = useState('');
  const [clientDropdownOpen, setClientDropdownOpen] = useState(false);
  const [commercialId, setCommercialId] = useState('');
  const [notes, setNotes] = useState('');
  const [deliveryDate, setDeliveryDate] = useState('');
  const [items, setItems] = useState<ItemRow[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const clientInputRef = useRef<HTMLInputElement>(null);
  const clientDropdownRef = useRef<HTMLDivElement>(null);

  const isCommercialRole = role === 'commercial';

  useEffect(() => {
    supabase.from('clients').select('*').order('name').then(({ data }) => {
      if (data) setClients(data as Client[]);
    });
    supabase.from('commercials').select('*').order('name').then(({ data }) => {
      if (data) {
        setCommercials(data as Commercial[]);
      }
    });
    supabase.from('products').select('*').eq('category', 'produit_fini').order('name').then(({ data }) => {
      if (data && data.length > 0) {
        setProducts(data as Product[]);
      }
    });
    supabase.from('products').select('*').eq('category', 'autre').order('name').then(({ data }) => {
      if (data) setFermetures(data as Product[]);
    });
  }, []);

  // Auto-set commercial for users with role 'commercial'
  useEffect(() => {
    if (myCommercialId && !commercialId) {
      setCommercialId(myCommercialId);
    }
  }, [myCommercialId]);

  // Close dropdown on click outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (clientDropdownRef.current && !clientDropdownRef.current.contains(e.target as Node)) {
        setClientDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const selectedClient = clients.find(c => c.id === clientId);

  // Charger les bons assignés au client sélectionné et encore disponibles
  useEffect(() => {
    setCouponId('');
    setAvailableCoupons([]);
    if (!clientId) return;
    const today = new Date().toISOString().slice(0, 10);
    supabase
      .from('discount_coupon_assignments')
      .select('id, coupon_id, used_at, discount_coupons(id, code, label, percentage, valid_until, valid_from, max_uses, used_count, active)')
      .eq('client_id', clientId)
      .is('used_at', null)
      .then(({ data }) => {
        const rows = (data ?? []) as unknown as Array<{ id: string; coupon_id: string; used_at: string | null; discount_coupons: DiscountCoupon | null }>;
        const usable = rows
          .filter(r => {
            const c = r.discount_coupons;
            if (!c || !c.active) return false;
            if (c.valid_until < today) return false;
            if (c.valid_from > today) return false;
            if (c.max_uses != null && c.used_count >= c.max_uses) return false;
            return true;
          })
          .map(r => ({ ...(r.discount_coupons as DiscountCoupon), assignment_id: r.id }));
        setAvailableCoupons(usable);
      });
  }, [clientId]);

  const selectedCoupon = availableCoupons.find(c => c.id === couponId);
  const total = items.reduce((sum, i) => sum + i.subtotal, 0);
  const totalBottles = items.reduce((sum, i) => {
    const bpp = i.bottles_per_pack ?? 1;
    return sum + i.quantity * bpp;
  }, 0);
  const discountAmount = selectedCoupon ? Math.round(total * selectedCoupon.percentage / 100) : 0;
  const finalTotal = total - discountAmount;

  const filteredClients = clients.filter(c => {
    if (!clientSearch) return true;
    const q = clientSearch.toLowerCase();
    return (
      c.name.toLowerCase().includes(q) ||
      (c.company?.toLowerCase() ?? '').includes(q) ||
      (c.email?.toLowerCase() ?? '').includes(q) ||
      (c.phone ?? '').includes(q) ||
      (c.commune?.toLowerCase() ?? '').includes(q) ||
      (c.address?.toLowerCase() ?? '').includes(q)
    );
  });

  const selectClient = (c: Client) => {
    setClientId(c.id);
    setClientSearch('');
    setClientDropdownOpen(false);
    if (c.commercial_id && !commercialId) {
      setCommercialId(c.commercial_id);
    }
  };

  const clearClient = () => {
    setClientId('');
    setClientSearch('');
    setClientDropdownOpen(true);
    clientInputRef.current?.focus();
  };

  const addItem = () => {
    setItems(prev => [...prev, { product_id: '', product_name: '', volume: '', quantity: 1, unit_price: 0, subtotal: 0, bottles_per_pack: null }]);
  };

  const updateItem = (index: number, field: keyof ItemRow, value: string | number) => {
    setItems(prev => {
      const next = [...prev];
      const item = { ...next[index] };

      if (field === 'product_id') {
        const product = products.find(p => p.id === value);
        if (product) {
          item.product_id = product.id;
          item.product_name = product.name;
          item.volume = product.volume;
          item.unit_price = product.price ?? 0;
          item.bottles_per_pack = product.bottles_per_pack ?? null;
          item.subtotal = item.quantity * item.unit_price;
        }
      } else if (field === 'quantity') {
        item.quantity = Number(value) || 1;
        item.subtotal = item.quantity * item.unit_price;
      } else if (field === 'unit_price') {
        item.unit_price = Number(value) || 0;
        item.subtotal = item.quantity * item.unit_price;
      }

      next[index] = item;
      return next;
    });
  };

  const removeItem = (index: number) => {
    setItems(prev => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !clientId) return;
    if (items.length === 0) {
      setError('Ajoutez au moins un produit a la commande');
      return;
    }

    setSaving(true);
    setError(null);

    const { data: orderData, error: orderError } = await supabase
      .from('orders')
      .insert({
        user_id: user.id,
        client_id: clientId,
        commercial_id: commercialId || null,
        status: 'pending',
        total: finalTotal,
        notes: notes || null,
        delivery_date: deliveryDate || null,
      })
      .select()
      .single();

    if (orderError || !orderData) {
      setError(orderError?.message ?? 'Erreur lors de la creation');
      setSaving(false);
      return;
    }

    const orderItems = items.map(i => ({
      order_id: orderData.id,
      product_id: i.product_id || null,
      product_name: i.product_name,
      volume: i.volume,
      quantity: i.quantity,
      unit_price: i.unit_price,
      subtotal: i.subtotal,
    }));

    // Add fermeture line if selected — qty = total bottles
    if (fermetureId && totalBottles > 0) {
      const fermeture = fermetures.find(f => f.id === fermetureId);
      if (fermeture) {
        orderItems.push({
          order_id: orderData.id,
          product_id: fermeture.id,
          product_name: fermeture.name,
          volume: fermeture.volume,
          quantity: totalBottles,
          unit_price: fermeture.price ?? 0,
          subtotal: totalBottles * (fermeture.price ?? 0),
        });
      }
    }

    const { error: itemsError } = await supabase.from('order_items').insert(orderItems);

    if (itemsError) {
      setError(itemsError.message);
      setSaving(false);
      return;
    }

    // Marquer le bon comme utilisé + incrémenter le compteur du coupon
    if (selectedCoupon) {
      await supabase.from('discount_coupon_assignments')
        .update({ used_at: new Date().toISOString(), order_id: orderData.id })
        .eq('id', selectedCoupon.assignment_id);
      await supabase.from('discount_coupons')
        .update({ used_count: (selectedCoupon.used_count ?? 0) + 1, updated_at: new Date().toISOString() })
        .eq('id', selectedCoupon.id);
    }

    onNavigate('orders');
  };

  const clientCommercialId = selectedClient?.commercial_id;

  return (
    <div className="max-w-2xl mx-auto animate-fade-in">
      <button
        onClick={() => onNavigate('orders')}
        className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-700 mb-4 transition-colors"
      >
        <ArrowLeft className="w-4 h-4" />
        Retour aux commandes
      </button>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-8">
        <h1 className="text-xl font-bold text-slate-800 mb-6">Nouvelle commande</h1>

        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Client search */}
          <div ref={clientDropdownRef}>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">Client *</label>
            {selectedClient ? (
              <div className="flex items-center justify-between px-4 py-2.5 border border-primary-200 bg-primary-50 rounded-xl">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-primary-200 flex items-center justify-center flex-shrink-0 text-primary-700 font-semibold text-xs">
                    {selectedClient.name.charAt(0).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-primary-800 truncate">{selectedClient.name}</p>
                    <p className="text-xs text-primary-600 truncate">
                      {selectedClient.company ?? selectedClient.email ?? selectedClient.phone ?? ''}
                    </p>
                  </div>
                  <Check className="w-4 h-4 text-primary-600 flex-shrink-0" />
                </div>
                <button
                  type="button"
                  onClick={clearClient}
                  className="text-xs text-primary-600 hover:text-primary-800 font-medium ml-2 flex-shrink-0"
                >
                  Changer
                </button>
              </div>
            ) : (
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
                <input
                  ref={clientInputRef}
                  type="text"
                  value={clientSearch}
                  onChange={(e) => {
                    setClientSearch(e.target.value);
                    setClientDropdownOpen(true);
                  }}
                  onFocus={() => setClientDropdownOpen(true)}
                  placeholder="Rechercher par nom, entreprise, email, telephone, adresse, ville..."
                  className="w-full pl-10 pr-4 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent transition-all"
                />
                {clientDropdownOpen && filteredClients.length > 0 && (
                  <div className="absolute z-20 left-0 right-0 top-full mt-1 bg-white border border-slate-200 rounded-xl shadow-lg max-h-60 overflow-y-auto">
                    {filteredClients.map(c => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => selectClient(c)}
                        className="w-full flex items-center gap-3 px-4 py-2.5 text-left hover:bg-slate-50 transition-colors border-b border-slate-100 last:border-0"
                      >
                        <div className="w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center flex-shrink-0 text-slate-600 font-semibold text-xs">
                          {c.name.charAt(0).toUpperCase()}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-medium text-slate-800 truncate">{c.name}</p>
                          <p className="text-xs text-slate-500 truncate">
                            {[c.company, c.email, c.phone, c.address, c.commune].filter(Boolean).join(' - ')}
                          </p>
                        </div>
                        <span className={`px-2 py-0.5 rounded-full text-xs font-medium flex-shrink-0 ${
                          c.status === 'active' ? 'bg-green-100 text-green-700' :
                          c.status === 'prospect' ? 'bg-amber-100 text-amber-700' :
                          'bg-red-100 text-red-700'
                        }`}>
                          {c.status === 'active' ? 'Actif' : c.status === 'prospect' ? 'Prospect' : 'Inactif'}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
                {clientDropdownOpen && clientSearch && filteredClients.length === 0 && (
                  <div className="absolute z-20 left-0 right-0 top-full mt-1 bg-white border border-slate-200 rounded-xl shadow-lg p-4 text-center">
                    <p className="text-sm text-slate-400">Aucun client trouve pour "{clientSearch}"</p>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Commercial */}
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">Commercial</label>
            {isCommercialRole && myCommercialId ? (
              <div className="flex items-center gap-3 px-4 py-2.5 border border-primary-200 bg-primary-50 rounded-xl">
                <div className="w-7 h-7 rounded-lg bg-primary-200 flex items-center justify-center text-primary-700 font-semibold text-xs flex-shrink-0">
                  {(commercials.find(c => c.id === myCommercialId)?.name ?? '?').charAt(0).toUpperCase()}
                </div>
                <div>
                  <p className="text-sm font-medium text-primary-800">
                    {commercials.find(c => c.id === myCommercialId)?.name ?? '...'}
                  </p>
                  {commercials.find(c => c.id === myCommercialId)?.zone && (
                    <p className="text-xs text-primary-600">{commercials.find(c => c.id === myCommercialId)?.zone}</p>
                  )}
                </div>
              </div>
            ) : (
              <>
                <select
                  value={commercialId}
                  onChange={(e) => setCommercialId(e.target.value)}
                  className="w-full px-4 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent bg-white"
                >
                  <option value="">Selectionner un commercial</option>
                  {commercials.map(c => (
                    <option key={c.id} value={c.id}>{c.name}{c.zone ? ` - ${c.zone}` : ''}</option>
                  ))}
                </select>
                {clientCommercialId && !commercialId && selectedClient && (
                  <p className="text-xs text-slate-400 mt-1">
                    Commercial attitre: {commercials.find(c => c.id === clientCommercialId)?.name ?? 'Non assigne'}
                  </p>
                )}
              </>
            )}
          </div>

          {/* Order items */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <label className="text-sm font-medium text-slate-700">Produits *</label>
              <button
                type="button"
                onClick={addItem}
                className="inline-flex items-center gap-1 text-xs font-medium text-primary-600 hover:text-primary-700 bg-primary-50 hover:bg-primary-100 px-3 py-1.5 rounded-lg transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                Ajouter
              </button>
            </div>

            {items.length === 0 ? (
              <div className="text-center py-6 bg-slate-50 rounded-xl border border-dashed border-slate-300">
                <p className="text-sm text-slate-400">Aucun produit ajoute</p>
                <button type="button" onClick={addItem} className="mt-2 text-primary-600 text-xs font-medium hover:text-primary-700">
                  Ajouter un produit
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                {items.map((item, idx) => (
                  <div key={idx} className="bg-slate-50 rounded-xl p-4 border border-slate-200">
                    <div className="grid grid-cols-12 gap-3 items-end">
                      <div className="col-span-12 sm:col-span-5">
                        <label className="block text-xs text-slate-500 mb-1">Produit</label>
                        <select
                          value={item.product_id}
                          onChange={(e) => updateItem(idx, 'product_id', e.target.value)}
                          className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 bg-white"
                        >
                          <option value="">Choisir</option>
                          {products.map(p => (
                            <option key={p.id} value={p.id}>
                              {p.name} ({p.volume}){p.bottles_per_pack ? ` — ${p.bottles_per_pack} btl/pack` : ''} — {(p.price ?? 0).toLocaleString('fr-FR')} FCFA
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="col-span-4 sm:col-span-2">
                        <label className="block text-xs text-slate-500 mb-1">Packs</label>
                        <input
                          type="number"
                          min={1}
                          value={item.quantity}
                          onChange={(e) => updateItem(idx, 'quantity', e.target.value)}
                          className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                        />
                        {item.bottles_per_pack && (
                          <p className="text-xs text-slate-400 mt-1">= {(item.quantity * item.bottles_per_pack).toLocaleString('fr-FR')} btl</p>
                        )}
                      </div>
                      <div className="col-span-4 sm:col-span-2">
                        <label className="block text-xs text-slate-500 mb-1">Prix unit.</label>
                        <input
                          type="number"
                          min={0}
                          step={0.01}
                          value={item.unit_price}
                          onChange={(e) => updateItem(idx, 'unit_price', e.target.value)}
                          className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                        />
                      </div>
                      <div className="col-span-3 sm:col-span-2">
                        <label className="block text-xs text-slate-500 mb-1">Sous-total</label>
                        <p className="py-2 text-sm font-medium text-slate-700">{item.subtotal.toLocaleString('fr-FR')}</p>
                      </div>
                      <div className="col-span-1 flex justify-center">
                        <button
                          type="button"
                          onClick={() => removeItem(idx)}
                          className="p-2 text-red-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Fermetures */}
          {items.length > 0 && (
            <div className="bg-amber-50 rounded-xl p-4 border border-amber-200">
              <div className="flex items-center justify-between mb-2">
                <label className="block text-sm font-medium text-amber-800">Fermetures</label>
                <span className="text-xs font-semibold text-amber-700 bg-amber-100 px-2 py-0.5 rounded-full">
                  {totalBottles.toLocaleString('fr-FR')} bouteilles
                </span>
              </div>
              <select
                value={fermetureId}
                onChange={(e) => setFermetureId(e.target.value)}
                className="w-full px-3 py-2.5 border border-amber-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-amber-400 bg-white"
              >
                <option value="">Aucune fermeture</option>
                {fermetures.map(f => (
                  <option key={f.id} value={f.id}>{f.name} ({f.volume})</option>
                ))}
              </select>
              {fermetureId && (
                <p className="text-xs text-amber-600 mt-1.5">
                  Quantite auto: {totalBottles.toLocaleString('fr-FR')} = 1 fermeture par bouteille
                </p>
              )}
            </div>
          )}

          {/* Bons de réduction assignés au client */}
          {items.length > 0 && selectedClient && availableCoupons.length > 0 && (
            <div className="bg-violet-50 rounded-xl p-4 border border-violet-200">
              <div className="flex items-center justify-between mb-2">
                <label className="block text-sm font-medium text-violet-800 flex items-center gap-1.5">
                  <Ticket className="w-4 h-4" />
                  Bon de réduction
                </label>
                {selectedCoupon && (
                  <span className="text-xs font-semibold text-violet-700 bg-violet-100 px-2 py-0.5 rounded-full">
                    -{discountAmount.toLocaleString('fr-FR')} FCFA
                  </span>
                )}
              </div>
              <select
                value={couponId}
                onChange={(e) => setCouponId(e.target.value)}
                className="w-full px-3 py-2.5 border border-violet-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-violet-400 bg-white"
              >
                <option value="">Aucun bon</option>
                {availableCoupons.map(c => (
                  <option key={c.id} value={c.id}>
                    {c.code} — -{c.percentage}% ({c.label}) · jusqu'au {new Date(c.valid_until).toLocaleDateString('fr-FR')}
                  </option>
                ))}
              </select>
              {selectedCoupon && (
                <p className="text-xs text-violet-700 mt-1.5 flex items-center gap-1">
                  <Percent className="w-3 h-3" />
                  Réduction de {selectedCoupon.percentage}% appliquée sur {total.toLocaleString('fr-FR')} FCFA
                </p>
              )}
            </div>
          )}

          {/* Total */}
          {items.length > 0 && (
            <div className="bg-primary-50 rounded-xl p-4 border border-primary-100 space-y-2">
              {selectedCoupon && discountAmount > 0 && (
                <div className="flex items-center justify-between text-sm">
                  <span className="text-slate-500">Sous-total</span>
                  <span className="text-slate-600 line-through">{total.toLocaleString('fr-FR')} FCFA</span>
                </div>
              )}
              {selectedCoupon && discountAmount > 0 && (
                <div className="flex items-center justify-between text-sm">
                  <span className="text-violet-700 flex items-center gap-1">
                    <Ticket className="w-3.5 h-3.5" />
                    Réduction ({selectedCoupon.code})
                  </span>
                  <span className="text-violet-700 font-medium">-{discountAmount.toLocaleString('fr-FR')} FCFA</span>
                </div>
              )}
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-primary-700">
                  {selectedCoupon ? 'Total à payer' : 'Total de la commande'}
                </span>
                <span className="text-lg font-bold text-primary-800">{finalTotal.toLocaleString('fr-FR')} FCFA</span>
              </div>
            </div>
          )}

          {/* Delivery date */}
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">Date de livraison prevue</label>
            <div className="relative">
              <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
              <input
                type="date"
                value={deliveryDate}
                onChange={(e) => setDeliveryDate(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent transition-all"
              />
            </div>
          </div>

          {/* Notes */}
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">Notes</label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Instructions de livraison..."
              rows={2}
              className="w-full px-4 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent resize-none"
            />
          </div>

          {error && <div className="bg-red-50 text-red-700 text-sm rounded-xl p-3 border border-red-100">{error}</div>}

          <div className="flex gap-3 pt-2">
            <button
              type="submit"
              disabled={saving}
              className="flex-1 bg-primary-600 hover:bg-primary-700 text-white font-medium py-2.5 rounded-xl transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              Creer la commande
            </button>
            <button
              type="button"
              onClick={() => onNavigate('orders')}
              className="px-6 py-2.5 border border-slate-200 text-slate-600 font-medium rounded-xl hover:bg-slate-50 transition-colors"
            >
              Annuler
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
