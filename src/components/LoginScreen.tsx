import React, { useEffect, useState } from 'react';
import { ArrowRight, Lock, Mail, ShieldCheck, User } from 'lucide-react';
import { useErp } from '../context/ErpContext';
import { IvopackLogo } from './IvopackLogo';
import { PWAInstallButton } from './PWAInstallButton';
import { BTN_PRIMARY, INPUT_CLS } from './UiPrimitives';

interface StoredBrand {
  companyName?: string;
  address?: string;
}

function readStoredBrand(): StoredBrand {
  for (const store of [
    () => window.localStorage.getItem('ivopack_company_contact_v1'),
    () => window.sessionStorage.getItem('ivopack_company_contact_v1'),
  ]) {
    try {
      const raw = store();
      if (raw) {
        const parsed = JSON.parse(raw) as StoredBrand;
        if (parsed && (parsed.companyName || parsed.address)) return parsed;
      }
    } catch {
      // Ignore storage access errors in restricted contexts
    }
  }
  return {};
}

export function LoginScreen() {
  const { settings, signInWithPassword, signUpWithPassword } = useErp();
  const [isSignUp, setIsSignUp] = useState(false);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [savedBrand, setSavedBrand] = useState<StoredBrand>(() => readStoredBrand());

  useEffect(() => {
    const syncBrand = () => setSavedBrand(readStoredBrand());
    window.addEventListener('storage', syncBrand);
    return () => window.removeEventListener('storage', syncBrand);
  }, []);

  const brandName = settings?.companyName || savedBrand.companyName || 'IVOPACK CRM';
  const brandAddress =
    settings?.address || savedBrand.address || "Abidjan, Côte d'Ivoire · Emballages & Bouteilles PET";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setInfo(null);
    try {
      if (isSignUp) {
        await signUpWithPassword(email, password, fullName);
        setInfo('Compte créé avec succès. Vous pouvez maintenant vous connecter.');
        setIsSignUp(false);
      } else {
        await signInWithPassword(email, password);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Identifiants invalides. Veuillez réessayer.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F7FB] grid lg:grid-cols-12">
      <div className="lg:col-span-7 bg-[#0B1220] bg-[radial-gradient(ellipse_at_top_right,rgba(14,165,233,0.18),transparent_55%),radial-gradient(ellipse_at_bottom_left,rgba(56,189,248,0.08),transparent_50%)] text-white p-8 lg:p-16 flex flex-col justify-between border-r border-white/[0.06]">
        <div className="flex items-center gap-3.5">
          <IvopackLogo size={42} />
          <div>
            <p className="font-display text-xl font-bold tracking-[-0.02em] text-white">{brandName}</p>
            <p className="text-xs text-slate-400 mt-0.5">{brandAddress}</p>
          </div>
        </div>

        <div className="my-12 max-w-xl">
          <h1 className="font-display text-3xl lg:text-[40px] font-bold tracking-[-0.03em] text-white leading-[1.12]">
            Pilotage commercial, production PET, logistique et trésorerie unifiés.
          </h1>
          <p className="mt-5 text-[15.5px] text-slate-300/90 leading-relaxed">
            Retrouvez vos clients d'Abidjan, vos commandes, vos stocks, vos ordres de production, votre facturation FNE
            et votre caisse synchronisés en temps réel.
          </p>

          <div className="mt-10 grid sm:grid-cols-3 gap-6 border-t border-white/[0.08] pt-8">
            <div>
              <p className="font-mono text-2xl font-semibold text-sky-400 tabular-nums">21</p>
              <p className="text-xs text-slate-400 mt-1.5">Modules ERP connectés</p>
            </div>
            <div>
              <p className="font-mono text-2xl font-semibold text-white tabular-nums">FNE DGI</p>
              <p className="text-xs text-slate-400 mt-1.5">Facturation normalisée CI</p>
            </div>
            <div>
              <p className="font-mono text-2xl font-semibold text-white tabular-nums">9 Rôles</p>
              <p className="text-xs text-slate-400 mt-1.5">Accès sécurisé par service</p>
            </div>
          </div>
        </div>

        <p className="text-xs text-slate-500">
          {brandName} — Emballages & Bouteilles PET
        </p>
      </div>

      <div className="lg:col-span-5 flex items-center justify-center p-6 sm:p-10 lg:p-14 bg-[#F4F7FB]">
        <div className="w-full max-w-md bg-white border border-slate-200/85 rounded-2xl p-7 sm:p-9 shadow-[0_10px_34px_rgba(15,23,42,0.06)]">
          <div className="mb-7">
            <h2 className="font-display text-2xl font-bold tracking-[-0.025em] text-slate-900">
              {isSignUp ? 'Créer un compte collaborateur' : 'Connexion collaborateur'}
            </h2>
            <p className="mt-2 text-sm text-slate-500 leading-relaxed">
              {isSignUp
                ? 'Renseignez vos informations pour demander un accès IVOPACK CRM.'
                : 'Connectez-vous avec vos identifiants habituels IVOPACK CRM.'}
            </p>
          </div>

          {error && (
            <div className="mb-5 p-3.5 text-sm font-medium text-rose-800 bg-rose-50 border border-rose-200 rounded-xl">
              {error}
            </div>
          )}

          {info && (
            <div className="mb-5 p-3.5 text-sm font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl">
              {info}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {isSignUp && (
              <label className="block">
                <span className="block text-xs font-semibold text-slate-700 mb-1.5">Nom complet</span>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className={`${INPUT_CLS} pl-10`}
                    placeholder="Kouadio Yao"
                  />
                </div>
              </label>
            )}

            <label className="block">
              <span className="block text-xs font-semibold text-slate-700 mb-1.5">Adresse email</span>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className={`${INPUT_CLS} pl-10`}
                  placeholder="nom@ivopack.ci"
                />
              </div>
            </label>

            <label className="block">
              <span className="block text-xs font-semibold text-slate-700 mb-1.5">Mot de passe</span>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  minLength={6}
                  autoComplete={isSignUp ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className={`${INPUT_CLS} pl-10`}
                  placeholder="••••••••"
                />
              </div>
            </label>

            <button
              type="submit"
              disabled={submitting}
              className={`${BTN_PRIMARY} w-full py-3 mt-1`}
            >
              <span>
                {submitting
                  ? 'Connexion en cours...'
                  : isSignUp
                    ? 'Créer mon compte'
                    : 'Se connecter'}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <div className="mt-5 text-center">
            <button
              type="button"
              onClick={() => {
                setIsSignUp(!isSignUp);
                setError(null);
                setInfo(null);
              }}
              className="text-xs font-semibold text-sky-700 hover:text-sky-800 cursor-pointer"
            >
              {isSignUp ? 'Déjà un compte ? Se connecter' : 'Pas encore de compte ? Créer un compte'}
            </button>
          </div>

          <div className="mt-7 pt-5 border-t border-slate-100 space-y-4">
            <div className="flex items-start gap-3 text-xs text-slate-500 leading-relaxed">
              <ShieldCheck className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
              <p>
                Utilisez vos identifiants habituels IVOPACK pour retrouver immédiatement vos données et votre rôle.
              </p>
            </div>
            <PWAInstallButton variant="login" />
          </div>
        </div>
      </div>
    </div>
  );
}
