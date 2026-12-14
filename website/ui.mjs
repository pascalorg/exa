const paths = {
  right: "M4 12h16m-7-7 7 7-7 7",
  down: "M12 4v16m-7-7 7 7 7-7",
  up: "M12 20V4m-7 7 7-7 7 7",
  arrow: "M5 19 19 5M6 5h13v13",
  download: "M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5",
  moon: "M21 13a9 9 0 1 1-10-10 7.5 7.5 0 0 0 10 10Z",
  sun: "M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19m0-14-1.5 1.5m-11 11L5 19",
  menu: "M3 7h18M3 17h18",
  close: "M5 5l14 14M19 5 5 19",
  copy: "M10 9h9q2 0 2 2v8q0 2-2 2h-9q-2 0-2-2v-8q0-2 2-2ZM15 5V4q0-1-1-1H4Q3 3 3 4v10q0 1 1 1h1",
  check: "M4 12l5 5L20 6",
  terminal: "m4 6 6 6-6 6m9-1h7",
  agent: "M10 3Q10 11 2 12q8 1 8 9 1-8 9-9-8-1-9-9ZM19 2v6m-3-3h6",
  code: "m7 7-5 5 5 5m10-10 5 5-5 5M14 4l-4 16",
  contacts:
    "M15 21v-2a6 5 0 0 0-12 0v2m10-14a4 4 0 1 1-8 0 4 4 0 1 1 8 0m3-4q6 4 0 8m1 3q5 1 5 6",
  bank: "M2 8 12 3l10 5v1H2zm3 4v6m5-6v6m4-6v6m5-6v6M2 21h20",
  payment: "M4 5h16q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V7q0-2 2-2ZM2 10h20M6 15h3",
  health: "M2 12h5l3-9 4 18 3-9h5",
  hosting: "M12 3 2 20h20z",
  posts: "M3 4h18v13H9l-6 4zM7 9h10m-10 4h5",
  bim: "m12 2 10 5v10l-10 5-10-5V7zM2 7l10 5 10-5M12 12v10",
  plus: "M4 12h16M12 4v16",
  chevron: "m9 6 6 6-6 6",
  book: "M12 6c-3-2-6-2-10-2v15q6 0 10 2 4-2 10-2V4q-6 0-10 2v15",
};
export function icon(name, size = 18) {
  if (!paths[name]) throw Error(name);
  return `<svg aria-hidden="true" class="icon i-${name}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[name]}"/></svg>`;
}
export function escape(s) {
  return s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}
export const copy = `<button class="copy" aria-label="Copy to clipboard">${icon("copy", 16)}${icon("check", 16)}<span>Copy</span></button>`;
export function code(text) {
  return `<div class="code">${copy}<pre tabindex="0"><code>${escape(text)}</code></pre></div>`;
}
function logo(home) {
  return `<a href="${home}" class="brand" aria-label="EXA home"><img src="assets/mark.svg" width="38" height="30" alt=""><span>EXA</span></a>`;
}
export function layout(title, content, pkg, homepage = false) {
  const home = homepage ? "#top" : "index.html",
    link = homepage ? "" : "index.html";
  return `<!doctype html>
<html lang="en" id="top">
<head>
 <meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
 <title>${escape(title)}</title>
 <meta property="og:title" content="${escape(title)}">
 <meta property="og:image" content="https://raw.githubusercontent.com/pascalorg/exa/main/.github/hero.png">
 <meta name="twitter:card" content="summary_large_image">
 <meta name="description" content="Plan a full account export with EXA. Take your files, settings and history with you. Check what’s missing before you switch services.">
 <link rel="icon" type="image/svg+xml" href="assets/mark.svg">
 <link rel="preload" href="assets/geist.woff2" as="font" type="font/woff2" crossorigin>
 ${homepage ? '<script defer src="assets/transfer.js"></script>' : ""}
 <script src="assets/theme.js"></script><link rel="stylesheet" href="assets/style.css">
 <script defer src="assets/site.js"></script>
</head>
<body>
 <a class="skip" href="#main">Skip to content</a>
 <header><div class="bar">
  ${logo(home)}
  <nav aria-label="Main navigation" id="main-nav">
    <a href="${link}#examples">Examples</a><a href="${link}#skills">Agent skills</a><a href="knowledge.html">Knowledge base</a><a href="docs.html">Docs ${icon("arrow", 14)}</a>
  </nav>
  <div class="tools"><button id="theme" aria-label="Switch color theme">${icon("moon", 21)}${icon("sun", 21)}</button>
   <a class="button small github" href="https://github.com/pascalorg/exa" aria-label="GitHub" title="EXA on GitHub"><svg aria-hidden="true" width="19" height="19" fill="currentColor"><use href="assets/brands.svg#github"></use></svg><span>GitHub</span></a>
   <a href="${link}#start" class="button small">Get started ${icon("right", 17)}</a>
  <button class="menu" aria-expanded="false" aria-controls="main-nav" aria-label="Menu">${icon("menu", 22)}${icon("close", 22)}</button></div>
 </div></header>
 <main id="main">${content}</main>
 <footer><div class="bar">${logo(home)}<span>v${pkg.version} &nbsp; / &nbsp; <a href="license.txt">MIT License</a></span>
   <a href="https://github.com/pascalorg/exa">GitHub ${icon("arrow", 14)}</a><a href="contribute.html">Contribute</a><a href="llms.txt">llms.txt</a><a href="assets/brands.txt">Logo credits</a><a href="${pkg.source}" download>Source code</a><a href="docs.html#try-it">Manual install</a><a href="#top" aria-label="Back to top">${icon("up")}</a>
 </div></footer>
 <div id="message" role="status" class="sr-only"></div>
</body></html>`;
}
