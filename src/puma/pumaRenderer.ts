import { PumaEngine } from './pumaEngine';
import { drawPumaIcon } from './pumaIcons';
import { drawAquaGelButton, drawAquaPinstripes, renderPumaWindowBody, roundRectPath } from './pumaRendererApps';
import { PumaWallpaperId, PumaWindow } from './pumaTypes';
import { PUMA_ACCOUNTS, PUMA_OPTICAL_DISCS } from './pumaVfs';

export function renderPumaScreen(ctx: CanvasRenderingContext2D, engine: PumaEngine): void {
  const W = engine.screenWidth;
  const H = engine.screenHeight;
  engine.hitRegions = [];

  if (engine.bootPhase === 'off' || engine.bootPhase === 'sleep') {
    ctx.fillStyle = '#05070c';
    ctx.fillRect(0, 0, W, H);
    return;
  }

  if (engine.bootPhase === 'chime') {
    ctx.fillStyle = '#d1d5db';
    ctx.fillRect(0, 0, W, H);
    return;
  }

  if (engine.bootPhase === 'apple_boot') {
    ctx.fillStyle = '#d4d8df';
    ctx.fillRect(0, 0, W, H);
    // Classic Mac OS X 10.1 Puma boot uses the iconic smiling Happy Mac emblem!
    drawPumaIcon(ctx, 'finder', W / 2, H / 2 - 14, 62);
    ctx.fillStyle = '#475569';
    ctx.font = '11.5px "Lucida Grande", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Starting Mac OS X 10.1.2...', W / 2, H / 2 + 44);
    return;
  }

  if (engine.bootPhase === 'verbose' || engine.bootPhase === 'single_user') {
    ctx.fillStyle = '#07090e';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#e5e7eb';
    ctx.font = '12.5px Monaco, monospace';
    ctx.textAlign = 'left';
    engine.bootLogLines.forEach((line, i) => {
      ctx.fillText(line, 24, 34 + i * 20);
    });
    return;
  }

  if (engine.bootPhase === 'aqua_welcome') {
    drawPumaWallpaper(ctx, W, H, engine.prefs.wallpaper);
    const pw = 360;
    const ph = 158;
    const px = Math.round((W - pw) / 2);
    const py = Math.round((H - ph) / 2);
    roundRectPath(ctx, px, py, pw, ph, 10);
    ctx.fillStyle = 'rgba(248, 250, 252, 0.96)';
    ctx.fill();
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = '#1e293b';
    ctx.font = 'bold 26px "Lucida Grande", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Mac OS X', W / 2, py + 52);
    ctx.fillStyle = '#475569';
    ctx.font = '12px "Lucida Grande", Arial, sans-serif';
    ctx.fillText('Starting Up iMac G4 Flat Panel...', W / 2, py + 80);

    // Aqua blue candy-cane progress bar
    roundRectPath(ctx, px + 36, py + 106, pw - 72, 16, 8);
    ctx.fillStyle = '#e2e8f0';
    ctx.fill();
    ctx.strokeStyle = '#94a3b8';
    ctx.stroke();
    roundRectPath(ctx, px + 38, py + 108, Math.max(14, (pw - 76) * engine.welcomeProgress), 12, 6);
    const pg = ctx.createLinearGradient(0, py + 108, 0, py + 120);
    pg.addColorStop(0, '#93c5fd');
    pg.addColorStop(0.5, '#2563eb');
    pg.addColorStop(1, '#60a5fa');
    ctx.fillStyle = pg;
    ctx.fill();
    return;
  }

  if (engine.bootPhase === 'login') {
    drawPumaWallpaper(ctx, W, H, engine.prefs.wallpaper);
    const lw = 380;
    const lh = 264;
    const lx = Math.round((W - lw) / 2);
    const ly = Math.round((H - lh) / 2);
    roundRectPath(ctx, lx, ly, lw, lh, 12);
    ctx.fillStyle = 'rgba(244, 246, 250, 0.96)';
    ctx.fill();
    ctx.strokeStyle = '#94a3b8';
    ctx.stroke();

    ctx.fillStyle = '#1e293b';
    ctx.font = 'bold 22px "Lucida Grande", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Mac OS X 10.1.2', W / 2, ly + 42);
    ctx.font = '11.5px "Lucida Grande", Arial, sans-serif';
    ctx.fillStyle = '#64748b';
    ctx.fillText('Select an account to log in:', W / 2, ly + 66);

    PUMA_ACCOUNTS.forEach((acc, i) => {
      const ay = ly + 88 + i * 62;
      roundRectPath(ctx, lx + 28, ay, lw - 56, 52, 8);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.strokeStyle = '#cbd5e1';
      ctx.stroke();
      drawPumaIcon(ctx, acc.picture === 'sunflower' ? 'home' : 'applications', lx + 56, ay + 26, 30);
      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 13px "Lucida Grande", Arial, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(acc.fullName, lx + 82, ay + 24);
      ctx.fillStyle = '#64748b';
      ctx.font = '10.5px "Lucida Grande", Arial, sans-serif';
      ctx.fillText(acc.passwordHint, lx + 82, ay + 40);
      engine.hitRegions.push({
        id: `login:${acc.id}`,
        x: lx + 28,
        y: ay,
        w: lw - 56,
        h: 52,
        cursor: 'pointer',
        onDown: () => engine.logInAccount(acc.id),
      });
    });

    drawAquaGelButton(ctx, engine, 'login_rst', lx + 46, ly + lh - 40, 110, 24, 'Restart', false, () => {
      engine.restartComputer('normal');
    });
    drawAquaGelButton(ctx, engine, 'login_off', lx + lw - 156, ly + lh - 40, 110, 24, 'Shut Down', false, () => {
      engine.requestShutDown();
    });
    drawCursor(ctx, engine.pointerX, engine.pointerY);
    return;
  }

  if (engine.bootPhase === 'kernel_panic') {
    drawPumaWallpaper(ctx, W, H, engine.prefs.wallpaper);
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(0, 0, W, H);
    const pw = 400;
    const ph = 180;
    const px = Math.round((W - pw) / 2);
    const py = Math.round((H - ph) / 2);
    roundRectPath(ctx, px, py, pw, ph, 10);
    ctx.fillStyle = '#1f2937';
    ctx.fill();
    ctx.strokeStyle = '#9ca3af';
    ctx.stroke();
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 14px "Lucida Grande", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('You need to restart your computer.', W / 2, py + 62);
    ctx.font = '11.5px "Lucida Grande", Arial, sans-serif';
    ctx.fillText('Hold down the Power button for several seconds or press Return.', W / 2, py + 92);
    drawAquaGelButton(ctx, engine, 'kp_rst', W / 2 - 58, py + 124, 116, 26, 'Restart Now', true, () => {
      engine.restartComputer('normal');
    });
    drawCursor(ctx, engine.pointerX, engine.pointerY);
    return;
  }

  if (engine.bootPhase === 'macos9') {
    ctx.fillStyle = '#9ea6b8';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#dedede';
    ctx.fillRect(0, 0, W, 22);
    ctx.fillStyle = '#111827';
    ctx.font = 'bold 12px Charcoal, Geneva, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('   File   Edit   View   Special   Help', 14, 15);
    const dw = 320;
    const dh = 140;
    ctx.fillStyle = '#eeeeee';
    ctx.fillRect(W / 2 - dw / 2, H / 2 - dh / 2, dw, dh);
    ctx.strokeStyle = '#111827';
    ctx.strokeRect(W / 2 - dw / 2, H / 2 - dh / 2, dw, dh);
    ctx.fillStyle = '#111827';
    ctx.textAlign = 'center';
    ctx.fillText('Mac OS 9.2.2 Startup Volume', W / 2, H / 2 - 18);
    drawAquaGelButton(ctx, engine, 'os9_back', W / 2 - 86, H / 2 + 12, 172, 26, 'Switch back to OS X 10.1', true, () => {
      engine.prefs.startupOs = 'osx';
      engine.bootPhase = 'desktop';
      engine.openStarterWorkspace();
      engine.savePrefs();
    });
    drawCursor(ctx, engine.pointerX, engine.pointerY);
    return;
  }

  // ===========================================================================
  // DESKTOP: AQUA BLUE WALLPAPER + DESKTOP VOLUMES + WINDOWS + DOCK + MENU BAR
  // ===========================================================================
  drawPumaWallpaper(ctx, W, H, engine.prefs.wallpaper);

  // Desktop right-side volumes
  const deskIcons: Array<{ id: string; label: string; icon: 'hd' | 'cd'; path: string }> = [
    { id: 'hd', label: 'Macintosh HD', icon: 'hd', path: '/' },
  ];
  if (engine.opticalDisc) {
    const spec = PUMA_OPTICAL_DISCS.find((d) => d.id === engine.opticalDisc);
    if (spec) {
      deskIcons.push({ id: 'disc', label: spec.volumeName, icon: 'cd', path: `/Volumes/${spec.volumeName}` });
    }
  }
  deskIcons.forEach((di, idx) => {
    const ix = W - 88;
    const iy = 42 + idx * 82;
    const sel = engine.selectedDesktopIcon === di.id;
    if (sel) {
      roundRectPath(ctx, ix - 4, iy - 4, 72, 54, 6);
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.fill();
    }
    drawPumaIcon(ctx, di.icon, ix + 32, iy + 22, 40);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 10.5px "Lucida Grande", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(0,0,0,0.7)';
    ctx.shadowBlur = 3;
    ctx.fillText(di.label, ix + 32, iy + 58);
    ctx.shadowBlur = 0;

    engine.hitRegions.push({
      id: `desk_${di.id}`,
      x: ix - 4,
      y: iy - 4,
      w: 72,
      h: 66,
      cursor: 'pointer',
      onDown: () => { engine.selectedDesktopIcon = di.id; },
      onDblClick: () => engine.openApp('finder', { path: di.path }),
    });
  });

  // Open windows sorted by zIndex
  const ordered = [...engine.windows].filter((w) => !w.minimized).sort((a, b) => a.zIndex - b.zIndex);
  for (const w of ordered) {
    renderPumaWindowChrome(ctx, engine, w, w.id === engine.activeWindowId);
  }

  // Translucent Aqua Dock (bottom)
  renderPumaDock(ctx, engine, W, H);

  // Top Translucent Pinstripe Menu Bar + Blue Apple
  renderPumaMenuBar(ctx, engine, W);

  // Active Menu Bar Dropdown
  if (engine.openTopMenu) {
    renderTopMenuDropdown(ctx, engine);
  }

  // Hardware Cursor
  drawCursor(ctx, engine.pointerX, engine.pointerY);
}

function drawPumaWallpaper(ctx: CanvasRenderingContext2D, W: number, H: number, id: PumaWallpaperId): void {
  if (id === 'aqua_graphite') {
    const g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, '#334155');
    g.addColorStop(0.5, '#64748b');
    g.addColorStop(1, '#1e293b');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  } else if (id === 'snow_linen') {
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(0, 0, W, H);
  } else if (id === 'solid_blue') {
    ctx.fillStyle = '#1e5aa8';
    ctx.fillRect(0, 0, W, H);
  } else {
    // Classic Mac OS X 10.1 Aqua Blue Swirl matching imac-g4-montage_34c685bf.jpeg!
    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, id === 'puma_swirl' ? '#0f3c94' : '#1360c4');
    bg.addColorStop(0.48, '#2b88eb');
    bg.addColorStop(1, '#09439e');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Sweeping luminous Aqua ribbons
    ctx.save();
    for (let s = 0; s < 4; s++) {
      const grad = ctx.createLinearGradient(0, H * (0.1 + s * 0.2), W, H * (0.8 - s * 0.12));
      grad.addColorStop(0, 'rgba(147, 197, 253, 0.24)');
      grad.addColorStop(0.5, 'rgba(59, 130, 246, 0.08)');
      grad.addColorStop(1, 'rgba(219, 234, 254, 0.20)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(-40, H * (0.25 + s * 0.16));
      ctx.bezierCurveTo(W * 0.3, H * (0.04 + s * 0.18), W * 0.65, H * (0.82 - s * 0.14), W + 40, H * (0.38 + s * 0.12));
      ctx.lineTo(W + 40, H * (0.62 + s * 0.12));
      ctx.bezierCurveTo(W * 0.6, H * (0.98 - s * 0.12), W * 0.28, H * (0.24 + s * 0.16), -40, H * (0.52 + s * 0.16));
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
}

function renderPumaWindowChrome(
  ctx: CanvasRenderingContext2D,
  engine: PumaEngine,
  w: PumaWindow,
  isActive: boolean
): void {
  const titleH = 22;
  ctx.save();
  ctx.shadowColor = isActive ? 'rgba(0,0,0,0.42)' : 'rgba(0,0,0,0.22)';
  ctx.shadowBlur = isActive ? 18 : 9;
  ctx.shadowOffsetY = isActive ? 7 : 3;
  roundRectPath(ctx, w.x, w.y, w.w, w.h, 6);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.restore();

  ctx.strokeStyle = isActive ? 'rgba(15,23,42,0.34)' : 'rgba(100,116,139,0.35)';
  ctx.lineWidth = 1;
  roundRectPath(ctx, w.x, w.y, w.w, w.h, 6);
  ctx.stroke();

  // Clip inner window
  ctx.save();
  roundRectPath(ctx, w.x, w.y, w.w, w.h, 6);
  ctx.clip();

  // Aqua pinstripe title bar (10.1 signature!)
  if (isActive) {
    drawAquaPinstripes(ctx, w.x, w.y, w.w, titleH, '#f5f7fb', '#e2e6ef');
  } else {
    ctx.fillStyle = '#edf0f5';
    ctx.fillRect(w.x, w.y, w.w, titleH);
  }
  ctx.strokeStyle = '#cbd5e1';
  ctx.beginPath();
  ctx.moveTo(w.x, w.y + titleH);
  ctx.lineTo(w.x + w.w, w.y + titleH);
  ctx.stroke();

  // Traffic Light Aqua Jelly Buttons
  const lights: Array<{ key: 'close' | 'min' | 'zoom'; cx: number; color: string; action: () => void }> = [
    { key: 'close', cx: w.x + 14, color: isActive ? '#ef4444' : '#cbd5e1', action: () => engine.closeWindow(w.id) },
    { key: 'min', cx: w.x + 31, color: isActive ? '#f59e0b' : '#cbd5e1', action: () => engine.minimizeWindow(w.id) },
    { key: 'zoom', cx: w.x + 48, color: isActive ? '#22c55e' : '#cbd5e1', action: () => engine.zoomWindow(w.id) },
  ];
  for (const l of lights) {
    ctx.fillStyle = l.color;
    ctx.beginPath();
    ctx.arc(l.cx, w.y + 11, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath();
    ctx.arc(l.cx - 1.2, w.y + 9.2, 2.1, 0, Math.PI * 2);
    ctx.fill();
    engine.hitRegions.push({
      id: `tl:${w.id}:${l.key}`,
      x: l.cx - 7,
      y: w.y + 4,
      w: 14,
      h: 14,
      cursor: 'pointer',
      onDown: l.action,
    });
  }

  ctx.fillStyle = isActive ? '#0f172a' : '#64748b';
  ctx.font = 'bold 11.5px "Lucida Grande", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(w.title, w.x + w.w / 2, w.y + 15);

  // Title drag bar (after traffic lights so lights stay on top)
  engine.hitRegions.push({
    id: `win_drag:${w.id}`,
    x: w.x + 58,
    y: w.y,
    w: w.w - 58,
    h: titleH,
    cursor: 'move',
    onDblClick: () => engine.minimizeWindow(w.id),
  });

  // Window body hit focus
  engine.hitRegions.push({
    id: `win_body:${w.id}`,
    x: w.x,
    y: w.y + titleH,
    w: w.w,
    h: w.h - titleH,
    cursor: 'default',
    onDown: () => engine.focusWindow(w.id),
  });

  renderPumaWindowBody(ctx, engine, w, w.x, w.y + titleH, w.w, w.h - titleH);

  // Bottom-right resize grip
  ctx.strokeStyle = '#94a3b8';
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.moveTo(w.x + w.w - 4 - i * 4, w.y + w.h - 2);
    ctx.lineTo(w.x + w.w - 2, w.y + w.h - 4 - i * 4);
    ctx.stroke();
  }
  engine.hitRegions.push({
    id: `win_resize:${w.id}`,
    x: w.x + w.w - 14,
    y: w.y + w.h - 14,
    w: 14,
    h: 14,
    cursor: 'pointer',
  });

  ctx.restore();
}

function renderPumaDock(ctx: CanvasRenderingContext2D, engine: PumaEngine, W: number, H: number): void {
  if (engine.prefs.dockAutoHide && engine.pointerY < H - 56) return;
  const items = engine.getDockItems();
  const baseSize = engine.prefs.dockSize;
  const gap = 8;
  const totalW = items.length * (baseSize + gap) + 18;
  const dockH = baseSize + 14;
  const dx = Math.round((W - totalW) / 2);
  const dy = H - dockH - 4;

  // Classic 10.1 translucent white frosted Dock rectangle
  ctx.save();
  roundRectPath(ctx, dx, dy, totalW, dockH, 4);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.56)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();

  items.forEach((item, idx) => {
    const hovered = engine.hoverDockIdx === idx && engine.prefs.dockMagnification;
    const iconSize = hovered ? baseSize + 10 : baseSize;
    const ix = dx + 12 + idx * (baseSize + gap) + baseSize / 2;
    const iy = dy + dockH / 2 - (hovered ? 6 : 1);

    // Subtle divider before Trash / @
    if (item.id === 'applesite') {
      ctx.strokeStyle = 'rgba(30, 41, 59, 0.32)';
      ctx.beginPath();
      ctx.moveTo(ix - baseSize / 2 - 4, dy + 6);
      ctx.lineTo(ix - baseSize / 2 - 4, dy + dockH - 6);
      ctx.stroke();
    }

    drawPumaIcon(ctx, item.icon, ix, iy, iconSize);

    // Classic OS X 10.1 black up-triangle under running apps
    if (item.running) {
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.moveTo(ix, dy + dockH - 6);
      ctx.lineTo(ix - 3.5, dy + dockH - 1);
      ctx.lineTo(ix + 3.5, dy + dockH - 1);
      ctx.closePath();
      ctx.fill();
    }

    if (hovered) {
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      const tw = ctx.measureText(item.label).width + 14;
      roundRectPath(ctx, ix - tw / 2, dy - 24, tw, 18, 9);
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 11px "Lucida Grande", Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(item.label, ix, dy - 11);
    }

    engine.hitRegions.push({
      id: `dock:${idx}`,
      x: ix - baseSize / 2 - 3,
      y: dy,
      w: baseSize + 6,
      h: dockH,
      cursor: 'pointer',
      onDown: item.action,
    });
  });
}

function renderPumaMenuBar(ctx: CanvasRenderingContext2D, engine: PumaEngine, W: number): void {
  const barH = 22;
  drawAquaPinstripes(ctx, 0, 0, W, barH, 'rgba(252,253,255,0.92)', 'rgba(235,240,248,0.88)');
  ctx.strokeStyle = 'rgba(148,163,184,0.65)';
  ctx.beginPath();
  ctx.moveTo(0, barH);
  ctx.lineTo(W, barH);
  ctx.stroke();

  const names = engine.getTopMenuNames();
  let curX = 12;
  names.forEach((m, idx) => {
    const label = m === 'apple' ? '' : m;
    const isApple = m === 'apple';
    const isOpen = engine.openTopMenu === m;
    ctx.font = `${isApple || idx === 1 ? 'bold ' : ''}${isApple ? 15 : 12}px "Lucida Grande", Arial, sans-serif`;
    const mw = ctx.measureText(label).width + 16;
    if (isOpen) {
      ctx.fillStyle = engine.prefs.appearance === 'graphite' ? '#64748b' : '#2563eb';
      ctx.fillRect(curX - 4, 0, mw, barH);
    }
    ctx.fillStyle = isOpen ? '#ffffff' : isApple ? '#2563eb' : '#0f172a';
    ctx.textAlign = 'left';
    ctx.fillText(label, curX + 4, isApple ? 16 : 15);
    engine.hitRegions.push({
      id: `menu:${m}`,
      x: curX - 4,
      y: 0,
      w: mw,
      h: barH,
      cursor: 'pointer',
      onDown: () => {
        engine.openTopMenu = engine.openTopMenu === m ? null : m;
      },
    });
    curX += mw;
  });

  // Right-side Menu Extras (Displays, Sound, Clock — matching "Mon 7:40 AM" aesthetic)
  ctx.fillStyle = '#0f172a';
  ctx.font = '11.5px "Lucida Grande", Arial, sans-serif';
  ctx.textAlign = 'right';
  const now = new Date();
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const hh = now.getHours();
  const ampm = hh >= 12 ? 'PM' : 'AM';
  const h12 = hh % 12 || 12;
  const mm = now.getMinutes().toString().padStart(2, '0');
  const clockStr = `${days[now.getDay()]} ${h12}:${mm} ${ampm}`;
  ctx.fillText(`🔊   🖥   ${clockStr}`, W - 12, 15);
}

function renderTopMenuDropdown(ctx: CanvasRenderingContext2D, engine: PumaEngine): void {
  const menu = engine.openTopMenu!;
  const items = engine.getTopMenuItems(menu);
  const trigger = engine.hitRegions.find((r) => r.id === `menu:${menu}`);
  const mx = trigger ? trigger.x : 12;
  const my = 22;
  const mw = 216;
  let totalH = 10;
  for (const it of items) totalH += it.divider ? 8 : 21;

  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.28)';
  ctx.shadowBlur = 12;
  ctx.shadowOffsetY = 4;
  roundRectPath(ctx, mx, my, mw, totalH, 4);
  ctx.fillStyle = 'rgba(252,253,255,0.96)';
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = '#94a3b8';
  roundRectPath(ctx, mx, my, mw, totalH, 4);
  ctx.stroke();

  let iy = my + 5;
  items.forEach((it) => {
    if (it.divider) {
      ctx.strokeStyle = '#cbd5e1';
      ctx.beginPath();
      ctx.moveTo(mx + 6, iy + 4);
      ctx.lineTo(mx + mw - 6, iy + 4);
      ctx.stroke();
      iy += 8;
    } else {
      ctx.fillStyle = it.disabled ? '#94a3b8' : '#0f172a';
      ctx.font = '11.5px "Lucida Grande", Arial, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(it.label, mx + 12, iy + 14);
      if (it.shortcut) {
        ctx.textAlign = 'right';
        ctx.fillStyle = '#64748b';
        ctx.fillText(it.shortcut, mx + mw - 10, iy + 14);
      }
      if (!it.disabled && it.action) {
        engine.hitRegions.push({
          id: `menuitem:${menu}:${it.id}`,
          x: mx,
          y: iy,
          w: mw,
          h: 21,
          cursor: 'pointer',
          onDown: () => {
            engine.openTopMenu = null;
            it.action?.();
          },
        });
      }
      iy += 21;
    }
  });
}

function drawCursor(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = '#000000';
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, 17);
  ctx.lineTo(4.2, 13.2);
  ctx.lineTo(7.4, 20);
  ctx.lineTo(9.8, 18.8);
  ctx.lineTo(6.6, 12.2);
  ctx.lineTo(11.8, 12.2);
  ctx.closePath();
  ctx.stroke();
  ctx.fill();
  ctx.restore();
}
