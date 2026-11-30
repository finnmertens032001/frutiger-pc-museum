/** The words of the Help files, written for this museum PC. A topic is a list of paragraphs:
 *  "# " starts a heading, "* " a bullet, [text>topic] is a jump and {term} pops up its glossary entry. */
export interface HelpTopic {
  title: string;
  body: string[];
  /** Extra words that find this topic in Search. */
  keys?: string[];
}

export interface HelpFile {
  title: string;
  topics: Record<string, HelpTopic>;
}

export const GLOSSARY: Record<string, string> = {
  'active window': 'The window you are working in. Its title bar has a different color from the others, and what you type goes to it.',
  application: 'A program used for a particular kind of work, such as Write for letters or Paintbrush for pictures.',
  'check box': 'A small square in a dialog box. An X in it means the option is on. Click it to change it.',
  'choose': 'To carry out a command by clicking it, or by pressing ALT and the underlined letter.',
  Clipboard: 'A holding place for whatever you last cut or copied. Paste puts a copy of it wherever the insertion point is.',
  'Control menu': 'The menu behind the small box at the left end of every title bar. It moves, sizes, minimizes, maximizes and closes the window.',
  'dialog box': 'A window that asks for more information before a command is carried out. Commands that open one end in three dots.',
  directory: 'A named part of a disk that holds files and other directories, drawn in File Manager as a folder.',
  document: 'Whatever you create with an application: a letter, a picture, a card file.',
  'double-click': 'To press and release the left mouse button twice, quickly, without moving the mouse.',
  drag: 'To hold down the mouse button while you move the mouse, then let go.',
  extension: 'The part of a filename after the period, up to three characters, which usually tells what kind of file it is.',
  file: 'A document or program stored on a disk under a name of up to eight characters and an extension.',
  group: 'A collection of program icons in Program Manager, such as Main, Accessories or Games.',
  icon: 'A small picture that stands for a program, a group or a minimized window.',
  'insertion point': 'The blinking vertical line that shows where what you type will appear.',
  maximize: 'To enlarge a window to fill the whole screen, with the up arrow at the right of its title bar.',
  'menu bar': 'The row of menu names under the title bar.',
  minimize: 'To shrink a window to an icon at the bottom of the screen, with the down arrow at the right of its title bar. The program keeps running.',
  'option button': 'A small circle in a dialog box. Only one in a group can be selected at a time.',
  'scroll bar': 'The bar at the right or bottom edge of a window whose contents do not all fit. Click its arrows to move through them.',
  select: 'To mark an item, usually by clicking it, so that the next command acts on it.',
  'title bar': 'The bar across the top of a window that holds its name. Drag it to move the window.',
  wallpaper: 'A picture shown on the desktop behind all the windows. You choose one with the Desktop icon in Control Panel.',
};

const std = (app: string, what: string, topics: Record<string, HelpTopic>): HelpFile => ({
  title: `${app} Help`,
  topics: {
    contents: {
      title: `Contents for ${app} Help`,
      body: [what, '# How To...', ...Object.entries(topics).map(([id, t]) => `* [${t.title}>${id}]`), 'To learn how to use Help, press F1 or choose How to Use Help from the Help menu of the Help window.'],
    },
    ...topics,
  },
});

export const HELP_FILES: Record<string, HelpFile> = {
  'WINHELP.HLP': {
    title: 'How to Use Help',
    topics: {
      contents: {
        title: 'Contents for How to Use Help',
        body: ['Help is a window like any other: you can move it, size it and leave it open while you work.', '# How To...', '* [Choose a jump>jumps]', '* [Look up a word in the Glossary>glossary]', '* [Search for a topic>search]', '* [Go back to a topic>back]', '* [Print or copy a topic>print]'],
      },
      jumps: { title: 'Choosing a Jump', keys: ['jump', 'green text', 'underline'], body: ['Green underlined words are jumps. Click one, or press TAB until it is highlighted and then press ENTER, and Help shows the topic it names.', 'The pointer changes to a hand when it is over a jump.', 'See also [Going back to a topic>back].'] },
      glossary: { title: 'Looking Up a Word', keys: ['definition', 'dotted underline'], body: ['Green words with a dotted underline have a definition. Click the word to see it; click anywhere to put it away. Try it: {icon}.', 'The Glossary button lists every defined word.'] },
      search: { title: 'Searching for a Topic', keys: ['keyword', 'find'], body: ['Choose the Search button. Select a word in the list and choose Show Topics, then select a topic and choose Go To.'] },
      back: { title: 'Going Back to a Topic', keys: ['history', 'previous topic'], body: ['The Back button shows the topic you saw before this one. The History button lists every topic you have seen in this session; double-click one to see it again.', 'The Contents button returns to the list of topics for the application.'] },
      print: { title: 'Printing or Copying a Topic', keys: ['paper', 'Clipboard'], body: ['To print the topic on the screen, choose Print Topic from the File menu.', 'To copy its words to the {Clipboard}, choose Copy from the Edit menu.', 'To leave yourself a note on a topic, choose Annotate from the Edit menu. To mark a topic so you can return to it, choose Define from the Bookmark menu.'] },
    },
  },
  'PROGMAN.HLP': std('Program Manager', 'Program Manager starts when Windows starts and stays open until you leave Windows. It holds your {application}s as {icon}s arranged in {group}s.', {
    start: { title: 'Start an Application', keys: ['run', 'open'], body: ['Open the group that holds the application by double-clicking the group icon, then {double-click} the program icon.', 'To start a program that has no icon, choose Run from the File menu and type its filename, for example NOTEPAD.', 'An application in the StartUp group starts every time Windows starts.'] },
    switch: { title: 'Switch Between Applications', keys: ['Task List', 'ALT+TAB'], body: ['Click any part of a window to make it the {active window}.', 'Press CTRL+ESC, or double-click the desktop, for the Task List. Press ALT+TAB to go from one application to the next.'] },
    groups: { title: 'Create a Group or Program Item', keys: ['New', 'Properties', 'icon'], body: ['Choose New from the File menu and select Program Group or Program Item. For an item, type a description and the command line that starts the program. Change Icon lets you pick its picture.', 'To move an item to another group, {drag} it there. To copy it, hold down CTRL while you drag.', 'Auto Arrange and Save Settings on Exit are on the Options menu.'] },
    quit: { title: 'Quit Windows', keys: ['exit', 'leave'], body: ['Choose Exit Windows from the File menu, or double-click the {Control menu} box of Program Manager, and then choose OK. Windows returns you to the MS-DOS prompt.', 'Save your work first: each application asks about unsaved changes as it closes.'] },
  }),
  'WINFILE.HLP': std('File Manager', 'File Manager shows the {directory} tree of a disk on the left and the {file}s of the selected directory on the right.', {
    tree: { title: 'Work with Directories', keys: ['tree', 'create directory', 'expand'], body: ['Click a drive icon to see another disk. Click a directory to see its files; double-click it to show or hide the directories inside it.', 'Choose Create Directory from the File menu to make a new one.'] },
    copy: { title: 'Copy, Move and Delete Files', keys: ['drag', 'rename', 'F7', 'F8'], body: ['{drag} a file to a directory or drive icon. On the same disk the file moves; to another disk it is copied. Hold down CTRL to copy or SHIFT to move.', 'Or select the file and choose Move (F7), Copy (F8), Delete (DEL) or Rename from the File menu.', 'To select several files, hold down CTRL as you click each one.'] },
    disks: { title: 'Format and Copy Disks', keys: ['floppy', 'label', 'system disk'], body: ['The Disk menu formats a floppy disk, gives a disk a label, copies one floppy disk to another, and makes a system disk that can start the computer.', 'Formatting removes everything on a disk.'] },
    assoc: { title: 'Open a Document from File Manager', keys: ['associate', 'extension'], body: ['Double-click a document to open it in the application its {extension} is associated with. To change that, choose Associate from the File menu.', 'Search on the File menu finds files by name anywhere on a disk.'] },
  }),
  'CONTROL.HLP': std('Control Panel', 'Control Panel changes how Windows looks and behaves. Double-click an icon to open its settings.', {
    looks: { title: 'Change Colors and the Desktop', keys: ['color scheme', 'pattern', 'wallpaper', 'screen saver'], body: ['Color: choose a ready-made scheme, or choose Color Palette to set the color of each part of the screen yourself.', 'Desktop: choose a pattern or a {wallpaper}, a screen saver and how long to wait before it starts, and how fast the {insertion point} blinks.'] },
    devices: { title: 'Set Up the Mouse, Keyboard and Printers', keys: ['double-click speed', 'repeat rate', 'default printer', 'ports'], body: ['Mouse sets tracking speed and double-click speed, and can swap the buttons. Keyboard sets how quickly a held key repeats.', 'Printers installs a printer and picks the default one. Ports sets the speed of each serial port.'] },
    clock: { title: 'Set the Date and Time', keys: ['international', 'clock'], body: ['Date/Time sets the computer\u2019s clock. International sets how dates, times, numbers and currency are written.'] },
    sound: { title: 'Assign Sounds to Events', keys: ['WAV', 'beep', 'drivers', 'MIDI'], body: ['Sound assigns a sound file to events such as starting Windows. Test plays the selected sound. Clear Enable System Sounds for silence.', 'Drivers lists the sound card drivers; MIDI Mapper chooses the setup used for MIDI music.'] },
  }),
  'NOTEPAD.HLP': std('Notepad', 'Notepad edits plain text {file}s such as AUTOEXEC.BAT and the .INI files, up to about 50,000 characters.', {
    edit: { title: 'Type and Edit Text', keys: ['select', 'cut', 'paste', 'undo', 'word wrap'], body: ['Type at the {insertion point}. To select text, {drag} across it or hold SHIFT and press an arrow key.', 'Cut, Copy and Paste on the Edit menu move text by way of the {Clipboard}. Undo takes back the last change.', 'Word Wrap breaks long lines at the edge of the window without changing the file.'] },
    find: { title: 'Find Text', keys: ['search', 'F3'], body: ['Choose Find from the Search menu, type what you are looking for and choose Find Next. F3 finds the next one.'] },
    time: { title: 'Insert the Time and Date', keys: ['F5', 'log'], body: ['Press F5, or choose Time/Date from the Edit menu.'] },
  }),
  'WRITE.HLP': std('Write', 'Write is a word processor for letters and reports. It saves {document}s as .WRI files.', {
    format: { title: 'Change How Characters Look', keys: ['bold', 'italic', 'underline', 'font', 'size'], body: ['Select the text, then choose Bold (CTRL+B), Italic (CTRL+I) or Underline (CTRL+U) from the Character menu. Fonts chooses the typeface and size. Regular (F5) removes the styles.', 'With nothing selected, the choice applies to what you type next.'] },
    para: { title: 'Format Paragraphs', keys: ['centered', 'justified', 'spacing', 'indent', 'ruler', 'tabs'], body: ['Place the {insertion point} in a paragraph and choose Left, Centered, Right or Justified, and Single, 1 1/2 or Double Space, from the Paragraph menu.', 'Ruler On (Document menu) shows the same choices as buttons above a ruler. Click the ruler to set a tab stop; click a stop to remove it.'] },
    pictures: { title: 'Put a Picture in a Document', keys: ['Paintbrush', 'Insert Object', 'paste', 'size picture'], body: ['Copy a cutout in Paintbrush and choose Paste in Write. Or choose Insert Object from the Edit menu, draw the picture, and choose Update from Paintbrush\u2019s File menu.', 'Double-click a picture to edit it. Move Picture and Size Picture are on the Edit menu: move the mouse, then click.'] },
    find: { title: 'Find and Replace Text', keys: ['search', 'go to page', 'repaginate'], body: ['Find and Replace are on the Find menu. F3 repeats the last find.', 'Repaginate (File menu) works out the page breaks, shown as \u00bb in the left margin; Go To Page (F4) then jumps to a page.'] },
  }),
  'PBRUSH.HLP': std('Paintbrush', 'Paintbrush makes color pictures and saves them as .BMP or .PCX files.', {
    tools: { title: 'Use the Toolbox', keys: ['brush', 'eraser', 'roller', 'line', 'box', 'circle', 'polygon', 'airbrush', 'curve'], body: ['Click a tool, then {drag} in the drawing area. Hold SHIFT for straight lines, squares and circles.', 'The Paint Roller fills an enclosed area. For a curve, drag a line, then drag twice more to bend it. For a polygon, click each corner and double-click to close it.', 'Double-click the Eraser for a new picture; double-click the Brush to change its shape.'] },
    colors: { title: 'Choose Colors and Line Width', keys: ['palette', 'foreground', 'background'], body: ['Click a color in the Palette with the left button for the foreground color and the right button for the background color. Filled shapes are filled with the foreground and outlined in the background color.', 'Click a line in the Linesize box to set the width of lines, borders and the eraser.'] },
    cutouts: { title: 'Move, Copy and Change Cutouts', keys: ['scissors', 'pick', 'flip', 'tilt', 'shrink', 'inverse'], body: ['Use Pick or Scissors to surround part of the picture, then drag it. The left button leaves the background color see-through; the right button moves it whole. Hold SHIFT to leave a copy behind.', 'The Pick menu flips, inverts, shrinks, grows and tilts a cutout.'] },
    text: { title: 'Add Text', keys: ['font', 'bold', 'shadow', 'outline'], body: ['Choose the Text tool, click where the text should start and type. Until you click elsewhere you can change its font and style on the Text menu and correct it with BACKSPACE.'] },
    view: { title: 'Zoom In and View the Whole Picture', keys: ['zoom', 'view picture', 'cursor position'], body: ['Zoom In (CTRL+N) enlarges the dots so you can change them one by one. Zoom Out (CTRL+O) returns. View Picture (CTRL+P) shows the picture on the whole screen until you click.'] },
  }),
  'TERMINAL.HLP': std('Terminal', 'Terminal connects this computer to another one through the modem and a telephone line.', {
    setup: { title: 'Prepare to Call', keys: ['communications', 'baud', 'COM2', 'parity', 'phone number'], body: ['Choose Communications from the Settings menu. Select the connector the modem is on (COM2 on this computer) and the speed and format the other computer expects, usually 2400 baud, 8 data bits, no parity, 1 stop bit.', 'Choose Phone Number and type the number. Save the settings with Save As so you can open them next time.'] },
    dial: { title: 'Dial and Hang Up', keys: ['modem', 'AT commands', 'busy', 'no carrier'], body: ['Choose Dial from the Phone menu. You hear the modem dial and the two modems greet each other; CONNECT appears when you are through. BUSY and NO ANSWER mean what they say.', 'You can also type modem commands yourself: ATDT and the number dials, ATH hangs up.', 'Choose Hangup from the Phone menu when you have finished.'] },
    transfer: { title: 'Send and Receive Files', keys: ['XMODEM', 'download', 'capture', 'text file'], body: ['To receive a program or picture, ask the other computer to send it with XMODEM, then choose Receive Binary File from the Transfers menu and name the file.', 'Receive Text File saves everything that appears on the screen until you choose Stop. View Text File shows a file without sending it.'] },
    garbage: { title: 'If the Screen Fills with Odd Characters', keys: ['garbage', 'wrong speed'], body: ['The two computers disagree about speed or format. Hang up, correct the Communications settings and dial again.'] },
  }),
  'CARDFILE.HLP': std('Cardfile', 'Cardfile keeps notes on index cards, sorted by the index line at the top of each card.', {
    cards: { title: 'Add, Find and Delete Cards', keys: ['index line', 'F7', 'go to', 'duplicate'], body: ['Choose Add from the Card menu (F7), type the index line and choose OK; then type on the card. A card holds eleven lines.', 'Click the index line of a card behind to bring it to the front, or press PAGE DOWN. Go To (F4) finds an index line; Find looks through the text of the cards.', 'Double-click the index line of the front card to change it.'] },
    dial: { title: 'Dial a Number on a Card', keys: ['autodial', 'telephone', 'modem'], body: ['Bring the card to the front and choose Autodial from the Card menu (F5). Cardfile offers the first number on the card. The modem dials; pick up the telephone when it has finished.'] },
    list: { title: 'See All the Index Lines', keys: ['list view', 'picture'], body: ['Choose List from the View menu. Choose Card to return.', 'To put a picture on a card, choose Picture from the Edit menu and then Paste.'] },
  }),
  'CALENDAR.HLP': std('Calendar', 'Calendar is an appointment book with a day view and a month view.', {
    appts: { title: 'Enter Appointments', keys: ['day view', 'special time', 'scratch pad'], body: ['In the day view, click a time and type. Special Time on the Options menu (F7) adds a time between the regular ones. TAB moves to the scratch pad at the bottom, which holds three lines for the day.', 'Day Settings changes the interval, the 12 or 24 hour clock and the first time shown.'] },
    alarms: { title: 'Set an Alarm', keys: ['bell', 'early ring', 'reminder'], body: ['Select the appointment and choose Set from the Alarm menu (F5); a bell appears beside it. Calendar must be running, even as an icon, for the alarm to go off.', 'Controls on the Alarm menu makes alarms ring up to ten minutes early.'] },
    month: { title: 'Look at a Month', keys: ['month view', 'mark', 'show date'], body: ['Press F9 for the month view and F8 for the day view. Double-click a date to open its day. Today is shown between > and <.', 'Mark on the Options menu (F6) puts up to five symbols on a date. Date on the Show menu (F4) goes to any date from 1980 to 2099.'] },
  }),
  'CALC.HLP': std('Calculator', 'Calculator works like a pocket calculator. Click the buttons or use the keyboard.', {
    std: { title: 'Do a Calculation', keys: ['add', 'memory', 'percent', 'square root'], body: ['Type the first number, the operator (+ - * /), the next number and = or ENTER. ESC clears the calculation.', 'MS stores the displayed number, MR recalls it, M+ adds to it and MC clears it.', 'Copy and Paste on the Edit menu exchange numbers with other applications.'] },
    sci: { title: 'Use the Scientific Calculator', keys: ['hex', 'binary', 'sin', 'parentheses', 'statistics'], body: ['Choose Scientific from the View menu. It multiplies and divides before it adds and subtracts, and has parentheses.', 'Hex, Dec, Oct and Bin show the number in another number system. Inv reverses the next function: Inv then sin gives the arcsine.'] },
  }),
  'CLOCK.HLP': std('Clock', 'Clock shows the time kept by the computer.', {
    use: { title: 'Change the Clock', keys: ['analog', 'digital', 'seconds', 'date'], body: ['The Settings menu switches between an analog and a digital clock and shows or hides the seconds and the date.', 'To set the time, use Date/Time in Control Panel.'] },
  }),
  'SOL.HLP': std('Solitaire', 'The object is to build the four suits in order from ace to king on the four spaces at the top right.', {
    play: { title: 'Play the Game', keys: ['rules', 'deck', 'row stacks', 'double-click'], body: ['On the seven row stacks, build downward in alternating red and black: a red eight on a black nine. You can move a whole run of face-up cards at once. Only a king can go on an empty stack.', 'Click a face-down card to turn it over. Click the deck to deal; click the empty deck to turn it over.', 'Double-click a card to send it to its suit stack.'] },
    options: { title: 'Change the Options and Scoring', keys: ['draw three', 'Vegas', 'timed game', 'undo', 'card back'], body: ['Options on the Game menu chooses Draw One or Draw Three and Standard, Vegas or no scoring. Deck chooses the picture on the backs.', 'Standard: 10 points for a card to a suit stack, 5 for a card from the deck to a row stack or turned over; you lose 2 every ten seconds in a timed game. Vegas: you pay 52 dollars for the deck and win 5 for each card on a suit stack.', 'Undo takes back the last move.'] },
  }),
  'WINMINE.HLP': std('Minesweeper', 'The object is to uncover every square that does not hide a mine.', {
    play: { title: 'Play the Game', keys: ['rules', 'numbers', 'flag', 'question mark'], body: ['Click a square to uncover it. A number tells how many of the eight squares around it hide mines. Uncover a mine and the game is over.', 'Click with the right button to mark a square you believe hides a mine; click again for a question mark.', 'With both buttons on a number whose mines are all marked, the rest of its neighbors are uncovered at once.', 'Click the face to start again.'] },
    levels: { title: 'Choose a Level', keys: ['beginner', 'expert', 'custom', 'best times'], body: ['The Game menu has Beginner (9 by 9, 10 mines), Intermediate (16 by 16, 40 mines) and Expert (30 by 16, 99 mines), and Custom for a field of your own. Best Times lists the fastest player at each level.'] },
  }),
  'PRINTMAN.HLP': std('Print Manager', 'Print Manager holds the {document}s you print and feeds them to the printer one at a time.', {
    queue: { title: 'Look at and Change the Queue', keys: ['pause', 'resume', 'delete', 'stalled', 'offline'], body: ['Each printer is listed with the documents waiting for it. Select a document and choose Delete to stop it printing.', 'Pause holds the printer; Resume starts it again. If the printer does not answer, its line shows Stalled and Windows tells you it is offline or not selected: check that it is connected, switched on and has paper, then choose Retry or Resume.'] },
  }),
  'CLIPBRD.HLP': std('Clipboard Viewer', 'Clipboard Viewer shows what is on the {Clipboard}.', {
    use: { title: 'Use the Clipboard', keys: ['cut', 'copy', 'paste', 'delete'], body: ['Cut or Copy in any application places the selection on the Clipboard, replacing what was there. Paste inserts a copy of it.', 'Delete on the Edit menu empties the Clipboard and frees the memory it used.'] },
  }),
  'CHARMAP.HLP': std('Character Map', 'Character Map shows every character of a font, including the ones that have no key.', {
    use: { title: 'Insert a Special Character', keys: ['accent', 'symbol', 'ALT code'], body: ['Choose a font. Double-click each character you want, or select it and choose Select; then choose Copy and paste into your {document}.', 'The keystroke at the bottom right types the character directly: hold ALT and type the number on the numeric keypad.'] },
  }),
};
