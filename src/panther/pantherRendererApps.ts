import { imacAudio } from '../audio/imacAudio';
import { makeChessMoveWithAi } from './pantherChess';
import { PantherEngine } from './pantherEngine';
import { ALL_PANTHER_ICONS, drawPantherIcon } from './pantherIcons';
import { renderSystemPreferencesContent } from './pantherRendererPrefs';
import {
  drawAquaGelButton,
  drawAquaProgressBar,
  drawAquaScrollbar,
  MONACO_FONT,
  PANTHER_FONT,
  roundRectPath,
} from './pantherRendererShared';
import { FinderViewMode, PantherHitRegion, PantherWindow } from './pantherTypes';
import { listDir, OPTICAL_DISCS } from './pantherVfs';
import {
  ADDRESS_CONTACTS,
  ITUNES_TRACKS,
  MAIL_MESSAGES,
  resolveSafari2003Page,
} from './pantherWeb';

export function renderPantherWindowContent(
  ctx: CanvasRenderingContext2D,
  win: PantherWindow,
  engine: PantherEngine,
  hitRegions: PantherHitRegion[],
  cx: number,
  cy: number,
  cw: number,
  ch: number,
  nowSec: number
): void {
  const app = engine.prefs.appearance;

  switch (win.app) {
    case 'finder':
      renderFinderContent(ctx, win, engine, hitRegions, cx, cy, cw, ch);
      return;
    case 'safari':
      renderSafariContent(ctx, win, engine, hitRegions, cx, cy, cw, ch);
      return;
    case 'sysprefs':
      renderSystemPreferencesContent(ctx, win, engine, hitRegions, cx, cy, cw, ch);
      return;
    case 'mail':
      renderMailContent(ctx, win, engine, hitRegions, cx, cy, cw, ch);
      return;
    case 'ichat':
      renderIChatContent(ctx, win, engine, hitRegions, cx, cy, cw, ch);
      return;
    case 'itunes':
      renderITunesContent(ctx, win, engine, hitRegions, cx, cy, cw, ch, nowSec);
      return;
    case 'iphoto':
      renderIPhotoContent(ctx, win, engine, hitRegions, cx, cy, cw, ch);
      return;
    case 'imovie':
      renderIMovieContent(ctx, win, engine, hitRegions, cx, cy, cw, ch);
      return;
    case 'ical':
      renderICalContent(ctx, win, hitRegions, cx, cy, cw, ch);
      return;
    case 'addressbook':
      renderAddressBookContent(ctx, win, hitRegions, cx, cy, cw, ch);
      return;
    case 'preview':
      renderPreviewContent(ctx, win, engine, hitRegions, cx, cy, cw, ch);
      return;
    case 'quicktime':
      renderQuickTimeContent(ctx, win, engine, hitRegions, cx, cy, cw, ch, nowSec);
      return;
    case 'dvdplayer':
      renderDvdPlayerContent(ctx, win, engine, hitRegions, cx, cy, cw, ch, nowSec);
      return;
    case 'textedit':
      renderTextEditContent(ctx, win, engine, hitRegions, cx, cy, cw, ch);
      return;
    case 'stickies':
      renderStickiesContent(ctx, win, hitRegions, cx, cy, cw, ch);
      return;
    case 'calculator':
      renderCalculatorContent(ctx, win, hitRegions, cx, cy, cw, ch);
      return;
    case 'fontbook':
      renderFontBookContent(ctx, win, hitRegions, cx, cy, cw, ch);
      return;
    case 'chess':
      renderChessContent(ctx, win, engine, hitRegions, cx, cy, cw, ch);
      return;
    case 'terminal':
      renderTerminalContent(ctx, win, engine, cx, cy, cw, ch);
      return;
    case 'sherlock':
      renderSherlockContent(ctx, win, hitRegions, cx, cy, cw, ch);
      return;
    case 'activitymonitor':
      renderActivityMonitorContent(ctx, engine, cx, cy, cw, ch);
      return;
    case 'diskutility':
      renderDiskUtilityContent(ctx, win, engine, hitRegions, cx, cy, cw, ch, nowSec);
      return;
    case 'systemprofiler':
      renderSystemProfilerContent(ctx, engine, cx, cy, cw, ch);
      return;
    case 'classic':
      renderClassicContent(ctx, win, engine, hitRegions, cx, cy, cw, ch, nowSec);
      return;
    case 'icongallery':
      renderIconGalleryContent(ctx, cx, cy, cw, ch);
      return;
    case 'aboutmac':
      renderAboutMacContent(ctx, engine, hitRegions, cx, cy, cw, ch, win.id);
      return;
    case 'forcequit':
      renderForceQuitContent(ctx, engine, hitRegions, cx, cy, cw, ch, win.id);
      return;
    case 'getinfo':
      renderGetInfoContent(ctx, win, engine, hitRegions, cx, cy, cw, ch);
      return;
    case 'installer':
      renderInstallerContent(ctx, win, engine, hitRegions, cx, cy, cw, ch, nowSec);
      return;
    case 'softwareupdate':
      renderSoftwareUpdateContent(ctx, win, engine, hitRegions, cx, cy, cw, ch, nowSec);
      return;
    case 'networkutility':
      renderNetworkUtilityContent(ctx, win, engine, hitRegions, cx, cy, cw, ch);
      return;
    case 'keychain':
      renderKeychainContent(ctx, win, hitRegions, cx, cy, cw, ch);
      return;
    case 'console':
      renderConsoleContent(ctx, cx, cy, cw, ch);
      return;
    case 'grab':
    case 'imagecapture':
    case 'printcenter':
    case 'xcode':
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(cx, cy, cw, ch);
      drawPantherIcon(ctx, win.icon, cx + 18, cy + 18, 48);
      ctx.fillStyle = '#111827';
      ctx.font = `bold 13px ${PANTHER_FONT}`;
      ctx.textAlign = 'left';
      ctx.fillText(win.title, cx + 78, cy + 36);
      ctx.font = `11px ${PANTHER_FONT}`;
      ctx.fillStyle = '#4b5563';
      const msg =
        win.app === 'xcode'
          ? 'Xcode 1.0 (GCC 3.3 / Cocoa / Carbon) — Build succeeded (0 errors, 0 warnings).'
          : win.app === 'grab'
          ? 'Screen Capture utility ready. Saved screenshots appear on Desktop.'
          : win.app === 'imagecapture'
          ? 'No USB digital camera currently attached to iMac G3 USB ports.'
          : 'Epson Stylus Photo 820 (USB) — Queue Empty, Ready.';
      ctx.fillText(msg, cx + 18, cy + 88);
      if (win.app === 'grab') {
        drawAquaGelButton(ctx, cx + 18, cy + 114, 150, 24, 'Capture Timed Screen', {
          appearance: app,
          primary: true,
          hitId: `${win.id}_grab_cap`,
          hitRegions,
          onClick: () => {
            imacAudio.playScreenshot();
            engine.openApp('preview');
          },
        });
      }
      return;
  }
}

function renderFinderContent(
  ctx: CanvasRenderingContext2D,
  win: PantherWindow,
  engine: PantherEngine,
  hitRegions: PantherHitRegion[],
  cx: number,
  cy: number,
  cw: number,
  ch: number
): void {
  const f = win.finder!;
  const app = engine.prefs.appearance;

  // Brushed Metal Toolbar (32px)
  drawAquaGelButton(ctx, cx + 8, cy + 4, 26, 22, '<', {
    appearance: app,
    disabled: f.historyIdx <= 0,
    hitId: `${win.id}_back`,
    hitRegions,
    onClick: () => {
      if (f.historyIdx > 0) {
        f.historyIdx--;
        f.cwd = f.history[f.historyIdx];
        win.title = f.cwd === '/' ? 'Macintosh HD' : f.cwd.split('/').pop() || 'Finder';
      }
    },
  });
  drawAquaGelButton(ctx, cx + 36, cy + 4, 26, 22, '>', {
    appearance: app,
    disabled: f.historyIdx >= f.history.length - 1,
    hitId: `${win.id}_fwd`,
    hitRegions,
    onClick: () => {
      if (f.historyIdx < f.history.length - 1) {
        f.historyIdx++;
        f.cwd = f.history[f.historyIdx];
        win.title = f.cwd === '/' ? 'Macintosh HD' : f.cwd.split('/').pop() || 'Finder';
      }
    },
  });

  (['icon', 'list', 'column'] as FinderViewMode[]).forEach((vm, i) => {
    drawAquaGelButton(ctx, cx + 74 + i * 44, cy + 4, 42, 22, vm === 'icon' ? 'Icon' : vm === 'list' ? 'List' : 'Col', {
      appearance: app,
      primary: f.viewMode === vm,
      hitId: `${win.id}_vm_${vm}`,
      hitRegions,
      onClick: () => engine.setFinderView(win, vm),
    });
  });

  drawAquaGelButton(ctx, cx + 216, cy + 4, 62, 22, 'New Dir', {
    appearance: app,
    hitId: `${win.id}_newdir`,
    hitRegions,
    onClick: () => engine.createNewFolderInFinder(f.cwd),
  });

  drawAquaGelButton(ctx, cx + 282, cy + 4, 72, 22, 'Customize', {
    appearance: app,
    hitId: `${win.id}_cust_tb`,
    hitRegions,
    onClick: () => {
      win.sheet = {
        kind: 'customize_toolbar',
        title: 'Customize Finder Toolbar',
        message: 'Drag your favorite items into the toolbar or toggle defaults.',
        progress: 1,
      };
    },
  });

  // Finder Search pill on right
  if (f.showSearchField && cw > 450) {
    roundRectPath(ctx, cx + cw - 118, cy + 5, 108, 20, 10);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = '#7f8794';
    ctx.stroke();
    ctx.fillStyle = '#6b7280';
    ctx.font = `10px ${PANTHER_FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText('Search Finder', cx + cw - 108, cy + 18);
  }

  const bodyY = cy + 32;
  const bodyH = ch - 32 - (f.showStatusBar ? 20 : 0);
  const sideW = 128;

  // Panther Left Sidebar (Computer, Network, Home, Desktop, Applications, Documents, Movies, Music, Pictures + Disc)
  ctx.fillStyle = '#e5ebf4';
  ctx.fillRect(cx + 6, bodyY, sideW, bodyH);
  ctx.strokeStyle = '#9aa2ae';
  ctx.strokeRect(cx + 6, bodyY, sideW, bodyH);

  const mountedDisc = engine.opticalDisc ? OPTICAL_DISCS.find((d) => d.id === engine.opticalDisc) : null;
  const sidebarItems: Array<{ label: string; path: string; icon: Parameters<typeof drawPantherIcon>[1] }> = [
    { label: 'Macintosh HD', path: '/', icon: 'hd' },
    { label: 'Network', path: '/Volumes', icon: 'network' },
    ...(mountedDisc ? [{ label: mountedDisc.volumeName, path: `/Volumes/${mountedDisc.volumeName}`, icon: 'cd' as const }] : []),
    { label: engine.activeAccount, path: `/Users/${engine.activeAccount}`, icon: 'home' },
    { label: 'Desktop', path: `/Users/${engine.activeAccount}/Desktop`, icon: 'folder' },
    { label: 'Applications', path: '/Applications', icon: 'applications' },
    { label: 'Documents', path: `/Users/${engine.activeAccount}/Documents`, icon: 'folder' },
    { label: 'Movies', path: `/Users/${engine.activeAccount}/Movies`, icon: 'folder' },
    { label: 'Music', path: `/Users/${engine.activeAccount}/Music`, icon: 'folder' },
    { label: 'Pictures', path: `/Users/${engine.activeAccount}/Pictures`, icon: 'folder' },
  ];

  sidebarItems.forEach((sb, idx) => {
    const iy = bodyY + 6 + idx * 22;
    if (iy + 20 > bodyY + bodyH) return;
    const active = f.cwd === sb.path;
    if (active) {
      ctx.fillStyle = app === 'graphite' ? '#6c7a8e' : '#3276e3';
      ctx.fillRect(cx + 8, iy, sideW - 4, 20);
    }
    drawPantherIcon(ctx, sb.icon, cx + 13, iy + 2, 16);
    ctx.fillStyle = active ? '#ffffff' : '#1f2937';
    ctx.font = `10.5px ${PANTHER_FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText(sb.label.slice(0, 15), cx + 34, iy + 14);
    hitRegions.push({
      id: `${win.id}_sb_${idx}`,
      x: cx + 8,
      y: iy,
      w: sideW - 4,
      h: 20,
      cursor: 'pointer',
      onDown: () => engine.navigateFinder(win, sb.path),
    });
  });

  // Main File Area
  const areaX = cx + sideW + 10;
  const areaW = cw - sideW - 28;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(areaX, bodyY, areaW, bodyH);
  ctx.strokeStyle = '#9aa2ae';
  ctx.strokeRect(areaX, bodyY, areaW, bodyH);

  const items = listDir(engine.vfs, f.cwd, false);

  if (f.viewMode === 'icon') {
    const cols = Math.max(1, Math.floor((areaW - 16) / 86));
    items.forEach((node, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const ix = areaX + 12 + col * 86;
      const iy = bodyY + 12 + row * 74;
      if (iy + 64 > bodyY + bodyH) return;
      const sel = f.selectedPaths.includes(node.path);
      if (sel) {
        roundRectPath(ctx, ix + 14, iy - 2, 48, 46, 5);
        ctx.fillStyle = 'rgba(56,117,215,0.22)';
        ctx.fill();
      }
      drawPantherIcon(ctx, node.icon, ix + 20, iy, 36);
      if (node.kind === 'alias') {
        drawPantherIcon(ctx, 'alias_badge', ix + 20, iy + 20, 14);
      }
      ctx.fillStyle = sel ? '#1e40af' : '#111827';
      ctx.font = `10px ${PANTHER_FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText(node.name.slice(0, 13), ix + 38, iy + 50);

      hitRegions.push({
        id: `${win.id}_item_${idx}`,
        x: ix,
        y: iy,
        w: 76,
        h: 64,
        cursor: 'pointer',
        onDown: () => {
          f.selectedPaths = [node.path];
        },
        onDblClick: () => engine.openVfsNode(node.path),
        onRightClick: (lx, ly) => {
          f.selectedPaths = [node.path];
          engine.contextMenu = {
            x: ix + lx,
            y: iy + ly,
            items: [
              { label: 'Open', action: () => engine.openVfsNode(node.path) },
              { label: 'Get Info', action: () => engine.openApp('getinfo', { path: node.path }) },
              { label: 'Duplicate', action: () => engine.duplicateNode(node.path) },
              { label: 'Make Alias', action: () => engine.makeAlias(node.path) },
              { label: 'Move to Trash', action: () => engine.moveToTrash(node.path) },
            ],
          };
        },
      });
    });
  } else if (f.viewMode === 'list') {
    ctx.fillStyle = '#e5e9f0';
    ctx.fillRect(areaX, bodyY, areaW, 18);
    ctx.fillStyle = '#1f2937';
    ctx.font = `bold 10px ${PANTHER_FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText('Name', areaX + 26, bodyY + 13);
    ctx.fillText('Size', areaX + areaW - 120, bodyY + 13);
    ctx.fillText('Kind', areaX + areaW - 64, bodyY + 13);

    items.forEach((node, idx) => {
      const ry = bodyY + 20 + idx * 20;
      if (ry + 18 > bodyY + bodyH) return;
      const sel = f.selectedPaths.includes(node.path);
      ctx.fillStyle = sel ? '#3276e3' : idx % 2 === 1 ? '#f4f7fc' : '#ffffff';
      ctx.fillRect(areaX + 1, ry, areaW - 2, 19);
      drawPantherIcon(ctx, node.icon, areaX + 6, ry + 2, 15);
      ctx.fillStyle = sel ? '#ffffff' : '#111827';
      ctx.font = `10.5px ${PANTHER_FONT}`;
      ctx.fillText(node.name.slice(0, 26), areaX + 26, ry + 13);
      ctx.fillText(node.kind === 'dir' ? '--' : `${Math.max(4, Math.round(node.size / 1024))} KB`, areaX + areaW - 120, ry + 13);
      ctx.fillText(node.kind === 'dir' ? 'Folder' : 'Document', areaX + areaW - 64, ry + 13);

      hitRegions.push({
        id: `${win.id}_list_${idx}`,
        x: areaX,
        y: ry,
        w: areaW,
        h: 19,
        cursor: 'pointer',
        onDown: () => {
          f.selectedPaths = [node.path];
        },
        onDblClick: () => engine.openVfsNode(node.path),
      });
    });
  } else {
    // Column view
    const colW = Math.floor(areaW / 2);
    items.forEach((node, idx) => {
      const ry = bodyY + 4 + idx * 20;
      if (ry + 18 > bodyY + bodyH) return;
      const sel = f.selectedPaths.includes(node.path);
      ctx.fillStyle = sel ? '#3276e3' : '#ffffff';
      ctx.fillRect(areaX + 1, ry, colW - 2, 19);
      drawPantherIcon(ctx, node.icon, areaX + 6, ry + 2, 15);
      ctx.fillStyle = sel ? '#ffffff' : '#111827';
      ctx.font = `10.5px ${PANTHER_FONT}`;
      ctx.textAlign = 'left';
      ctx.fillText(node.name.slice(0, 18), areaX + 26, ry + 13);
      if (node.kind === 'dir') ctx.fillText('▸', areaX + colW - 14, ry + 13);
      hitRegions.push({
        id: `${win.id}_col_${idx}`,
        x: areaX,
        y: ry,
        w: colW,
        h: 19,
        cursor: 'pointer',
        onDown: () => {
          f.selectedPaths = [node.path];
        },
        onDblClick: () => engine.openVfsNode(node.path),
      });
    });
    ctx.strokeStyle = '#cbd5e1';
    ctx.beginPath();
    ctx.moveTo(areaX + colW, bodyY);
    ctx.lineTo(areaX + colW, bodyY + bodyH);
    ctx.stroke();

    const selNode = f.selectedPaths[0] ? engine.vfs.nodes[f.selectedPaths[0]] : null;
    if (selNode) {
      drawPantherIcon(ctx, selNode.icon, areaX + colW + colW / 2 - 28, bodyY + 26, 56);
      ctx.fillStyle = '#111827';
      ctx.font = `bold 11px ${PANTHER_FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText(selNode.name, areaX + colW + colW / 2, bodyY + 100);
      ctx.font = `10px ${PANTHER_FONT}`;
      ctx.fillStyle = '#4b5563';
      ctx.fillText(`${selNode.kind.toUpperCase()} · ${selNode.permissions}`, areaX + colW + colW / 2, bodyY + 118);
    }
  }

  drawAquaScrollbar(ctx, cx + cw - 18, bodyY, bodyH, 0.55, app);

  if (f.showStatusBar) {
    ctx.fillStyle = '#1f2937';
    ctx.font = `10px ${PANTHER_FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(`${items.length} items, 14.22 GB available`, cx + cw / 2, cy + ch - 6);
  }
}

function renderSafariContent(
  ctx: CanvasRenderingContext2D,
  win: PantherWindow,
  engine: PantherEngine,
  hitRegions: PantherHitRegion[],
  cx: number,
  cy: number,
  cw: number,
  ch: number
): void {
  const s = win.safari!;
  const app = engine.prefs.appearance;
  const tab = s.tabs[s.activeTab] ?? s.tabs[0];

  // Top Safari Address & Google Search bar
  drawAquaGelButton(ctx, cx + 8, cy + 4, 24, 22, '<', {
    appearance: app,
    hitId: `${win.id}_saf_back`,
    hitRegions,
    onClick: () => {
      tab.url = s.snapBackUrl;
      s.urlInput = s.snapBackUrl;
    },
  });
  drawAquaGelButton(ctx, cx + 34, cy + 4, 24, 22, '↻', {
    appearance: app,
    hitId: `${win.id}_saf_rel`,
    hitRegions,
    onClick: () => {
      s.loadingProgress = 0.2;
    },
  });

  // URL box with Panther loading bar inside
  const urlX = cx + 66;
  const urlW = Math.max(150, cw - 208);
  roundRectPath(ctx, urlX, cy + 4, urlW, 22, 4);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.strokeStyle = '#7c8593';
  ctx.stroke();
  if (s.loadingProgress < 0.99) {
    ctx.fillStyle = 'rgba(59, 130, 246, 0.24)';
    ctx.fillRect(urlX + 1, cy + 5, (urlW - 2) * s.loadingProgress, 20);
  }
  ctx.fillStyle = '#111827';
  ctx.font = `11px ${PANTHER_FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText(s.urlInput.slice(0, 48), urlX + 8, cy + 18);

  // Orange SnapBack badge
  ctx.fillStyle = '#f97316';
  ctx.beginPath();
  ctx.arc(urlX + urlW - 12, cy + 15, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold 9px ${PANTHER_FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText('↩', urlX + urlW - 12, cy + 18);

  hitRegions.push({
    id: `${win.id}_saf_url`,
    x: urlX,
    y: cy + 4,
    w: urlW - 22,
    h: 22,
    cursor: 'text',
    onDown: () => {
      engine.activeTextField = 'safari_url';
    },
  });
  hitRegions.push({
    id: `${win.id}_saf_snap`,
    x: urlX + urlW - 20,
    y: cy + 4,
    w: 18,
    h: 22,
    cursor: 'pointer',
    onDown: () => {
      tab.url = s.snapBackUrl;
      s.urlInput = s.snapBackUrl;
    },
  });

  // Google quick button
  roundRectPath(ctx, cx + cw - 134, cy + 4, 124, 22, 11);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.strokeStyle = '#7c8593';
  ctx.stroke();
  ctx.fillStyle = '#4b5563';
  ctx.font = `10px ${PANTHER_FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText('🔍 Google', cx + cw - 124, cy + 18);
  hitRegions.push({
    id: `${win.id}_saf_goog`,
    x: cx + cw - 134,
    y: cy + 4,
    w: 124,
    h: 22,
    cursor: 'pointer',
    onDown: () => {
      tab.url = 'http://www.google.com/';
      s.urlInput = tab.url;
      s.loadingProgress = 0.2;
    },
  });

  // Bookmarks bar (2003 favorites)
  const bms = [
    { label: 'Apple', url: 'http://www.apple.com/' },
    { label: 'iTunes Store', url: 'http://www.apple.com/itunes/' },
    { label: 'Google', url: 'http://www.google.com/' },
    { label: 'MacRumors', url: 'http://www.macrumors.com/' },
    { label: 'Slashdot', url: 'http://slashdot.org/' },
    { label: 'Wikipedia', url: 'http://en.wikipedia.org/' },
  ];
  let bx = cx + 10;
  bms.forEach((bm, idx) => {
    const bw = bm.label.length * 6.2 + 10;
    ctx.fillStyle = tab.url === bm.url ? '#1d4ed8' : '#1f2937';
    ctx.font = `10.5px ${PANTHER_FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText(bm.label, bx, cy + 41);
    hitRegions.push({
      id: `${win.id}_saf_bm_${idx}`,
      x: bx - 2,
      y: cy + 28,
      w: bw,
      h: 18,
      cursor: 'pointer',
      onDown: () => {
        tab.url = bm.url;
        s.urlInput = bm.url;
        s.loadingProgress = 0.25;
      },
    });
    bx += bw + 6;
  });

  // Page canvas
  const pageY = cy + 50;
  const pageH = ch - 54;
  const page = resolveSafari2003Page(tab.url);
  tab.title = page.title;

  ctx.fillStyle = page.bg;
  ctx.fillRect(cx + 8, pageY, cw - 16, pageH);
  ctx.strokeStyle = '#9aa2ae';
  ctx.strokeRect(cx + 8, pageY, cw - 16, pageH);

  // Page header banner
  ctx.fillStyle = page.headerBg;
  ctx.fillRect(cx + 8, pageY, cw - 16, 40);
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold 15px ${PANTHER_FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText(page.headerTitle, cx + 20, pageY + 25);

  ctx.fillStyle = '#334155';
  ctx.font = `11px ${PANTHER_FONT}`;
  ctx.fillText(page.subtitle, cx + 20, pageY + 60);

  page.paragraphs.forEach((p, idx) => {
    const by = pageY + 78 + idx * 54;
    if (by + 44 > pageY + pageH) return;
    roundRectPath(ctx, cx + 20, by, cw - 48, 46, 5);
    ctx.fillStyle = '#f8fafc';
    ctx.fill();
    ctx.strokeStyle = '#cbd5e1';
    ctx.stroke();
    ctx.font = `10.5px ${PANTHER_FONT}`;
    ctx.fillStyle = '#1e293b';
    ctx.fillText(p.slice(0, 76), cx + 30, by + 20);
    if (p.length > 76) {
      ctx.fillStyle = '#475569';
      ctx.fillText(p.slice(76, 150), cx + 30, by + 36);
    }
  });

  page.links.forEach((lnk, idx) => {
    const ly = pageY + 196 + idx * 24;
    if (ly + 18 > pageY + pageH) return;
    ctx.fillStyle = '#1d4ed8';
    ctx.font = `bold 11px ${PANTHER_FONT}`;
    ctx.fillText(`→ ${lnk.label}`, cx + 24, ly);
    hitRegions.push({
      id: `${win.id}_saf_lnk_${idx}`,
      x: cx + 20,
      y: ly - 13,
      w: 240,
      h: 18,
      cursor: 'pointer',
      onDown: () => {
        tab.url = lnk.url;
        s.urlInput = lnk.url;
        s.loadingProgress = 0.2;
      },
    });
  });
}

function renderMailContent(
  ctx: CanvasRenderingContext2D,
  win: PantherWindow,
  engine: PantherEngine,
  hitRegions: PantherHitRegion[],
  cx: number,
  cy: number,
  cw: number,
  ch: number
): void {
  const m = win.mail!;
  const app = engine.prefs.appearance;
  drawAquaGelButton(ctx, cx + 10, cy + 6, 86, 22, 'Get Mail', {
    appearance: app,
    primary: true,
    hitId: `${win.id}_mail_get`,
    hitRegions,
    onClick: () => imacAudio.playAlert('Glass'),
  });
  drawAquaGelButton(ctx, cx + 104, cy + 6, 86, 22, m.composing ? 'Cancel' : 'Compose', {
    appearance: app,
    hitId: `${win.id}_mail_comp`,
    hitRegions,
    onClick: () => {
      m.composing = !m.composing;
    },
  });

  const listY = cy + 34;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(cx + 8, listY, cw - 16, 110);
  ctx.strokeStyle = '#cbd5e1';
  ctx.strokeRect(cx + 8, listY, cw - 16, 110);

  MAIL_MESSAGES.forEach((msg, idx) => {
    const ry = listY + 4 + idx * 26;
    const sel = m.selectedMsgId === msg.id;
    ctx.fillStyle = sel ? '#3276e3' : idx % 2 === 1 ? '#f4f7fc' : '#ffffff';
    ctx.fillRect(cx + 9, ry, cw - 18, 24);
    ctx.fillStyle = sel ? '#ffffff' : '#111827';
    ctx.font = `bold 10.5px ${PANTHER_FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText(`${msg.from} — ${msg.subject}`, cx + 16, ry + 15);
    ctx.font = `10px ${PANTHER_FONT}`;
    ctx.textAlign = 'right';
    ctx.fillText(msg.date, cx + cw - 16, ry + 15);
    hitRegions.push({
      id: `${win.id}_mail_${msg.id}`,
      x: cx + 9,
      y: ry,
      w: cw - 18,
      h: 24,
      cursor: 'pointer',
      onDown: () => {
        m.selectedMsgId = msg.id;
        m.composing = false;
      },
    });
  });

  const bodyY = listY + 118;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(cx + 8, bodyY, cw - 16, ch - 158);
  ctx.strokeRect(cx + 8, bodyY, cw - 16, ch - 158);

  const selMsg = MAIL_MESSAGES.find((x) => x.id === m.selectedMsgId) ?? MAIL_MESSAGES[0];
  ctx.textAlign = 'left';
  ctx.fillStyle = '#111827';
  ctx.font = `bold 11.5px ${PANTHER_FONT}`;
  ctx.fillText(m.composing ? `To: ${m.draftTo} | Subject: ${m.draftSubj}` : selMsg.subject, cx + 18, bodyY + 20);
  ctx.font = `11px ${PANTHER_FONT}`;
  ctx.fillStyle = '#334155';
  const lines = (m.composing ? m.draftBody : selMsg.body).split('\n');
  lines.forEach((ln, idx) => ctx.fillText(ln, cx + 18, bodyY + 42 + idx * 17));
}

function renderIChatContent(
  ctx: CanvasRenderingContext2D,
  win: PantherWindow,
  engine: PantherEngine,
  hitRegions: PantherHitRegion[],
  cx: number,
  cy: number,
  cw: number,
  ch: number
): void {
  const ic = win.ichat!;
  const buddies = ['taylor_indie', 'samchen03'];
  buddies.forEach((b, idx) => {
    const bx = cx + 10 + idx * 130;
    drawAquaGelButton(ctx, bx, cy + 6, 122, 22, `● ${b}`, {
      appearance: engine.prefs.appearance,
      primary: ic.activeBuddy === b,
      hitId: `${win.id}_ichat_${b}`,
      hitRegions,
      onClick: () => {
        ic.activeBuddy = b;
      },
    });
  });

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(cx + 10, cy + 34, cw - 20, ch - 78);
  ctx.strokeStyle = '#9aa2ae';
  ctx.strokeRect(cx + 10, cy + 34, cw - 20, ch - 78);

  const msgs = ic.logs[ic.activeBuddy] ?? [];
  msgs.forEach((m, idx) => {
    const isMe = m.from === 'You';
    const by = cy + 44 + idx * 38;
    if (by + 30 > cy + ch - 46) return;
    roundRectPath(ctx, isMe ? cx + cw - 270 : cx + 18, by, 240, 28, 12);
    ctx.fillStyle = isMe ? '#86efac' : '#dbeafe';
    ctx.fill();
    ctx.fillStyle = '#111827';
    ctx.font = `10.5px ${PANTHER_FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText(m.text.slice(0, 38), (isMe ? cx + cw - 260 : cx + 28), by + 18);
  });

  roundRectPath(ctx, cx + 10, cy + ch - 36, cw - 92, 26, 5);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#111827';
  ctx.font = `11px ${PANTHER_FONT}`;
  ctx.fillText(ic.draft || 'Type a message and press Return...', cx + 18, cy + ch - 19);

  drawAquaGelButton(ctx, cx + cw - 74, cy + ch - 36, 64, 26, 'Send', {
    appearance: engine.prefs.appearance,
    primary: true,
    hitId: `${win.id}_ichat_send`,
    hitRegions,
    onClick: () => {
      if (!ic.draft.trim()) ic.draft = 'Hey from Panther iChat AV!';
      ic.logs[ic.activeBuddy] = ic.logs[ic.activeBuddy] ?? [];
      ic.logs[ic.activeBuddy].push({ from: 'You', text: ic.draft, time: 'Now' });
      ic.draft = '';
      imacAudio.playIChat('send');
    },
  });
}

function renderITunesContent(
  ctx: CanvasRenderingContext2D,
  win: PantherWindow,
  engine: PantherEngine,
  hitRegions: PantherHitRegion[],
  cx: number,
  cy: number,
  cw: number,
  ch: number,
  nowSec: number
): void {
  const it = win.itunes!;
  const app = engine.prefs.appearance;

  drawAquaGelButton(ctx, cx + 10, cy + 6, 74, 24, it.playing ? '❚❚ Pause' : '▶ Play', {
    appearance: app,
    primary: it.playing,
    hitId: `${win.id}_it_play`,
    hitRegions,
    onClick: () => {
      it.playing = !it.playing;
      imacAudio.playItunesLoop(it.playing);
    },
  });
  drawAquaGelButton(ctx, cx + 90, cy + 6, 86, 24, it.showVisualizer ? 'Visualizer ON' : 'Visualizer', {
    appearance: app,
    primary: it.showVisualizer,
    hitId: `${win.id}_it_vis`,
    hitRegions,
    onClick: () => {
      it.showVisualizer = !it.showVisualizer;
    },
  });

  // Classic green iTunes LCD display
  roundRectPath(ctx, cx + 186, cy + 4, cw - 200, 32, 4);
  ctx.fillStyle = '#dce6c8';
  ctx.fill();
  ctx.strokeStyle = '#7b8770';
  ctx.stroke();

  const track = ITUNES_TRACKS[it.selectedTrackIdx] ?? ITUNES_TRACKS[0];
  ctx.fillStyle = '#1f2b16';
  ctx.font = `bold 11px ${PANTHER_FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText(`${track.title} — ${track.artist}`, cx + 186 + (cw - 200) / 2, cy + 17);
  ctx.font = `10px ${MONACO_FONT}`;
  const sec = Math.floor(it.elapsedSec) % 240;
  ctx.fillText(
    `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')} / ${track.time}  ${it.playing ? '▶ PLAYING' : '■ STOPPED'}`,
    cx + 186 + (cw - 200) / 2,
    cy + 30
  );

  // Playlists sidebar
  const bodyY = cy + 44;
  ctx.fillStyle = '#eef3f9';
  ctx.fillRect(cx + 8, bodyY, 120, ch - 52);
  ctx.strokeStyle = '#9aa2ae';
  ctx.strokeRect(cx + 8, bodyY, 120, ch - 52);
  (['Library', '2003 Favorites', 'Audio CD', 'Music Store'] as const).forEach((pl, i) => {
    const py = bodyY + 6 + i * 24;
    if (it.playlist === pl) {
      ctx.fillStyle = '#3276e3';
      ctx.fillRect(cx + 10, py, 116, 20);
    }
    ctx.fillStyle = it.playlist === pl ? '#ffffff' : '#111827';
    ctx.font = `10.5px ${PANTHER_FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText(pl, cx + 18, py + 14);
    hitRegions.push({
      id: `${win.id}_it_pl_${i}`,
      x: cx + 10,
      y: py,
      w: 116,
      h: 20,
      cursor: 'pointer',
      onDown: () => {
        it.playlist = pl;
      },
    });
  });

  const mainX = cx + 134;
  const mainW = cw - 144;
  if (it.showVisualizer) {
    ctx.fillStyle = '#070b14';
    ctx.fillRect(mainX, bodyY, mainW, ch - 52);
    for (let i = 0; i < 28; i++) {
      const barH = 24 + Math.abs(Math.sin(nowSec * 4.5 + i * 0.45)) * (ch - 95);
      ctx.fillStyle = `hsl(${(i * 14 + nowSec * 60) % 360}, 90%, 60%)`;
      ctx.fillRect(mainX + 12 + i * ((mainW - 24) / 28), bodyY + ch - 58 - barH, 10, barH);
    }
    return;
  }

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(mainX, bodyY, mainW, ch - 52);
  ctx.strokeRect(mainX, bodyY, mainW, ch - 52);
  ITUNES_TRACKS.forEach((tr, idx) => {
    const ry = bodyY + 6 + idx * 24;
    const sel = it.selectedTrackIdx === idx;
    ctx.fillStyle = sel ? '#3276e3' : idx % 2 === 1 ? '#f4f7fc' : '#ffffff';
    ctx.fillRect(mainX + 1, ry, mainW - 2, 22);
    ctx.fillStyle = sel ? '#ffffff' : '#111827';
    ctx.font = `10.5px ${PANTHER_FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText(`${idx + 1}. ${tr.title} — ${tr.artist}`, mainX + 10, ry + 15);
    ctx.textAlign = 'right';
    ctx.fillText(tr.time, mainX + mainW - 10, ry + 15);
    hitRegions.push({
      id: `${win.id}_it_tr_${idx}`,
      x: mainX,
      y: ry,
      w: mainW,
      h: 22,
      cursor: 'pointer',
      onDown: () => {
        it.selectedTrackIdx = idx;
      },
      onDblClick: () => {
        it.selectedTrackIdx = idx;
        it.playing = true;
        imacAudio.playItunesLoop(true);
      },
    });
  });
}

function renderIPhotoContent(
  ctx: CanvasRenderingContext2D,
  win: PantherWindow,
  engine: PantherEngine,
  hitRegions: PantherHitRegion[],
  cx: number,
  cy: number,
  cw: number,
  ch: number
): void {
  const ip = win.iphoto!;
  const photos = [
    { name: 'Ruby iMac Desk.jpg', colA: '#b31235', colB: '#1e293b' },
    { name: 'Yosemite Trip.jpg', colA: '#0284c7', colB: '#166534' },
    { name: 'Golden Gate Fog.jpg', colA: '#ea580c', colB: '#475569' },
  ];
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(cx + 8, cy + 8, cw - 16, ch - 44);
  photos.forEach((p, idx) => {
    const px = cx + 22 + idx * 155;
    const py = cy + 24;
    const g = ctx.createLinearGradient(px, py, px + 130, py + 95);
    g.addColorStop(0, p.colA);
    g.addColorStop(1, p.colB);
    ctx.fillStyle = g;
    ctx.fillRect(px, py, 130, 95);
    ctx.strokeStyle = ip.selectedIdx === idx ? '#2563eb' : '#94a3b8';
    ctx.lineWidth = ip.selectedIdx === idx ? 3 : 1;
    ctx.strokeRect(px, py, 130, 95);
    ctx.fillStyle = '#111827';
    ctx.font = `10.5px ${PANTHER_FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(p.name, px + 65, py + 114);
    hitRegions.push({
      id: `${win.id}_iph_${idx}`,
      x: px,
      y: py,
      w: 130,
      h: 120,
      cursor: 'pointer',
      onDown: () => {
        ip.selectedIdx = idx;
      },
    });
  });
  drawAquaGelButton(ctx, cx + 18, cy + ch - 30, 120, 22, 'Open in Preview', {
    appearance: engine.prefs.appearance,
    primary: true,
    hitId: `${win.id}_iph_prev`,
    hitRegions,
    onClick: () => engine.openApp('preview'),
  });
}

function renderIMovieContent(
  ctx: CanvasRenderingContext2D,
  win: PantherWindow,
  engine: PantherEngine,
  hitRegions: PantherHitRegion[],
  cx: number,
  cy: number,
  cw: number,
  ch: number
): void {
  const im = win.imovie!;
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(cx + 12, cy + 10, cw - 24, ch - 110);
  const g = ctx.createLinearGradient(cx + 12, cy + 10, cx + cw - 12, cy + ch - 100);
  g.addColorStop(0, '#9f1239');
  g.addColorStop(1, '#1e3a8a');
  ctx.fillStyle = g;
  ctx.fillRect(cx + 22, cy + 20, cw - 44, ch - 130);
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold 14px ${PANTHER_FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText(`iMovie 3 Timeline Preview (${Math.round(im.playhead * 100)}%)`, cx + cw / 2, cy + (ch - 100) / 2);

  // Scrubber & Clips
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(cx + 12, cy + ch - 88, cw - 24, 48);
  ctx.fillStyle = '#3b82f6';
  ctx.fillRect(cx + 16, cy + ch - 82, 130, 34);
  ctx.fillStyle = '#10b981';
  ctx.fillRect(cx + 152, cy + ch - 82, 140, 34);
  ctx.fillStyle = '#ef4444';
  ctx.fillRect(cx + 12 + im.playhead * (cw - 28), cy + ch - 90, 3, 52);

  drawAquaGelButton(ctx, cx + 14, cy + ch - 32, 95, 22, im.playing ? '❚❚ Stop' : '▶ Play Clip', {
    appearance: engine.prefs.appearance,
    primary: true,
    hitId: `${win.id}_imov_play`,
    hitRegions,
    onClick: () => {
      im.playing = !im.playing;
    },
  });
}

function renderICalContent(
  ctx: CanvasRenderingContext2D,
  win: PantherWindow,
  hitRegions: PantherHitRegion[],
  cx: number,
  cy: number,
  cw: number,
  ch: number
): void {
  const ic = win.ical!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(cx + 8, cy + 8, cw - 16, ch - 16);
  ctx.fillStyle = '#b91c1c';
  ctx.fillRect(cx + 8, cy + 8, cw - 16, 28);
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold 13px ${PANTHER_FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText(ic.monthName, cx + cw / 2, cy + 27);

  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const cellW = (cw - 24) / 7;
  const cellH = (ch - 68) / 5;
  days.forEach((d, i) => {
    ctx.fillStyle = '#475569';
    ctx.font = `bold 10px ${PANTHER_FONT}`;
    ctx.fillText(d, cx + 12 + i * cellW + cellW / 2, cy + 50);
  });

  for (let day = 1; day <= 31; day++) {
    const idx = day + 2;
    const col = idx % 7;
    const row = Math.floor(idx / 7);
    const dx = cx + 12 + col * cellW;
    const dy = cy + 56 + row * cellH;
    const sel = ic.selectedDay === day;
    ctx.fillStyle = sel ? '#dbeafe' : '#ffffff';
    ctx.fillRect(dx, dy, cellW - 2, cellH - 2);
    ctx.strokeStyle = '#cbd5e1';
    ctx.strokeRect(dx, dy, cellW - 2, cellH - 2);
    ctx.fillStyle = '#111827';
    ctx.font = `10px ${PANTHER_FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText(String(day), dx + 4, dy + 13);
    if (day === 24) {
      ctx.fillStyle = '#2563eb';
      ctx.font = `bold 8.5px ${PANTHER_FONT}`;
      ctx.fillText('Panther Ship!', dx + 4, dy + 26);
    }
    hitRegions.push({
      id: `${win.id}_cal_${day}`,
      x: dx,
      y: dy,
      w: cellW - 2,
      h: cellH - 2,
      cursor: 'pointer',
      onDown: () => {
        ic.selectedDay = day;
      },
    });
  }
}

function renderAddressBookContent(
  ctx: CanvasRenderingContext2D,
  win: PantherWindow,
  hitRegions: PantherHitRegion[],
  cx: number,
  cy: number,
  cw: number,
  ch: number
): void {
  const ab = win.addressbook!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(cx + 8, cy + 8, 175, ch - 16);
  ctx.strokeStyle = '#9aa2ae';
  ctx.strokeRect(cx + 8, cy + 8, 175, ch - 16);

  ADDRESS_CONTACTS.forEach((c, idx) => {
    const ry = cy + 12 + idx * 24;
    const sel = ab.selectedIdx === idx;
    ctx.fillStyle = sel ? '#3276e3' : '#ffffff';
    ctx.fillRect(cx + 10, ry, 171, 22);
    ctx.fillStyle = sel ? '#ffffff' : '#111827';
    ctx.font = `11px ${PANTHER_FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText(c.name, cx + 18, ry + 15);
    hitRegions.push({
      id: `${win.id}_ab_${idx}`,
      x: cx + 10,
      y: ry,
      w: 171,
      h: 22,
      cursor: 'pointer',
      onDown: () => {
        ab.selectedIdx = idx;
      },
    });
  });

  const c = ADDRESS_CONTACTS[ab.selectedIdx] ?? ADDRESS_CONTACTS[0];
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(cx + 190, cy + 8, cw - 198, ch - 16);
  ctx.strokeRect(cx + 190, cy + 8, cw - 198, ch - 16);
  ctx.fillStyle = '#111827';
  ctx.font = `bold 15px ${PANTHER_FONT}`;
  ctx.fillText(c.name, cx + 210, cy + 40);
  ctx.font = `11px ${PANTHER_FONT}`;
  ctx.fillStyle = '#334155';
  ctx.fillText(`Work: ${c.phone}`, cx + 210, cy + 68);
  ctx.fillText(`Email: ${c.email}`, cx + 210, cy + 90);
  ctx.fillText(`Note: ${c.note}`, cx + 210, cy + 112);
}

function renderPreviewContent(
  ctx: CanvasRenderingContext2D,
  win: PantherWindow,
  engine: PantherEngine,
  hitRegions: PantherHitRegion[],
  cx: number,
  cy: number,
  cw: number,
  ch: number
): void {
  const g = ctx.createLinearGradient(cx + 24, cy + 20, cx + cw - 24, cy + ch - 46);
  g.addColorStop(0, '#9f1239');
  g.addColorStop(0.5, '#db2777');
  g.addColorStop(1, '#1e293b');
  ctx.fillStyle = g;
  ctx.fillRect(cx + 24, cy + 20, cw - 48, ch - 68);
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold 14px ${PANTHER_FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText('Ruby iMac G3 Desk Photo (Preview)', cx + cw / 2, cy + ch / 2 - 12);
  ctx.font = `11px ${PANTHER_FONT}`;
  ctx.fillText(`Zoom: ${Math.round((win.preview?.zoom ?? 1) * 100)}%`, cx + cw / 2, cy + ch / 2 + 12);
  drawAquaGelButton(ctx, cx + 24, cy + ch - 36, 95, 22, 'Zoom In', {
    appearance: engine.prefs.appearance,
    hitId: `${win.id}_prev_zi`,
    hitRegions,
    onClick: () => {
      if (win.preview) win.preview.zoom = Math.min(2, win.preview.zoom + 0.25);
    },
  });
}

function renderQuickTimeContent(
  ctx: CanvasRenderingContext2D,
  win: PantherWindow,
  engine: PantherEngine,
  hitRegions: PantherHitRegion[],
  cx: number,
  cy: number,
  cw: number,
  ch: number,
  nowSec: number
): void {
  const qt = win.quicktime!;
  ctx.fillStyle = '#090d16';
  ctx.fillRect(cx + 12, cy + 10, cw - 24, ch - 52);
  ctx.fillStyle = '#38bdf8';
  ctx.beginPath();
  ctx.arc(cx + cw / 2 + Math.sin(nowSec * (qt.playing ? 3 : 0)) * 55, cy + (ch - 42) / 2, 26, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = `11px ${PANTHER_FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText(qt.clip, cx + cw / 2, cy + ch - 52);
  drawAquaGelButton(ctx, cx + 12, cy + ch - 34, 90, 24, qt.playing ? '❚❚ Pause' : '▶ Play', {
    appearance: engine.prefs.appearance,
    primary: true,
    hitId: `${win.id}_qt_play`,
    hitRegions,
    onClick: () => {
      qt.playing = !qt.playing;
    },
  });
}

function renderDvdPlayerContent(
  ctx: CanvasRenderingContext2D,
  win: PantherWindow,
  engine: PantherEngine,
  hitRegions: PantherHitRegion[],
  cx: number,
  cy: number,
  cw: number,
  ch: number,
  nowSec: number
): void {
  const dvd = win.dvdplayer!;
  ctx.fillStyle = '#09090b';
  ctx.fillRect(cx + 12, cy + 10, cw - 24, ch - 52);
  ctx.fillStyle = '#e11d48';
  ctx.font = `bold 15px ${PANTHER_FONT}`;
  ctx.textAlign = 'center';
  const msg = engine.opticalDisc === 'ilife_dvd' ? `iLife '03 DVD — Chapter ${dvd.chapter}` : 'Insert DVD in Slot-Loading Drive';
  ctx.fillText(msg, cx + cw / 2 + Math.sin(nowSec * (dvd.playing ? 2 : 0)) * 20, cy + (ch - 42) / 2);
  drawAquaGelButton(ctx, cx + 12, cy + ch - 34, 90, 24, dvd.playing ? '❚❚ Pause' : '▶ Play DVD', {
    appearance: engine.prefs.appearance,
    primary: true,
    hitId: `${win.id}_dvd_play`,
    hitRegions,
    onClick: () => {
      dvd.playing = !dvd.playing;
    },
  });
}

function renderTextEditContent(
  ctx: CanvasRenderingContext2D,
  win: PantherWindow,
  engine: PantherEngine,
  hitRegions: PantherHitRegion[],
  cx: number,
  cy: number,
  cw: number,
  ch: number
): void {
  const te = win.textedit!;
  drawAquaGelButton(ctx, cx + 10, cy + 6, 40, 22, 'B', {
    appearance: engine.prefs.appearance,
    primary: te.bold,
    hitId: `${win.id}_te_b`,
    hitRegions,
    onClick: () => {
      te.bold = !te.bold;
    },
  });
  drawAquaGelButton(ctx, cx + 56, cy + 6, 40, 22, 'I', {
    appearance: engine.prefs.appearance,
    primary: te.italic,
    hitId: `${win.id}_te_i`,
    hitRegions,
    onClick: () => {
      te.italic = !te.italic;
    },
  });
  drawAquaGelButton(ctx, cx + 104, cy + 6, 65, 22, 'Save', {
    appearance: engine.prefs.appearance,
    primary: true,
    hitId: `${win.id}_te_save`,
    hitRegions,
    onClick: () => {
      te.dirty = false;
    },
  });

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(cx + 8, cy + 34, cw - 16, ch - 42);
  ctx.strokeStyle = '#9aa2ae';
  ctx.strokeRect(cx + 8, cy + 34, cw - 16, ch - 42);
  ctx.fillStyle = '#111827';
  ctx.font = `${te.italic ? 'italic ' : ''}${te.bold ? 'bold ' : ''}${te.fontSize}px ${PANTHER_FONT}`;
  ctx.textAlign = 'left';
  te.text.split('\n').forEach((ln, i) => {
    if (cy + 54 + i * 18 < cy + ch - 12) ctx.fillText(ln, cx + 16, cy + 54 + i * 18);
  });
}

function renderStickiesContent(
  ctx: CanvasRenderingContext2D,
  win: PantherWindow,
  hitRegions: PantherHitRegion[],
  cx: number,
  cy: number,
  cw: number,
  ch: number
): void {
  const st = win.stickies!;
  const note = st.notes[st.activeIdx] ?? st.notes[0];
  ctx.fillStyle = note.color;
  ctx.fillRect(cx + 8, cy + 8, cw - 16, ch - 40);
  ctx.fillStyle = '#111827';
  ctx.font = `11.5px ${PANTHER_FONT}`;
  ctx.textAlign = 'left';
  note.text.split('\n').forEach((ln, i) => ctx.fillText(ln, cx + 18, cy + 32 + i * 18));
  drawAquaGelButton(ctx, cx + 10, cy + ch - 28, 95, 20, 'Next Sticky', {
    appearance: 'blue',
    hitId: `${win.id}_stk_next`,
    hitRegions,
    onClick: () => {
      st.activeIdx = (st.activeIdx + 1) % st.notes.length;
    },
  });
}

function renderCalculatorContent(
  ctx: CanvasRenderingContext2D,
  win: PantherWindow,
  hitRegions: PantherHitRegion[],
  cx: number,
  cy: number,
  cw: number,
  ch: number
): void {
  const calc = win.calculator!;
  roundRectPath(ctx, cx + 12, cy + 10, cw - 24, 38, 6);
  ctx.fillStyle = '#eef6e6';
  ctx.fill();
  ctx.strokeStyle = '#9aa2ae';
  ctx.stroke();
  ctx.fillStyle = '#111827';
  ctx.font = `bold 20px ${MONACO_FONT}`;
  ctx.textAlign = 'right';
  ctx.fillText(calc.display.slice(0, 12), cx + cw - 22, cy + 36);

  const keys = ['C', '±', '%', '÷', '7', '8', '9', '×', '4', '5', '6', '−', '1', '2', '3', '+', '0', '.', '='];
  const bw = (cw - 36) / 4;
  const bh = (ch - 72) / 5;
  keys.forEach((k, idx) => {
    const col = idx < 16 ? idx % 4 : idx === 16 ? 0 : idx === 17 ? 2 : 3;
    const row = Math.floor(idx / 4);
    const w = idx === 16 ? bw * 2 + 4 : bw;
    const bx = cx + 12 + col * (bw + 4);
    const by = cy + 56 + row * (bh + 4);
    drawAquaGelButton(ctx, bx, by, w, bh, k, {
      appearance: 'blue',
      primary: ['÷', '×', '−', '+', '='].includes(k),
      hitId: `${win.id}_calc_${idx}`,
      hitRegions,
      onClick: () => {
        if (k === 'C') {
          calc.display = '0';
          calc.acc = null;
          calc.op = null;
        } else if (k === '±') {
          calc.display = String(-parseFloat(calc.display));
        } else if (['÷', '×', '−', '+'].includes(k)) {
          calc.acc = parseFloat(calc.display);
          calc.op = k;
          calc.resetNext = true;
        } else if (k === '=' && calc.acc !== null && calc.op) {
          const b = parseFloat(calc.display);
          const r =
            calc.op === '+'
              ? calc.acc + b
              : calc.op === '−'
              ? calc.acc - b
              : calc.op === '×'
              ? calc.acc * b
              : b === 0
              ? 0
              : calc.acc / b;
          calc.display = String(Number(r.toFixed(6)));
          calc.acc = null;
          calc.op = null;
          calc.resetNext = true;
        } else if ('0123456789.'.includes(k)) {
          calc.display = calc.resetNext || calc.display === '0' ? (k === '.' ? '0.' : k) : calc.display + k;
          calc.resetNext = false;
        }
      },
    });
  });
}

function renderFontBookContent(
  ctx: CanvasRenderingContext2D,
  win: PantherWindow,
  hitRegions: PantherHitRegion[],
  cx: number,
  cy: number,
  cw: number,
  ch: number
): void {
  const fb = win.fontbook!;
  const fonts = ['Lucida Grande', 'Helvetica Neue', 'Geneva', 'Monaco', 'Courier New', 'Georgia', 'Times New Roman'];
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(cx + 8, cy + 8, 140, ch - 16);
  ctx.strokeStyle = '#9aa2ae';
  ctx.strokeRect(cx + 8, cy + 8, 140, ch - 16);
  fonts.forEach((f, idx) => {
    const ry = cy + 12 + idx * 22;
    const sel = fb.selectedFont === f;
    ctx.fillStyle = sel ? '#3276e3' : '#ffffff';
    ctx.fillRect(cx + 10, ry, 136, 20);
    ctx.fillStyle = sel ? '#ffffff' : '#111827';
    ctx.font = `11px ${PANTHER_FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText(f, cx + 16, ry + 14);
    hitRegions.push({
      id: `${win.id}_fb_${idx}`,
      x: cx + 10,
      y: ry,
      w: 136,
      h: 20,
      cursor: 'pointer',
      onDown: () => {
        fb.selectedFont = f;
      },
    });
  });

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(cx + 156, cy + 8, cw - 164, ch - 16);
  ctx.strokeRect(cx + 156, cy + 8, cw - 164, ch - 16);
  ctx.fillStyle = '#111827';
  ctx.font = `20px "${fb.selectedFont}", sans-serif`;
  ctx.fillText(fb.selectedFont, cx + 174, cy + 44);
  ctx.font = `14px "${fb.selectedFont}", sans-serif`;
  ctx.fillText('AaBbCcDdEeFfGg 0123456789', cx + 174, cy + 84);
  ctx.fillText('The quick brown fox jumps over the lazy dog.', cx + 174, cy + 114);
}

function renderChessContent(
  ctx: CanvasRenderingContext2D,
  win: PantherWindow,
  engine: PantherEngine,
  hitRegions: PantherHitRegion[],
  cx: number,
  cy: number,
  cw: number,
  ch: number
): void {
  const chess = win.chess!;
  const sq = Math.min((cw - 24) / 8, (ch - 52) / 8);
  const bx = cx + (cw - sq * 8) / 2;
  const by = cy + 10;
  const glyphs: Record<string, string> = {
    wK: '♔', wQ: '♕', wR: '♖', wB: '♗', wN: '♘', wP: '♙',
    bK: '♚', bQ: '♛', bR: '♜', bB: '♝', bN: '♞', bP: '♟',
  };

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const sx = bx + c * sq;
      const sy = by + r * sq;
      const isSel = chess.selected && chess.selected[0] === r && chess.selected[1] === c;
      ctx.fillStyle = isSel ? '#fde047' : (r + c) % 2 === 0 ? '#f3e5d0' : '#9c7149';
      ctx.fillRect(sx, sy, sq, sq);
      const p = chess.board[r][c];
      if (p) {
        ctx.fillStyle = p.startsWith('w') ? '#ffffff' : '#111827';
        ctx.font = `${Math.round(sq * 0.72)}px serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(glyphs[p] ?? p, sx + sq / 2, sy + sq / 2 + 1);
      }
      hitRegions.push({
        id: `${win.id}_ch_${r}_${c}`,
        x: sx,
        y: sy,
        w: sq,
        h: sq,
        cursor: 'pointer',
        onDown: () => {
          if (chess.turn !== 'w') return;
          if (!chess.selected) {
            if (chess.board[r][c].startsWith('w')) chess.selected = [r, c];
          } else {
            const [sr, sc] = chess.selected;
            if (sr === r && sc === c) {
              chess.selected = null;
            } else {
              const res = makeChessMoveWithAi(chess.board, sr, sc, r, c);
              if (res) {
                chess.board = res.board;
                chess.moves++;
                chess.selected = null;
                chess.status = res.status;
                engine.dirty = true;
              } else if (chess.board[r][c].startsWith('w')) {
                chess.selected = [r, c];
              }
            }
          }
        },
      });
    }
  }
  ctx.fillStyle = '#1f2937';
  ctx.font = `11px ${PANTHER_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(`${chess.status} (Moves: ${chess.moves})`, cx + cw / 2, cy + ch - 10);
}

function renderTerminalContent(
  ctx: CanvasRenderingContext2D,
  win: PantherWindow,
  engine: PantherEngine,
  cx: number,
  cy: number,
  cw: number,
  ch: number
): void {
  const term = win.terminal!;
  ctx.fillStyle = 'rgba(255,255,255,0.94)';
  ctx.fillRect(cx + 4, cy + 4, cw - 8, ch - 8);
  ctx.fillStyle = '#111827';
  ctx.font = `11px ${MONACO_FONT}`;
  ctx.textAlign = 'left';

  const maxLines = Math.max(4, Math.floor((ch - 26) / 14));
  const tail = term.lines.slice(-(maxLines - 1));
  tail.forEach((ln, idx) => {
    ctx.fillText(ln.slice(0, 74), cx + 10, cy + 18 + idx * 14);
  });
  const promptY = cy + 18 + tail.length * 14;
  const prompt = `iMac-G3:${term.cwd.split('/').pop() || '/'} ${engine.activeAccount}$ ${term.input}`;
  ctx.fillText(prompt, cx + 10, promptY);
  if (engine.caretBlink) {
    const pw = ctx.measureText(prompt).width;
    ctx.fillRect(cx + 12 + pw, promptY - 10, 6, 12);
  }
}

function renderSherlockContent(
  ctx: CanvasRenderingContext2D,
  win: PantherWindow,
  hitRegions: PantherHitRegion[],
  cx: number,
  cy: number,
  cw: number,
  ch: number
): void {
  const sh = win.sherlock!;
  const chans = ['Internet', 'Pictures', 'Stocks', 'Movies', 'Dictionary'] as const;
  chans.forEach((c, idx) => {
    drawAquaGelButton(ctx, cx + 10 + idx * 92, cy + 8, 86, 24, c, {
      appearance: 'blue',
      primary: sh.channel === c,
      hitId: `${win.id}_sh_${c}`,
      hitRegions,
      onClick: () => {
        sh.channel = c;
      },
    });
  });
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(cx + 10, cy + 40, cw - 20, ch - 48);
  ctx.strokeStyle = '#9aa2ae';
  ctx.strokeRect(cx + 10, cy + 40, cw - 20, ch - 48);
  ctx.fillStyle = '#111827';
  ctx.font = `bold 12px ${PANTHER_FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText(`Sherlock 3 — ${sh.channel} Channel`, cx + 22, cy + 62);
  ctx.font = `11px ${PANTHER_FONT}`;
  ctx.fillStyle = '#334155';
  const info: Record<string, string[]> = {
    Internet: ['1. Apple - iMac G3 Slot Loading (400 MHz PowerPC G3)', '2. Mac OS X 10.3 Panther Reviews & Tips', '3. MacRumors Buyer Guide (October 2003)'],
    Pictures: ['Showing 2003 web stock thumbnails for "iMac G3 Ruby"...'],
    Stocks: ['AAPL  $22.84 (+3.2%)   ·   IBM  $89.40 (+0.6%)'],
    Movies: ['Now Playing in Cupertino: Finding Nemo · Pirates of the Caribbean'],
    Dictionary: ['panther (n.): A dark-coated leopard, or Apple Mac OS X 10.3 (Oct 2003).'],
  };
  (info[sh.channel] ?? []).forEach((line, i) => ctx.fillText(line, cx + 22, cy + 90 + i * 22));
}

function renderActivityMonitorContent(
  ctx: CanvasRenderingContext2D,
  engine: PantherEngine,
  cx: number,
  cy: number,
  cw: number,
  ch: number
): void {
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(cx + 8, cy + 8, cw - 16, ch - 16);
  ctx.fillStyle = '#111827';
  ctx.font = `bold 12px ${PANTHER_FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText('PowerPC G3 (400 MHz) · 256 MB RAM · Process & CPU Monitor', cx + 18, cy + 28);

  const gx = cx + 18;
  const gy = cy + 40;
  const gw = cw - 36;
  const gh = 80;
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(gx, gy, gw, gh);
  const hist = engine.cpuLoadHistory;
  hist.forEach((v, idx) => {
    const bw = gw / hist.length;
    const bh = (v / 100) * gh;
    ctx.fillStyle = '#22c55e';
    ctx.fillRect(gx + idx * bw + 1, gy + gh - bh, Math.max(2, bw - 3), bh);
  });

  const procs = [
    'kernel_task    root    3.4% CPU   42.1 MB',
    'WindowServer   windowserver  6.8% CPU   28.4 MB',
    'Finder         ' + engine.activeAccount + '    1.2% CPU   19.6 MB',
    'Dock           ' + engine.activeAccount + '    0.6% CPU    9.4 MB',
  ];
  ctx.font = `10.5px ${MONACO_FONT}`;
  ctx.fillStyle = '#1e293b';
  procs.forEach((p, idx) => ctx.fillText(p, cx + 18, cy + 144 + idx * 18));
}

function renderDiskUtilityContent(
  ctx: CanvasRenderingContext2D,
  win: PantherWindow,
  engine: PantherEngine,
  hitRegions: PantherHitRegion[],
  cx: number,
  cy: number,
  cw: number,
  ch: number,
  nowSec: number
): void {
  const du = win.diskutility!;
  drawAquaGelButton(ctx, cx + 18, cy + 14, 150, 24, 'Verify Disk Permissions', {
    appearance: engine.prefs.appearance,
    primary: true,
    hitId: `${win.id}_du_ver`,
    hitRegions,
    onClick: () => {
      du.statusLines = [
        'Verifying permissions for "Macintosh HD"...',
        'Permissions differ on ./Applications/Utilities: repaired.',
        'Permissions verification complete.',
      ];
    },
  });
  drawAquaProgressBar(ctx, cx + 18, cy + 50, cw - 36, 14, du.progress, engine.prefs.appearance, nowSec);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(cx + 18, cy + 74, cw - 36, ch - 88);
  ctx.strokeStyle = '#9aa2ae';
  ctx.strokeRect(cx + 18, cy + 74, cw - 36, ch - 88);
  ctx.fillStyle = '#111827';
  ctx.font = `10.5px ${MONACO_FONT}`;
  ctx.textAlign = 'left';
  du.statusLines.forEach((ln, idx) => ctx.fillText(ln, cx + 26, cy + 94 + idx * 18));
}

function renderSystemProfilerContent(
  ctx: CanvasRenderingContext2D,
  engine: PantherEngine,
  cx: number,
  cy: number,
  cw: number,
  ch: number
): void {
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(cx + 8, cy + 8, cw - 16, ch - 16);
  ctx.strokeStyle = '#9aa2ae';
  ctx.strokeRect(cx + 8, cy + 8, cw - 16, ch - 16);
  const rows = [
    ['Machine Name:', 'iMac G3 (Slot Loading)'],
    ['Machine Model:', 'PowerMac2,2 (Ruby / 2000)'],
    ['CPU Type:', 'PowerPC 750 (G3) @ 400 MHz'],
    ['L2 Cache:', '512 KB (at 160 MHz)'],
    ['Memory:', '256 MB SDRAM (PC100)'],
    ['Graphics:', 'ATI Rage 128 Pro (8 MB AGP 2x)'],
    ['Optical Drive:', 'Matshita Slot-Loading DVD-ROM'],
    ['Hard Drive:', '20 GB Ultra ATA/66 (14.22 GB free)'],
    ['FireWire:', '2x FireWire 400 (External HD attached)'],
    ['USB:', '2x USB 1.1 (Apple Pro Keyboard & Mouse)'],
    ['AirPort / Bluetooth:', 'None installed (Accurate 2000 model)'],
    ['OS Version:', `Mac OS X 10.3.9 Panther (7W98)`],
  ];
  ctx.font = `bold 11px ${PANTHER_FONT}`;
  ctx.textAlign = 'left';
  rows.forEach(([k, v], idx) => {
    const ry = cy + 28 + idx * 22;
    if (ry > cy + ch - 12) return;
    ctx.fillStyle = '#475569';
    ctx.fillText(k, cx + 20, ry);
    ctx.fillStyle = '#111827';
    ctx.fillText(v, cx + 165, ry);
  });
}

function renderClassicContent(
  ctx: CanvasRenderingContext2D,
  win: PantherWindow,
  engine: PantherEngine,
  hitRegions: PantherHitRegion[],
  cx: number,
  cy: number,
  cw: number,
  ch: number,
  nowSec: number
): void {
  const cl = win.classic!;
  drawPantherIcon(ctx, 'classic', cx + 22, cy + 22, 48);
  ctx.fillStyle = '#111827';
  ctx.font = `bold 13px ${PANTHER_FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText(cl.started ? 'Classic (Mac OS 9.2.2) is running' : 'Classic is starting up...', cx + 82, cy + 44);
  drawAquaProgressBar(ctx, cx + 22, cy + 84, cw - 44, 16, cl.progress, engine.prefs.appearance, nowSec);
  if (cl.started) {
    drawAquaGelButton(ctx, cx + 22, cy + 118, 175, 24, 'Switch Full Screen to OS 9', {
      appearance: engine.prefs.appearance,
      primary: true,
      hitId: `${win.id}_cl_full`,
      hitRegions,
      onClick: () => {
        engine.prefs.startupOs = 'os9';
        engine.bootPhase = 'macos9';
      },
    });
  }
}

function renderIconGalleryContent(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  cw: number,
  ch: number
): void {
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(cx + 8, cy + 8, cw - 16, ch - 16);
  ctx.fillStyle = '#111827';
  ctx.font = `bold 12px ${PANTHER_FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText('Procedural Aqua Icon Gallery (128x128 & 32x32)', cx + 18, cy + 26);

  // Top sample 128px hero icon + 32px companion grid
  drawPantherIcon(ctx, 'finder', cx + 18, cy + 36, 72);
  drawPantherIcon(ctx, 'safari', cx + 100, cy + 36, 72);
  drawPantherIcon(ctx, 'itunes', cx + 182, cy + 36, 72);
  drawPantherIcon(ctx, 'sysprefs', cx + 264, cy + 36, 72);
  drawPantherIcon(ctx, 'ichat', cx + 346, cy + 36, 72);
  drawPantherIcon(ctx, 'mail', cx + 428, cy + 36, 72);

  const cols = Math.max(4, Math.floor((cw - 32) / 52));
  ALL_PANTHER_ICONS.slice(0, cols * 4).forEach((icon, idx) => {
    const ix = cx + 18 + (idx % cols) * 52;
    const iy = cy + 124 + Math.floor(idx / cols) * 52;
    if (iy + 44 > cy + ch - 10) return;
    drawPantherIcon(ctx, icon, ix + 8, iy, 32);
    ctx.fillStyle = '#475569';
    ctx.font = `8.5px ${PANTHER_FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(icon.slice(0, 9), ix + 24, iy + 42);
  });
}

function renderAboutMacContent(
  ctx: CanvasRenderingContext2D,
  engine: PantherEngine,
  hitRegions: PantherHitRegion[],
  cx: number,
  cy: number,
  cw: number,
  ch: number,
  winId: string
): void {
  ctx.fillStyle = '#111827';
  ctx.font = `bold 18px ${PANTHER_FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText('Mac OS X', cx + cw / 2, cy + 44);
  ctx.font = `11px ${PANTHER_FONT}`;
  ctx.fillStyle = '#475569';
  ctx.fillText('Version 10.3.9 (Panther)', cx + cw / 2, cy + 64);

  ctx.fillStyle = '#111827';
  ctx.font = `11.5px ${PANTHER_FONT}`;
  ctx.fillText('Processor: 400 MHz PowerPC G3', cx + cw / 2, cy + 102);
  ctx.fillText('Memory: 256 MB SDRAM', cx + cw / 2, cy + 122);
  ctx.fillText('Startup Disk: Macintosh HD', cx + cw / 2, cy + 142);

  drawAquaGelButton(ctx, cx + cw / 2 - 65, cy + ch - 70, 130, 22, 'Software Update...', {
    appearance: engine.prefs.appearance,
    hitId: `${winId}_ab_su`,
    hitRegions,
    onClick: () => engine.openApp('softwareupdate'),
  });
  drawAquaGelButton(ctx, cx + cw / 2 - 55, cy + ch - 40, 110, 22, 'More Info...', {
    appearance: engine.prefs.appearance,
    primary: true,
    hitId: `${winId}_ab_mi`,
    hitRegions,
    onClick: () => engine.openApp('systemprofiler'),
  });
}

function renderForceQuitContent(
  ctx: CanvasRenderingContext2D,
  engine: PantherEngine,
  hitRegions: PantherHitRegion[],
  cx: number,
  cy: number,
  cw: number,
  ch: number,
  winId: string
): void {
  ctx.fillStyle = '#111827';
  ctx.font = `11px ${PANTHER_FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText('Select an open application to force quit:', cx + 14, cy + 20);
  const targets = engine.windows.filter((w) => w.app !== 'forcequit');
  targets.slice(0, 6).forEach((t, idx) => {
    const ry = cy + 32 + idx * 24;
    drawPantherIcon(ctx, t.icon, cx + 16, ry + 2, 18);
    ctx.fillStyle = '#111827';
    ctx.fillText(t.title.slice(0, 22), cx + 40, ry + 15);
    drawAquaGelButton(ctx, cx + cw - 92, ry, 76, 20, 'Force Quit', {
      appearance: engine.prefs.appearance,
      primary: idx === 0,
      hitId: `${winId}_fq_${t.id}`,
      hitRegions,
      onClick: () => engine.closeWindow(t.id),
    });
  });
}

function renderGetInfoContent(
  ctx: CanvasRenderingContext2D,
  win: PantherWindow,
  engine: PantherEngine,
  hitRegions: PantherHitRegion[],
  cx: number,
  cy: number,
  cw: number,
  ch: number
): void {
  const gi = win.getinfo!;
  const node = engine.vfs.nodes[gi.targetPath];
  drawPantherIcon(ctx, node?.icon ?? 'folder', cx + 14, cy + 12, 36);
  ctx.fillStyle = '#111827';
  ctx.font = `bold 12px ${PANTHER_FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText(node?.name ?? 'Macintosh HD', cx + 58, cy + 28);
  ctx.font = `10.5px ${PANTHER_FONT}`;
  ctx.fillStyle = '#475569';
  ctx.fillText(`Kind: ${node?.kind === 'dir' ? 'Folder' : 'Document'}`, cx + 58, cy + 44);
  ctx.fillText(`Permissions: ${node?.permissions ?? 'drwxr-xr-x'}`, cx + 16, cy + 78);
  ctx.fillText(`Color Label:`, cx + 16, cy + 104);

  const labels: Array<{ id: 'none' | 'red' | 'orange' | 'yellow' | 'green' | 'blue' | 'purple' | 'gray'; hex: string }> = [
    { id: 'none', hex: '#ffffff' },
    { id: 'red', hex: '#ef4444' },
    { id: 'orange', hex: '#f97316' },
    { id: 'yellow', hex: '#eab308' },
    { id: 'green', hex: '#22c55e' },
    { id: 'blue', hex: '#3b82f6' },
    { id: 'purple', hex: '#a855f7' },
    { id: 'gray', hex: '#94a3b8' },
  ];
  labels.forEach((lb, idx) => {
    const bx = cx + 16 + idx * 26;
    ctx.fillStyle = lb.hex;
    ctx.beginPath();
    ctx.arc(bx + 8, cy + 124, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = node?.label === lb.id ? '#111827' : '#cbd5e1';
    ctx.stroke();
    hitRegions.push({
      id: `${win.id}_gi_lbl_${lb.id}`,
      x: bx,
      y: cy + 114,
      w: 20,
      h: 20,
      cursor: 'pointer',
      onDown: () => {
        if (node) engine.setLabel(node.path, lb.id);
      },
    });
  });

  if (cy + ch > cy + 200) {
    ctx.fillStyle = '#334155';
    ctx.fillText(`Path: ${gi.targetPath}`, cx + 16, cy + 162);
  }
}

function renderInstallerContent(
  ctx: CanvasRenderingContext2D,
  win: PantherWindow,
  engine: PantherEngine,
  hitRegions: PantherHitRegion[],
  cx: number,
  cy: number,
  cw: number,
  ch: number,
  nowSec: number
): void {
  const inst = win.installer!;
  drawPantherIcon(ctx, 'installer', cx + 22, cy + 22, 48);
  ctx.fillStyle = '#111827';
  ctx.font = `bold 13px ${PANTHER_FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText(inst.pkgName, cx + 82, cy + 40);
  ctx.font = `11px ${PANTHER_FONT}`;
  ctx.fillStyle = '#475569';
  ctx.fillText(
    inst.step === 'welcome' ? 'Ready to install onto Macintosh HD.' : inst.step === 'installing' ? 'Writing files...' : 'The software was successfully installed.',
    cx + 82,
    cy + 62
  );
  drawAquaProgressBar(ctx, cx + 22, cy + 98, cw - 44, 16, inst.progress, engine.prefs.appearance, nowSec);
  drawAquaGelButton(ctx, cx + cw - 124, cy + ch - 38, 100, 24, inst.step === 'done' ? 'Close' : 'Install', {
    appearance: engine.prefs.appearance,
    primary: true,
    hitId: `${win.id}_inst_go`,
    hitRegions,
    onClick: () => {
      if (inst.step === 'welcome') inst.step = 'installing';
      else if (inst.step === 'done') engine.closeWindow(win.id);
    },
  });
}

function renderSoftwareUpdateContent(
  ctx: CanvasRenderingContext2D,
  win: PantherWindow,
  engine: PantherEngine,
  hitRegions: PantherHitRegion[],
  cx: number,
  cy: number,
  cw: number,
  ch: number,
  nowSec: number
): void {
  const su = win.softwareupdate!;
  ctx.fillStyle = '#111827';
  ctx.font = `bold 12px ${PANTHER_FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText(su.checking ? 'Checking for new software...' : 'Available Updates (October 2003):', cx + 18, cy + 28);
  drawAquaProgressBar(ctx, cx + 18, cy + 44, cw - 36, 14, su.progress, engine.prefs.appearance, nowSec);
  if (!su.checking) {
    ctx.font = `11px ${PANTHER_FONT}`;
    ctx.fillText('☑ Mac OS X 10.3.9 Combined Update (PowerPC) — 117 MB', cx + 18, cy + 88);
    ctx.fillText('☑ QuickTime 6.5 & iTunes 4.2 — 28.4 MB', cx + 18, cy + 112);
    drawAquaGelButton(ctx, cx + cw - 128, cy + ch - 38, 110, 24, 'Install 2 Items', {
      appearance: engine.prefs.appearance,
      primary: true,
      hitId: `${win.id}_su_inst`,
      hitRegions,
      onClick: () => engine.openApp('installer', { pkg: 'Mac OS X 10.3.9 Combined Update' }),
    });
  }
}

function renderNetworkUtilityContent(
  ctx: CanvasRenderingContext2D,
  win: PantherWindow,
  engine: PantherEngine,
  hitRegions: PantherHitRegion[],
  cx: number,
  cy: number,
  cw: number,
  ch: number
): void {
  const nu = win.networkutility!;
  (['Info', 'Ping', 'Lookup'] as const).forEach((tab, idx) => {
    drawAquaGelButton(ctx, cx + 14 + idx * 78, cy + 10, 72, 22, tab, {
      appearance: engine.prefs.appearance,
      primary: nu.tab === tab,
      hitId: `${win.id}_nu_${tab}`,
      hitRegions,
      onClick: () => {
        nu.tab = tab;
        if (tab === 'Ping') nu.output = ['PING www.apple.com (17.254.0.91): 56 data bytes', '64 bytes from 17.254.0.91: icmp_seq=0 ttl=52 time=24.1 ms'];
        if (tab === 'Lookup') nu.output = ['Name: www.apple.com', 'Address: 17.254.0.91'];
      },
    });
  });
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(cx + 14, cy + 42, cw - 28, ch - 56);
  ctx.strokeStyle = '#9aa2ae';
  ctx.strokeRect(cx + 14, cy + 42, cw - 28, ch - 56);
  ctx.fillStyle = '#111827';
  ctx.font = `10.5px ${MONACO_FONT}`;
  ctx.textAlign = 'left';
  nu.output.forEach((ln, idx) => ctx.fillText(ln, cx + 22, cy + 62 + idx * 18));
}

function renderKeychainContent(
  ctx: CanvasRenderingContext2D,
  win: PantherWindow,
  hitRegions: PantherHitRegion[],
  cx: number,
  cy: number,
  cw: number,
  ch: number
): void {
  const kc = win.keychain!;
  const items = ['login.keychain (Unlocked)', 'iChat AV (AIM: alex_g3)', 'mail.apple.com (IMAP)', 'afp://192.168.1.42'];
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(cx + 12, cy + 12, cw - 24, ch - 24);
  ctx.strokeStyle = '#9aa2ae';
  ctx.strokeRect(cx + 12, cy + 12, cw - 24, ch - 24);
  items.forEach((it, idx) => {
    const ry = cy + 18 + idx * 26;
    ctx.fillStyle = kc.selectedIdx === idx ? '#3276e3' : '#ffffff';
    ctx.fillRect(cx + 14, ry, cw - 28, 22);
    ctx.fillStyle = kc.selectedIdx === idx ? '#ffffff' : '#111827';
    ctx.font = `11px ${PANTHER_FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText(it, cx + 24, ry + 15);
    hitRegions.push({
      id: `${win.id}_kc_${idx}`,
      x: cx + 14,
      y: ry,
      w: cw - 28,
      h: 22,
      cursor: 'pointer',
      onDown: () => {
        kc.selectedIdx = idx;
      },
    });
  });
}

function renderConsoleContent(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  cw: number,
  ch: number
): void {
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(cx + 8, cy + 8, cw - 16, ch - 16);
  ctx.fillStyle = '#111827';
  ctx.font = `10px ${MONACO_FONT}`;
  ctx.textAlign = 'left';
  const logs = [
    'Oct 24 10:14:02 iMac-G3 mach_kernel: Darwin Kernel Version 7.9.0 (PowerPC G3)',
    'Oct 24 10:14:04 iMac-G3 SystemStarter: Starting Quartz Window Server',
    'Oct 24 10:14:06 iMac-G3 WindowServer[112]: Display ATI Rage 128 Pro initialized',
    'Oct 24 10:14:08 iMac-G3 loginwindow[140]: User alex logged in via Aqua',
  ];
  logs.forEach((ln, idx) => ctx.fillText(ln.slice(0, 74), cx + 16, cy + 28 + idx * 17));
}
