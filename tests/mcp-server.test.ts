import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import {
  EXPLORER_RESOURCE_URI,
  TOPIC_CARD_RESOURCE_URI,
} from "../src/server/server.ts";

describe("Research Explorer MCP App Server (stdio end-to-end)", () => {
  it("serves MCP App tools, Antigravity entrypoints, CSP-clean ui:// HTML resources, and prompts", async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "re-mcp-e2e-"));
    const mainBundle = path.resolve("dist/main.mjs");
    assert.ok(fs.existsSync(mainBundle), "Run npm run build before running e2e tests");

    const transport = new StdioClientTransport({
      command: process.execPath,
      args: [mainBundle, "--stdio", "--data-dir", tmpDir],
    });
    const client = new Client({ name: "research-explorer-test", version: "1.0.0" });

    try {
      await client.connect(transport);

      // 1. Verify registered tools & MCP App / Antigravity _meta entrypoints
      const toolsList = await client.listTools();
      const byName = new Map(toolsList.tools.map((t) => [t.name, t]));

      const openTool = byName.get("open_research_explorer");
      assert.ok(openTool, "open_research_explorer tool should be registered");
      const openMeta = openTool._meta as Record<string, unknown>;
      assert.equal(
        (openMeta.ui as { resourceUri?: string })?.resourceUri,
        EXPLORER_RESOURCE_URI,
      );
      const entrypoints = (
        openMeta["com.google.antigravity/ui"] as {
          entrypoints?: Array<{ type: string; title?: string }>;
        }
      )?.entrypoints;
      assert.ok(entrypoints?.some((e) => e.type === "aux_pane"));
      assert.ok(entrypoints?.some((e) => e.type === "global"));

      const cardTool = byName.get("view_research_topic");
      assert.ok(cardTool, "view_research_topic tool should be registered");
      assert.equal(
        ((cardTool._meta as Record<string, unknown>).ui as { resourceUri?: string })
          ?.resourceUri,
        TOPIC_CARD_RESOURCE_URI,
      );

      const fileTool = byName.get("open_research_file");
      assert.ok(fileTool, "open_research_file tool should be registered");
      const fileEntrypoints = (
        (fileTool._meta as Record<string, unknown>)["com.google.antigravity/ui"] as {
          entrypoints?: Array<{ type: string; extensions?: string[] }>;
        }
      )?.entrypoints;
      assert.ok(
        fileEntrypoints?.some(
          (e) => e.type === "file" && e.extensions?.includes(".research"),
        ),
      );

      // 2. Verify ui:// resources return bundled, CSP-clean single-file HTML
      const resourcesList = await client.listResources();
      const uris = resourcesList.resources.map((r) => r.uri);
      assert.ok(uris.includes(EXPLORER_RESOURCE_URI));
      assert.ok(uris.includes(TOPIC_CARD_RESOURCE_URI));

      for (const uri of [EXPLORER_RESOURCE_URI, TOPIC_CARD_RESOURCE_URI]) {
        const readRes = await client.readResource({ uri });
        const content = readRes.contents[0] as { mimeType?: string; text?: string };
        assert.equal(content.mimeType, "text/html;profile=mcp-app");
        assert.ok(content.text && content.text.includes("<!DOCTYPE html>"));
        assert.ok(
          !/<script[^>]+src=["']https?:/i.test(content.text),
          `Resource ${uri} must not reference external CDN scripts`,
        );
      }

      // 3. Call open_research_explorer & verify structuredContent + text fallback
      const openResult = await client.callTool({
        name: "open_research_explorer",
        arguments: {},
      });
      const openSc = openResult.structuredContent as { topics: Array<{ id: string }> };
      assert.equal(openSc.topics.length, 3);

      // 4. Create topic, add artifact + note, view inline card, merge topics
      const createdRes = await client.callTool({
        name: "create_topic",
        arguments: {
          title: "SQLite Virtual Tables & FTS5",
          summary: "Investigating local full-text search performance.",
          tags: ["sqlite", "search"],
        },
      });
      const createdId = (createdRes.structuredContent as { topic: { id: string } }).topic.id;

      await client.callTool({
        name: "add_artifact",
        arguments: {
          topicId: createdId,
          type: "doc",
          title: "SQLite FTS5 Extension",
          url: "https://www.sqlite.org/fts5.html",
          tags: ["docs"],
        },
      });

      await client.callTool({
        name: "add_note",
        arguments: {
          topicId: createdId,
          title: "BM25 ranking notes",
          body: "Supports column weights and prefix indexes.",
          pinned: true,
        },
      });

      const cardRes = await client.callTool({
        name: "view_research_topic",
        arguments: { topicId: createdId },
      });
      const cardSc = cardRes.structuredContent as {
        topic: { title: string; artifacts: unknown[]; notes: unknown[] };
      };
      assert.equal(cardSc.topic.title, "SQLite Virtual Tables & FTS5");
      assert.equal(cardSc.topic.artifacts.length, 1);
      assert.equal(cardSc.topic.notes.length, 1);

      const mergeRes = await client.callTool({
        name: "merge_topics",
        arguments: {
          targetTopicId: "topic_wasm_cm",
          sourceTopicIds: ["topic_edge_sandboxes"],
          newTitle: "WebAssembly & Edge Sandboxes",
        },
      });
      const mergeSc = mergeRes.structuredContent as {
        result: { artifactsMoved: number; notesMoved: number };
      };
      assert.equal(mergeSc.result.artifactsMoved, 1);
      assert.equal(mergeSc.result.notesMoved, 1);

      // 5. Verify prompts
      const promptsList = await client.listPrompts();
      const promptNames = promptsList.prompts.map((p) => p.name);
      assert.ok(promptNames.includes("synthesize-topic"));
      assert.ok(promptNames.includes("suggest-merges"));

      const synthPrompt = await client.getPrompt({
        name: "synthesize-topic",
        arguments: { topicId: createdId },
      });
      assert.equal(synthPrompt.messages.length, 1);
    } finally {
      await client.close();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
