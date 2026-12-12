import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import { defineConfig, loadEnv, type Plugin, type ResolvedConfig } from "vite";

function aiContext(publicUrl: string | undefined): Plugin {
  const moduleId = "virtual:corto-context";
  const resolvedId = "\0" + moduleId;
  let config: ResolvedConfig;

  const contextFile = () => resolve(config.publicDir, "llms.txt");

  function context() {
    const base = publicUrl
      ? new URL(config.base, publicUrl).href
      : "https://<tu-dominio>/";
    return readFileSync(contextFile(), "utf8").replaceAll("{BASE}", () => base);
  }
  return {
    name: "corto-ai-context",
    configResolved(resolved) {
      config = resolved;
    },
    resolveId(id) {
      if (id === moduleId) return resolvedId;
    },
    load(id) {
      if (id !== resolvedId) return;
      const file = contextFile();
      this.addWatchFile(file);
      return `export default ${JSON.stringify(readFileSync(file, "utf8"))};`;
    },
    configureServer(server) {
      const pathname = new URL("llms.txt", `http://localhost${config.base}`)
        .pathname;
      server.middlewares.use((request, response, next) => {
        if (request.url?.split("?")[0] !== pathname) return next();
        response.setHeader("Content-Type", "text/plain; charset=utf-8");
        response.end(context());
      });
    },
    generateBundle() {
      this.emitFile({ type: "asset", fileName: "llms.txt", source: context() });
    },
  };
}

const { version } = JSON.parse(
  readFileSync(new URL("./package.json", import.meta.url), "utf8"),
) as { version: string };

export default defineConfig(({ mode }) => {
  const publicUrl = loadEnv(mode, process.cwd(), "CORTO_").CORTO_PUBLIC_URL;
  return {
    base: publicUrl ? new URL(publicUrl.replace(/\/+$/, "") + "/").href : "/",
    define: { __APP_VERSION__: JSON.stringify(version) },
    plugins: [svelte(), aiContext(publicUrl)],
    resolve: {
      alias: { $lib: fileURLToPath(new URL("./src/lib", import.meta.url)) },
    },
  };
});
