import './styles.css';
import { Engine } from './core/Engine';
import { gameState } from './core/GameState';
import { i18n } from './core/I18n';
import { audio } from './core/AudioManager';
import { input } from './core/InputManager';
import { crazyGames } from './core/CrazyGamesSDK';
import { DhabaScene } from './scenes/dhaba/DhabaScene';
import { UIManager } from './ui/UIManager';
import { HighwayScene } from './scenes/highway/HighwayScene';

i18n.setLanguage(gameState.data.settings.language);
crazyGames.setMuteHandler((muted) => audio.setMuted(muted));
void crazyGames.init();

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
const uiRoot = document.getElementById('ui-layer') as HTMLElement;

const engine = new Engine(canvas, gameState.data.settings.graphics);
input.attach(canvas);

type AppMode = 'menu' | 'dhaba' | 'driver' | 'paused';
let mode: AppMode = 'menu';
let prevPlayMode: 'dhaba' | 'driver' = 'dhaba';
let tabHidden = false;
let highwayScene: HighwayScene | null = null;

let ui: UIManager;
const dhabaScene = new DhabaScene(
  {
    onOpenMiniGame: (dish, onComplete) => {
      ui.miniGame.open(dish, onComplete);
    },
    onOpenStationPicker: (dishes, onPick) => {
      ui.openStationPicker(dishes, onPick, () => dhabaScene.setMiniGameOpen(false));
    },
    onToast: (msg, tone) => {
      ui.showToast(msg, tone);
    },
    onPromptChange: (prompt) => {
      ui.setPrompt(prompt);
    },
    onBadgesUpdate: (badges) => {
      ui.updateBadges(badges);
    },
    onHudDirty: () => {
      ui.updateHud();
    },
  },
  gameState.data.settings.graphics === 'high',
);

engine.setScene(dhabaScene.scene);

function enterDriverMode(): void {
  if (!highwayScene) {
    highwayScene = new HighwayScene({
      onHudUpdate: (st) => ui.updateDriverHud(st),
      onToast: (msg, tone) => ui.showToast(msg, tone),
      onFamilyCall: (msg) => ui.showFamilyCall(msg),
      onJobComplete: (cargoName, pay) => {
        ui.showToast(i18n.t('jobDelivered', { cargo: cargoName, pay }), 'green');
        crazyGames.happytime();
        void crazyGames.requestAd('midgame');
      },
    });
  }
  prevPlayMode = 'driver';
  mode = 'driver';
  gameState.data.lastRole = 'driver';
  gameState.markDirty();
  engine.setScene(highwayScene.scene);
  audio.setRainIntensity(0);
  ui.setMode('driver');
  crazyGames.gameplayStart();

  if (!gameState.data.driver.tutorialDone) {
    ui.tutorial.show('driver', () => {
      gameState.data.driver.tutorialDone = true;
      gameState.save();
    });
  }
}

ui = new UIManager(uiRoot, {
  onStartDhaba: () => {
    prevPlayMode = 'dhaba';
    mode = 'dhaba';
    gameState.data.lastRole = 'dhaba';
    gameState.markDirty();
    audio.setTruckEngine(false);
    engine.setScene(dhabaScene.scene);
    dhabaScene.applyUpgrades();
    ui.setMode('dhaba');
    crazyGames.gameplayStart();

    if (!gameState.data.dhaba.tutorialDone) {
      ui.tutorial.show('dhaba', () => {
        gameState.data.dhaba.tutorialDone = true;
        gameState.save();
      });
    }
  },
  onStartDriver: () => {
    void enterDriverMode();
  },
  onPauseToggle: (paused) => {
    if (mode === 'menu') return;
    if (paused) {
      prevPlayMode = mode === 'driver' ? 'driver' : 'dhaba';
      mode = 'paused';
      ui.setMode('paused');
      crazyGames.gameplayStop();
      audio.setMuted(true);
    } else {
      mode = prevPlayMode;
      ui.setMode(prevPlayMode);
      audio.setMuted(tabHidden);
      crazyGames.gameplayStart();
    }
  },
  onReturnMenu: () => {
    mode = 'menu';
    dhabaScene.setMiniGameOpen(false);
    ui.miniGame.close();
    ui.shop.close();
    ui.tutorial.close();
    audio.setTruckEngine(false);
    audio.setRainIntensity(0);
    engine.setScene(dhabaScene.scene);
    ui.setMode('menu');
    audio.setMuted(false);
    crazyGames.gameplayStop();
    gameState.save();
  },
  onQualityChange: (q) => {
    engine.applyQuality(q);
  },
  onResetSave: () => {
    gameState.reset();
    dhabaScene.resetSession();
    ui.updateHud();
  },
  onActionClick: () => {
    if (mode === 'dhaba') {
      dhabaScene.triggerCurrentAction();
    } else if (mode === 'driver') {
      highwayScene?.triggerStopAction();
    }
  },
  onShopChanged: () => {
    dhabaScene.applyUpgrades();
  },
  onDriverHorn: () => {
    highwayScene?.horn();
  },
  onDriverTouch: (patch) => {
    if (!highwayScene) return;
    Object.assign(highwayScene.touchControls, patch);
  },
  getHeldDish: () => dhabaScene.player.held?.dish ?? null,
  getActiveEvent: () => dhabaScene.getActiveEvent(),
});

// Auto-pause & mute when tab is hidden
document.addEventListener('visibilitychange', () => {
  tabHidden = document.hidden;
  if (tabHidden) {
    audio.setMuted(true);
    gameState.save();
  } else {
    audio.setMuted(mode === 'paused');
  }
});

// Keyboard shortcuts: Escape (pause) & M (shop)
window.addEventListener('keydown', (e) => {
  if (e.code === 'Escape' && mode !== 'menu') {
    const nextPaused = mode !== 'paused';
    if (nextPaused) {
      prevPlayMode = mode === 'driver' ? 'driver' : 'dhaba';
      mode = 'paused';
      ui.setMode('paused');
      audio.setMuted(true);
      crazyGames.gameplayStop();
    } else {
      mode = prevPlayMode;
      ui.setMode(prevPlayMode);
      audio.setMuted(tabHidden);
      crazyGames.gameplayStart();
    }
  } else if (e.code === 'KeyM' && mode === 'dhaba') {
    ui.shop.open();
  }
});

let lastTime = performance.now();
function loop(now: number): void {
  requestAnimationFrame(loop);
  const dt = Math.min((now - lastTime) / 1000, 0.05);
  lastTime = now;

  if (tabHidden) return;

  if (mode === 'dhaba' || mode === 'menu') {
    dhabaScene.update(dt, engine.camera, mode === 'dhaba');
  } else if (mode === 'driver' && highwayScene) {
    highwayScene.update(dt, engine.camera);
  }
  gameState.tick(dt);
  engine.render();
}

requestAnimationFrame(loop);
