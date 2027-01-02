// What the generator cannot find out by itself. Every entry says why it is here.
// Texts marked `text` are in tools/licenses/texts/, copied unchanged from the project they belong to.

/** Licences that fit a program whose own code is "all rights reserved". Anything else stops the check. */
export const ACCEPTED = [
  "MIT", "Apache-2.0", "MIT-0", "0BSD", "BSD-2-Clause", "BSD-3-Clause", "ISC", "Zlib", "BSL-1.0", "Unlicense", "CC0-1.0",
  "Unicode-3.0", "CDLA-Permissive-2.0", "OFL-1.1",
  // Copyleft on its own files only: they are used unchanged, and the list says where the source is.
  "MPL-2.0",
  // NSIS compression module: its authors allow any installer to contain it (special exception at the end of its text).
  "CPL-1.0",
];

/**
 * Known licences outside ACCEPTED, waiting for a decision (docs/suite/14_licenze.md), as `name: licence`. The check names them
 * every time and goes on; the same licence on anything else still stops it. Remove the line once it is solved.
 */
export const WAITING = {};

/**
 * Works under the GPL that an app carries beside itself as separate files, read while it runs and never built into it.
 * The check wants them among the `resources` of the app, and out of its code.
 */
export const SEPARATE = {
  "Italian Writing Aids (dizionario italiano)": { license: "GPL-3.0-only", app: "bardo", folder: "dictionaries/" },
};

/** Files of PDF.js that we do not distribute: ours take their place (packages/ui/pdfjs-data.ts). */
export const PDFJS_REPLACED = ["standard_fonts/LICENSE_LIBERATION"];

/** npm packages that are dependencies but never reach what we distribute. */
export const NOT_SHIPPED = [
  /^@types\//, /^undici-types$/, /^csstype$/, // types only
  /^@napi-rs\/canvas/, // PDF.js uses it only inside Node
];

/**
 * The direct dependencies of the site: `shipped` reaches the browser of who visits (with what it depends on),
 * the others run only while building or on our server. A new dependency must be put in one of the two.
 */
export const SITE = {
  shipped: ["preact", "@vercel/analytics"],
  // Pagefind: see MANUAL. Astro leaves no code of its own in the pages. React is for the components of the apps.
  notShipped: ["astro", "pagefind", "@astrojs/vercel", "@neondatabase/serverless", "react"],
};

/** Crates published without the text of their licence: the text comes from their repository. */
export const CRATE_TEXTS = [
  [/^(objc2|block2|dispatch2)/, "objc2.txt"],
  [/^(symphonia|selectors$)/, "mpl-2.0.txt"],
  [/^webview2-com/, "webview2-rs.txt"],
  [/^alloc-stdlib$/, "rust-alloc-no-stdlib.txt"],
  [/^clipboard-win$/, "bsl-1.0.txt"],
  [/^dasp_sample$/, "dasp.txt"],
];

/** npm packages whose own licence file is missing or incomplete: the text to use instead. */
export const NPM_TEXTS = {
  // No file at all: the text of the plugins in crates.io, from the same repository.
  "@tauri-apps/plugin-clipboard-manager": "tauri.txt",
  "@tauri-apps/plugin-dialog": "tauri.txt",
  "@tauri-apps/plugin-opener": "tauri.txt",
};

const APPS = ["launcher", "bardo", "cue", "video", "diaframma", "granvelo"];
const PDFJS = "npm:pdfjs-dist/";
const pdf = (name, license, files, url) => ({ in: ["cue", "video"], name: `${name} (inside PDF.js)`, license, files: files.map((f) => PDFJS + f), url });

/** `files`: text names (tools/licenses/texts), "npm:<package>/<path>", or "repo:<path>". */
export const MANUAL = [
  // Our line icons are written by hand in packages/ui/src/icons.tsx, but many drawings are the ones of Lucide and Feather.
  { in: [...APPS, "site"], name: "Lucide and Feather icons (part of our icons)", license: "ISC AND MIT", files: ["lucide.txt"], url: "https://lucide.dev" },
  { in: APPS, name: "Rust standard library", license: "MIT OR Apache-2.0", files: ["rust.txt"], url: "https://github.com/rust-lang/rust", note: "Copyright (c) The Rust Project Contributors" },
  // Linked into the program by webview2-com-sys (Windows).
  { in: APPS, name: "Microsoft WebView2 loader (Windows)", license: "BSD-3-Clause", files: ["webview2-sdk.txt"], url: "https://www.nuget.org/packages/Microsoft.Web.WebView2" },
  // The installer itself. Nothing of these is in the installed program.
  { in: APPS, name: "NSIS (Windows installer)", license: "Zlib AND CPL-1.0", files: ["nsis.txt"], url: "https://nsis.sourceforge.io" },
  { in: APPS, name: "nsis-tauri-utils (Windows installer)", license: "Apache-2.0", files: ["apache-2.0.txt"], url: "https://github.com/tauri-apps/nsis-tauri-utils" },
  { in: ["bardo"], name: "stream-browserify (adapted, inside docx)", license: "MIT", files: ["stream-browserify.txt"], url: "https://github.com/browserify/stream-browserify" },
  {
    in: ["bardo"], name: "Italian Writing Aids (dizionario italiano)", license: "GPL-3.0-only", files: ["repo:apps/bardo/src-tauri/dictionaries/it/LICENSE"],
    url: "https://github.com/tommi-tr/theatre-suite/tree/main/apps/bardo/src-tauri/dictionaries/it", note: "Spelling dictionary, unchanged, in separate files beside the program. The address is the one of its source files.",
  },
  {
    in: ["bardo"], name: "en_GB-ise Hunspell dictionary", license: "MIT AND BSD-3-Clause", files: ["repo:apps/bardo/src-tauri/dictionaries/en/LICENSE"],
    url: "http://wordlist.aspell.net", note: "Spelling dictionary, unchanged.",
  },
  {
    in: ["bardo"], name: "en_US Hunspell dictionary", license: "MIT AND BSD-3-Clause", files: ["repo:apps/bardo/src-tauri/dictionaries/en-us/LICENSE"],
    url: "http://wordlist.aspell.net", note: "Spelling dictionary, unchanged.",
  },
  pdf("CMap resources", "BSD-3-Clause", ["cmaps/LICENSE"], "https://github.com/adobe-type-tools/cmap-resources"),
  pdf("Foxit fonts", "BSD-3-Clause", ["standard_fonts/LICENSE_FOXIT"], "https://pdfium.googlesource.com/pdfium/"),
  {
    in: ["cue", "video"], name: "Liberation Sans 2.1.5", license: "OFL-1.1", files: ["repo:packages/ui/fonts/liberation-sans/LICENSE"],
    url: "https://github.com/liberationfonts/liberation-fonts", note: "Font files, unchanged.",
  },
  {
    in: ["bardo", "cue"], name: "Source Serif 4 4.005", license: "OFL-1.1", files: ["repo:packages/ui/fonts/source-serif-4/LICENSE.md"],
    url: "https://github.com/adobe-fonts/source-serif", note: "Font files, unchanged.",
  },
  pdf("JBIG2 decoder of PDFium", "BSD-3-Clause AND Apache-2.0", ["wasm/LICENSE_JBIG2", "wasm/LICENSE_PDFJS_JBIG2"], "https://github.com/mozilla/pdf.js.jbig2"),
  pdf("OpenJPEG", "BSD-2-Clause", ["wasm/LICENSE_OPENJPEG", "wasm/LICENSE_PDFJS_OPENJPEG"], "https://github.com/mozilla/pdf.js.openjpeg"),
  pdf("qcms", "MIT", ["wasm/LICENSE_QCMS", "wasm/LICENSE_PDFJS_QCMS"], "https://github.com/mozilla/pdf.js.qcms"),
  pdf("QuickJS", "MIT", ["wasm/LICENSE_QUICKJS", "wasm/LICENSE_PDFJS_QUICKJS"], "https://github.com/mozilla/pdf.js.quickjs"),
  pdf("CGATS001 colour profile", "CC0-1.0", ["iccs/LICENSE"], "https://github.com/mozilla/pdf.js/tree/master/external/iccs"),
  { in: ["site"], name: "Pagefind", license: "MIT", files: ["pagefind.txt"], url: "https://pagefind.app" },
  { in: ["site"], name: "Snowball (inside Pagefind)", license: "BSD-3-Clause", files: ["snowball.txt"], url: "https://snowballstem.org" },
];

/** Fonts, sounds, dictionaries, films and programs kept in the repository. A new one stops the check until it is listed here. */
export const FILES = {
  "apps/bardo/src-tauri/dictionaries/": "see MANUAL",
  "packages/ui/fonts/": "see MANUAL",
  "apps/diaframma/src-tauri/sounds/output-check.ogg": "ours, synthesised by apps/diaframma/tools/make_sounds.py",
  "apps/cue/public/demo/": "ours, made for the demo",
  "apps/video/public/demo/": "ours, made for the demo",
  "crates/projection/examples/clip.mp4": "ours, a test of the CI: never distributed",
};
