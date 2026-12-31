import {cp, mkdir, readFile, writeFile} from "node:fs/promises";
import {resolve} from "node:path";
import {createHash} from "node:crypto";

const output = resolve(process.argv[2] || "dist");
const vendor = resolve(output, "vendor");
await mkdir(vendor, {recursive: true});
for (const name of ["studio.css", "studio.js", "profiles.js", "pdf.js", "projects.js", "mark.svg"]) {
  await cp(resolve("reports", name), resolve(output, name));
}
await cp(resolve("reports", "index.html"), resolve(output, "pdf-workspace.html"));
for (const name of ["design.css", "publication.css", "design-data.js", "report-layout.js", "standard-data.js", "standard-ui.js", "highland.webp","river.webp","city.webp","solar.webp","book-scan.js"]) {
  await cp(resolve("design", name), resolve(output, name));
}
for(const name of ["folio-source.js","folio-engine.js","folio-print.css","folio.css","folio-sample.js","folio-plan.js"]){
  await cp(resolve("design",name),resolve(output,name));
}
// The page measurements depend on both stylesheets. Ship them in the same
// response as the editor, including when a cached shell loads folio.js directly.
const source = name => readFile(resolve("design",name),"utf8");
const fingerprint = code => createHash("sha256").update(code).digest("hex").slice(0,12);
const [print, editor, folio, app, shell] = await Promise.all(
  ["folio-print.css","folio.css","folio.js","design.js","index.html"].map(source)
);
const inline = (code, marker, value) => {
  if (!code.includes(marker) || !value.trim()) throw Error("Invalid build input: " + marker);
  return code.replace(marker, () => value);
};
const bundle = inline(folio, "/* BUILD_FOLIO_CSS */ null", JSON.stringify({print,editor}));
let versioned = app, page = shell;
for (const name of ["design.css","publication.css","design-data.js","report-layout.js","book-scan.js"]) {
  const url = "./"+name, stamp = url+"?v="+fingerprint(await source(name));
  versioned = versioned.replaceAll(url, stamp);
  page = page.replaceAll(url,stamp);
}
const entry = inline(versioned, '"./folio.js"', '"./folio.js?v='+fingerprint(bundle)+'"');
const html = inline(page, 'src="./design.js"', 'src="./design.js?v='+fingerprint(entry)+'"');
await writeFile(resolve(output,"folio.js"),bundle);
await writeFile(resolve(output,"design.js"),entry);
await writeFile(resolve(output,"index.html"),html);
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
