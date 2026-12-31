import {cp, mkdir, readFile, writeFile} from "node:fs/promises";
import {resolve} from "node:path";

const output = resolve(process.argv[2] || "dist");
const vendor = resolve(output, "vendor");
await mkdir(vendor, {recursive: true});
for (const name of ["studio.css", "studio.js", "profiles.js", "pdf.js", "projects.js", "mark.svg"]) {
  await cp(resolve("reports", name), resolve(output, name));
}
await cp(resolve("reports", "index.html"), resolve(output, "pdf-workspace.html"));
for (const name of ["index.html", "design.css", "publication.css", "design.js", "design-data.js", "report-layout.js", "standard-data.js", "standard-ui.js", "highland.webp"]) {
  await cp(resolve("design", name), resolve(output, name));
}
for(const name of ["folio.js","folio-source.js","folio-engine.js","folio-print.css","folio.css","folio-sample.js","folio-plan.js"]){
  await cp(resolve("design",name),resolve(output,name));
}
const pdfjs = "node_modules/pdfjs-dist";
const pdfLib = "node_modules/pdf-lib";
for (const [from, to] of [
  [pdfjs + "/build/pdf.min.mjs", "pdf.mjs"],
  [pdfjs + "/build/pdf.worker.min.mjs", "pdf.worker.mjs"],
  [pdfjs + "/LICENSE", "LICENSE-pdfjs.txt"],
  [pdfLib + "/dist/pdf-lib.esm.min.js", "pdf-lib.mjs"],
  [pdfLib + "/LICENSE.md", "LICENSE-pdf-lib.txt"],
  ["node_modules/fflate/esm/browser.js", "fflate.mjs"],
  ["node_modules/fflate/LICENSE", "LICENSE-fflate.txt"],
]) await cp(from, resolve(vendor, to));
for (const directory of ["cmaps", "standard_fonts", "wasm", "iccs"]) {
  await cp(resolve(pdfjs, directory), resolve(vendor, directory), {recursive: true});
}
for (const name of ["pdf.mjs", "pdf.worker.mjs", "pdf-lib.mjs"]) {
  const path = resolve(vendor, name);
  const code = await readFile(path, "utf8");
  await writeFile(path, code.replace(/^\/\/# sourceMappingURL=.*$/gm, ""));
}
await writeFile(resolve(output, ".nojekyll"), "");
console.log("Static workspace built at " + output);
