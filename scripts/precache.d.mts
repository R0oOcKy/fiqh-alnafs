export interface OutFile {
  path: string;
  size: number;
}
export const PRECACHE_EXT: Set<string>;
export function precachePaths(files: OutFile[], maxBytes: number): string[];
export function toUrl(p: string): string;
export function cacheVersion(sha: string | undefined, time: Date): string;
export function renderSw(template: string, parts: { version: string; paths: string[]; config: Record<string, number> }): string;
export function walk(dir: string, base?: string): Promise<OutFile[]>;
