import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Cpu,
  Disc,
  Home,
  Monitor,
  Moon,
  Power,
  RotateCcw,
  Sliders,
  Sun,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { imacAudio } from '../audio/imacAudio';
import { PumaEngine } from '../puma/pumaEngine';
import {
  PumaAccountId,
  PumaAppId,
  PumaBootPhase,
  PumaDiscId,
  PumaResolution,
} from '../puma/pumaTypes';
import { PUMA_OPTICAL_DISCS } from '../puma/pumaVfs';
import { ImacG4CameraPreset, ImacG4SceneController } from '../scene/ImacG4SceneController';

interface ImacG4HudSnapshot {
  bootPhase: PumaBootPhase;
  windowCount: number;
  activeApp: string;
  resolution: PumaResolution;
  dayMode: boolean;
  opticalDisc: PumaDiscId;
  trayOpen: boolean;
  account: PumaAccountId;
  startupOs: 'osx' | 'os9';
  muted: boolean;
  volume: number;
  lcdBrightness: number;
  lcdContrast: number;
  neckTilt: number;
  neckSwivel: number;
}

interface ImacG4SimulatorProps {
  autostart: boolean;
  onBackToMenu: () => void;
}

export function ImacG4Simulator({ autostart, onBackToMenu }: ImacG4SimulatorProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<PumaEngine | null>(null);
  const controllerRef = useRef<ImacG4SceneController | null>(null);

  const [cameraPreset, setCameraPreset] = useState<ImacG4CameraPreset>('desk');
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [showControlsPanel, setShowControlsPanel] = useState(false);
  const [webglError, setWebglError] = useState<string | null>(null);

  const [hud, setHud] = useState<ImacG4HudSnapshot>({
    bootPhase: autostart ? 'desktop' : 'chime',
    windowCount: 0,
    activeApp: 'none',
    resolution: '1024x768',
    dayMode: true,
    opticalDisc: null,
    trayOpen: false,
    account: 'alex',
    startupOs: 'osx',
    muted: false,
    volume: imacAudio.getVolume(),
    lcdBrightness: 1.02,
    lcdContrast: 1.04,
    neckTilt: 0,
    neckSwivel: 0,
  });

  const syncHud = useCallback(() => {
    const eng = engineRef.current;
    if (!eng) return;
    const active = eng.windows.find((w) => w.id === eng.activeWindowId);
    setHud((prev) => {
      const next: ImacG4HudSnapshot = {
        bootPhase: eng.bootPhase,
        windowCount: eng.windows.length,
        activeApp: active?.app ?? 'none',
        resolution: eng.prefs.resolution,
        dayMode: eng.roomDayMode,
        opticalDisc: eng.opticalDisc,
        trayOpen: eng.trayOpen,
        account: eng.activeAccount,
        startupOs: eng.prefs.startupOs,
        muted: imacAudio.isMuted(),
        volume: imacAudio.getVolume(),
        lcdBrightness: eng.prefs.lcdBrightness,
        lcdContrast: eng.prefs.lcdContrast,
        neckTilt: eng.prefs.neckTilt,
        neckSwivel: eng.prefs.neckSwivel,
      };
      if (
        prev.bootPhase === next.bootPhase &&
        prev.windowCount === next.windowCount &&
        prev.activeApp === next.activeApp &&
        prev.resolution === next.resolution &&
        prev.dayMode === next.dayMode &&
        prev.opticalDisc === next.opticalDisc &&
        prev.trayOpen === next.trayOpen &&
        prev.account === next.account &&
        prev.startupOs === next.startupOs &&
        prev.muted === next.muted &&
        prev.volume === next.volume &&
        prev.lcdBrightness === next.lcdBrightness &&
        prev.lcdContrast === next.lcdContrast &&
        prev.neckTilt === next.neckTilt &&
        prev.neckSwivel === next.neckSwivel
      ) {
        return prev;
      }
      return next;
    });
  }, []);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    const engine = new PumaEngine(autostart);
    engineRef.current = engine;
    syncHud();
    try {
      const controller = new ImacG4SceneController(mount, engine, syncHud);
      controllerRef.current = controller;
    } catch (err) {
      setWebglError(err instanceof Error ? err.message : 'Unable to initialize 3D WebGL scene.');
    }
    return () => {
      controllerRef.current?.dispose();
      controllerRef.current = null;
      imacAudio.dispose();
    };
  }, [autostart, syncHud]);

  const handleCameraPreset = (p: ImacG4CameraPreset) => {
    setCameraPreset(p);
    controllerRef.current?.setCameraPreset(p);
  };

  const handleToggleTray = () => {
    imacAudio.unlock();
    const eng = engineRef.current;
    if (!eng) return;
    eng.toggleTray();
    syncHud();
  };

  const handleCycleDisc = () => {
    imacAudio.unlock();
    const eng = engineRef.current;
    if (!eng) return;
    const order: PumaDiscId[] = ['puma_dvd', 'itunes2_mix', 'hw_test', null];
    const next = order[(order.indexOf(eng.opticalDisc) + 1) % order.length];
    eng.insertOpticalDisc(next);
    syncHud();
  };

  const handleCycleRes = () => {
    const eng = engineRef.current;
    if (!eng) return;
    eng.setResolution(eng.prefs.resolution === '1024x768' ? '800x600' : '1024x768');
    syncHud();
  };

  const handleQuickApp = (app: PumaAppId, opts?: { pane?: string; path?: string }) => {
    imacAudio.unlock();
    const eng = engineRef.current;
    if (!eng) return;
    if (eng.bootPhase !== 'desktop') eng.skipBootToDesktop();
    eng.openApp(app, opts);
    syncHud();
  };

  const discObj = hud.opticalDisc ? PUMA_OPTICAL_DISCS.find((d) => d.id === hud.opticalDisc) : null;
  const discLabel = hud.trayOpen ? 'Open' : discObj ? discObj.volumeName.split(' ')[0] : 'Empty';

  return (
    <div
      data-testid="os-root"
      data-machine="imacg4"
      data-boot-phase={hud.bootPhase}
      data-resolution={hud.resolution}
      data-day-mode={hud.dayMode ? 'day' : 'night'}
      data-account={hud.account}
      data-window-count={hud.windowCount}
      data-active-app={hud.activeApp}
      className="relative h-full w-full overflow-hidden bg-[#12141a]"
    >
      <div ref={mountRef} data-testid="webgl-viewport" className="fixed inset-0 h-full w-full" />

      {webglError && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-stone-950 p-6 text-center">
          <div className="max-w-md border border-stone-700 bg-stone-900 p-6 text-stone-200">
            <h1 className="text-lg font-semibold">3D Graphics Unavailable</h1>
            <p className="mt-2 text-sm text-stone-400">{webglError}</p>
          </div>
        </div>
      )}

      {cameraPreset !== 'lcd' && (
        <header className="pointer-events-none fixed top-3 left-4 z-10 flex items-baseline gap-2 border border-stone-800/80 bg-[#12141a]/82 px-2.5 py-1 text-xs tracking-wide text-stone-200 shadow-lg">
          <span className="font-semibold text-sky-300">iMac G4 Flat Panel</span>
          <span aria-hidden="true">·</span>
          <span className="text-stone-300/90">
            Mac OS X 10.1.2 Puma · 800MHz G4 · {hud.resolution}
          </span>
        </header>
      )}

      {(hud.bootPhase === 'chime' || hud.bootPhase === 'apple_boot' || hud.bootPhase === 'aqua_welcome' || hud.bootPhase === 'login') && (
        <div className="fixed top-3 right-4 z-20 flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              imacAudio.unlock();
              engineRef.current?.powerOn('verbose');
              syncHud();
            }}
            className="border border-stone-600 bg-stone-900/90 px-2.5 py-1 text-xs text-stone-200 hover:bg-stone-800 whitespace-nowrap"
          >
            Cmd+V Verbose
          </button>
          <button
            type="button"
            onClick={() => {
              imacAudio.unlock();
              engineRef.current?.powerOn('single_user');
              syncHud();
            }}
            className="border border-stone-600 bg-stone-900/90 px-2.5 py-1 text-xs text-stone-200 hover:bg-stone-800 whitespace-nowrap"
          >
            Cmd+S Single-User
          </button>
          <button
            type="button"
            onClick={() => {
              imacAudio.unlock();
              engineRef.current?.skipBootToDesktop();
              syncHud();
            }}
            className="border border-sky-500/80 bg-sky-900/90 px-2.5 py-1 text-xs font-medium text-white hover:bg-sky-800 whitespace-nowrap"
          >
            Skip Boot
          </button>
        </div>
      )}

      {showControlsPanel && (
        <aside
          aria-label="iMac G4 Hardware, Neck & LCD Controls"
          className="fixed bottom-16 right-4 z-30 w-72 border border-stone-600 bg-[#1a1d24]/95 p-3 text-xs text-stone-200 shadow-2xl"
        >
          <div className="mb-2 flex items-center justify-between border-b border-stone-700 pb-1.5 font-semibold text-white">
            <span>iMac G4 Hardware &amp; Neck</span>
            <button
              type="button"
              onClick={() => setShowControlsPanel(false)}
              className="px-1 text-stone-400 hover:text-white"
            >
              ✕
            </button>
          </div>
          <div className="space-y-2.5">
            <label className="block">
              <span className="flex justify-between text-[11px] text-stone-300">
                <span>Chrome Neck Tilt / Height</span>
                <span>{Math.round(hud.neckTilt * 100)}%</span>
              </span>
              <input
                type="range"
                min={-1}
                max={1}
                step={0.05}
                value={hud.neckTilt}
                onChange={(e) => {
                  if (!engineRef.current) return;
                  engineRef.current.prefs.neckTilt = parseFloat(e.target.value);
                  engineRef.current.savePrefs();
                  syncHud();
                }}
                className="w-full accent-sky-400"
              />
            </label>
            <label className="block">
              <span className="flex justify-between text-[11px] text-stone-300">
                <span>Chrome Neck Swivel</span>
                <span>{Math.round(hud.neckSwivel * 45)}°</span>
              </span>
              <input
                type="range"
                min={-1}
                max={1}
                step={0.05}
                value={hud.neckSwivel}
                onChange={(e) => {
                  if (!engineRef.current) return;
                  engineRef.current.prefs.neckSwivel = parseFloat(e.target.value);
                  engineRef.current.savePrefs();
                  syncHud();
                }}
                className="w-full accent-sky-400"
              />
            </label>
            <label className="block">
              <span className="flex justify-between text-[11px] text-stone-300">
                <span>15&quot; LCD Brightness</span>
                <span>{Math.round(hud.lcdBrightness * 100)}%</span>
              </span>
              <input
                type="range"
                min={0.65}
                max={1.35}
                step={0.05}
                value={hud.lcdBrightness}
                onChange={(e) => {
                  if (!engineRef.current) return;
                  engineRef.current.prefs.lcdBrightness = parseFloat(e.target.value);
                  engineRef.current.savePrefs();
                  syncHud();
                }}
                className="w-full accent-sky-400"
              />
            </label>
            <label className="block">
              <span className="flex justify-between text-[11px] text-stone-300">
                <span>15&quot; LCD Contrast</span>
                <span>{Math.round(hud.lcdContrast * 100)}%</span>
              </span>
              <input
                type="range"
                min={0.75}
                max={1.35}
                step={0.05}
                value={hud.lcdContrast}
                onChange={(e) => {
                  if (!engineRef.current) return;
                  engineRef.current.prefs.lcdContrast = parseFloat(e.target.value);
                  engineRef.current.savePrefs();
                  syncHud();
                }}
                className="w-full accent-sky-400"
              />
            </label>
            <label className="block">
              <span className="flex justify-between text-[11px] text-stone-300">
                <span>Pro Speakers Volume</span>
                <span>{hud.volume}%</span>
              </span>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={hud.volume}
                onChange={(e) => {
                  const v = parseInt(e.target.value, 10);
                  imacAudio.setVolume(v);
                  if (engineRef.current) {
                    engineRef.current.prefs.alertVolume = v;
                    engineRef.current.savePrefs();
                  }
                  syncHud();
                }}
                className="w-full accent-amber-400"
              />
            </label>
            <div className="flex gap-1.5 pt-1">
              <button
                type="button"
                onClick={() => {
                  const eng = engineRef.current;
                  if (!eng) return;
                  eng.prefs.startupOs = eng.prefs.startupOs === 'osx' ? 'os9' : 'osx';
                  eng.bootPhase = eng.prefs.startupOs === 'os9' ? 'macos9' : 'desktop';
                  eng.savePrefs();
                  syncHud();
                }}
                className="flex-1 border border-stone-600 bg-stone-800 px-2 py-1 text-[11px] hover:bg-stone-700"
              >
                Startup: {hud.startupOs === 'osx' ? 'OS X 10.1' : 'OS 9.2'}
              </button>
              <button
                type="button"
                onClick={() => {
                  engineRef.current?.triggerKernelPanic();
                  syncHud();
                }}
                className="flex-1 border border-rose-700/80 bg-rose-950/70 px-2 py-1 text-[11px] text-rose-200 hover:bg-rose-900"
              >
                Kernel Panic
              </button>
            </div>
          </div>
        </aside>
      )}

      <div className="fixed bottom-2 left-1/2 z-20 flex -translate-x-1/2 flex-col items-center">
        <button
          type="button"
          onClick={() => setDockCollapsed((v) => !v)}
          aria-expanded={!dockCollapsed}
          aria-label={dockCollapsed ? 'Show Controls' : 'Hide Controls'}
          className="mb-1 flex items-center gap-1 border border-stone-700 bg-[#181b22]/92 px-2.5 py-0.5 text-[10px] font-medium text-stone-300 hover:bg-stone-800 whitespace-nowrap"
        >
          {dockCollapsed ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
          <span>{dockCollapsed ? 'Show Controls' : 'Hide Controls'}</span>
        </button>

        {!dockCollapsed && (
          <nav
            aria-label="iMac G4 & Mac OS X 10.1.2 Controls"
            className="flex items-center justify-center gap-1 border border-stone-700/90 bg-[#161920]/95 px-1.5 py-1 shadow-2xl max-w-[98vw] overflow-x-auto"
          >
            <div className="flex items-center gap-1 border-r border-stone-700 pr-1">
              <button
                type="button"
                onClick={onBackToMenu}
                className="flex items-center gap-1 bg-stone-800/85 px-1.5 py-1 text-[10.5px] font-medium text-stone-200 hover:bg-stone-700 whitespace-nowrap shrink-0"
              >
                <Home className="h-3 w-3" aria-hidden="true" />
                <span>Menu</span>
              </button>
              <Monitor className="mx-0.5 h-3 w-3 text-stone-400 shrink-0" aria-hidden="true" />
              {(
                [
                  { id: 'desk', label: 'Desk POV' },
                  { id: 'lcd', label: 'Lean In' },
                  { id: 'side', label: '3/4 Side' },
                  { id: 'rear', label: 'Rear / Ports' },
                ] as const
              ).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => handleCameraPreset(p.id)}
                  className={`px-1.5 py-1 text-[10.5px] font-medium whitespace-nowrap shrink-0 ${
                    cameraPreset === p.id ? 'bg-[#1d4ed8] text-white' : 'bg-stone-800/85 text-stone-300 hover:bg-stone-700'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1 border-r border-stone-700 pr-1">
              {(
                [
                  { label: 'Finder', app: 'finder' as PumaAppId },
                  { label: 'IE 5.1', app: 'ie' as PumaAppId },
                  { label: 'Sherlock', app: 'sherlock' as PumaAppId },
                  { label: 'iTunes 2', app: 'itunes' as PumaAppId },
                  { label: 'Terminal', app: 'terminal' as PumaAppId },
                  { label: 'Profiler', app: 'profiler' as PumaAppId },
                ]
              ).map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => handleQuickApp(item.app)}
                  className="bg-stone-800/80 px-1.5 py-1 text-[10.5px] font-medium text-stone-200 hover:bg-stone-700 whitespace-nowrap shrink-0"
                >
                  {item.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handleToggleTray}
                title="Open or Close SuperDrive Motorized Tray"
                className="flex items-center gap-1 bg-stone-800/85 px-1.5 py-1 text-[10.5px] font-medium text-sky-200 hover:bg-stone-700 whitespace-nowrap shrink-0"
              >
                <Disc className="h-3 w-3 text-sky-400" aria-hidden="true" />
                <span>Tray: {discLabel}</span>
              </button>
              <button
                type="button"
                onClick={handleCycleDisc}
                title="Insert / Cycle Optical DVD or CD"
                className="bg-stone-800/85 px-1.5 py-1 text-[10.5px] font-medium text-amber-200 hover:bg-stone-700 whitespace-nowrap shrink-0"
              >
                Load Disc
              </button>
              <button
                type="button"
                onClick={handleCycleRes}
                className="bg-stone-800/85 px-1.5 py-1 text-[10.5px] font-medium text-sky-200 hover:bg-stone-700 whitespace-nowrap shrink-0"
              >
                {hud.resolution}
              </button>
              <button
                type="button"
                onClick={() => {
                  const ctrl = controllerRef.current;
                  if (ctrl) {
                    ctrl.setDayMode(!ctrl.isDayMode());
                    syncHud();
                  }
                }}
                className="flex items-center gap-1 bg-stone-800/85 px-1.5 py-1 text-[10.5px] font-medium text-stone-200 hover:bg-stone-700 whitespace-nowrap shrink-0"
              >
                {hud.dayMode ? <Sun className="h-3 w-3 text-amber-300" /> : <Moon className="h-3 w-3 text-indigo-300" />}
                <span>{hud.dayMode ? 'Day' : 'Night'}</span>
              </button>
              <button
                type="button"
                onClick={() => setShowControlsPanel((v) => !v)}
                className={`flex items-center gap-1 px-1.5 py-1 text-[10.5px] font-medium whitespace-nowrap shrink-0 ${
                  showControlsPanel ? 'bg-[#1d4ed8] text-white' : 'bg-stone-800/85 text-stone-200 hover:bg-stone-700'
                }`}
              >
                <Sliders className="h-3 w-3" aria-hidden="true" />
                <span>Tune</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  imacAudio.unlock();
                  engineRef.current?.toggleSleep();
                  syncHud();
                }}
                className={`flex items-center gap-1 px-1.5 py-1 text-[10.5px] font-medium whitespace-nowrap shrink-0 ${
                  hud.bootPhase === 'sleep' ? 'bg-amber-700 text-white' : 'bg-stone-800/85 text-stone-200 hover:bg-stone-700'
                }`}
              >
                <Cpu className="h-3 w-3" aria-hidden="true" />
                <span>{hud.bootPhase === 'sleep' ? 'Wake' : 'Sleep'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  imacAudio.unlock();
                  engineRef.current?.restartComputer('normal');
                  syncHud();
                }}
                className="flex items-center gap-1 bg-stone-800/85 px-1.5 py-1 text-[10.5px] font-medium text-stone-200 hover:bg-stone-700 whitespace-nowrap shrink-0"
              >
                <RotateCcw className="h-3 w-3 text-amber-400" aria-hidden="true" />
                <span>Restart</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  imacAudio.unlock();
                  const eng = engineRef.current;
                  if (!eng) return;
                  if (eng.bootPhase === 'off') eng.powerOn('normal');
                  else eng.requestShutDown();
                  syncHud();
                }}
                className="flex items-center gap-1 bg-stone-800/85 px-1.5 py-1 text-[10.5px] font-medium text-stone-200 hover:bg-stone-700 whitespace-nowrap shrink-0"
              >
                <Power className="h-3 w-3 text-emerald-400" aria-hidden="true" />
                <span>{hud.bootPhase === 'off' ? 'On' : 'Off'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  imacAudio.setMuted(!imacAudio.isMuted());
                  syncHud();
                }}
                aria-label={hud.muted ? 'Unmute Sound' : 'Mute Sound'}
                className="flex items-center gap-1 bg-stone-800/85 px-1.5 py-1 text-[10.5px] font-medium text-stone-200 hover:bg-stone-700 whitespace-nowrap shrink-0"
              >
                {hud.muted ? <VolumeX className="h-3 w-3 text-rose-400" /> : <Volume2 className="h-3 w-3 text-emerald-400" />}
              </button>
            </div>
          </nav>
        )}
      </div>
    </div>
  );
}
