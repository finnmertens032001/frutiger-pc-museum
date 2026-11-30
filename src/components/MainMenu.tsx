import { ArrowRight } from 'lucide-react';

export type SelectedMachine = 'mac' | 'win95' | 'imac' | 'imacg4';

interface MainMenuProps {
  onSelect: (machine: SelectedMachine) => void;
}

export function MainMenu({ onSelect }: MainMenuProps) {
  return (
    <main
      data-testid="main-menu"
      className="flex h-full w-full flex-col items-center justify-center bg-[#14161b] px-6 py-8 text-[#ece7dc] overflow-y-auto"
    >
      <div className="w-full max-w-7xl">
        <header className="mb-8 border-b border-stone-800 pb-5">
          <p className="font-mono text-xs uppercase tracking-[0.2em] text-stone-400">
            First-Person Workstation Archive
          </p>
          <h1 className="mt-1.5 text-3xl font-semibold tracking-tight text-white sm:text-4xl">
            Select a Desk Computer
          </h1>
        </header>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-4">
          {/* Macintosh Plus (1986) Card */}
          <section className="flex flex-col justify-between border border-stone-700/80 bg-[#1b1e25] p-6 transition-colors hover:border-stone-500">
            <div>
              {/* Crisp SVG 1-bit Macintosh Plus Hardware Silhouette */}
              <div className="mb-5 flex h-44 items-center justify-center border border-stone-800 bg-[#121418]">
                <svg
                  viewBox="0 0 120 110"
                  className="h-36 w-36"
                  aria-hidden="true"
                >
                  <rect x="26" y="8" width="68" height="86" rx="4" fill="#d4cbb6" stroke="#222" strokeWidth="2" />
                  <rect x="33" y="15" width="54" height="38" rx="3" fill="#181a1e" />
                  <rect x="36" y="18" width="48" height="32" rx="2" fill="#eef2f6" />
                  <rect x="53" y="25" width="14" height="14" fill="none" stroke="#111" strokeWidth="1.5" />
                  <rect x="57" y="29" width="2" height="2" fill="#111" />
                  <rect x="61" y="29" width="2" height="2" fill="#111" />
                  <path d="M57 35 Q60 37 63 35" stroke="#111" strokeWidth="1.3" fill="none" />
                  <rect x="58" y="64" width="26" height="4" fill="#2b2d32" />
                  <rect x="35" y="64" width="14" height="4" fill="#525660" />
                  <rect x="30" y="94" width="60" height="6" fill="#b4ab96" />
                </svg>
              </div>

              <div className="flex items-baseline justify-between">
                <h2 className="text-xl font-semibold text-white">Macintosh Plus</h2>
                <span className="font-mono text-xs text-stone-400">1986</span>
              </div>
              <p className="mt-1 font-mono text-xs text-stone-400">
                System 6.0.8 · Finder 6.1.8 · 1 MB RAM
              </p>
              <p className="mt-3 text-sm leading-relaxed text-stone-300">
                9&quot; 512x342 1-bit monochrome CRT, motorized 800K floppy slot, M0110A keypad keyboard, one-button mouse, MacPaint, MacWrite, and all 8 Desk Accessories.
              </p>
            </div>

            <button
              type="button"
              data-testid="select-mac"
              onClick={() => onSelect('mac')}
              className="mt-6 flex w-full items-center justify-between border border-stone-300 bg-[#ece7dc] px-4 py-2.5 text-sm font-semibold text-stone-950 transition-colors hover:bg-white focus-visible:outline-2 focus-visible:outline-amber-400"
            >
              <span>Power On Macintosh Plus</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </section>

          {/* GoldStar 486 Windows 95 PC (1995) Card */}
          <section className="flex flex-col justify-between border border-stone-700/80 bg-[#1b1e25] p-6 transition-colors hover:border-teal-600/80">
            <div>
              {/* Crisp SVG GoldStar 15" CRT stacked atop horizontal 486 desktop case */}
              <div className="mb-5 flex h-44 items-center justify-center border border-stone-800 bg-[#121418]">
                <svg
                  viewBox="0 0 160 116"
                  className="h-36 w-48"
                  aria-hidden="true"
                >
                  <rect x="34" y="8" width="92" height="62" rx="4" fill="#d7cfb8" stroke="#222" strokeWidth="2" />
                  <rect x="42" y="14" width="76" height="47" rx="2" fill="#008080" stroke="#2a2d30" strokeWidth="1.5" />
                  <rect x="42" y="55" width="76" height="6" fill="#c0c0c0" />
                  <rect x="43" y="56" width="14" height="4" fill="#808080" />
                  <rect x="42" y="64" width="44" height="3" fill="#9a927d" />
                  <rect x="37" y="64" width="4" height="3" fill="#706959" />
                  <circle cx="117" cy="66" r="1.6" fill="#24ff4a" />
                  <rect x="64" y="70" width="32" height="5" fill="#b4ac96" />
                  <rect x="52" y="75" width="56" height="4" fill="#a59d88" />
                  <rect x="14" y="79" width="132" height="28" rx="2" fill="#d7cfb8" stroke="#222" strokeWidth="2" />
                  <rect x="20" y="86" width="7" height="7" fill="#eab308" stroke="#854d0e" strokeWidth="1" />
                  <circle cx="33" cy="87" r="2.2" fill="#b9b19a" />
                  <circle cx="33" cy="94" r="2.2" fill="#b9b19a" />
                  <rect x="40" y="85" width="13" height="8" fill="#0a160c" />
                  <text x="41.5" y="92" fill="#24ff4a" fontSize="7" fontFamily="monospace">40</text>
                  <rect x="75" y="83" width="6" height="19" fill="#2b2d32" />
                  <rect x="83" y="96" width="3" height="3" fill="#b9b19a" />
                  <rect x="98" y="83" width="40" height="8" fill="#c2baa3" stroke="#8a826e" strokeWidth="0.8" />
                  <rect x="98" y="93" width="40" height="8" fill="#c2baa3" stroke="#8a826e" strokeWidth="0.8" />
                </svg>
              </div>

              <div className="flex items-baseline justify-between">
                <h2 className="text-xl font-semibold text-white">GoldStar 486 PC</h2>
                <span className="font-mono text-xs text-teal-400">1995</span>
              </div>
              <p className="mt-1 font-mono text-xs text-stone-400">
                Windows 95 · MS-DOS 7.0 · 40/25 MHz Turbo
              </p>
              <p className="mt-3 text-sm leading-relaxed text-stone-300">
                Horizontal GoldStar 486 desktop case with 15&quot; CRT, BIOS Setup, vertical 3.5&quot; floppy &amp; CD-ROM drives, Explorer, WordPad, Paint, Solitaire, FreeCell, Hearts, Minesweeper, and 6 screen savers.
              </p>
            </div>

            <button
              type="button"
              data-testid="select-win95"
              onClick={() => onSelect('win95')}
              className="mt-6 flex w-full items-center justify-between border border-teal-500 bg-[#008080] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#009696] focus-visible:outline-2 focus-visible:outline-amber-400"
            >
              <span>Power On Windows 95 PC</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </section>

          {/* Apple iMac G3 Ruby (2000) Card */}
          <section className="flex flex-col justify-between border border-stone-700/80 bg-[#1b1e25] p-6 transition-colors hover:border-rose-500/80">
            <div>
              {/* Crisp SVG Translucent Ruby iMac G3 Slot-Loading Silhouette */}
              <div className="mb-5 flex h-44 items-center justify-center border border-stone-800 bg-[#121418]">
                <svg
                  viewBox="0 0 140 116"
                  className="h-36 w-40"
                  aria-hidden="true"
                >
                  {/* Top carry handle */}
                  <path d="M48 16 Q70 5 92 16" fill="none" stroke="#e2e8f0" strokeWidth="4" strokeLinecap="round" />
                  {/* Translucent Ruby teardrop outer body */}
                  <ellipse cx="70" cy="58" rx="46" ry="44" fill="#9f1239" stroke="#f43f5e" strokeWidth="1.5" />
                  {/* White inner chassis bezel */}
                  <rect x="33" y="24" width="74" height="62" rx="11" fill="#edf1f5" />
                  {/* 15" Aqua CRT Screen */}
                  <rect x="40" y="29" width="60" height="43" rx="6" fill="#1e64c8" stroke="#1e293b" strokeWidth="1.5" />
                  {/* Tiny Dock strip inside screen */}
                  <rect x="48" y="65" width="44" height="5" rx="1.5" fill="rgba(255,255,255,0.72)" />
                  {/* Slot-loading CD/DVD drive slit (NO tray) */}
                  <rect x="52" y="77" width="36" height="2.6" rx="1" fill="#1e293b" />
                  {/* Power LED & front Harman Kardon speakers */}
                  <circle cx="88" cy="82" r="2.2" fill="#22c55e" />
                  <circle cx="43" cy="80" r="3.5" fill="#475569" />
                  <circle cx="97" cy="80" r="3.5" fill="#475569" />
                  {/* Frosted ice stand foot */}
                  <ellipse cx="70" cy="102" rx="34" ry="5" fill="#e2e8f0" opacity="0.85" />
                </svg>
              </div>

              <div className="flex items-baseline justify-between">
                <h2 className="text-xl font-semibold text-white">iMac G3 Ruby</h2>
                <span className="font-mono text-xs text-rose-400">2000</span>
              </div>
              <p className="mt-1 font-mono text-xs text-stone-400">
                Mac OS X 10.3 Panther · 400 MHz G3 · 256 MB
              </p>
              <p className="mt-3 text-sm leading-relaxed text-stone-300">
                Translucent Ruby slot-loading iMac G3 with 15&quot; CRT, FireWire drive, Pro Keyboard &amp; optical mouse, Aqua Dock, Exposé, Brushed Metal Finder, Safari, iTunes 4, and 21 System Preferences panes.
              </p>
            </div>

            <button
              type="button"
              data-testid="select-imac"
              onClick={() => onSelect('imac')}
              className="mt-6 flex w-full items-center justify-between border border-rose-500 bg-[#b31235] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#cc1a40] focus-visible:outline-2 focus-visible:outline-amber-400"
            >
              <span>Power On iMac G3 Ruby</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </section>

          {/* Apple iMac G4 Flat Panel (2002) Card */}
          <section className="flex flex-col justify-between border border-stone-700/80 bg-[#1b1e25] p-6 transition-colors hover:border-sky-500/80">
            <div>
              {/* Crisp SVG iMac G4 Sunflower Dome + Chrome Neck + 15" Floating Flat Panel */}
              <div className="mb-5 flex h-44 items-center justify-center border border-stone-800 bg-[#121418]">
                <svg
                  viewBox="0 0 150 120"
                  className="h-36 w-44"
                  aria-hidden="true"
                >
                  {/* Clear acrylic outer halo + white inner bezel */}
                  <rect x="33" y="8" width="84" height="63" rx="6" fill="rgba(226,232,240,0.35)" stroke="#cbd5e1" strokeWidth="1.2" />
                  <rect x="37" y="12" width="76" height="55" rx="4" fill="#f1f5f9" />
                  {/* 15" 1024x768 Aqua Puma TFT screen */}
                  <rect x="43" y="16" width="64" height="44" rx="1.5" fill="#1d6de0" />
                  <rect x="43" y="16" width="64" height="4" fill="rgba(255,255,255,0.88)" />
                  <rect x="51" y="54" width="48" height="4.5" rx="1" fill="rgba(255,255,255,0.72)" />
                  <circle cx="105" cy="63" r="1.3" fill="#ffffff" />
                  {/* Polished chrome articulated neck */}
                  <rect x="71" y="71" width="8" height="14" rx="2" fill="#cbd5e1" stroke="#64748b" strokeWidth="0.8" />
                  {/* Snow-white hemisphere dome (10.6" diameter) */}
                  <path d="M40 107 A35 30 0 0 1 110 107 Z" fill="#f1f5f9" stroke="#94a3b8" strokeWidth="1.2" />
                  <rect x="42" y="106" width="66" height="4" rx="1.5" fill="#cbd5e1" />
                  {/* Centered SuperDrive tray bezel door */}
                  <rect x="56" y="96" width="38" height="5.5" rx="1.5" fill="#e2e8f0" stroke="#94a3b8" strokeWidth="0.8" />
                  {/* Front Apple emblem */}
                  <circle cx="75" cy="87" r="2.6" fill="#94a3b8" />
                </svg>
              </div>

              <div className="flex items-baseline justify-between">
                <h2 className="text-xl font-semibold text-white">iMac G4 Flat Panel</h2>
                <span className="font-mono text-xs text-sky-400">2002</span>
              </div>
              <p className="mt-1 font-mono text-xs text-stone-400">
                Mac OS X 10.1.2 Puma · 800 MHz G4 · 256 MB
              </p>
              <p className="mt-3 text-sm leading-relaxed text-stone-300">
                15&quot; 1024x768 floating LCD on an articulated chrome neck over a 10.6&quot; white dome with SuperDrive tray, Pro Speakers, white Pro Keyboard, Aqua Finder, IE 5.1, iTunes 2, and Sherlock 2.
              </p>
            </div>

            <button
              type="button"
              data-testid="select-imacg4"
              onClick={() => onSelect('imacg4')}
              className="mt-6 flex w-full items-center justify-between border border-sky-500 bg-[#1d4ed8] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#2563eb] focus-visible:outline-2 focus-visible:outline-amber-400"
            >
              <span>Power On iMac G4</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </section>
        </div>
      </div>
    </main>
  );
}
