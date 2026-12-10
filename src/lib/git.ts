/** Publishing = git add/commit/push of content, design and the glossary's data (SPEC §5.7). Server only. */
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const run = promisify(execFile);

/** what «نشر» commits: the content, the design, and the glossary the Editor edits (owner, 2026-11-26) */
export const PUBLISH_PATHS = ["content", "design", "public/glossary.json"];

export interface GitStatus {
  changed: string[];
  branch: string;
  ahead: number;
}

export async function gitStatus(cwd: string, paths = PUBLISH_PATHS): Promise<GitStatus> {
  const { stdout } = await run("git", ["status", "--porcelain", "--", ...paths], { cwd });
  const changed = stdout
    .split("\n")
    .filter(Boolean)
    .map((l) => l.slice(3).trim());
  let branch = "";
  let ahead = 0;
  try {
    branch = (await run("git", ["rev-parse", "--abbrev-ref", "HEAD"], { cwd })).stdout.trim();
    const out = (await run("git", ["rev-list", "--count", "@{u}..HEAD"], { cwd })).stdout.trim();
    ahead = Number(out) || 0;
  } catch {
    /* no upstream yet */
  }
  return { changed, branch, ahead };
}

export function publishMessage(date = new Date()): string {
  const d = date.toISOString().slice(0, 16).replace("T", " ");
  return `نشر: ${d}`;
}

/** Runs the publish sequence; never forces. Returns the combined output. */
export async function gitPublish(cwd: string, paths = PUBLISH_PATHS): Promise<{ committed: boolean; output: string }> {
  const log: string[] = [];
  const step = async (args: string[]) => {
    const { stdout, stderr } = await run("git", args, { cwd, maxBuffer: 10 * 1024 * 1024 });
    log.push(`$ git ${args.join(" ")}`, stdout.trim(), stderr.trim());
  };
  await step(["add", "--", ...paths]);
  const status = await gitStatus(cwd, paths);
  let committed = false;
  if (status.changed.length) {
    await step(["commit", "-m", publishMessage()]);
    committed = true;
  }
  try {
    await step(["push"]);
  } catch (e) {
    // a fresh branch has no upstream yet: set it (never --force)
    const msg = e instanceof Error ? e.message : String(e);
    if (!/no upstream|set-upstream/.test(msg)) throw e;
    const branch = (await run("git", ["rev-parse", "--abbrev-ref", "HEAD"], { cwd })).stdout.trim();
    await step(["push", "--set-upstream", "origin", branch]);
  }
  return { committed, output: log.filter(Boolean).join("\n") };
}
