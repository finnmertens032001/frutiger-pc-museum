import { imacAudio } from '../audio/imacAudio';
import { PANTHER_MENU_BAR_H, PantherEngine } from './pantherEngine';
import { drawPantherIcon } from './pantherIcons';
import { renderPantherWindowContent } from './pantherRendererApps';
import {
  drawAquaGelButton,
  drawAquaPinstripes,
  drawAquaProgressBar,
  drawBrushedMetal,
  drawPantherCursor,
  drawTrafficLights,
  MONACO_FONT,
  PANTHER_FONT,
  roundRectPath,
} from './pantherRendererShared';
import { PantherAppId, PantherHitRegion, PantherResolution, PantherWindow } from './pantherTypes';
import { OPTICAL_DISCS, PANTHER_ACCOUNTS, isPantherTrashFull } from './pantherVfs';

function drawAppleGlyph(ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number, color: string): void {
  ctx.save();
  ctx.fillStyle = color;
  ctx.translate(cx, cy);
  const s = size / 16;
  ctx.scale(s, s);
  // Stylized crisp apple silhouette
  ctx.beginPath();
  ctx.moveTo(0, -4);
  ctx.bezierCurveTo(3, -6, 6.8, -5, 6.8, -1.4);
  ctx.bezierCurveTo(6.8, 3.2, 4.2, 7.2, 1.8, 7.2);
  ctx.bezierCurveTo(0.8, 7.2, 0.4, 6.6, 0, 6.6);
  ctx.bezierCurveTo(-0.4, 6.6, -0.8, 7.2, -1.8, 7.2);
  ctx.bezierCurveTo(-4.2, 7.2, -6.8, 3.2, -6.8, -1.4);
  ctx.bezierCurveTo(-6.8, -5, -3, -6, 0, -4);
  ctx.closePath();
  ctx.fill();
  // Leaf
  ctx.beginPath();
  ctx.ellipse(1.2, -7, 2.2, 1.1, -0.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawWallpaper(ctx: CanvasRenderingContext2D, w: number, h: number, engine: PantherEngine): void {
  const wp = engine.prefs.wallpaper;
  if (wp === 'solid_slate') {
    ctx.fillStyle = '#334155';
    ctx.fillRect(0, 0, w, h);
    return;
  }

  const palettes: Record<string, [string, string, string]> = {
    aqua_blue: ['#0a4f9e', '#2684e8', '#7ac7ff'],
    aqua_graphite: ['#2e3642', '#4c5768', '#8b97a8'],
    panther_waves: ['#0c2754', '#16529c', '#3897f0'],
    ruby_silk: ['#59091e', '#a31236', '#eb5377'],
    zen_garden: ['#1e3f2d', '#3a6b4d', '#7eb08e'],
  };
  const [c0, c1, c2] = palettes[wp] ?? palettes.aqua_blue;
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, c0);
  g.addColorStop(0.55, c1);
  g.addColorStop(1, c2);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  // Subtle Aqua wave ribbons
  ctx.save();
  ctx.globalAlpha = 0.22;
  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(0, h * (0.28 + i * 0.16));
    ctx.bezierCurveTo(w * 0.3, h * (0.1 + i * 0.14), w * 0.7, h * (0.55 + i * 0.08), w, h * (0.25 + i * 0.15));
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

export function renderPantherScreen(ctx: CanvasRenderingContext2D, engine: PantherEngine): void {
  const w = engine.screenWidth;
  const h = engine.screenHeight;
  const nowSec = performance.now() * 0.001;
  engine.hitRegions = [];
  const hitRegions: PantherHitRegion[] = engine.hitRegions;

  if (engine.bootPhase === 'off' || engine.bootPhase === 'sleep') {
    ctx.fillStyle = '#040507';
    ctx.fillRect(0, 0, w, h);
    return;
  }

  if (engine.bootPhase === 'chime') {
    ctx.fillStyle = '#d8dde3';
    ctx.fillRect(0, 0, w, h);
    return;
  }

  if (engine.bootPhase === 'apple_boot') {
    ctx.fillStyle = '#d8dde3';
    ctx.fillRect(0, 0, w, h);
    drawAppleGlyph(ctx, w / 2, h / 2 - 22, 64, '#5a6069');
    // Classic Panther spinning 12-spoke gear
    ctx.save();
    ctx.translate(w / 2, h / 2 + 46);
    for (let i = 0; i < 12; i++) {
      const ang = (i / 12) * Math.PI * 2;
      const activeIdx = Math.floor(nowSec * 12) % 12;
      const dist = (i - activeIdx + 12) % 12;
      const alpha = Math.max(0.18, 1 - dist * 0.08);
      ctx.strokeStyle = `rgba(60,65,75,${alpha})`;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(ang) * 6, Math.sin(ang) * 6);
      ctx.lineTo(Math.cos(ang) * 13, Math.sin(ang) * 13);
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  if (engine.bootPhase === 'verbose' || engine.bootPhase === 'single_user') {
    ctx.fillStyle = '#06080b';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#e5e7eb';
    ctx.font = `11px ${MONACO_FONT}`;
    ctx.textAlign = 'left';
    const lines =
      engine.bootPhase === 'verbose'
        ? [
            'Darwin Kernel Version 7.9.0: Wed Mar 30 2005 (PowerPC 750 G3)',
            'standard timeslicing quantum is 10000 us',
            'vm_page_bootstrap: 61440 free pages',
            'Copyright (c) 1982, 1986, 1989, 1991, 1993',
            '        The Regents of the University of California. All rights reserved.',
            'ApplePMU::PMU FORCED SHUTDOWN CAUSE = 5',
            'AppleKeyLargo: ATA-66 bus0 initialized (Macintosh HD 20 GB)',
            'AppleFWOHCI: FireWire 400 bus initialized',
            'ATIRage128Pro: VRAM 8MB AGP 2x online',
            'BSD root: disk0s9, major 14, minor 9',
            'Journaling enabled on /dev/disk0s9',
            'Starting Aqua WindowServer...',
          ]
        : engine.singleUserLines;
    lines.slice(-26).forEach((ln, idx) => ctx.fillText(ln, 16, 26 + idx * 16));
    if (engine.bootPhase === 'single_user') {
      const py = 26 + Math.min(26, lines.length) * 16;
      const prompt = `localhost:${engine.singleUserCwd} root# ${engine.singleUserInput}`;
      ctx.fillText(prompt, 16, py);
      if (engine.caretBlink) ctx.fillRect(18 + ctx.measureText(prompt).width, py - 10, 7, 12);
    }
    return;
  }

  if (engine.bootPhase === 'startup_manager') {
    ctx.fillStyle = '#cfd6e0';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#1f2937';
    ctx.font = `bold 14px ${PANTHER_FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('OpenFirmware Startup Manager (Option Key)', w / 2, 74);

    const disks = [
      { id: 'osx' as const, label: 'Mac OS X 10.3', sub: 'Macintosh HD', icon: 'hd' as const },
      { id: 'os9' as const, label: 'Mac OS 9.2.2', sub: 'Classic Volume', icon: 'classic' as const },
    ];
    disks.forEach((d, idx) => {
      const bx = w / 2 - 145 + idx * 155;
      const by = h / 2 - 65;
      roundRectPath(ctx, bx, by, 135, 118, 8);
      ctx.fillStyle = '#e5e9f0';
      ctx.fill();
      ctx.strokeStyle = engine.prefs.startupOs === d.id ? '#2563eb' : '#94a3b8';
      ctx.lineWidth = engine.prefs.startupOs === d.id ? 3 : 1.5;
      ctx.stroke();
      drawPantherIcon(ctx, d.icon, bx + 42, by + 18, 52);
      ctx.fillStyle = '#111827';
      ctx.font = `bold 11px ${PANTHER_FONT}`;
      ctx.fillText(d.label, bx + 67, by + 88);
      ctx.font = `10px ${PANTHER_FONT}`;
      ctx.fillStyle = '#475569';
      ctx.fillText(d.sub, bx + 67, by + 104);
      hitRegions.push({
        id: `sm_disk_${d.id}`,
        x: bx,
        y: by,
        w: 135,
        h: 118,
        cursor: 'pointer',
        onDown: () => {
          engine.prefs.startupOs = d.id;
          engine.savePrefs();
          engine.bootPhase = d.id === 'os9' ? 'macos9' : 'apple_boot';
          engine.bootTimer = 0;
        },
      });
    });
    drawPantherCursor(ctx, engine.cursorX, engine.cursorY, engine.cursorKind);
    return;
  }

  if (engine.bootPhase === 'aqua_welcome' || engine.bootPhase === 'shutdown') {
    drawWallpaper(ctx, w, h, engine);
    const pw = 360;
    const ph = 158;
    const px = (w - pw) / 2;
    const py = (h - ph) / 2;
    roundRectPath(ctx, px, py, pw, ph, 10);
    ctx.fillStyle = '#f3f5f8';
    ctx.fill();
    drawAquaPinstripes(ctx, px + 2, py + 2, pw - 4, ph - 4, 0.9);
    ctx.strokeStyle = '#8b95a5';
    ctx.stroke();

    drawAppleGlyph(ctx, w / 2, py + 42, 34, '#3b82f6');
    ctx.fillStyle = '#1f2937';
    ctx.font = `bold 16px ${PANTHER_FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(engine.bootPhase === 'shutdown' ? 'Shutting down...' : 'Welcome to Macintosh.', w / 2, py + 84);
    ctx.font = `11px ${PANTHER_FONT}`;
    ctx.fillStyle = '#4b5563';
    ctx.fillText(engine.bootPhase === 'shutdown' ? 'Mac OS X 10.3 Panther' : 'Mac OS X Starting Up...', w / 2, py + 106);
    drawAquaProgressBar(ctx, px + 44, py + 122, pw - 88, 14, Math.min(1, engine.bootTimer / 1.4), engine.prefs.appearance, nowSec);
    return;
  }

  if (engine.bootPhase === 'login') {
    drawWallpaper(ctx, w, h, engine);
    const pw = 380;
    const ph = 248;
    const px = (w - pw) / 2;
    const py = (h - ph) / 2;
    roundRectPath(ctx, px, py, pw, ph, 12);
    ctx.fillStyle = '#f4f6f9';
    ctx.fill();
    drawAquaPinstripes(ctx, px + 2, py + 2, pw - 4, ph - 4, 0.95);
    ctx.strokeStyle = '#8b95a5';
    ctx.stroke();

    drawAppleGlyph(ctx, w / 2, py + 32, 28, '#2563eb');
    ctx.fillStyle = '#111827';
    ctx.font = `bold 15px ${PANTHER_FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('Mac OS X Panther', w / 2, py + 62);
    ctx.font = `10.5px ${PANTHER_FONT}`;
    ctx.fillStyle = '#4b5563';
    ctx.fillText('iMac G3 · 400 MHz PowerPC', w / 2, py + 78);

    (['alex', 'taylor'] as const).forEach((id, idx) => {
      const acc = PANTHER_ACCOUNTS[id];
      const ux = px + 34 + idx * 165;
      const uy = py + 94;
      const sel = engine.loginSelectedAccount === id;
      roundRectPath(ctx, ux, uy, 146, 56, 8);
      ctx.fillStyle = sel ? '#dbeafe' : '#ffffff';
      ctx.fill();
      ctx.strokeStyle = sel ? '#2563eb' : '#94a3b8';
      ctx.lineWidth = sel ? 2 : 1;
      ctx.stroke();
      ctx.fillStyle = '#111827';
      ctx.font = `bold 11.5px ${PANTHER_FONT}`;
      ctx.fillText(acc.fullName, ux + 73, uy + 26);
      ctx.font = `9.5px ${PANTHER_FONT}`;
      ctx.fillStyle = '#475569';
      ctx.fillText(acc.isAdmin ? 'Administrator' : 'Standard User', ux + 73, uy + 44);
      hitRegions.push({
        id: `login_acc_${id}`,
        x: ux,
        y: uy,
        w: 146,
        h: 56,
        cursor: 'pointer',
        onDown: () => {
          engine.loginSelectedAccount = id;
          engine.loginError = '';
        },
      });
    });

    // Password box
    roundRectPath(ctx, px + 50, py + 164, pw - 100, 24, 5);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = '#94a3b8';
    ctx.stroke();
    ctx.fillStyle = '#111827';
    ctx.font = `11px ${PANTHER_FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText(
      engine.loginPassword ? '•'.repeat(engine.loginPassword.length) : 'Press Log In (password optional)',
      px + 60,
      py + 180
    );

    drawAquaGelButton(ctx, px + 50, py + 202, 86, 24, 'Restart', {
      appearance: engine.prefs.appearance,
      hitId: 'login_restart',
      hitRegions,
      onClick: () => engine.restartComputer('normal'),
    });
    drawAquaGelButton(ctx, px + 144, py + 202, 88, 24, 'Shut Down', {
      appearance: engine.prefs.appearance,
      hitId: 'login_shutdown',
      hitRegions,
      onClick: () => engine.requestShutDown(),
    });
    drawAquaGelButton(ctx, px + 240, py + 202, 90, 24, 'Log In', {
      appearance: engine.prefs.appearance,
      primary: true,
      pulsePhase: nowSec,
      hitId: 'login_submit',
      hitRegions,
      onClick: () => engine.logIn(engine.loginSelectedAccount, engine.loginPassword),
    });

    drawPantherCursor(ctx, engine.cursorX, engine.cursorY, engine.cursorKind);
    return;
  }

  if (engine.bootPhase === 'macos9') {
    // Classic Mac OS 9.2 Platinum Desktop
    ctx.fillStyle = '#63769c';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#e5e5e5';
    ctx.fillRect(0, 0, w, 20);
    ctx.fillStyle = '#111111';
    ctx.font = `bold 11px ${PANTHER_FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText('   File   Edit   View   Special   Help', 12, 14);
    ctx.textAlign = 'right';
    ctx.fillText('Mac OS 9.2.2 (Classic Startup)', w - 12, 14);

    // Classic Platinum dialog to switch back to Panther
    const dx = w / 2 - 175;
    const dy = h / 2 - 75;
    ctx.fillStyle = '#e5e5e5';
    ctx.fillRect(dx, dy, 350, 150);
    ctx.strokeStyle = '#111111';
    ctx.lineWidth = 2;
    ctx.strokeRect(dx, dy, 350, 150);
    ctx.fillStyle = '#111111';
    ctx.textAlign = 'center';
    ctx.font = `bold 13px ${PANTHER_FONT}`;
    ctx.fillText('Mac OS 9.2.2 — Platinum Desktop', w / 2, dy + 42);
    ctx.font = `11px ${PANTHER_FONT}`;
    ctx.fillText('Booted natively on 400 MHz iMac G3.', w / 2, dy + 68);

    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(w / 2 - 95, dy + 94, 190, 26);
    ctx.strokeRect(w / 2 - 95, dy + 94, 190, 26);
    ctx.fillStyle = '#111111';
    ctx.font = `bold 11px ${PANTHER_FONT}`;
    ctx.fillText('Switch Back to OS X Panther', w / 2, dy + 111);
    hitRegions.push({
      id: 'os9_back_osx',
      x: w / 2 - 95,
      y: dy + 94,
      w: 190,
      h: 26,
      cursor: 'pointer',
      onDown: () => {
        engine.prefs.startupOs = 'osx';
        engine.savePrefs();
        engine.bootPhase = 'desktop';
      },
    });
    drawPantherCursor(ctx, engine.cursorX, engine.cursorY, engine.cursorKind);
    return;
  }

  // DESKTOP RENDER
  drawWallpaper(ctx, w, h, engine);

  // Desktop Icons (top-right: Macintosh HD, External FireWire HD, Optical Disc if mounted)
  const desktopItems: Array<{ path: string; name: string; icon: Parameters<typeof drawPantherIcon>[1]; defX: number; defY: number }> = [
    { path: '/', name: 'Macintosh HD', icon: 'hd', defX: w - 94, defY: PANTHER_MENU_BAR_H + 18 },
    { path: '/Volumes/FireWire Backup', name: 'FireWire HD', icon: 'hd', defX: w - 94, defY: PANTHER_MENU_BAR_H + 94 },
  ];
  if (engine.opticalDisc) {
    const disc = OPTICAL_DISCS.find((d) => d.id === engine.opticalDisc);
    if (disc) {
      desktopItems.push({
        path: `/Volumes/${disc.volumeName}`,
        name: disc.volumeName,
        icon: 'cd',
        defX: w - 94,
        defY: PANTHER_MENU_BAR_H + 170,
      });
    }
  }

  for (const d of desktopItems) {
    const pos = engine.desktopIconOffsets[d.path] ?? { x: d.defX, y: d.defY };
    const sel = engine.desktopSelection.includes(d.path);
    if (sel) {
      roundRectPath(ctx, pos.x - 4, pos.y - 4, 68, 66, 6);
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.fill();
    }
    drawPantherIcon(ctx, d.icon, pos.x + 8, pos.y, 44);
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold 10.5px ${PANTHER_FONT}`;
    ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(0,0,0,0.75)';
    ctx.shadowBlur = 3;
    ctx.fillText(d.name, pos.x + 30, pos.y + 56);
    ctx.shadowBlur = 0;

    hitRegions.push({
      id: `desk_${d.path}`,
      x: pos.x - 4,
      y: pos.y - 4,
      w: 68,
      h: 66,
      cursor: 'pointer',
      onDown: () => {
        engine.desktopSelection = [d.path];
        engine.startDesktopIconDrag(d.path, engine.cursorX, engine.cursorY, pos.x, pos.y);
      },
      onDblClick: () => engine.openApp('finder', { path: d.path }),
    });
  }

  // Render Windows (sorted by zIndex)
  const ordered = [...engine.windows].sort((a, b) => a.zIndex - b.zIndex);
  const exposeActive = engine.exposeMode === 'all' || engine.exposeMode === 'app';

  ordered.forEach((win, idx) => {
    if (win.minimized && win.minimizeAnim > 0.96) return;
    if (engine.exposeMode === 'desktop') return;

    let wx = win.x;
    let wy = win.y;
    let ww = win.w;
    let wh = win.h;

    if (exposeActive) {
      const cols = Math.min(3, Math.max(1, ordered.length));
      const rows = Math.ceil(ordered.length / cols);
      const cellW = (w - 40) / cols;
      const cellH = (h - 110) / rows;
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const scale = Math.min((cellW - 24) / ww, (cellH - 24) / wh, 0.88);
      ww *= scale;
      wh *= scale;
      wx = 20 + col * cellW + (cellW - ww) / 2;
      wy = PANTHER_MENU_BAR_H + 14 + row * cellH + (cellH - wh) / 2;
    }

    const active = win.id === engine.activeWindowId;
    ctx.save();
    if (win.minimizeAnim > 0.02) {
      const s = 1 - win.minimizeAnim * 0.85;
      ctx.translate(wx + ww / 2, wy + (h - wy) * win.minimizeAnim);
      ctx.scale(s, s);
      ctx.translate(-wx - ww / 2, -wy);
      ctx.globalAlpha = 1 - win.minimizeAnim * 0.6;
    }

    // Panther soft window shadow
    ctx.shadowColor = active ? 'rgba(0,0,0,0.42)' : 'rgba(0,0,0,0.22)';
    ctx.shadowBlur = active ? 22 : 10;
    ctx.shadowOffsetY = active ? 8 : 4;
    roundRectPath(ctx, wx, wy, ww, wh, 8);
    ctx.fillStyle = '#eef1f5';
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;

    if (win.style === 'brushed_metal') {
      drawBrushedMetal(ctx, wx, wy, ww, wh, 8);
    } else {
      roundRectPath(ctx, wx, wy, ww, wh, 8);
      ctx.clip();
      drawAquaPinstripes(ctx, wx, wy, ww, wh, 1);
    }

    // Window outer hairline border
    roundRectPath(ctx, wx, wy, ww, wh, 8);
    ctx.strokeStyle = active ? 'rgba(70,80,95,0.65)' : 'rgba(130,140,155,0.55)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Titlebar hit region (drag)
    hitRegions.push({
      id: `${win.id}_title`,
      x: wx + 58,
      y: wy,
      w: Math.max(40, ww - 70),
      h: 24,
      cursor: 'move',
      onDown: () => {
        if (exposeActive) {
          engine.exposeMode = 'none';
          engine.focusWindow(win.id);
        } else {
          engine.startWindowDrag(win.id, engine.cursorX, engine.cursorY);
        }
      },
      onDblClick: () => engine.minimizeWindow(win.id),
    });

    // Window title + mini icon
    ctx.fillStyle = active ? '#111827' : '#6b7280';
    ctx.font = `bold 11.5px ${PANTHER_FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(win.title.slice(0, 44), wx + ww / 2, wy + 16);

    // Traffic lights
    drawTrafficLights(
      ctx,
      wx + 6,
      wy + 1,
      active,
      engine.prefs.appearance,
      win.hoverTraffic,
      hitRegions,
      win.id,
      () => engine.closeWindow(win.id),
      () => engine.minimizeWindow(win.id),
      () => engine.zoomWindow(win.id)
    );

    if (!exposeActive) {
      // Window content body hit region (focus on click)
      hitRegions.push({
        id: `${win.id}_body`,
        x: wx,
        y: wy + 24,
        w: ww,
        h: wh - 24,
        onDown: () => engine.focusWindow(win.id),
      });

      renderPantherWindowContent(ctx, win, engine, hitRegions, wx + 4, wy + 24, ww - 8, wh - 28, nowSec);

      // Resize corner thumb
      ctx.strokeStyle = 'rgba(90,100,115,0.5)';
      ctx.lineWidth = 1;
      for (let g = 0; g < 3; g++) {
        ctx.beginPath();
        ctx.moveTo(wx + ww - 4 - g * 3.5, wy + wh - 2);
        ctx.lineTo(wx + ww - 2, wy + wh - 4 - g * 3.5);
        ctx.stroke();
      }
      hitRegions.push({
        id: `${win.id}_resize`,
        x: wx + ww - 16,
        y: wy + wh - 16,
        w: 16,
        h: 16,
        cursor: 'move',
        onDown: () => engine.startWindowResize(win.id, engine.cursorX, engine.cursorY),
      });

      // Sheet modal overlay if active
      if (win.sheet) {
        const sw = Math.min(ww - 36, 320);
        const sh = 122;
        const sx = wx + (ww - sw) / 2;
        const sy = wy + 24;
        ctx.fillStyle = '#f3f5f8';
        ctx.fillRect(sx, sy, sw, sh);
        drawAquaPinstripes(ctx, sx, sy, sw, sh, 0.9);
        ctx.strokeStyle = '#64748b';
        ctx.strokeRect(sx, sy, sw, sh);
        ctx.fillStyle = '#111827';
        ctx.font = `bold 12px ${PANTHER_FONT}`;
        ctx.textAlign = 'center';
        ctx.fillText(win.sheet.title, sx + sw / 2, sy + 28);
        ctx.font = `10.5px ${PANTHER_FONT}`;
        ctx.fillStyle = '#334155';
        ctx.fillText(win.sheet.message.slice(0, 46), sx + sw / 2, sy + 52);
        drawAquaGelButton(ctx, sx + sw - 96, sy + sh - 34, 78, 22, 'Done', {
          appearance: engine.prefs.appearance,
          primary: true,
          hitId: `${win.id}_sheet_ok`,
          hitRegions,
          onClick: () => {
            win.sheet = null;
          },
        });
      }
    } else {
      // Exposé hover highlight + label
      hitRegions.push({
        id: `exp_${win.id}`,
        x: wx,
        y: wy,
        w: ww,
        h: wh,
        cursor: 'pointer',
        onDown: () => {
          engine.exposeMode = 'none';
          engine.focusWindow(win.id);
        },
      });
    }
    ctx.restore();
  });

  // TRANSLUCENT GLASS DOCK
  drawPantherDock(ctx, engine, hitRegions, w, h, nowSec);

  // TOP AQUA MENU BAR (22px, white-with-subtle-pinstripes)
  drawTopMenuBar(ctx, engine, hitRegions, w);

  // Open menu dropdowns & context menus
  drawActiveDropdownMenu(ctx, engine, hitRegions);
  if (engine.contextMenu) {
    const cm = engine.contextMenu;
    const mw = 148;
    const mh = cm.items.length * 22 + 8;
    roundRectPath(ctx, cm.x, cm.y, mw, mh, 6);
    ctx.fillStyle = 'rgba(255,255,255,0.96)';
    ctx.fill();
    ctx.strokeStyle = '#94a3b8';
    ctx.stroke();
    cm.items.forEach((it, idx) => {
      const iy = cm.y + 4 + idx * 22;
      ctx.fillStyle = '#111827';
      ctx.font = `11px ${PANTHER_FONT}`;
      ctx.textAlign = 'left';
      ctx.fillText(it.label, cm.x + 12, iy + 15);
      hitRegions.push({
        id: `ctx_${idx}`,
        x: cm.x,
        y: iy,
        w: mw,
        h: 22,
        cursor: 'pointer',
        onDown: () => {
          engine.contextMenu = null;
          it.action();
        },
      });
    });
  }

  // Fast User Switching Cube transition
  if (engine.userSwitchCube.active) {
    const p = engine.userSwitchCube.progress;
    ctx.fillStyle = `rgba(10, 14, 24, ${Math.sin(p * Math.PI) * 0.72})`;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold 18px ${PANTHER_FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(`Switching to ${PANTHER_ACCOUNTS[engine.userSwitchCube.toAccount].fullName}...`, w / 2, h / 2);
  }

  // Screen saver overlay
  if (engine.screensaverActive) {
    ctx.fillStyle = '#04060c';
    ctx.fillRect(0, 0, w, h);
    if (engine.prefs.screensaver === 'computer_name') {
      ctx.fillStyle = '#e11d48';
      ctx.font = `bold 24px ${PANTHER_FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText('iMac G3 Ruby — Mac OS X 10.3', w / 2 + Math.sin(nowSec) * 90, h / 2 + Math.cos(nowSec * 0.8) * 60);
    } else {
      for (let i = 0; i < 18; i++) {
        const ang = nowSec * 1.4 + i * 0.35;
        const rx = w / 2 + Math.cos(ang) * (70 + (i % 5) * 28);
        const ry = h / 2 + Math.sin(ang * 1.3) * (50 + (i % 4) * 24);
        ctx.fillStyle = `hsla(${(i * 22 + nowSec * 45) % 360}, 95%, 62%, 0.48)`;
        ctx.beginPath();
        ctx.arc(rx, ry, 18, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Kernel Panic multilingual overlay ("You need to restart your computer.")
  if (engine.bootPhase === 'kernel_panic') {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.fillRect(0, 0, w, h);
    const pw = 390;
    const ph = 185;
    const px = (w - pw) / 2;
    const py = (h - ph) / 2;
    roundRectPath(ctx, px, py, pw, ph, 10);
    ctx.fillStyle = 'rgba(38, 40, 46, 0.94)';
    ctx.fill();
    ctx.strokeStyle = '#9ca3af';
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold 12px ${PANTHER_FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('You need to restart your computer. Hold down the', w / 2, py + 44);
    ctx.fillText('Power button for several seconds or press Restart.', w / 2, py + 62);
    ctx.font = `11px ${PANTHER_FONT}`;
    ctx.fillStyle = '#d1d5db';
    ctx.fillText('Veuillez redémarrer votre ordinateur.', w / 2, py + 94);
    ctx.fillText('Sie müssen Ihren Computer neu starten.', w / 2, py + 114);
    ctx.fillText('コンピュータを再起動する必要があります。', w / 2, py + 134);
    ctx.fillText('(Click anywhere or press any key to restart)', w / 2, py + 164);
  }

  const beachBall = performance.now() < engine.beachBallUntil;
  drawPantherCursor(ctx, engine.cursorX, engine.cursorY, engine.cursorKind, beachBall, nowSec);
}

function drawAquaBlueApple(ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number, selected: boolean): void {
  ctx.save();
  ctx.translate(cx, cy);
  const s = size / 16;
  ctx.scale(s, s);
  const traceApple = () => {
    ctx.beginPath();
    ctx.moveTo(0, -4);
    ctx.bezierCurveTo(3, -6, 6.8, -5, 6.8, -1.4);
    ctx.bezierCurveTo(6.8, 3.2, 4.2, 7.2, 1.8, 7.2);
    ctx.bezierCurveTo(0.8, 7.2, 0.4, 6.6, 0, 6.6);
    ctx.bezierCurveTo(-0.4, 6.6, -0.8, 7.2, -1.8, 7.2);
    ctx.bezierCurveTo(-4.2, 7.2, -6.8, 3.2, -6.8, -1.4);
    ctx.bezierCurveTo(-6.8, -5, -3, -6, 0, -4);
    ctx.closePath();
  };
  if (selected) {
    ctx.fillStyle = '#ffffff';
    traceApple();
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(1.2, -7, 2.2, 1.1, -0.6, 0, Math.PI * 2);
    ctx.fill();
  } else {
    const g = ctx.createRadialGradient(-1, -2.5, 0.6, 0, 1, 8.5);
    g.addColorStop(0, '#78b8ff');
    g.addColorStop(0.42, '#216fe0');
    g.addColorStop(1, '#0c419a');
    ctx.fillStyle = g;
    traceApple();
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(1.2, -7, 2.2, 1.1, -0.6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function getAppMenuDisplayName(app: PantherAppId | undefined): string {
  const map: Partial<Record<PantherAppId, string>> = {
    finder: 'Finder',
    safari: 'Safari',
    mail: 'Mail',
    ichat: 'iChat',
    ical: 'iCal',
    addressbook: 'Address Book',
    itunes: 'iTunes',
    iphoto: 'iPhoto',
    imovie: 'iMovie',
    quicktime: 'QuickTime Player',
    dvdplayer: 'DVD Player',
    preview: 'Preview',
    textedit: 'TextEdit',
    stickies: 'Stickies',
    calculator: 'Calculator',
    fontbook: 'Font Book',
    chess: 'Chess',
    terminal: 'Terminal',
    sysprefs: 'System Preferences',
    activitymonitor: 'Activity Monitor',
    diskutility: 'Disk Utility',
    console: 'Console',
    keychain: 'Keychain Access',
    installer: 'Installer',
    networkutility: 'Network Utility',
    printcenter: 'Printer Setup Utility',
    systemprofiler: 'System Profiler',
    softwareupdate: 'Software Update',
    sherlock: 'Sherlock',
    xcode: 'Xcode',
    classic: 'Classic',
    icongallery: 'Icon Gallery',
    aboutmac: 'Finder',
    getinfo: 'Finder',
    forcequit: 'Finder',
  };
  return (app && map[app]) || 'Finder';
}

function drawPantherDock(
  ctx: CanvasRenderingContext2D,
  engine: PantherEngine,
  hitRegions: PantherHitRegion[],
  w: number,
  h: number,
  nowSec: number
): void {
  const pos = engine.prefs.dockPosition;
  if (engine.prefs.dockAutoHide) {
    const triggered =
      (pos === 'bottom' && engine.cursorY >= h - 22) ||
      (pos === 'left' && engine.cursorX <= 22) ||
      (pos === 'right' && engine.cursorX >= w - 22);
    if (!triggered) return;
  }

  const baseSize = Math.min(40, Math.max(24, engine.prefs.dockSize));
  const minWins = engine.windows.filter((win) => win.minimized);
  const totalIcons = engine.dockEntries.length + minWins.length + 1; // +1 for Trash

  if (pos === 'left' || pos === 'right') {
    const step = Math.min(baseSize + 6, (h - PANTHER_MENU_BAR_H - 36) / totalIcons);
    const dockW = baseSize + 12;
    const dockH = totalIcons * step + 16;
    const dockX = pos === 'left' ? 4 : w - dockW - 4;
    const dockY = PANTHER_MENU_BAR_H + (h - PANTHER_MENU_BAR_H - dockH) / 2;

    roundRectPath(ctx, dockX, dockY, dockW, dockH, 7);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.58)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = 1;
    ctx.stroke();

    let iy = dockY + 8;
    for (const d of engine.dockEntries) {
      const cy = iy + step / 2;
      const sz = baseSize * 0.92;
      drawPantherIcon(ctx, d.icon, dockX + (dockW - sz) / 2, cy - sz / 2, sz);
      if (engine.windows.some((win) => win.app === d.app)) {
        ctx.fillStyle = '#111827';
        ctx.beginPath();
        const tx = pos === 'left' ? dockX + 2 : dockX + dockW - 2;
        const dir = pos === 'left' ? 1 : -1;
        ctx.moveTo(tx, cy);
        ctx.lineTo(tx + 4 * dir, cy - 3.5);
        ctx.lineTo(tx + 4 * dir, cy + 3.5);
        ctx.closePath();
        ctx.fill();
      }
      hitRegions.push({
        id: `dock_${d.id}`,
        x: dockX,
        y: iy,
        w: dockW,
        h: step,
        cursor: 'pointer',
        onDown: () => engine.openApp(d.app),
      });
      iy += step;
    }
    const trashIcon = isPantherTrashFull(engine.vfs, engine.activeAccount) ? 'trash_full' : 'trash_empty';
    drawPantherIcon(ctx, trashIcon, dockX + (dockW - baseSize * 0.92) / 2, dockY + dockH - step, baseSize * 0.92);
    hitRegions.push({
      id: 'dock_trash',
      x: dockX,
      y: dockY + dockH - step,
      w: dockW,
      h: step,
      cursor: 'pointer',
      onDown: () => engine.openApp('finder', { path: `/Users/${engine.activeAccount}/.Trash` }),
    });
    return;
  }

  // Bottom Dock (authentic Mac OS X 10.3 translucent white glass shelf)
  const step = Math.min(baseSize + 7, (w - 44) / totalIcons);
  const dockW = totalIcons * step + 20;
  const dockH = baseSize + 12;
  const dockX = (w - dockW) / 2;
  const dockY = h - dockH - 4;

  // Translucent Aqua glass background + inner top specular bevel + hairline border
  roundRectPath(ctx, dockX, dockY, dockW, dockH, 7);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.56)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.88)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  roundRectPath(ctx, dockX - 0.5, dockY - 0.5, dockW + 1, dockH + 1, 7.5);
  ctx.strokeStyle = 'rgba(30, 41, 59, 0.25)';
  ctx.lineWidth = 1;
  ctx.stroke();

  let ix = dockX + 10;
  for (const d of engine.dockEntries) {
    const cx = ix + step / 2;
    const dist = Math.abs(engine.cursorX - cx);
    const mag =
      engine.prefs.dockMagnification && engine.cursorY > dockY - 34 && dist < 68
        ? 1 + 0.36 * Math.cos((dist / 68) * (Math.PI / 2))
        : 1;
    const sz = baseSize * mag;
    const bounce = d.bounceTime > 0 ? Math.abs(Math.sin(nowSec * 10)) * 11 : 0;
    const iy = dockY + dockH - sz - 7 - bounce;
    drawPantherIcon(ctx, d.icon, cx - sz / 2, iy, sz);

    // Classic Panther black triangle under open applications
    const runningWins = engine.windows.filter((win) => win.app === d.app);
    if (runningWins.length > 0) {
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.moveTo(cx, dockY + dockH - 5.5);
      ctx.lineTo(cx - 4, dockY + dockH - 1.5);
      ctx.lineTo(cx + 4, dockY + dockH - 1.5);
      ctx.closePath();
      ctx.fill();
    }

    if (engine.cursorY >= dockY - 10 && dist < step / 2) {
      ctx.fillStyle = '#ffffff';
      ctx.font = `bold 11px ${PANTHER_FONT}`;
      ctx.textAlign = 'center';
      ctx.shadowColor = 'rgba(0,0,0,0.88)';
      ctx.shadowBlur = 4;
      ctx.fillText(d.label, cx, dockY - 8);
      ctx.shadowBlur = 0;
    }

    hitRegions.push({
      id: `dock_${d.id}`,
      x: ix,
      y: dockY - 6,
      w: step,
      h: dockH + 8,
      cursor: 'pointer',
      onDown: () => engine.openApp(d.app),
      onRightClick: (lx) => {
        const items: Array<{ label: string; action: () => void }> = [
          { label: `Open ${d.label}`, action: () => engine.openApp(d.app) },
          { label: 'Show in Finder', action: () => engine.openApp('finder', { path: '/Applications' }) },
        ];
        if (d.id !== 'dock_finder') {
          items.push({ label: 'Remove from Dock', action: () => engine.removeFromDock(d.id, ix + lx, dockY + 20) });
        }
        if (runningWins.length > 0 && d.app !== 'finder') {
          items.push({
            label: `Quit ${d.label}`,
            action: () => {
              runningWins.forEach((rw) => engine.closeWindow(rw.id));
            },
          });
        }
        engine.contextMenu = {
          x: Math.max(8, Math.min(w - 156, ix + lx - 40)),
          y: dockY - items.length * 22 - 14,
          items,
        };
      },
    });
    ix += step;
  }

  // Classic Panther Dock Separator Line
  ctx.strokeStyle = 'rgba(45, 55, 72, 0.55)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(ix, dockY + 5);
  ctx.lineTo(ix, dockY + dockH - 5);
  ctx.stroke();

  hitRegions.push({
    id: 'dock_divider',
    x: ix - 4,
    y: dockY,
    w: 8,
    h: dockH,
    cursor: 'pointer',
    onRightClick: (lx) => {
      engine.contextMenu = {
        x: Math.max(8, Math.min(w - 170, ix + lx - 60)),
        y: dockY - 122,
        items: [
          {
            label: engine.prefs.dockMagnification ? 'Turn Magnification Off' : 'Turn Magnification On',
            action: () => {
              engine.prefs.dockMagnification = !engine.prefs.dockMagnification;
              engine.savePrefs();
            },
          },
          {
            label: engine.prefs.dockAutoHide ? 'Turn Hiding Off' : 'Turn Hiding On',
            action: () => {
              engine.prefs.dockAutoHide = !engine.prefs.dockAutoHide;
              engine.savePrefs();
            },
          },
          { label: 'Position on Left', action: () => engine.setDockPosition('left') },
          { label: 'Position on Bottom', action: () => engine.setDockPosition('bottom') },
          { label: 'Dock Preferences...', action: () => engine.openApp('sysprefs', { pane: 'dock' }) },
        ],
      };
    },
  });

  for (const mw of minWins) {
    const cx = ix + step / 2;
    drawPantherIcon(ctx, mw.icon, cx - baseSize / 2, dockY + 5, baseSize);
    hitRegions.push({
      id: `dock_min_${mw.id}`,
      x: ix,
      y: dockY,
      w: step,
      h: dockH,
      cursor: 'pointer',
      onDown: () => engine.focusWindow(mw.id),
    });
    ix += step;
  }

  // Trash Icon
  const trashIcon = isPantherTrashFull(engine.vfs, engine.activeAccount) ? 'trash_full' : 'trash_empty';
  drawPantherIcon(ctx, trashIcon, ix + step / 2 - baseSize / 2, dockY + 4, baseSize);
  if (engine.cursorY >= dockY - 10 && engine.cursorX >= ix && engine.cursorX <= ix + step) {
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold 11px ${PANTHER_FONT}`;
    ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(0,0,0,0.88)';
    ctx.shadowBlur = 4;
    ctx.fillText('Trash', ix + step / 2, dockY - 8);
    ctx.shadowBlur = 0;
  }
  hitRegions.push({
    id: 'dock_trash',
    x: ix,
    y: dockY - 6,
    w: step,
    h: dockH + 8,
    cursor: 'pointer',
    onDown: () => engine.openApp('finder', { path: `/Users/${engine.activeAccount}/.Trash` }),
    onRightClick: (lx) => {
      engine.contextMenu = {
        x: Math.min(w - 155, ix + lx - 60),
        y: dockY - 76,
        items: [
          { label: 'Open Trash', action: () => engine.openApp('finder', { path: `/Users/${engine.activeAccount}/.Trash` }) },
          { label: 'Empty Trash', action: () => engine.emptyTrash(false) },
          { label: 'Secure Empty Trash', action: () => engine.emptyTrash(true) },
        ],
      };
    },
  });

  // Dock poof cloud animation
  if (engine.dockPoof) {
    const p = 1 - engine.dockPoof.timer / 0.45;
    ctx.save();
    ctx.fillStyle = `rgba(255,255,255,${(1 - p) * 0.85})`;
    for (let k = 0; k < 6; k++) {
      const ang = (k / 6) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(engine.dockPoof.x + Math.cos(ang) * p * 18, engine.dockPoof.y - p * 14 + Math.sin(ang) * p * 12, 9 * (1 - p * 0.4), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawTopMenuBar(
  ctx: CanvasRenderingContext2D,
  engine: PantherEngine,
  hitRegions: PantherHitRegion[],
  w: number
): void {
  // Drop shadow directly under 22px Aqua Menu Bar onto wallpaper
  const barShadow = ctx.createLinearGradient(0, PANTHER_MENU_BAR_H, 0, PANTHER_MENU_BAR_H + 5);
  barShadow.addColorStop(0, 'rgba(0,0,0,0.28)');
  barShadow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = barShadow;
  ctx.fillRect(0, PANTHER_MENU_BAR_H, w, 5);

  // Glossy translucent Panther Aqua Menu Bar with subtle horizontal pinstripes
  const barGrad = ctx.createLinearGradient(0, 0, 0, PANTHER_MENU_BAR_H);
  barGrad.addColorStop(0, '#fcfdff');
  barGrad.addColorStop(0.45, '#f0f3f7');
  barGrad.addColorStop(0.5, '#e6eaf1');
  barGrad.addColorStop(1, '#eef1f6');
  ctx.fillStyle = barGrad;
  ctx.fillRect(0, 0, w, PANTHER_MENU_BAR_H);

  ctx.fillStyle = 'rgba(180, 190, 206, 0.25)';
  for (let py = 1; py < PANTHER_MENU_BAR_H - 1; py += 2) {
    ctx.fillRect(0, py, w, 1);
  }
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.fillRect(0, PANTHER_MENU_BAR_H - 1, w, 1);

  engine.menuAnchors = {};
  const activeWin = engine.windows.find((win) => win.id === engine.activeWindowId);
  const appName = getAppMenuDisplayName(activeWin?.app);

  // Apple Menu (Glossy Aqua Blue Apple Icon!)
  const appleSelected = engine.openMenuId === 'apple';
  engine.menuAnchors.apple = { x: 4, w: 30 };
  if (appleSelected) {
    const selG = ctx.createLinearGradient(0, 0, 0, PANTHER_MENU_BAR_H);
    selG.addColorStop(0, '#4f91f5');
    selG.addColorStop(1, '#2062d4');
    ctx.fillStyle = selG;
    ctx.fillRect(4, 0, 30, PANTHER_MENU_BAR_H - 1);
  }
  drawAquaBlueApple(ctx, 19, 11, 13.5, appleSelected);
  hitRegions.push({
    id: 'mb_apple',
    x: 4,
    y: 0,
    w: 30,
    h: PANTHER_MENU_BAR_H,
    cursor: 'pointer',
    onDown: () => {
      engine.openMenuId = engine.openMenuId === 'apple' ? null : 'apple';
    },
  });

  const menus = [
    { id: 'app', label: appName, bold: true },
    { id: 'file', label: 'File' },
    { id: 'edit', label: 'Edit' },
    { id: 'view', label: 'View' },
    { id: 'go', label: 'Go' },
    { id: 'window', label: 'Window' },
    { id: 'help', label: 'Help' },
  ];
  let mx = 36;
  const compactMenu = w <= 650;
  for (const m of menus) {
    ctx.font = `${m.bold ? 'bold ' : ''}12px ${PANTHER_FONT}`;
    const pad = compactMenu ? 10 : 14;
    const mw = ctx.measureText(m.label).width + pad;
    engine.menuAnchors[m.id] = { x: mx, w: mw };
    const isOpen = engine.openMenuId === m.id;
    if (isOpen) {
      const selG = ctx.createLinearGradient(0, 0, 0, PANTHER_MENU_BAR_H);
      selG.addColorStop(0, '#4f91f5');
      selG.addColorStop(1, '#2062d4');
      ctx.fillStyle = selG;
      ctx.fillRect(mx, 0, mw, PANTHER_MENU_BAR_H - 1);
    }
    ctx.fillStyle = isOpen ? '#ffffff' : '#111827';
    ctx.textAlign = 'left';
    ctx.fillText(m.label, mx + pad / 2, 15);
    hitRegions.push({
      id: `mb_${m.id}`,
      x: mx,
      y: 0,
      w: mw,
      h: PANTHER_MENU_BAR_H,
      cursor: 'pointer',
      onDown: () => {
        engine.openMenuId = engine.openMenuId === m.id ? null : m.id;
      },
    });
    mx += mw;
  }

  // Right Menu Bar Extras (Fast User Switcher, Clock, Classic, Sound, Displays — NO Spotlight/Bluetooth/Wi-Fi/Battery)
  let rx = w - 6;

  // 1. Fast User Switcher (Name + mini user silhouette)
  const userName = PANTHER_ACCOUNTS[engine.activeAccount].fullName;
  ctx.font = `11.5px ${PANTHER_FONT}`;
  const userW = ctx.measureText(userName).width + 24;
  const userX = rx - userW;
  engine.menuAnchors.users = { x: userX, w: userW };
  if (engine.openMenuId === 'users') {
    ctx.fillStyle = '#2d70de';
    ctx.fillRect(userX, 0, userW, PANTHER_MENU_BAR_H - 1);
  }
  const uFg = engine.openMenuId === 'users' ? '#ffffff' : '#111827';
  ctx.fillStyle = uFg;
  // Mini user silhouette
  ctx.beginPath();
  ctx.arc(userX + 10, 8, 2.7, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(userX + 10, 16, 4.5, Math.PI, 0);
  ctx.fill();
  ctx.textAlign = 'left';
  ctx.fillText(userName, userX + 18, 15);
  hitRegions.push({
    id: 'mb_users',
    x: userX,
    y: 0,
    w: userW,
    h: PANTHER_MENU_BAR_H,
    cursor: 'pointer',
    onDown: () => {
      engine.openMenuId = engine.openMenuId === 'users' ? null : 'users';
    },
  });
  rx = userX - 2;

  // 2. Live Clock Menu Extra (Digital or Analog dial)
  const now = new Date();
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const hr24 = now.getHours();
  const ampm = hr24 >= 12 ? 'PM' : 'AM';
  const hr12 = hr24 % 12 || 12;
  const mins = String(now.getMinutes()).padStart(2, '0');
  const clockStr = `${days[now.getDay()]} ${hr12}:${mins} ${ampm}`;
  const clockW = engine.clockAnalog ? 24 : ctx.measureText(clockStr).width + 12;
  const clockX = rx - clockW;
  engine.menuAnchors.clock = { x: clockX, w: clockW };
  if (engine.openMenuId === 'clock') {
    ctx.fillStyle = '#2d70de';
    ctx.fillRect(clockX, 0, clockW, PANTHER_MENU_BAR_H - 1);
  }
  const cFg = engine.openMenuId === 'clock' ? '#ffffff' : '#111827';
  if (engine.clockAnalog) {
    ctx.strokeStyle = cFg;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(clockX + 12, 11, 6.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(clockX + 12, 11);
    ctx.lineTo(clockX + 12, 7);
    ctx.moveTo(clockX + 12, 11);
    ctx.lineTo(clockX + 15.5, 12.5);
    ctx.stroke();
  } else {
    ctx.fillStyle = cFg;
    ctx.textAlign = 'center';
    ctx.fillText(clockStr, clockX + clockW / 2, 15);
  }
  hitRegions.push({
    id: 'mb_clock',
    x: clockX,
    y: 0,
    w: clockW,
    h: PANTHER_MENU_BAR_H,
    cursor: 'pointer',
    onDown: () => {
      engine.openMenuId = engine.openMenuId === 'clock' ? null : 'clock';
    },
  });
  rx = clockX - 2;

  // 3. Sound Volume Menu Extra (crisp vector speaker + waves)
  const sndW = 24;
  const sndX = rx - sndW;
  engine.menuAnchors.sound = { x: sndX, w: sndW };
  if (engine.openMenuId === 'sound') {
    ctx.fillStyle = '#2d70de';
    ctx.fillRect(sndX, 0, sndW, PANTHER_MENU_BAR_H - 1);
  }
  const sFg = engine.openMenuId === 'sound' ? '#ffffff' : '#1f2937';
  ctx.fillStyle = sFg;
  ctx.fillRect(sndX + 5, 9, 3, 4);
  ctx.beginPath();
  ctx.moveTo(sndX + 8, 9);
  ctx.lineTo(sndX + 12, 6);
  ctx.lineTo(sndX + 12, 16);
  ctx.lineTo(sndX + 8, 13);
  ctx.closePath();
  ctx.fill();
  if (!imacAudio.isMuted() && engine.prefs.alertVolume > 0) {
    ctx.strokeStyle = sFg;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(sndX + 12, 11, 3.2, -0.75, 0.75);
    ctx.stroke();
    if (engine.prefs.alertVolume > 45) {
      ctx.beginPath();
      ctx.arc(sndX + 12, 11, 5.6, -0.75, 0.75);
      ctx.stroke();
    }
  }
  hitRegions.push({
    id: 'mb_sound',
    x: sndX,
    y: 0,
    w: sndW,
    h: PANTHER_MENU_BAR_H,
    cursor: 'pointer',
    onDown: () => {
      engine.openMenuId = engine.openMenuId === 'sound' ? null : 'sound';
    },
  });
  rx = sndX - 2;

  // 4. Displays Menu Extra (vector CRT monitor icon)
  const dispW = 24;
  const dispX = rx - dispW;
  engine.menuAnchors.displays = { x: dispX, w: dispW };
  if (engine.openMenuId === 'displays') {
    ctx.fillStyle = '#2d70de';
    ctx.fillRect(dispX, 0, dispW, PANTHER_MENU_BAR_H - 1);
  }
  const dFg = engine.openMenuId === 'displays' ? '#ffffff' : '#1f2937';
  ctx.strokeStyle = dFg;
  ctx.lineWidth = 1.2;
  ctx.strokeRect(dispX + 5, 5.5, 13, 9.5);
  ctx.fillStyle = engine.openMenuId === 'displays' ? '#93c5fd' : '#3b82f6';
  ctx.fillRect(dispX + 6.5, 7, 10, 6.5);
  ctx.fillStyle = dFg;
  ctx.fillRect(dispX + 9, 15.5, 5, 1.5);
  hitRegions.push({
    id: 'mb_displays',
    x: dispX,
    y: 0,
    w: dispW,
    h: PANTHER_MENU_BAR_H,
    cursor: 'pointer',
    onDown: () => {
      engine.openMenuId = engine.openMenuId === 'displays' ? null : 'displays';
    },
  });
  rx = dispX - 2;

  // 5. Classic 9 Menu Extra (only shown when width > 640 so menus never collide)
  if (w > 640) {
    const clW = 20;
    const clX = rx - clW;
    engine.menuAnchors.classic = { x: clX, w: clW };
    if (engine.openMenuId === 'classic') {
      ctx.fillStyle = '#2d70de';
      ctx.fillRect(clX, 0, clW, PANTHER_MENU_BAR_H - 1);
    }
    ctx.fillStyle = engine.openMenuId === 'classic' ? '#ffffff' : '#c2410c';
    ctx.font = `bold 12px ${PANTHER_FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('9', clX + clW / 2, 15);
    hitRegions.push({
      id: 'mb_classic',
      x: clX,
      y: 0,
      w: clW,
      h: PANTHER_MENU_BAR_H,
      cursor: 'pointer',
      onDown: () => {
        engine.openMenuId = engine.openMenuId === 'classic' ? null : 'classic';
      },
    });
  }
}

interface PantherMenuItem {
  label?: string;
  shortcut?: string;
  checked?: boolean;
  disabled?: boolean;
  separator?: boolean;
  action?: () => void;
}

function drawActiveDropdownMenu(
  ctx: CanvasRenderingContext2D,
  engine: PantherEngine,
  hitRegions: PantherHitRegion[]
): void {
  if (!engine.openMenuId) return;
  const activeWin = engine.windows.find((win) => win.id === engine.activeWindowId);
  const appName = getAppMenuDisplayName(activeWin?.app);
  const isFinder = !activeWin || activeWin.app === 'finder';
  const curPath = activeWin?.finder?.cwd ?? `/Users/${engine.activeAccount}/Desktop`;
  const selPath = activeWin?.finder?.selectedPaths[0] ?? engine.desktopSelection[0] ?? curPath;

  const itemsByMenu: Record<string, PantherMenuItem[]> = {
    apple: [
      { label: 'About This Mac', action: () => engine.openApp('aboutmac') },
      { label: 'Software Update...', action: () => engine.openApp('softwareupdate') },
      {
        label: 'Mac OS X Software...',
        action: () => {
          const saf = engine.openApp('safari');
          if (saf.safari) {
            saf.safari.urlInput = 'http://www.apple.com/macosx/';
            saf.safari.tabs[saf.safari.activeTab].url = 'http://www.apple.com/macosx/';
          }
        },
      },
      { separator: true },
      { label: 'System Preferences...', action: () => engine.openApp('sysprefs') },
      {
        label: engine.prefs.dockMagnification ? 'Dock: Turn Magnification Off' : 'Dock: Turn Magnification On',
        action: () => {
          engine.prefs.dockMagnification = !engine.prefs.dockMagnification;
          engine.savePrefs();
        },
      },
      {
        label: `Dock Position: ${engine.prefs.dockPosition[0].toUpperCase() + engine.prefs.dockPosition.slice(1)}`,
        action: () => {
          const next = engine.prefs.dockPosition === 'bottom' ? 'left' : engine.prefs.dockPosition === 'left' ? 'right' : 'bottom';
          engine.setDockPosition(next);
        },
      },
      { separator: true },
      ...engine.recentApps.slice(0, 2).map((r) => ({
        label: `Recent: ${r.label}`,
        action: () => engine.openApp(r.app),
      })),
      { separator: true },
      { label: 'Force Quit...', shortcut: '⌥⌘⎋', action: () => engine.openApp('forcequit') },
      { separator: true },
      { label: 'Sleep', action: () => engine.toggleSleep() },
      { label: 'Restart...', action: () => engine.restartComputer('normal') },
      { label: 'Shut Down...', action: () => engine.requestShutDown() },
      { separator: true },
      {
        label: `Log Out ${PANTHER_ACCOUNTS[engine.activeAccount].fullName}...`,
        shortcut: '⇧⌘Q',
        action: () => {
          engine.bootPhase = 'login';
          engine.windows = [];
        },
      },
    ],
    app: [
      { label: `About ${appName}`, action: () => engine.openApp('aboutmac') },
      { separator: true },
      { label: 'Preferences...', shortcut: '⌘,', action: () => engine.openApp('sysprefs') },
      ...(isFinder
        ? [
            { label: 'Empty Trash...', shortcut: '⇧⌘⌫', action: () => engine.emptyTrash(false) },
            { label: 'Secure Empty Trash...', action: () => engine.emptyTrash(true) },
          ]
        : []),
      { separator: true },
      {
        label: `Hide ${appName}`,
        shortcut: '⌘H',
        disabled: !activeWin,
        action: () => {
          if (activeWin) engine.minimizeWindow(activeWin.id);
        },
      },
      {
        label: 'Hide Others',
        shortcut: '⌥⌘H',
        action: () => {
          engine.windows.forEach((w) => {
            if (w.id !== engine.activeWindowId) engine.minimizeWindow(w.id);
          });
        },
      },
      { label: 'Show All', action: () => engine.bringAllWindowsToFront() },
      { separator: true },
      {
        label: isFinder ? 'Aqua Icon Gallery' : `Quit ${appName}`,
        shortcut: isFinder ? '' : '⌘Q',
        action: () => {
          if (isFinder) engine.openApp('icongallery');
          else if (activeWin) engine.closeWindow(activeWin.id);
        },
      },
    ],
    file: [
      { label: 'New Finder Window', shortcut: '⌘N', action: () => engine.openApp('finder') },
      { label: 'New Folder', shortcut: '⇧⌘N', action: () => engine.createNewFolderInFinder(curPath) },
      {
        label: 'Open',
        shortcut: '⌘O',
        action: () => engine.openVfsNode(selPath),
      },
      {
        label: 'Close Window',
        shortcut: '⌘W',
        disabled: !activeWin,
        action: () => {
          if (activeWin) engine.closeWindow(activeWin.id);
        },
      },
      { separator: true },
      { label: 'Get Info', shortcut: '⌘I', action: () => engine.openApp('getinfo', { path: selPath }) },
      {
        label: 'Duplicate',
        shortcut: '⌘D',
        disabled: selPath === '/',
        action: () => engine.duplicateNode(selPath),
      },
      {
        label: 'Make Alias',
        shortcut: '⌘L',
        disabled: selPath === '/',
        action: () => engine.makeAlias(selPath),
      },
      {
        label: 'Move to Trash',
        shortcut: '⌘⌫',
        disabled: selPath === '/',
        action: () => engine.moveToTrash(selPath),
      },
      { separator: true },
      {
        label: engine.opticalDisc ? 'Eject Disc' : 'Eject',
        shortcut: '⌘E',
        disabled: !engine.opticalDisc,
        action: () => engine.ejectOpticalDisc(),
      },
      { label: 'Find...', shortcut: '⌘F', action: () => engine.openApp('sherlock') },
    ],
    edit: [
      { label: 'Undo', shortcut: '⌘Z', disabled: !activeWin?.textedit, action: () => {} },
      { label: 'Redo', shortcut: '⇧⌘Z', disabled: true, action: () => {} },
      { separator: true },
      {
        label: 'Cut',
        shortcut: '⌘X',
        disabled: !activeWin?.textedit,
        action: () => {
          if (activeWin?.textedit) {
            engine.clipboardText = activeWin.textedit.text;
            activeWin.textedit.text = '';
            activeWin.textedit.dirty = true;
          }
        },
      },
      {
        label: 'Copy',
        shortcut: '⌘C',
        action: () => {
          if (activeWin?.textedit) engine.clipboardText = activeWin.textedit.text;
          else if (activeWin) engine.clipboardText = activeWin.title;
        },
      },
      {
        label: 'Paste',
        shortcut: '⌘V',
        disabled: !engine.clipboardText,
        action: () => {
          if (activeWin?.textedit) {
            activeWin.textedit.text += engine.clipboardText;
            activeWin.textedit.dirty = true;
          }
        },
      },
      {
        label: 'Select All',
        shortcut: '⌘A',
        action: () => {
          if (activeWin?.finder) {
            activeWin.finder.selectedPaths = Object.keys(engine.vfs.nodes).filter(
              (p) => engine.vfs.nodes[p].parentPath === activeWin.finder!.cwd && !engine.vfs.nodes[p].hidden
            );
          }
        },
      },
      { separator: true },
      {
        label: 'Show Clipboard',
        action: () => {
          const te = engine.openApp('textedit');
          if (te.textedit) {
            te.title = 'Clipboard Contents';
            te.textedit.text = engine.clipboardText || '(Clipboard is currently empty)';
          }
        },
      },
    ],
    view: [
      {
        label: 'as Icons',
        shortcut: '⌘1',
        checked: activeWin?.finder?.viewMode === 'icon',
        disabled: !activeWin?.finder,
        action: () => {
          if (activeWin?.finder) engine.setFinderView(activeWin, 'icon');
        },
      },
      {
        label: 'as List',
        shortcut: '⌘2',
        checked: activeWin?.finder?.viewMode === 'list',
        disabled: !activeWin?.finder,
        action: () => {
          if (activeWin?.finder) engine.setFinderView(activeWin, 'list');
        },
      },
      {
        label: 'as Columns',
        shortcut: '⌘3',
        checked: activeWin?.finder?.viewMode === 'column',
        disabled: !activeWin?.finder,
        action: () => {
          if (activeWin?.finder) engine.setFinderView(activeWin, 'column');
        },
      },
      { separator: true },
      {
        label: 'Clean Up Selection',
        action: () => {
          engine.desktopIconOffsets = {};
        },
      },
      {
        label: activeWin?.finder?.showStatusBar ? 'Hide Status Bar' : 'Show Status Bar',
        disabled: !activeWin?.finder,
        action: () => {
          if (activeWin?.finder) activeWin.finder.showStatusBar = !activeWin.finder.showStatusBar;
        },
      },
      {
        label: 'Customize Toolbar...',
        disabled: !activeWin?.finder,
        action: () => {
          if (activeWin) {
            activeWin.sheet = {
              kind: 'customize_toolbar',
              title: 'Customize Toolbar',
              message: 'Drag your favorite items into the Finder toolbar (Done to close).',
              progress: 1,
            };
          }
        },
      },
    ],
    go: [
      {
        label: 'Back',
        shortcut: '⌘[',
        disabled: !activeWin?.finder || activeWin.finder.historyIdx <= 0,
        action: () => {
          if (activeWin?.finder && activeWin.finder.historyIdx > 0) {
            activeWin.finder.historyIdx--;
            activeWin.finder.cwd = activeWin.finder.history[activeWin.finder.historyIdx];
          }
        },
      },
      {
        label: 'Forward',
        shortcut: '⌘]',
        disabled: !activeWin?.finder || activeWin.finder.historyIdx >= activeWin.finder.history.length - 1,
        action: () => {
          if (activeWin?.finder && activeWin.finder.historyIdx < activeWin.finder.history.length - 1) {
            activeWin.finder.historyIdx++;
            activeWin.finder.cwd = activeWin.finder.history[activeWin.finder.historyIdx];
          }
        },
      },
      { separator: true },
      { label: 'Computer', shortcut: '⇧⌘C', action: () => engine.openApp('finder', { path: '/' }) },
      { label: 'Home', shortcut: '⇧⌘H', action: () => engine.openApp('finder', { path: `/Users/${engine.activeAccount}` }) },
      { label: 'Desktop', shortcut: '⇧⌘D', action: () => engine.openApp('finder', { path: `/Users/${engine.activeAccount}/Desktop` }) },
      { label: 'Applications', shortcut: '⇧⌘A', action: () => engine.openApp('finder', { path: '/Applications' }) },
      { label: 'Utilities', shortcut: '⇧⌘U', action: () => engine.openApp('finder', { path: '/Applications/Utilities' }) },
      { separator: true },
      { label: 'Terminal', action: () => engine.openApp('terminal') },
      { label: 'Sherlock 3', action: () => engine.openApp('sherlock') },
    ],
    window: [
      {
        label: 'Minimize',
        shortcut: '⌘M',
        disabled: !activeWin,
        action: () => {
          if (activeWin) engine.minimizeWindow(activeWin.id);
        },
      },
      {
        label: 'Zoom',
        disabled: !activeWin,
        action: () => {
          if (activeWin) engine.zoomWindow(activeWin.id);
        },
      },
      { separator: true },
      { label: 'Exposé: All Windows', shortcut: 'F9', action: () => { engine.exposeMode = 'all'; } },
      { label: 'Exposé: App Windows', shortcut: 'F10', action: () => { engine.exposeMode = 'app'; } },
      { label: 'Exposé: Desktop', shortcut: 'F11', action: () => { engine.exposeMode = 'desktop'; } },
      { separator: true },
      { label: 'Bring All to Front', action: () => engine.bringAllWindowsToFront() },
      ...(engine.windows.length > 0 ? [{ separator: true }] : []),
      ...engine.windows.map((win) => ({
        label: win.title.slice(0, 26),
        checked: win.id === engine.activeWindowId && !win.minimized,
        action: () => engine.focusWindow(win.id),
      })),
    ],
    help: [
      { label: 'Mac Help', shortcut: '⌘?', action: () => engine.openApp('aboutmac') },
      { label: 'System Profiler', action: () => engine.openApp('systemprofiler') },
      { label: 'Aqua Icon Gallery', action: () => engine.openApp('icongallery') },
      { separator: true },
      { label: 'Simulate Kernel Panic', action: () => engine.triggerKernelPanic() },
    ],
    displays: (['640x480', '800x600', '1024x768'] as PantherResolution[]).map((res) => ({
      label: res.replace('x', ' × '),
      checked: engine.prefs.resolution === res,
      action: () => engine.setResolution(res),
    })).concat([
      { separator: true } as never,
      { label: 'Displays Preferences...', checked: false, action: () => engine.openApp('sysprefs', { pane: 'displays' }) },
    ]),
    sound: [
      { label: imacAudio.isMuted() ? 'Unmute Sound' : 'Mute Sound', checked: imacAudio.isMuted(), action: () => imacAudio.setMuted(!imacAudio.isMuted()) },
      { separator: true },
      ...[25, 50, 75, 100].map((v) => ({
        label: `Volume ${v}%`,
        checked: !imacAudio.isMuted() && Math.abs(engine.prefs.alertVolume - v) <= 12,
        action: () => {
          imacAudio.setMuted(false);
          engine.setAlertVolume(v);
        },
      })),
      { separator: true },
      { label: 'Sound Preferences...', action: () => engine.openApp('sysprefs', { pane: 'sound' }) },
    ],
    classic: [
      { label: 'Start Classic Environment', action: () => engine.openApp('classic') },
      { label: 'Boot Mac OS 9.2.2', action: () => { engine.prefs.startupOs = 'os9'; engine.bootPhase = 'macos9'; } },
      { label: 'Classic Preferences...', action: () => engine.openApp('sysprefs', { pane: 'classic' }) },
    ],
    clock: [
      { label: 'Friday, Oct 24, 2003 (Panther Launch)', disabled: true },
      { separator: true },
      { label: 'View as Text', checked: !engine.clockAnalog, action: () => { engine.clockAnalog = false; } },
      { label: 'View as Icon (Analog)', checked: engine.clockAnalog, action: () => { engine.clockAnalog = true; } },
      { separator: true },
      { label: 'Open Date & Time...', action: () => engine.openApp('sysprefs', { pane: 'datetime' }) },
    ],
    users: [
      {
        label: 'Alex Mercer (Admin)',
        checked: engine.activeAccount === 'alex',
        action: () => engine.fastSwitchUser('alex'),
      },
      {
        label: 'Taylor Park',
        checked: engine.activeAccount === 'taylor',
        action: () => engine.fastSwitchUser('taylor'),
      },
      { separator: true },
      {
        label: 'Login Window...',
        action: () => {
          engine.bootPhase = 'login';
          engine.openMenuId = null;
        },
      },
    ],
  };

  const items = itemsByMenu[engine.openMenuId];
  if (!items) return;

  const anchor = engine.menuAnchors[engine.openMenuId];
  const mw = engine.openMenuId === 'apple' || engine.openMenuId === 'file' || engine.openMenuId === 'window' ? 220 : 206;
  const isRightExtra = ['displays', 'sound', 'classic', 'clock', 'users'].includes(engine.openMenuId);
  const rawX = anchor ? (isRightExtra ? anchor.x + anchor.w - mw : anchor.x) : 40;
  const x = Math.max(4, Math.min(engine.screenWidth - mw - 4, rawX));
  const y = PANTHER_MENU_BAR_H;

  let totalH = 8;
  for (const it of items) {
    totalH += it.separator ? 9 : 21;
  }

  // Translucent Panther dropdown with soft drop shadow & subtle pinstripes
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.34)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 5;
  roundRectPath(ctx, x, y, mw, totalH, 5);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
  ctx.fill();
  ctx.restore();

  drawAquaPinstripes(ctx, x + 1, y + 1, mw - 2, totalH - 2, 0.45);
  roundRectPath(ctx, x, y, mw, totalH, 5);
  ctx.strokeStyle = 'rgba(110, 122, 140, 0.65)';
  ctx.lineWidth = 1;
  ctx.stroke();

  let iy = y + 4;
  items.forEach((it, idx) => {
    if (it.separator) {
      ctx.fillStyle = 'rgba(148, 163, 184, 0.45)';
      ctx.fillRect(x + 2, iy + 4, mw - 4, 1);
      iy += 9;
      return;
    }

    const rowH = 21;
    const hovered =
      !it.disabled &&
      engine.cursorX >= x &&
      engine.cursorX <= x + mw &&
      engine.cursorY >= iy &&
      engine.cursorY < iy + rowH;

    if (hovered) {
      const hg = ctx.createLinearGradient(x, iy, x, iy + rowH);
      hg.addColorStop(0, '#5193f7');
      hg.addColorStop(1, '#2063d6');
      ctx.fillStyle = hg;
      ctx.fillRect(x + 1, iy, mw - 2, rowH);
    }

    const fg = it.disabled ? '#9ca3af' : hovered ? '#ffffff' : '#111827';
    ctx.fillStyle = fg;
    ctx.font = `11.5px ${PANTHER_FONT}`;
    ctx.textAlign = 'left';
    if (it.checked) {
      ctx.fillText('✓', x + 7, iy + 14.5);
    }
    ctx.fillText((it.label ?? '').slice(0, 30), x + 21, iy + 14.5);

    if (it.shortcut) {
      ctx.fillStyle = it.disabled ? '#9ca3af' : hovered ? 'rgba(255,255,255,0.92)' : '#64748b';
      ctx.font = `10.5px ${PANTHER_FONT}`;
      ctx.textAlign = 'right';
      ctx.fillText(it.shortcut, x + mw - 10, iy + 14.5);
    }

    if (!it.disabled && it.action) {
      const act = it.action;
      hitRegions.push({
        id: `dd_${engine.openMenuId}_${idx}`,
        x,
        y: iy,
        w: mw,
        h: rowH,
        cursor: 'pointer',
        onDown: () => {
          engine.openMenuId = null;
          act();
        },
      });
    }
    iy += rowH;
  });
}
