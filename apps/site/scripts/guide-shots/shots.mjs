// Takes again the pictures of the guide of an app, doing the steps of the chapters in its real interface (from apps/site):
//   node scripts/guide-shots/shots.mjs diaframma              (all)
//   node scripts/guide-shots/shots.mjs diaframma suoni- sera  (only the ones whose name starts with these words)
// The steps of each app are in `<app>/steps.mjs`; what they share is in `lib.mjs`.
// It needs the dependencies of the apps (`pnpm install`), so it stays out of the type check of the site.
import { existsSync, readdirSync } from "node:fs";
import { album, startApp } from "./lib.mjs";

const [name, ...wanted] = process.argv.slice(2);
const steps = (app) => new URL(`./${app}/steps.mjs`, import.meta.url);
const ready = readdirSync(new URL(".", import.meta.url)).filter((app) => existsSync(steps(app)));
if (!ready.includes(name)) {
  console.error(`Which app? ${ready.join(", ")}. Example: node scripts/guide-shots/shots.mjs ${ready[0]}`);
  process.exit(1);
}
const wants = (names) => !wanted.length || names.some((n) => wanted.some((w) => n.startsWith(w) || (n.endsWith("-") && w.startsWith(n))));

const { default: register } = await import(steps(name).href);
const app = await startApp(name);
const todo = [];
/** One window after the other, for the pictures with these names (`"scaletta-"` stands for all that start like this). */
const group = (names, run) => {
  if (wants(names)) todo.push([names[0], run]);
};
try {
  register({ app, group, ...album(name, wants) });
  // Four groups at a time.
  await Promise.all(
    Array.from({ length: 4 }, async () => {
      for (let next; (next = todo.shift()); ) {
        try {
          await next[1]();
        } catch (e) {
          console.error(`FAILED ${next[0]}: ${e.message}`);
          process.exitCode = 1;
        }
      }
    }),
  );
} finally {
  await app.close();
}
