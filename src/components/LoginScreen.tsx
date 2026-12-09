import React, { useState } from 'react';
import { ArrowRight, Lock, Mail, ShieldCheck, User } from 'lucide-react';
import { useErp } from '../context/ErpContext';
import { IvopackLogo } from './IvopackLogo';
import { INPUT_CLS } from './UiPrimitives';

export function LoginScreen() {
  const { signInWithPassword, signUpWithPassword } = useErp();
  const [isSignUp, setIsSignUp] = useState(false);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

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
    <div className="min-h-screen bg-slate-50 grid lg:grid-cols-12">
      <div className="lg:col-span-7 bg-slate-900 text-white p-8 lg:p-16 flex flex-col justify-between">
        <div className="flex items-center gap-3">
          <IvopackLogo size={42} />
          <div>
            <p className="font-display text-xl font-bold tracking-tight text-white">IVOPACK CRM</p>
            <p className="text-xs text-slate-400">Zone Industrielle de Yopougon · Abidjan, Côte d'Ivoire</p>
          </div>
        </div>

        <div className="my-12 max-w-xl">
          <h1 className="font-display text-3xl lg:text-4xl font-bold tracking-tight text-white leading-tight [text-wrap:balance]">
            Pilotage commercial, production PET, logistique et trésorerie unifiés.
          </h1>
          <p className="mt-5 text-base text-slate-300 leading-relaxed">
            Connecté directement à votre base de données Supabase IVOPACK d'origine : retrouvez vos clients d'Abidjan,
            vos commandes, vos stocks, vos ordres de production, votre facturation FNE et votre caisse en temps réel.
          </p>

          <div className="mt-10 grid sm:grid-cols-3 gap-6 border-t border-slate-800 pt-8">
            <div>
              <p className="font-mono text-2xl font-semibold text-sky-400 tabular-nums">21</p>
              <p className="text-xs text-slate-400 mt-1">Modules ERP connectés</p>
            </div>
            <div>
              <p className="font-mono text-2xl font-semibold text-white tabular-nums">FNE DGI</p>
              <p className="text-xs text-slate-400 mt-1">Facturation normalisée CI</p>
            </div>
            <div>
              <p className="font-mono text-2xl font-semibold text-white tabular-nums">9 Rôles</p>
              <p className="text-xs text-slate-400 mt-1">Accès sécurisé par service</p>
            </div>
          </div>
        </div>

        <p className="text-xs text-slate-500">IVOPACK CI — Emballages & Bouteilles PET · Base Supabase d'origine</p>
      </div>

      <div className="lg:col-span-5 flex items-center justify-center p-8 lg:p-16 bg-white">
        <div className="w-full max-w-sm">
          <div className="mb-7">
            <h2 className="font-display text-2xl font-bold text-slate-900">
              {isSignUp ? 'Créer un compte collaborateur' : 'Connexion collaborateur'}
            </h2>
            <p className="mt-2 text-sm text-slate-600">
              {isSignUp
                ? 'Renseignez vos informations pour demander un accès IVOPACK CRM.'
                : 'Connectez-vous avec vos identifiants habituels IVOPACK CRM.'}
            </p>
          </div>

          {error && (
            <div className="mb-5 p-3.5 text-sm text-rose-800 bg-rose-50 border border-rose-200 rounded-lg">
              {error}
            </div>
          )}

          {info && (
            <div className="mb-5 p-3.5 text-sm text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg">
              {info}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {isSignUp && (
              <label className="block">
                <span className="block text-xs font-medium text-slate-700 mb-1.5">Nom complet</span>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className={`${INPUT_CLS} pl-9`}
                    placeholder="Kouadio Yao"
                  />
                </div>
              </label>
            )}

            <label className="block">
              <span className="block text-xs font-medium text-slate-700 mb-1.5">Adresse email</span>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className={`${INPUT_CLS} pl-9`}
                  placeholder="nom@ivopack.ci"
                />
              </div>
            </label>

            <label className="block">
              <span className="block text-xs font-medium text-slate-700 mb-1.5">Mot de passe</span>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  minLength={6}
                  autoComplete={isSignUp ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className={`${INPUT_CLS} pl-9`}
                  placeholder="••••••••"
                />
              </div>
            </label>

            <button
              type="submit"
              disabled={submitting}
              className="w-full flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-sky-600 hover:bg-sky-700 disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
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
              className="text-xs font-medium text-sky-700 hover:text-sky-800 cursor-pointer"
            >
              {isSignUp ? 'Déjà un compte ? Se connecter' : 'Pas encore de compte ? Créer un compte'}
            </button>
          </div>

          <div className="mt-8 pt-6 border-t border-slate-200 flex items-start gap-3 text-xs text-slate-500">
            <ShieldCheck className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
            <p>
              Utilisez exactement le même email et mot de passe que sur <span className="font-mono">ivopack-erp.bolt.host</span> pour retrouver immédiatement vos données et votre rôle.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
