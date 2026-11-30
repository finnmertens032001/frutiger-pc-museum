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
