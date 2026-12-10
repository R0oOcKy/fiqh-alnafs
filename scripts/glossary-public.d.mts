export interface GlossaryFile {
  terms: { id?: string; examples?: unknown[]; see?: string[]; topics?: string[]; [key: string]: unknown }[];
  topics?: { id: string; [key: string]: unknown }[];
  [key: string]: unknown;
}
export const PUBLISH_EXAMPLES: boolean;
export const HELD_BACK: string[];
export function publicGlossary<T extends GlossaryFile>(data: T, withExamples?: boolean, heldBack?: string[]): T;
export function countExamples(data: GlossaryFile): number;
