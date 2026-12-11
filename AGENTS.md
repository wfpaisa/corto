# Reglas para agentes en Corto

- Lee `PLAN.md` antes de empezar. Trabaja **solo la etapa que te pidan**; no adelantes
  otras.
- Toda la lógica vive en el cliente (Svelte 5 runes + TypeScript estricto). El único
  código no TS es el crate Rust `solver/`, que se compila a WASM.
- Gestor de paquetes: `pnpm`. No agregues dependencias pesadas; pregunta en tu
  resumen final si crees que hace falta una.
- Componentes base: copia y adapta desde `/home/projects/planer/web/src` (solo lectura;
  nunca edites esa carpeta). Quita dependencias a `@shared`, pocketbase o código que
  Corto no use.
- La UI está en español. Textos, nombres de archivo de usuario y mensajes en español;
  identificadores de código en inglés.
- La marca es "Corto". No copies el nombre, logo ni colores del producto de las
  capturas de `docs/referencias/`.
- Al terminar la etapa: `pnpm check` en verde, marca la casilla en `PLAN.md`, y haz un
  commit `etapa N: <resumen>` que termine con la línea:
  `Co-Authored-By: Codex <noreply@openai.com>`
- No hagas `git push`. No borres archivos fuera de `/home/projects/corto`.
- No dejes procesos colgados: no ejecutes `pnpm dev` ni servidores sin `timeout`.
  Para comprobar el build usa `pnpm build`.
- Termina con un resumen corto: qué hiciste, qué probaste y qué quedó pendiente.
