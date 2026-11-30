import { PantherAccountId, PantherVfsState } from './pantherTypes';
import {
  cleanUnixPath,
  listDir,
  resolveUnixPath,
  writePantherFile,
  createPantherFolder,
  movePantherToTrash,
} from './pantherVfs';

export interface PantherShellResult {
  outputLines: string[];
  nextCwd: string;
  nextVfs: PantherVfsState;
  clear?: boolean;
  exit?: boolean;
  reboot?: boolean;
}

export function executePantherBash(
  raw: string,
  cwd: string,
  vfs: PantherVfsState,
  account: PantherAccountId,
  singleUser = false
): PantherShellResult {
  const line = raw.trim();
  if (!line) return { outputLines: [], nextCwd: cwd, nextVfs: vfs };

  const parts = line.split(/\s+/);
  const cmd = parts[0];
  const args = parts.slice(1);

  switch (cmd) {
    case 'clear':
      return { outputLines: [], nextCwd: cwd, nextVfs: vfs, clear: true };

    case 'exit':
      return { outputLines: ['logout'], nextCwd: cwd, nextVfs: vfs, exit: true };

    case 'reboot':
      return { outputLines: ['Restarting PowerPC G3 system...'], nextCwd: cwd, nextVfs: vfs, reboot: true };

    case 'pwd':
      return { outputLines: [cleanUnixPath(cwd)], nextCwd: cwd, nextVfs: vfs };

    case 'whoami':
      return { outputLines: [singleUser ? 'root' : account], nextCwd: cwd, nextVfs: vfs };

    case 'uname':
      return {
        outputLines: [
          args.includes('-a')
            ? 'Darwin iMac-G3.local 7.9.0 Darwin Kernel Version 7.9.0: Wed Mar 30 20:11:17 PST 2005; root:xnu/xnu-517.12.7.obj~1/RELEASE_PPC Power Macintosh powerpc'
            : 'Darwin',
        ],
        nextCwd: cwd,
        nextVfs: vfs,
      };

    case 'uptime':
      return {
        outputLines: ['10:42  up  1:17, 2 users, load averages: 0.42 0.38 0.31'],
        nextCwd: cwd,
        nextVfs: vfs,
      };

    case 'ls': {
      const showAll = args.some((a) => a.startsWith('-') && a.includes('a'));
      const longFmt = args.some((a) => a.startsWith('-') && a.includes('l'));
      const pathArg = args.find((a) => !a.startsWith('-'));
      const target = pathArg ? resolveUnixPath(cwd, pathArg) : cleanUnixPath(cwd);
      const node = vfs.nodes[target];
      if (!node || node.kind !== 'dir') {
        return { outputLines: [`ls: ${pathArg ?? target}: No such file or directory`], nextCwd: cwd, nextVfs: vfs };
      }
      const items = listDir(vfs, target, showAll);
      if (longFmt) {
        return {
          outputLines: [
            `total ${items.length * 8}`,
            ...items.map(
              (n) =>
                `${n.permissions}  1 ${n.owner.padEnd(6)} staff  ${String(n.size).padStart(8)} Oct 24 10:15 ${n.name}${n.kind === 'dir' ? '/' : ''}`
            ),
          ],
          nextCwd: cwd,
          nextVfs: vfs,
        };
      }
      const names = items.map((n) => (n.kind === 'dir' ? `${n.name}/` : n.name));
      return { outputLines: names.length ? [names.join('   ')] : [], nextCwd: cwd, nextVfs: vfs };
    }

    case 'cd': {
      const rawTarget = args[0] ?? `/Users/${account}`;
      const target = rawTarget === '~' ? `/Users/${account}` : resolveUnixPath(cwd, rawTarget);
      const node = vfs.nodes[target];
      if (!node || node.kind !== 'dir') {
        return { outputLines: [`-bash: cd: ${rawTarget}: No such directory`], nextCwd: cwd, nextVfs: vfs };
      }
      return { outputLines: [], nextCwd: target, nextVfs: vfs };
    }

    case 'cat': {
      if (!args[0]) return { outputLines: ['usage: cat file'], nextCwd: cwd, nextVfs: vfs };
      const target = resolveUnixPath(cwd, args[0]);
      const node = vfs.nodes[target];
      if (!node || node.kind === 'dir') {
        return { outputLines: [`cat: ${args[0]}: No such file`], nextCwd: cwd, nextVfs: vfs };
      }
      return { outputLines: node.content.split('\n'), nextCwd: cwd, nextVfs: vfs };
    }

    case 'echo':
      return { outputLines: [args.join(' ')], nextCwd: cwd, nextVfs: vfs };

    case 'mkdir': {
      if (!args[0]) return { outputLines: ['usage: mkdir directory_name'], nextCwd: cwd, nextVfs: vfs };
      const res = createPantherFolder(vfs, cwd, args[0], account);
      return { outputLines: [], nextCwd: cwd, nextVfs: res.vfs };
    }

    case 'touch': {
      if (!args[0]) return { outputLines: ['usage: touch file_name'], nextCwd: cwd, nextVfs: vfs };
      const target = resolveUnixPath(cwd, args[0]);
      return { outputLines: [], nextCwd: cwd, nextVfs: writePantherFile(vfs, target, '', account) };
    }

    case 'rm': {
      if (!args[0]) return { outputLines: ['usage: rm file'], nextCwd: cwd, nextVfs: vfs };
      const target = resolveUnixPath(cwd, args[args.length - 1]);
      if (!vfs.nodes[target]) {
        return { outputLines: [`rm: ${args[args.length - 1]}: No such file or directory`], nextCwd: cwd, nextVfs: vfs };
      }
      return { outputLines: [], nextCwd: cwd, nextVfs: movePantherToTrash(vfs, target, account) };
    }

    case 'ps':
      return {
        outputLines: [
          '  PID  TT  STAT      TIME COMMAND',
          '    1  ??  Ss     0:01.42 /sbin/init',
          '   94  ??  Ss     0:12.80 /System/Library/CoreServices/WindowServer',
          '  142  ??  S      0:06.15 /System/Library/CoreServices/Finder.app',
          '  148  ??  S      0:03.90 /System/Library/CoreServices/Dock.app',
          '  215  p1  Ss     0:00.44 -bash',
        ],
        nextCwd: cwd,
        nextVfs: vfs,
      };

    case 'top':
      return {
        outputLines: [
          'Processes:  38 total, 2 running, 36 sleeping... 114 threads',
          'Load Avg:  0.42, 0.38, 0.31    CPU usage:  14.2% user, 6.8% sys, 79.0% idle',
          'PhysMem:  78.4M wired, 96.2M active, 44.1M inactive, 218.7M used, 37.3M free',
          'PID   COMMAND      %CPU   TIME   #TH   #PRTS   RSIZE',
          '  94  WindowServ   6.4%  0:12.8   2     142    28.4M',
          ' 142  Finder       2.1%  0:06.1   3      96    18.2M',
          ' 148  Dock         1.2%  0:03.9   2      64    11.0M',
        ],
        nextCwd: cwd,
        nextVfs: vfs,
      };

    case 'df':
      return {
        outputLines: [
          'Filesystem    512-blocks      Used     Avail Capacity  Mounted on',
          '/dev/disk0s9    39062500  11482900  27579600    29%    /',
          'devfs                186       186         0   100%    /dev',
        ],
        nextCwd: cwd,
        nextVfs: vfs,
      };

    case 'ifconfig':
      return {
        outputLines: [
          'lo0: flags=8049<UP,LOOPBACK,RUNNING,MULTICAST> mtu 16384',
          '      inet 127.0.0.1 netmask 0xff000000',
          'en0: flags=8863<UP,BROADCAST,SMART,RUNNING,SIMPLEX,MULTICAST> mtu 1500',
          '      inet 192.168.1.42 netmask 0xffffff00 broadcast 192.168.1.255',
          '      ether 00:30:65:8a:41:c2  media: autoselect (100baseTX <full-duplex>) status: active',
        ],
        nextCwd: cwd,
        nextVfs: vfs,
      };

    case 'ping': {
      const host = args[0] ?? 'apple.com';
      return {
        outputLines: [
          `PING ${host} (17.254.0.91): 56 data bytes`,
          `64 bytes from 17.254.0.91: icmp_seq=0 ttl=52 time=24.3 ms`,
          `64 bytes from 17.254.0.91: icmp_seq=1 ttl=52 time=23.8 ms`,
          `--- ${host} ping statistics ---`,
          '2 packets transmitted, 2 packets received, 0% packet loss',
        ],
        nextCwd: cwd,
        nextVfs: vfs,
      };
    }

    case 'sudo':
      if (args[0] === 'fsck' || args[0] === '/sbin/fsck') {
        return {
          outputLines: ['** /dev/rdisk0s9', '** Checking HFS Plus volume.', '** The volume Macintosh HD appears to be OK.'],
          nextCwd: cwd,
          nextVfs: vfs,
        };
      }
      return executePantherBash(args.join(' '), cwd, vfs, account, true);

    case 'man':
      return {
        outputLines: [
          `${(args[0] ?? 'bash').toUpperCase()}(1)           BSD General Commands Manual`,
          'NAME',
          `     ${args[0] ?? 'bash'} -- Darwin / Mac OS X Panther command`,
          'SYNOPSIS',
          '     Built-in commands: ls, cd, pwd, cat, mkdir, touch, rm, uname, ps, top, df, ifconfig, ping, clear',
        ],
        nextCwd: cwd,
        nextVfs: vfs,
      };

    case 'help':
      return {
        outputLines: [
          'Mac OS X 10.3.9 Panther UNIX Shell (GNU bash 2.05b)',
          'Commands: ls [-la], cd, pwd, cat, echo, mkdir, touch, rm, uname -a, ps, top, df, ifconfig, ping, sudo, man, clear, reboot, exit',
        ],
        nextCwd: cwd,
        nextVfs: vfs,
      };

    default:
      return { outputLines: [`-bash: ${cmd}: command not found`], nextCwd: cwd, nextVfs: vfs };
  }
}
