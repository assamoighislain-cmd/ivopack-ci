import React, { useState } from 'react';
import { CheckCircle2, MessageSquare, Pencil, Plus, Trash2, Truck } from 'lucide-react';
import { useErp } from '../context/ErpContext';
import { Livreur, Order } from '../types';
import { clampStr, formatDateFr, formatFcfa, formatNumber, ORDER_STATUS_META } from '../utils/format';
import {
  BTN_PRIMARY,
  BTN_SECONDARY,
  EmptyState,
  Field,
  INPUT_CLS,
  KpiRow,
  Modal,
  PageHeader,
} from '../components/UiPrimitives';

export function DeliveriesPage({ driverMode = false }: { driverMode?: boolean }) {
  const { orders, livreurs, clients, products, updateEntity, createEntity, notify } = useErp();
  const [selectedDriverId, setSelectedDriverId] = useState('all');

  const activeOrders = orders.filter((o) => {
    const isDeliveryStatus = driverMode
      ? ['confirmed', 'preparing', 'delivering', 'delivered'].includes(o.status)
      : ['confirmed', 'preparing', 'delivering'].includes(o.status);
    if (!isDeliveryStatus) return false;
    if (selectedDriverId !== 'all' && o.livreurId !== selectedDriverId) return false;
    return true;
  });

  const assignDriver = async (order: Order, livreurId: string) => {
    const liv = livreurs.find((l) => l.id === livreurId);
    try {
      await updateEntity('orders', order.id, {
        livreurId: liv?.id || '',
        livreurName: liv?.name || '',
      });
      notify(`Livreur ${liv?.name || 'retiré'} assigné à ${order.reference}.`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erreur assignation.', 'error');
    }
  };

  const advanceDelivery = async (order: Order, nextStatus: 'delivering' | 'delivered') => {
    try {
      await updateEntity('orders', order.id, { status: nextStatus });

      if (nextStatus === 'delivered') {
        for (const item of order.items) {
          if (!item.productId) continue;
          const prod = products.find((p) => p.id === item.productId);
          if (!prod) continue;
          const nextQty = Math.max(0, prod.stockQuantity - item.quantity);
          await updateEntity('products', prod.id, { stockQuantity: nextQty });
          await createEntity('stock_movements', {
            productId: prod.id,
            productName: `${prod.name} ${prod.volume || ''}`.trim(),
            type: 'exit',
            quantity: item.quantity,
            reason: `Livraison ${order.reference} — ${order.clientName}`,
            reference: order.deliverySlipRef || order.reference,
          });
        }
      }

      notify(
        nextStatus === 'delivering'
          ? `Départ tournée enregistré pour ${order.reference}.`
          : `Livraison ${order.reference} confirmée et stock mis à jour.`,
        'success'
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erreur mise à jour livraison.', 'error');
    }
  };

  return (
    <div>
      <PageHeader
        title={driverMode ? 'Mes livraisons' : 'Commandes à livrer'}
        subtitle={
          driverMode
            ? 'Feuille de route tournées et confirmation de livraison sur site'
            : `${activeOrders.length} commandes en préparation ou en cours de livraison`
        }
        actions={
          <select
            value={selectedDriverId}
            onChange={(e) => setSelectedDriverId(e.target.value)}
            className={`${INPUT_CLS} w-auto`}
          >
            <option value="all">Tous les livreurs</option>
            {livreurs.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name} ({l.zone})
              </option>
            ))}
          </select>
        }
      />

      <KpiRow
        items={[
          {
            label: 'Confirmées à préparer',
            value: String(orders.filter((o) => o.status === 'confirmed').length),
          },
          {
            label: 'En préparation magasin',
            value: String(orders.filter((o) => o.status === 'preparing').length),
            tone: 'warning',
          },
          {
            label: 'En cours de tournée',
            value: String(orders.filter((o) => o.status === 'delivering').length),
          },
          {
            label: 'Livrées',
            value: String(orders.filter((o) => o.status === 'delivered').length),
            tone: 'positive',
          },
        ]}
      />

      {activeOrders.length === 0 ? (
        <EmptyState
          title="Aucune livraison en attente"
          description="Les commandes confirmées, en préparation ou en tournée apparaîtront ici."
        />
      ) : (
        <div className="space-y-3">
          {activeOrders.map((order) => {
            const client = clients.find((c) => c.id === order.clientId);
            const st = ORDER_STATUS_META[order.status];
            return (
              <div
                key={order.id}
                className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span className="font-mono font-semibold text-slate-900">{order.reference}</span>
                    <span>·</span>
                    <span className={`font-semibold ${st.color}`}>{st.label}</span>
                    <span>·</span>
                    <span>Prévue le {formatDateFr(order.deliveryDate)}</span>
                  </div>
                  <p className="text-base font-semibold text-slate-900">{order.clientName}</p>
                  <p className="text-xs text-slate-600">
                    {client ? `${client.address || ''} · ${client.commune || 'Abidjan'} · ${client.phone || ''}` : order.notes || '—'}
                  </p>
                  <p className="text-xs text-slate-500">
                    {order.items.map((i) => `${formatNumber(i.quantity)} × ${i.productName}`).join(' · ')} —{' '}
                    <span className="font-mono font-medium text-slate-800">{formatFcfa(order.total)}</span>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  {!driverMode && (
                    <select
                      value={order.livreurId || ''}
                      onChange={(e) => void assignDriver(order, e.target.value)}
                      className={`${INPUT_CLS} w-44 text-xs`}
                    >
                      <option value="">Assigner livreur</option>
                      {livreurs.map((l) => (
                        <option key={l.id} value={l.id}>
                          {l.name}
                        </option>
                      ))}
                    </select>
                  )}

                  {client?.whatsapp && (
                    <a
                      href={`https://wa.me/${client.whatsapp.replace(/[^0-9]/g, '')}`}
                      target="_blank"
                      rel="noreferrer"
                      className={BTN_SECONDARY}
                    >
                      <MessageSquare className="w-4 h-4 text-emerald-700" />
                      Client
                    </a>
                  )}

                  {(order.status === 'confirmed' || order.status === 'preparing') && (
                    <button
                      type="button"
                      onClick={() => void advanceDelivery(order, 'delivering')}
                      className={BTN_SECONDARY}
                    >
                      <Truck className="w-4 h-4" />
                      Départ tournée
                    </button>
                  )}

                  {order.status !== 'delivered' && (
                    <button
                      type="button"
                      onClick={() => void advanceDelivery(order, 'delivered')}
                      className={BTN_PRIMARY}
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      Marquer livré
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function LivreursPage() {
  const { livreurs, orders, role, createEntity, updateEntity, deleteEntity, notify } = useErp();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Livreur | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    name: '',
    phone: '',
    whatsapp: '',
    vehicle: '',
    zone: 'Abidjan Nord',
    latitude: '5.35',
    longitude: '-4.01',
    active: true,
  });

  const openNew = () => {
    setEditing(null);
    setForm({
      name: '',
      phone: '',
      whatsapp: '',
      vehicle: '',
      zone: 'Abidjan Nord',
      latitude: '5.35',
      longitude: '-4.01',
      active: true,
    });
    setOpen(true);
  };

  const openEdit = (l: Livreur) => {
    setEditing(l);
    setForm({
      name: l.name,
      phone: l.phone || '',
      whatsapp: l.whatsapp || '',
      vehicle: l.vehicle || '',
      zone: l.zone,
      latitude: l.latitude !== undefined ? String(l.latitude) : '5.35',
      longitude: l.longitude !== undefined ? String(l.longitude) : '-4.01',
      active: l.active,
    });
    setOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        name: clampStr(form.name, 120),
        phone: clampStr(form.phone, 40),
        whatsapp: clampStr(form.whatsapp, 40),
        vehicle: clampStr(form.vehicle, 120),
        zone: clampStr(form.zone, 120),
        latitude: Number(form.latitude) || 5.35,
        longitude: Number(form.longitude) || -4.01,
        active: form.active,
      };
      if (editing) {
        await updateEntity('livreurs', editing.id, payload);
        notify('Livreur mis à jour.', 'success');
      } else {
        await createEntity('livreurs', payload);
        notify('Livreur ajouté.', 'success');
      }
      setOpen(false);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erreur lors de la sauvegarde.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Livreurs"
        subtitle={`${livreurs.length} chauffeurs-livreurs · ${livreurs.filter((l) => l.active).length} actifs`}
        actions={
          <button type="button" onClick={openNew} className={BTN_PRIMARY}>
            <Plus className="w-4 h-4" />
            Ajouter un livreur
          </button>
        }
      />

      {livreurs.length === 0 ? (
        <EmptyState
          title="Aucun livreur"
          description="Enregistrez vos chauffeurs-livreurs et leurs véhicules pour organiser les tournées."
          action={
            <button type="button" onClick={openNew} className={BTN_PRIMARY}>
              <Plus className="w-4 h-4" />
              Ajouter un livreur
            </button>
          }
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs font-medium text-slate-500">
                  <th className="px-5 py-3">Livreur</th>
                  <th className="px-5 py-3">Véhicule</th>
                  <th className="px-5 py-3">Zone</th>
                  <th className="px-5 py-3">Contact</th>
                  <th className="px-5 py-3 text-right">Livraisons effectuées</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {livreurs.map((l) => {
                  const deliveredCount = orders.filter((o) => o.livreurId === l.id && o.status === 'delivered').length;
                  return (
                    <tr key={l.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3.5">
                        <p className="font-medium text-slate-900">{l.name}</p>
                        <p className="text-xs text-slate-500">{l.active ? 'En service' : 'Indisponible'}</p>
                      </td>
                      <td className="px-5 py-3.5 text-slate-700">{l.vehicle || '—'}</td>
                      <td className="px-5 py-3.5 text-slate-700">{l.zone}</td>
                      <td className="px-5 py-3.5 font-mono text-xs text-slate-800">{l.phone || '—'}</td>
                      <td className="px-5 py-3.5 text-right font-mono tabular-nums text-slate-900">{deliveredCount}</td>
                      <td className="px-5 py-3.5">
                        <div className="flex items-center justify-end gap-2">
                          {l.whatsapp && (
                            <a
                              href={`https://wa.me/${l.whatsapp.replace(/[^0-9]/g, '')}`}
                              target="_blank"
                              rel="noreferrer"
                              className="p-1.5 text-emerald-700 hover:bg-emerald-50 rounded-md"
                              title="WhatsApp"
                            >
                              <MessageSquare className="w-4 h-4" />
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => openEdit(l)}
                            className="p-1.5 text-slate-600 hover:bg-slate-100 rounded-md cursor-pointer"
                            title="Modifier"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          {role === 'admin' && (
                            <button
                              type="button"
                              onClick={() =>
                                void deleteEntity('livreurs', l.id).then(() => notify('Livreur supprimé.', 'info'))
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

      <Modal open={open} onClose={() => setOpen(false)} title={editing ? 'Modifier le livreur' : 'Nouveau livreur'} maxWidth="max-w-lg">
        <form onSubmit={handleSubmit} className="space-y-4">
          <Field label="Nom complet" required>
            <input type="text" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className={INPUT_CLS} />
          </Field>
          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="Téléphone">
              <input type="text" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className={INPUT_CLS} />
            </Field>
            <Field label="WhatsApp">
              <input type="text" value={form.whatsapp} onChange={(e) => setForm({ ...form, whatsapp: e.target.value })} className={INPUT_CLS} />
            </Field>
          </div>
          <Field label="Véhicule attribué">
            <input type="text" value={form.vehicle} onChange={(e) => setForm({ ...form, vehicle: e.target.value })} className={INPUT_CLS} placeholder="Camion Kia Bongo — AA 4521 CI" />
          </Field>
          <Field label="Zone de livraison" required>
            <input type="text" required value={form.zone} onChange={(e) => setForm({ ...form, zone: e.target.value })} className={INPUT_CLS} />
          </Field>
          <label className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
            <input type="checkbox" checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} />
            Livreur actif
          </label>
          <div className="flex justify-end gap-2.5 pt-2">
            <button type="button" onClick={() => setOpen(false)} className={BTN_SECONDARY}>Annuler</button>
            <button type="submit" disabled={saving} className={BTN_PRIMARY}>{saving ? 'Enregistrement...' : 'Enregistrer'}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
