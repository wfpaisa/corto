# Corto

**English** · [Español](README.es.md)

Corto optimizes guillotine cuts for wood sheets. The layout accounts for blade
kerf, stock, grain and edge trim. You can import a parts list, calculate the
layout, follow the cutting sequence and save the result as a PDF. The project
and the calculation stay in your browser.

The URL carries the whole project: parts, sheets, options and the calculated
layout. To share it, just send the link. Nobody needs an account or to sign up.

**Use it online: [wfpaisa.github.io/corto](https://wfpaisa.github.io/corto/)**

![Corto on desktop with a calculated kitchen cabinet](docs/capturas/escritorio-claro.png)

## What it does

- Calculates the cutting layout in your browser with an optimizer compiled to
  WebAssembly. Nothing is sent to a server.
- Groups parts and sheets by material, respects grain direction and subtracts
  blade kerf and edge trim.
- Calculates edge banding length per type, with the overhang at each end.
- Shows the cutting sequence step by step and numbers the cuts on the layout.
- Imports and exports lists as Excel and CSV, and prints or saves the layout as
  a PDF with the same options you see on screen.
- Saves your projects in _My cut lists_, each with its calculated layout.
- _Copy link_ copies a URL with the whole project and its layout: whoever opens
  it sees exactly the same result.
- Available in Spanish, English, Portuguese, French and German. It follows the
  browser language and can be changed in _Settings_.

<p>
  <img src="docs/capturas/escritorio-oscuro.png" alt="Cutting layout in dark theme with numbered cuts" width="68%" />
  <img src="docs/capturas/movil-plano.png" alt="Cutting layout on a phone" width="28%" />
</p>

## Development

With Node.js and pnpm installed, run:

```sh
pnpm i
pnpm dev
```

`pnpm build` generates the static site in `dist/`. Every push to `main`
publishes it to GitHub Pages through `.github/workflows/pages.yml`. The WASM
package is committed to the repository. To rebuild it after changing the
solver, install Rust and wasm-pack and run `pnpm build:wasm`. `pnpm check` runs
type checking, ESLint and the TypeScript and Rust tests.

## Project links

Corto stores the data in the URL fragment. Compact links use `#z=` followed by
the compressed JSON encoded in base64url. Readable links use parameters such as
`#n=Shelf&k=0.3&s=244x122x1&p=60x30x4`. The **AI** button shows the grammar
and examples and lets you open the generated link.
[See llms.txt](public/llms.txt).

To publish the context with your site's address, set `CORTO_PUBLIC_URL` to the
full deployment URL before running `pnpm build`. If you leave it out, the
published file uses `https://<your-domain>/`. The context in the **AI** dialog
always uses the address you opened Corto from.

## Credits

The optimizer adapts gdrr-2bp by Jeroen Gardeyn and keeps its MIT license.
[Original code](https://github.com/JeroenGar/gdrr-2bp) ·
[gdrr-2bp MIT license](solver/LICENSE-gdrr).

Jeroen Gardeyn and Tony Wauters (2022). _A goal-driven ruin and recreate
heuristic for the 2D variable-sized bin packing problem with guillotine
constraints_. European Journal of Operational Research, 301(2), 432–444.
[Paper](https://doi.org/10.1016/j.ejor.2021.11.031).
