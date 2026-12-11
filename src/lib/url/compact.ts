import { normalizeProject, type Project } from "../model";

export async function toCompact(project: Project): Promise<string> {
  const source = new Blob([JSON.stringify(project)]).stream();
  const stream = source.pipeThrough(new CompressionStream("deflate-raw"));
  const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += 0x4000) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x4000));
  }
  return `#z=${btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "")}`;
}

export async function parseCompact(hash: string): Promise<Project> {
  const encoded = /^#?z=([A-Za-z0-9_-]+)$/.exec(hash)?.[1];
  if (!encoded)
    throw new Error("El enlace compacto tiene un formato inválido.");
  let value: unknown;
  try {
    const binary = atob(encoded.replaceAll("-", "+").replaceAll("_", "/"));
    const bytes = Uint8Array.from(binary, (character) =>
      character.charCodeAt(0),
    );
    const stream = new Blob([bytes])
      .stream()
      .pipeThrough(new DecompressionStream("deflate-raw"));
    value = JSON.parse(await new Response(stream).text());
  } catch {
    throw new Error("El enlace compacto está dañado.");
  }
  return normalizeProject(value);
}
