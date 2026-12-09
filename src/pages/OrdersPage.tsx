import React, { useMemo, useState } from 'react';
import { Calendar, Download, FileText, Plus, Printer, RotateCcw, Search, Trash2 } from 'lucide-react';
import { useErp } from '../context/ErpContext';
import { Order, OrderLineItem, OrderStatus } from '../types';
import {
  clampStr,
  downloadCsv,
  formatDateFr,
  formatFcfa,
  formatNumber,
  ORDER_STATUS_META,
  parseEntityDate,
  todayIso,
  toLocalDateIso,
} from '../utils/format';
import {
  BTN_PRIMARY,
  BTN_SECONDARY,
  EmptyState,
  Field,
  INPUT_CLS,
  Modal,
  PageHeader,
} from '../components/UiPrimitives';

export function OrdersPage() {
  const {
    orders,
    clients,
    commercials,
    livreurs,
    products,
    discountCoupons,
    settings,
    role,
    createEntity,
    updateEntity,
    deleteEntity,
    notify,
  } = useErp();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | OrderStatus>('all');
  const [clientFilter, setClientFilter] = useState<string>('all');
  const [commercialFilter, setCommercialFilter] = useState<string>('all');
  const [livreurFilter, setLivreurFilter] = useState<string>('all');
  const [fneFilter, setFneFilter] = useState<'all' | 'certified' | 'pending'>('all');
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');

  const [createOpen, setCreateOpen] = useState(false);
  const [slipOrder, setSlipOrder] = useState<Order | null>(null);
  const [saving, setSaving] = useState(false);

  const [clientId, setClientId] = useState('');
  const [commercialId, setCommercialId] = useState('');
  const [livreurId, setLivreurId] = useState('');
  const [deliveryDate, setDeliveryDate] = useState(todayIso());
  const [couponCode, setCouponCode] = useState('');
  const [notes, setNotes] = useState('');
  const [lines, setLines] = useState<{ productId: string; quantity: number }[]>([{ productId: '', quantity: 1000 }]);

  const sellableProducts = useMemo(
    () => products.filter((p) => p.category === 'produit_fini' || p.price > 0),
    [products]
  );

  const hasActiveFilters = Boolean(
    search.trim() ||
      statusFilter !== 'all' ||
      clientFilter !== 'all' ||
      commercialFilter !== 'all' ||
      livreurFilter !== 'all' ||
      fneFilter !== 'all' ||
      startDate ||
      endDate
  );

  const resetFilters = () => {
    setSearch('');
    setStatusFilter('all');
    setClientFilter('all');
    setCommercialFilter('all');
    setLivreurFilter('all');
    setFneFilter('all');
    setStartDate('');
    setEndDate('');
  };

  const applyQuickPeriod = (mode: 'all' | 'current_month' | 'last_month' | 'last_7_days') => {
    const now = new Date();
    const y = now.getFullYear();
    const m = now.getMonth();
    if (mode === 'all') {
      setStartDate('');
      setEndDate('');
    } else if (mode === 'current_month') {
      setStartDate(toLocalDateIso(new Date(y, m, 1)));
      setEndDate(toLocalDateIso(new Date(y, m + 1, 0)));
    } else if (mode === 'last_month') {
      setStartDate(toLocalDateIso(new Date(y, m - 1, 1)));
      setEndDate(toLocalDateIso(new Date(y, m, 0)));
    } else if (mode === 'last_7_days') {
      const start = new Date(now);
      start.setDate(start.getDate() - 6);
      setStartDate(toLocalDateIso(start));
      setEndDate(toLocalDateIso(now));
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const startBound = startDate ? parseEntityDate(startDate) : null;
    if (startBound) startBound.setHours(0, 0, 0, 0);
    const endBound = endDate ? parseEntityDate(endDate) : null;
    if (endBound) endBound.setHours(23, 59, 59, 999);

    return orders.filter((o) => {
      if (statusFilter !== 'all' && o.status !== statusFilter) return false;
      if (clientFilter !== 'all' && o.clientId !== clientFilter) return false;
      if (commercialFilter === '__direct__') {
        if (o.commercialId) return false;
      } else if (commercialFilter !== 'all' && o.commercialId !== commercialFilter) {
        return false;
      }
      if (livreurFilter === '__unassigned__') {
        if (o.livreurId) return false;
      } else if (livreurFilter !== 'all' && o.livreurId !== livreurFilter) {
        return false;
      }
      if (fneFilter === 'certified' && !o.fneCertified) return false;
      if (fneFilter === 'pending' && o.fneCertified) return false;

      if (startBound || endBound) {
        const orderDate = parseEntityDate(o.createdAt) || parseEntityDate(o.deliveryDate);
        if (!orderDate) return false;
        if (startBound && orderDate < startBound) return false;
        if (endBound && orderDate > endBound) return false;
      }

      if (!q) return true;
      const itemsMatch = o.items.some((it) =>
        `${it.productName} ${it.volume || ''}`.toLowerCase().includes(q)
      );
      return (
        o.reference.toLowerCase().includes(q) ||
        o.clientName.toLowerCase().includes(q) ||
        (o.commercialName || '').toLowerCase().includes(q) ||
        (o.livreurName || '').toLowerCase().includes(q) ||
        itemsMatch
      );
    });
  }, [
    orders,
    search,
    statusFilter,
    clientFilter,
    commercialFilter,
    livreurFilter,
    fneFilter,
    startDate,
    endDate,
  ]);

  const filteredDeliveredRevenue = useMemo(
    () => filtered.filter((o) => o.status === 'delivered').reduce((s, o) => s + o.total, 0),
    [filtered]
  );

  const exportFilteredCsv = () => {
    downloadCsv(
      'ivopack-commandes.csv',
      ['Référence', 'Date', 'Client', 'Commercial', 'Livreur', 'Livraison prévue', 'Statut', 'FNE', 'Total TTC FCFA'],
      filtered.map((o) => [
        o.reference,
        formatDateFr(o.createdAt),
        o.clientName,
        o.commercialName || 'Vente directe',
        o.livreurName || 'Non assigné',
        formatDateFr(o.deliveryDate),
        ORDER_STATUS_META[o.status].label,
        o.fneCertified ? 'Certifiée' : 'En attente',
        o.total,
      ])
    );
  };

  const computedItems: OrderLineItem[] = lines
    .map((line) => {
      const prod = products.find((p) => p.id === line.productId);
      if (!prod || line.quantity <= 0) return null;
      return {
        productId: prod.id,
        productName: prod.name,
        volume: prod.volume || '',
        quantity: line.quantity,
        unitPrice: prod.price,
        lineTotal: line.quantity * prod.price,
      };
    })
    .filter(Boolean) as OrderLineItem[];

  const subtotal = computedItems.reduce((s, item) => s + item.lineTotal, 0);
  const matchedCoupon = discountCoupons.find(
    (c) => c.active && c.code.toUpperCase() === couponCode.trim().toUpperCase() && c.usedCount < c.maxUses
  );
  const discountPercent = matchedCoupon?.percentage || 0;
  const discountAmount = Math.round((subtotal * discountPercent) / 100);
  const total = Math.max(0, subtotal - discountAmount);

  const openCreateModal = () => {
    setClientId(clients[0]?.id || '');
    setCommercialId(commercials[0]?.id || '');
    setLivreurId(livreurs[0]?.id || '');
    setDeliveryDate(todayIso());
    setCouponCode('');
    setNotes('');
    setLines([{ productId: sellableProducts[0]?.id || '', quantity: 5000 }]);
    setCreateOpen(true);
  };

  const handleCreateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    const client = clients.find((c) => c.id === clientId);
    if (!client || computedItems.length === 0) {
      notify('Sélectionnez un client et au moins un article valide.', 'info');
      return;
    }
    setSaving(true);
    try {
      const comm = commercials.find((c) => c.id === commercialId);
      const liv = livreurs.find((l) => l.id === livreurId);
      const seq = String(orders.length + 1).padStart(3, '0');
      const reference = `CMD-${new Date().getFullYear()}-${seq}`;

      await createEntity('orders', {
        reference,
        clientId: client.id,
        clientName: clampStr(client.name, 140),
        commercialId: comm?.id || '',
        commercialName: comm?.name || '',
        livreurId: liv?.id || '',
        livreurName: liv?.name || '',
        status: 'confirmed',
        items: computedItems.slice(0, 30),
        subtotal,
        discountCode: matchedCoupon?.code || '',
        discountPercent,
        discountAmount,
        total,
        deliveryDate,
        notes: clampStr(notes, 600),
        fneCertified: false,
        deliverySlipRef: `BL-${new Date().getFullYear()}-${seq}`,
      });

      if (matchedCoupon) {
        await updateEntity('discount_coupons', matchedCoupon.id, {
          usedCount: matchedCoupon.usedCount + 1,
        });
      }

      notify(`Commande ${reference} créée (${formatFcfa(total)}).`, 'success');
      setCreateOpen(false);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erreur lors de la création.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (order: Order, nextStatus: OrderStatus) => {
    try {
      await updateEntity('orders', order.id, { status: nextStatus });
      notify(`Commande ${order.reference} passée en statut « ${ORDER_STATUS_META[nextStatus].label} ».`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Transition non autorisée.', 'error');
    }
  };

  return (
    <div>
      <PageHeader
        title="Commandes"
        subtitle={`${orders.length} commandes · CA livré ${formatFcfa(orders.filter((o) => o.status === 'delivered').reduce((s, o) => s + o.total, 0))}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={exportFilteredCsv} className={BTN_SECONDARY}>
              <Download className="w-4 h-4" />
              Exporter CSV
            </button>
            <button type="button" onClick={openCreateModal} className={BTN_PRIMARY}>
              <Plus className="w-4 h-4" />
              Nouvelle commande
            </button>
          </div>
        }
      />

      <section className="bg-white border border-slate-200 rounded-xl p-4 mb-5 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Rechercher par référence, client, commercial, livreur ou produit..."
              className={`${INPUT_CLS} pl-9`}
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => applyQuickPeriod('current_month')}
              className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-slate-100 text-slate-700 hover:bg-slate-200 cursor-pointer"
            >
              Ce mois
            </button>
            <button
              type="button"
              onClick={() => applyQuickPeriod('last_month')}
              className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-slate-100 text-slate-700 hover:bg-slate-200 cursor-pointer"
            >
              Mois dernier
            </button>
            <button
              type="button"
              onClick={() => applyQuickPeriod('last_7_days')}
              className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-slate-100 text-slate-700 hover:bg-slate-200 cursor-pointer"
            >
              7 derniers jours
            </button>
            <div className="flex items-center gap-1.5 text-xs text-slate-500">
              <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <label htmlFor="orders-start-date" className="font-medium">
                Du
              </label>
              <input
                id="orders-start-date"
                type="date"
                value={startDate}
                max={endDate || undefined}
                onChange={(e) => setStartDate(e.target.value)}
                className="rounded-lg border border-slate-200 px-2 py-1 text-xs text-slate-900 focus:outline-none focus:border-sky-500"
              />
            </div>
            <div className="flex items-center gap-1.5 text-xs text-slate-500">
              <label htmlFor="orders-end-date" className="font-medium">
                Au
              </label>
              <input
                id="orders-end-date"
                type="date"
                value={endDate}
                min={startDate || undefined}
                onChange={(e) => setEndDate(e.target.value)}
                className="rounded-lg border border-slate-200 px-2 py-1 text-xs text-slate-900 focus:outline-none focus:border-sky-500"
              />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | OrderStatus)}
            className={`${INPUT_CLS} text-xs py-2`}
            aria-label="Filtrer par statut"
          >
            <option value="all">Tous les statuts</option>
            {Object.entries(ORDER_STATUS_META).map(([key, meta]) => (
              <option key={key} value={key}>
                {meta.label}
              </option>
            ))}
          </select>

          <select
            value={clientFilter}
            onChange={(e) => setClientFilter(e.target.value)}
            className={`${INPUT_CLS} text-xs py-2`}
            aria-label="Filtrer par client"
          >
            <option value="all">Tous les clients</option>
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <select
            value={commercialFilter}
            onChange={(e) => setCommercialFilter(e.target.value)}
            className={`${INPUT_CLS} text-xs py-2`}
            aria-label="Filtrer par commercial"
          >
            <option value="all">Tous les commerciaux</option>
            <option value="__direct__">Vente directe</option>
            {commercials.map((cm) => (
              <option key={cm.id} value={cm.id}>
                {cm.name}
              </option>
            ))}
          </select>

          <select
            value={livreurFilter}
            onChange={(e) => setLivreurFilter(e.target.value)}
            className={`${INPUT_CLS} text-xs py-2`}
            aria-label="Filtrer par livreur"
          >
            <option value="all">Tous les livreurs</option>
            <option value="__unassigned__">Non assigné</option>
            {livreurs.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>

          <select
            value={fneFilter}
            onChange={(e) => setFneFilter(e.target.value as 'all' | 'certified' | 'pending')}
            className={`${INPUT_CLS} text-xs py-2`}
            aria-label="Filtrer par certification FNE"
          >
            <option value="all">Toutes factures FNE</option>
            <option value="certified">FNE certifiée</option>
            <option value="pending">FNE en attente</option>
          </select>
        </div>

        <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
          <span>
            <strong className="text-slate-900 font-semibold">{filtered.length}</strong> commande(s) affichée(s)
            {hasActiveFilters ? ` sur ${orders.length}` : ''} · CA livré :{' '}
            <strong className="font-mono text-slate-900 tabular-nums">{formatFcfa(filteredDeliveredRevenue)}</strong>
          </span>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1 font-medium text-sky-700 hover:text-sky-800 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Réinitialiser les filtres
            </button>
          )}
        </div>
      </section>

      {filtered.length === 0 ? (
        <EmptyState
          title={hasActiveFilters ? 'Aucune commande ne correspond aux filtres' : 'Aucune commande'}
          description={
            hasActiveFilters
              ? 'Modifiez ou réinitialisez vos critères de recherche pour afficher les commandes.'
              : 'Créez une nouvelle commande client avec calcul automatique FCFA et bon de livraison.'
          }
          action={
            hasActiveFilters ? (
              <button type="button" onClick={resetFilters} className={BTN_SECONDARY}>
                <RotateCcw className="w-4 h-4" />
                Réinitialiser les filtres
              </button>
            ) : (
              <button type="button" onClick={openCreateModal} className={BTN_PRIMARY}>
                <Plus className="w-4 h-4" />
                Nouvelle commande
              </button>
            )
          }
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs font-medium text-slate-500">
                  <th className="px-5 py-3">Référence</th>
                  <th className="px-5 py-3">Client</th>
                  <th className="px-5 py-3">Articles</th>
                  <th className="px-5 py-3">Livreur / Date</th>
                  <th className="px-5 py-3">Statut</th>
                  <th className="px-5 py-3 text-right">Total TTC</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((o) => {
                  const locked = role !== 'admin' && (o.status === 'delivered' || o.status === 'cancelled');
                  return (
                    <tr key={o.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3.5">
                        <p className="font-mono text-xs font-semibold text-slate-900">{o.reference}</p>
                        <p className="text-xs text-slate-500">
                          {o.fneCertified ? 'FNE certifiée' : 'FNE en attente'}
                        </p>
                      </td>
                      <td className="px-5 py-3.5">
                        <p className="font-medium text-slate-900">{o.clientName}</p>
                        <p className="text-xs text-slate-500">{o.commercialName || 'Vente directe'}</p>
                      </td>
                      <td className="px-5 py-3.5 text-xs text-slate-600">
                        {o.items.map((it, idx) => (
                          <div key={idx}>
                            {formatNumber(it.quantity)} × {it.productName} {it.volume || ''}
                          </div>
                        ))}
                      </td>
                      <td className="px-5 py-3.5">
                        <p className="text-slate-800">{o.livreurName || 'Non assigné'}</p>
                        <p className="text-xs text-slate-500 tabular-nums">{formatDateFr(o.deliveryDate)}</p>
                      </td>
                      <td className="px-5 py-3.5">
                        <select
                          value={o.status}
                          disabled={locked}
                          onChange={(e) => void handleStatusChange(o, e.target.value as OrderStatus)}
                          className={`text-xs font-medium bg-transparent border border-slate-200 rounded-md px-2 py-1 ${ORDER_STATUS_META[o.status].color}`}
                        >
                          {Object.entries(ORDER_STATUS_META).map(([k, m]) => (
                            <option key={k} value={k}>
                              {m.label}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-5 py-3.5 text-right font-mono font-semibold text-slate-900 tabular-nums">
                        {formatFcfa(o.total)}
                        {o.discountCode && (
                          <p className="text-[11px] font-normal text-emerald-700">
                            Code {o.discountCode} (-{o.discountPercent}%)
                          </p>
                        )}
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setSlipOrder(o)}
                            className="p-1.5 text-slate-600 hover:text-sky-700 hover:bg-sky-50 rounded-md cursor-pointer"
                            title="Bon de livraison"
                          >
                            <FileText className="w-4 h-4" />
                          </button>
                          {role === 'admin' && (
                            <button
                              type="button"
                              onClick={() =>
                                void deleteEntity('orders', o.id).then(() => notify(`Commande ${o.reference} supprimée.`, 'info'))
                              }
                              className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-md cursor-pointer"
                              title="Supprimer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Créer une commande" maxWidth="max-w-3xl">
        <form onSubmit={handleCreateOrder} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="Client" required>
              <select required value={clientId} onChange={(e) => setClientId(e.target.value)} className={INPUT_CLS}>
                <option value="">Sélectionner un client</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.commune || 'Abidjan'})
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Date de livraison prévue">
              <input
                type="date"
                value={deliveryDate}
                onChange={(e) => setDeliveryDate(e.target.value)}
                className={INPUT_CLS}
              />
            </Field>
            <Field label="Commercial">
              <select value={commercialId} onChange={(e) => setCommercialId(e.target.value)} className={INPUT_CLS}>
                <option value="">Vente directe</option>
                {commercials.map((cm) => (
                  <option key={cm.id} value={cm.id}>
                    {cm.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Livreur assigné">
              <select value={livreurId} onChange={(e) => setLivreurId(e.target.value)} className={INPUT_CLS}>
                <option value="">À assigner</option>
                {livreurs.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name} ({l.zone})
                  </option>
                ))}
              </select>
            </Field>
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-medium text-slate-700">Lignes de commande</span>
              <button
                type="button"
                onClick={() => setLines([...lines, { productId: sellableProducts[0]?.id || '', quantity: 1000 }])}
                className="text-xs font-medium text-sky-700 hover:underline cursor-pointer"
              >
                + Ajouter une ligne
              </button>
            </div>
            <div className="space-y-2">
              {lines.map((line, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                  <select
                    value={line.productId}
                    onChange={(e) => {
                      const next = [...lines];
                      next[idx].productId = e.target.value;
                      setLines(next);
                    }}
                    className={`${INPUT_CLS} col-span-7`}
                  >
                    <option value="">Choisir un produit</option>
                    {sellableProducts.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} {p.volume || ''} — {formatFcfa(p.price)}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min={1}
                    value={line.quantity}
                    onChange={(e) => {
                      const next = [...lines];
                      next[idx].quantity = Math.max(1, Number(e.target.value) || 0);
                      setLines(next);
                    }}
                    className={`${INPUT_CLS} col-span-3 font-mono`}
                  />
                  <div className="col-span-2 text-right">
                    {lines.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setLines(lines.filter((_, i) => i !== idx))}
                        className="text-xs text-rose-600 hover:underline cursor-pointer"
                      >
                        Retirer
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="Code bon de réduction (optionnel)">
              <input
                type="text"
                value={couponCode}
                onChange={(e) => setCouponCode(e.target.value)}
                className={`${INPUT_CLS} font-mono uppercase`}
                placeholder="Ex. IVOPACK10"
              />
            </Field>
            <Field label="Notes livraison">
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className={INPUT_CLS}
                placeholder="Instructions de déchargement..."
              />
            </Field>
          </div>

          <div className="border-t border-slate-200 pt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="text-sm space-y-0.5">
              <p className="text-slate-600">
                Sous-total : <span className="font-mono font-medium text-slate-900">{formatFcfa(subtotal)}</span>
              </p>
              {discountAmount > 0 && (
                <p className="text-emerald-700">
                  Remise ({matchedCoupon?.code} -{discountPercent}%) :{' '}
                  <span className="font-mono font-medium">-{formatFcfa(discountAmount)}</span>
                </p>
              )}
              <p className="text-base font-semibold text-slate-900">
                Total net : <span className="font-mono text-sky-700">{formatFcfa(total)}</span>
              </p>
            </div>
            <div className="flex gap-2.5">
              <button type="button" onClick={() => setCreateOpen(false)} className={BTN_SECONDARY}>
                Annuler
              </button>
              <button type="submit" disabled={saving} className={BTN_PRIMARY}>
                {saving ? 'Validation...' : 'Valider la commande'}
              </button>
            </div>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(slipOrder)}
        onClose={() => setSlipOrder(null)}
        title={`Bon de livraison · ${slipOrder?.deliverySlipRef || slipOrder?.reference || ''}`}
      >
        {slipOrder && (
          <div className="space-y-5">
            <div className="flex items-start justify-between border-b border-slate-200 pb-4">
              <div>
                <p className="font-display text-lg font-bold text-slate-900">
                  {settings?.companyName || 'IVOPACK CI'}
                </p>
                <p className="text-xs text-slate-500">
                  {settings?.address || "Zone Industrielle de Yopougon, Abidjan, Côte d'Ivoire"}
                </p>
                <p className="text-xs text-slate-500">{settings?.phone || '+225 27 23 46 12 00'}</p>
              </div>
              <div className="text-right text-xs text-slate-600">
                <p className="font-mono font-semibold text-slate-900">{slipOrder.deliverySlipRef || slipOrder.reference}</p>
                <p>Commande : {slipOrder.reference}</p>
                <p>Date : {formatDateFr(slipOrder.deliveryDate)}</p>
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-4 text-sm">
              <div>
                <p className="text-xs text-slate-500">Destinataire</p>
                <p className="font-semibold text-slate-900">{slipOrder.clientName}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Chauffeur / Livreur</p>
                <p className="font-medium text-slate-900">{slipOrder.livreurName || 'Non assigné'}</p>
              </div>
            </div>

            <table className="w-full text-sm border border-slate-200 rounded-lg overflow-hidden">
              <thead>
                <tr className="bg-slate-50 text-left text-xs text-slate-500 border-b border-slate-200">
                  <th className="px-4 py-2.5">Désignation</th>
                  <th className="px-4 py-2.5 text-right">Quantité</th>
                  <th className="px-4 py-2.5 text-right">Prix unitaire</th>
                  <th className="px-4 py-2.5 text-right">Montant</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {slipOrder.items.map((it, idx) => (
                  <tr key={idx}>
                    <td className="px-4 py-2.5 text-slate-900">
                      {it.productName} {it.volume || ''}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums">{formatNumber(it.quantity)}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums">{formatFcfa(it.unitPrice)}</td>
                    <td className="px-4 py-2.5 text-right font-mono font-medium tabular-nums">
                      {formatFcfa(it.lineTotal)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="flex items-center justify-between pt-2">
              <p className="text-xs text-slate-500">Signature & cachet réceptionnaire : _____________________</p>
              <p className="font-mono text-base font-bold text-slate-900">{formatFcfa(slipOrder.total)}</p>
            </div>

            <div className="no-print flex justify-end gap-2.5 pt-3 border-t border-slate-200">
              <button type="button" onClick={() => setSlipOrder(null)} className={BTN_SECONDARY}>
                Fermer
              </button>
              <button type="button" onClick={() => window.print()} className={BTN_PRIMARY}>
                <Printer className="w-4 h-4" />
                Imprimer le bon
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
