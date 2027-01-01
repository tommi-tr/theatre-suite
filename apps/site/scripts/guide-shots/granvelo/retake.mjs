// The pictures of the guide of Granvelo taken from other branches: the Beta it describes, with the demo *Antigone* (from apps/site):
//   node scripts/guide-shots/granvelo/retake.mjs                 (all)
//   node scripts/guide-shots/granvelo/retake.mjs sera- versioni  (only some)
//   BRANCH=origin/other DEMO=origin/another node scripts/guide-shots/granvelo/retake.mjs
// When both are in `main` this is no longer needed: `node scripts/guide-shots/shots.mjs granvelo`.
import { execFileSync } from "node:child_process";
import { cpSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const branch = process.env.BRANCH ?? "origin/claude/kind-feynman-6yc7nw";
const demo = process.env.DEMO ?? "origin/claude/demo-classici";
const site = fileURLToPath(new URL("../../../", import.meta.url));
const tree = join(mkdtempSync(join(tmpdir(), "granvelo-shots-")), "tree");
const sh = (cmd, args, cwd = site) => execFileSync(cmd, args, { cwd, stdio: "inherit" });

sh("git", ["worktree", "add", "--detach", tree, branch]);
try {
  const there = join(tree, "apps/site");
  // Only the example show is taken from the other branch.
  sh("git", ["checkout", demo, "--", "apps/granvelo/src/model/demo.ts"], tree);
  sh("pnpm", ["install", "--frozen-lockfile", "--prefer-offline"], tree);
  cpSync(join(site, "scripts/guide-shots"), join(there, "scripts/guide-shots"), { recursive: true });
  const pictures = "public/guide/granvelo";
  cpSync(join(site, "public/guide"), join(there, "public/guide"), { recursive: true });
  try {
    sh(process.execPath, ["scripts/guide-shots/shots.mjs", "granvelo", ...process.argv.slice(2)], there);
  } finally {
    cpSync(join(there, pictures), join(site, pictures), { recursive: true });
  }
} finally {
  sh("git", ["worktree", "remove", "--force", tree]);
  rmSync(join(tree, ".."), { recursive: true, force: true });
}
