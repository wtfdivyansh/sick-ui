import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import ts from "typescript";

const read = file => readFileSync(file, "utf8");
const json = file => JSON.parse(read(file));
const registry = json("registry.json");
const names = new Set();
const paths = new Set();
const outputs = new Set(["registry.json"]);

for (const item of registry.items) {
  assert.match(item.name, /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
  assert(!names.has(item.name), "Duplicate item " + item.name);
  names.add(item.name);
  outputs.add(item.name + ".json");
  const built = json("public/r/" + item.name + ".json");
  assert.equal(built.name, item.name);
  assert.equal(built.files.length, item.files.length);
  const files = new Set(item.files.map(f => f.path));
  assert(files.size && files.size === item.files.length, item.name);
  const packages = new Set(["react", "react-dom", ...item.dependencies.map(p => p.replace(/@[^@/]+$/, ""))]);

  for (const file of item.files) {
    assert.match(file.path, /^src\/[a-zA-Z0-9_/-]+\.tsx?$/);
    assert.equal(file.target, "@ui/sick-ui/" + file.path.slice(4));
    paths.add(file.path);
    const code = read(file.path);
    const output = built.files.find(f => f.path === file.path);
    assert.equal(output.target, file.target);
    assert(output.content === code, "Outdated source " + file.path);
    const ast = ts.createSourceFile(file.path, code, ts.ScriptTarget.Latest);
    function check(node) {
      const spec = ts.isImportDeclaration(node) || ts.isExportDeclaration(node)
        ? node.moduleSpecifier
        : ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword
          ? node.arguments[0] : undefined;
      if (spec && ts.isStringLiteral(spec)) {
        const key = spec.text;
        if (key.startsWith(".")) {
          const base = path.posix.join(path.posix.dirname(file.path), key);
          assert([".tsx", ".ts", "/index.tsx", "/index.ts"].some(ext => files.has(base + ext)),
            item.name + " is missing " + base);
        } else {
          const pkg = key.split("/").slice(0, key.startsWith("@") ? 2 : 1).join("/");
          assert(packages.has(pkg), item.name + " needs " + pkg);
        }
      }
      ts.forEachChild(node, check);
    }
    check(ast);
  }
}
assert.deepEqual(new Set(readdirSync("public/r")), outputs);
assert.deepEqual(json("public/r/registry.json"), registry);
console.log("Verified", names.size, "items and", paths.size, "source files.");

// Every published source file must belong to an installable item.
const sourceFiles = readdirSync("src", { recursive: true, withFileTypes: true })
  .filter(entry => entry.isFile())
  .map(entry => path.relative(process.cwd(), path.join(entry.parentPath, entry.name)).split(path.sep).join("/"));
assert.deepEqual(new Set(sourceFiles), paths);
