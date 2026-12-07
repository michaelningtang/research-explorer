import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { ResearchStore } from "../src/server/store.ts";
import { computeMergePreview, topicToMarkdown } from "../src/shared/utils.ts";

function makeTempStore(seedIfMissing = true): { store: ResearchStore; dir: string } {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "re-store-test-"));
  const filePath = path.join(dir, "workspace.json");
  return { store: new ResearchStore({ filePath, seedIfMissing }), dir };
}

describe("ResearchStore", () => {
  it("seeds 3 starter topics on first read and persists atomically", () => {
    const { store, dir } = makeTempStore(true);
    try {
      const topics = store.listTopics();
      assert.equal(topics.length, 3);
      assert.ok(fs.existsSync(store.filePath));
      assert.equal(topics[0].id, "topic_wasm_cm");
      assert.equal(topics[0].pinned, true);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("supports full CRUD for topics, artifacts, and notes", () => {
    const { store, dir } = makeTempStore(false);
    try {
      assert.equal(store.listTopics().length, 0);

      const created = store.createTopic({
        title: "WebGPU Compute Shaders",
        summary: "Exploring WGSL subgroup operations.",
        status: "active",
        tags: ["#gpu", "WGSL", "gpu"],
        pinned: true,
      });
      assert.deepEqual(created.tags, ["gpu", "WGSL"]);
      assert.equal(created.pinned, true);

      const { artifact } = store.addArtifact(created.id, {
        type: "doc",
        title: "WGSL Specification",
        url: "https://www.w3.org/TR/WGSL/",
        summary: "Official W3C WGSL spec",
        tags: ["spec"],
      });
      assert.equal(artifact.type, "doc");

      const { note } = store.addNote(created.id, {
        title: "Shared memory bank conflicts",
        body: "Pad workgroup arrays to avoid **32-bank** collisions.",
        pinned: true,
        tags: ["perf"],
      });
      assert.equal(note.pinned, true);

      const updated = store.updateTopic(created.id, { status: "synthesizing" });
      assert.equal(updated.status, "synthesizing");

      const fetched = store.getTopic(created.id);
      assert.equal(fetched.artifacts.length, 1);
      assert.equal(fetched.notes.length, 1);

      const md = topicToMarkdown(fetched);
      assert.match(md, /# WebGPU Compute Shaders/);
      assert.match(md, /WGSL Specification/);
      assert.match(md, /Shared memory bank conflicts/);

      store.deleteArtifact(created.id, artifact.id);
      store.deleteNote(created.id, note.id);
      const afterDeletes = store.getTopic(created.id);
      assert.equal(afterDeletes.artifacts.length, 0);
      assert.equal(afterDeletes.notes.length, 0);

      const removed = store.deleteTopic(created.id);
      assert.equal(removed.deletedId, created.id);
      assert.equal(store.listTopics().length, 0);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("merges overlapping topics with URL deduplication, tag merging, provenance, and lineage", () => {
    const { store, dir } = makeTempStore(true);
    try {
      // Add a duplicate URL artifact to the source topic with an extra tag
      store.addArtifact("topic_edge_sandboxes", {
        type: "repo",
        title: "Wasmtime (duplicate URL)",
        url: "https://github.com/bytecodealliance/wasmtime",
        tags: ["sandbox", "isolation"],
      });

      const targetBefore = store.getTopic("topic_wasm_cm");
      const sourceBefore = store.getTopic("topic_edge_sandboxes");
      const preview = computeMergePreview(targetBefore, [sourceBefore]);
      assert.equal(preview.duplicateArtifacts, 1);
      assert.equal(preview.incomingArtifacts, 1); // Firecracker paper
      assert.equal(preview.incomingNotes, 1);

      const res = store.mergeTopics({
        targetTopicId: "topic_wasm_cm",
        sourceTopicIds: ["topic_edge_sandboxes"],
        newTitle: "WebAssembly & Edge Runtime Sandboxing",
        appendSummaries: true,
        keepSources: false,
      });

      assert.equal(res.artifactsMoved, 1);
      assert.equal(res.artifactsDeduplicated, 1);
      assert.equal(res.notesMoved, 1);
      assert.equal(res.sourcesDeleted, 1);
      assert.equal(res.sourcesArchived, 0);

      const merged = store.getTopic("topic_wasm_cm");
      assert.equal(merged.title, "WebAssembly & Edge Runtime Sandboxing");
      assert.equal(merged.artifacts.length, 4);
      assert.equal(merged.notes.length, 2);
      assert.equal(merged.mergedFrom.length, 1);
      assert.equal(
        merged.mergedFrom[0].sourceTopicTitle,
        "Edge Runtime Sandboxing (Isolates & MicroVMs)",
      );

      // Deduplicated artifact should have merged tags
      const wasmtime = merged.artifacts.find((a) => a.id === "art_wasmtime");
      assert.ok(wasmtime);
      assert.ok(wasmtime.tags.includes("sandbox"));
      assert.ok(wasmtime.tags.includes("isolation"));

      // Transferred artifact & note should carry provenance badge
      const firecracker = merged.artifacts.find((a) => a.id === "art_firecracker");
      assert.equal(
        firecracker?.originTopicTitle,
        "Edge Runtime Sandboxing (Isolates & MicroVMs)",
      );

      // Source topic should be removed
      assert.equal(store.listTopics().length, 2);
      assert.throws(() => store.getTopic("topic_edge_sandboxes"));
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("archives source topics and assigns fresh IDs when keepSources=true", () => {
    const { store, dir } = makeTempStore(true);
    try {
      const res = store.mergeTopics({
        targetTopicId: "topic_wasm_cm",
        sourceTopicIds: ["topic_edge_sandboxes"],
        keepSources: true,
      });
      assert.equal(res.sourcesArchived, 1);
      assert.equal(res.sourcesDeleted, 0);

      const archived = store.getTopic("topic_edge_sandboxes");
      assert.equal(archived.status, "archived");
      assert.equal(archived.artifacts.length, 1);

      const target = store.getTopic("topic_wasm_cm");
      const copiedFirecracker = target.artifacts.find((a) => a.title.includes("Firecracker"));
      assert.ok(copiedFirecracker);
      assert.notEqual(copiedFirecracker.id, "art_firecracker");
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("exports and imports workspace snapshots cleanly", () => {
    const { store, dir } = makeTempStore(true);
    try {
      const snapshot = store.exportSnapshot();
      assert.equal(snapshot.version, 1);
      assert.equal(snapshot.topics.length, 3);

      const { store: store2, dir: dir2 } = makeTempStore(false);
      try {
        const res = store2.importSnapshot(snapshot, "replace");
        assert.equal(res.importedCount, 3);
        assert.equal(store2.listTopics().length, 3);
      } finally {
        fs.rmSync(dir2, { recursive: true, force: true });
      }
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
