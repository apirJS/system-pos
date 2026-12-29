import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const hooks = vi.hoisted(() => ({ useEffect: vi.fn(), useState: vi.fn(), useRef: vi.fn() }));

vi.mock('react', () => hooks);
vi.mock('../utils/pwaDetector', () => ({ isStandalone: () => false, isIOS: () => false }));

import { usePWAInstall } from './usePWAInstall';

function installEvent() {
  let choose!: (choice: { outcome: 'accepted' | 'dismissed' }) => void;
  const userChoice = new Promise<{ outcome: 'accepted' | 'dismissed' }>(resolve => { choose = resolve; });
  const event = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
    prompt: vi.fn(),
    userChoice,
  });

  return { event, choose };
}

describe('usePWAInstall', () => {
  let target: EventTarget;
  let cleanup: (() => void) | undefined;
  const setIsInstallable = vi.fn();
  const setInstalled = vi.fn();

  beforeEach(() => {
    vi.resetAllMocks();
    target = new EventTarget();
    vi.stubGlobal('window', target);
    hooks.useRef.mockImplementation(initial => ({ current: initial }));
    hooks.useState
      .mockReturnValueOnce([false, setIsInstallable])
      .mockReturnValueOnce([false, setInstalled])
      .mockReturnValueOnce([false, vi.fn()]);
    hooks.useEffect.mockImplementation(effect => { cleanup = effect(); });
  });

  afterEach(() => {
    cleanup?.();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('keeps the browser prompt enabled and calls the retained prompt on user request', async () => {
    const { installApp } = usePWAInstall();
    const { event, choose } = installEvent();

    target.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(false);
    expect(setIsInstallable).toHaveBeenCalledWith(true);

    const result = installApp();

    choose({ outcome: 'accepted' });
    expect(await result).toBe(true);
    expect(event.prompt).toHaveBeenCalledOnce();
    expect(setInstalled).toHaveBeenCalledWith(true);
    expect(setIsInstallable).toHaveBeenLastCalledWith(false);
  });

  it('consumes a dismissed prompt and prevents repeated calls', async () => {
    const { installApp } = usePWAInstall();
    const { event, choose } = installEvent();

    target.dispatchEvent(event);

    const result = installApp();

    expect(await installApp()).toBe(false);
    choose({ outcome: 'dismissed' });
    expect(await result).toBe(false);
    expect(await installApp()).toBe(false);
    expect(event.prompt).toHaveBeenCalledOnce();
    expect(setInstalled).not.toHaveBeenCalled();
    expect(setIsInstallable).toHaveBeenLastCalledWith(false);
  });

  it('handles installation through the native browser UI', async () => {
    const { installApp } = usePWAInstall();
    const { event, choose } = installEvent();

    target.dispatchEvent(event);
    choose({ outcome: 'accepted' });
    await event.userChoice;

    expect(setInstalled).toHaveBeenCalledWith(true);
    expect(setIsInstallable).toHaveBeenLastCalledWith(false);
    expect(await installApp()).toBe(false);
    expect(event.prompt).not.toHaveBeenCalled();
  });

  it('recovers from rejected browser prompts without an uncaught rejection', async () => {
    const { installApp } = usePWAInstall();
    const { event } = installEvent();
    const error = new Error('Installation unavailable');
    const warning = vi.spyOn(console, 'warn').mockImplementation(() => {});

    event.prompt.mockRejectedValue(error);
    target.dispatchEvent(event);

    expect(await installApp()).toBe(false);
    expect(await installApp()).toBe(false);
    expect(warning).toHaveBeenCalledWith('Unable to open the PWA installation prompt:', error);
    expect(setIsInstallable).toHaveBeenLastCalledWith(false);
  });
});
