import { PANTHER_ALERT_SOUNDS, imacAudio } from '../audio/imacAudio';
import { PantherEngine } from './pantherEngine';
import { drawPantherIcon } from './pantherIcons';
import { drawAquaGelButton, PANTHER_FONT, roundRectPath } from './pantherRendererShared';
import { ImacColorId, IMAC_COLORS, PantherHitRegion, PantherWallpaperId, PantherWindow } from './pantherTypes';
import { PANTHER_ACCOUNTS } from './pantherVfs';

type PrefPaneId = NonNullable<PantherWindow['sysprefs']>['pane'];

const PREF_GROUPS: Array<{ title: string; items: Array<{ id: PrefPaneId; label: string; icon: Parameters<typeof drawPantherIcon>[1] }> }> = [
  {
    title: 'Personal',
    items: [
      { id: 'desktop', label: 'Desktop & Screen Saver', icon: 'preview' },
      { id: 'dock', label: 'Dock', icon: 'finder' },
      { id: 'expose', label: 'Exposé', icon: 'icongallery' },
      { id: 'international', label: 'International', icon: 'safari' },
      { id: 'login', label: 'Login Items', icon: 'keychain' },
      { id: 'security', label: 'Security', icon: 'keychain' },
    ],
  },
  {
    title: 'Hardware',
    items: [
      { id: 'displays', label: 'Displays', icon: 'systemprofiler' },
      { id: 'energy', label: 'Energy Saver', icon: 'sysprefs' },
      { id: 'keyboard', label: 'Keyboard & Mouse', icon: 'textedit' },
      { id: 'printfax', label: 'Print & Fax', icon: 'printcenter' },
      { id: 'sound', label: 'Sound', icon: 'itunes' },
    ],
  },
  {
    title: 'Internet & Network',
    items: [
      { id: 'network', label: 'Network', icon: 'network' },
      { id: 'quicktime', label: 'QuickTime', icon: 'quicktime' },
      { id: 'sharing', label: 'Sharing', icon: 'networkutility' },
    ],
  },
  {
    title: 'System',
    items: [
      { id: 'accounts', label: 'Accounts', icon: 'addressbook' },
      { id: 'classic', label: 'Classic', icon: 'classic' },
      { id: 'datetime', label: 'Date & Time', icon: 'ical' },
      { id: 'softwareupdate', label: 'Software Update', icon: 'softwareupdate' },
      { id: 'speech', label: 'Speech', icon: 'ichat' },
      { id: 'startupdisk', label: 'Startup Disk', icon: 'hd' },
      { id: 'universal', label: 'Universal Access', icon: 'sysprefs' },
    ],
  },
];

export function renderSystemPreferencesContent(
  ctx: CanvasRenderingContext2D,
  win: PantherWindow,
  engine: PantherEngine,
  hitRegions: PantherHitRegion[],
  cx: number,
  cy: number,
  cw: number,
  ch: number
): void {
  const sp = win.sysprefs!;
  const app = engine.prefs.appearance;

  // Top toolbar strip
  ctx.fillStyle = '#e6e9ef';
  ctx.fillRect(cx, cy, cw, 34);
  ctx.fillStyle = '#b4bbc6';
  ctx.fillRect(cx, cy + 33, cw, 1);

  drawAquaGelButton(ctx, cx + 10, cy + 6, 74, 22, 'Show All', {
    appearance: app,
    primary: sp.pane === 'all',
    hitId: `${win.id}_sp_all`,
    hitRegions,
    onClick: () => {
      sp.pane = 'all';
    },
  });

  // Top quick shortcuts
  const shortcuts: Array<{ id: PrefPaneId; label: string }> = [
    { id: 'desktop', label: 'Desktop' },
    { id: 'dock', label: 'Dock' },
    { id: 'displays', label: 'Displays' },
    { id: 'sound', label: 'Sound' },
    { id: 'accounts', label: 'Accounts' },
    { id: 'startupdisk', label: 'Startup Disk' },
  ];
  let sx = cx + 96;
  for (const sc of shortcuts) {
    const bw = sc.label.length * 6.5 + 16;
    if (sx + bw > cx + cw - 8) break;
    drawAquaGelButton(ctx, sx, cy + 6, bw, 22, sc.label, {
      appearance: app,
      primary: sp.pane === sc.id,
      hitId: `${win.id}_sp_sc_${sc.id}`,
      hitRegions,
      onClick: () => {
        sp.pane = sc.id;
      },
    });
    sx += bw + 6;
  }

  const bodyY = cy + 38;
  const bodyH = ch - 38;

  if (sp.pane === 'all') {
    let gy = bodyY + 6;
    for (const grp of PREF_GROUPS) {
      if (gy + 68 > bodyY + bodyH) break;
      ctx.fillStyle = '#dfe4ec';
      ctx.fillRect(cx + 8, gy, cw - 16, 17);
      ctx.fillStyle = '#252a33';
      ctx.font = `bold 10.5px ${PANTHER_FONT}`;
      ctx.textAlign = 'left';
      ctx.fillText(grp.title, cx + 14, gy + 12);

      let ix = cx + 16;
      const iy = gy + 22;
      for (const item of grp.items) {
        if (ix + 70 > cx + cw - 8) break;
        drawPantherIcon(ctx, item.icon, ix + 18, iy, 30);
        ctx.fillStyle = '#1e242c';
        ctx.font = `10px ${PANTHER_FONT}`;
        ctx.textAlign = 'center';
        ctx.fillText(item.label.slice(0, 14), ix + 33, iy + 41);
        hitRegions.push({
          id: `${win.id}_sp_item_${item.id}`,
          x: ix,
          y: iy,
          w: 66,
          h: 46,
          cursor: 'pointer',
          onDown: () => {
            sp.pane = item.id;
          },
        });
        ix += 76;
      }
      gy += 72;
    }
    return;
  }

  // Individual pane views
  ctx.textAlign = 'left';
  ctx.fillStyle = '#161b22';
  ctx.font = `bold 14px ${PANTHER_FONT}`;

  if (sp.pane === 'desktop') {
    ctx.fillText('Desktop & Screen Saver', cx + 18, bodyY + 24);
    ctx.font = `11px ${PANTHER_FONT}`;
    ctx.fillStyle = '#374151';
    ctx.fillText('Desktop Picture:', cx + 18, bodyY + 48);

    const walls: Array<{ id: PantherWallpaperId; label: string; col: string }> = [
      { id: 'aqua_blue', label: 'Aqua Blue', col: '#1f64b8' },
      { id: 'aqua_graphite', label: 'Aqua Graphite', col: '#4a5568' },
      { id: 'panther_waves', label: 'Panther Waves', col: '#1a365d' },
      { id: 'ruby_silk', label: 'Ruby Silk', col: '#9b1232' },
      { id: 'zen_garden', label: 'Zen Garden', col: '#3d5a45' },
      { id: 'solid_slate', label: 'Solid Slate', col: '#334155' },
    ];
    walls.forEach((wItem, idx) => {
      const bx = cx + 18 + (idx % 3) * 168;
      const by = bodyY + 58 + Math.floor(idx / 3) * 52;
      ctx.fillStyle = wItem.col;
      roundRectPath(ctx, bx, by, 44, 34, 4);
      ctx.fill();
      ctx.strokeStyle = engine.prefs.wallpaper === wItem.id ? '#2563eb' : '#94a3b8';
      ctx.lineWidth = engine.prefs.wallpaper === wItem.id ? 2.5 : 1;
      ctx.stroke();
      ctx.fillStyle = '#1f2937';
      ctx.font = `11px ${PANTHER_FONT}`;
      ctx.fillText(wItem.label, bx + 52, by + 21);
      hitRegions.push({
        id: `${win.id}_wall_${wItem.id}`,
        x: bx,
        y: by,
        w: 158,
        h: 36,
        cursor: 'pointer',
        onDown: () => {
          engine.prefs.wallpaper = wItem.id;
          engine.savePrefs();
        },
      });
    });

    ctx.fillStyle = '#374151';
    ctx.font = `11px ${PANTHER_FONT}`;
    ctx.fillText('Aqua Appearance Theme:', cx + 18, bodyY + 182);
    drawAquaGelButton(ctx, cx + 170, bodyY + 166, 90, 22, 'Blue', {
      appearance: app,
      primary: app === 'blue',
      hitId: `${win.id}_app_blue`,
      hitRegions,
      onClick: () => {
        engine.prefs.appearance = 'blue';
        engine.savePrefs();
      },
    });
    drawAquaGelButton(ctx, cx + 268, bodyY + 166, 90, 22, 'Graphite', {
      appearance: app,
      primary: app === 'graphite',
      hitId: `${win.id}_app_graph`,
      hitRegions,
      onClick: () => {
        engine.prefs.appearance = 'graphite';
        engine.savePrefs();
      },
    });

    ctx.fillStyle = '#374151';
    ctx.fillText('Screen Saver Module:', cx + 18, bodyY + 216);
    const savers: Array<{ id: 'flurry' | 'arabesque' | 'computer_name'; label: string }> = [
      { id: 'flurry', label: 'Flurry' },
      { id: 'arabesque', label: 'Arabesque' },
      { id: 'computer_name', label: 'Computer Name' },
    ];
    savers.forEach((sv, idx) => {
      drawAquaGelButton(ctx, cx + 150 + idx * 108, bodyY + 200, 100, 22, sv.label, {
        appearance: app,
        primary: engine.prefs.screensaver === sv.id,
        hitId: `${win.id}_ss_${sv.id}`,
        hitRegions,
        onClick: () => {
          engine.prefs.screensaver = sv.id;
          engine.savePrefs();
        },
      });
    });

    drawAquaGelButton(ctx, cx + 18, bodyY + 240, 145, 24, 'Test Screen Saver', {
      appearance: app,
      primary: true,
      hitId: `${win.id}_ss_test`,
      hitRegions,
      onClick: () => {
        engine.screensaverActive = true;
      },
    });

    ctx.fillStyle = '#374151';
    ctx.fillText('iMac G3 Shell Color:', cx + 180, bodyY + 256);
    IMAC_COLORS.forEach((col, i) => {
      const bx = cx + 300 + i * 36;
      const by = bodyY + 242;
      ctx.fillStyle = col.cssHex;
      ctx.beginPath();
      ctx.arc(bx + 10, by + 10, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = engine.prefs.imacColor === col.id ? '#111827' : '#94a3b8';
      ctx.lineWidth = engine.prefs.imacColor === col.id ? 2.5 : 1;
      ctx.stroke();
      hitRegions.push({
        id: `${win.id}_col_${col.id}`,
        x: bx,
        y: by,
        w: 22,
        h: 22,
        cursor: 'pointer',
        onDown: () => {
          engine.setImacColor(col.id as ImacColorId);
        },
      });
    });
    return;
  }

  if (sp.pane === 'dock') {
    ctx.fillText('Dock Preferences', cx + 18, bodyY + 24);
    ctx.font = `11px ${PANTHER_FONT}`;
    ctx.fillStyle = '#374151';
    ctx.fillText(`Dock Size: ${engine.prefs.dockSize} px`, cx + 18, bodyY + 54);
    drawAquaGelButton(ctx, cx + 150, bodyY + 38, 60, 22, 'Smaller', {
      appearance: app,
      hitId: `${win.id}_dock_sm`,
      hitRegions,
      onClick: () => {
        engine.prefs.dockSize = Math.max(28, engine.prefs.dockSize - 4);
        engine.savePrefs();
      },
    });
    drawAquaGelButton(ctx, cx + 218, bodyY + 38, 60, 22, 'Larger', {
      appearance: app,
      hitId: `${win.id}_dock_lg`,
      hitRegions,
      onClick: () => {
        engine.prefs.dockSize = Math.min(54, engine.prefs.dockSize + 4);
        engine.savePrefs();
      },
    });

    ctx.fillText('Position on Screen:', cx + 18, bodyY + 92);
    (['bottom', 'left', 'right'] as const).forEach((pos, idx) => {
      drawAquaGelButton(ctx, cx + 150 + idx * 82, bodyY + 76, 74, 22, pos[0].toUpperCase() + pos.slice(1), {
        appearance: app,
        primary: engine.prefs.dockPosition === pos,
        hitId: `${win.id}_dockpos_${pos}`,
        hitRegions,
        onClick: () => engine.setDockPosition(pos),
      });
    });

    ctx.fillText('Minimize Using:', cx + 18, bodyY + 130);
    (['genie', 'scale'] as const).forEach((eff, idx) => {
      drawAquaGelButton(ctx, cx + 150 + idx * 108, bodyY + 114, 100, 22, eff === 'genie' ? 'Genie Effect' : 'Scale Effect', {
        appearance: app,
        primary: engine.prefs.minimizeEffect === eff,
        hitId: `${win.id}_dockeff_${eff}`,
        hitRegions,
        onClick: () => {
          engine.prefs.minimizeEffect = eff;
          engine.savePrefs();
        },
      });
    });

    drawAquaGelButton(ctx, cx + 18, bodyY + 156, 175, 22, `Magnification: ${engine.prefs.dockMagnification ? 'ON' : 'OFF'}`, {
      appearance: app,
      primary: engine.prefs.dockMagnification,
      hitId: `${win.id}_dockmag`,
      hitRegions,
      onClick: () => {
        engine.prefs.dockMagnification = !engine.prefs.dockMagnification;
        engine.savePrefs();
      },
    });
    drawAquaGelButton(ctx, cx + 205, bodyY + 156, 175, 22, `Auto-Hide Dock: ${engine.prefs.dockAutoHide ? 'ON' : 'OFF'}`, {
      appearance: app,
      primary: engine.prefs.dockAutoHide,
      hitId: `${win.id}_dockhide`,
      hitRegions,
      onClick: () => {
        engine.prefs.dockAutoHide = !engine.prefs.dockAutoHide;
        engine.savePrefs();
      },
    });
    return;
  }

  if (sp.pane === 'displays') {
    ctx.fillText('Displays — Built-in 15" Color CRT', cx + 18, bodyY + 24);
    ctx.font = `11px ${PANTHER_FONT}`;
    ctx.fillStyle = '#374151';
    ctx.fillText('Resolutions (Refresh Rate: 75–117 Hz):', cx + 18, bodyY + 52);
    (['640x480', '800x600', '1024x768'] as const).forEach((res, idx) => {
      drawAquaGelButton(ctx, cx + 18, bodyY + 66 + idx * 30, 150, 24, `${res} · Millions`, {
        appearance: app,
        primary: engine.prefs.resolution === res,
        hitId: `${win.id}_res_${res}`,
        hitRegions,
        onClick: () => engine.setResolution(res),
      });
    });
    ctx.fillText(`CRT Brightness: ${Math.round(engine.prefs.crtBrightness * 100)}%`, cx + 210, bodyY + 78);
    drawAquaGelButton(ctx, cx + 210, bodyY + 88, 60, 22, 'Dimmer', {
      appearance: app,
      hitId: `${win.id}_bri_dn`,
      hitRegions,
      onClick: () => {
        engine.prefs.crtBrightness = Math.max(0.65, Number((engine.prefs.crtBrightness - 0.1).toFixed(2)));
        engine.savePrefs();
      },
    });
    drawAquaGelButton(ctx, cx + 278, bodyY + 88, 65, 22, 'Brighter', {
      appearance: app,
      hitId: `${win.id}_bri_up`,
      hitRegions,
      onClick: () => {
        engine.prefs.crtBrightness = Math.min(1.35, Number((engine.prefs.crtBrightness + 0.1).toFixed(2)));
        engine.savePrefs();
      },
    });
    return;
  }

  if (sp.pane === 'sound') {
    ctx.fillText('Sound Effects & Output', cx + 18, bodyY + 24);
    ctx.font = `11px ${PANTHER_FONT}`;
    ctx.fillStyle = '#374151';
    ctx.fillText(`Alert Volume: ${engine.prefs.alertVolume}% (Built-in Harman Kardon Odyssey Speakers)`, cx + 18, bodyY + 48);

    PANTHER_ALERT_SOUNDS.forEach((snd, idx) => {
      const col = Math.floor(idx / 7);
      const row = idx % 7;
      const bx = cx + 18 + col * 190;
      const by = bodyY + 62 + row * 27;
      drawAquaGelButton(ctx, bx, by, 175, 22, snd, {
        appearance: app,
        primary: engine.prefs.alertSound === snd,
        hitId: `${win.id}_snd_${snd}`,
        hitRegions,
        onClick: () => {
          engine.prefs.alertSound = snd;
          imacAudio.setAlertSound(snd);
          imacAudio.playAlert(snd);
          engine.savePrefs();
        },
      });
    });
    return;
  }

  if (sp.pane === 'accounts') {
    ctx.fillText('Accounts (Fast User Switching Enabled)', cx + 18, bodyY + 24);
    (['alex', 'taylor'] as const).forEach((accId, idx) => {
      const acc = PANTHER_ACCOUNTS[accId];
      const by = bodyY + 44 + idx * 72;
      roundRectPath(ctx, cx + 18, by, cw - 36, 62, 6);
      ctx.fillStyle = engine.activeAccount === accId ? '#e0ecff' : '#ffffff';
      ctx.fill();
      ctx.strokeStyle = '#9aa5b6';
      ctx.stroke();

      ctx.fillStyle = '#111827';
      ctx.font = `bold 12px ${PANTHER_FONT}`;
      ctx.fillText(`${acc.fullName} (${acc.shortName})`, cx + 32, by + 24);
      ctx.font = `10.5px ${PANTHER_FONT}`;
      ctx.fillStyle = '#4b5563';
      ctx.fillText(`${acc.isAdmin ? 'Admin' : 'Standard User'} · Password Hint: ${acc.passwordHint}`, cx + 32, by + 44);

      if (engine.activeAccount !== accId) {
        drawAquaGelButton(ctx, cx + cw - 150, by + 18, 114, 24, 'Switch User...', {
          appearance: app,
          primary: true,
          hitId: `${win.id}_sw_${accId}`,
          hitRegions,
          onClick: () => engine.fastSwitchUser(accId),
        });
      }
    });
    return;
  }

  if (sp.pane === 'startupdisk') {
    ctx.fillText('Startup Disk', cx + 18, bodyY + 24);
    ctx.font = `11px ${PANTHER_FONT}`;
    ctx.fillStyle = '#374151';
    ctx.fillText('Select the system you want to use to start up your computer:', cx + 18, bodyY + 48);

    const systems: Array<{ id: 'osx' | 'os9'; title: string; sub: string }> = [
      { id: 'osx', title: 'Mac OS X, 10.3.9', sub: 'on Macintosh HD (/System/Library/CoreServices)' },
      { id: 'os9', title: 'Mac OS 9.2.2', sub: 'on Macintosh HD (System Folder)' },
    ];
    systems.forEach((sys, i) => {
      const bx = cx + 18 + i * 245;
      const by = bodyY + 66;
      roundRectPath(ctx, bx, by, 232, 92, 6);
      ctx.fillStyle = engine.prefs.startupOs === sys.id ? '#dceaff' : '#ffffff';
      ctx.fill();
      ctx.strokeStyle = engine.prefs.startupOs === sys.id ? '#2563eb' : '#94a3b8';
      ctx.lineWidth = engine.prefs.startupOs === sys.id ? 2 : 1;
      ctx.stroke();

      drawPantherIcon(ctx, sys.id === 'osx' ? 'hd' : 'classic', bx + 14, by + 16, 40);
      ctx.fillStyle = '#111827';
      ctx.font = `bold 11.5px ${PANTHER_FONT}`;
      ctx.fillText(sys.title, bx + 64, by + 32);
      ctx.font = `10px ${PANTHER_FONT}`;
      ctx.fillStyle = '#4b5563';
      ctx.fillText(sys.sub.slice(0, 26), bx + 64, by + 50);

      hitRegions.push({
        id: `${win.id}_bootos_${sys.id}`,
        x: bx,
        y: by,
        w: 232,
        h: 92,
        cursor: 'pointer',
        onDown: () => {
          engine.prefs.startupOs = sys.id;
          engine.savePrefs();
        },
      });
    });

    drawAquaGelButton(ctx, cx + 18, bodyY + 178, 130, 24, 'Restart Now...', {
      appearance: app,
      primary: true,
      hitId: `${win.id}_restart_now`,
      hitRegions,
      onClick: () => engine.restartComputer('normal'),
    });
    return;
  }

  if (sp.pane === 'keyboard') {
    ctx.fillText('Keyboard, Mouse & 400 MHz G3 Performance', cx + 18, bodyY + 24);
    ctx.font = `11px ${PANTHER_FONT}`;
    ctx.fillStyle = '#374151';
    ctx.fillText('Apple Pro Keyboard (Translucent) & Apple Pro Optical Mouse connected via USB.', cx + 18, bodyY + 50);
    ctx.fillText('Emulate 400 MHz PowerPC G3 drag latency vs Snappy Mode:', cx + 18, bodyY + 84);
    drawAquaGelButton(
      ctx,
      cx + 18,
      bodyY + 98,
      240,
      24,
      engine.prefs.performanceMode ? 'Performance Mode: Snappy (Fast)' : 'Performance Mode: Authentic 400MHz G3',
      {
        appearance: app,
        primary: true,
        hitId: `${win.id}_perf_mode`,
        hitRegions,
        onClick: () => {
          engine.prefs.performanceMode = !engine.prefs.performanceMode;
          engine.savePrefs();
        },
      }
    );
    return;
  }

  if (sp.pane === 'classic') {
    ctx.fillText('Classic Environment (Mac OS 9.2.2)', cx + 18, bodyY + 24);
    ctx.font = `11px ${PANTHER_FONT}`;
    ctx.fillStyle = '#374151';
    ctx.fillText('Classic lets you run legacy Mac OS 9 applications inside Mac OS X Panther.', cx + 18, bodyY + 52);
    drawAquaGelButton(ctx, cx + 18, bodyY + 74, 150, 24, 'Start Classic Now', {
      appearance: app,
      primary: true,
      hitId: `${win.id}_start_classic`,
      hitRegions,
      onClick: () => engine.openApp('classic'),
    });
    return;
  }

  // Remaining authentic Panther panes
  const descriptions: Record<string, string[]> = {
    expose: ['Active Screen Corners & Keyboard Shortcuts:', 'F9: All Windows   ·   F10: Application Windows   ·   F11: Desktop'],
    international: ['Preferred Languages: English, Français, Deutsch, 日本語', 'Date/Time Format: United States (Oct 24, 2003)'],
    login: ['Automatic Login Items: iTunes Helper, iChatAgent'],
    security: [
      `FileVault Home Folder Encryption: ${engine.prefs.fileVaultEnabled ? 'ON (AES-128)' : 'OFF'}`,
      'Require password to wake from sleep: Disabled',
    ],
    energy: ['Computer Sleep: 15 mins · Display Sleep: 10 mins · Put hard disk to sleep when possible: Yes'],
    printfax: ['Configured Printers: Epson Stylus Photo 820 (USB)'],
    network: ['Built-in Ethernet (en0): Connected via DHCP — IP 192.168.1.42', 'Internal Apple V.90 56K Modem: Ready (Note: No AirPort card installed)'],
    quicktime: ['QuickTime 6.5 — Instant-On Streaming enabled · Audio Out: Built-in Sound'],
    sharing: ['Computer Name: iMac G3 Ruby', 'Services: Personal File Sharing (afp://192.168.1.42)'],
    speech: ['Speech Recognition: Apple Speakable Items (Off)', 'Text-to-Speech Voice: Victoria'],
    datetime: ['Network Time Server: time.apple.com', 'Show date and time in menu bar: Checked'],
    softwareupdate: ['Check for updates automatically: Weekly (Mac OS X 10.3.9 + Security Updates)'],
    universal: ['Seeing: Zoom (Cmd+Opt+8) · Hearing: Flash Screen on Alert · Mouse Keys: Off'],
  };

  ctx.fillText(sp.pane.toUpperCase(), cx + 18, bodyY + 26);
  ctx.font = `11px ${PANTHER_FONT}`;
  ctx.fillStyle = '#334155';
  const lines = descriptions[sp.pane] ?? ['Mac OS X 10.3 Panther Preference Pane configured.'];
  lines.forEach((ln, idx) => {
    ctx.fillText(ln, cx + 18, bodyY + 56 + idx * 22);
  });
  if (sp.pane === 'security') {
    drawAquaGelButton(ctx, cx + 18, bodyY + 110, 175, 24, engine.prefs.fileVaultEnabled ? 'Turn Off FileVault...' : 'Turn On FileVault...', {
      appearance: app,
      primary: true,
      hitId: `${win.id}_fv_toggle`,
      hitRegions,
      onClick: () => {
        engine.prefs.fileVaultEnabled = !engine.prefs.fileVaultEnabled;
        engine.savePrefs();
      },
    });
  }
}
