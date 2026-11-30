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
  Sparkles,
  Sun,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { retroAudio } from '../audio/retroAudio';
import { FLOPPY_DISKS, FloppyDiskId, getFloppySpec } from '../os/floppies';
import { Win95Engine } from '../os/win95Engine';
import { AppId, BootPhase, ScreenResolution } from '../os/win95Types';
import { CameraPreset, DeskSceneController } from '../scene/DeskSceneController';

interface HudSnapshot {
  bootPhase: BootPhase;
  windowCount: number;
  activeApp: string;
  wallpaper: string;
  theme: string;
  floppyDisk: FloppyDiskId | null;
  screensaverActive: boolean;
  cursorKind: string;
  muted: boolean;
  turboEnabled: boolean;
  resolution: ScreenResolution;
  dayMode: boolean;
  volume: number;
  crtBrightness: number;
  crtContrast: number;
  crtHPos: number;
  crtVPos: number;
}

interface Win95SimulatorProps {
  autostart: boolean;
  onBackToMenu: () => void;
}

export function Win95Simulator({ autostart, onBackToMenu }: Win95SimulatorProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<Win95Engine | null>(null);
  const controllerRef = useRef<DeskSceneController | null>(null);

  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('desk');
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [showCrtPanel, setShowCrtPanel] = useState(false);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [hud, setHud] = useState<HudSnapshot>({
    bootPhase: autostart ? 'desktop' : 'bios',
    windowCount: 0,
    activeApp: 'none',
    wallpaper: 'teal',
    theme: 'standard',
    floppyDisk: 'doom',
    screensaverActive: false,
    cursorKind: 'default',
    muted: false,
    turboEnabled: true,
    resolution: '800x600',
    dayMode: true,
    volume: retroAudio.getVolume(),
    crtBrightness: 1.0,
    crtContrast: 1.05,
    crtHPos: 0,
    crtVPos: 0,
  });

  const syncHud = useCallback(() => {
    const eng = engineRef.current;
    if (!eng) return;
    setHud((prev) => {
      const next: HudSnapshot = {
        bootPhase: eng.bootPhase,
        windowCount: eng.windows.length,
        activeApp: eng.activeWindow?.app ?? 'none',
        wallpaper: eng.settings.wallpaper,
        theme: eng.settings.theme,
        floppyDisk: eng.floppy.insertedDiskId,
        screensaverActive: eng.screensaverActive,
        cursorKind: eng.cursorKind,
        muted: retroAudio.isMuted(),
        turboEnabled: eng.turboEnabled,
        resolution: eng.settings.resolution,
        dayMode: eng.roomDayMode,
        volume: retroAudio.getVolume(),
        crtBrightness: eng.settings.crtBrightness,
        crtContrast: eng.settings.crtContrast,
        crtHPos: eng.settings.crtHPos,
        crtVPos: eng.settings.crtVPos,
      };
      if (
        prev.bootPhase === next.bootPhase &&
        prev.windowCount === next.windowCount &&
        prev.activeApp === next.activeApp &&
        prev.wallpaper === next.wallpaper &&
        prev.theme === next.theme &&
        prev.floppyDisk === next.floppyDisk &&
        prev.screensaverActive === next.screensaverActive &&
        prev.cursorKind === next.cursorKind &&
        prev.muted === next.muted &&
        prev.turboEnabled === next.turboEnabled &&
        prev.resolution === next.resolution &&
        prev.dayMode === next.dayMode &&
        prev.volume === next.volume &&
        prev.crtBrightness === next.crtBrightness &&
        prev.crtContrast === next.crtContrast &&
        prev.crtHPos === next.crtHPos &&
        prev.crtVPos === next.crtVPos
      ) {
        return prev;
      }
      return next;
    });
  }, []);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const engine = new Win95Engine(autostart);
    engineRef.current = engine;
    syncHud();

    try {
      const controller = new DeskSceneController(mount, engine, syncHud);
      controllerRef.current = controller;
    } catch (err) {
      setWebglError(err instanceof Error ? err.message : 'Unable to initialize 3D WebGL scene.');
    }

    return () => {
      controllerRef.current?.dispose();
      controllerRef.current = null;
      retroAudio.dispose();
    };
  }, [autostart, syncHud]);

  const handleCameraPreset = (preset: CameraPreset) => {
    setCameraPreset(preset);
    controllerRef.current?.setCameraPreset(preset);
  };

  const handleDegauss = () => {
    retroAudio.unlock();
    controllerRef.current?.triggerDegauss();
  };

  const handleToggleTurbo = () => {
    retroAudio.unlock();
    engineRef.current?.toggleTurbo();
    syncHud();
  };

  const handleToggleDayMode = () => {
    retroAudio.unlock();
    const ctrl = controllerRef.current;
    if (!ctrl) return;
    ctrl.setDayMode(!ctrl.isDayMode());
    syncHud();
  };

  const handleCycleResolution = () => {
    retroAudio.unlock();
    const eng = engineRef.current;
    if (!eng) return;
    const order: ScreenResolution[] = ['640x480', '800x600', '1024x768'];
    const next = order[(order.indexOf(eng.settings.resolution) + 1) % order.length];
    eng.setResolution(next);
    syncHud();
  };

  const handleCycleFloppy = () => {
    retroAudio.unlock();
    const eng = engineRef.current;
    if (!eng) return;
    const order: Array<FloppyDiskId | null> = [...FLOPPY_DISKS.map((d) => d.id), null];
    const idx = order.indexOf(eng.floppy.insertedDiskId);
    const nextDisk = order[(idx + 1) % order.length];
    eng.insertFloppyDisk(nextDisk);
    syncHud();
  };

  const handlePower = () => {
    retroAudio.unlock();
    engineRef.current?.powerToggle();
    syncHud();
  };

  const handleReboot = () => {
    retroAudio.unlock();
    engineRef.current?.reboot();
    syncHud();
  };

  const handleToggleMute = () => {
    retroAudio.setMuted(!retroAudio.isMuted());
    syncHud();
  };

  const handleQuickLaunch = (app: AppId, path?: string) => {
    retroAudio.unlock();
    const eng = engineRef.current;
    if (!eng) return;
    if (eng.bootPhase === 'bios' || eng.bootPhase === 'bios_setup' || eng.bootPhase === 'dos_boot' || eng.bootPhase === 'splash') {
      eng.skipBoot();
    } else if (eng.bootPhase === 'off' || eng.bootPhase === 'shutdown') {
      eng.powerToggle();
      eng.skipBoot();
    }
    eng.openApp(app, path ? { path } : undefined);
    syncHud();
  };

  const updateCrtSetting = (key: 'crtBrightness' | 'crtContrast' | 'crtHPos' | 'crtVPos', val: number) => {
    const eng = engineRef.current;
    if (!eng) return;
    eng.settings[key] = val;
    eng.saveSettings();
    syncHud();
  };

  const floppyLabel = hud.floppyDisk ? getFloppySpec(hud.floppyDisk).title : 'Empty';

  return (
    <div
      data-testid="os-root"
      data-machine="win95"
      data-boot-phase={hud.bootPhase}
      data-window-count={hud.windowCount}
      data-active-app={hud.activeApp}
      data-wallpaper={hud.wallpaper}
      data-theme={hud.theme}
      data-floppy={hud.floppyDisk ?? 'none'}
      data-screensaver={hud.screensaverActive ? '1' : '0'}
      data-cursor-kind={hud.cursorKind}
      data-turbo={hud.turboEnabled ? '40' : '25'}
      data-resolution={hud.resolution}
      data-day-mode={hud.dayMode ? 'day' : 'night'}
      className="relative w-full h-full overflow-hidden bg-[#12141a]"
    >
      <div ref={mountRef} data-testid="webgl-viewport" className="fixed inset-0 w-full h-full" />

      {webglError && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-stone-950 p-6 text-center">
          <div className="max-w-md border border-stone-700 bg-stone-900 p-6 text-stone-200">
            <h1 className="text-lg font-semibold">3D Graphics Unavailable</h1>
            <p className="mt-2 text-sm text-stone-400">{webglError}</p>
          </div>
        </div>
      )}

      {cameraPreset !== 'crt' && (
        <header className="pointer-events-none fixed top-3 left-4 z-10 flex items-baseline gap-2 border border-stone-800/80 bg-[#12141a]/78 px-2.5 py-1 text-xs tracking-wide text-stone-200 shadow-lg">
          <span className="font-semibold text-white">GoldStar 486DX · Windows 95</span>
          <span aria-hidden="true">·</span>
          <span className="text-stone-300/90">
            {hud.turboEnabled ? '40MHz Turbo' : '25MHz'} · {hud.resolution} · 15&quot; CRT
          </span>
        </header>
      )}

      {(hud.bootPhase === 'bios' || hud.bootPhase === 'dos_boot' || hud.bootPhase === 'splash') && (
        <div className="fixed top-3 right-4 z-20 flex items-center gap-2">
          {hud.bootPhase === 'bios' && (
            <button
              type="button"
              onClick={() => {
                retroAudio.unlock();
                if (engineRef.current) {
                  engineRef.current.bootPhase = 'bios_setup';
                  engineRef.current.dirty = true;
                  syncHud();
                }
              }}
              className="border border-stone-600 bg-stone-900/90 px-3 py-1.5 text-xs font-medium text-amber-200 hover:bg-stone-800 whitespace-nowrap"
            >
              DEL: BIOS Setup
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              retroAudio.unlock();
              engineRef.current?.skipBoot();
              syncHud();
            }}
            className="border border-stone-600 bg-stone-900/90 px-3 py-1.5 text-xs font-medium text-stone-100 hover:bg-stone-800 whitespace-nowrap"
          >
            Skip Boot to Desktop
          </button>
        </div>
      )}

      {showCrtPanel && (
        <aside
          aria-label="CRT Monitor Picture Controls"
          className="fixed bottom-16 right-4 z-30 w-64 border border-stone-600 bg-[#1a1d24]/95 p-3 text-xs text-stone-200 shadow-2xl"
        >
          <div className="mb-2 flex items-center justify-between border-b border-stone-700 pb-1.5 font-semibold text-white">
            <span>GoldStar CRT Controls</span>
            <button
              type="button"
              onClick={() => setShowCrtPanel(false)}
              className="px-1 text-stone-400 hover:text-white"
            >
              ✕
            </button>
          </div>
          <div className="space-y-2">
            <label className="block">
              <span className="flex justify-between text-[11px] text-stone-300">
                <span>Brightness</span>
                <span>{Math.round(hud.crtBrightness * 100)}%</span>
              </span>
              <input
                type="range"
                min={0.6}
                max={1.4}
                step={0.05}
                value={hud.crtBrightness}
                onChange={(e) => updateCrtSetting('crtBrightness', parseFloat(e.target.value))}
                className="w-full accent-teal-500"
              />
            </label>
            <label className="block">
              <span className="flex justify-between text-[11px] text-stone-300">
                <span>Contrast</span>
                <span>{Math.round(hud.crtContrast * 100)}%</span>
              </span>
              <input
                type="range"
                min={0.7}
                max={1.4}
                step={0.05}
                value={hud.crtContrast}
                onChange={(e) => updateCrtSetting('crtContrast', parseFloat(e.target.value))}
                className="w-full accent-teal-500"
              />
            </label>
            <label className="block">
              <span className="flex justify-between text-[11px] text-stone-300">
                <span>H-Position</span>
                <span>{Math.round(hud.crtHPos * 100)}</span>
              </span>
              <input
                type="range"
                min={-0.06}
                max={0.06}
                step={0.005}
                value={hud.crtHPos}
                onChange={(e) => updateCrtSetting('crtHPos', parseFloat(e.target.value))}
                className="w-full accent-teal-500"
              />
            </label>
            <label className="block">
              <span className="flex justify-between text-[11px] text-stone-300">
                <span>V-Position</span>
                <span>{Math.round(hud.crtVPos * 100)}</span>
              </span>
              <input
                type="range"
                min={-0.06}
                max={0.06}
                step={0.005}
                value={hud.crtVPos}
                onChange={(e) => updateCrtSetting('crtVPos', parseFloat(e.target.value))}
                className="w-full accent-teal-500"
              />
            </label>
            <label className="block">
              <span className="flex justify-between text-[11px] text-stone-300">
                <span>Master Volume</span>
                <span>{hud.volume}%</span>
              </span>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={hud.volume}
                onChange={(e) => {
                  retroAudio.setVolume(parseInt(e.target.value, 10));
                  syncHud();
                }}
                className="w-full accent-amber-400"
              />
            </label>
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
            aria-label="PC & Camera Controls"
            className="flex items-center justify-center gap-1 border border-stone-700/90 bg-[#161920]/94 px-1.5 py-1 shadow-2xl max-w-[98vw] overflow-x-auto"
          >
            <div className="flex items-center gap-1 border-r border-stone-700 pr-1">
              <button
                type="button"
                onClick={onBackToMenu}
                className="flex items-center gap-1 bg-stone-800/80 px-1.5 py-1 text-[10.5px] font-medium text-stone-200 hover:bg-stone-700 whitespace-nowrap shrink-0"
              >
                <Home className="h-3 w-3 text-stone-300" aria-hidden="true" />
                <span>Menu</span>
              </button>
              <Monitor className="mx-0.5 h-3 w-3 text-stone-400 shrink-0" aria-hidden="true" />
              {(
                [
                  { id: 'desk', label: 'Desk POV' },
                  { id: 'crt', label: 'Lean In' },
                  { id: 'overview', label: 'Wide' },
                ] as const
              ).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => handleCameraPreset(p.id)}
                  className={`px-1.5 py-1 text-[10.5px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                    cameraPreset === p.id
                      ? 'bg-[#008080] text-white'
                      : 'bg-stone-800/80 text-stone-300 hover:bg-stone-700 hover:text-white'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1 border-r border-stone-700 pr-1">
              {(
                [
                  { label: 'My PC', app: 'explorer' as AppId, path: 'MY_COMPUTER' },
                  { label: 'IE3', app: 'netscape' as AppId },
                  { label: 'Paint', app: 'paint' as AppId },
                  { label: 'Solitaire', app: 'solitaire' as AppId },
                  { label: 'Mines', app: 'minesweeper' as AppId },
                  { label: 'WordPad', app: 'wordpad' as AppId },
                  { label: 'DOS', app: 'dos' as AppId },
                  { label: 'Themes', app: 'display' as AppId },
                ]
              ).map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => handleQuickLaunch(item.app, item.path)}
                  className="bg-stone-800/75 px-1.5 py-1 text-[10.5px] font-medium text-stone-200 hover:bg-stone-700 hover:text-white whitespace-nowrap shrink-0"
                >
                  {item.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handleCycleFloppy}
                title="Swap 3.5-inch Floppy Disk in Drive A:"
                className="flex items-center gap-1 bg-stone-800/80 px-1.5 py-1 text-[10.5px] font-medium text-amber-200 hover:bg-stone-700 whitespace-nowrap shrink-0"
              >
                <Disc className="h-3 w-3 text-amber-400" aria-hidden="true" />
                <span>A: {floppyLabel}</span>
              </button>
              <button
                type="button"
                onClick={handleToggleTurbo}
                title="Toggle 486 Turbo Speed (40 MHz / 25 MHz)"
                className={`flex items-center gap-1 px-1.5 py-1 text-[10.5px] font-medium whitespace-nowrap shrink-0 ${
                  hud.turboEnabled
                    ? 'bg-emerald-800/80 text-emerald-200 hover:bg-emerald-700'
                    : 'bg-stone-800/80 text-stone-300 hover:bg-stone-700'
                }`}
              >
                <Cpu className="h-3 w-3" aria-hidden="true" />
                <span>Turbo {hud.turboEnabled ? '40' : '25'}</span>
              </button>
              <button
                type="button"
                onClick={handleCycleResolution}
                title="Switch CRT SVGA Resolution"
                className="bg-stone-800/80 px-1.5 py-1 text-[10.5px] font-medium text-sky-200 hover:bg-stone-700 whitespace-nowrap shrink-0"
              >
                {hud.resolution}
              </button>
              <button
                type="button"
                onClick={handleToggleDayMode}
                title="Toggle Bedroom Day / Night Lighting"
                className="flex items-center gap-1 bg-stone-800/80 px-1.5 py-1 text-[10.5px] font-medium text-stone-200 hover:bg-stone-700 whitespace-nowrap shrink-0"
              >
                {hud.dayMode ? <Sun className="h-3 w-3 text-amber-300" /> : <Moon className="h-3 w-3 text-indigo-300" />}
                <span>{hud.dayMode ? 'Day' : 'Night'}</span>
              </button>
              <button
                type="button"
                onClick={() => setShowCrtPanel((v) => !v)}
                aria-label="CRT Picture Controls"
                className={`flex items-center gap-1 px-1.5 py-1 text-[10.5px] font-medium whitespace-nowrap shrink-0 ${
                  showCrtPanel ? 'bg-teal-700 text-white' : 'bg-stone-800/80 text-stone-200 hover:bg-stone-700'
                }`}
              >
                <Sliders className="h-3 w-3" aria-hidden="true" />
                <span>Picture</span>
              </button>
              <button
                type="button"
                onClick={handleDegauss}
                className="flex items-center gap-1 bg-stone-800/80 px-1.5 py-1 text-[10.5px] font-medium text-stone-200 hover:bg-stone-700 whitespace-nowrap shrink-0"
              >
                <Sparkles className="h-3 w-3 text-teal-400" aria-hidden="true" />
                <span>Degauss</span>
              </button>
              <button
                type="button"
                onClick={handleReboot}
                aria-label="Reset 486 PC"
                className="flex items-center gap-1 bg-stone-800/80 px-1.5 py-1 text-[10.5px] font-medium text-stone-200 hover:bg-stone-700 whitespace-nowrap shrink-0"
              >
                <RotateCcw className="h-3 w-3 text-amber-400" aria-hidden="true" />
                <span>Reset</span>
              </button>
              <button
                type="button"
                onClick={handlePower}
                aria-label={hud.bootPhase === 'off' ? 'Power On PC' : 'Power Off PC'}
                className={`flex items-center gap-1 px-1.5 py-1 text-[10.5px] font-medium whitespace-nowrap shrink-0 ${
                  hud.bootPhase === 'off'
                    ? 'bg-emerald-700 text-white hover:bg-emerald-600'
                    : 'bg-stone-800/80 text-stone-200 hover:bg-stone-700'
                }`}
              >
                <Power className="h-3 w-3" aria-hidden="true" />
                <span>{hud.bootPhase === 'off' ? 'Power On' : 'Power'}</span>
              </button>
              <button
                type="button"
                onClick={handleToggleMute}
                aria-label={hud.muted ? 'Unmute Sound' : 'Mute Sound'}
                className="flex items-center gap-1 bg-stone-800/80 px-1.5 py-1 text-[10.5px] font-medium text-stone-200 hover:bg-stone-700 whitespace-nowrap shrink-0"
              >
                {hud.muted ? (
                  <VolumeX className="h-3 w-3 text-rose-400" aria-hidden="true" />
                ) : (
                  <Volume2 className="h-3 w-3 text-emerald-400" aria-hidden="true" />
                )}
                <span>{hud.muted ? 'Muted' : `${hud.volume}%`}</span>
              </button>
            </div>
          </nav>
        )}
      </div>
    </div>
  );
}
