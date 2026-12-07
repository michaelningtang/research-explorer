import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type {
  ArtifactType,
  MergeResult,
  ResearchArtifact,
  ResearchNote,
  ResearchTopic,
  TopicStatus,
  WorkspaceSnapshot,
} from "../shared/types.ts";
import { filterTopics, normalizeTags, sortTopics } from "../shared/utils.ts";

const nowIso = () => new Date().toISOString();
const makeId = (prefix: string) => `${prefix}_${crypto.randomBytes(5).toString("hex")}`;

export function createSeedTopics(): ResearchTopic[] {
  const t1 = "2026-11-18T10:15:00.000Z";
  const t2 = "2026-11-24T16:40:00.000Z";
  const t3 = "2026-12-02T09:20:00.000Z";

  return [
    {
      id: "topic_wasm_cm",
      title: "WebAssembly Component Model & WASI 0.2",
      summary:
        "Investigating polyglot module composition with WIT interfaces, WASI Preview 2 capabilities, and production overhead compared to containers.",
      status: "active",
      tags: ["wasm", "systems", "runtimes", "compilers"],
      pinned: true,
      artifacts: [
        {
          id: "art_wit_spec",
          type: "doc",
          title: "Component Model & WIT Specification",
          url: "https://component-model.bytecodealliance.org/",
          summary:
            "Canonical guide to WIT interface definitions, worlds, and canonical ABI lowering.",
          tags: ["spec", "wit"],
          createdAt: t1,
          updatedAt: t1,
        },
        {
          id: "art_wasmtime",
          type: "repo",
          title: "bytecodealliance/wasmtime",
          url: "https://github.com/bytecodealliance/wasmtime",
          summary:
            "Reference Rust runtime with Cranelift JIT, epoch interruption, and WASI 0.2 HTTP/CLI bindings.",
          tags: ["rust", "runtime"],
          createdAt: t1,
          updatedAt: t1,
        },
        {
          id: "art_wit_snippet",
          type: "snippet",
          title: "Sample WIT world for plugin sandbox",
          summary:
            "Minimal interface exposing logging and key-value reads to untrusted plugins.",
          content: [
            "package research:plugin@0.1.0;",
            "",
            "interface host-kv {",
            "  get: func(key: string) -> option<string>;",
            "}",
            "",
            "world analyzer {",
            "  import host-kv;",
            "  export analyze: func(payload: string) -> result<string, string>;",
            "}",
          ].join("\n"),
          tags: ["wit", "example"],
          createdAt: t2,
          updatedAt: t2,
        },
      ],
      notes: [
        {
          id: "note_wasm_coldstart",
          title: "Cold-start & memory footprint observations",
          body: "Pre-compiled Wasmtime modules instantiate in sub-millisecond ranges (< 0.4ms) with ~2-4MB baseline memory per instance.\n\nOpen question: how well does WASI 0.3 async streaming simplify HTTP proxy handlers without custom polling loops?",
          pinned: true,
          tags: ["performance", "open-questions"],
          createdAt: t2,
          updatedAt: t2,
        },
      ],
      mergedFrom: [],
      createdAt: t1,
      updatedAt: t2,
    },
    {
      id: "topic_local_first",
      title: "Local-First Sync Engines & CRDTs",
      summary:
        "Comparing state-based and op-based CRDTs (Automerge, Loro, Yjs) against hybrid sync engines (ElectricSQL, Zero, Replicache) for collaborative apps.",
      status: "exploring",
      tags: ["distributed-systems", "crdt", "databases", "local-first"],
      pinned: false,
      artifacts: [
        {
          id: "art_ink_switch",
          type: "paper",
          title: "Local-First Software: You Own Your Data, in spite of the Cloud",
          url: "https://www.inkandswitch.com/local-first/",
          summary:
            "Foundational Ink & Switch essay outlining the seven ideals of local-first architecture.",
          tags: ["foundational", "architecture"],
          createdAt: t2,
          updatedAt: t2,
        },
        {
          id: "art_loro",
          type: "repo",
          title: "loro-dev/loro",
          url: "https://github.com/loro-dev/loro",
          summary:
            "High-performance Rust CRDT library implementing Fugue text CRDT, movable trees, and time-travel snapshots.",
          tags: ["rust", "crdt"],
          createdAt: t3,
          updatedAt: t3,
        },
      ],
      notes: [
        {
          id: "note_sync_tradeoffs",
          title: "CRDT vs server-reconciled mutations",
          body: "Pure CRDTs shine for rich text and offline-heavy canvas collaboration, whereas server-reconciled mutation queues keep relational invariants and authorization much simpler.\n\nNext step: benchmark snapshot compaction size on 50k edits.",
          pinned: false,
          tags: ["tradeoffs"],
          createdAt: t3,
          updatedAt: t3,
        },
      ],
      mergedFrom: [],
      createdAt: t2,
      updatedAt: t3,
    },
    {
      id: "topic_edge_sandboxes",
      title: "Edge Runtime Sandboxing (Isolates & MicroVMs)",
      summary:
        "Evaluating multi-tenant isolation boundaries across V8 isolates, Firecracker microVMs, and WebAssembly sandboxes for user-supplied code.",
      status: "exploring",
      tags: ["security", "runtimes", "wasm", "edge"],
      pinned: false,
      artifacts: [
        {
          id: "art_firecracker",
          type: "paper",
          title:
            "Firecracker: Lightweight Virtualization for Serverless Applications (NSDI '20)",
          url: "https://www.usenix.org/conference/nsdi20/presentation/agache",
          summary:
            "KVM-based VMM architecture achieving ~125ms boot times with strict hardware isolation.",
          tags: ["microvm", "security"],
          createdAt: t3,
          updatedAt: t3,
        },
      ],
      notes: [
        {
          id: "note_sandbox_overlap",
          title: "Merge candidate with WebAssembly Component Model?",
          body: "Several security findings around Spectre mitigations and linear-memory guard pages directly overlap with our WebAssembly Component Model topic — try clicking **Merge Topics** to combine them with full provenance!",
          pinned: false,
          tags: ["organization"],
          createdAt: t3,
          updatedAt: t3,
        },
      ],
      mergedFrom: [],
      createdAt: t3,
      updatedAt: t3,
    },
  ];
}

export function resolveDefaultDataPath(options?: {
  dataFile?: string;
  dataDir?: string;
}): string {
  if (options?.dataFile) return path.resolve(options.dataFile);
  if (process.env.RESEARCH_DATA_PATH) return path.resolve(process.env.RESEARCH_DATA_PATH);
  if (options?.dataDir) return path.join(path.resolve(options.dataDir), "research-explorer.json");
  if (process.env.PLUGIN_DATA) {
    return path.join(path.resolve(process.env.PLUGIN_DATA), "research-explorer.json");
  }
  return path.join(os.homedir(), ".research-explorer", "research-explorer.json");
}

function sanitizeTopic(raw: Partial<ResearchTopic>, fallbackTs: string): ResearchTopic {
  return {
    id: typeof raw.id === "string" && raw.id.trim() ? raw.id.trim() : makeId("topic"),
    title: typeof raw.title === "string" && raw.title.trim() ? raw.title.trim() : "Untitled Topic",
    summary: typeof raw.summary === "string" ? raw.summary : "",
    status: (["exploring", "active", "synthesizing", "archived"] as TopicStatus[]).includes(
      raw.status as TopicStatus,
    )
      ? (raw.status as TopicStatus)
      : "exploring",
    tags: normalizeTags(raw.tags),
    pinned: Boolean(raw.pinned),
    artifacts: Array.isArray(raw.artifacts)
      ? raw.artifacts.map((a) => ({
          id: typeof a.id === "string" && a.id.trim() ? a.id.trim() : makeId("art"),
          type: (
            [
              "paper",
              "article",
              "repo",
              "doc",
              "benchmark",
              "snippet",
              "video",
              "other",
            ] as ArtifactType[]
          ).includes(a.type)
            ? a.type
            : "article",
          title: typeof a.title === "string" && a.title.trim() ? a.title.trim() : "Untitled Artifact",
          url: a.url?.trim() || undefined,
          summary: a.summary?.trim() || undefined,
          content: a.content?.trim() || undefined,
          tags: normalizeTags(a.tags),
          originTopicTitle: a.originTopicTitle?.trim() || undefined,
          createdAt: a.createdAt || fallbackTs,
          updatedAt: a.updatedAt || fallbackTs,
        }))
      : [],
    notes: Array.isArray(raw.notes)
      ? raw.notes.map((n) => ({
          id: typeof n.id === "string" && n.id.trim() ? n.id.trim() : makeId("note"),
          title: typeof n.title === "string" && n.title.trim() ? n.title.trim() : "Untitled Note",
          body: typeof n.body === "string" ? n.body : "",
          pinned: Boolean(n.pinned),
          tags: normalizeTags(n.tags),
          originTopicTitle: n.originTopicTitle?.trim() || undefined,
          createdAt: n.createdAt || fallbackTs,
          updatedAt: n.updatedAt || fallbackTs,
        }))
      : [],
    mergedFrom: Array.isArray(raw.mergedFrom) ? raw.mergedFrom : [],
    createdAt: raw.createdAt || fallbackTs,
    updatedAt: raw.updatedAt || fallbackTs,
  };
}

export class ResearchStore {
  public readonly filePath: string;
  private readonly seedIfMissing: boolean;

  constructor(options?: { filePath?: string; dataDir?: string; seedIfMissing?: boolean }) {
    this.filePath = resolveDefaultDataPath({
      dataFile: options?.filePath,
      dataDir: options?.dataDir,
    });
    this.seedIfMissing = options?.seedIfMissing ?? process.env.RESEARCH_SEED !== "false";
  }

  private readTopics(): ResearchTopic[] {
    if (fs.existsSync(this.filePath)) {
      const raw = fs.readFileSync(this.filePath, "utf-8");
      const parsed = JSON.parse(raw) as WorkspaceSnapshot | ResearchTopic[];
      const list = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed?.topics)
          ? parsed.topics
          : [];
      const ts = nowIso();
      return list.map((item) => sanitizeTopic(item, ts));
    }
    const topics = this.seedIfMissing ? createSeedTopics() : [];
    this.writeTopics(topics);
    return topics;
  }

  private writeTopics(topics: ResearchTopic[]): void {
    fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
    const snapshot: WorkspaceSnapshot = { version: 1, topics };
    const tmp = `${this.filePath}.${process.pid}.${Date.now()}.${crypto.randomBytes(3).toString("hex")}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(snapshot, null, 2), "utf-8");
    fs.renameSync(tmp, this.filePath);
  }

  private requireTopic(topics: ResearchTopic[], topicId: string): ResearchTopic {
    const found = topics.find((t) => t.id === topicId);
    if (!found) {
      throw new Error(`Research topic not found: "${topicId}"`);
    }
    return found;
  }

  listTopics(filters?: {
    status?: TopicStatus | "all";
    tag?: string;
    query?: string;
  }): ResearchTopic[] {
    const topics = this.readTopics();
    if (!filters || (!filters.status && !filters.tag && !filters.query)) {
      return sortTopics(topics);
    }
    return filterTopics(topics, filters);
  }

  getTopic(topicId: string): ResearchTopic {
    const topics = this.readTopics();
    return this.requireTopic(topics, topicId);
  }

  createTopic(input: {
    title: string;
    summary?: string;
    status?: TopicStatus;
    tags?: string[] | string;
    pinned?: boolean;
  }): ResearchTopic {
    const title = input.title.trim();
    if (!title) throw new Error("Topic title is required.");
    const topics = this.readTopics();
    const ts = nowIso();
    const topic: ResearchTopic = {
      id: makeId("topic"),
      title,
      summary: (input.summary ?? "").trim(),
      status: input.status ?? "exploring",
      tags: normalizeTags(input.tags),
      pinned: Boolean(input.pinned),
      artifacts: [],
      notes: [],
      mergedFrom: [],
      createdAt: ts,
      updatedAt: ts,
    };
    topics.push(topic);
    this.writeTopics(topics);
    return topic;
  }

  updateTopic(
    topicId: string,
    patch: {
      title?: string;
      summary?: string;
      status?: TopicStatus;
      tags?: string[] | string;
      pinned?: boolean;
    },
  ): ResearchTopic {
    const topics = this.readTopics();
    const topic = this.requireTopic(topics, topicId);
    if (patch.title !== undefined) {
      const next = patch.title.trim();
      if (!next) throw new Error("Topic title cannot be empty.");
      topic.title = next;
    }
    if (patch.summary !== undefined) topic.summary = patch.summary.trim();
    if (patch.status !== undefined) topic.status = patch.status;
    if (patch.tags !== undefined) topic.tags = normalizeTags(patch.tags);
    if (patch.pinned !== undefined) topic.pinned = Boolean(patch.pinned);
    topic.updatedAt = nowIso();
    this.writeTopics(topics);
    return topic;
  }

  deleteTopic(topicId: string): { deletedId: string; title: string } {
    const topics = this.readTopics();
    const idx = topics.findIndex((t) => t.id === topicId);
    if (idx === -1) throw new Error(`Research topic not found: "${topicId}"`);
    const [removed] = topics.splice(idx, 1);
    this.writeTopics(topics);
    return { deletedId: removed.id, title: removed.title };
  }

  addArtifact(
    topicId: string,
    input: {
      type?: ArtifactType;
      title: string;
      url?: string;
      summary?: string;
      content?: string;
      tags?: string[] | string;
    },
  ): { topic: ResearchTopic; artifact: ResearchArtifact } {
    const title = input.title.trim();
    if (!title) throw new Error("Artifact title is required.");
    const topics = this.readTopics();
    const topic = this.requireTopic(topics, topicId);
    const ts = nowIso();
    const artifact: ResearchArtifact = {
      id: makeId("art"),
      type: input.type ?? "article",
      title,
      url: input.url?.trim() || undefined,
      summary: input.summary?.trim() || undefined,
      content: input.content?.trim() || undefined,
      tags: normalizeTags(input.tags),
      createdAt: ts,
      updatedAt: ts,
    };
    topic.artifacts.unshift(artifact);
    topic.updatedAt = ts;
    this.writeTopics(topics);
    return { topic, artifact };
  }

  updateArtifact(
    topicId: string,
    artifactId: string,
    patch: {
      type?: ArtifactType;
      title?: string;
      url?: string | null;
      summary?: string | null;
      content?: string | null;
      tags?: string[] | string;
    },
  ): { topic: ResearchTopic; artifact: ResearchArtifact } {
    const topics = this.readTopics();
    const topic = this.requireTopic(topics, topicId);
    const artifact = topic.artifacts.find((a) => a.id === artifactId);
    if (!artifact) throw new Error(`Artifact not found: "${artifactId}"`);

    if (patch.type !== undefined) artifact.type = patch.type;
    if (patch.title !== undefined) {
      const next = patch.title.trim();
      if (!next) throw new Error("Artifact title cannot be empty.");
      artifact.title = next;
    }
    if (patch.url !== undefined) artifact.url = patch.url?.trim() || undefined;
    if (patch.summary !== undefined) artifact.summary = patch.summary?.trim() || undefined;
    if (patch.content !== undefined) artifact.content = patch.content?.trim() || undefined;
    if (patch.tags !== undefined) artifact.tags = normalizeTags(patch.tags);

    const ts = nowIso();
    artifact.updatedAt = ts;
    topic.updatedAt = ts;
    this.writeTopics(topics);
    return { topic, artifact };
  }

  deleteArtifact(topicId: string, artifactId: string): ResearchTopic {
    const topics = this.readTopics();
    const topic = this.requireTopic(topics, topicId);
    const idx = topic.artifacts.findIndex((a) => a.id === artifactId);
    if (idx === -1) throw new Error(`Artifact not found: "${artifactId}"`);
    topic.artifacts.splice(idx, 1);
    topic.updatedAt = nowIso();
    this.writeTopics(topics);
    return topic;
  }

  addNote(
    topicId: string,
    input: {
      title: string;
      body?: string;
      tags?: string[] | string;
      pinned?: boolean;
    },
  ): { topic: ResearchTopic; note: ResearchNote } {
    const title = input.title.trim();
    if (!title) throw new Error("Note title is required.");
    const topics = this.readTopics();
    const topic = this.requireTopic(topics, topicId);
    const ts = nowIso();
    const note: ResearchNote = {
      id: makeId("note"),
      title,
      body: (input.body ?? "").trim(),
      pinned: Boolean(input.pinned),
      tags: normalizeTags(input.tags),
      createdAt: ts,
      updatedAt: ts,
    };
    topic.notes.unshift(note);
    topic.notes.sort((a, b) => Number(b.pinned) - Number(a.pinned));
    topic.updatedAt = ts;
    this.writeTopics(topics);
    return { topic, note };
  }

  updateNote(
    topicId: string,
    noteId: string,
    patch: {
      title?: string;
      body?: string;
      tags?: string[] | string;
      pinned?: boolean;
    },
  ): { topic: ResearchTopic; note: ResearchNote } {
    const topics = this.readTopics();
    const topic = this.requireTopic(topics, topicId);
    const note = topic.notes.find((n) => n.id === noteId);
    if (!note) throw new Error(`Note not found: "${noteId}"`);

    if (patch.title !== undefined) {
      const next = patch.title.trim();
      if (!next) throw new Error("Note title cannot be empty.");
      note.title = next;
    }
    if (patch.body !== undefined) note.body = patch.body.trim();
    if (patch.tags !== undefined) note.tags = normalizeTags(patch.tags);
    if (patch.pinned !== undefined) note.pinned = Boolean(patch.pinned);

    const ts = nowIso();
    note.updatedAt = ts;
    topic.notes.sort((a, b) => Number(b.pinned) - Number(a.pinned));
    topic.updatedAt = ts;
    this.writeTopics(topics);
    return { topic, note };
  }

  deleteNote(topicId: string, noteId: string): ResearchTopic {
    const topics = this.readTopics();
    const topic = this.requireTopic(topics, topicId);
    const idx = topic.notes.findIndex((n) => n.id === noteId);
    if (idx === -1) throw new Error(`Note not found: "${noteId}"`);
    topic.notes.splice(idx, 1);
    topic.updatedAt = nowIso();
    this.writeTopics(topics);
    return topic;
  }

  mergeTopics(input: {
    targetTopicId: string;
    sourceTopicIds: string[];
    newTitle?: string;
    newSummary?: string;
    appendSummaries?: boolean;
    keepSources?: boolean;
  }): MergeResult {
    const topics = this.readTopics();
    const target = this.requireTopic(topics, input.targetTopicId);
    const uniqueSourceIds = [...new Set(input.sourceTopicIds)].filter(
      (id) => id && id !== target.id,
    );
    if (uniqueSourceIds.length === 0) {
      throw new Error("Select at least one source topic different from the target topic.");
    }

    const sources = uniqueSourceIds.map((id) => this.requireTopic(topics, id));
    const appendSummaries = input.appendSummaries !== false;
    const keepSources = Boolean(input.keepSources);
    const ts = nowIso();

    const existingUrls = new Set<string>(
      target.artifacts
        .map((a) => a.url?.trim().toLowerCase())
        .filter((u): u is string => Boolean(u)),
    );
    const summaryParts = target.summary.trim() ? [target.summary.trim()] : [];
    const combinedTags = [...target.tags];
    let totalArtifactsMoved = 0;
    let totalArtifactsDeduplicated = 0;
    let totalNotesMoved = 0;

    for (const source of sources) {
      combinedTags.push(...source.tags);
      let movedArts = 0;
      for (const art of source.artifacts) {
        const normUrl = art.url?.trim().toLowerCase();
        if (normUrl && existingUrls.has(normUrl)) {
          const existing = target.artifacts.find(
            (a) => a.url?.trim().toLowerCase() === normUrl,
          );
          if (existing) {
            existing.tags = normalizeTags([...existing.tags, ...art.tags]);
            existing.updatedAt = ts;
          }
          totalArtifactsDeduplicated += 1;
          continue;
        }
        if (normUrl) existingUrls.add(normUrl);
        target.artifacts.push({
          ...art,
          id: keepSources ? makeId("art") : art.id,
          originTopicTitle: art.originTopicTitle || source.title,
          updatedAt: ts,
        });
        movedArts += 1;
      }

      let movedNotes = 0;
      for (const note of source.notes) {
        target.notes.push({
          ...note,
          id: keepSources ? makeId("note") : note.id,
          originTopicTitle: note.originTopicTitle || source.title,
          updatedAt: ts,
        });
        movedNotes += 1;
      }

      totalArtifactsMoved += movedArts;
      totalNotesMoved += movedNotes;

      if (appendSummaries && source.summary.trim()) {
        summaryParts.push(`[From ${source.title}] ${source.summary.trim()}`);
      }

      target.mergedFrom.unshift({
        id: makeId("merge"),
        sourceTopicId: source.id,
        sourceTopicTitle: source.title,
        mergedAt: ts,
        artifactsMoved: movedArts,
        notesMoved: movedNotes,
      });

      if (source.mergedFrom.length > 0) {
        target.mergedFrom.push(...source.mergedFrom);
      }
    }

    if (input.newTitle?.trim()) {
      target.title = input.newTitle.trim();
    }
    if (input.newSummary !== undefined && input.newSummary.trim()) {
      target.summary = input.newSummary.trim();
    } else if (appendSummaries) {
      target.summary = summaryParts.join("\n\n");
    }

    target.tags = normalizeTags(combinedTags);
    target.notes.sort((a, b) => Number(b.pinned) - Number(a.pinned));
    target.updatedAt = ts;

    const remaining = keepSources
      ? topics.map((t) =>
          uniqueSourceIds.includes(t.id) ? { ...t, status: "archived" as TopicStatus, updatedAt: ts } : t,
        )
      : topics.filter((t) => !uniqueSourceIds.includes(t.id));

    this.writeTopics(remaining);

    return {
      targetTopic: target,
      artifactsMoved: totalArtifactsMoved,
      artifactsDeduplicated: totalArtifactsDeduplicated,
      notesMoved: totalNotesMoved,
      sourcesArchived: keepSources ? sources.length : 0,
      sourcesDeleted: keepSources ? 0 : sources.length,
    };
  }

  exportSnapshot(): WorkspaceSnapshot {
    return {
      version: 1,
      topics: sortTopics(this.readTopics()),
    };
  }

  importSnapshot(
    incoming: WorkspaceSnapshot | ResearchTopic[],
    mode: "replace" | "merge" = "replace",
  ): { topics: ResearchTopic[]; importedCount: number } {
    const rawList = Array.isArray(incoming)
      ? incoming
      : Array.isArray(incoming?.topics)
        ? incoming.topics
        : null;
    if (!rawList) {
      throw new Error("Invalid workspace JSON: expected an array or { topics: [...] }.");
    }
    const ts = nowIso();
    const sanitized = rawList.map((item) => sanitizeTopic(item, ts));

    if (mode === "replace") {
      this.writeTopics(sanitized);
      return { topics: sortTopics(sanitized), importedCount: sanitized.length };
    }

    const existing = this.readTopics();
    const byId = new Map(existing.map((t) => [t.id, t]));
    for (const topic of sanitized) {
      byId.set(topic.id, topic);
    }
    const merged = [...byId.values()];
    this.writeTopics(merged);
    return { topics: sortTopics(merged), importedCount: sanitized.length };
  }
}
