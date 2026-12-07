---
name: tech-research-explorer
description: >-
  Manage a Technology Research Explorer notebook with topics, papers, repos,
  docs, benchmarks, code snippets, structured notes, topic merging with
  provenance lineage, and AI synthesis. Use whenever the user asks to open
  their research explorer, track a technology topic, save artifacts or notes,
  merge overlapping topics, or synthesize research findings.
---

# Technology Research Explorer

Use the bundled **`research-explorer_explorer`** MCP App server (configured in `mcp_config.json`) to manage the user's persistent research notebook and open rich interactive MCP App views in Antigravity.

## Core Workflows

### 1. Opening the Interactive Explorer UI

- **Full workspace (Side Panel / Full Page):** Call `open_research_explorer`.
  - Pass optional `topicId`, `searchQuery`, `status`, `tag`, or `openMergeModal: true` to focus the view immediately.
  - Calling `open_research_explorer` again updates the open side panel tab in place.
- **Inline topic card in chat:** Call `view_research_topic` with `{ topicId }` when presenting or highlighting a single topic inline in the conversation stream.

### 2. Capturing Research Topics, Artifacts, and Notes

1. Call `list_topics` first (with optional `query`, `status`, or `tag`) to avoid creating duplicate topics.
2. Create or update topics with `create_topic` / `update_topic` (`status`: `exploring | active | synthesizing | archived`).
3. Attach references with `add_artifact` (`type`: `paper | article | repo | doc | benchmark | snippet | video | other`), capturing concise takeaways in `summary` and key code/benchmarks in `content`.
4. Record structured Markdown takeaways with `add_note` (pin key briefs with `pinned: true`).
5. After batching mutations while the user is exploring visually, call `open_research_explorer` with `topicId` so the side panel refreshes to the latest state.

### 3. Merging Overlapping Topics with Provenance

1. Call `list_topics` to review all topics, tags, and artifact/note counts.
2. If the user has not explicitly chosen target and source topics, present a clear merge plan (target topic, source topic(s), optional renamed title, and whether to delete or archive source topics) and confirm before merging.
3. Execute `merge_topics`:
   - Artifacts with matching URLs are automatically deduplicated while preserving merged tags.
   - Transferred artifacts and notes receive an `originTopicTitle` provenance badge.
   - The target topic records full merge history (including transitive merges) in `mergedFrom`.
4. Report how many artifacts were moved, how many duplicate URLs were merged, and how many notes were consolidated.

### 4. Synthesizing a Research Topic

1. Call `get_topic` with `{ topicId }` to inspect all artifacts, code snippets, notes, and merge lineage.
2. Produce a crisp synthesis covering:
   - **Executive Summary**
   - **Key Findings & Evidence** (citing specific artifacts and notes)
   - **Architectural Trade-offs**
   - **Open Questions & Recommended Next Experiments**
3. Offer to save the synthesis back to the topic via `add_note` (`pinned: true`, `tags: ["synthesis"]`) and advance its status to `synthesizing` via `update_topic`.

## CLI Fallback (Without MCP)

If the MCP server is unavailable in a headless environment, run the bundled zero-dependency CLI from this skill directory:

```bash
node scripts/explorer-cli.mjs list [--status active] [--tag wasm] [--query text]
node scripts/explorer-cli.mjs get --topic <id>
node scripts/explorer-cli.mjs create-topic --title "..." --summary "..." --tags "tag1,tag2"
node scripts/explorer-cli.mjs add-artifact --topic <id> --type paper --title "..." --url "https://..."
node scripts/explorer-cli.mjs add-note --topic <id> --title "..." --body "..." --pinned
node scripts/explorer-cli.mjs merge --target <targetId> --sources <id1,id2> [--new-title "..."] [--keep-sources]
```
