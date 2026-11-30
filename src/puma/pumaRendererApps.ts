import { imacAudio } from '../audio/imacAudio';
import { drawPumaIcon } from './pumaIcons';
import { PumaEngine } from './pumaEngine';
import { PumaAppId, PumaWallpaperId, PumaWindow } from './pumaTypes';
import { createPumaFolder, emptyPumaTrash, listPumaChildren, PUMA_OPTICAL_DISCS, savePumaVfs } from './pumaVfs';
import { PUMA_ITUNES_TRACKS, resolveIe2002Page, searchSherlock2 } from './pumaWeb';

export function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}

export function drawAquaPinstripes(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  base = '#f2f4f8',
  stripe = '#e6eaf1'
): void {
  ctx.fillStyle = base;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = stripe;
  for (let py = Math.floor(y); py < y + h; py += 4) {
    ctx.fillRect(x, py, w, 2);
  }
}

export function drawAquaGelButton(
  ctx: CanvasRenderingContext2D,
  engine: PumaEngine,
  id: string,
  x: number,
  y: number,
  w: number,
  h: number,
  label: string,
  primary: boolean,
  onClick: () => void,
  fontSize = 11.5
): void {
  const isGraphite = engine.prefs.appearance === 'graphite';
  ctx.save();
  roundRectPath(ctx, x, y, w, h, h / 2);
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  if (primary && !isGraphite) {
    g.addColorStop(0, '#93c5fd');
    g.addColorStop(0.45, '#3b82f6');
    g.addColorStop(0.55, '#1d4ed8');
    g.addColorStop(1, '#60a5fa');
  } else if (primary && isGraphite) {
    g.addColorStop(0, '#cbd5e1');
    g.addColorStop(0.5, '#64748b');
    g.addColorStop(1, '#94a3b8');
  } else {
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.5, '#e2e8f0');
    g.addColorStop(1, '#f8fafc');
  }
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = primary ? (isGraphite ? '#475569' : '#1e40af') : '#94a3b8';
  ctx.lineWidth = 1;
  ctx.stroke();

  // Top Aqua gloss reflection arc
  ctx.fillStyle = 'rgba(255,255,255,0.52)';
  roundRectPath(ctx, x + 3, y + 1.5, w - 6, h * 0.42, (h * 0.42) / 2);
  ctx.fill();

  ctx.fillStyle = primary ? '#ffffff' : '#1e293b';
  ctx.font = `${primary ? '600 ' : ''}${fontSize}px "Lucida Grande", "Helvetica Neue", Arial, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + w / 2, y + h / 2 + 0.5);
  ctx.restore();

  engine.hitRegions.push({ id, x, y, w, h, cursor: 'pointer', onDown: onClick });
}

export function renderPumaWindowBody(
  ctx: CanvasRenderingContext2D,
  engine: PumaEngine,
  w: PumaWindow,
  bx: number,
  by: number,
  bw: number,
  bh: number
): void {
  switch (w.app) {
    case 'finder':
      renderFinder101(ctx, engine, w, bx, by, bw, bh);
      break;
    case 'ie':
      renderIe51(ctx, engine, w, bx, by, bw, bh);
      break;
    case 'mail':
      renderMailApp(ctx, engine, w, bx, by, bw, bh);
      break;
    case 'itunes':
      renderItunes2(ctx, engine, w, bx, by, bw, bh);
      break;
    case 'iphoto':
      renderIPhoto1(ctx, engine, w, bx, by, bw, bh);
      break;
    case 'quicktime':
      renderQuickTime5(ctx, engine, w, bx, by, bw, bh);
      break;
    case 'dvdplayer':
      renderDvdPlayer(ctx, engine, w, bx, by, bw, bh);
      break;
    case 'sherlock':
      renderSherlock2(ctx, engine, w, bx, by, bw, bh);
      break;
    case 'textedit':
      renderTextEdit(ctx, engine, w, bx, by, bw, bh);
      break;
    case 'stickies':
      renderStickies(ctx, engine, w, bx, by, bw, bh);
      break;
    case 'calculator':
      renderCalculator(ctx, engine, w, bx, by, bw, bh);
      break;
    case 'chess':
      renderChess(ctx, engine, w, bx, by, bw, bh);
      break;
    case 'terminal':
      renderTerminal(ctx, engine, w, bx, by, bw, bh);
      break;
    case 'sysprefs':
      renderSystemPreferences(ctx, engine, w, bx, by, bw, bh);
      break;
    case 'profiler':
      renderProfiler(ctx, bx, by, bw, bh);
      break;
    case 'diskutility':
      renderDiskUtility(ctx, engine, w, bx, by, bw, bh);
      break;
    case 'classic':
      renderClassicEnv(ctx, engine, w, bx, by, bw, bh);
      break;
    case 'aboutmac':
      renderAboutThisMac(ctx, engine, w, bx, by, bw, bh);
      break;
    case 'getinfo':
      renderGetInfo(ctx, engine, w, bx, by, bw, bh);
      break;
    case 'forcequit':
      renderForceQuit(ctx, engine, w, bx, by, bw, bh);
      break;
  }
}

// ============================================================================
// FINDER 10.1.2 (Pure Aqua Pinstripes, NO Brushed Metal, NO Sidebar!)
// ============================================================================
function renderFinder101(
  ctx: CanvasRenderingContext2D,
  engine: PumaEngine,
  w: PumaWindow,
  bx: number,
  by: number,
  bw: number,
  bh: number
): void {
  const f = w.finder!;
  const toolbarH = 50;
  drawAquaPinstripes(ctx, bx, by, bw, toolbarH, '#f1f4f9', '#e5eaf2');
  ctx.strokeStyle = '#cbd5e1';
  ctx.beginPath();
  ctx.moveTo(bx, by + toolbarH);
  ctx.lineTo(bx + bw, by + toolbarH);
  ctx.stroke();

  // Left: Back button + Icon/List/Column toggle
  drawAquaGelButton(
    ctx,
    engine,
    `f_back:${w.id}`,
    bx + 10,
    by + 12,
    46,
    24,
    '◀',
    false,
    () => {
      if (f.historyIdx > 0) {
        f.historyIdx--;
        f.cwd = f.history[f.historyIdx];
        w.title = engine.vfs.nodes[f.cwd]?.name || 'Finder';
      }
    }
  );

  // View Switcher (Icons | List | Cols)
  const views: Array<{ id: 'icon' | 'list' | 'column'; label: string }> = [
    { id: 'icon', label: 'Icons' },
    { id: 'list', label: 'List' },
    { id: 'column', label: 'Cols' },
  ];
  views.forEach((v, idx) => {
    const vx = bx + 64 + idx * 42;
    const active = f.viewMode === v.id;
    drawAquaGelButton(ctx, engine, `f_view:${w.id}:${v.id}`, vx, by + 13, 39, 22, v.label, active, () => {
      f.viewMode = v.id;
    }, 10);
  });

  // Top Shelf Favorite Icons (10.1 signature!)
  const favorites = [
    { label: 'Computer', path: '/', icon: 'hd' as const },
    { label: 'Home', path: '/Users/alex', icon: 'home' as const },
    { label: 'Apps', path: '/Applications', icon: 'applications' as const },
    { label: 'Docs', path: '/Users/alex/Documents', icon: 'documents' as const },
    { label: 'Trash', path: '/Users/alex/.Trash', icon: engine.isTrashFull() ? ('trash_full' as const) : ('trash_empty' as const) },
  ];
  favorites.forEach((fav, idx) => {
    const fx = bx + bw - 268 + idx * 52;
    if (fx < bx + 196) return;
    drawPumaIcon(ctx, fav.icon, fx + 22, by + 18, 22);
    ctx.fillStyle = f.cwd === fav.path ? '#1d4ed8' : '#334155';
    ctx.font = '10px "Lucida Grande", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(fav.label, fx + 22, by + 40);
    engine.hitRegions.push({
      id: `f_fav:${w.id}:${fav.path}`,
      x: fx,
      y: by + 4,
      w: 44,
      h: 42,
      cursor: 'pointer',
      onDown: () => engine.navigateFinder(w, fav.path),
    });
  });

  // Content area
  const cy = by + toolbarH + 1;
  const ch = bh - toolbarH - 22;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(bx, cy, bw, ch);

  const items = listPumaChildren(engine.vfs, f.cwd);

  if (f.viewMode === 'icon') {
    const cols = Math.max(3, Math.floor((bw - 24) / 96));
    items.forEach((item, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const ix = bx + 20 + col * 96;
      const iy = cy + 16 + row * 82;
      if (iy + 72 > cy + ch) return;
      const sel = f.selectedPaths.includes(item.path);
      if (sel) {
        ctx.fillStyle = '#dbeafe';
        roundRectPath(ctx, ix + 8, iy, 68, 52, 6);
        ctx.fill();
      }
      drawPumaIcon(ctx, item.icon, ix + 42, iy + 24, 38);
      ctx.fillStyle = sel ? '#1e3a8a' : '#1e293b';
      ctx.font = '10.5px "Lucida Grande", Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(item.name.slice(0, 14), ix + 42, iy + 61);
      engine.hitRegions.push({
        id: `f_item:${w.id}:${item.path}`,
        x: ix + 4,
        y: iy,
        w: 80,
        h: 72,
        cursor: 'pointer',
        onDown: () => {
          f.selectedPaths = [item.path];
        },
        onDblClick: () => engine.openVfsPath(item.path, w),
      });
    });
  } else if (f.viewMode === 'list') {
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(bx, cy, bw, 20);
    ctx.fillStyle = '#334155';
    ctx.font = 'bold 10.5px "Lucida Grande", Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('Name', bx + 32, cy + 14);
    ctx.fillText('Kind', bx + bw * 0.56, cy + 14);
    ctx.fillText('Size', bx + bw * 0.80, cy + 14);

    items.forEach((item, idx) => {
      const ry = cy + 20 + idx * 22;
      if (ry + 22 > cy + ch) return;
      const sel = f.selectedPaths.includes(item.path);
      ctx.fillStyle = sel ? '#3b82f6' : idx % 2 === 1 ? '#f8fafc' : '#ffffff';
      ctx.fillRect(bx, ry, bw, 22);
      drawPumaIcon(ctx, item.icon, bx + 16, ry + 11, 15);
      ctx.fillStyle = sel ? '#ffffff' : '#1e293b';
      ctx.font = '11px "Lucida Grande", Arial, sans-serif';
      ctx.fillText(item.name, bx + 32, ry + 15);
      ctx.fillText(item.kind === 'dir' ? 'Folder' : 'Document', bx + bw * 0.56, ry + 15);
      ctx.fillText(item.kind === 'dir' ? '--' : `${Math.max(4, Math.round(item.size / 10))} KB`, bx + bw * 0.80, ry + 15);
      engine.hitRegions.push({
        id: `f_row:${w.id}:${item.path}`,
        x: bx,
        y: ry,
        w: bw,
        h: 22,
        cursor: 'pointer',
        onDown: () => { f.selectedPaths = [item.path]; },
        onDblClick: () => engine.openVfsPath(item.path, w),
      });
    });
  } else {
    // Classic NeXT/OS X 10.1 Column View
    const colW = Math.floor(bw / 3);
    const colDirs = ['/', '/Users', f.cwd];
    colDirs.forEach((dirPath, colIdx) => {
      const cx = bx + colIdx * colW;
      ctx.strokeStyle = '#cbd5e1';
      ctx.strokeRect(cx, cy, colW, ch);
      const colItems = listPumaChildren(engine.vfs, dirPath);
      colItems.forEach((item, rIdx) => {
        const ry = cy + rIdx * 21;
        if (ry + 20 > cy + ch) return;
        const active = f.cwd === item.path || f.selectedPaths[0] === item.path;
        if (active) {
          ctx.fillStyle = '#3b82f6';
          ctx.fillRect(cx + 1, ry + 1, colW - 2, 20);
        }
        drawPumaIcon(ctx, item.icon, cx + 14, ry + 11, 14);
        ctx.fillStyle = active ? '#ffffff' : '#1e293b';
        ctx.font = '11px "Lucida Grande", Arial, sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(item.name.slice(0, 18), cx + 26, ry + 14);
        engine.hitRegions.push({
          id: `f_col:${w.id}:${colIdx}:${item.path}`,
          x: cx,
          y: ry,
          w: colW,
          h: 21,
          cursor: 'pointer',
          onDown: () => {
            if (item.kind === 'dir') engine.navigateFinder(w, item.path);
            else f.selectedPaths = [item.path];
          },
          onDblClick: () => engine.openVfsPath(item.path, w),
        });
      });
    });
  }

  // Bottom Aqua status bar + Empty Trash / New Folder action
  const sy = by + bh - 21;
  drawAquaPinstripes(ctx, bx, sy, bw, 21, '#eef2f7', '#e3e8f0');
  ctx.fillStyle = '#475569';
  ctx.font = '10.5px "Lucida Grande", Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`${items.length} items, 48.2 GB available · ${f.cwd}`, bx + 10, sy + 14);

  if (f.cwd === '/Users/alex/.Trash') {
    drawAquaGelButton(ctx, engine, `f_empty:${w.id}`, bx + bw - 98, sy + 2, 86, 17, 'Empty Trash', true, () => {
      engine.vfs = emptyPumaTrash(engine.vfs);
      savePumaVfs(engine.vfs);
      imacAudio.playTrashEmpty();
    }, 10);
  } else {
    drawAquaGelButton(ctx, engine, `f_newdir:${w.id}`, bx + bw - 96, sy + 2, 84, 17, 'New Folder', false, () => {
      const res = createPumaFolder(engine.vfs, f.cwd);
      engine.vfs = res.vfs;
      savePumaVfs(engine.vfs);
    }, 10);
  }
}

// ============================================================================
// INTERNET EXPLORER 5.1 FOR MAC (Authentic 2002 Aqua Toolbar & Jan 2002 Web)
// ============================================================================
function renderIe51(
  ctx: CanvasRenderingContext2D,
  engine: PumaEngine,
  w: PumaWindow,
  bx: number,
  by: number,
  bw: number,
  bh: number
): void {
  const ie = w.ie!;
  drawAquaPinstripes(ctx, bx, by, bw, 62, '#eef2f8', '#e2e8f2');

  drawAquaGelButton(ctx, engine, `ie_back:${w.id}`, bx + 8, by + 6, 42, 22, 'Back', false, () => {
    if (ie.historyIdx > 0) {
      ie.historyIdx--;
      ie.url = ie.history[ie.historyIdx];
      ie.urlInput = ie.url;
    }
  }, 10.5);
  drawAquaGelButton(ctx, engine, `ie_fwd:${w.id}`, bx + 54, by + 6, 42, 22, 'Fwd', false, () => {
    if (ie.historyIdx < ie.history.length - 1) {
      ie.historyIdx++;
      ie.url = ie.history[ie.historyIdx];
      ie.urlInput = ie.url;
    }
  }, 10.5);
  drawAquaGelButton(ctx, engine, `ie_home:${w.id}`, bx + 100, by + 6, 48, 22, 'Home', false, () => {
    engine.navigateIe(w, 'http://www.apple.com/');
  }, 10.5);

  // URL Address Bar
  const ux = bx + 156;
  const uw = bw - 216;
  ctx.fillStyle = '#ffffff';
  roundRectPath(ctx, ux, by + 6, uw, 22, 11);
  ctx.fill();
  ctx.strokeStyle = engine.focusedInput?.kind === 'ie_url' && engine.focusedInput.winId === w.id ? '#2563eb' : '#94a3b8';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.fillStyle = '#0f172a';
  ctx.font = '11px "Lucida Grande", Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(ie.urlInput, ux + 10, by + 20);
  engine.hitRegions.push({
    id: `ie_urlbox:${w.id}`,
    x: ux,
    y: by + 6,
    w: uw,
    h: 22,
    cursor: 'text',
    onDown: () => {
      engine.focusedInput = { kind: 'ie_url', winId: w.id };
    },
  });

  drawAquaGelButton(ctx, engine, `ie_go:${w.id}`, bx + bw - 54, by + 6, 44, 22, 'Go', true, () => {
    engine.navigateIe(w, ie.urlInput);
  }, 10.5);

  // Favorites Bar
  const bookmarks = [
    { label: 'Apple Jan 02', url: 'http://www.apple.com/' },
    { label: 'OS X 10.1.2', url: 'http://www.apple.com/macosx/' },
    { label: 'iTunes 2', url: 'http://www.apple.com/itunes/' },
    { label: 'Google', url: 'http://www.google.com/' },
    { label: 'MacRumors', url: 'http://www.macrumors.com/' },
    { label: 'Slashdot', url: 'http://www.slashdot.org/' },
  ];
  bookmarks.forEach((bm, idx) => {
    const fx = bx + 10 + idx * 88;
    if (fx + 82 > bx + bw) return;
    drawAquaGelButton(ctx, engine, `ie_bm:${w.id}:${idx}`, fx, by + 34, 82, 20, bm.label, false, () => {
      engine.navigateIe(w, bm.url);
    }, 10);
  });

  // Page content viewport
  const page = resolveIe2002Page(ie.url);
  const px = bx + 1;
  const py = by + 62;
  const pw = bw - 2;
  const ph = bh - 63;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(px, py, pw, ph);

  // Hero banner
  ctx.fillStyle = page.bannerBg;
  ctx.fillRect(px + 12, py + 12, pw - 24, 72);
  ctx.fillStyle = page.bannerFg;
  ctx.font = 'bold 17px "Lucida Grande", Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(page.bannerTitle, px + 24, py + 40);
  ctx.font = '11.5px "Lucida Grande", Arial, sans-serif';
  ctx.fillText(page.bannerSub, px + 24, py + 64);

  let curY = py + 104;
  for (let i = 0; i < page.blocks.length; i++) {
    const blk = page.blocks[i];
    if (curY > py + ph - 20) break;
    if (blk.kind === 'h1') {
      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 14px "Lucida Grande", Arial, sans-serif';
      ctx.fillText(blk.text, px + 18, curY);
      curY += 22;
    } else if (blk.kind === 'p') {
      ctx.fillStyle = '#334155';
      ctx.font = '11.5px "Lucida Grande", Arial, sans-serif';
      curY = drawWrappedText(ctx, blk.text, px + 18, curY, pw - 40, 16) + 8;
    } else if (blk.kind === 'card') {
      ctx.fillStyle = '#f1f5f9';
      roundRectPath(ctx, px + 18, curY - 12, pw - 36, 44, 6);
      ctx.fill();
      ctx.strokeStyle = blk.accent || '#3b82f6';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = '#1e293b';
      ctx.font = '11px "Lucida Grande", Arial, sans-serif';
      drawWrappedText(ctx, blk.text, px + 28, curY + 4, pw - 56, 15);
      curY += 44;
    } else if (blk.kind === 'link' && blk.url) {
      ctx.fillStyle = '#1d4ed8';
      ctx.font = '12px "Lucida Grande", Arial, sans-serif';
      ctx.fillText(`→ ${blk.text}`, px + 20, curY);
      const lw = Math.min(pw - 40, ctx.measureText(`→ ${blk.text}`).width + 8);
      engine.hitRegions.push({
        id: `ie_lnk:${w.id}:${i}`,
        x: px + 18,
        y: curY - 13,
        w: lw,
        h: 18,
        cursor: 'pointer',
        onDown: () => engine.navigateIe(w, blk.url!),
      });
      curY += 22;
    }
  }
}

// ============================================================================
// SHERLOCK 2
// ============================================================================
function renderSherlock2(
  ctx: CanvasRenderingContext2D,
  engine: PumaEngine,
  w: PumaWindow,
  bx: number,
  by: number,
  bw: number,
  bh: number
): void {
  const sh = w.sherlock!;
  drawAquaPinstripes(ctx, bx, by, bw, bh, '#e2e6ed', '#d4d9e3');
  const channels: Array<'Internet' | 'Files' | 'Dictionary' | 'People'> = ['Internet', 'Files', 'Dictionary', 'People'];
  channels.forEach((ch, idx) => {
    drawAquaGelButton(ctx, engine, `sh_ch:${w.id}:${ch}`, bx + 12 + idx * 92, by + 10, 84, 24, ch, sh.channel === ch, () => {
      sh.channel = ch;
    }, 11);
  });

  // Search box
  ctx.fillStyle = '#ffffff';
  roundRectPath(ctx, bx + 12, by + 44, bw - 108, 26, 13);
  ctx.fill();
  ctx.strokeStyle = '#64748b';
  ctx.stroke();
  ctx.fillStyle = '#0f172a';
  ctx.font = '12px "Lucida Grande", Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(sh.query || 'Type query...', bx + 24, by + 61);
  engine.hitRegions.push({
    id: `sh_inp:${w.id}`,
    x: bx + 12,
    y: by + 44,
    w: bw - 108,
    h: 26,
    cursor: 'text',
    onDown: () => { engine.focusedInput = { kind: 'sherlock', winId: w.id }; },
  });

  drawAquaGelButton(ctx, engine, `sh_go:${w.id}`, bx + bw - 88, by + 44, 76, 26, 'Search', true, () => {
    sh.submitted = sh.query;
  });

  // Results
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(bx + 12, by + 82, bw - 24, bh - 94);
  ctx.strokeStyle = '#94a3b8';
  ctx.strokeRect(bx + 12, by + 82, bw - 24, bh - 94);

  const results = searchSherlock2(sh.submitted, sh.channel, engine.vfs);
  results.forEach((r, idx) => {
    const ry = by + 90 + idx * 46;
    if (ry + 42 > by + bh - 12) return;
    ctx.fillStyle = idx % 2 === 0 ? '#f8fafc' : '#ffffff';
    ctx.fillRect(bx + 14, ry, bw - 28, 42);
    ctx.fillStyle = '#1d4ed8';
    ctx.font = 'bold 12px "Lucida Grande", Arial, sans-serif';
    ctx.fillText(r.title, bx + 22, ry + 16);
    ctx.fillStyle = '#475569';
    ctx.font = '10.5px "Lucida Grande", Arial, sans-serif';
    ctx.fillText(r.detail, bx + 22, ry + 32);
    if (r.url) {
      engine.hitRegions.push({
        id: `sh_res:${w.id}:${idx}`,
        x: bx + 14,
        y: ry,
        w: bw - 28,
        h: 42,
        cursor: 'pointer',
        onDown: () => engine.openApp('ie', { url: r.url }),
      });
    }
  });
}

// ============================================================================
// ITUNES 2
// ============================================================================
function renderItunes2(
  ctx: CanvasRenderingContext2D,
  engine: PumaEngine,
  w: PumaWindow,
  bx: number,
  by: number,
  bw: number,
  bh: number
): void {
  const it = w.itunes!;
  drawAquaPinstripes(ctx, bx, by, bw, 58, '#dbe2eb', '#cdd6e3');

  drawAquaGelButton(ctx, engine, `it_prev:${w.id}`, bx + 12, by + 15, 34, 26, '⏮', false, () => {
    it.selectedTrackIdx = (it.selectedTrackIdx - 1 + PUMA_ITUNES_TRACKS.length) % PUMA_ITUNES_TRACKS.length;
    it.elapsedSec = 0;
  });
  drawAquaGelButton(ctx, engine, `it_play:${w.id}`, bx + 52, by + 12, 46, 32, it.playing ? '❚❚' : '▶', true, () => {
    it.playing = !it.playing;
    imacAudio.playItunesLoop(it.playing);
  });
  drawAquaGelButton(ctx, engine, `it_next:${w.id}`, bx + 104, by + 15, 34, 26, '⏭', false, () => {
    it.selectedTrackIdx = (it.selectedTrackIdx + 1) % PUMA_ITUNES_TRACKS.length;
    it.elapsedSec = 0;
  });

  // Olive green LCD status screen (authentic iTunes 2!)
  const lx = bx + 152;
  const lw = bw - 310;
  ctx.fillStyle = '#dde5c2';
  roundRectPath(ctx, lx, by + 8, lw, 42, 5);
  ctx.fill();
  ctx.strokeStyle = '#6b7280';
  ctx.stroke();

  const tr = PUMA_ITUNES_TRACKS[it.selectedTrackIdx];
  ctx.fillStyle = '#1f2937';
  ctx.font = 'bold 11.5px "Lucida Grande", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(it.playing ? `♪ ${tr.title} — ${tr.artist}` : `${tr.title} (${tr.album})`, lx + lw / 2, by + 23);
  const mm = Math.floor(it.elapsedSec / 60);
  const ss = Math.floor(it.elapsedSec % 60).toString().padStart(2, '0');
  ctx.font = '10px monospace';
  ctx.fillText(`${mm}:${ss} / ${tr.duration}`, lx + lw / 2, by + 39);

  drawAquaGelButton(ctx, engine, `it_eq:${w.id}`, bx + bw - 142, by + 15, 56, 26, 'EQ', it.showEq, () => {
    it.showEq = !it.showEq;
    it.showVisualizer = false;
  }, 10.5);
  drawAquaGelButton(ctx, engine, `it_vis:${w.id}`, bx + bw - 78, by + 15, 66, 26, 'Visuals', it.showVisualizer, () => {
    it.showVisualizer = !it.showVisualizer;
    it.showEq = false;
  }, 10.5);

  const bodyY = by + 58;
  const bodyH = bh - 58;
  if (it.showVisualizer) {
    ctx.fillStyle = '#050816';
    ctx.fillRect(bx, bodyY, bw, bodyH);
    const t = it.elapsedSec * 2.5;
    for (let i = 0; i < 18; i++) {
      const ang = t + i * 0.35;
      const rx = bx + bw / 2 + Math.cos(ang) * (55 + (i % 5) * 24);
      const ry = bodyY + bodyH / 2 + Math.sin(ang * 1.4) * (40 + (i % 4) * 18);
      ctx.fillStyle = `hsla(${(i * 22 + t * 40) % 360}, 90%, 62%, 0.72)`;
      ctx.beginPath();
      ctx.arc(rx, ry, 10 + (i % 4) * 5, 0, Math.PI * 2);
      ctx.fill();
    }
    return;
  }

  // Left Source column + Track table
  ctx.fillStyle = '#eef3fa';
  ctx.fillRect(bx, bodyY, 130, bodyH);
  ctx.strokeStyle = '#cbd5e1';
  ctx.strokeRect(bx, bodyY, 130, bodyH);
  const sources: Array<'Library' | '2002 Favorites' | 'Audio CD'> = ['Library', '2002 Favorites', 'Audio CD'];
  sources.forEach((src, i) => {
    const sy = bodyY + 10 + i * 26;
    if (it.playlist === src) {
      ctx.fillStyle = '#3b82f6';
      ctx.fillRect(bx + 4, sy, 122, 22);
    }
    ctx.fillStyle = it.playlist === src ? '#ffffff' : '#1e293b';
    ctx.font = '11px "Lucida Grande", Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(src, bx + 14, sy + 15);
    engine.hitRegions.push({
      id: `it_src:${w.id}:${src}`,
      x: bx + 4,
      y: sy,
      w: 122,
      h: 22,
      cursor: 'pointer',
      onDown: () => { it.playlist = src; },
    });
  });

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(bx + 130, bodyY, bw - 130, bodyH);
  PUMA_ITUNES_TRACKS.forEach((track, idx) => {
    const ry = bodyY + 6 + idx * 26;
    const sel = it.selectedTrackIdx === idx;
    ctx.fillStyle = sel ? '#2563eb' : idx % 2 === 1 ? '#f8fafc' : '#ffffff';
    ctx.fillRect(bx + 130, ry, bw - 130, 26);
    ctx.fillStyle = sel ? '#ffffff' : '#0f172a';
    ctx.font = '11px "Lucida Grande", Arial, sans-serif';
    ctx.fillText(track.title, bx + 142, ry + 17);
    ctx.fillText(track.artist, bx + 280, ry + 17);
    ctx.fillText(track.duration, bx + bw - 50, ry + 17);
    engine.hitRegions.push({
      id: `it_tr:${w.id}:${idx}`,
      x: bx + 130,
      y: ry,
      w: bw - 130,
      h: 26,
      cursor: 'pointer',
      onDown: () => {
        it.selectedTrackIdx = idx;
        it.elapsedSec = 0;
        it.playing = true;
        imacAudio.playItunesLoop(true);
      },
    });
  });
}

// ============================================================================
// MAIL.APP
// ============================================================================
function renderMailApp(
  ctx: CanvasRenderingContext2D,
  engine: PumaEngine,
  w: PumaWindow,
  bx: number,
  by: number,
  bw: number,
  bh: number
): void {
  const m = w.mail!;
  drawAquaPinstripes(ctx, bx, by, bw, 42, '#eef2f8', '#e2e8f2');
  drawAquaGelButton(ctx, engine, `ml_new:${w.id}`, bx + 10, by + 9, 82, 24, 'Compose', m.composing, () => {
    m.composing = true;
    engine.focusedInput = { kind: 'mail_to', winId: w.id };
  });
  (['Inbox', 'Sent', 'Trash'] as const).forEach((box, idx) => {
    drawAquaGelButton(ctx, engine, `ml_box:${w.id}:${box}`, bx + 106 + idx * 66, by + 9, 60, 24, box, !m.composing && m.mailbox === box, () => {
      m.composing = false;
      m.mailbox = box;
    }, 10.5);
  });

  const cy = by + 42;
  const ch = bh - 42;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(bx, cy, bw, ch);

  if (m.composing) {
    ctx.fillStyle = '#475569';
    ctx.font = '11px "Lucida Grande", Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('To:', bx + 16, cy + 28);
    ctx.fillText('Subject:', bx + 16, cy + 58);

    ctx.strokeStyle = '#94a3b8';
    ctx.strokeRect(bx + 76, cy + 12, bw - 96, 22);
    ctx.strokeRect(bx + 76, cy + 42, bw - 96, 22);
    ctx.strokeRect(bx + 16, cy + 74, bw - 36, ch - 122);

    ctx.fillStyle = '#0f172a';
    ctx.fillText(m.draftTo || 'taylor@mac.com', bx + 84, cy + 27);
    ctx.fillText(m.draftSubj || 'Hello from my new iMac G4', bx + 84, cy + 57);
    drawWrappedText(ctx, m.draftBody || 'Click here and type your message...', bx + 24, cy + 94, bw - 52, 16);

    engine.hitRegions.push({ id: `ml_to:${w.id}`, x: bx + 76, y: cy + 12, w: bw - 96, h: 22, cursor: 'text', onDown: () => { engine.focusedInput = { kind: 'mail_to', winId: w.id }; } });
    engine.hitRegions.push({ id: `ml_subj:${w.id}`, x: bx + 76, y: cy + 42, w: bw - 96, h: 22, cursor: 'text', onDown: () => { engine.focusedInput = { kind: 'mail_subj', winId: w.id }; } });
    engine.hitRegions.push({ id: `ml_body:${w.id}`, x: bx + 16, y: cy + 74, w: bw - 36, h: ch - 122, cursor: 'text', onDown: () => { engine.focusedInput = { kind: 'mail_body', winId: w.id }; } });

    drawAquaGelButton(ctx, engine, `ml_send:${w.id}`, bx + bw - 98, cy + ch - 36, 80, 24, 'Send', true, () => {
      engine.sendMailDraft(w);
    });
    return;
  }

  const msgs = engine.mailMessages.filter((msg) => msg.mailbox === m.mailbox);
  const listH = Math.min(130, ch * 0.42);
  ctx.strokeStyle = '#cbd5e1';
  ctx.strokeRect(bx, cy, bw, listH);

  msgs.forEach((msg, idx) => {
    const ry = cy + idx * 28;
    if (ry + 28 > cy + listH) return;
    const sel = m.selectedMsgId === msg.id;
    ctx.fillStyle = sel ? '#2563eb' : idx % 2 === 1 ? '#f8fafc' : '#ffffff';
    ctx.fillRect(bx, ry, bw, 28);
    ctx.fillStyle = sel ? '#ffffff' : '#0f172a';
    ctx.font = `${msg.unread ? 'bold ' : ''}11px "Lucida Grande", Arial, sans-serif`;
    ctx.textAlign = 'left';
    ctx.fillText(`${msg.from.split('<')[0].trim()} — ${msg.subject}`, bx + 12, ry + 18);
    engine.hitRegions.push({
      id: `ml_msg:${w.id}:${msg.id}`,
      x: bx,
      y: ry,
      w: bw,
      h: 28,
      cursor: 'pointer',
      onDown: () => {
        m.selectedMsgId = msg.id;
        msg.unread = false;
      },
    });
  });

  const activeMsg = msgs.find((x) => x.id === m.selectedMsgId) || msgs[0];
  if (activeMsg) {
    ctx.fillStyle = '#334155';
    ctx.font = 'bold 12px "Lucida Grande", Arial, sans-serif';
    ctx.fillText(activeMsg.subject, bx + 14, cy + listH + 22);
    ctx.fillStyle = '#64748b';
    ctx.font = '10.5px "Lucida Grande", Arial, sans-serif';
    ctx.fillText(`From: ${activeMsg.from}  ·  ${activeMsg.date}`, bx + 14, cy + listH + 38);
    ctx.fillStyle = '#0f172a';
    ctx.font = '11.5px "Lucida Grande", Arial, sans-serif';
    drawWrappedText(ctx, activeMsg.body, bx + 14, cy + listH + 60, bw - 28, 16);
  } else {
    ctx.fillStyle = '#64748b';
    ctx.font = '12px "Lucida Grande", Arial, sans-serif';
    ctx.fillText('No messages in this mailbox.', bx + 16, cy + listH + 30);
  }
}

// ============================================================================
// IPHOTO 1, QUICKTIME 5, DVD PLAYER
// ============================================================================
function renderIPhoto1(
  ctx: CanvasRenderingContext2D,
  engine: PumaEngine,
  w: PumaWindow,
  bx: number,
  by: number,
  bw: number,
  bh: number
): void {
  const ip = w.iphoto!;
  ctx.fillStyle = '#f1f5f9';
  ctx.fillRect(bx, by, bw, bh);
  const cards = [
    { title: 'iMac G4 Sunflower', color: '#3b82f6' },
    { title: 'Infinite Loop Lawn', color: '#10b981' },
    { title: 'Moscone West 2002', color: '#6366f1' },
  ];
  const card = cards[ip.selectedIdx] || cards[0];
  ctx.fillStyle = card.color;
  ctx.fillRect(bx + 24, by + 20, bw - 48, bh - 86);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 16px "Lucida Grande", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(card.title, bx + bw / 2, by + (bh - 50) / 2);

  cards.forEach((c, idx) => {
    const px = bx + 24 + idx * 120;
    drawAquaGelButton(ctx, engine, `ip_sel:${w.id}:${idx}`, px, by + bh - 46, 110, 26, c.title.split(' ')[0], ip.selectedIdx === idx, () => {
      ip.selectedIdx = idx;
    }, 10.5);
  });
}

function renderQuickTime5(
  ctx: CanvasRenderingContext2D,
  engine: PumaEngine,
  w: PumaWindow,
  bx: number,
  by: number,
  bw: number,
  bh: number
): void {
  const qt = w.quicktime!;
  ctx.fillStyle = '#111827';
  ctx.fillRect(bx, by, bw, bh - 48);
  const grad = ctx.createLinearGradient(bx, by, bx + bw, by + bh - 48);
  grad.addColorStop(0, '#0f172a');
  grad.addColorStop(1, '#1d4ed8');
  ctx.fillStyle = grad;
  ctx.fillRect(bx + 10, by + 10, bw - 20, bh - 68);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 15px "Lucida Grande", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Macworld San Francisco · Jan 7, 2002', bx + bw / 2, by + 78);
  ctx.font = '12px "Lucida Grande", Arial, sans-serif';
  ctx.fillText('"The CRT display is now officially dead."', bx + bw / 2, by + 106);

  drawAquaPinstripes(ctx, bx, by + bh - 48, bw, 48, '#d1d5db', '#c4c9d1');
  drawAquaGelButton(ctx, engine, `qt_play:${w.id}`, bx + 14, by + bh - 36, 56, 24, qt.playing ? 'Pause' : 'Play', true, () => {
    qt.playing = !qt.playing;
  });
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(bx + 84, by + bh - 28, bw - 104, 8);
  ctx.fillStyle = '#3b82f6';
  ctx.fillRect(bx + 84, by + bh - 28, (bw - 104) * qt.pos, 8);
}

function renderDvdPlayer(
  ctx: CanvasRenderingContext2D,
  engine: PumaEngine,
  w: PumaWindow,
  bx: number,
  by: number,
  bw: number,
  bh: number
): void {
  const dvd = w.dvdplayer!;
  ctx.fillStyle = '#090d16';
  ctx.fillRect(bx, by, bw, bh);
  ctx.fillStyle = '#e2e8f0';
  ctx.font = 'bold 14px "Lucida Grande", Arial, sans-serif';
  ctx.textAlign = 'center';
  const disc = engine.opticalDisc ? PUMA_OPTICAL_DISCS.find((d) => d.id === engine.opticalDisc)?.volumeName : null;
  ctx.fillText(disc ? `SuperDrive Mounted: ${disc}` : 'No Disc Inserted in SuperDrive', bx + bw / 2, by + bh * 0.42);
  drawAquaGelButton(ctx, engine, `dvd_tray:${w.id}`, bx + bw / 2 - 64, by + bh * 0.56, 128, 26, engine.trayOpen ? 'Close Tray' : 'Open Tray', true, () => {
    engine.toggleTray();
  });
}

// ============================================================================
// TEXTEDIT, STICKIES, CALCULATOR, CHESS, TERMINAL
// ============================================================================
function renderTextEdit(
  ctx: CanvasRenderingContext2D,
  engine: PumaEngine,
  w: PumaWindow,
  bx: number,
  by: number,
  bw: number,
  bh: number
): void {
  const te = w.textedit!;
  drawAquaPinstripes(ctx, bx, by, bw, 34, '#eef2f7', '#e4e9f0');
  drawAquaGelButton(ctx, engine, `te_b:${w.id}`, bx + 10, by + 6, 30, 22, 'B', te.bold, () => { te.bold = !te.bold; });
  drawAquaGelButton(ctx, engine, `te_i:${w.id}`, bx + 46, by + 6, 30, 22, 'I', te.italic, () => { te.italic = !te.italic; });
  drawAquaGelButton(ctx, engine, `te_save:${w.id}`, bx + bw - 82, by + 6, 70, 22, te.dirty ? 'Save*' : 'Save', true, () => {
    engine.saveTextEdit(w);
  });

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(bx, by + 34, bw, bh - 34);
  ctx.fillStyle = '#111827';
  ctx.font = `${te.italic ? 'italic ' : ''}${te.bold ? 'bold ' : ''}12px "Lucida Grande", Georgia, serif`;
  ctx.textAlign = 'left';
  drawWrappedText(ctx, te.text, bx + 16, by + 56, bw - 32, 18);

  engine.hitRegions.push({
    id: `te_area:${w.id}`,
    x: bx,
    y: by + 34,
    w: bw,
    h: bh - 34,
    cursor: 'text',
    onDown: () => { engine.focusedInput = { kind: 'textedit', winId: w.id }; },
  });
}

function renderStickies(
  ctx: CanvasRenderingContext2D,
  engine: PumaEngine,
  w: PumaWindow,
  bx: number,
  by: number,
  bw: number,
  bh: number
): void {
  const st = w.stickies!;
  const note = st.notes[st.activeIdx] || st.notes[0];
  ctx.fillStyle = note.color;
  ctx.fillRect(bx, by, bw, bh);
  drawAquaGelButton(ctx, engine, `st_next:${w.id}`, bx + bw - 92, by + 8, 82, 22, 'Next Note', false, () => {
    st.activeIdx = (st.activeIdx + 1) % st.notes.length;
  }, 10);
  ctx.fillStyle = '#1e293b';
  ctx.font = '12px "Marker Felt", "Comic Sans MS", "Lucida Grande", sans-serif';
  ctx.textAlign = 'left';
  drawWrappedText(ctx, note.text, bx + 14, by + 46, bw - 28, 18);
  engine.hitRegions.push({
    id: `st_area:${w.id}`,
    x: bx,
    y: by + 34,
    w: bw,
    h: bh - 34,
    cursor: 'text',
    onDown: () => { engine.focusedInput = { kind: 'stickies', winId: w.id }; },
  });
}

function renderCalculator(
  ctx: CanvasRenderingContext2D,
  engine: PumaEngine,
  w: PumaWindow,
  bx: number,
  by: number,
  bw: number,
  bh: number
): void {
  const c = w.calculator!;
  drawAquaPinstripes(ctx, bx, by, bw, bh, '#d7dde6', '#cdd4de');
  ctx.fillStyle = '#e8f5d6';
  roundRectPath(ctx, bx + 14, by + 12, bw - 28, 42, 6);
  ctx.fill();
  ctx.strokeStyle = '#64748b';
  ctx.stroke();
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 20px monospace';
  ctx.textAlign = 'right';
  ctx.fillText(c.display.slice(0, 12), bx + bw - 24, by + 40);

  const keys = ['7', '8', '9', '/', '4', '5', '6', '*', '1', '2', '3', '-', '0', '.', 'C', '+', '='];
  const cols = 4;
  const kw = Math.floor((bw - 40) / cols);
  keys.forEach((k, idx) => {
    const row = Math.floor(idx / cols);
    const col = idx % cols;
    const kx = bx + 14 + col * (kw + 4);
    const ky = by + 66 + row * 40;
    const width = k === '=' ? bw - 28 : kw;
    drawAquaGelButton(ctx, engine, `calc:${w.id}:${k}`, kx, ky, width, 32, k, k === '=', () => {
      engine.pressCalcKey(w, k);
    });
  });
}

function renderChess(
  ctx: CanvasRenderingContext2D,
  engine: PumaEngine,
  w: PumaWindow,
  bx: number,
  by: number,
  bw: number,
  bh: number
): void {
  const ch = w.chess!;
  drawAquaPinstripes(ctx, bx, by, bw, bh, '#eef2f7', '#e5eaf1');
  const sq = Math.floor((Math.min(bw - 24, bh - 56)) / 8);
  const ox = bx + Math.floor((bw - sq * 8) / 2);
  const oy = by + 10;
  const glyph: Record<string, string> = {
    K: '♔', Q: '♕', R: '♖', B: '♗', N: '♘', P: '♙',
    k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟',
  };
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const sx = ox + c * sq;
      const sy = oy + r * sq;
      const isSel = ch.selected?.[0] === r && ch.selected?.[1] === c;
      ctx.fillStyle = isSel ? '#60a5fa' : (r + c) % 2 === 0 ? '#f5ecd9' : '#8b5e3c';
      ctx.fillRect(sx, sy, sq, sq);
      const p = ch.board[r][c];
      if (p) {
        ctx.fillStyle = p === p.toUpperCase() ? '#ffffff' : '#111827';
        ctx.font = `${Math.round(sq * 0.7)}px serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(glyph[p] || p, sx + sq / 2, sy + sq / 2 + 2);
      }
      engine.hitRegions.push({
        id: `chess:${w.id}:${r}:${c}`,
        x: sx,
        y: sy,
        w: sq,
        h: sq,
        cursor: 'pointer',
        onDown: () => engine.clickChessSquare(w, r, c),
      });
    }
  }
  ctx.fillStyle = '#1e293b';
  ctx.font = '11.5px "Lucida Grande", Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(ch.status, ox, oy + sq * 8 + 24);
  drawAquaGelButton(ctx, engine, `chess_rst:${w.id}`, bx + bw - 92, oy + sq * 8 + 8, 78, 22, 'New Game', false, () => {
    engine.openApp('chess');
    engine.closeWindow(w.id);
  }, 10);
}

function renderTerminal(
  ctx: CanvasRenderingContext2D,
  engine: PumaEngine,
  w: PumaWindow,
  bx: number,
  by: number,
  bw: number,
  bh: number
): void {
  const t = w.terminal!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(bx, by, bw, bh);
  ctx.fillStyle = '#0f172a';
  ctx.font = '11.5px Monaco, "Courier New", monospace';
  ctx.textAlign = 'left';
  const maxLines = Math.floor((bh - 36) / 16);
  const shown = t.lines.slice(-maxLines);
  shown.forEach((line, idx) => {
    ctx.fillText(line.slice(0, 82), bx + 10, by + 20 + idx * 16);
  });
  const py = by + 20 + shown.length * 16;
  const prompt = `[imac-g4:${t.cwd === '/Users/alex' ? '~' : t.cwd}] alex% ${t.input}_`;
  ctx.fillStyle = '#1d4ed8';
  ctx.fillText(prompt, bx + 10, Math.min(by + bh - 12, py));
  engine.hitRegions.push({
    id: `term:${w.id}`,
    x: bx,
    y: by,
    w: bw,
    h: bh,
    cursor: 'text',
    onDown: () => { engine.focusedInput = { kind: 'terminal', winId: w.id }; },
  });
}

// ============================================================================
// SYSTEM PREFERENCES (10.1 Categorized Grid + Interactive Panes)
// ============================================================================
function renderSystemPreferences(
  ctx: CanvasRenderingContext2D,
  engine: PumaEngine,
  w: PumaWindow,
  bx: number,
  by: number,
  bw: number,
  bh: number
): void {
  const sp = w.sysprefs!;
  drawAquaPinstripes(ctx, bx, by, bw, 46, '#eef2f7', '#e3e8f0');
  drawAquaGelButton(ctx, engine, `sp_all:${w.id}`, bx + 12, by + 11, 76, 24, 'Show All', sp.pane === 'all', () => {
    sp.pane = 'all';
  });
  ctx.fillStyle = '#1e293b';
  ctx.font = 'bold 12px "Lucida Grande", Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(sp.pane === 'all' ? 'System Preferences (Mac OS X 10.1.2)' : `Preferences — ${sp.pane}`, bx + 102, by + 27);

  const cy = by + 46;
  const ch = bh - 46;
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(bx, cy, bw, ch);

  if (sp.pane === 'all') {
    const groups: Array<{ title: string; items: Array<{ id: NonNullable<PumaWindow['sysprefs']>['pane']; label: string; icon: PumaWindow['icon'] }> }> = [
      {
        title: 'Personal',
        items: [
          { id: 'general', label: 'General', icon: 'sysprefs' },
          { id: 'desktop', label: 'Desktop', icon: 'iphoto' },
          { id: 'dock', label: 'Dock', icon: 'finder' },
        ],
      },
      {
        title: 'Hardware',
        items: [
          { id: 'displays', label: 'Displays', icon: 'profiler' },
          { id: 'sound', label: 'Sound', icon: 'itunes' },
          { id: 'energysaver', label: 'Energy Saver', icon: 'sysprefs' },
        ],
      },
      {
        title: 'System',
        items: [
          { id: 'classic', label: 'Classic', icon: 'classic' },
          { id: 'startupdisk', label: 'Startup Disk', icon: 'hd' },
          { id: 'softwareupdate', label: 'Software Update', icon: 'ie' },
        ],
      },
    ];
    groups.forEach((grp, gIdx) => {
      const gy = cy + 14 + gIdx * 106;
      ctx.fillStyle = '#e5e9f2';
      ctx.fillRect(bx + 14, gy, bw - 28, 20);
      ctx.fillStyle = '#334155';
      ctx.font = 'bold 11px "Lucida Grande", Arial, sans-serif';
      ctx.fillText(grp.title, bx + 22, gy + 14);

      grp.items.forEach((item, iIdx) => {
        const ix = bx + 28 + iIdx * 110;
        const iy = gy + 28;
        drawPumaIcon(ctx, item.icon, ix + 30, iy + 22, 34);
        ctx.fillStyle = '#1e293b';
        ctx.font = '10.5px "Lucida Grande", Arial, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(item.label, ix + 30, iy + 54);
        ctx.textAlign = 'left';
        engine.hitRegions.push({
          id: `sp_pane:${w.id}:${item.id}`,
          x: ix,
          y: iy,
          w: 72,
          h: 64,
          cursor: 'pointer',
          onDown: () => { sp.pane = item.id; },
        });
      });
    });
    return;
  }

  if (sp.pane === 'general') {
    ctx.fillStyle = '#1e293b';
    ctx.font = 'bold 12px "Lucida Grande", Arial, sans-serif';
    ctx.fillText('Aqua Appearance:', bx + 24, cy + 36);
    drawAquaGelButton(ctx, engine, `sp_blue:${w.id}`, bx + 160, cy + 20, 80, 24, 'Blue', engine.prefs.appearance === 'blue', () => {
      engine.prefs.appearance = 'blue';
      engine.savePrefs();
    });
    drawAquaGelButton(ctx, engine, `sp_graph:${w.id}`, bx + 250, cy + 20, 88, 24, 'Graphite', engine.prefs.appearance === 'graphite', () => {
      engine.prefs.appearance = 'graphite';
      engine.savePrefs();
    });
  } else if (sp.pane === 'desktop') {
    const walls: Array<{ id: PumaWallpaperId; label: string }> = [
      { id: 'aqua_blue', label: 'Aqua Blue' },
      { id: 'puma_swirl', label: 'Puma Swirl' },
      { id: 'aqua_graphite', label: 'Graphite' },
      { id: 'snow_linen', label: 'Snow White' },
      { id: 'solid_blue', label: 'Solid Blue' },
    ];
    walls.forEach((wp, i) => {
      drawAquaGelButton(ctx, engine, `sp_wp:${w.id}:${wp.id}`, bx + 24 + (i % 3) * 140, cy + 30 + Math.floor(i / 3) * 40, 126, 26, wp.label, engine.prefs.wallpaper === wp.id, () => {
        engine.prefs.wallpaper = wp.id;
        engine.savePrefs();
      });
    });
  } else if (sp.pane === 'dock') {
    drawAquaGelButton(ctx, engine, `sp_dmag:${w.id}`, bx + 24, cy + 30, 168, 26, `Magnification: ${engine.prefs.dockMagnification ? 'On' : 'Off'}`, engine.prefs.dockMagnification, () => {
      engine.prefs.dockMagnification = !engine.prefs.dockMagnification;
      engine.savePrefs();
    });
    drawAquaGelButton(ctx, engine, `sp_dhide:${w.id}`, bx + 204, cy + 30, 168, 26, `Auto-Hide: ${engine.prefs.dockAutoHide ? 'On' : 'Off'}`, engine.prefs.dockAutoHide, () => {
      engine.prefs.dockAutoHide = !engine.prefs.dockAutoHide;
      engine.savePrefs();
    });
  } else if (sp.pane === 'displays') {
    ctx.fillStyle = '#1e293b';
    ctx.font = 'bold 12px "Lucida Grande", Arial, sans-serif';
    ctx.fillText('15-inch iMac Flat Panel TFT LCD Resolutions:', bx + 24, cy + 34);
    drawAquaGelButton(ctx, engine, `sp_1024:${w.id}`, bx + 24, cy + 52, 130, 26, '1024 x 768 (Native)', engine.prefs.resolution === '1024x768', () => {
      engine.setResolution('1024x768');
    });
    drawAquaGelButton(ctx, engine, `sp_800:${w.id}`, bx + 166, cy + 52, 110, 26, '800 x 600', engine.prefs.resolution === '800x600', () => {
      engine.setResolution('800x600');
    });
  } else if (sp.pane === 'sound') {
    engine.getAlertSounds().slice(0, 9).forEach((s, idx) => {
      const rx = bx + 24 + (idx % 3) * 140;
      const ry = cy + 28 + Math.floor(idx / 3) * 36;
      drawAquaGelButton(ctx, engine, `sp_snd:${w.id}:${s}`, rx, ry, 124, 24, s, engine.prefs.alertSound === s, () => {
        engine.setAlertSound(s);
      });
    });
  } else if (sp.pane === 'startupdisk') {
    drawAquaGelButton(ctx, engine, `sp_osx:${w.id}`, bx + 24, cy + 34, 190, 28, 'Mac OS X 10.1.2 (Macintosh HD)', engine.prefs.startupOs === 'osx', () => {
      engine.prefs.startupOs = 'osx';
      engine.savePrefs();
    });
    drawAquaGelButton(ctx, engine, `sp_os9:${w.id}`, bx + 228, cy + 34, 180, 28, 'Mac OS 9.2.2 (Classic)', engine.prefs.startupOs === 'os9', () => {
      engine.prefs.startupOs = 'os9';
      engine.savePrefs();
    });
  } else {
    ctx.fillStyle = '#334155';
    ctx.font = '12px "Lucida Grande", Arial, sans-serif';
    ctx.fillText('Mac OS X 10.1.2 (Build 5P48) — All software and drivers up to date.', bx + 24, cy + 44);
  }
}

function renderProfiler(ctx: CanvasRenderingContext2D, bx: number, by: number, bw: number, bh: number): void {
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(bx, by, bw, bh);
  const rows = [
    ['Machine Name', 'iMac (Flat Panel)'],
    ['Machine Model', 'Power Mac4,2 (Sunflower)'],
    ['CPU Type', 'PowerPC G4 (2.1) · Velocity Engine'],
    ['CPU Speed', '800 MHz'],
    ['Memory', '256 MB PC133 SDRAM'],
    ['Graphics Card', 'NVIDIA GeForce2 MX (32 MB)'],
    ['Display', '15-inch TFT LCD (1024 x 768)'],
    ['Optical Drive', 'Apple SuperDrive (DVD-R / CD-RW)'],
    ['Audio', 'Harman Kardon Apple Pro Speakers'],
    ['OS Version', 'Mac OS X 10.1.2 (Build 5P48)'],
  ];
  rows.forEach(([k, v], i) => {
    const ry = by + 14 + i * 28;
    ctx.fillStyle = i % 2 === 0 ? '#f8fafc' : '#ffffff';
    ctx.fillRect(bx + 12, ry, bw - 24, 24);
    ctx.fillStyle = '#475569';
    ctx.font = 'bold 11px "Lucida Grande", Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(k, bx + 20, ry + 16);
    ctx.fillStyle = '#0f172a';
    ctx.font = '11px "Lucida Grande", Arial, sans-serif';
    ctx.fillText(v, bx + 190, ry + 16);
  });
}

function renderDiskUtility(
  ctx: CanvasRenderingContext2D,
  engine: PumaEngine,
  w: PumaWindow,
  bx: number,
  by: number,
  bw: number,
  bh: number
): void {
  const du = w.diskutility!;
  drawAquaPinstripes(ctx, bx, by, bw, bh, '#f1f5f9', '#e2e8f0');
  drawAquaGelButton(ctx, engine, `du_ver:${w.id}`, bx + 20, by + 20, 140, 26, 'Verify Macintosh HD', true, () => {
    du.progress = 0.05;
    du.statusLines = ['Checking HFS Plus volume "Macintosh HD"...', 'Verifying catalog B-tree...'];
  });
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(bx + 20, by + 60, bw - 40, bh - 80);
  ctx.fillStyle = '#1e293b';
  ctx.font = '11px Monaco, monospace';
  ctx.textAlign = 'left';
  du.statusLines.forEach((l, i) => ctx.fillText(l, bx + 30, by + 84 + i * 18));
}

function renderClassicEnv(
  ctx: CanvasRenderingContext2D,
  engine: PumaEngine,
  w: PumaWindow,
  bx: number,
  by: number,
  bw: number,
  bh: number
): void {
  const cl = w.classic!;
  drawAquaPinstripes(ctx, bx, by, bw, bh, '#f1f5f9', '#e5e9f0');
  drawPumaIcon(ctx, 'classic', bx + 54, by + 56, 48);
  ctx.fillStyle = '#1e293b';
  ctx.font = 'bold 13px "Lucida Grande", Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('Mac OS 9.2.2 Classic Environment', bx + 98, by + 48);
  ctx.font = '11px "Lucida Grande", Arial, sans-serif';
  ctx.fillText(cl.progress >= 1 ? 'Classic is running.' : cl.started ? 'Starting Mac OS 9.2...' : 'Classic is not running.', bx + 98, by + 70);
  drawAquaGelButton(ctx, engine, `cl_start:${w.id}`, bx + 98, by + 98, 120, 26, cl.started ? 'Running...' : 'Start Classic', true, () => {
    cl.started = true;
    cl.progress = 0.08;
  });
}

function renderAboutThisMac(
  ctx: CanvasRenderingContext2D,
  engine: PumaEngine,
  w: PumaWindow,
  bx: number,
  by: number,
  bw: number,
  bh: number
): void {
  drawAquaPinstripes(ctx, bx, by, bw, bh, '#f5f7fb', '#eaeef5');
  ctx.fillStyle = '#334155';
  ctx.font = 'bold 24px "Lucida Grande", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Mac OS X', bx + bw / 2, by + 46);
  ctx.font = '11.5px "Lucida Grande", Arial, sans-serif';
  ctx.fillStyle = '#475569';
  ctx.fillText('Version 10.1.2 (Build 5P48)', bx + bw / 2, by + 68);
  ctx.fillStyle = '#0f172a';
  ctx.fillText('Processor: 800 MHz PowerPC G4', bx + bw / 2, by + 112);
  ctx.fillText('Memory: 256 MB SDRAM', bx + bw / 2, by + 134);
  ctx.fillText('Startup Disk: Macintosh HD', bx + bw / 2, by + 156);
  drawAquaGelButton(ctx, engine, `abt_more:${w.id}`, bx + bw / 2 - 64, by + 190, 128, 25, 'More Info...', true, () => {
    engine.openApp('profiler');
  });
}

function renderGetInfo(
  ctx: CanvasRenderingContext2D,
  engine: PumaEngine,
  w: PumaWindow,
  bx: number,
  by: number,
  bw: number,
  bh: number
): void {
  const node = engine.vfs.nodes[w.getinfo!.targetPath];
  drawAquaPinstripes(ctx, bx, by, bw, bh, '#f1f5f9', '#e5eaf2');
  drawPumaIcon(ctx, node?.icon ?? 'hd', bx + 48, by + 48, 42);
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 13px "Lucida Grande", Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(node?.name ?? 'Macintosh HD', bx + 84, by + 44);
  ctx.font = '11px "Lucida Grande", Arial, sans-serif';
  ctx.fillStyle = '#334155';
  ctx.fillText(`Kind: ${node?.kind === 'dir' ? 'Folder / Volume' : 'Document'}`, bx + 24, by + 104);
  ctx.fillText(`Where: ${node?.path ?? '/'}`, bx + 24, by + 126);
  ctx.fillText(`Size: ${node?.size ? `${node.size} bytes` : '48.2 GB free'}`, bx + 24, by + 148);
  drawAquaGelButton(ctx, engine, `gi_ok:${w.id}`, bx + bw - 88, by + bh - 42, 68, 24, 'Close', true, () => {
    engine.closeWindow(w.id);
  });
}

function renderForceQuit(
  ctx: CanvasRenderingContext2D,
  engine: PumaEngine,
  w: PumaWindow,
  bx: number,
  by: number,
  bw: number,
  bh: number
): void {
  drawAquaPinstripes(ctx, bx, by, bw, bh, '#f1f5f9', '#e5eaf2');
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 12px "Lucida Grande", Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('Select an application to force quit:', bx + 16, by + 26);

  const running = engine.windows.filter((win) => win.id !== w.id);
  running.slice(0, 5).forEach((win, i) => {
    const ry = by + 40 + i * 28;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(bx + 16, ry, bw - 32, 24);
    ctx.fillStyle = '#1e293b';
    ctx.font = '11px "Lucida Grande", Arial, sans-serif';
    ctx.fillText(win.title, bx + 24, ry + 16);
    drawAquaGelButton(ctx, engine, `fq_kill:${w.id}:${win.id}`, bx + bw - 90, ry + 2, 66, 20, 'Quit', true, () => {
      engine.closeWindow(win.id);
    }, 10);
  });
}

function drawWrappedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number
): number {
  const paras = text.split('\n');
  let cy = y;
  for (const para of paras) {
    const words = para.split(' ');
    let line = '';
    for (const word of words) {
      const test = line ? `${line} ${word}` : word;
      if (ctx.measureText(test).width > maxWidth && line) {
        ctx.fillText(line, x, cy);
        line = word;
        cy += lineHeight;
      } else {
        line = test;
      }
    }
    if (line) {
      ctx.fillText(line, x, cy);
    }
    cy += lineHeight;
  }
  return cy;
}
