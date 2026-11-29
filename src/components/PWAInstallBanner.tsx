import { useEffect, useState } from 'react';
import { Download, X, Smartphone } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export default function PWAInstallBanner() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [visible, setVisible] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [isStandalone, setIsStandalone] = useState(false);

  useEffect(() => {
    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
    const standalone = window.matchMedia('(display-mode: standalone)').matches
      || (navigator as unknown as { standalone?: boolean }).standalone === true;

    setIsIOS(ios);
    setIsStandalone(standalone);

    if (standalone) return;
    if (localStorage.getItem('pwa-install-dismissed') === 'true') return;

    if (ios) {
      // Show iOS instructions after a short delay
      const t = setTimeout(() => setVisible(true), 3000);
      return () => clearTimeout(t);
    }

    const handler = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      setVisible(true);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const handleInstall = async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setVisible(false);
    }
    setDeferredPrompt(null);
  };

  const handleDismiss = () => {
    setVisible(false);
    localStorage.setItem('pwa-install-dismissed', 'true');
  };

  if (isStandalone || !visible) return null;

  return (
    <div className="fixed bottom-4 left-4 right-4 z-50 sm:left-auto sm:right-4 sm:w-[360px] animate-fade-in">
      <div className="bg-slate-900 text-white rounded-2xl shadow-2xl p-4 border border-slate-700">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 bg-primary-600 rounded-xl flex items-center justify-center flex-shrink-0 mt-0.5">
            <Smartphone className="w-5 h-5 text-white" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="font-semibold text-sm text-white">Installer IVOPACK CRM</p>
            {isIOS ? (
              <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                Appuyez sur <span className="text-white font-medium">Partager</span> puis
                <span className="text-white font-medium"> "Sur l'écran d'accueil"</span> pour installer l'application.
              </p>
            ) : (
              <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                Installez l'application sur votre appareil pour un accès rapide, même hors connexion.
              </p>
            )}
          </div>
          <button
            onClick={handleDismiss}
            className="p-1.5 text-slate-500 hover:text-white hover:bg-slate-800 rounded-lg transition-colors flex-shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {!isIOS && (
          <div className="flex gap-2 mt-3">
            <button
              onClick={handleInstall}
              className="flex-1 flex items-center justify-center gap-2 bg-primary-600 hover:bg-primary-500 text-white text-sm font-medium py-2 rounded-xl transition-colors"
            >
              <Download className="w-4 h-4" />
              Installer
            </button>
            <button
              onClick={handleDismiss}
              className="px-4 py-2 text-slate-400 hover:text-white text-sm font-medium rounded-xl hover:bg-slate-800 transition-colors"
            >
              Plus tard
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
