import {
  VfsState,
  canonicalPath,
  createDirectory,
  deleteNode,
  formatFloppyDisk,
  getBaseName,
  getNode,
  listChildren,
  resolvePath,
  toDos83Name,
  writeFile,
} from './vfs';

export interface DosCommandResult {
  outputLines: string[];
  nextCwd: string;
  nextVfs: VfsState;
  clearScreen?: boolean;
  exitShell?: boolean;
  launchApp?: string;
  openFile?: string;
  editFile?: string;
}

function padRight(s: string, len: number): string {
  return s.length >= len ? s.slice(0, len) : s + ' '.repeat(len - s.length);
}

function padLeft(s: string, len: number): string {
  return s.length >= len ? s : ' '.repeat(len - s.length) + s;
}

function formatDosColumn(name: string): string {
  const dos83 = toDos83Name(name);
  const dotIdx = dos83.lastIndexOf('.');
  if (dotIdx <= 0) {
    return padRight(dos83, 12);
  }
  const base = dos83.slice(0, dotIdx);
  const ext = dos83.slice(dotIdx + 1);
  return `${padRight(base, 8)} ${padRight(ext, 3)}`;
}

export function executeDosCommand(
  rawLine: string,
  cwd: string,
  vfs: VfsState
): DosCommandResult {
  const trimmed = rawLine.trim();
  if (!trimmed) {
    return { outputLines: [], nextCwd: cwd, nextVfs: vfs };
  }

  // Handle drive switch e.g. "A:", "C:", or "D:"
  if (/^[a-zA-Z]:$/.test(trimmed)) {
    const driveRoot = `${trimmed.toUpperCase()}\\`;
    if (getNode(vfs, driveRoot)) {
      return { outputLines: [], nextCwd: driveRoot, nextVfs: vfs };
    }
    return {
      outputLines: ['Invalid drive specification'],
      nextCwd: cwd,
      nextVfs: vfs,
    };
  }

  // Output redirection: ECHO text > file or >> file
  const appendMatch = trimmed.match(/^(.+?)\s*>>\s*(.+)$/);
  const overwriteMatch = !appendMatch ? trimmed.match(/^(.+?)\s*>\s*(.+)$/) : null;
  if (appendMatch || overwriteMatch) {
    const isAppend = Boolean(appendMatch);
    const match = appendMatch || overwriteMatch!;
    const leftCmd = match[1].trim();
    const targetFileArg = match[2].trim().replace(/^["']|["']$/g, '');
    const leftResult = executeDosCommand(leftCmd, cwd, vfs);
    const textToWrite = leftResult.outputLines.join('\r\n') + '\r\n';
    const targetPath = resolvePath(cwd, targetFileArg);
    try {
      const existing = getNode(leftResult.nextVfs, targetPath);
      const nextContent =
        isAppend && existing?.type === 'file' ? existing.content + textToWrite : textToWrite;
      const nextVfs = writeFile(leftResult.nextVfs, targetPath, nextContent);
      return {
        outputLines: [],
        nextCwd: leftResult.nextCwd,
        nextVfs,
      };
    } catch {
      return {
        outputLines: ['File creation error'],
        nextCwd: cwd,
        nextVfs: vfs,
      };
    }
  }

  const firstSpace = trimmed.search(/\s/);
  const cmd = (firstSpace === -1 ? trimmed : trimmed.slice(0, firstSpace)).toUpperCase();
  const rest = firstSpace === -1 ? '' : trimmed.slice(firstSpace + 1).trim();

  if (cmd === 'CD..' || cmd === 'CD\\') {
    const arg = cmd === 'CD..' ? '..' : '\\';
    return executeDosCommand(`CD ${arg}`, cwd, vfs);
  }

  switch (cmd) {
    case 'CLS':
      return { outputLines: [], nextCwd: cwd, nextVfs: vfs, clearScreen: true };

    case 'EXIT':
      return { outputLines: [], nextCwd: cwd, nextVfs: vfs, exitShell: true };

    case 'VER':
      return {
        outputLines: ['', 'Windows 95. [Version 4.00.950]', ''],
        nextCwd: cwd,
        nextVfs: vfs,
      };

    case 'VOL': {
      const drive = canonicalPath(cwd).slice(0, 2);
      const label = drive === 'A:' ? 'DOOM_SW_19' : drive === 'D:' ? 'WIN95_CD' : 'GOLDSTAR_95';
      return {
        outputLines: [
          ` Volume in drive ${drive[0]} is ${label}`,
          ' Volume Serial Number is 1995-0486',
        ],
        nextCwd: cwd,
        nextVfs: vfs,
      };
    }

    case 'DATE':
      return {
        outputLines: ['Current date is Mon 11-27-1995'],
        nextCwd: cwd,
        nextVfs: vfs,
      };

    case 'TIME': {
      const now = new Date();
      const hh = String(now.getHours()).padStart(2, '0');
      const mm = String(now.getMinutes()).padStart(2, '0');
      const ss = String(now.getSeconds()).padStart(2, '0');
      return {
        outputLines: [`Current time is ${hh}:${mm}:${ss}.42`],
        nextCwd: cwd,
        nextVfs: vfs,
      };
    }

    case 'MEM':
      return {
        outputLines: [
          '',
          'Memory Type        Total       Used       Free',
          '----------------  --------   --------   --------',
          'Conventional          640K        54K       586K',
          'Upper                  96K        38K        58K',
          'Extended (XMS)      7,168K     2,432K     4,736K',
          '----------------  --------   --------   --------',
          'Total memory        8,192K     2,524K     5,668K',
          '',
          'Largest executable program size       586K (600,064 bytes)',
          'MS-DOS is resident in the high memory area.',
        ],
        nextCwd: cwd,
        nextVfs: vfs,
      };

    case 'CHKDSK':
    case 'SCANDISK': {
      const drive = (rest && /^[a-zA-Z]:/.test(rest) ? rest[0] : canonicalPath(cwd)[0]).toUpperCase();
      const fileCount = Object.values(vfs.nodes).filter(
        (n) => n.type === 'file' && n.path.startsWith(`${drive}:\\`)
      ).length;
      const dirCount = Object.values(vfs.nodes).filter(
        (n) => n.type === 'dir' && n.path.startsWith(`${drive}:\\`)
      ).length;
      return {
        outputLines: [
          `Microsoft ScanDisk / CHKDSK for Drive ${drive}:`,
          `  Checking FAT & directory entries (${dirCount} dirs, ${fileCount} files)...`,
          '  Checking file system structure...',
          '  Surface scan: 0 bad sectors found.',
          '  850,395,136 bytes total disk space',
          '  791,412,736 bytes available on disk',
          '  ScanDisk did not find any errors on this drive.',
        ],
        nextCwd: cwd,
        nextVfs: vfs,
      };
    }

    case 'FORMAT': {
      const target = rest.toUpperCase();
      if (target.startsWith('A:')) {
        const nextVfs = formatFloppyDisk(vfs);
        return {
          outputLines: [
            'Checking existing disk format.',
            'Formatting 1.44M',
            'Format complete.',
            '    1,457,664 bytes total disk space',
            '    1,457,664 bytes available on disk',
            'Volume Serial Number is 1995-A001',
          ],
          nextCwd: cwd,
          nextVfs,
        };
      }
      if (target.startsWith('C:') || target.startsWith('D:')) {
        return {
          outputLines: ['Format not supported on active system/CD-ROM drive in Windows 95 GUI mode.'],
          nextCwd: cwd,
          nextVfs: vfs,
        };
      }
      return {
        outputLines: ['Required parameter missing - specify FORMAT A:'],
        nextCwd: cwd,
        nextVfs: vfs,
      };
    }

    case 'EDIT': {
      if (!rest) {
        return {
          outputLines: ['Syntax: EDIT <filename>'],
          nextCwd: cwd,
          nextVfs: vfs,
        };
      }
      const targetPath = resolvePath(cwd, rest);
      return {
        outputLines: [`Opening ${targetPath} in MS-DOS Editor...`],
        nextCwd: cwd,
        nextVfs: vfs,
        editFile: targetPath,
      };
    }

    case 'HELP':
      return {
        outputLines: [
          'MS-DOS 7.0 Command Reference:',
          '  DIR / CD / MD / RD        Directory navigation & creation.',
          '  TYPE / EDIT <file>        View or edit text files (AUTOEXEC.BAT, CONFIG.SYS).',
          '  ECHO <text> [> file]      Display messages or redirect output.',
          '  COPY / DEL / REN          File operations.',
          '  FORMAT A:                 Format 3.5" 1.44MB floppy in Drive A:.',
          '  SCANDISK / CHKDSK / MEM   Check disk surface or memory status.',
          '  TREE / VER / VOL / CLS    Tree view, version, volume label, clear screen.',
          '  START <app>               Launch PAINT, NOTEPAD, WORDPAD, SOL, CALC, etc.',
          '  EXIT                      Close MS-DOS Prompt.',
        ],
        nextCwd: cwd,
        nextVfs: vfs,
      };

    case 'ECHO':
      return {
        outputLines: [rest || 'ECHO is on'],
        nextCwd: cwd,
        nextVfs: vfs,
      };

    case 'DIR': {
      const targetPath = rest ? resolvePath(cwd, rest) : canonicalPath(cwd);
      const targetNode = getNode(vfs, targetPath);
      if (!targetNode || targetNode.type !== 'dir') {
        return {
          outputLines: ['File not found'],
          nextCwd: cwd,
          nextVfs: vfs,
        };
      }
      const children = listChildren(vfs, targetPath);
      const drive = targetPath[0];
      const vol = drive === 'A' ? 'DOOM_SW_19' : drive === 'D' ? 'WIN95_CD' : 'GOLDSTAR_95';
      const lines: string[] = [
        ` Volume in drive ${drive} is ${vol}`,
        ` Directory of ${targetPath}`,
        '',
      ];

      if (targetPath.length > 3) {
        lines.push('.              <DIR>         11-27-95  7:43a .');
        lines.push('..             <DIR>         11-27-95  7:43a ..');
      }

      let fileCount = 0;
      let dirCount = 0;
      let totalBytes = 0;

      for (const child of children) {
        if (child.type === 'dir') {
          dirCount++;
          lines.push(`${formatDosColumn(child.name)}   <DIR>         11-27-95  7:43a ${child.name}`);
        } else {
          fileCount++;
          totalBytes += child.size;
          const sizeStr = padLeft(child.size.toLocaleString('en-US'), 12);
          lines.push(`${formatDosColumn(child.name)}  ${sizeStr} 11-27-95  7:43a ${child.name}`);
        }
      }

      lines.push(`        ${padLeft(String(fileCount), 2)} file(s)    ${padLeft(totalBytes.toLocaleString('en-US'), 12)} bytes`);
      lines.push(`        ${padLeft(String(dirCount), 2)} dir(s)     791,412,736 bytes free`);
      return { outputLines: lines, nextCwd: cwd, nextVfs: vfs };
    }

    case 'CD':
    case 'CHDIR': {
      if (!rest) {
        return { outputLines: [canonicalPath(cwd)], nextCwd: cwd, nextVfs: vfs };
      }
      const target = resolvePath(cwd, rest);
      const node = getNode(vfs, target);
      if (!node || node.type !== 'dir') {
        return { outputLines: ['Invalid directory'], nextCwd: cwd, nextVfs: vfs };
      }
      return { outputLines: [], nextCwd: target, nextVfs: vfs };
    }

    case 'MD':
    case 'MKDIR': {
      if (!rest) {
        return { outputLines: ['Required parameter missing'], nextCwd: cwd, nextVfs: vfs };
      }
      const target = resolvePath(cwd, rest);
      try {
        const nextVfs = createDirectory(vfs, target);
        return { outputLines: [], nextCwd: cwd, nextVfs };
      } catch {
        return {
          outputLines: ['Unable to create directory'],
          nextCwd: cwd,
          nextVfs: vfs,
        };
      }
    }

    case 'RD':
    case 'RMDIR': {
      if (!rest) {
        return { outputLines: ['Required parameter missing'], nextCwd: cwd, nextVfs: vfs };
      }
      const target = resolvePath(cwd, rest);
      const node = getNode(vfs, target);
      if (!node || node.type !== 'dir') {
        return { outputLines: ['Invalid directory'], nextCwd: cwd, nextVfs: vfs };
      }
      if (listChildren(vfs, target).length > 0) {
        return {
          outputLines: ['Invalid path, not directory,', 'or directory not empty'],
          nextCwd: cwd,
          nextVfs: vfs,
        };
      }
      return {
        outputLines: [],
        nextCwd: cwd,
        nextVfs: deleteNode(vfs, target, false),
      };
    }

    case 'TYPE': {
      if (!rest) {
        return { outputLines: ['Required parameter missing'], nextCwd: cwd, nextVfs: vfs };
      }
      const target = resolvePath(cwd, rest);
      const node = getNode(vfs, target);
      if (!node || node.type !== 'file') {
        return { outputLines: ['File not found - ' + rest], nextCwd: cwd, nextVfs: vfs };
      }
      if (node.ext === 'BMP' || node.ext === 'EXE' || node.ext === 'SYS' || node.ext === 'VXD') {
        return {
          outputLines: [`[Binary ${node.ext} file: ${node.name} (${node.size} bytes)]`],
          nextCwd: cwd,
          nextVfs: vfs,
        };
      }
      const lines = node.content.replace(/\r\n/g, '\n').split('\n');
      return { outputLines: lines, nextCwd: cwd, nextVfs: vfs };
    }

    case 'DEL':
    case 'ERASE': {
      if (!rest) {
        return { outputLines: ['Required parameter missing'], nextCwd: cwd, nextVfs: vfs };
      }
      const target = resolvePath(cwd, rest);
      const node = getNode(vfs, target);
      if (!node || node.type !== 'file') {
        return { outputLines: ['File not found'], nextCwd: cwd, nextVfs: vfs };
      }
      return {
        outputLines: [],
        nextCwd: cwd,
        nextVfs: deleteNode(vfs, target, false),
      };
    }

    case 'COPY': {
      const parts = rest.split(/\s+/).filter(Boolean);
      if (parts.length < 2) {
        return { outputLines: ['Required parameter missing'], nextCwd: cwd, nextVfs: vfs };
      }
      const srcPath = resolvePath(cwd, parts[0]);
      const srcNode = getNode(vfs, srcPath);
      if (!srcNode || srcNode.type !== 'file') {
        return { outputLines: ['File not found - ' + parts[0]], nextCwd: cwd, nextVfs: vfs };
      }
      let dstPath = resolvePath(cwd, parts[1]);
      const dstNode = getNode(vfs, dstPath);
      if (dstNode?.type === 'dir') {
        dstPath = resolvePath(dstPath, srcNode.name);
      }
      try {
        const nextVfs = writeFile(vfs, dstPath, srcNode.content, srcNode.size);
        return {
          outputLines: ['        1 file(s) copied'],
          nextCwd: cwd,
          nextVfs,
        };
      } catch {
        return { outputLines: ['Unable to copy file'], nextCwd: cwd, nextVfs: vfs };
      }
    }

    case 'REN':
    case 'RENAME': {
      const parts = rest.split(/\s+/).filter(Boolean);
      if (parts.length < 2) {
        return { outputLines: ['Required parameter missing'], nextCwd: cwd, nextVfs: vfs };
      }
      const srcPath = resolvePath(cwd, parts[0]);
      const srcNode = getNode(vfs, srcPath);
      if (!srcNode || srcNode.type !== 'file') {
        return { outputLines: ['File not found'], nextCwd: cwd, nextVfs: vfs };
      }
      const newName = getBaseName(parts[1]);
      const parent = srcNode.parentPath ?? cwd;
      const dstPath = resolvePath(parent, newName);
      let nextVfs = writeFile(vfs, dstPath, srcNode.content, srcNode.size);
      nextVfs = deleteNode(nextVfs, srcPath, false);
      return { outputLines: [], nextCwd: cwd, nextVfs };
    }

    case 'TREE': {
      const root = canonicalPath(cwd);
      const lines = [`Directory PATH listing for Volume GOLDSTAR_95`, root];
      const walk = (dir: string, prefix: string) => {
        const dirs = listChildren(vfs, dir).filter((c) => c.type === 'dir');
        dirs.forEach((d, idx) => {
          const isLast = idx === dirs.length - 1;
          lines.push(`${prefix}${isLast ? '└───' : '├───'}${d.name}`);
          walk(d.path, prefix + (isLast ? '    ' : '│   '));
        });
      };
      walk(root, '');
      return { outputLines: lines, nextCwd: cwd, nextVfs: vfs };
    }

    case 'START': {
      const target = rest.toUpperCase();
      if (target.includes('PAINT')) return { outputLines: [], nextCwd: cwd, nextVfs: vfs, launchApp: 'paint' };
      if (target.includes('WORDPAD')) return { outputLines: [], nextCwd: cwd, nextVfs: vfs, launchApp: 'wordpad' };
      if (target.includes('NOTEPAD')) return { outputLines: [], nextCwd: cwd, nextVfs: vfs, launchApp: 'notepad' };
      if (target.includes('SOL')) return { outputLines: [], nextCwd: cwd, nextVfs: vfs, launchApp: 'solitaire' };
      if (target.includes('FREECELL')) return { outputLines: [], nextCwd: cwd, nextVfs: vfs, launchApp: 'freecell' };
      if (target.includes('HEARTS')) return { outputLines: [], nextCwd: cwd, nextVfs: vfs, launchApp: 'hearts' };
      if (target.includes('MINE')) return { outputLines: [], nextCwd: cwd, nextVfs: vfs, launchApp: 'minesweeper' };
      if (target.includes('NETSCAPE') || target.includes('IEXPLORE')) return { outputLines: [], nextCwd: cwd, nextVfs: vfs, launchApp: 'netscape' };
      if (target.includes('CALC')) return { outputLines: [], nextCwd: cwd, nextVfs: vfs, launchApp: 'calculator' };
      if (target.includes('EXPLORER')) return { outputLines: [], nextCwd: cwd, nextVfs: vfs, launchApp: 'explorer' };
      if (target.includes('DEFRAG')) return { outputLines: [], nextCwd: cwd, nextVfs: vfs, launchApp: 'defrag' };
      if (target.includes('SCANDISK')) return { outputLines: [], nextCwd: cwd, nextVfs: vfs, launchApp: 'scandisk' };
      return {
        outputLines: [`Cannot find application '${rest}'.`],
        nextCwd: cwd,
        nextVfs: vfs,
      };
    }

    default: {
      const candidateExe = resolvePath(cwd, `${cmd}.EXE`);
      const winExe = resolvePath('C:\\WINDOWS', `${cmd}.EXE`);
      const node = getNode(vfs, candidateExe) || getNode(vfs, winExe);
      if (node && node.content.startsWith('APP:')) {
        const appId = node.content.slice(4);
        return {
          outputLines: [],
          nextCwd: cwd,
          nextVfs: vfs,
          launchApp: appId,
        };
      }
      return {
        outputLines: ['Bad command or file name'],
        nextCwd: cwd,
        nextVfs: vfs,
      };
    }
  }
}
