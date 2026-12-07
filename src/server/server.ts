import {
  registerAppResource,
  registerAppTool,
  RESOURCE_MIME_TYPE,
} from "@modelcontextprotocol/ext-apps/server";
import { McpServer } from "@modelcontextprotocol/server";
import fs from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import type {
  ArtifactType,
  ExplorerPayload,
  ResearchTopic,
  TopicCardPayload,
  TopicStatus,
} from "../shared/types.ts";
import { computeWorkspaceStats, topicToMarkdown } from "../shared/utils.ts";
import { ResearchStore } from "./store.ts";

export const EXPLORER_RESOURCE_URI = "ui://research-explorer/explorer.html";
export const TOPIC_CARD_RESOURCE_URI = "ui://research-explorer/topic-card.html";

const STATUS_ENUM = z.enum(["exploring", "active", "synthesizing", "archived"]);
const ARTIFACT_TYPE_ENUM = z.enum([
  "paper",
  "article",
  "repo",
  "doc",
  "benchmark",
  "snippet",
  "video",
  "other",
]);

const THIS_DIR = path.dirname(fileURLToPath(import.meta.url));

function resolveUiHtmlPath(filename: string): string {
  const candidates = [
    path.join(THIS_DIR, filename),
    path.resolve(THIS_DIR, "../../dist", filename),
    path.resolve(process.cwd(), "dist", filename),
  ];
  for (const candidate of candidates) {
    if (existsSync(candidate)) return candidate;
  }
  return candidates[0];
}

function summarizeWorkspaceText(topics: ResearchTopic[]): string {
  const stats = computeWorkspaceStats(topics);
  if (topics.length === 0) {
    return "Technology Research Explorer workspace is empty (0 topics). Use create_topic to start.";
  }
  const lines = [
    `Technology Research Explorer (${stats.totalTopics} topics, ${stats.totalArtifacts} artifacts, ${stats.totalNotes} notes):`,
    "",
  ];
  for (const t of topics) {
    const pin = t.pinned ? "★ " : "";
    const merged = t.mergedFrom.length ? ` | ⑂ ${t.mergedFrom.length} merged` : "";
    const tags = t.tags.length ? ` [${t.tags.map((x) => `#${x}`).join(" ")}]` : "";
    lines.push(
      `- ${pin}${t.title} (id: ${t.id}, status: ${t.status}, ${t.artifacts.length} artifacts, ${t.notes.length} notes${merged})${tags}`,
    );
  }
  return lines.join("\n");
}

function buildExplorerPayload(
  store: ResearchStore,
  options?: {
    selectedTopicId?: string;
    searchQuery?: string;
    statusFilter?: TopicStatus | "all";
    tagFilter?: string | null;
    openMergeModal?: boolean;
  },
): ExplorerPayload {
  const topics = store.listTopics();
  return {
    topics,
    stats: computeWorkspaceStats(topics),
    selectedTopicId: options?.selectedTopicId,
    searchQuery: options?.searchQuery,
    statusFilter: options?.statusFilter,
    tagFilter: options?.tagFilter,
    openMergeModal: options?.openMergeModal,
    dataPath: store.filePath,
  };
}

export interface CreateServerOptions {
  store?: ResearchStore;
  dataFile?: string;
  dataDir?: string;
  seedIfMissing?: boolean;
}

export function createResearchExplorerServer(options?: CreateServerOptions): {
  server: McpServer;
  store: ResearchStore;
} {
  const store =
    options?.store ??
    new ResearchStore({
      filePath: options?.dataFile,
      dataDir: options?.dataDir,
      seedIfMissing: options?.seedIfMissing,
    });

  const server = new McpServer({
    name: "research-explorer",
    version: "1.0.0",
  });

  // ---------------------------------------------------------------------------
  // 1. UI Entrypoint Tools (MCP Apps + Antigravity aux_pane / global / file)
  // ---------------------------------------------------------------------------

  registerAppTool(
    server,
    "open_research_explorer",
    {
      title: "Open Technology Research Explorer",
      description:
        "Opens the interactive Technology Research Explorer workspace in the side panel or full page. Supports optional initial topic selection, search/status/tag filtering, or jumping directly to the Merge Topics modal.",
      inputSchema: z.object({
        topicId: z
          .string()
          .optional()
          .describe("Optional topic ID to pre-select in the Explorer UI."),
        searchQuery: z
          .string()
          .optional()
          .describe("Optional initial search query."),
        status: z
          .enum(["all", "exploring", "active", "synthesizing", "archived"])
          .optional()
          .describe("Optional status filter."),
        tag: z.string().optional().describe("Optional tag filter (without #)."),
        openMergeModal: z
          .boolean()
          .optional()
          .describe("Set true to immediately open the interactive Merge Topics modal."),
      }),
      annotations: {
        readOnlyHint: true,
        openWorldHint: false,
      },
      _meta: {
        ui: {
          resourceUri: EXPLORER_RESOURCE_URI,
        },
        "com.google.antigravity/ui": {
          entrypoints: [
            { type: "aux_pane", title: "Research Explorer" },
            { type: "global", title: "Research Explorer" },
          ],
        },
      },
    },
    async (args) => {
      const payload = buildExplorerPayload(store, {
        selectedTopicId: args.topicId,
        searchQuery: args.searchQuery,
        statusFilter: args.status ?? "all",
        tagFilter: args.tag ?? null,
        openMergeModal: Boolean(args.openMergeModal),
      });
      return {
        content: [{ type: "text", text: summarizeWorkspaceText(payload.topics) }],
        structuredContent: payload as unknown as Record<string, unknown>,
      };
    },
  );

  registerAppTool(
    server,
    "view_research_topic",
    {
      title: "View Research Topic Card",
      description:
        "Renders an interactive inline card in chat for a specific research topic, showing its summary, artifacts, pinned notes, tags, and merge lineage.",
      inputSchema: z.object({
        topicId: z.string().describe("ID of the research topic to display."),
      }),
      annotations: {
        readOnlyHint: true,
        openWorldHint: false,
      },
      _meta: {
        ui: {
          resourceUri: TOPIC_CARD_RESOURCE_URI,
        },
      },
    },
    async ({ topicId }) => {
      const topic = store.getTopic(topicId);
      const totalTopics = store.listTopics().length;
      const payload: TopicCardPayload = { topic, totalTopics };
      return {
        content: [{ type: "text", text: topicToMarkdown(topic) }],
        structuredContent: payload as unknown as Record<string, unknown>,
      };
    },
  );

  registerAppTool(
    server,
    "open_research_file",
    {
      title: "Open .research Notebook File",
      description:
        "Custom file viewer and editor for .research JSON workspace files in Antigravity.",
      inputSchema: z.object({
        file: z
          .object({
            name: z.string(),
            resourceUri: z.string(),
          })
          .optional(),
      }),
      annotations: {
        readOnlyHint: false,
        openWorldHint: false,
      },
      _meta: {
        ui: {
          resourceUri: EXPLORER_RESOURCE_URI,
        },
        "com.google.antigravity/ui": {
          entrypoints: [
            {
              type: "file",
              title: "Research Explorer",
              extensions: [".research"],
            },
          ],
        },
      },
    },
    async ({ file }) => {
      return {
        content: [
          {
            type: "text",
            text: file
              ? `Opened research workspace file: ${file.name}`
              : "Opened Research Explorer file viewer.",
          },
        ],
        structuredContent: {
          fileMode: true,
          file: file ?? null,
        },
      };
    },
  );

  // ---------------------------------------------------------------------------
  // 2. Topic CRUD Tools
  // ---------------------------------------------------------------------------

  server.registerTool(
    "list_topics",
    {
      title: "List Research Topics",
      description:
        "List and filter research topics by status, tag, or full-text search query across titles, summaries, artifacts, and notes.",
      inputSchema: z.object({
        status: z
          .enum(["all", "exploring", "active", "synthesizing", "archived"])
          .optional()
          .describe("Filter by topic lifecycle status."),
        tag: z.string().optional().describe("Filter by tag (case-insensitive)."),
        query: z
          .string()
          .optional()
          .describe("Full-text search across topics, artifacts, and notes."),
      }),
      annotations: {
        readOnlyHint: true,
        openWorldHint: false,
      },
    },
    async ({ status, tag, query }) => {
      const topics = store.listTopics({ status, tag, query });
      const stats = computeWorkspaceStats(topics);
      return {
        content: [{ type: "text", text: summarizeWorkspaceText(topics) }],
        structuredContent: { topics, stats, dataPath: store.filePath },
      };
    },
  );

  server.registerTool(
    "get_topic",
    {
      title: "Get Research Topic",
      description:
        "Retrieve full details of a research topic including all attached artifacts, code snippets, notes, and merge lineage.",
      inputSchema: z.object({
        topicId: z.string().describe("The ID of the research topic."),
      }),
      annotations: {
        readOnlyHint: true,
        openWorldHint: false,
      },
    },
    async ({ topicId }) => {
      const topic = store.getTopic(topicId);
      return {
        content: [{ type: "text", text: topicToMarkdown(topic) }],
        structuredContent: { topic },
      };
    },
  );

  server.registerTool(
    "create_topic",
    {
      title: "Create Research Topic",
      description: "Create a new technology research topic in the workspace.",
      inputSchema: z.object({
        title: z.string().min(1).describe("Topic title."),
        summary: z
          .string()
          .optional()
          .describe("Research goal, scope, or executive summary."),
        status: STATUS_ENUM.optional().describe(
          "Initial status: exploring (default), active, synthesizing, or archived.",
        ),
        tags: z
          .union([z.array(z.string()), z.string()])
          .optional()
          .describe("Tags as string array or comma-separated list."),
        pinned: z.boolean().optional().describe("Pin topic to the top of the list."),
      }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        openWorldHint: false,
      },
    },
    async (args) => {
      const topic = store.createTopic({
        title: args.title,
        summary: args.summary,
        status: args.status as TopicStatus | undefined,
        tags: args.tags,
        pinned: args.pinned,
      });
      const payload = buildExplorerPayload(store, { selectedTopicId: topic.id });
      return {
        content: [
          {
            type: "text",
            text: `Created topic "${topic.title}" (${topic.id}) [${topic.status}].`,
          },
        ],
        structuredContent: { topic, ...payload },
      };
    },
  );

  server.registerTool(
    "update_topic",
    {
      title: "Update Research Topic",
      description:
        "Update a research topic's title, summary, lifecycle status, tags, or pinned state.",
      inputSchema: z.object({
        topicId: z.string().describe("ID of the topic to update."),
        title: z.string().min(1).optional(),
        summary: z.string().optional(),
        status: STATUS_ENUM.optional(),
        tags: z.union([z.array(z.string()), z.string()]).optional(),
        pinned: z.boolean().optional(),
      }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        openWorldHint: false,
      },
    },
    async ({ topicId, ...patch }) => {
      const topic = store.updateTopic(topicId, patch);
      const payload = buildExplorerPayload(store, { selectedTopicId: topic.id });
      return {
        content: [
          {
            type: "text",
            text: `Updated topic "${topic.title}" (${topic.id}).`,
          },
        ],
        structuredContent: { topic, ...payload },
      };
    },
  );

  server.registerTool(
    "delete_topic",
    {
      title: "Delete Research Topic",
      description: "Permanently delete a research topic and its artifacts/notes.",
      inputSchema: z.object({
        topicId: z.string().describe("ID of the topic to delete."),
      }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: true,
        openWorldHint: false,
      },
    },
    async ({ topicId }) => {
      const removed = store.deleteTopic(topicId);
      const payload = buildExplorerPayload(store);
      return {
        content: [
          {
            type: "text",
            text: `Deleted topic "${removed.title}" (${removed.deletedId}).`,
          },
        ],
        structuredContent: { removed, ...payload },
      };
    },
  );

  // ---------------------------------------------------------------------------
  // 3. Artifact Tools
  // ---------------------------------------------------------------------------

  server.registerTool(
    "add_artifact",
    {
      title: "Add Research Artifact",
      description:
        "Attach a paper, article, repository, documentation page, benchmark, code snippet, video, or other reference artifact to a research topic.",
      inputSchema: z.object({
        topicId: z.string().describe("Target topic ID."),
        type: ARTIFACT_TYPE_ENUM.optional().describe("Artifact category (default: article)."),
        title: z.string().min(1).describe("Artifact title."),
        url: z.string().optional().describe("Optional reference URL."),
        summary: z.string().optional().describe("Concise takeaway or description."),
        content: z
          .string()
          .optional()
          .describe("Optional inline code snippet, benchmark table, or excerpt."),
        tags: z.union([z.array(z.string()), z.string()]).optional(),
      }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        openWorldHint: false,
      },
    },
    async ({ topicId, ...input }) => {
      const { topic, artifact } = store.addArtifact(topicId, {
        ...input,
        type: input.type as ArtifactType | undefined,
      });
      const payload = buildExplorerPayload(store, { selectedTopicId: topic.id });
      return {
        content: [
          {
            type: "text",
            text: `Added [${artifact.type}] "${artifact.title}" (${artifact.id}) to "${topic.title}".`,
          },
        ],
        structuredContent: { artifact, topic, ...payload },
      };
    },
  );

  server.registerTool(
    "update_artifact",
    {
      title: "Update Research Artifact",
      description: "Edit an existing artifact attached to a research topic.",
      inputSchema: z.object({
        topicId: z.string(),
        artifactId: z.string(),
        type: ARTIFACT_TYPE_ENUM.optional(),
        title: z.string().min(1).optional(),
        url: z.string().nullable().optional(),
        summary: z.string().nullable().optional(),
        content: z.string().nullable().optional(),
        tags: z.union([z.array(z.string()), z.string()]).optional(),
      }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        openWorldHint: false,
      },
    },
    async ({ topicId, artifactId, ...patch }) => {
      const { topic, artifact } = store.updateArtifact(topicId, artifactId, patch);
      const payload = buildExplorerPayload(store, { selectedTopicId: topic.id });
      return {
        content: [
          {
            type: "text",
            text: `Updated artifact "${artifact.title}" (${artifact.id}) in "${topic.title}".`,
          },
        ],
        structuredContent: { artifact, topic, ...payload },
      };
    },
  );

  server.registerTool(
    "delete_artifact",
    {
      title: "Delete Research Artifact",
      description: "Remove an artifact from a research topic.",
      inputSchema: z.object({
        topicId: z.string(),
        artifactId: z.string(),
      }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: true,
        openWorldHint: false,
      },
    },
    async ({ topicId, artifactId }) => {
      const topic = store.deleteArtifact(topicId, artifactId);
      const payload = buildExplorerPayload(store, { selectedTopicId: topic.id });
      return {
        content: [
          {
            type: "text",
            text: `Deleted artifact ${artifactId} from "${topic.title}".`,
          },
        ],
        structuredContent: { topic, ...payload },
      };
    },
  );

  // ---------------------------------------------------------------------------
  // 4. Note Tools
  // ---------------------------------------------------------------------------

  server.registerTool(
    "add_note",
    {
      title: "Add Research Note",
      description:
        "Add a structured Markdown research note (observations, trade-offs, open questions, or AI synthesis) to a topic.",
      inputSchema: z.object({
        topicId: z.string().describe("Target topic ID."),
        title: z.string().min(1).describe("Note heading."),
        body: z.string().optional().describe("Markdown note body."),
        tags: z.union([z.array(z.string()), z.string()]).optional(),
        pinned: z.boolean().optional().describe("Pin note to top of the topic."),
      }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        openWorldHint: false,
      },
    },
    async ({ topicId, ...input }) => {
      const { topic, note } = store.addNote(topicId, input);
      const payload = buildExplorerPayload(store, { selectedTopicId: topic.id });
      return {
        content: [
          {
            type: "text",
            text: `Added note "${note.title}" (${note.id}) to "${topic.title}".`,
          },
        ],
        structuredContent: { note, topic, ...payload },
      };
    },
  );

  server.registerTool(
    "update_note",
    {
      title: "Update Research Note",
      description: "Edit or pin/unpin an existing note on a research topic.",
      inputSchema: z.object({
        topicId: z.string(),
        noteId: z.string(),
        title: z.string().min(1).optional(),
        body: z.string().optional(),
        tags: z.union([z.array(z.string()), z.string()]).optional(),
        pinned: z.boolean().optional(),
      }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        openWorldHint: false,
      },
    },
    async ({ topicId, noteId, ...patch }) => {
      const { topic, note } = store.updateNote(topicId, noteId, patch);
      const payload = buildExplorerPayload(store, { selectedTopicId: topic.id });
      return {
        content: [
          {
            type: "text",
            text: `Updated note "${note.title}" (${note.id}) in "${topic.title}".`,
          },
        ],
        structuredContent: { note, topic, ...payload },
      };
    },
  );

  server.registerTool(
    "delete_note",
    {
      title: "Delete Research Note",
      description: "Remove a note from a research topic.",
      inputSchema: z.object({
        topicId: z.string(),
        noteId: z.string(),
      }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: true,
        openWorldHint: false,
      },
    },
    async ({ topicId, noteId }) => {
      const topic = store.deleteNote(topicId, noteId);
      const payload = buildExplorerPayload(store, { selectedTopicId: topic.id });
      return {
        content: [
          {
            type: "text",
            text: `Deleted note ${noteId} from "${topic.title}".`,
          },
        ],
        structuredContent: { topic, ...payload },
      };
    },
  );

  // ---------------------------------------------------------------------------
  // 5. Merge Topics & Export / Import Tools
  // ---------------------------------------------------------------------------

  server.registerTool(
    "merge_topics",
    {
      title: "Merge Research Topics",
      description:
        "Consolidate one or more source topics into a target topic. Automatically deduplicates artifacts with matching URLs (merging their tags), stamps provenance badges (originTopicTitle) onto transferred artifacts and notes, and preserves full merge lineage in target.mergedFrom.",
      inputSchema: z.object({
        targetTopicId: z
          .string()
          .describe("ID of the target topic that will absorb the source topic(s)."),
        sourceTopicIds: z
          .array(z.string())
          .min(1)
          .describe("One or more source topic IDs to merge into the target."),
        newTitle: z
          .string()
          .optional()
          .describe("Optional renamed title for the consolidated target topic."),
        newSummary: z
          .string()
          .optional()
          .describe("Optional replacement summary for the consolidated target topic."),
        appendSummaries: z
          .boolean()
          .optional()
          .describe("Append source summaries into the target summary (default: true)."),
        keepSources: z
          .boolean()
          .optional()
          .describe(
            "When true, archive source topics instead of deleting them (default: false).",
          ),
      }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        openWorldHint: false,
      },
    },
    async (args) => {
      const result = store.mergeTopics(args);
      const payload = buildExplorerPayload(store, {
        selectedTopicId: result.targetTopic.id,
      });
      const summary = [
        `Merged ${args.sourceTopicIds.length} topic(s) into "${result.targetTopic.title}" (${result.targetTopic.id}).`,
        `- Artifacts moved: ${result.artifactsMoved} (${result.artifactsDeduplicated} duplicate URL(s) merged)`,
        `- Notes moved: ${result.notesMoved}`,
        result.sourcesArchived > 0
          ? `- Source topics archived: ${result.sourcesArchived}`
          : `- Source topics removed: ${result.sourcesDeleted}`,
      ].join("\n");

      return {
        content: [{ type: "text", text: summary }],
        structuredContent: { result, ...payload },
      };
    },
  );

  server.registerTool(
    "export_topic_markdown",
    {
      title: "Export Topic to Markdown",
      description:
        "Generate a clean, shareable Markdown dossier for a topic including metadata, artifacts, code snippets, notes, and merge lineage.",
      inputSchema: z.object({
        topicId: z.string().describe("ID of the topic to export."),
      }),
      annotations: {
        readOnlyHint: true,
        openWorldHint: false,
      },
    },
    async ({ topicId }) => {
      const topic = store.getTopic(topicId);
      const markdown = topicToMarkdown(topic);
      return {
        content: [{ type: "text", text: markdown }],
        structuredContent: { topicId: topic.id, title: topic.title, markdown },
      };
    },
  );

  server.registerTool(
    "export_workspace",
    {
      title: "Export Workspace JSON",
      description: "Export the entire research workspace as a versioned JSON snapshot.",
      inputSchema: z.object({}),
      annotations: {
        readOnlyHint: true,
        openWorldHint: false,
      },
    },
    async () => {
      const snapshot = store.exportSnapshot();
      return {
        content: [{ type: "text", text: JSON.stringify(snapshot, null, 2) }],
        structuredContent: snapshot as unknown as Record<string, unknown>,
      };
    },
  );

  server.registerTool(
    "import_workspace",
    {
      title: "Import Workspace JSON",
      description:
        "Restore or merge topics from a JSON workspace snapshot (either { version: 1, topics: [...] } or a raw topics array).",
      inputSchema: z.object({
        json: z.string().describe("Serialized workspace JSON string."),
        mode: z
          .enum(["replace", "merge"])
          .optional()
          .describe("Replace current workspace (default) or upsert by topic ID."),
      }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        openWorldHint: false,
      },
    },
    async ({ json, mode }) => {
      const parsed = JSON.parse(json) as unknown;
      const { importedCount } = store.importSnapshot(
        parsed as { version: 1; topics: ResearchTopic[] },
        mode ?? "replace",
      );
      const payload = buildExplorerPayload(store);
      return {
        content: [
          {
            type: "text",
            text: `Imported ${importedCount} topic(s) using mode="${mode ?? "replace"}".`,
          },
        ],
        structuredContent: { importedCount, ...payload },
      };
    },
  );

  // ---------------------------------------------------------------------------
  // 6. MCP App HTML Resources (ui://)
  // ---------------------------------------------------------------------------

  registerAppResource(
    server,
    "Technology Research Explorer Workspace",
    EXPLORER_RESOURCE_URI,
    {
      description:
        "Interactive multi-pane Technology Research Explorer UI (side panel, full page, and .research file viewer).",
      mimeType: RESOURCE_MIME_TYPE,
    },
    async () => {
      const htmlPath = resolveUiHtmlPath("explorer.html");
      const html = await fs.readFile(htmlPath, "utf-8");
      return {
        contents: [
          {
            uri: EXPLORER_RESOURCE_URI,
            mimeType: RESOURCE_MIME_TYPE,
            text: html,
          },
        ],
      };
    },
  );

  registerAppResource(
    server,
    "Research Topic Inline Card",
    TOPIC_CARD_RESOURCE_URI,
    {
      description: "Compact interactive inline card for viewing a single research topic in chat.",
      mimeType: RESOURCE_MIME_TYPE,
    },
    async () => {
      const htmlPath = resolveUiHtmlPath("topic-card.html");
      const html = await fs.readFile(htmlPath, "utf-8");
      return {
        contents: [
          {
            uri: TOPIC_CARD_RESOURCE_URI,
            mimeType: RESOURCE_MIME_TYPE,
            text: html,
          },
        ],
      };
    },
  );

  // ---------------------------------------------------------------------------
  // 7. MCP Prompts
  // ---------------------------------------------------------------------------

  server.registerPrompt(
    "synthesize-topic",
    {
      title: "Synthesize Research Topic",
      description:
        "Produce a structured executive synthesis (key findings, trade-offs, open questions, next experiments) from a research topic's artifacts and notes.",
      argsSchema: z.object({
        topicId: z.string().describe("The ID of the research topic to synthesize."),
      }),
    },
    ({ topicId }) => {
      const topic = store.getTopic(topicId);
      const dossier = topicToMarkdown(topic);
      return {
        messages: [
          {
            role: "user" as const,
            content: {
              type: "text" as const,
              text: [
                "Synthesize the following technology research topic into a crisp engineering brief covering:",
                "1. **Executive Summary**",
                "2. **Key Findings & Evidence** (citing specific artifacts and notes)",
                "3. **Architectural Trade-offs**",
                "4. **Open Questions & Recommended Next Experiments**",
                "",
                "After presenting the synthesis, offer to save it back to the topic as a pinned note tagged `synthesis` and update the topic status to `synthesizing`.",
                "",
                "---",
                "",
                dossier,
              ].join("\n"),
            },
          },
        ],
      };
    },
  );

  server.registerPrompt(
    "suggest-merges",
    {
      title: "Suggest Topic Merges",
      description:
        "Inspect all topics in the Technology Research Explorer workspace and identify overlapping themes or merge candidates.",
    },
    () => {
      const topics = store.listTopics();
      const overview = summarizeWorkspaceText(topics);
      return {
        messages: [
          {
            role: "user" as const,
            content: {
              type: "text" as const,
              text: [
                "Analyze these research topics for overlapping tags, shared themes, or duplicate scope, and propose a concrete merge plan (target topic, source topic(s), optional renamed title, and whether to archive or delete sources).",
                "Do not execute `merge_topics` until I confirm your proposed plan.",
                "",
                overview,
              ].join("\n"),
            },
          },
        ],
      };
    },
  );

  return { server, store };
}
