# Solver de Corto

Basado en [gdrr-2bp](https://github.com/JeroenGar/gdrr-2bp), revisión `d5dc571`. La copia conserva la [licencia MIT original](LICENSE-gdrr).

Jeroen Gardeyn y Tony Wauters (2022). *A goal-driven ruin and recreate heuristic for the 2D variable-sized bin packing problem with guillotine constraints*. European Journal of Operational Research, 301(2), 432–444. [DOI 10.1016/j.ejor.2021.11.031](https://doi.org/10.1016/j.ejor.2021.11.031).

## Cambios

- `Session` ejecuta LAHC en un hilo. Conserva el historial, el óptimo local, el límite de material, la caché de inserción y las mejores soluciones entre pasos. Cada paso comprueba el tiempo entre iteraciones.
- `Rotation: "Fixed"` fija el giro de una pieza. `RotationByObject` permite especificar `"Fixed"`, `"Rotated"` o `null` por tipo de tablero cuando un material tiene vetas en distintos ejes.
- El reloj usa `web-time`. La configuración acepta `randomSeed`. Sin semilla se usa el generador de la plataforma. Con `getrandom` 0.4.4 basta activar `wasm_js` en el target WASM.
- La salida JSON conserva el árbol de guillotina y omite los nodos de área cero. El CLI opcional usa la misma sesión y conserva las exportaciones JSON y HTML.
- Con prioridad de desperdicio, el mejor esquema se elige igual que en la búsqueda local: mismo material y, después, sobrantes más grandes. El número y la longitud de los cortes solo desempatan. Antes ganaba el esquema con menos cortes, aunque dejara el sobrante partido en varios trozos.
- El adaptador de Corto separa los materiales, aplica saneado y grosor de disco y devuelve las piezas que quedaron sin colocar. El worker coordina las sesiones y publica las mejoras.

## Compilación y medidas

Ejecuta `pnpm build:wasm` desde la raíz de Corto para regenerar el paquete web. Las pruebas nativas se ejecutan con `cargo test` desde `solver/`. Para compilar también el CLI, usa `cargo build --features cli`.

Se eligió `opt-level = "s"`. Los dos perfiles se midieron en Node con la instancia de las capturas y la semilla 42. La tasa es la mediana de siete intervalos de 300 ms después de 150 ms de calentamiento por muestra.

| Perfil | Tamaño del WASM | Iteraciones/s |
| --- | ---: | ---: |
| `s` | 210 048 bytes | 132 000 |
| `z` | 196 425 bytes | 119 000 |
