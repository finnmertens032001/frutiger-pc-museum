import { WallpaperPreset } from './win95Types';

export type ThemeId =
  | 'standard'
  | 'dangerous'
  | 'mystery'
  | 'science'
  | 'sixties'
  | 'inside_pc'
  | 'high_contrast';

export interface Win95Theme {
  id: ThemeId;
  name: string;
  description: string;
  desktopBg: string;
  defaultWallpaper: WallpaperPreset;
  face: string;
  highlight: string;
  light: string;
  shadow: string;
  darkShadow: string;
  text: string;
  disabledText: string;
  activeTitle: string;
  activeTitleText: string;
  inactiveTitle: string;
  inactiveTitleText: string;
  windowBg: string;
  windowText: string;
  selectionBg: string;
  selectionText: string;
  menuHighlightBg: string;
  menuHighlightText: string;
}

export const WIN95_THEMES: Record<ThemeId, Win95Theme> = {
  standard: {
    id: 'standard',
    name: 'Windows Standard (Teal)',
    description: 'Classic 1995 Windows 95 gray & teal desktop',
    desktopBg: '#008080',
    defaultWallpaper: 'teal',
    face: '#c0c0c0',
    highlight: '#ffffff',
    light: '#dfdfdf',
    shadow: '#808080',
    darkShadow: '#000000',
    text: '#000000',
    disabledText: '#808080',
    activeTitle: '#000080',
    activeTitleText: '#ffffff',
    inactiveTitle: '#808080',
    inactiveTitleText: '#c0c0c0',
    windowBg: '#ffffff',
    windowText: '#000000',
    selectionBg: '#000080',
    selectionText: '#ffffff',
    menuHighlightBg: '#000080',
    menuHighlightText: '#ffffff',
  },
  inside_pc: {
    id: 'inside_pc',
    name: 'Inside Your Computer (Plus!)',
    description: 'Silicon circuit board green & slate hardware theme',
    desktopBg: '#0e2d1e',
    defaultWallpaper: 'circuit',
    face: '#b6c2b6',
    highlight: '#eef6ee',
    light: '#d0dcd0',
    shadow: '#687668',
    darkShadow: '#081808',
    text: '#0a160a',
    disabledText: '#5e6b5e',
    activeTitle: '#005a32',
    activeTitleText: '#d8ffd8',
    inactiveTitle: '#586c5c',
    inactiveTitleText: '#c0d0c0',
    windowBg: '#f4fbf4',
    windowText: '#081808',
    selectionBg: '#005a32',
    selectionText: '#ffffff',
    menuHighlightBg: '#005a32',
    menuHighlightText: '#ffffff',
  },
  mystery: {
    id: 'mystery',
    name: 'Mystery (Plus!)',
    description: 'Deep midnight plum & twilight stone',
    desktopBg: '#201836',
    defaultWallpaper: 'mystery',
    face: '#a9a2b8',
    highlight: '#ebe6f5',
    light: '#cbc4da',
    shadow: '#686078',
    darkShadow: '#161024',
    text: '#120c20',
    disabledText: '#665f75',
    activeTitle: '#3a1f5d',
    activeTitleText: '#f3e8ff',
    inactiveTitle: '#625a75',
    inactiveTitleText: '#d0c8e0',
    windowBg: '#f6f3fc',
    windowText: '#140f24',
    selectionBg: '#3a1f5d',
    selectionText: '#ffffff',
    menuHighlightBg: '#3a1f5d',
    menuHighlightText: '#ffffff',
  },
  science: {
    id: 'science',
    name: 'Science (Plus!)',
    description: 'Deep space navy & cool laboratory steel',
    desktopBg: '#0b1d36',
    defaultWallpaper: 'space',
    face: '#b4c0cc',
    highlight: '#f0f6fc',
    light: '#d2dce6',
    shadow: '#667484',
    darkShadow: '#08101c',
    text: '#08121e',
    disabledText: '#627080',
    activeTitle: '#004e70',
    activeTitleText: '#e0f8ff',
    inactiveTitle: '#5c6b7c',
    inactiveTitleText: '#cbd6e2',
    windowBg: '#f4f8fc',
    windowText: '#08121e',
    selectionBg: '#004e70',
    selectionText: '#ffffff',
    menuHighlightBg: '#004e70',
    menuHighlightText: '#ffffff',
  },
  dangerous: {
    id: 'dangerous',
    name: 'Dangerous Creatures (Plus!)',
    description: 'Safari earth tones & warm sandstone',
    desktopBg: '#243822',
    defaultWallpaper: 'jungle',
    face: '#c4b89b',
    highlight: '#f5eedc',
    light: '#ded3b8',
    shadow: '#7c7054',
    darkShadow: '#20180c',
    text: '#1f160a',
    disabledText: '#75684d',
    activeTitle: '#5c2c12',
    activeTitleText: '#fde6c4',
    inactiveTitle: '#7a6c52',
    inactiveTitleText: '#dfd4ba',
    windowBg: '#fbf7ec',
    windowText: '#1f160a',
    selectionBg: '#5c2c12',
    selectionText: '#ffffff',
    menuHighlightBg: '#5c2c12',
    menuHighlightText: '#ffffff',
  },
  sixties: {
    id: 'sixties',
    name: "The 60's USA (Plus!)",
    description: 'Retro olive, mustard & warm terracotta',
    desktopBg: '#5c4928',
    defaultWallpaper: 'bricks',
    face: '#d6c6a5',
    highlight: '#fff7e6',
    light: '#eadbc0',
    shadow: '#8a7a5a',
    darkShadow: '#2a2010',
    text: '#241a08',
    disabledText: '#7a6c4e',
    activeTitle: '#91381a',
    activeTitleText: '#fff3d6',
    inactiveTitle: '#85775c',
    inactiveTitleText: '#ebdcb8',
    windowBg: '#fffaf0',
    windowText: '#241a08',
    selectionBg: '#91381a',
    selectionText: '#ffffff',
    menuHighlightBg: '#91381a',
    menuHighlightText: '#ffffff',
  },
  high_contrast: {
    id: 'high_contrast',
    name: 'High Contrast Black',
    description: 'Classic dark CRT accessibility scheme',
    desktopBg: '#000000',
    defaultWallpaper: 'teal',
    face: '#1c1c1c',
    highlight: '#909090',
    light: '#444444',
    shadow: '#101010',
    darkShadow: '#ffffff',
    text: '#00ff66',
    disabledText: '#607860',
    activeTitle: '#800080',
    activeTitleText: '#ffffff',
    inactiveTitle: '#303030',
    inactiveTitleText: '#b0b0b0',
    windowBg: '#0a0a0a',
    windowText: '#ffffff',
    selectionBg: '#008000',
    selectionText: '#ffffff',
    menuHighlightBg: '#800080',
    menuHighlightText: '#ffffff',
  },
};

export const THEME_LIST: Win95Theme[] = Object.values(WIN95_THEMES);

export function getThemeById(id: ThemeId | string | undefined): Win95Theme {
  if (id && id in WIN95_THEMES) {
    return WIN95_THEMES[id as ThemeId];
  }
  return WIN95_THEMES.standard;
}
