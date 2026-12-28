// scripts/gen-clients.ts
// Generates typed API clients from the pinned backend contracts listed in
// contracts.lock. Clients are written into src/clients/ and must not be
// edited by hand. A breaking backend change must fail this step, not a
// runtime render.
//
// Run: npx tsx scripts/gen-clients.ts

import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const ROOT = resolve(__dirname, "..");
const LOCK = JSON.parse(
  readFileSync(resolve(ROOT, "contracts.lock"), "utf8"),
) as Record<string, string>;

async function main(): Promise<void> {
  console.log("Generating clients for:", Object.keys(LOCK));
  // TODO: fetch each backend's contracts/openapi.json at the pinned version
  // and run openapi-typescript / openapi-fetch to emit src/clients/*.ts
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
