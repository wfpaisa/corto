import { normalizeProject, type Project } from "../model";
import type { Layout } from "../solver/adapter";
import { decodePlan, encodePlan } from "./plan";

export interface LinkedProject {
  project: Project;
  /** Plano calculado por quien compartió el enlace, si lo incluyó. */
  layout?: Layout;
}

/** Con `layout`, el enlace lleva también el plano para que se vea igual al abrirlo. */
export async function toCompact(
  project: Project,
  layout?: Layout,
): Promise<string> {
  const payload = layout
    ? { ...project, plan: encodePlan(project, layout) }
    : project;
  const source = new Blob([JSON.stringify(payload)]).stream();
  const stream = source.pipeThrough(new CompressionStream("deflate-raw"));
  const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += 0x4000) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x4000));
  }
  return `#z=${btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "")}`;
}

export async function parseCompact(hash: string): Promise<Project> {
  return (await readCompact(hash)).project;
}

export async function readCompact(hash: string): Promise<LinkedProject> {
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
  const project = normalizeProject(value);
  const plan = (value as { plan?: unknown }).plan;
  const layout = plan === undefined ? undefined : decodePlan(project, plan);
  return layout ? { project, layout } : { project };
}
