import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Disc,
  Home,
  Monitor,
  Power,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { macAudio } from '../audio/macAudio';
import { MacEngine } from '../mac/macEngine';
import { MacAppId, MacBootPhase, MacFloppyId, MacPhosphorTint } from '../mac/macTypes';
import { getMacFloppySpec, MAC_FLOPPY_DISKS } from '../mac/macVfs';
import { MacCameraPreset, MacSceneController } from '../scene/MacSceneController';

interface MacHudSnapshot {
  bootPhase: MacBootPhase;
  windowCount: number;
  activeApp: string;
  floppyDisk: MacFloppyId | null;
  bombActive: boolean;
  multiFinder: boolean;
  trashFull: boolean;
  muted: boolean;
  brightness: number;
  contrast: number;
  scanlines: number;
  curvature: number;
  phosphorGlow: number;
  sharpness: number;
  phosphorTint: MacPhosphorTint;
}

interface MacSimulatorProps {
  autostart: boolean;
  onBackToMenu: () => void;
}

export function MacSimulator({ autostart, onBackToMenu }: MacSimulatorProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<MacEngine | null>(null);
  const controllerRef = useRef<MacSceneController | null>(null);

  const [cameraPreset, setCameraPreset] = useState<MacCameraPreset>('desk');
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [crtPanelOpen, setCrtPanelOpen] = useState(false);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [hud, setHud] = useState<MacHudSnapshot>({
    bootPhase: autostart ? 'desktop' : 'startup',
    windowCount: 0,
    activeApp: 'none',
    floppyDisk: 'sys6_tools',
    bombActive: false,
    multiFinder: false,
    trashFull: false,
    muted: false,
    brightness: 1.0,
    contrast: 1.06,
    scanlines: 0.18,
    curvature: 0.35,
    phosphorGlow: 0.06,
    sharpness: 0.85,
    phosphorTint: 'p4',
  });

  const syncHud = useCallback(() => {
    const eng = engineRef.current;
    if (!eng) return;
    setHud((prev) => {
      const next: MacHudSnapshot = {
        bootPhase: eng.bootPhase,
        windowCount: eng.windows.length,
        activeApp: eng.activeWindow?.app ?? 'none',
        floppyDisk: eng.floppy.insertedDiskId,
        bombActive: Boolean(eng.bombError),
        multiFinder: eng.settings.multiFinder,
        trashFull: eng.isTrashFull(),
        muted: macAudio.isMuted(),
        brightness: eng.settings.brightness,
        contrast: eng.settings.contrast,
        scanlines: eng.settings.scanlines,
        curvature: eng.settings.curvature,
        phosphorGlow: eng.settings.phosphorGlow,
        sharpness: eng.settings.sharpness,
        phosphorTint: eng.settings.phosphorTint,
      };
      if (
        prev.bootPhase === next.bootPhase &&
        prev.windowCount === next.windowCount &&
        prev.activeApp === next.activeApp &&
        prev.floppyDisk === next.floppyDisk &&
        prev.bombActive === next.bombActive &&
        prev.multiFinder === next.multiFinder &&
        prev.trashFull === next.trashFull &&
        prev.muted === next.muted &&
        prev.brightness === next.brightness &&
        prev.contrast === next.contrast &&
        prev.scanlines === next.scanlines &&
        prev.curvature === next.curvature &&
        prev.phosphorGlow === next.phosphorGlow &&
        prev.sharpness === next.sharpness &&
        prev.phosphorTint === next.phosphorTint
      ) {
        return prev;
      }
      return next;
    });
  }, []);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const engine = new MacEngine(autostart);
    engineRef.current = engine;
    syncHud();

    try {
      const controller = new MacSceneController(mount, engine, syncHud);
      controllerRef.current = controller;
    } catch (err) {
      setWebglError(err instanceof Error ? err.message : 'Unable to initialize 3D WebGL scene.');
    }

    return () => {
      controllerRef.current?.dispose();
      controllerRef.current = null;
      macAudio.dispose();
    };
  }, [autostart, syncHud]);

  const handleCameraPreset = (preset: MacCameraPreset) => {
    setCameraPreset(preset);
    controllerRef.current?.setCameraPreset(preset);
  };

  const handleCycleFloppy = () => {
    macAudio.unlock();
    const eng = engineRef.current;
    if (!eng) return;
    const order: Array<MacFloppyId | null> = [...MAC_FLOPPY_DISKS.map((d) => d.id), null];
    const idx = order.indexOf(eng.floppy.insertedDiskId);
    const nextDisk = order[(idx + 1) % order.length];
    if (nextDisk) eng.insertFloppyDisk(nextDisk);
    else eng.ejectFloppyDisk();
    syncHud();
  };

  const handlePower = () => {
    macAudio.unlock();
    engineRef.current?.powerSwitchToggle();
    syncHud();
  };

  const handleReboot = () => {
    macAudio.unlock();
    engineRef.current?.reboot();
    syncHud();
  };

  const handleBombTest = () => {
    macAudio.unlock();
    const eng = engineRef.current;
    if (!eng) return;
    if (eng.bootPhase !== 'desktop') eng.skipBoot();
    eng.triggerBombCrash(2, 'Sorry, a system error occurred.');
    syncHud();
  };

  const handleToggleMute = () => {
    macAudio.setMuted(!macAudio.isMuted());
    syncHud();
  };

  const handleQuickLaunch = (app: MacAppId, folderPath?: string) => {
    macAudio.unlock();
    const eng = engineRef.current;
    if (!eng) return;
    if (eng.bootPhase === 'startup' || eng.bootPhase === 'happymac' || eng.bootPhase === 'welcome') {
      eng.skipBoot();
    } else if (eng.bootPhase === 'off' || eng.bootPhase === 'shutdown') {
      eng.powerSwitchToggle();
      eng.skipBoot();
    }
    if (app === 'finder' && folderPath) {
      eng.openFolder(folderPath);
    } else {
      eng.openApp(app);
    }
    syncHud();
  };

  const updateCrt = (
    partial: Parameters<MacEngine['adjustCrtSettings']>[0]
  ) => {
    engineRef.current?.adjustCrtSettings(partial);
    syncHud();
  };

  const handleDegauss = () => {
    macAudio.unlock();
    macAudio.playKeyClick(true);
    controllerRef.current?.triggerDegauss();
  };

  const handleResetCrt = () => {
    macAudio.unlock();
    macAudio.playKeyClick(false);
    engineRef.current?.resetCrtSettings();
    syncHud();
  };

  const floppyLabel = hud.floppyDisk ? getMacFloppySpec(hud.floppyDisk).labelTitle : 'Empty';

  return (
    <div
      data-testid="os-root"
      data-machine="mac"
      data-boot-phase={hud.bootPhase}
      data-window-count={hud.windowCount}
      data-active-app={hud.activeApp}
      data-floppy={hud.floppyDisk ?? 'none'}
      data-bomb={hud.bombActive ? '1' : '0'}
      data-multifinder={hud.multiFinder ? '1' : '0'}
      data-trash-full={hud.trashFull ? '1' : '0'}
      data-crt-tint={hud.phosphorTint}
      data-crt-brightness={hud.brightness.toFixed(2)}
      data-crt-sharpness={hud.sharpness.toFixed(2)}
      data-crt-scanlines={hud.scanlines.toFixed(2)}
      className="relative w-full h-full overflow-hidden bg-[#12141a]"
    >
      <div
        ref={mountRef}
        data-testid="webgl-viewport"
        className="fixed inset-0 w-full h-full"
      />

      {webglError && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-stone-950 p-6 text-center">
          <div className="max-w-md border border-stone-700 bg-stone-900 p-6 text-stone-200">
            <h1 className="text-lg font-semibold">3D Graphics Unavailable</h1>
            <p className="mt-2 text-sm text-stone-400">{webglError}</p>
          </div>
        </div>
      )}

      {cameraPreset !== 'crt' && (
        <header className="pointer-events-none fixed top-3 left-4 z-10 flex items-baseline gap-2.5 text-xs tracking-wide text-stone-200/90">
          <span className="font-semibold text-white">Macintosh Plus POV</span>
          <span aria-hidden="true">·</span>
          <span className="text-stone-300/80">System 6.0.8 · 1MB RAM · 9&quot; 512x342 B&amp;W CRT</span>
        </header>
      )}

      {(hud.bootPhase === 'startup' || hud.bootPhase === 'happymac' || hud.bootPhase === 'welcome') && (
        <div className="fixed top-3 right-4 z-20">
          <button
            type="button"
            onClick={() => {
              macAudio.unlock();
              engineRef.current?.skipBoot();
              syncHud();
            }}
            className="border border-stone-500 bg-stone-900/90 px-3 py-1.5 text-xs font-medium text-stone-100 hover:bg-stone-800 focus-visible:outline-2 focus-visible:outline-amber-400 whitespace-nowrap"
          >
            Skip Boot to Finder
          </button>
        </div>
      )}

      {crtPanelOpen && (
        <aside
          aria-label="Macintosh Plus CRT Emulation Controls"
          className="fixed bottom-14 right-3 z-20 w-72 border border-stone-700/95 bg-[#161920]/96 p-3 text-xs text-stone-200 shadow-2xl"
        >
          <div className="mb-2.5 flex items-center justify-between border-b border-stone-700/80 pb-1.5">
            <span className="font-semibold tracking-wide text-stone-100">CRT Emulation</span>
            <button
              type="button"
              onClick={() => setCrtPanelOpen(false)}
              aria-label="Close CRT Controls"
              className="p-0.5 text-stone-400 hover:text-white focus-visible:outline-2 focus-visible:outline-amber-400"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="space-y-2">
            {(
              [
                {
                  id: 'brightness',
                  label: 'Brightness',
                  min: 0.55,
                  max: 1.35,
                  step: 0.02,
                  value: hud.brightness,
                  display: `${Math.round(hud.brightness * 100)}%`,
                  onChange: (v: number) => updateCrt({ brightness: v }),
                },
                {
                  id: 'contrast',
                  label: 'Contrast',
                  min: 0.65,
                  max: 1.45,
                  step: 0.02,
                  value: hud.contrast,
                  display: `${Math.round(hud.contrast * 100)}%`,
                  onChange: (v: number) => updateCrt({ contrast: v }),
                },
                {
                  id: 'sharpness',
                  label: '1-Bit Crispness',
                  min: 0,
                  max: 1,
                  step: 0.05,
                  value: hud.sharpness,
                  display: `${Math.round(hud.sharpness * 100)}%`,
                  onChange: (v: number) => updateCrt({ sharpness: v }),
                },
                {
                  id: 'scanlines',
                  label: 'Scanlines',
                  min: 0,
                  max: 1,
                  step: 0.02,
                  value: hud.scanlines,
                  display: `${Math.round(hud.scanlines * 100)}%`,
                  onChange: (v: number) => updateCrt({ scanlines: v }),
                },
                {
                  id: 'curvature',
                  label: 'CRT Curvature',
                  min: 0,
                  max: 1,
                  step: 0.05,
                  value: hud.curvature,
                  display: `${Math.round(hud.curvature * 100)}%`,
                  onChange: (v: number) => updateCrt({ curvature: v }),
                },
                {
                  id: 'glow',
                  label: 'Phosphor Bloom',
                  min: 0,
                  max: 1,
                  step: 0.02,
                  value: hud.phosphorGlow,
                  display: `${Math.round(hud.phosphorGlow * 100)}%`,
                  onChange: (v: number) => updateCrt({ phosphorGlow: v }),
                },
              ] as const
            ).map((ctrl) => (
              <div key={ctrl.id} className="space-y-0.5">
                <div className="flex items-center justify-between text-[11px]">
                  <label htmlFor={`mac-crt-${ctrl.id}`} className="text-stone-300">
                    {ctrl.label}
                  </label>
                  <span className="font-mono text-[10px] text-amber-200/90">{ctrl.display}</span>
                </div>
                <input
                  id={`mac-crt-${ctrl.id}`}
                  aria-label={ctrl.label}
                  type="range"
                  min={ctrl.min}
                  max={ctrl.max}
                  step={ctrl.step}
                  value={ctrl.value}
                  onChange={(e) => ctrl.onChange(Number(e.target.value))}
                  className="h-1.5 w-full cursor-pointer accent-amber-400"
                />
              </div>
            ))}

            <div className="pt-1">
              <div className="mb-1 text-[11px] text-stone-300">Phosphor Tint</div>
              <div className="grid grid-cols-3 gap-1">
                {(
                  [
                    { id: 'p4', label: 'P4 White' },
                    { id: 'warm', label: 'Warm Ivory' },
                    { id: 'cool', label: 'Cool Studio' },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => updateCrt({ phosphorTint: t.id })}
                    className={`px-1.5 py-1 text-[10px] font-medium transition-colors ${
                      hud.phosphorTint === t.id
                        ? 'bg-amber-400 text-stone-950'
                        : 'bg-stone-800 text-stone-300 hover:bg-stone-700'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-1.5 border-t border-stone-700/80 pt-2">
              <button
                type="button"
                onClick={handleDegauss}
                className="flex flex-1 items-center justify-center gap-1 bg-stone-800 px-2 py-1 text-[11px] font-medium text-stone-100 hover:bg-stone-700 focus-visible:outline-2 focus-visible:outline-amber-400"
              >
                <Sparkles className="h-3 w-3 text-amber-300" aria-hidden="true" />
                <span>Degauss</span>
              </button>
              <button
                type="button"
                onClick={handleResetCrt}
                className="flex flex-1 items-center justify-center gap-1 bg-stone-800 px-2 py-1 text-[11px] font-medium text-stone-200 hover:bg-stone-700 focus-visible:outline-2 focus-visible:outline-amber-400"
              >
                <RotateCcw className="h-3 w-3 text-stone-300" aria-hidden="true" />
                <span>Reset CRT</span>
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
          className="mb-1 flex items-center gap-1 border border-stone-700 bg-[#181b22]/92 px-2.5 py-0.5 text-[10px] font-medium text-stone-300 hover:bg-stone-800 focus-visible:outline-2 focus-visible:outline-amber-400 whitespace-nowrap"
        >
          {dockCollapsed ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
          <span>{dockCollapsed ? 'Show Controls' : 'Hide Controls'}</span>
        </button>

        {!dockCollapsed && (
          <nav
            aria-label="Macintosh Plus & Camera Controls"
            className="flex items-center justify-center gap-1 border border-stone-700/90 bg-[#161920]/94 px-1.5 py-1 shadow-2xl max-w-[98vw] overflow-x-auto"
          >
            <div className="flex items-center gap-0.5 border-r border-stone-700 pr-1">
              <button
                type="button"
                onClick={onBackToMenu}
                className="flex items-center gap-1 bg-stone-800/80 px-1.5 py-1 text-[10.5px] font-medium text-stone-200 hover:bg-stone-700 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-amber-400"
              >
                <Home className="h-3 w-3 text-stone-300" aria-hidden="true" />
                <span>Menu</span>
              </button>
              <Monitor className="mx-0.5 h-3 w-3 text-stone-400 shrink-0" aria-hidden="true" />
              {(
                [
                  { id: 'desk', label: 'Desk POV' },
                  { id: 'crt', label: 'Lean In' },
                  { id: 'side', label: '3/4 Side' },
                  { id: 'rear', label: 'Rear / Top' },
                ] as const
              ).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => handleCameraPreset(p.id)}
                  className={`px-1.5 py-1 text-[10.5px] font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-amber-400 ${
                    cameraPreset === p.id
                      ? 'bg-stone-200 text-stone-950'
                      : 'bg-stone-800/80 text-stone-300 hover:bg-stone-700 hover:text-white'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-0.5 border-r border-stone-700 pr-1">
              {(
                [
                  { label: 'Mac HD', app: 'finder' as MacAppId, folder: 'Macintosh HD' },
                  { label: 'MacPaint', app: 'macpaint' as MacAppId },
                  { label: 'MacWrite', app: 'macwrite' as MacAppId },
                  { label: 'ShufflePuck', app: 'shufflepuck' as MacAppId },
                  { label: 'Ctrl Panel', app: 'controlpanel' as MacAppId },
                  { label: 'Key Caps', app: 'keycaps' as MacAppId },
                  { label: 'Puzzle', app: 'puzzle' as MacAppId },
                  { label: 'Calc', app: 'calculator' as MacAppId },
                ]
              ).map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => handleQuickLaunch(item.app, item.folder)}
                  className="bg-stone-800/75 px-1.5 py-1 text-[10.5px] font-medium text-stone-200 hover:bg-stone-700 hover:text-white whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-amber-400"
                >
                  {item.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-0.5">
              <button
                type="button"
                onClick={handleCycleFloppy}
                title="Swap or Eject 800K Floppy Disk (or click disks on desk)"
                className="flex items-center gap-1 bg-stone-800/80 px-1.5 py-1 text-[10.5px] font-medium text-amber-200 hover:bg-stone-700 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-amber-400"
              >
                <Disc className="h-3 w-3 text-amber-400" aria-hidden="true" />
                <span>800K: {floppyLabel}</span>
              </button>
              <button
                type="button"
                onClick={() => setCrtPanelOpen((v) => !v)}
                aria-expanded={crtPanelOpen}
                aria-label="Toggle CRT Emulation Controls"
                className={`flex items-center gap-1 px-1.5 py-1 text-[10.5px] font-medium whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-amber-400 ${
                  crtPanelOpen
                    ? 'bg-amber-400 text-stone-950'
                    : 'bg-stone-800/80 text-stone-200 hover:bg-stone-700'
                }`}
              >
                <SlidersHorizontal className="h-3 w-3" aria-hidden="true" />
                <span>CRT</span>
              </button>
              <button
                type="button"
                onClick={handleBombTest}
                title="Simulate Classic System Error (ID = 02 Bomb Dialog)"
                className="flex items-center gap-1 bg-stone-800/80 px-1.5 py-1 text-[10.5px] font-medium text-rose-200 hover:bg-stone-700 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-amber-400"
              >
                <AlertTriangle className="h-3 w-3 text-rose-400" aria-hidden="true" />
                <span>Bomb</span>
              </button>
              <button
                type="button"
                onClick={handleReboot}
                aria-label="Restart Macintosh Plus"
                className="flex items-center gap-1 bg-stone-800/80 px-1.5 py-1 text-[10.5px] font-medium text-stone-200 hover:bg-stone-700 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-amber-400"
              >
                <RotateCcw className="h-3 w-3 text-amber-400" aria-hidden="true" />
                <span>Restart</span>
              </button>
              <button
                type="button"
                onClick={handlePower}
                aria-label={hud.bootPhase === 'off' ? 'Switch On Mac' : 'Switch Off Mac'}
                className={`flex items-center gap-1 px-1.5 py-1 text-[10.5px] font-medium whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-amber-400 ${
                  hud.bootPhase === 'off'
                    ? 'bg-emerald-700 text-white hover:bg-emerald-600'
                    : 'bg-stone-800/80 text-stone-200 hover:bg-stone-700'
                }`}
              >
                <Power className="h-3 w-3" aria-hidden="true" />
                <span>{hud.bootPhase === 'off' ? 'Power On' : 'Switch'}</span>
              </button>
              <button
                type="button"
                onClick={handleToggleMute}
                aria-label={hud.muted ? 'Unmute Sound' : 'Mute Sound'}
                className="flex items-center gap-1 bg-stone-800/80 px-1.5 py-1 text-[10.5px] font-medium text-stone-200 hover:bg-stone-700 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-amber-400"
              >
                {hud.muted ? (
                  <VolumeX className="h-3 w-3 text-rose-400" aria-hidden="true" />
                ) : (
                  <Volume2 className="h-3 w-3 text-emerald-400" aria-hidden="true" />
                )}
                <span>{hud.muted ? 'Muted' : 'Audio'}</span>
              </button>
            </div>
          </nav>
        )}
      </div>
    </div>
  );
}
