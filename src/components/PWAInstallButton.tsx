import React, { useState } from 'react';
import {
  Download,
  Monitor,
  MoreVertical,
  PlusSquare,
  Share,
  Smartphone,
  WifiOff,
} from 'lucide-react';
import { DevicePlatform, useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';
import { IvopackLogo } from './IvopackLogo';
import { BTN_PRIMARY, BTN_SECONDARY, Modal } from './UiPrimitives';

interface PWAInstallButtonProps {
  variant?: 'header' | 'login';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ variant = 'header' }) => {
  const { isInstallable, isInstalled, platform, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [activeTab, setActiveTab] = useState<DevicePlatform>(platform);
  const [installing, setInstalling] = useState(false);

  // Hide completely when already running as an installed standalone app
  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      setInstalling(true);
      try {
        await install();
      } finally {
        setInstalling(false);
      }
      return;
    }
    setActiveTab(platform);
    setShowGuide(true);
  };

  const buttonClass =
    variant === 'login'
      ? `${BTN_SECONDARY} w-full py-2.5 text-xs`
      : 'inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-white bg-gradient-to-b from-sky-500 to-sky-600 hover:from-sky-500 hover:to-sky-700 active:scale-[0.985] disabled:opacity-55 rounded-xl shadow-[0_1px_2px_rgba(2,132,199,0.28),inset_0_1px_0_rgba(255,255,255,0.22)] transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer';

  return (
    <>
      <button
        type="button"
        onClick={() => void handleClick()}
        disabled={installing}
        className={buttonClass}
        title="Installer IVOPACK CRM sur cet appareil"
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span className={variant === 'header' ? 'hidden sm:inline' : ''}>
          {installing ? 'Installation...' : "Installer l'app"}
        </span>
      </button>

      <Modal
        open={showGuide}
        onClose={() => setShowGuide(false)}
        title="Installer IVOPACK CRM"
        maxWidth="max-w-md"
      >
        <div className="space-y-5">
          <div className="flex items-center gap-3.5 p-3.5 rounded-xl bg-slate-50 border border-slate-200/80">
            <IvopackLogo size={42} />
            <div className="min-w-0">
              <p className="font-display text-sm font-bold text-slate-900">IVOPACK CRM</p>
              <p className="text-xs text-slate-500 mt-0.5">
                Accès direct en plein écran sur ordinateur, Android et iPhone / iPad.
              </p>
            </div>
          </div>

          <div
            className="grid grid-cols-3 gap-1.5 p-1 bg-slate-100 rounded-xl"
            role="tablist"
            aria-label="Choisir votre appareil"
          >
            {(
              [
                { id: 'ios', label: 'iPhone / iPad', icon: Smartphone },
                { id: 'android', label: 'Android', icon: Smartphone },
                { id: 'desktop', label: 'Ordinateur', icon: Monitor },
              ] as const
            ).map(({ id, label, icon: Icon }) => {
              const selected = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setActiveTab(id)}
                  className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                    selected
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{label}</span>
                </button>
              );
            })}
          </div>

          {activeTab === 'ios' && (
            <ol className="space-y-3 text-sm text-slate-700">
              <li className="flex items-start gap-3">
                <span className="w-6 h-6 rounded-lg bg-sky-50 text-sky-700 font-mono text-xs font-semibold flex items-center justify-center shrink-0 mt-0.5">
                  1
                </span>
                <span>
                  Ouvrez cette page dans <strong className="text-slate-900">Safari</strong> sur votre iPhone ou iPad.
                </span>
              </li>
              <li className="flex items-start gap-3">
                <span className="w-6 h-6 rounded-lg bg-sky-50 text-sky-700 font-mono text-xs font-semibold flex items-center justify-center shrink-0 mt-0.5">
                  2
                </span>
                <span>
                  Appuyez sur le bouton <strong className="text-slate-900">Partager</strong>{' '}
                  <Share className="w-3.5 h-3.5 inline-block text-sky-600 -mt-0.5" /> dans la barre de Safari.
                </span>
              </li>
              <li className="flex items-start gap-3">
                <span className="w-6 h-6 rounded-lg bg-sky-50 text-sky-700 font-mono text-xs font-semibold flex items-center justify-center shrink-0 mt-0.5">
                  3
                </span>
                <span>
                  Faites défiler et appuyez sur{' '}
                  <strong className="text-slate-900">Sur l&apos;écran d&apos;accueil</strong>{' '}
                  <PlusSquare className="w-3.5 h-3.5 inline-block text-sky-600 -mt-0.5" />, puis sur{' '}
                  <strong className="text-slate-900">Ajouter</strong>.
                </span>
              </li>
            </ol>
          )}

          {activeTab === 'android' && (
            <ol className="space-y-3 text-sm text-slate-700">
              <li className="flex items-start gap-3">
                <span className="w-6 h-6 rounded-lg bg-sky-50 text-sky-700 font-mono text-xs font-semibold flex items-center justify-center shrink-0 mt-0.5">
                  1
                </span>
                <span>
                  Ouvrez le menu de <strong className="text-slate-900">Chrome</strong>{' '}
                  <MoreVertical className="w-3.5 h-3.5 inline-block text-sky-600 -mt-0.5" /> en haut à droite.
                </span>
              </li>
              <li className="flex items-start gap-3">
                <span className="w-6 h-6 rounded-lg bg-sky-50 text-sky-700 font-mono text-xs font-semibold flex items-center justify-center shrink-0 mt-0.5">
                  2
                </span>
                <span>
                  Appuyez sur <strong className="text-slate-900">Installer l&apos;application</strong> ou{' '}
                  <strong className="text-slate-900">Ajouter à l&apos;écran d&apos;accueil</strong>.
                </span>
              </li>
              <li className="flex items-start gap-3">
                <span className="w-6 h-6 rounded-lg bg-sky-50 text-sky-700 font-mono text-xs font-semibold flex items-center justify-center shrink-0 mt-0.5">
                  3
                </span>
                <span>
                  Confirmez en appuyant sur <strong className="text-slate-900">Installer</strong> pour ajouter l&apos;icône
                  IVOPACK CRM sur votre téléphone.
                </span>
              </li>
            </ol>
          )}

          {activeTab === 'desktop' && (
            <ol className="space-y-3 text-sm text-slate-700">
              <li className="flex items-start gap-3">
                <span className="w-6 h-6 rounded-lg bg-sky-50 text-sky-700 font-mono text-xs font-semibold flex items-center justify-center shrink-0 mt-0.5">
                  1
                </span>
                <span>
                  Dans <strong className="text-slate-900">Chrome</strong> ou{' '}
                  <strong className="text-slate-900">Edge</strong>, cliquez sur l&apos;icône d&apos;installation dans la
                  barre d&apos;adresse (à droite de l&apos;URL).
                </span>
              </li>
              <li className="flex items-start gap-3">
                <span className="w-6 h-6 rounded-lg bg-sky-50 text-sky-700 font-mono text-xs font-semibold flex items-center justify-center shrink-0 mt-0.5">
                  2
                </span>
                <span>
                  Sur <strong className="text-slate-900">Safari (macOS)</strong>, cliquez sur{' '}
                  <strong className="text-slate-900">Fichier &rarr; Ajouter au Dock</strong>.
                </span>
              </li>
              <li className="flex items-start gap-3">
                <span className="w-6 h-6 rounded-lg bg-sky-50 text-sky-700 font-mono text-xs font-semibold flex items-center justify-center shrink-0 mt-0.5">
                  3
                </span>
                <span>
                  Validez pour lancer IVOPACK CRM comme une application native depuis votre bureau ou votre Dock.
                </span>
              </li>
            </ol>
          )}

          <div className="pt-2 flex items-center justify-end gap-2.5">
            {isInstallable && (
              <button
                type="button"
                onClick={async () => {
                  const ok = await install();
                  if (ok) setShowGuide(false);
                }}
                className={BTN_PRIMARY}
              >
                <Download className="w-4 h-4" />
                Installer maintenant
              </button>
            )}
            <button type="button" onClick={() => setShowGuide(false)} className={BTN_SECONDARY}>
              Fermer
            </button>
          </div>
        </div>
      </Modal>
    </>
  );
};

export const OfflineBanner: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="no-print fixed bottom-5 left-5 z-50 flex items-center gap-2.5 rounded-xl bg-amber-600 px-4 py-2.5 text-xs font-semibold text-white shadow-lg"
    >
      <WifiOff className="w-4 h-4 shrink-0" />
      <span>Mode hors ligne — Données en cache affichées</span>
    </div>
  );
};
