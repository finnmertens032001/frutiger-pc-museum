import { XP_HEIGHT, XP_WIDTH, XpEngine } from './xpEngine';
import { XpWindowState } from './xpTypes';

function drawBlissWallpaper(ctx: CanvasRenderingContext2D, theme: 'bliss' | 'azul' | 'verde'): void {
  const skyGrad = ctx.createLinearGradient(0, 0, 0, XP_HEIGHT * 0.65);
  if (theme === 'bliss') {
    skyGrad.addColorStop(0, '#1e69d2');
    skyGrad.addColorStop(0.6, '#58a6f0');
    skyGrad.addColorStop(1, '#bde3fb');
  } else if (theme === 'azul') {
    skyGrad.addColorStop(0, '#0a3d8f');
    skyGrad.addColorStop(1, '#3aa1df');
  } else {
    skyGrad.addColorStop(0, '#0f5c52');
    skyGrad.addColorStop(1, '#6de0c8');
  }
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, XP_WIDTH, XP_HEIGHT);

  // Soft white Bliss clouds
  ctx.fillStyle = 'rgba(255,255,255,0.82)';
  const drawCloud = (cx: number, cy: number, s: number) => {
    ctx.beginPath();
    ctx.ellipse(cx, cy, 70 * s, 20 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(cx - 35 * s, cy + 6 * s, 40 * s, 14 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 38 * s, cy + 7 * s, 44 * s, 15 * s, 0, 0, Math.PI * 2);
    ctx.fill();
  };
  drawCloud(190, 120, 1.15);
  drawCloud(560, 88, 1.4);
  drawCloud(690, 155, 0.85);

  // Distant sunlit hill
  ctx.beginPath();
  ctx.moveTo(0, 395);
  ctx.quadraticCurveTo(260, 315, 540, 365);
  ctx.quadraticCurveTo(690, 385, XP_WIDTH, 345);
  ctx.lineTo(XP_WIDTH, XP_HEIGHT);
  ctx.lineTo(0, XP_HEIGHT);
  ctx.closePath();
  const farHill = ctx.createLinearGradient(0, 315, 0, XP_HEIGHT);
  farHill.addColorStop(0, '#5bb524');
  farHill.addColorStop(1, '#266d11');
  ctx.fillStyle = farHill;
  ctx.fill();

  // Foreground rolling sunlit Bliss hill
  ctx.beginPath();
  ctx.moveTo(0, 445);
  ctx.quadraticCurveTo(230, 345, 510, 420);
  ctx.quadraticCurveTo(660, 460, XP_WIDTH, 415);
  ctx.lineTo(XP_WIDTH, XP_HEIGHT);
  ctx.lineTo(0, XP_HEIGHT);
  ctx.closePath();
  const nearHill = ctx.createLinearGradient(0, 350, 0, XP_HEIGHT);
  nearHill.addColorStop(0, '#8fe02a');
  nearHill.addColorStop(0.45, '#59b217');
  nearHill.addColorStop(1, '#2b780e');
  ctx.fillStyle = nearHill;
  ctx.fill();
}

function drawDesktopIcons(ctx: CanvasRenderingContext2D): void {
  const icons: Array<{ label: string; y: number; color: string }> = [
    { label: 'My Computer', y: 24, color: '#60a5fa' },
    { label: 'Internet\nExplorer', y: 100, color: '#38bdf8' },
    { label: 'Notepad', y: 176, color: '#bae6fd' },
    { label: 'Paint', y: 252, color: '#f472b6' },
    { label: 'Minesweeper', y: 328, color: '#94a3b8' },
    { label: 'Media Player', y: 404, color: '#fb923c' },
    { label: 'Command', y: 480, color: '#1e293b' },
  ];
  ctx.textAlign = 'center';
  ctx.font = '11px Tahoma, sans-serif';
  for (const ic of icons) {
    // Crisp glossy XP-style rounded square icon
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.beginPath();
    ctx.roundRect(30, ic.y + 4, 34, 34, 6);
    ctx.fill();
    ctx.fillStyle = ic.color;
    ctx.beginPath();
    ctx.roundRect(33, ic.y + 7, 28, 28, 5);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.fillRect(36, ic.y + 9, 22, 8);

    const lines = ic.label.split('\n');
    lines.forEach((ln, idx) => {
      ctx.fillStyle = 'rgba(0,0,0,0.75)';
      ctx.fillText(ln, 48, ic.y + 51 + idx * 12);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(ln, 47, ic.y + 50 + idx * 12);
    });
  }
  ctx.textAlign = 'left';
}

function drawLunaWindow(ctx: CanvasRenderingContext2D, win: XpWindowState, engine: XpEngine): void {
  const isActive = engine.getActiveWindow()?.id === win.id;
  // Soft drop shadow
  ctx.fillStyle = 'rgba(0,0,0,0.24)';
  ctx.beginPath();
  ctx.roundRect(win.x + 3, win.y + 4, win.w, win.h, [8, 8, 2, 2]);
  ctx.fill();

  // Outer XP Luna frame
  ctx.fillStyle = isActive ? '#0055ea' : '#7a96df';
  ctx.beginPath();
  ctx.roundRect(win.x, win.y, win.w, win.h, [8, 8, 2, 2]);
  ctx.fill();

  // Glossy titlebar gradient
  const tbGrad = ctx.createLinearGradient(win.x, win.y, win.x, win.y + 26);
  if (isActive) {
    tbGrad.addColorStop(0, '#3a92ff');
    tbGrad.addColorStop(0.2, '#0055ea');
    tbGrad.addColorStop(0.85, '#0146c7');
    tbGrad.addColorStop(1, '#0038a8');
  } else {
    tbGrad.addColorStop(0, '#9db9eb');
    tbGrad.addColorStop(1, '#7a96df');
  }
  ctx.fillStyle = tbGrad;
  ctx.beginPath();
  ctx.roundRect(win.x + 1, win.y + 1, win.w - 2, 26, [7, 7, 0, 0]);
  ctx.fill();

  // Window title
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 12px Tahoma, sans-serif';
  ctx.fillText(win.title, win.x + 10, win.y + 18);

  // Min / Max / Close Luna buttons
  const drawCtrlBtn = (bx: number, bg: string, sym: string) => {
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.roundRect(bx, win.y + 4, 19, 18, 3);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 11px Tahoma, sans-serif';
    ctx.fillText(sym, bx + 5, win.y + 17);
  };
  drawCtrlBtn(win.x + win.w - 67, '#276ae6', '_');
  drawCtrlBtn(win.x + win.w - 46, '#276ae6', '□');
  drawCtrlBtn(win.x + win.w - 25, '#e24c2c', 'X');

  // Client area
  const cx = win.x + 4;
  const cy = win.y + 26;
  const cw = win.w - 8;
  const ch = win.h - 30;
  ctx.fillStyle = '#ece9d8';
  ctx.fillRect(cx, cy, cw, ch);

  if (win.app === 'my_computer') {
    // Back / toolbar bar
    ctx.fillStyle = '#f5f3ea';
    ctx.fillRect(cx, cy, cw, 34);
    ctx.fillStyle = '#d4d0c8';
    ctx.fillRect(cx, cy + 33, cw, 1);
    ctx.fillStyle = '#22c55e';
    ctx.beginPath();
    ctx.roundRect(cx + 8, cy + 5, 72, 24, 4);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 11px Tahoma, sans-serif';
    ctx.fillText('← Up', cx + 22, cy + 21);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(cx + 90, cy + 6, cw - 100, 22);
    ctx.strokeStyle = '#7f9db9';
    ctx.strokeRect(cx + 90, cy + 6, cw - 100, 22);
    ctx.fillStyle = '#111827';
    ctx.font = '11px Tahoma, sans-serif';
    const pathText =
      engine.myCompPath === 'root'
        ? 'My Computer'
        : engine.myCompPath === 'c'
          ? 'Local Disk (C:)'
          : 'My Documents';
    ctx.fillText(pathText, cx + 98, cy + 21);

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(cx + 4, cy + 38, cw - 8, ch - 42);
    ctx.fillStyle = '#1e3a8a';
    ctx.font = 'bold 12px Tahoma, sans-serif';
    ctx.fillText(pathText, cx + 18, cy + 56);

    const drawItem = (ix: number, iy: number, label: string, sub: string, col: string) => {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.roundRect(ix, iy, 36, 32, 4);
      ctx.fill();
      ctx.fillStyle = '#111827';
      ctx.font = 'bold 11px Tahoma, sans-serif';
      ctx.fillText(label, ix + 44, iy + 14);
      ctx.fillStyle = '#64748b';
      ctx.font = '10px Tahoma, sans-serif';
      ctx.fillText(sub, ix + 44, iy + 28);
    };

    if (engine.myCompPath === 'root') {
      drawItem(cx + 20, cy + 70, 'Local Disk (C:)', '74.5 GB Ultra ATA', '#64748b');
      drawItem(cx + 180, cy + 70, 'My Documents', 'Shared Notes', '#f59e0b');
      drawItem(cx + 20, cy + 124, 'DVD-ROM (D:)', engine.opticalDiscInserted ? 'XP SP2 Disc' : 'Empty', '#38bdf8');
    } else if (engine.myCompPath === 'c') {
      drawItem(cx + 20, cy + 70, 'WINDOWS', 'System32 & Luna', '#eab308');
      drawItem(cx + 180, cy + 70, 'Program Files', 'IE6, Media Player 9', '#eab308');
    } else {
      engine.notes.forEach((n, idx) => {
        drawItem(cx + 20 + idx * 170, cy + 70, n.name, 'Double-click to open', '#60a5fa');
      });
    }
  } else if (win.app === 'ie6') {
    const page = engine.getCurrentIePage();
    ctx.fillStyle = '#f5f3ea';
    ctx.fillRect(cx, cy, cw, 62);
    ctx.fillStyle = '#e5e7eb';
    ctx.beginPath();
    ctx.roundRect(cx + 8, cy + 6, 68, 24, 4);
    ctx.fill();
    ctx.beginPath();
    ctx.roundRect(cx + 82, cy + 6, 74, 24, 4);
    ctx.fill();
    ctx.fillStyle = '#111827';
    ctx.font = '11px Tahoma, sans-serif';
    ctx.fillText('MSN Home', cx + 16, cy + 22);
    ctx.fillText('Aero Hall', cx + 92, cy + 22);

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(cx + 8, cy + 34, cw - 16, 22);
    ctx.strokeStyle = '#7f9db9';
    ctx.strokeRect(cx + 8, cy + 34, cw - 16, 22);
    ctx.fillStyle = '#1e293b';
    ctx.fillText(`Address:  ${page.url}`, cx + 14, cy + 49);

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(cx + 4, cy + 64, cw - 8, ch - 68);
    ctx.fillStyle = '#003399';
    ctx.font = 'bold 18px Trebuchet MS, sans-serif';
    ctx.fillText(page.heading, cx + 20, cy + 98);
    ctx.fillStyle = '#1e293b';
    ctx.font = '12px Tahoma, sans-serif';
    page.body.forEach((b, i) => ctx.fillText(b.slice(0, 74), cx + 20, cy + 128 + i * 22));
    page.links.forEach((lk, i) => {
      ctx.fillStyle = '#0055ea';
      ctx.font = 'bold 12px Tahoma, sans-serif';
      ctx.fillText(`→ ${lk.label}`, cx + 24, cy + 196 + i * 28);
    });
  } else if (win.app === 'notepad') {
    const note = engine.notes[engine.activeNoteIdx];
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(cx + 4, cy + 4, cw - 8, ch - 8);
    ctx.fillStyle = '#111827';
    ctx.font = '13px Lucida Console, monospace';
    const lines = (note?.content ?? '').split('\n');
    lines.slice(-14).forEach((ln, idx) => {
      ctx.fillText(ln.slice(0, 52), cx + 12, cy + 24 + idx * 18);
    });
  } else if (win.app === 'paint') {
    ctx.fillStyle = '#d4d0c8';
    ctx.fillRect(cx, cy, cw, ch);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(cx + 54, cy + 10, cw - 66, ch - 70);
    for (const s of engine.paint.strokes) {
      ctx.strokeStyle = s.color;
      ctx.lineWidth = s.size;
      ctx.lineCap = 'round';
      ctx.beginPath();
      s.points.forEach((pt, i) => {
        const px = cx + 54 + pt.x;
        const py = cy + 10 + pt.y;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.stroke();
    }
    const palette = ['#000000', '#ffffff', '#ef4444', '#f59e0b', '#22c55e', '#0f5bd8', '#a855f7', '#ec4899'];
    palette.forEach((col, i) => {
      ctx.fillStyle = col;
      ctx.fillRect(cx + 14 + i * 26, cy + ch - 44, 22, 22);
      ctx.strokeStyle = col === engine.paint.activeColor ? '#0055ea' : '#475569';
      ctx.lineWidth = col === engine.paint.activeColor ? 2.5 : 1;
      ctx.strokeRect(cx + 14 + i * 26, cy + ch - 44, 22, 22);
    });
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(cx + cw - 86, cy + ch - 44, 72, 22);
    ctx.fillStyle = '#111827';
    ctx.font = '11px Tahoma, sans-serif';
    ctx.fillText('Clear', cx + cw - 64, cy + ch - 29);
  } else if (win.app === 'minesweeper') {
    const m = engine.mine;
    ctx.fillStyle = '#c0c0c0';
    ctx.fillRect(cx, cy, cw, ch);
    ctx.fillStyle = '#111111';
    ctx.fillRect(cx + 14, cy + 10, 42, 24);
    ctx.fillRect(cx + cw - 56, cy + 10, 42, 24);
    ctx.fillStyle = '#ef4444';
    ctx.font = 'bold 16px monospace';
    ctx.fillText(String(m.mines).padStart(3, '0'), cx + 19, cy + 28);
    ctx.fillText(String(Math.min(999, Math.floor(m.elapsed))).padStart(3, '0'), cx + cw - 51, cy + 28);
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.arc(cx + cw / 2, cy + 22, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#111';
    ctx.font = 'bold 11px sans-serif';
    ctx.fillText(m.gameOver ? 'X(' : m.won ? 'B)' : ':)', cx + cw / 2 - 6, cy + 26);

    for (let r = 0; r < m.rows; r++) {
      for (let c = 0; c < m.cols; c++) {
        const cell = m.grid[r * m.cols + c];
        const gx = cx + 16 + c * 22;
        const gy = cy + 52 + r * 22;
        ctx.fillStyle = cell.revealed ? '#e2e8f0' : '#94a3b8';
        ctx.fillRect(gx, gy, 20, 20);
        ctx.strokeStyle = '#64748b';
        ctx.strokeRect(gx, gy, 20, 20);
        if (cell.revealed && cell.mine) {
          ctx.fillStyle = '#111';
          ctx.beginPath();
          ctx.arc(gx + 10, gy + 10, 5, 0, Math.PI * 2);
          ctx.fill();
        } else if (cell.revealed && cell.adj > 0) {
          ctx.fillStyle = cell.adj === 1 ? '#2563eb' : cell.adj === 2 ? '#16a34a' : '#dc2626';
          ctx.font = 'bold 12px Tahoma, sans-serif';
          ctx.fillText(String(cell.adj), gx + 6, gy + 14);
        } else if (!cell.revealed && cell.flagged) {
          ctx.fillStyle = '#dc2626';
          ctx.fillText('⚑', gx + 5, gy + 14);
        }
      }
    }
  } else if (win.app === 'wmp9') {
    ctx.fillStyle = '#1c3b72';
    ctx.fillRect(cx, cy, cw, ch);
    ctx.fillStyle = '#071124';
    ctx.fillRect(cx + 12, cy + 12, cw - 24, ch - 96);
    // Frutiger aqua visualizer waves
    const t = performance.now() * 0.003;
    for (let i = 0; i < 18; i++) {
      const barH = engine.wmpPlaying
        ? 22 + Math.sin(t * 2.2 + i * 0.6) * 28 + Math.cos(t * 1.4 + i) * 18
        : 10;
      const g = ctx.createLinearGradient(0, cy + ch - 90, 0, cy + 40);
      g.addColorStop(0, '#06b6d4');
      g.addColorStop(1, '#a3e635');
      ctx.fillStyle = g;
      ctx.fillRect(cx + 26 + i * 22, cy + ch - 96 - barH, 14, barH);
    }
    const track = engine.wmpTracks[engine.wmpTrackIdx];
    ctx.fillStyle = '#e0f2fe';
    ctx.font = 'bold 12px Tahoma, sans-serif';
    ctx.fillText(`${track.title}  (${track.duration})`, cx + 18, cy + ch - 60);
    ctx.fillStyle = '#2563eb';
    ctx.beginPath();
    ctx.roundRect(cx + cw / 2 - 44, cy + ch - 44, 88, 28, 12);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 12px Tahoma, sans-serif';
    ctx.fillText(engine.wmpPlaying ? 'Pause' : 'Play', cx + cw / 2 - 16, cy + ch - 26);
  } else if (win.app === 'cmd') {
    ctx.fillStyle = '#0c0c0c';
    ctx.fillRect(cx, cy, cw, ch);
    ctx.fillStyle = '#d4d4d4';
    ctx.font = '12px Lucida Console, monospace';
    engine.cmdLines.forEach((ln, idx) => {
      ctx.fillText(ln.slice(0, 62), cx + 10, cy + 20 + idx * 16);
    });
    const py = cy + 20 + engine.cmdLines.length * 16;
    ctx.fillText(`C:\\Documents and Settings\\Visitor>${engine.cmdInput}_`, cx + 10, Math.min(cy + ch - 12, py));
  }
}

function drawTaskbarAndStartMenu(ctx: CanvasRenderingContext2D, engine: XpEngine): void {
  const y = XP_HEIGHT - 30;
  const barGrad = ctx.createLinearGradient(0, y, 0, XP_HEIGHT);
  barGrad.addColorStop(0, '#3a92ff');
  barGrad.addColorStop(0.16, '#245edb');
  barGrad.addColorStop(0.85, '#1e50be');
  barGrad.addColorStop(1, '#1941a5');
  ctx.fillStyle = barGrad;
  ctx.fillRect(0, y, XP_WIDTH, 30);

  // Iconic green Start button
  const startGrad = ctx.createLinearGradient(0, y, 0, XP_HEIGHT);
  startGrad.addColorStop(0, '#74cb68');
  startGrad.addColorStop(0.2, '#3d9d33');
  startGrad.addColorStop(1, '#26731f');
  ctx.fillStyle = startGrad;
  ctx.beginPath();
  ctx.roundRect(0, y, 102, 30, [0, 12, 12, 0]);
  ctx.fill();

  // Mini 4-pane Windows flag
  ctx.fillStyle = '#ef4444';
  ctx.fillRect(10, y + 8, 6, 6);
  ctx.fillStyle = '#22c55e';
  ctx.fillRect(17, y + 8, 6, 6);
  ctx.fillStyle = '#3b82f6';
  ctx.fillRect(10, y + 15, 6, 6);
  ctx.fillStyle = '#facc15';
  ctx.fillRect(17, y + 15, 6, 6);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'italic bold 14px Tahoma, sans-serif';
  ctx.fillText('start', 30, y + 20);

  // Taskbar buttons
  engine.windows.forEach((w, idx) => {
    const bx = 116 + idx * 126;
    const active = engine.getActiveWindow()?.id === w.id && !w.minimized;
    ctx.fillStyle = active ? '#1b47a8' : '#3c81f3';
    ctx.beginPath();
    ctx.roundRect(bx, y + 4, 120, 22, 3);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '11px Tahoma, sans-serif';
    ctx.fillText(w.title.slice(0, 15), bx + 8, y + 19);
  });

  // System tray clock
  ctx.fillStyle = '#0f8be6';
  ctx.fillRect(XP_WIDTH - 84, y, 84, 30);
  ctx.fillStyle = '#ffffff';
  ctx.font = '11px Tahoma, sans-serif';
  ctx.fillText(engine.clockStr, XP_WIDTH - 66, y + 19);

  if (engine.startMenuOpen) {
    const mx = 0;
    const my = XP_HEIGHT - 360;
    const mw = 310;
    const mh = 330;
    ctx.fillStyle = '#245edb';
    ctx.beginPath();
    ctx.roundRect(mx, my, mw, mh, [8, 8, 0, 0]);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 14px Tahoma, sans-serif';
    ctx.fillText('Aero Visitor', mx + 52, my + 28);

    // User avatar
    ctx.fillStyle = '#7dd3fc';
    ctx.beginPath();
    ctx.roundRect(mx + 10, my + 8, 34, 34, 5);
    ctx.fill();

    // Left white panel
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(mx + 4, my + 48, 154, mh - 54);
    const leftItems = ['Internet Explorer', 'Media Player 9', 'Notepad', 'Paint', 'Minesweeper', 'Command Prompt'];
    leftItems.forEach((lbl, idx) => {
      ctx.fillStyle = '#1e293b';
      ctx.font = 'bold 11px Tahoma, sans-serif';
      ctx.fillText(lbl, mx + 14, my + 72 + idx * 38);
    });

    // Right blue panel
    ctx.fillStyle = '#d3e5fa';
    ctx.fillRect(mx + 158, my + 48, 148, mh - 54);
    const rightItems = ['My Documents', 'My Computer', 'Change Wallpaper'];
    rightItems.forEach((lbl, idx) => {
      ctx.fillStyle = '#003399';
      ctx.font = 'bold 11px Tahoma, sans-serif';
      ctx.fillText(lbl, mx + 168, my + 72 + idx * 36);
    });
  }
}

export function renderXpScreen(ctx: CanvasRenderingContext2D, engine: XpEngine): void {
  if (engine.bootPhase === 'off') {
    ctx.fillStyle = '#06080b';
    ctx.fillRect(0, 0, XP_WIDTH, XP_HEIGHT);
    return;
  }

  if (engine.bootPhase === 'bios') {
    ctx.fillStyle = '#04060a';
    ctx.fillRect(0, 0, XP_WIDTH, XP_HEIGHT);
    ctx.fillStyle = '#d1d5db';
    ctx.font = '14px monospace';
    ctx.fillText('Dell Dimension 4600 Series BIOS Revision A12', 32, 48);
    ctx.fillText('Intel(R) Pentium(R) 4 CPU 2.80GHz', 32, 74);
    ctx.fillText('512 MB Dual Channel DDR SDRAM OK', 32, 100);
    ctx.fillStyle = '#60a5fa';
    ctx.fillText('Booting Microsoft Windows XP Professional...', 32, 140);
    return;
  }

  if (engine.bootPhase === 'xp_boot') {
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, XP_WIDTH, XP_HEIGHT);
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(310, 175, 22, 22);
    ctx.fillStyle = '#22c55e';
    ctx.fillRect(336, 175, 22, 22);
    ctx.fillStyle = '#3b82f6';
    ctx.fillRect(310, 201, 22, 22);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(336, 201, 22, 22);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 28px Trebuchet MS, sans-serif';
    ctx.fillText('Microsoft Windows', 370, 200);
    ctx.fillStyle = '#f97316';
    ctx.font = 'bold 24px Trebuchet MS, sans-serif';
    ctx.fillText('XP', 620, 198);

    ctx.strokeStyle = '#94a3b8';
    ctx.strokeRect(300, 320, 200, 16);
    const barPos = (engine.bootTimer * 180) % 160;
    ctx.fillStyle = '#3b82f6';
    for (let i = 0; i < 3; i++) {
      ctx.fillRect(304 + ((barPos + i * 16) % 174), 323, 12, 10);
    }
    return;
  }

  if (engine.bootPhase === 'welcome') {
    const g = ctx.createLinearGradient(0, 0, 0, XP_HEIGHT);
    g.addColorStop(0, '#0b3a96');
    g.addColorStop(0.18, '#5b8ee8');
    g.addColorStop(0.84, '#5b8ee8');
    g.addColorStop(1, '#0b3a96');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, XP_WIDTH, XP_HEIGHT);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'italic bold 42px Trebuchet MS, sans-serif';
    ctx.fillText('welcome', 310, 310);
    return;
  }

  drawBlissWallpaper(ctx, engine.settings.wallpaper);
  drawDesktopIcons(ctx);

  const sorted = [...engine.windows].filter((w) => !w.minimized).sort((a, b) => a.zOrder - b.zOrder);
  for (const w of sorted) drawLunaWindow(ctx, w, engine);

  drawTaskbarAndStartMenu(ctx, engine);

  // XP crisp white arrow cursor
  ctx.save();
  ctx.translate(engine.cursorX, engine.cursorY);
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#111111';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, 17);
  ctx.lineTo(4.5, 13);
  ctx.lineTo(8, 20);
  ctx.lineTo(10.5, 19);
  ctx.lineTo(7, 12);
  ctx.lineTo(12, 12);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}
