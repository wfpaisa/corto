declare module "virtual:corto-context" {
  const context: string;
  export default context;
}

/** Versión de `package.json`, inyectada por Vite al compilar. */
declare const __APP_VERSION__: string;
