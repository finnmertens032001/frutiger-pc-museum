<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules

- The museum (src/components, src/hall, src/scene, src/os, src/mac, src/panther, src/puma, src/xp, src/dos, src/audio) is browser-only (three.js, canvas, Web Audio, localStorage): mount it only through the lazy import behind `<ClientOnly>` in src/routes/index.tsx. Why: SSR on the Worker has no window/WebGL.
- Machine selection stays in component state seeded from `?machine=` and `?autostart=1`; do not split machines into routes. Why: the hall keeps one WebGL context alive across machines.
- Texture images drawn onto a canvas live in public/ (same origin), not on a CDN. Why: cross-origin images taint the canvas and break the texture upload.
- Module tests sit beside their module as `*.test.ts` and run with vitest (`bunx vitest run`).
- tsconfig keeps `strict` but turns off noUncheckedIndexedAccess, noPropertyAccessFromIndexSignature and exactOptionalPropertyTypes. Why: the imported museum code (56k lines) was written without them; re-enabling needs ~1200 guards first.
- The 1994 PC lives in src/win31: `win31Engine` (power/boot state machine, CMOS, disks, ShellHost), `win31Shell` (COMMAND.COM; every command is a generator yielding `ShellWait` for keys, typed lines, disk delays and full-screen programs), `win31Screen` (80x25 cell buffer), `win31Renderer` (the only file that touches canvas), `win31Props` (3D). Engine, shell, VFS and programs import neither three.js nor the DOM. Why: they are unit-tested without a browser.
- A DOS command is external only if its .COM/.EXE exists in the virtual disk and is found through PATH; a program that is not built yet has no file in the seed, so it answers "Bad command or file name". Add its file to the seed and bump `SAVE_VERSION` when it ships (saved disks get it through `mergeSeed`). Why: no placeholder programs, and existing visitors' disks pick up new software.
- The whole 1994 PC saves under the single localStorage key `win31`.
- Optional `HallStationHandle` hooks: `wantsEscape(e)` (true sends Esc or Tab to the machine instead of leaning out; it gets the key event), `getPanel`/`onPanelAction` (hardware panel in the HUD). Station sounds go through `hallAudio.playAt(stationId, ...)` so they are positional.
- In dev, `window.__win31` is the live engine; browser checks read `__win31.screen.getText()` and `__win31.bootPhase`.
- Windows 3.1 on the 1994 PC: `win31Wm` (Desktop, FrameHost, Frame, menus, mouse capture, program loading), `win31Dialog` (dialogs built from `Ctl` lists, `msgBox`, `aboutBox`), `win31Progman`, `win31Apps` (`WIN_APPS`: programs by EXE name), `win31Icons` (code-drawn 32x32 icons), `win31Gfx` (the `Gfx` drawing interface, 16-colour palette, shared widgets). Windows code draws only through `Gfx`; `win31Renderer` implements it on canvas. Why: tests run the whole desktop with a no-op `Gfx`.
- A Windows program starts only if it is in `WIN_APPS` and its EXE is on the virtual disk; anything else gets the real "Cannot find file" error. Ship a program by adding both and bumping `SAVE_VERSION`. Why: same no-placeholder rule as DOS.
- Windows settings are stored where the real ones were: INI and .GRP text files on the virtual C: drive, read with `ui.profile` and written with `ui.setProfile`/`ui.writeFile`. Why: editing those files must change behaviour, and they persist with the disk.
- Browser checks of the 1994 PC step its clock with `__win31.tick(0.05)` and read `__win31.desktop`; `__win31Canvas()` returns the screen canvas for a crisp dump. Why: the headless browser draws the hall at about one frame a second.
- Windows programs change files only through `ui.fs` (`WinFs`: FAT rules, free-space checks, error text) or `ui.readFile`/`ui.writeFile`; text editing goes through the shared `TextArea` (`win31Text`), file picking through `fileDialog`. Why: one place for 8.3 names, attributes and disk-full behaviour.
- Random or timed behaviour in a Windows program takes its randomness as a constructor argument and its time from `tick(dt)`. Why: tests replay games exactly.
- Failures on the 1994 PC (`win31Faults`: GPF, application error, hang, out of memory) are started from the hardware panel's service menu or by `Win31Engine.rollFault`; QBasic programs run in `win31Basic` (a generator interpreter with no DOM). Why: both replay exactly in tests through `engine.rng`.
