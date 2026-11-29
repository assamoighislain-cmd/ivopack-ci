import { useEffect, useState, useRef } from 'react';
import { supabase } from '../lib/supabase';
import type { Client, ClientInsert, Commercial } from '../lib/types';
import { useAuth } from '../hooks/useAuth';
import { ArrowLeft, MapPin, Save, Loader2, MessageCircle, Search, Camera, X } from 'lucide-react';

interface Props {
  editId?: string;
  onNavigate: (page: string, data?: Record<string, string>) => void;
}

export default function ClientForm({ editId, onNavigate }: Props) {
  const { user, role, myCommercialId } = useAuth();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [gettingGps, setGettingGps] = useState(false);
  const [geocoding, setGeocoding] = useState(false);
  const [commercials, setCommercials] = useState<Commercial[]>([]);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);

  const [form, setForm] = useState<ClientInsert>({
    name: '',
    email: '',
    phone: '',
    company: '',
    address: '',
    commune: '',
    country: 'Cote d\'Ivoire',
    latitude: null,
    longitude: null,
    products_sold: '',
    whatsapp: '225',
    notes: '',
    status: 'prospect',
    commercial_id: null,
    photo_url: null,
  });

  useEffect(() => {
    supabase.from('commercials').select('*').order('name').then(({ data }) => {
      if (data) setCommercials(data as Commercial[]);
    });

    if (editId) {
      supabase
        .from('clients')
        .select('*')
        .eq('id', editId)
        .single()
        .then(({ data, error }) => {
          if (error || !data) {
            setError('Client non trouve');
            return;
          }
          const c = data as Client;
          setForm({
            name: c.name,
            email: c.email ?? '',
            phone: c.phone ?? '',
            company: c.company ?? '',
            address: c.address ?? '',
            commune: c.commune ?? '',
            country: c.country,
            latitude: c.latitude,
            longitude: c.longitude,
            products_sold: c.products_sold ?? '',
            whatsapp: c.whatsapp ?? '',
            notes: c.notes ?? '',
            status: c.status,
            commercial_id: c.commercial_id,
            photo_url: c.photo_url ?? null,
          });
          if (c.photo_url) setPhotoPreview(c.photo_url);
        });
    } else if (role === 'commercial' && myCommercialId) {
      // Auto-assign the logged-in commercial when creating a new client
      setForm(prev => ({ ...prev, commercial_id: myCommercialId }));
    }
  }, [editId, role, myCommercialId]);

  const update = (field: keyof ClientInsert, value: string | number | null) => {
    setForm(prev => ({ ...prev, [field]: value }));
  };

  const getGps = () => {
    if (!navigator.geolocation) {
      setError('Geolocalisation non supportee par votre navigateur');
      return;
    }
    setGettingGps(true);
    setError(null);

    const onSuccess = (pos: GeolocationPosition) => {
      update('latitude', pos.coords.latitude);
      update('longitude', pos.coords.longitude);
      setGettingGps(false);
    };

    const onHighAccuracyError = () => {
      // Fallback: retry with low accuracy (cell tower / wifi based, much faster)
      navigator.geolocation.getCurrentPosition(
        onSuccess,
        (err) => {
          setError('Impossible d\'obtenir la position GPS: ' + err.message);
          setGettingGps(false);
        },
        { enableHighAccuracy: false, timeout: 20000, maximumAge: 300000 }
      );
    };

    navigator.geolocation.getCurrentPosition(
      onSuccess,
      onHighAccuracyError,
      { enableHighAccuracy: true, timeout: 30000, maximumAge: 60000 }
    );
  };

  const geocodeAddress = async () => {
    const parts = [form.address, form.commune, form.country].filter(Boolean).join(', ');
    if (!parts.trim()) {
      setError('Renseignez au moins une adresse ou une ville pour la localisation');
      return;
    }
    setGeocoding(true);
    setError(null);
    try {
      const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(parts)}&format=json&limit=1`;
      const res = await fetch(url, {
        headers: { 'Accept-Language': 'fr', 'User-Agent': 'CRM-App/1.0' },
      });
      const data = await res.json();
      if (data.length === 0) {
        setError('Adresse introuvable. Essayez avec plus de details.');
      } else {
        update('latitude', parseFloat(data[0].lat));
        update('longitude', parseFloat(data[0].lon));
      }
    } catch {
      setError('Erreur lors de la localisation de l\'adresse');
    } finally {
      setGeocoding(false);
    }
  };

  const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoFile(file);
    setPhotoPreview(URL.createObjectURL(file));
  };

  const removePhoto = () => {
    setPhotoFile(null);
    setPhotoPreview(null);
    setForm(prev => ({ ...prev, photo_url: null }));
    if (photoInputRef.current) photoInputRef.current.value = '';
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;

    setSaving(true);
    setError(null);

    let photoUrl = form.photo_url ?? null;
    if (photoFile) {
      const ext = photoFile.name.split('.').pop() ?? 'jpg';
      const clientId = editId ?? crypto.randomUUID();
      const filename = `${user.id}/${clientId}.${ext}`;
      const { error: uploadErr } = await supabase.storage
        .from('client-photos')
        .upload(filename, photoFile, { upsert: true, contentType: photoFile.type });
      if (!uploadErr) {
        const { data: urlData } = supabase.storage.from('client-photos').getPublicUrl(filename);
        photoUrl = urlData.publicUrl;
      }
    }

    const payload = {
      ...form,
      email: form.email || null,
      phone: form.phone || null,
      company: form.company || null,
      address: form.address || null,
      commune: form.commune || null,
      products_sold: form.products_sold || null,
      whatsapp: form.whatsapp || null,
      notes: form.notes || null,
      commercial_id: form.commercial_id || null,
      latitude: form.latitude,
      longitude: form.longitude,
      photo_url: photoUrl,
      updated_at: new Date().toISOString(),
    };

    let result;
    if (editId) {
      result = await supabase.from('clients').update(payload).eq('id', editId);
    } else {
      result = await supabase.from('clients').insert({ ...payload, user_id: user.id });
    }

    if (result.error) {
      setError(result.error.message);
      setSaving(false);
      return;
    }

    onNavigate('clients');
  };

  const isCommercialRole = role === 'commercial';

  return (
    <div className="max-w-2xl mx-auto animate-fade-in">
      <button
        onClick={() => onNavigate('clients')}
        className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-700 mb-4 transition-colors"
      >
        <ArrowLeft className="w-4 h-4" />
        Retour aux clients
      </button>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-8">
        <h1 className="text-xl font-bold text-slate-800 mb-6">
          {editId ? 'Modifier le client' : 'Nouveau client'}
        </h1>

        <form onSubmit={handleSubmit} className="space-y-5">

          {/* Photo */}
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">Photo du client</label>
            <div className="flex items-center gap-4">
              <div
                onClick={() => photoInputRef.current?.click()}
                className="w-20 h-20 rounded-2xl border-2 border-dashed border-slate-200 hover:border-primary-400 flex items-center justify-center cursor-pointer overflow-hidden bg-slate-50 transition-colors flex-shrink-0 relative group"
              >
                {photoPreview ? (
                  <>
                    <img src={photoPreview} alt="Photo client" className="w-full h-full object-cover" />
                    <div className="absolute inset-0 bg-black/30 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                      <Camera className="w-5 h-5 text-white" />
                    </div>
                  </>
                ) : (
                  <Camera className="w-7 h-7 text-slate-300" />
                )}
              </div>
              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => photoInputRef.current?.click()}
                  className="text-sm font-medium text-primary-600 hover:text-primary-700 transition-colors"
                >
                  {photoPreview ? 'Changer la photo' : 'Ajouter une photo'}
                </button>
                {photoPreview && (
                  <button
                    type="button"
                    onClick={removePhoto}
                    className="flex items-center gap-1 text-xs text-red-500 hover:text-red-700 transition-colors"
                  >
                    <X className="w-3.5 h-3.5" /> Supprimer la photo
                  </button>
                )}
                <p className="text-xs text-slate-400">JPG, PNG ou WebP · 5 Mo max</p>
              </div>
              <input
                ref={photoInputRef}
                type="file"
                accept="image/jpeg,image/jpg,image/png,image/webp"
                className="hidden"
                onChange={handlePhotoChange}
              />
            </div>
          </div>

          {/* Name & Company */}
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">Nom complet *</label>
              <input type="text" required value={form.name} onChange={(e) => update('name', e.target.value)} placeholder="Nom du client" className="w-full px-4 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent transition-all" />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">Entreprise</label>
              <input type="text" value={form.company ?? ''} onChange={(e) => update('company', e.target.value)} placeholder="Nom de l'entreprise" className="w-full px-4 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent transition-all" />
            </div>
          </div>

          {/* Email & Phone & WhatsApp */}
          <div className="grid sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">Email</label>
              <input type="email" value={form.email ?? ''} onChange={(e) => update('email', e.target.value)} placeholder="email@exemple.com" className="w-full px-4 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent transition-all" />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">Telephone</label>
              <input type="tel" value={form.phone ?? ''} onChange={(e) => update('phone', e.target.value)} placeholder="+225 XX XX XX XX" className="w-full px-4 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent transition-all" />
            </div>
            <div>
              <label className="flex items-center gap-1.5 text-sm font-medium text-slate-700 mb-1.5">
                <MessageCircle className="w-3.5 h-3.5 text-green-600" />
                WhatsApp
              </label>
              <input type="tel" value={form.whatsapp ?? ''} onChange={(e) => update('whatsapp', e.target.value)} placeholder="+225 XX XX XX XX" className="w-full px-4 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent transition-all" />
            </div>
          </div>

          {/* Address */}
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">Adresse</label>
            <input type="text" value={form.address ?? ''} onChange={(e) => update('address', e.target.value)} placeholder="Rue, quartier, numero" className="w-full px-4 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent transition-all" />
          </div>

          {/* Commune & Country */}
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">Commune</label>
              <input type="text" value={form.commune ?? ''} onChange={(e) => update('commune', e.target.value)} placeholder="Cocody, Yopougon, etc." className="w-full px-4 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent transition-all" />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">Pays</label>
              <input type="text" value={form.country} onChange={(e) => update('country', e.target.value)} className="w-full px-4 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent transition-all" />
            </div>
          </div>

          {/* Produits vendus */}
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">Produits vendus</label>
            <input type="text" value={form.products_sold ?? ''} onChange={(e) => update('products_sold', e.target.value)} placeholder="Bouteille 33cl, 1L, 1.5L..." className="w-full px-4 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent transition-all" />
          </div>

          {/* Commercial */}
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">Commercial attitre</label>
            {isCommercialRole && myCommercialId ? (
              <div className="flex items-center gap-3 px-4 py-2.5 border border-primary-200 bg-primary-50 rounded-xl">
                <div className="w-7 h-7 rounded-lg bg-primary-200 flex items-center justify-center text-primary-700 font-semibold text-xs flex-shrink-0">
                  {(commercials.find(c => c.id === myCommercialId)?.name ?? '?').charAt(0).toUpperCase()}
                </div>
                <p className="text-sm font-medium text-primary-800">
                  {commercials.find(c => c.id === myCommercialId)?.name ?? '...'}
                </p>
              </div>
            ) : (
              <select value={form.commercial_id ?? ''} onChange={(e) => update('commercial_id', e.target.value || null)} className="w-full px-4 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent bg-white transition-all">
                <option value="">Aucun commercial assigne</option>
                {commercials.map(c => (
                  <option key={c.id} value={c.id}>{c.name}{c.zone ? ` - ${c.zone}` : ''}</option>
                ))}
              </select>
            )}
          </div>

          {/* GPS */}
          <div className="bg-slate-50 rounded-xl p-4 border border-slate-200">
            <div className="flex items-center justify-between mb-3">
              <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
                <MapPin className="w-4 h-4 text-primary-600" />
                Coordonnees GPS
              </label>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={geocodeAddress}
                  disabled={geocoding}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 hover:text-emerald-800 bg-emerald-50 hover:bg-emerald-100 px-3 py-1.5 rounded-lg transition-colors disabled:opacity-50"
                >
                  {geocoding ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
                  {geocoding ? 'Recherche...' : 'Depuis l\'adresse'}
                </button>
                <button
                  type="button"
                  onClick={getGps}
                  disabled={gettingGps}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-primary-600 hover:text-primary-700 bg-primary-50 hover:bg-primary-100 px-3 py-1.5 rounded-lg transition-colors disabled:opacity-50"
                >
                  {gettingGps ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <MapPin className="w-3.5 h-3.5" />}
                  {gettingGps ? 'Localisation...' : 'Ma position'}
                </button>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-slate-500 mb-1">Latitude</label>
                <input type="number" step="any" value={form.latitude ?? ''} onChange={(e) => update('latitude', e.target.value ? parseFloat(e.target.value) : null)} placeholder="5.3600" className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent transition-all" />
              </div>
              <div>
                <label className="block text-xs text-slate-500 mb-1">Longitude</label>
                <input type="number" step="any" value={form.longitude ?? ''} onChange={(e) => update('longitude', e.target.value ? parseFloat(e.target.value) : null)} placeholder="-4.0083" className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent transition-all" />
              </div>
            </div>
            {form.latitude && form.longitude && (
              <p className="mt-2 text-xs text-emerald-600 flex items-center gap-1">
                <MapPin className="w-3 h-3" />
                Position enregistree : {form.latitude.toFixed(5)}, {form.longitude.toFixed(5)}
              </p>
            )}
          </div>

          {/* Status */}
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">Statut</label>
            <select value={form.status} onChange={(e) => update('status', e.target.value)} className="w-full px-4 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent bg-white transition-all">
              <option value="prospect">Prospect</option>
              <option value="active">Actif</option>
              <option value="inactive">Inactif</option>
            </select>
          </div>

          {/* Notes */}
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">Notes</label>
            <textarea value={form.notes ?? ''} onChange={(e) => update('notes', e.target.value)} placeholder="Informations supplementaires..." rows={3} className="w-full px-4 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent transition-all resize-none" />
          </div>

          {error && <div className="bg-red-50 text-red-700 text-sm rounded-xl p-3 border border-red-100">{error}</div>}

          <div className="flex gap-3 pt-2">
            <button type="submit" disabled={saving} className="flex-1 bg-primary-600 hover:bg-primary-700 text-white font-medium py-2.5 rounded-xl transition-colors flex items-center justify-center gap-2 disabled:opacity-50">
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              {editId ? 'Enregistrer les modifications' : 'Creer le client'}
            </button>
            <button type="button" onClick={() => onNavigate('clients')} className="px-6 py-2.5 border border-slate-200 text-slate-600 font-medium rounded-xl hover:bg-slate-50 transition-colors">
              Annuler
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
