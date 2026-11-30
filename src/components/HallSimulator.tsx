import { useEffect, useRef, useState } from 'react';
import { HallSceneController } from '../hall/HallSceneController';
import {
  HALL_STATIONS,
  HallHudState,
  QualityLevel,
  StationId,
  TimeOfDayPreset,
} from '../hall/hallTypes';

interface HallSimulatorProps {
  autostart: boolean;
  onSelectStandalone?: (machine: 'mac' | 'win95' | 'imac' | 'imacg4') => void;
}

const INITIAL_HUD: HallHudState = {
  phase: 'title',
  pointerLocked: false,
  hoveredStation: null,
  activeStation: null,
  fitScreen: false,
  zoomLevel: 0,
  guidedTour: false,
  showHelp: false,
  showFps: false,
  fps: 60,
  quality: 'high',
  bloomEnabled: true,
  timeOfDay: 'noon',
  volume: 72,
  muted: false,
  sensitivity: 1.0,
  crouching: false,
  stationBootPhase: '',
  stationHint: '',
  stationPanel: [],
};

export function HallSimulator({ autostart }: HallSimulatorProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const ctrlRef = useRef<HallSceneController | null>(null);
  const [hud, setHud] = useState<HallHudState>({
    ...INITIAL_HUD,
    phase: autostart ? 'playing' : 'title',
  });

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;
    const ctrl = new HallSceneController(el, autostart, (next) => {
      setHud(next);
    });
    ctrlRef.current = ctrl;
    return () => {
      ctrl.dispose();
      ctrlRef.current = null;
    };
  }, [autostart]);

  const timeOptions: Array<{ id: TimeOfDayPreset; label: string }> = [
    { id: 'cycle', label: 'Cycle' },
    { id: 'morning', label: 'Morning' },
    { id: 'noon', label: 'Noon' },
    { id: 'golden', label: 'Golden' },
    { id: 'night', label: 'Night' },
  ];

  const qualityOptions: Array<{ id: QualityLevel; label: string }> = [
    { id: 'low', label: 'Low' },
    { id: 'medium', label: 'Medium' },
    { id: 'high', label: 'High' },
  ];

  return (
    <div className="relative h-screen w-screen overflow-hidden select-none bg-[#cceeff] font-sans text-slate-900">
      {/* Isolated WebGL mount container */}
      <div
        ref={mountRef}
        data-testid="hall-canvas-mount"
        className="absolute inset-0 h-full w-full"
      />

      {/* TITLE SCREEN OVERLAY (No backdrop-filter per 3D HUD guidelines) */}
      {hud.phase === 'title' && (
        <div
          data-testid="title-overlay"
          className="pointer-events-none absolute inset-0 flex flex-col items-center justify-between px-6 py-10"
        >
          <div className="mt-4 flex flex-col items-center text-center">
            {/* Bespoke inline Frutiger Aero Emblem SVG */}
            <svg
              viewBox="0 0 560 120"
              className="h-28 w-[min(560px,92vw)] drop-shadow-[0_6px_18px_rgba(14,116,144,0.38)]"
              aria-hidden="true"
            >
              <defs>
                <linearGradient id="aeroGlass" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#ffffff" stopOpacity="0.95" />
                  <stop offset="50%" stopColor="#cffafe" stopOpacity="0.9" />
                  <stop offset="100%" stopColor="#a7f3d0" stopOpacity="0.9" />
                </linearGradient>
                <linearGradient id="aeroOrb" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#38bdf8" />
                  <stop offset="55%" stopColor="#22d3ee" />
                  <stop offset="100%" stopColor="#65a30d" />
                </linearGradient>
              </defs>
              <rect x="6" y="10" width="548" height="96" rx="48" fill="url(#aeroGlass)" stroke="#0284c7" strokeWidth="3" />
              <ellipse cx="280" cy="24" rx="225" ry="12" fill="rgba(255,255,255,0.72)" />
              <circle cx="58" cy="58" r="28" fill="url(#aeroOrb)" stroke="#ffffff" strokeWidth="3" />
              <ellipse cx="50" cy="46" rx="11" ry="6" fill="rgba(255,255,255,0.72)" />
              <text x="102" y="54" fontSize="24" fontWeight="800" fill="#0c4a6e" fontFamily="system-ui, sans-serif">
                THE RETRO COMPUTER HALL
              </text>
              <text x="102" y="79" fontSize="13.5" fontWeight="600" fill="#3f6212" fontFamily="system-ui, sans-serif">
                FRUTIGER AERO PAVILION · 1986–2002 ARCHIVE
              </text>
            </svg>
          </div>

          <div className="pointer-events-auto flex flex-col items-center gap-4">
            <button
              type="button"
              data-start="true"
              onClick={() => ctrlRef.current?.startFromTitle()}
              className="rounded-full border-2 border-white bg-[#16a34a] px-9 py-3.5 text-lg font-bold tracking-wide text-white shadow-[0_8px_24px_rgba(22,163,74,0.45)] transition-transform hover:scale-105 hover:bg-[#15803d] focus-visible:outline-2 focus-visible:outline-sky-500"
            >
              Enter the Hall
            </button>
            <p className="rounded-full bg-[rgba(255,255,255,0.88)] px-5 py-1.5 text-xs font-semibold tracking-wide text-slate-700 shadow-sm">
              WASD Move · Mouse Look · [E] Lean In to Any Computer · Space Jump · Esc Pause
            </p>
          </div>
        </div>
      )}

      {/* PLAYING HUD */}
      {hud.phase === 'playing' && (
        <div className="pointer-events-none absolute inset-0">
          {/* Top-Left Compact Badge */}
          <div className="absolute top-4 left-4 flex items-center gap-2.5 rounded-full border border-white/90 bg-[rgba(248,252,255,0.88)] px-4 py-1.5 shadow-[0_4px_14px_rgba(14,116,144,0.18)]">
            <span className="h-2.5 w-2.5 rounded-full bg-[#22c55e]" />
            <span className="text-xs font-bold tracking-wide text-sky-900">
              {hud.activeStation
                ? `${hud.activeStation.name} (${hud.activeStation.year}) · ${hud.activeStation.osLabel}`
                : hud.guidedTour
                  ? 'Guided Museum Tour Active'
                  : 'The Retro Computer Hall'}
            </span>
            {hud.showFps && (
              <span className="font-mono text-xs font-semibold text-lime-700">
                {hud.fps} FPS
              </span>
            )}
          </div>

          {/* Top-Right Compact Utility Controls */}
          <div className="pointer-events-auto absolute top-4 right-4 flex items-center gap-2">
            {!hud.activeStation && (
              <>
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    ctrlRef.current?.toggleGuidedTour();
                  }}
                  className="rounded-full border border-white/90 bg-[rgba(248,252,255,0.88)] px-3.5 py-1.5 text-xs font-bold text-sky-900 shadow-sm hover:bg-white"
                >
                  {hud.guidedTour ? 'Stop Tour [G]' : 'Guided Tour [G]'}
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    ctrlRef.current?.toggleHelp();
                  }}
                  aria-label="Toggle Controls Help"
                  className="rounded-full border border-white/90 bg-[rgba(248,252,255,0.88)] px-3 py-1.5 text-xs font-bold text-sky-900 shadow-sm hover:bg-white"
                >
                  Help [H]
                </button>
              </>
            )}
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                ctrlRef.current?.toggleMute();
              }}
              aria-label={hud.muted ? 'Unmute Audio' : 'Mute Audio'}
              className="rounded-full border border-white/90 bg-[rgba(248,252,255,0.88)] px-3 py-1.5 text-xs font-bold text-sky-900 shadow-sm hover:bg-white"
            >
              {hud.muted ? 'Muted [M]' : 'Audio [M]'}
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                ctrlRef.current?.togglePause();
              }}
              aria-label="Pause Menu"
              className="rounded-full border border-white/90 bg-[rgba(224,242,254,0.92)] px-3.5 py-1.5 text-xs font-bold text-sky-950 shadow-sm hover:bg-white"
            >
              Menu [P]
            </button>
          </div>

          {/* Center Crosshair when walking */}
          {!hud.activeStation && (
            <div
              className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2"
              aria-hidden="true"
            >
              <div
                className={`rounded-full border-2 transition-all ${
                  hud.hoveredStation
                    ? 'h-4 w-4 border-[#65a30d] bg-[rgba(132,204,22,0.45)]'
                    : 'h-2 w-2 border-sky-900/70 bg-white/85'
                }`}
              />
            </div>
          )}

          {/* [E] Lean In Prompt */}
          {!hud.activeStation && hud.hoveredStation && (
            <div
              data-testid="lean-prompt"
              className="fixed top-[56%] left-1/2 -translate-x-1/2 rounded-full border-2 border-white bg-[rgba(240,253,244,0.94)] px-5 py-2 text-center shadow-[0_6px_20px_rgba(22,163,74,0.28)]"
            >
              <p className="text-sm font-extrabold text-lime-900">
                [E] Lean in to {hud.hoveredStation.name} ({hud.hoveredStation.year})
              </p>
              <p className="text-[11px] font-semibold text-sky-800">
                {hud.hoveredStation.osLabel} · {hud.hoveredStation.specs}
              </p>
            </div>
          )}

          {/* Lean-In Bottom Dock (Compact controls while operating a computer) */}
          {hud.activeStation && (
            <div
              data-testid="lean-hud"
              className="pointer-events-auto fixed bottom-4 left-1/2 flex -translate-x-1/2 flex-wrap items-center justify-center gap-2.5 rounded-full border-2 border-white bg-gradient-to-b from-[rgba(255,255,255,0.96)] to-[rgba(224,247,255,0.94)] px-4 py-2 shadow-[0_8px_24px_rgba(14,116,144,0.28)]"
            >
              <button
                type="button"
                onClick={() => ctrlRef.current?.leanOut()}
                className="rounded-full bg-[#0284c7] px-4 py-1 text-xs font-bold text-white shadow-sm hover:bg-[#0369a1]"
              >
                ← Lean Out [Esc / Tab]
              </button>

              {/* Frutiger Aero Gel Zoom Slider Bar */}
              <div className="flex items-center gap-2 rounded-full border border-sky-200 bg-gradient-to-b from-white to-sky-50 px-3 py-1 shadow-inner">
                <span className="text-[11px] font-extrabold tracking-wide text-sky-900">
                  Zoom
                </span>
                <input
                  type="range"
                  aria-label="Screen Zoom"
                  data-testid="zoom-slider"
                  min={0}
                  max={100}
                  value={Math.round(hud.zoomLevel * 100)}
                  onChange={(e) => ctrlRef.current?.setZoomLevel(Number(e.target.value) / 100)}
                  className="frutiger-zoom-slider w-28 cursor-pointer"
                />
                <span className="w-8 text-right font-mono text-[11px] font-bold text-lime-700">
                  {Math.round(hud.zoomLevel * 100)}%
                </span>
              </div>

              <button
                type="button"
                onClick={() => ctrlRef.current?.toggleFitScreen()}
                className={`rounded-full px-3.5 py-1 text-xs font-bold shadow-sm ${
                  hud.fitScreen
                    ? 'bg-[#65a30d] text-white'
                    : 'bg-sky-100 text-sky-900 hover:bg-sky-200'
                }`}
              >
                {hud.fitScreen ? 'Desk POV' : 'Center Screen'}
              </button>
              <button
                type="button"
                onClick={() => ctrlRef.current?.resetActiveStation()}
                className="rounded-full bg-rose-100 px-3.5 py-1 text-xs font-bold text-rose-800 hover:bg-rose-200"
              >
                {hud.activeStation.id === 'win31' ? 'Reset this computer' : 'Reset PC'}
              </button>
              <span className="hidden px-2 text-[11px] font-medium text-slate-600 xl:inline">
                {hud.stationHint}
              </span>
            </div>
          )}

          {/* Hardware panel for machines that expose switches (power, turbo, floppy, sound) */}
          {hud.activeStation && hud.stationPanel.length > 0 && (
            <div
              data-testid="hardware-panel"
              className="pointer-events-auto fixed top-16 right-4 w-56 rounded-2xl border-2 border-white bg-[rgba(248,252,255,0.94)] p-3 shadow-[0_8px_24px_rgba(14,116,144,0.28)]"
            >
              <p className="mb-2 text-[11px] font-extrabold tracking-wide text-sky-900">HARDWARE</p>
              <div className="flex flex-col gap-1.5">
                {hud.stationPanel.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    tabIndex={-1}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      ctrlRef.current?.stationPanelAction(item.id);
                    }}
                    className="flex items-center justify-between gap-2 rounded-xl bg-sky-100 px-3 py-1.5 text-left text-[11px] font-bold text-sky-900 hover:bg-sky-200"
                  >
                    <span>{item.label}</span>
                    <span className="text-right font-semibold text-lime-800">{item.value}</span>
                  </button>
                ))}
              </div>
              <p className="mt-2 text-[10px] font-semibold text-slate-600">{hud.stationBootPhase}</p>
            </div>
          )}

          {/* Quick Station Jump Pills at bottom when walking */}
          {!hud.activeStation && !hud.showHelp && (
            <div className="pointer-events-auto fixed bottom-4 left-1/2 hidden -translate-x-1/2 items-center gap-1.5 rounded-full border border-white/90 bg-[rgba(248,252,255,0.88)] px-3 py-1.5 shadow-sm lg:flex">
              <span className="px-2 text-[11px] font-bold text-sky-900">Quick Lean:</span>
              {HALL_STATIONS.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  tabIndex={-1}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    ctrlRef.current?.leanInTo(s.id as StationId);
                  }}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-bold transition-colors ${
                    s.table === 'apple'
                      ? 'bg-lime-100 text-lime-900 hover:bg-lime-200'
                      : 'bg-sky-100 text-sky-900 hover:bg-sky-200'
                  }`}
                >
                  {s.quickLabel ?? `${s.year} ${s.name.split(' ')[0]}`}
                </button>
              ))}
            </div>
          )}

          {/* Help Overlay [H] */}
          {hud.showHelp && !hud.activeStation && (
            <div className="pointer-events-auto fixed bottom-16 left-1/2 w-[min(560px,92vw)] -translate-x-1/2 rounded-3xl border-2 border-white bg-[rgba(248,252,255,0.95)] p-5 shadow-xl">
              <div className="mb-2 flex items-center justify-between">
                <h2 className="text-base font-extrabold text-sky-950">Hall Controls</h2>
                <button
                  type="button"
                  onClick={() => ctrlRef.current?.toggleHelp()}
                  className="rounded-full bg-sky-100 px-3 py-0.5 text-xs font-bold text-sky-900"
                >
                  Close
                </button>
              </div>
              <ul className="grid grid-cols-1 gap-1.5 text-xs font-medium text-slate-700 sm:grid-cols-2">
                <li><strong>WASD / Arrows:</strong> Walk</li>
                <li><strong>Shift:</strong> Sprint</li>
                <li><strong>Space:</strong> Jump onto sofas</li>
                <li><strong>C / Ctrl:</strong> Crouch</li>
                <li><strong>Click Screen / Drag:</strong> Look around</li>
                <li><strong>[E] (when looking):</strong> Lean in to operate PC</li>
                <li><strong>Esc / Tab (leaned in):</strong> Lean back out</li>
                <li><strong>Right-Click (leaned in):</strong> OS context menu</li>
                <li><strong>Zoom Slider (leaned in):</strong> Screen-centered zoom</li>
              </ul>
            </div>
          )}
        </div>
      )}

      {/* PAUSE & SETTINGS MODAL */}
      {hud.phase === 'paused' && (
        <div
          data-testid="pause-modal"
          className="fixed inset-0 flex items-center justify-center bg-[rgba(12,74,110,0.35)] p-4"
        >
          <div className="w-full max-w-md rounded-3xl border-2 border-white bg-[rgba(248,252,255,0.96)] p-6 shadow-[0_20px_50px_rgba(12,74,110,0.35)]">
            <h2 className="text-xl font-extrabold text-sky-950">The Retro Computer Hall</h2>
            <p className="mt-0.5 text-xs font-semibold text-lime-700">
              Environment, Graphics &amp; Controls
            </p>

            <div className="mt-5 space-y-4 text-xs font-bold text-slate-700">
              <div>
                <p className="mb-1.5 text-sky-900">Time of Day</p>
                <div className="grid grid-cols-5 gap-1.5">
                  {timeOptions.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => ctrlRef.current?.setTimeOfDay(opt.id)}
                      className={`rounded-xl px-1.5 py-1.5 text-center ${
                        hud.timeOfDay === opt.id
                          ? 'bg-[#0284c7] text-white'
                          : 'bg-sky-100 text-sky-900 hover:bg-sky-200'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="mb-1.5 text-sky-900">Visual Quality</p>
                <div className="grid grid-cols-3 gap-1.5">
                  {qualityOptions.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => ctrlRef.current?.setQuality(opt.id)}
                      className={`rounded-xl px-2 py-1.5 text-center ${
                        hud.quality === opt.id
                          ? 'bg-[#65a30d] text-white'
                          : 'bg-lime-100 text-lime-900 hover:bg-lime-200'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <label className="block">
                <span className="flex justify-between text-sky-900">
                  <span>Master Volume</span>
                  <span>{hud.muted ? 'Muted' : `${hud.volume}%`}</span>
                </span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={hud.volume}
                  onChange={(e) => ctrlRef.current?.setVolume(Number(e.target.value))}
                  className="mt-1 w-full accent-sky-600"
                />
              </label>

              <label className="block">
                <span className="flex justify-between text-sky-900">
                  <span>Mouse Sensitivity</span>
                  <span>{hud.sensitivity.toFixed(1)}x</span>
                </span>
                <input
                  type="range"
                  min={0.4}
                  max={2.0}
                  step={0.1}
                  value={hud.sensitivity}
                  onChange={(e) => ctrlRef.current?.setSensitivity(Number(e.target.value))}
                  className="mt-1 w-full accent-lime-600"
                />
              </label>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => ctrlRef.current?.toggleBloom()}
                  className={`rounded-xl px-3 py-1.5 ${
                    hud.bloomEnabled
                      ? 'bg-[#0284c7] text-white hover:bg-[#0369a1]'
                      : 'bg-sky-100 text-sky-900 hover:bg-sky-200'
                  }`}
                >
                  Bloom: {hud.bloomEnabled ? 'On' : 'Off'}
                </button>
                <button
                  type="button"
                  onClick={() => ctrlRef.current?.toggleFps()}
                  className="rounded-xl bg-sky-100 px-3 py-1.5 text-sky-900 hover:bg-sky-200"
                >
                  FPS Counter: {hud.showFps ? 'On' : 'Off'}
                </button>
                <button
                  type="button"
                  onClick={() => ctrlRef.current?.toggleGuidedTour()}
                  className="rounded-xl bg-lime-100 px-3 py-1.5 text-lime-900 hover:bg-lime-200"
                >
                  {hud.guidedTour ? 'Stop Guided Tour' : 'Start Guided Tour'}
                </button>
              </div>
            </div>

            <div className="mt-6 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => ctrlRef.current?.togglePause()}
                className="rounded-full bg-[#16a34a] px-6 py-2 text-sm font-bold text-white hover:bg-[#15803d]"
              >
                Resume Hall
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
