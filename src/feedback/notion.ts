/** Creates the row in the owner's Notion database. Server only: the token never reaches the browser. */
import { Client } from "@notionhq/client";
import { NOTION_DATA_SOURCE_ID, type Deps } from "./core";

export function notionDeps(env: Record<string, string | undefined>): Deps {
  return {
    createPage: async (properties) => {
      if (!env.NOTION_TOKEN) throw Object.assign(new Error("not configured"), { code: "not_configured" });
      // retries off: a timed-out request that did reach Notion must not become two rows;
      // the client's own logger is silenced, since an error message can quote what was sent
      const notion = new Client({ auth: env.NOTION_TOKEN, retry: false, timeoutMs: 8000, logger: () => {} });
      await notion.pages.create({ parent: { type: "data_source_id", data_source_id: NOTION_DATA_SOURCE_ID }, properties });
    },
    now: Date.now,
    onVercel: env.VERCEL === "1",
    log: (code) => console.error(`[feedback] notion error: ${code}`),
  };
}
