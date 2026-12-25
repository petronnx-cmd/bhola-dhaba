/**
 * Official CrazyGames SDK v3 adapter.
 * Loads safely only when hosted on CrazyGames (or forced via ?cg=1),
 * otherwise falls back gracefully to no-ops with zero console errors.
 */
interface CGAdCallbacks {
  adStarted?: () => void;
  adFinished?: () => void;
  adError?: (error: unknown) => void;
}

interface CrazyGamesGlobal {
  SDK: {
    init: () => Promise<void>;
    game: {
      gameplayStart: () => void;
      gameplayStop: () => void;
      happytime: () => void;
    };
    ad: {
      requestAd: (type: 'midgame' | 'rewarded', callbacks: CGAdCallbacks) => void;
    };
  };
}

declare global {
  interface Window {
    CrazyGames?: CrazyGamesGlobal;
  }
}

export class CrazyGamesSDK {
  private active = false;
  private initialized = false;
  private muteCallback: ((muted: boolean) => void) | null = null;
  private lastAdTime = 0;

  setMuteHandler(cb: (muted: boolean) => void): void {
    this.muteCallback = cb;
  }

  private shouldLoadRemoteSDK(): boolean {
    const host = window.location.hostname;
    const isCGHost =
      host.endsWith('crazygames.com') ||
      host.endsWith('crazygames.local') ||
      host.endsWith('1001juegos.com') ||
      window.location.search.includes('cg=1');
    return isCGHost;
  }

  async init(): Promise<void> {
    if (this.initialized) return;
    this.initialized = true;
    if (!this.shouldLoadRemoteSDK()) {
      this.active = false;
      return;
    }

    try {
      if (!window.CrazyGames?.SDK) {
        await new Promise<void>((resolve, reject) => {
          const script = document.createElement('script');
          script.src = 'https://sdk.crazygames.com/crazygames-sdk-v3.js';
          script.async = true;
          script.onload = () => resolve();
          script.onerror = () => reject(new Error('CG SDK load failed'));
          document.head.appendChild(script);
        });
      }
      if (window.CrazyGames?.SDK) {
        await window.CrazyGames.SDK.init();
        this.active = true;
      }
    } catch {
      this.active = false;
    }
  }

  gameplayStart(): void {
    if (!this.active) return;
    try {
      window.CrazyGames?.SDK.game.gameplayStart();
    } catch {
      // Safe no-op
    }
  }

  gameplayStop(): void {
    if (!this.active) return;
    try {
      window.CrazyGames?.SDK.game.gameplayStop();
    } catch {
      // Safe no-op
    }
  }

  happytime(): void {
    if (!this.active) return;
    try {
      window.CrazyGames?.SDK.game.happytime();
    } catch {
      // Safe no-op
    }
  }

  async requestAd(type: 'midgame' | 'rewarded' = 'midgame'): Promise<boolean> {
    if (!this.active || !window.CrazyGames?.SDK) return false;
    // Respect natural break pacing for midgame ads (at least 90s apart)
    if (type === 'midgame' && Date.now() - this.lastAdTime < 90_000) return false;

    return new Promise<boolean>((resolve) => {
      this.muteCallback?.(true);
      this.gameplayStop();
      window.CrazyGames!.SDK.ad.requestAd(type, {
        adStarted: () => {
          this.muteCallback?.(true);
        },
        adFinished: () => {
          this.lastAdTime = Date.now();
          this.muteCallback?.(false);
          resolve(true);
        },
        adError: () => {
          this.muteCallback?.(false);
          resolve(false);
        },
      });
    });
  }
}

export const crazyGames = new CrazyGamesSDK();
