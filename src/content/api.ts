/** Shared plumbing for the Editor's write endpoints (SPEC §8). Server only. */
import { WriteError, assertEditor } from "./write";

export type Params<T> = { params: Promise<T> };

export async function handle(fn: () => Promise<unknown>): Promise<Response> {
  try {
    assertEditor();
    const result = await fn();
    return Response.json(result ?? { ok: true });
  } catch (e) {
    const status = e instanceof WriteError ? e.status : 500;
    const message = e instanceof Error ? e.message : String(e);
    return Response.json({ error: message }, { status });
  }
}

export async function json<T>(req: Request): Promise<T> {
  try {
    return (await req.json()) as T;
  } catch {
    throw new WriteError("invalid JSON body");
  }
}
