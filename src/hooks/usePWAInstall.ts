import { useState, useEffect, useRef } from 'react';
import { isStandalone, isIOS } from '../utils/pwaDetector';

interface InstallPromptEvent extends Event {
  prompt(): Promise<unknown> | void;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export function usePWAInstall() {
  const deferredPrompt = useRef<InstallPromptEvent | null>(null);
  const [isInstallable, setIsInstallable] = useState(false);
  const [installed, setInstalled] = useState(false);
  const [showIOSPrompt, setShowIOSPrompt] = useState(false);

  useEffect(() => {
    // 1. Check if already installed
    if (isStandalone()) {
      setInstalled(true);

      return;
    }

    // 2. Check if iOS to show iOS instructions
    if (isIOS()) {
      setShowIOSPrompt(true);

      return;
    }

    // Keep the native browser install UI available as well as the Settings button.
    const handleBeforeInstallPrompt = (e: Event) => {
      const event = e as InstallPromptEvent;

      deferredPrompt.current = event;
      setIsInstallable(true);

      // The browser may present its own installation UI before the user opens Settings.
      void event.userChoice.then(({ outcome }) => {
        if (deferredPrompt.current !== event) return;
        deferredPrompt.current = null;
        setIsInstallable(false);
        if (outcome === 'accepted') setInstalled(true);
      }).catch(error => {
        if (deferredPrompt.current !== event) return;
        deferredPrompt.current = null;
        setIsInstallable(false);
        console.warn('Unable to determine the PWA installation result:', error);
      });
    };

    const handleAppInstalled = () => {
      setInstalled(true);
      setIsInstallable(false);
      deferredPrompt.current = null;
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
      deferredPrompt.current = null;
    };
  }, []);

  const installApp = async () => {
    const event = deferredPrompt.current;

    if (!event) return false;

    // A beforeinstallprompt event can be used only once, even if dismissed.
    deferredPrompt.current = null;
    setIsInstallable(false);
    try {
      await event.prompt();
      const { outcome } = await event.userChoice;

      if (outcome === 'accepted') setInstalled(true);

      return outcome === 'accepted';
    } catch (error) {
      console.warn('Unable to open the PWA installation prompt:', error);

      return false;
    }
  };

  return {
    isInstallable,
    installed,
    showIOSPrompt,
    installApp,
  };
}
