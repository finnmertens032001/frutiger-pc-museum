import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Cpu,
  Disc,
  Home,
  Monitor,
  Moon,
  Palette,
  Power,
  RotateCcw,
  Sliders,
  Sparkles,
  Sun,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { imacAudio } from '../audio/imacAudio';
import { PantherEngine } from '../panther/pantherEngine';
import {
  IMAC_COLORS,
  ImacColorId,
  OpticalDiscId,
  PantherAccountId,
  PantherAppId,
  PantherBootPhase,
  PantherResolution,
} from '../panther/pantherTypes';
import { OPTICAL_DISCS } from '../panther/pantherVfs';
import { ImacCameraPreset, ImacSceneController } from '../scene/ImacSceneController';

interface ImacHudSnapshot {
  bootPhase: PantherBootPhase;
  windowCount: number;
  activeApp: string;
  imacColor: ImacColorId;
  resolution: PantherResolution;
  dayMode: boolean;
  opticalDisc: OpticalDiscId;
  account: PantherAccountId;
  startupOs: 'osx' | 'os9';
  performanceMode: boolean;
  muted: boolean;
  volume: number;
  crtBrightness: number;
  crtContrast: number;
}

interface ImacSimulatorProps {
  autostart: boolean;
  onBackToMenu: () => void;
}

export function ImacSimulator({ autostart, onBackToMenu }: ImacSimulatorProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<PantherEngine | null>(null);
  const controllerRef = useRef<ImacSceneController | null>(null);

  const [cameraPreset, setCameraPreset] = useState<ImacCameraPreset>('desk');
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [showControlsPanel, setShowControlsPanel] = useState(false);
  const [webglError, setWebglError] = useState<string | null>(null);

  const [hud, setHud] = useState<ImacHudSnapshot>({
    bootPhase: autostart ? 'desktop' : 'chime',
    windowCount: 0,
    activeApp: 'none',
    imacColor: 'ruby',
    resolution: '800x600',
    dayMode: true,
    opticalDisc: null,
    account: 'alex',
    startupOs: 'osx',
    performanceMode: false,
    muted: false,
    volume: imacAudio.getVolume(),
    crtBrightness: 1.0,
    crtContrast: 1.04,
  });

  const syncHud = useCallback(() => {
    const eng = engineRef.current;
    if (!eng) return;
    const active = eng.windows.find((w) => w.id === eng.activeWindowId);
    setHud((prev) => {
      const next: ImacHudSnapshot = {
        bootPhase: eng.bootPhase,
        windowCount: eng.windows.length,
        activeApp: active?.app ?? 'none',
        imacColor: eng.prefs.imacColor,
        resolution: eng.prefs.resolution,
        dayMode: eng.roomDayMode,
        opticalDisc: eng.opticalDisc,
        account: eng.activeAccount,
        startupOs: eng.prefs.startupOs,
        performanceMode: eng.prefs.performanceMode,
        muted: imacAudio.isMuted(),
        volume: imacAudio.getVolume(),
        crtBrightness: eng.prefs.crtBrightness,
        crtContrast: eng.prefs.crtContrast,
      };
      if (
        prev.bootPhase === next.bootPhase &&
        prev.windowCount === next.windowCount &&
        prev.activeApp === next.activeApp &&
        prev.imacColor === next.imacColor &&
        prev.resolution === next.resolution &&
        prev.dayMode === next.dayMode &&
        prev.opticalDisc === next.opticalDisc &&
        prev.account === next.account &&
        prev.startupOs === next.startupOs &&
        prev.performanceMode === next.performanceMode &&
        prev.muted === next.muted &&
        prev.volume === next.volume &&
        prev.crtBrightness === next.crtBrightness &&
        prev.crtContrast === next.crtContrast
      ) {
        return prev;
      }
      return next;
    });
  }, []);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    const engine = new PantherEngine(autostart);
    engineRef.current = engine;
    syncHud();
    try {
      const controller = new ImacSceneController(mount, engine, syncHud);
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

  const handleCameraPreset = (p: ImacCameraPreset) => {
    setCameraPreset(p);
    controllerRef.current?.setCameraPreset(p);
  };

  const handleCycleColor = () => {
    const eng = engineRef.current;
    if (!eng) return;
    const ids = IMAC_COLORS.map((c) => c.id);
    const next = ids[(ids.indexOf(eng.prefs.imacColor) + 1) % ids.length];
    eng.setImacColor(next);
    controllerRef.current?.applyImacColor(next);
    syncHud();
  };

  const handleCycleDisc = () => {
    imacAudio.unlock();
    const eng = engineRef.current;
    if (!eng) return;
    const order: OpticalDiscId[] = ['panther_cd', 'itunes_mix', 'ilife_dvd', null];
    const next = order[(order.indexOf(eng.opticalDisc) + 1) % order.length];
    eng.insertOpticalDisc(next);
    syncHud();
  };

  const handleCycleRes = () => {
    const eng = engineRef.current;
    if (!eng) return;
    const order: PantherResolution[] = ['640x480', '800x600', '1024x768'];
    eng.setResolution(order[(order.indexOf(eng.prefs.resolution) + 1) % order.length]);
    syncHud();
  };

  const handleQuickApp = (app: PantherAppId, opts?: { pane?: string; path?: string }) => {
    imacAudio.unlock();
    const eng = engineRef.current;
    if (!eng) return;
    if (eng.bootPhase !== 'desktop') eng.skipBootToDesktop();
    eng.openApp(app, opts);
    syncHud();
  };

  const colorLabel = IMAC_COLORS.find((c) => c.id === hud.imacColor)?.label ?? 'Ruby';
  const discObj = hud.opticalDisc ? OPTICAL_DISCS.find((d) => d.id === hud.opticalDisc) : null;
  const discLabel = discObj ? discObj.volumeName.split(' ')[0] : 'Empty';

  return (
    <div
      data-testid="os-root"
      data-machine="imac"
      data-boot-phase={hud.bootPhase}
      data-imac-color={hud.imacColor}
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

      {cameraPreset !== 'crt' && (
        <header className="pointer-events-none fixed top-3 left-4 z-10 flex items-baseline gap-2 border border-stone-800/80 bg-[#12141a]/82 px-2.5 py-1 text-xs tracking-wide text-stone-200 shadow-lg">
          <span className="font-semibold text-rose-300">iMac G3 ({colorLabel})</span>
          <span aria-hidden="true">·</span>
          <span className="text-stone-300/90">
            Mac OS X 10.3.9 Panther · 400MHz G3 · {hud.resolution}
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
              engineRef.current?.powerOn('option');
              syncHud();
            }}
            className="border border-stone-600 bg-stone-900/90 px-2.5 py-1 text-xs text-amber-200 hover:bg-stone-800 whitespace-nowrap"
          >
            Option Boot
          </button>
          <button
            type="button"
            onClick={() => {
              imacAudio.unlock();
              engineRef.current?.skipBootToDesktop();
              syncHud();
            }}
            className="border border-rose-500/80 bg-rose-950/90 px-2.5 py-1 text-xs font-medium text-white hover:bg-rose-900 whitespace-nowrap"
          >
            Skip Boot
          </button>
        </div>
      )}

      {showControlsPanel && (
        <aside
          aria-label="iMac Hardware & CRT Controls"
          className="fixed bottom-16 right-4 z-30 w-68 border border-stone-600 bg-[#1a1d24]/95 p-3 text-xs text-stone-200 shadow-2xl"
        >
          <div className="mb-2 flex items-center justify-between border-b border-stone-700 pb-1.5 font-semibold text-white">
            <span>iMac G3 Hardware &amp; CRT</span>
            <button
              type="button"
              onClick={() => setShowControlsPanel(false)}
              className="px-1 text-stone-400 hover:text-white"
            >
              ✕
            </button>
          </div>
          <div className="space-y-2.5">
            <div>
              <span className="mb-1 block text-[11px] text-stone-300">Translucent Case Color</span>
              <div className="flex gap-1">
                {IMAC_COLORS.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      engineRef.current?.setImacColor(c.id);
                      controllerRef.current?.applyImacColor(c.id);
                      syncHud();
                    }}
                    className={`flex-1 border px-1 py-1 text-[10px] font-medium ${
                      hud.imacColor === c.id ? 'border-white bg-stone-700 text-white' : 'border-stone-700 bg-stone-800 text-stone-300'
                    }`}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex gap-1.5">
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
                Startup: {hud.startupOs === 'osx' ? 'OS X 10.3' : 'OS 9.2'}
              </button>
              <button
                type="button"
                onClick={() => {
                  const eng = engineRef.current;
                  if (!eng) return;
                  eng.prefs.performanceMode = !eng.prefs.performanceMode;
                  eng.savePrefs();
                  syncHud();
                }}
                className="flex-1 border border-stone-600 bg-stone-800 px-2 py-1 text-[11px] hover:bg-stone-700"
              >
                {hud.performanceMode ? 'Snappy CPU' : '400MHz G3'}
              </button>
            </div>

            <label className="block">
              <span className="flex justify-between text-[11px] text-stone-300">
                <span>CRT Brightness</span>
                <span>{Math.round(hud.crtBrightness * 100)}%</span>
              </span>
              <input
                type="range"
                min={0.65}
                max={1.35}
                step={0.05}
                value={hud.crtBrightness}
                onChange={(e) => {
                  if (!engineRef.current) return;
                  engineRef.current.prefs.crtBrightness = parseFloat(e.target.value);
                  engineRef.current.savePrefs();
                  syncHud();
                }}
                className="w-full accent-rose-500"
              />
            </label>
            <label className="block">
              <span className="flex justify-between text-[11px] text-stone-300">
                <span>CRT Contrast</span>
                <span>{Math.round(hud.crtContrast * 100)}%</span>
              </span>
              <input
                type="range"
                min={0.75}
                max={1.35}
                step={0.05}
                value={hud.crtContrast}
                onChange={(e) => {
                  if (!engineRef.current) return;
                  engineRef.current.prefs.crtContrast = parseFloat(e.target.value);
                  engineRef.current.savePrefs();
                  syncHud();
                }}
                className="w-full accent-rose-500"
              />
            </label>
            <label className="block">
              <span className="flex justify-between text-[11px] text-stone-300">
                <span>Speaker Volume</span>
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
                onClick={() => handleQuickApp('icongallery')}
                className="flex-1 border border-stone-600 bg-stone-800 px-2 py-1 text-[11px] text-sky-200 hover:bg-stone-700"
              >
                Icon Gallery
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
            aria-label="iMac G3 & Panther Controls"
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
                  { id: 'crt', label: 'Lean In' },
                  { id: 'ports', label: 'Side Ports' },
                  { id: 'rear', label: 'Rear / Top' },
                ] as const
              ).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => handleCameraPreset(p.id)}
                  className={`px-1.5 py-1 text-[10.5px] font-medium whitespace-nowrap shrink-0 ${
                    cameraPreset === p.id ? 'bg-[#b31235] text-white' : 'bg-stone-800/85 text-stone-300 hover:bg-stone-700'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1 border-r border-stone-700 pr-1">
              {(
                [
                  { label: 'Finder', app: 'finder' as PantherAppId },
                  { label: 'Safari', app: 'safari' as PantherAppId },
                  { label: 'iTunes', app: 'itunes' as PantherAppId },
                  { label: 'Terminal', app: 'terminal' as PantherAppId },
                  { label: 'Prefs', app: 'sysprefs' as PantherAppId },
                  { label: 'Profiler', app: 'systemprofiler' as PantherAppId },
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
                onClick={handleCycleColor}
                title="Cycle iMac G3 Translucent Color"
                className="flex items-center gap-1 bg-stone-800/85 px-1.5 py-1 text-[10.5px] font-medium text-rose-200 hover:bg-stone-700 whitespace-nowrap shrink-0"
              >
                <Palette className="h-3 w-3 text-rose-400" aria-hidden="true" />
                <span>{colorLabel}</span>
              </button>
              <button
                type="button"
                onClick={handleCycleDisc}
                title="Insert / Eject Slot-Loading CD or DVD"
                className="flex items-center gap-1 bg-stone-800/85 px-1.5 py-1 text-[10.5px] font-medium text-amber-200 hover:bg-stone-700 whitespace-nowrap shrink-0"
              >
                <Disc className="h-3 w-3 text-amber-400" aria-hidden="true" />
                <span>Slot: {discLabel}</span>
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
                  showControlsPanel ? 'bg-[#b31235] text-white' : 'bg-stone-800/85 text-stone-200 hover:bg-stone-700'
                }`}
              >
                <Sliders className="h-3 w-3" aria-hidden="true" />
                <span>Tune</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  imacAudio.unlock();
                  controllerRef.current?.triggerDegauss();
                }}
                className="flex items-center gap-1 bg-stone-800/85 px-1.5 py-1 text-[10.5px] font-medium text-stone-200 hover:bg-stone-700 whitespace-nowrap shrink-0"
              >
                <Sparkles className="h-3 w-3 text-sky-400" aria-hidden="true" />
                <span>Degauss</span>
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
