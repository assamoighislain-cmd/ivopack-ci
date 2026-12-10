import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

// Register PWA service worker for installability and silent background updates
registerSW({
  immediate: true,
  onRegisteredSW(_swUrl, registration) {
    if (!registration) return;
    window.setInterval(() => {
      if (navigator.onLine !== false) {
        void registration.update();
      }
    }, 30 * 60 * 1000);
  },
});

createRoot(document.getElementById('root')!).render(<App />);
