#!/usr/bin/env node
import { build } from "esbuild";
import fs from "node:fs";
import path from "node:path";

const outFile = path.resolve("dist/main.mjs");

await build({
  entryPoints: ["src/server/main.ts"],
  outfile: outFile,
  bundle: true,
  platform: "node",
  target: "node20",
  format: "esm",
  sourcemap: false,
  minify: false,
  banner: {
    js: [
      "#!/usr/bin/env node",
      'import { createRequire as __createRequire } from "node:module";',
      "const require = __createRequire(import.meta.url);",
    ].join("\n"),
  },
});

fs.chmodSync(outFile, 0o755);
console.log(`Built standalone MCP server bundle -> ${outFile}`);
