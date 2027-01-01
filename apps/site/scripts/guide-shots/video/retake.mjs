// The pictures of the guide of Video taken from another branch, where the demo is *Antigone* (from apps/site):
//   node scripts/guide-shots/video/retake.mjs                 (all, from origin/claude/demo-classici)
//   node scripts/guide-shots/video/retake.mjs sera- versioni  (only some)
//   BRANCH=origin/other node scripts/guide-shots/video/retake.mjs
// When that demo is in `main` this is no longer needed: `node scripts/guide-shots/shots.mjs video`.
import { execFileSync } from "node:child_process";
import { cpSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const branch = process.env.BRANCH ?? "origin/claude/demo-classici";
const site = fileURLToPath(new URL("../../../", import.meta.url));
const tree = join(mkdtempSync(join(tmpdir(), "video-shots-")), "tree");
const sh = (cmd, args, cwd = site) => execFileSync(cmd, args, { cwd, stdio: "inherit" });

sh("git", ["worktree", "add", "--detach", tree, branch]);
try {
  const there = join(tree, "apps/site");
  sh("pnpm", ["install", "--frozen-lockfile", "--prefer-offline"], tree);
  cpSync(join(site, "scripts/guide-shots"), join(there, "scripts/guide-shots"), { recursive: true });
  const pictures = "public/guide/video";
  cpSync(join(site, "public/guide"), join(there, "public/guide"), { recursive: true });
  try {
    sh(process.execPath, ["scripts/guide-shots/shots.mjs", "video", ...process.argv.slice(2)], there);
  } finally {
    cpSync(join(there, pictures), join(site, pictures), { recursive: true });
  }
} finally {
  sh("git", ["worktree", "remove", "--force", tree]);
  rmSync(join(tree, ".."), { recursive: true, force: true });
}
