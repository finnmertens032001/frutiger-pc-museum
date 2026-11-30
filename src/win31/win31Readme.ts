/** The text of README.WRI, written for this museum PC in the manner of the notes that shipped with Windows 3.1. */
export const README_TEXT = `# Notes on Windows 3.1 for this computer

This document holds late information that did not make it into the printed manual. It is a Write document: use the scroll bar or the PAGE DOWN key to read it, and choose Print from the File menu if you would like it on paper.

## Contents
1.  Reading this document
2.  Memory and MS-DOS 6.22
3.  The display
4.  Sound and MIDI
5.  The CD-ROM drive
6.  Printing
7.  The modem and Terminal
8.  Running MS-DOS programs
9.  If something goes wrong

## 1.  Reading this document
To find a word, choose Find from the Find menu. To move through the text a screen at a time, press PAGE DOWN. To leave Write, choose Exit from the File menu or press ALT+F4.

## 2.  Memory and MS-DOS 6.22
Windows runs here in *386 enhanced mode*. Three lines in CONFIG.SYS and AUTOEXEC.BAT make that possible, and none of them should be removed:
	DEVICE=C:\\DOS\\HIMEM.SYS gives Windows the memory above one megabyte.
	DEVICE=C:\\DOS\\EMM386.EXE NOEMS opens the upper memory area for drivers.
	SMARTDRV.EXE keeps recently read parts of the hard disk in memory.
To see how memory is being used, leave Windows and type MEM /C at the MS-DOS prompt. The About box in Program Manager's Help menu shows free memory and free *system resources*. If resources fall below 20 percent, close some applications.

## 3.  The display
The display driver is VGA: 640 by 480 dots in 16 colors. Colors outside those 16 are shown by mixing dots of two colors. You can choose the colors of every part of the screen, a desktop pattern, a wallpaper and a screen saver in Control Panel.

## 4.  Sound and MIDI
The sound card answers at address 220, interrupt 5 and DMA channel 1. These settings are in the BLASTER line of AUTOEXEC.BAT and must match the Drivers settings in Control Panel. The Sound icon in Control Panel assigns a sound to each system event. Without the sound card driver, Windows can only beep through the PC speaker.

## 5.  The CD-ROM drive
The CD-ROM drive is drive D. It needs both the driver line in CONFIG.SYS and MSCDEX.EXE in AUTOEXEC.BAT. If File Manager shows no drive D, check that neither line has been changed.

## 6.  Printing
Documents you print are handed to *Print Manager*, which sends them to the printer while you carry on working. The printer set up on this computer is on port LPT1. If nothing is connected to that port, Print Manager waits and then reports that the printer is offline or not selected; you can delete the document from the queue in Print Manager.

## 7.  The modem and Terminal
The internal modem is on port COM2 and the mouse is on COM1. In Terminal, choose Communications from the Settings menu and select COM2 and 2400 baud before you dial. Cardfile's Autodial command uses the same port.

## 8.  Running MS-DOS programs
Double-click the MS-DOS Prompt icon in the Main group for an MS-DOS prompt. Type EXIT and press ENTER to come back to Windows. Do not run disk utilities such as DEFRAG or SCANDISK from that prompt: leave Windows first.

## 9.  If something goes wrong
If an application stops responding, press CTRL+ALT+DEL and follow the instructions on the screen. If Windows will not start, type WIN /? at the MS-DOS prompt to see its startup switches. The files WIN.INI and SYSTEM.INI in the WINDOWS directory hold the settings of Windows; keep a copy of both before you change them.`;
