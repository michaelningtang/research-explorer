#!/usr/bin/env node
/**
 * Zero-dependency CLI for Technology Research Explorer.
 * Manages topics, artifacts, notes, search, markdown export, and topic merging
 * against the same JSON workspace schema used by the MCP App server.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const DEFAULT_DATA_PATH = path.resolve(
  process.env.RESEARCH_DATA_PATH ||
    (process.env.PLUGIN_DATA
      ? path.join(process.env.PLUGIN_DATA, "research-explorer.json")
      : path.join(os.homedir(), ".research-explorer", "research-explorer.json")),
);

const nowIso = () => new Date().toISOString();
const makeId = (prefix) => `${prefix}_${crypto.randomBytes(5).toString("hex")}`;

function normalizeTags(tags) {
  if (!tags) return [];
  const arr = Array.isArray(tags) ? tags : String(tags).split(",");
  const seen = new Set();
  const out = [];
  for (const raw of arr) {
    const cleaned = String(raw).trim().replace(/^#/, "");
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(cleaned);
    }
  }
  return out;
}

function createSeedTopics() {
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
          content:
            "package research:plugin@0.1.0;\n\ninterface host-kv {\n  get: func(key: string) -> option<string>;\n}\n\nworld analyzer {\n  import host-kv;\n  export analyze: func(payload: string) -> result<string, string>;\n}",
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
          body: "Several security findings around Spectre mitigations and linear-memory guard pages directly overlap with our WebAssembly Component Model topic — consider merging if we unify our runtime evaluation.",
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

function loadStore(filePath, seedIfMissing = true) {
  if (fs.existsSync(filePath)) {
    const parsed = JSON.parse(fs.readFileSync(filePath, "utf-8"));
    return Array.isArray(parsed.topics) ? parsed.topics : [];
  }
  const topics = seedIfMissing ? createSeedTopics() : [];
  saveStore(filePath, topics);
  return topics;
}

function saveStore(filePath, topics) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmp = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify({ version: 1, topics }, null, 2), "utf-8");
  fs.renameSync(tmp, filePath);
}

function parseFlags(argv) {
  const flags = {};
  const positional = [];
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg.startsWith("--")) {
      const key = arg.slice(2);
      const next = argv[i + 1];
      if (!next || next.startsWith("--")) {
        flags[key] = true;
      } else {
        flags[key] = next;
        i++;
      }
    } else {
      positional.push(arg);
    }
  }
  return { flags, positional };
}

function requireTopic(topics, id) {
  const t = topics.find((item) => item.id === id);
  if (!t) throw new Error(`Topic not found: "${id}"`);
  return t;
}

function main() {
  const [command, ...rest] = process.argv.slice(2);
  const { flags } = parseFlags(rest);
  const dataPath = path.resolve(flags.data || DEFAULT_DATA_PATH);
  const topics = loadStore(dataPath, flags.empty !== true);
  const ts = nowIso();

  switch (command) {
    case "list": {
      const q = flags.query ? String(flags.query).toLowerCase() : "";
      const status = flags.status ? String(flags.status) : "";
      const tag = flags.tag ? String(flags.tag).toLowerCase().replace(/^#/, "") : "";
      const filtered = topics.filter((t) => {
        if (status && t.status !== status) return false;
        if (tag && !t.tags.some((tg) => tg.toLowerCase() === tag)) return false;
        if (q && !JSON.stringify(t).toLowerCase().includes(q)) return false;
        return true;
      });
      console.log(JSON.stringify({ topics: filtered }, null, 2));
      break;
    }

    case "get": {
      const topic = requireTopic(topics, String(flags.topic || ""));
      console.log(JSON.stringify(topic, null, 2));
      break;
    }

    case "create-topic": {
      const title = String(flags.title || "").trim();
      if (!title) throw new Error("--title is required");
      const topic = {
        id: makeId("topic"),
        title,
        summary: String(flags.summary || "").trim(),
        status: flags.status || "exploring",
        tags: normalizeTags(flags.tags),
        pinned: Boolean(flags.pinned),
        artifacts: [],
        notes: [],
        mergedFrom: [],
        createdAt: ts,
        updatedAt: ts,
      };
      topics.push(topic);
      saveStore(dataPath, topics);
      console.log(JSON.stringify(topic, null, 2));
      break;
    }

    case "update-topic": {
      const topic = requireTopic(topics, String(flags.topic || ""));
      if (flags.title !== undefined) topic.title = String(flags.title).trim();
      if (flags.summary !== undefined) topic.summary = String(flags.summary).trim();
      if (flags.status !== undefined) topic.status = String(flags.status);
      if (flags.tags !== undefined) topic.tags = normalizeTags(flags.tags);
      if (flags.pinned !== undefined) topic.pinned = flags.pinned === true || flags.pinned === "true";
      topic.updatedAt = ts;
      saveStore(dataPath, topics);
      console.log(JSON.stringify(topic, null, 2));
      break;
    }

    case "delete-topic": {
      const id = String(flags.topic || "");
      const idx = topics.findIndex((t) => t.id === id);
      if (idx === -1) throw new Error(`Topic not found: "${id}"`);
      const [removed] = topics.splice(idx, 1);
      saveStore(dataPath, topics);
      console.log(JSON.stringify({ deleted: removed.id, title: removed.title }, null, 2));
      break;
    }

    case "add-artifact": {
      const topic = requireTopic(topics, String(flags.topic || ""));
      const title = String(flags.title || "").trim();
      if (!title) throw new Error("--title is required");
      const artifact = {
        id: makeId("art"),
        type: flags.type || "article",
        title,
        url: flags.url ? String(flags.url).trim() : undefined,
        summary: flags.summary ? String(flags.summary).trim() : undefined,
        content: flags.content ? String(flags.content).trim() : undefined,
        tags: normalizeTags(flags.tags),
        createdAt: ts,
        updatedAt: ts,
      };
      topic.artifacts.unshift(artifact);
      topic.updatedAt = ts;
      saveStore(dataPath, topics);
      console.log(JSON.stringify(artifact, null, 2));
      break;
    }

    case "add-note": {
      const topic = requireTopic(topics, String(flags.topic || ""));
      const title = String(flags.title || "").trim();
      if (!title) throw new Error("--title is required");
      const note = {
        id: makeId("note"),
        title,
        body: String(flags.body || "").trim(),
        pinned: Boolean(flags.pinned),
        tags: normalizeTags(flags.tags),
        createdAt: ts,
        updatedAt: ts,
      };
      topic.notes.unshift(note);
      topic.notes.sort((a, b) => Number(b.pinned) - Number(a.pinned));
      topic.updatedAt = ts;
      saveStore(dataPath, topics);
      console.log(JSON.stringify(note, null, 2));
      break;
    }

    case "merge": {
      const target = requireTopic(topics, String(flags.target || ""));
      const sourceIds = String(flags.sources || "")
        .split(",")
        .map((s) => s.trim())
        .filter((id) => id && id !== target.id);
      if (sourceIds.length === 0) {
        throw new Error("--sources must specify one or more source topic IDs");
      }
      const sources = sourceIds.map((id) => requireTopic(topics, id));
      const appendSummaries = flags["no-append-summaries"] !== true;
      const keepSources = Boolean(flags["keep-sources"]);

      const existingUrls = new Set(
        target.artifacts.map((a) => a.url?.trim().toLowerCase()).filter(Boolean),
      );
      const summaryParts = target.summary ? [target.summary] : [];
      const combinedTags = [...target.tags];
      let totalArts = 0;
      let totalNotes = 0;

      for (const source of sources) {
        combinedTags.push(...source.tags);
        let movedArts = 0;
        for (const art of source.artifacts) {
          const norm = art.url?.trim().toLowerCase();
          if (norm && existingUrls.has(norm)) {
            const existing = target.artifacts.find(
              (a) => a.url?.trim().toLowerCase() === norm,
            );
            if (existing) {
              existing.tags = normalizeTags([...existing.tags, ...art.tags]);
              existing.updatedAt = ts;
            }
            continue;
          }
          if (norm) existingUrls.add(norm);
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
        totalArts += movedArts;
        totalNotes += movedNotes;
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
        if (source.mergedFrom?.length) {
          target.mergedFrom.push(...source.mergedFrom);
        }
      }

      if (flags["new-title"]) target.title = String(flags["new-title"]).trim();
      if (flags["new-summary"]) {
        target.summary = String(flags["new-summary"]).trim();
      } else if (appendSummaries) {
        target.summary = summaryParts.join("\n\n");
      }
      target.tags = normalizeTags(combinedTags);
      target.notes.sort((a, b) => Number(b.pinned) - Number(a.pinned));
      target.updatedAt = ts;

      const remaining = keepSources
        ? topics.map((t) =>
            sourceIds.includes(t.id) ? { ...t, status: "archived", updatedAt: ts } : t,
          )
        : topics.filter((t) => !sourceIds.includes(t.id));

      saveStore(dataPath, remaining);
      console.log(
        JSON.stringify(
          {
            targetTopic: target,
            artifactsMoved: totalArts,
            notesMoved: totalNotes,
            sourcesArchived: keepSources ? sources.length : 0,
            sourcesDeleted: keepSources ? 0 : sources.length,
          },
          null,
          2,
        ),
      );
      break;
    }

    default: {
      console.error(
        "Usage: node explorer-cli.mjs <list|get|create-topic|update-topic|delete-topic|add-artifact|add-note|merge> [--data <path>] [options]",
      );
      process.exit(1);
    }
  }
}

main();
