# Corto

Corto optimiza cortes de guillotina para tableros de madera. El plano tiene en
cuenta el grosor del disco, el stock, la veta y el saneado. Puedes importar una
lista de piezas, calcular el plano, seguir la secuencia de cortes y guardar el
resultado en PDF. El proyecto y el cálculo se quedan en el navegador.

## Desarrollo

Con Node.js y pnpm instalados, ejecuta:

```sh
pnpm i
pnpm dev
```

`pnpm build` genera el sitio estático en `dist/`. El paquete WASM está incluido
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
