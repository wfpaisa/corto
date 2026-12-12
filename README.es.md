# Corto

[English](README.md) · **Español**

Corto optimiza cortes de guillotina para tableros de madera. El plano tiene en
cuenta el grosor del disco, el stock, la veta y el saneado. Puedes importar una
lista de piezas, calcular el plano, seguir la secuencia de cortes y guardar el
resultado en PDF. El proyecto y el cálculo se quedan en el navegador.

La URL lleva todo el proyecto: piezas, tableros, opciones y el plano calculado.
Para compartirlo basta con enviar el enlace. Nadie necesita cuenta ni registro.

**Úsalo en línea: [wfpaisa.github.io/corto](https://wfpaisa.github.io/corto/)**

![Corto en escritorio con un mueble de cocina calculado](docs/capturas/escritorio-claro.png)

## Qué hace

- Calcula el plano de corte en tu navegador con un optimizador compilado a
  WebAssembly. Nada se envía a un servidor.
- Separa piezas y tableros por material, respeta la veta y descuenta el grosor
  del disco y el saneado de los bordes.
- Calcula los metros de canto por tipo, con el sobrante por extremo.
- Muestra la secuencia de cortes paso a paso y numera los cortes en el plano.
- Importa y exporta listas en Excel y CSV, e imprime o guarda el plano en PDF
  con las mismas opciones que ves en pantalla.
- Guarda tus proyectos en _Mis cortes_, cada uno con su plano calculado.
- _Copiar enlace_ copia una URL con todo el proyecto y su plano: quien la abre
  ve exactamente el mismo resultado.
- Está en español, inglés, portugués, francés y alemán. Usa el idioma del
  navegador y se puede cambiar en _Ajustes_.

<p>
  <img src="docs/capturas/escritorio-oscuro.png" alt="Plano de corte en tema oscuro con la numeración de cortes" width="68%" />
  <img src="docs/capturas/movil-plano.png" alt="Plano de corte en el móvil" width="28%" />
</p>

## Desarrollo

Con Node.js y pnpm instalados, ejecuta:

```sh
pnpm i
pnpm dev
```

`pnpm build` genera el sitio estático en `dist/`. Cada push a `main` lo
publica en GitHub Pages con el flujo de `.github/workflows/pages.yml`. El paquete WASM está incluido
en el repositorio. Para regenerarlo después de cambiar el solver, instala Rust
y wasm-pack y ejecuta `pnpm build:wasm`. `pnpm check` ejecuta la comprobación de
tipos, ESLint y las pruebas de TypeScript y Rust.

## Enlaces de proyecto

Corto guarda los datos en el fragmento de la URL. Los enlaces compactos usan
`#z=` seguido del JSON comprimido y codificado en base64url. Los enlaces
legibles usan parámetros como `#n=Repisa&k=0.3&s=244x122x1&p=60x30x4`.
El botón **IA** muestra la gramática y los ejemplos y permite abrir el enlace
generado. [Consulta llms.txt](public/llms.txt).

Para publicar el contexto con la dirección de tu sitio, define
`CORTO_PUBLIC_URL` con la URL de despliegue completa antes de ejecutar
`pnpm build`. Si la omites, el archivo publicado usa `https://<tu-dominio>/`.
El contexto del diálogo **IA** siempre usa la dirección desde la que abriste Corto.

## Créditos

El optimizador adapta gdrr-2bp de Jeroen Gardeyn y conserva su licencia MIT.
[Código original](https://github.com/JeroenGar/gdrr-2bp) ·
[Licencia MIT de gdrr-2bp](solver/LICENSE-gdrr).

Jeroen Gardeyn y Tony Wauters (2022). _A goal-driven ruin and recreate heuristic
for the 2D variable-sized bin packing problem with guillotine constraints_.
European Journal of Operational Research, 301(2), 432–444.
[Artículo](https://doi.org/10.1016/j.ejor.2021.11.031).
