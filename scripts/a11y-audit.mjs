#!/usr/bin/env node
// Audit WCAG statique : toute action Pressable et tout champ TextInput doit
// porter un libellé accessible explicite. L'analyse passe par l'AST TypeScript
// plutôt que par une regex pour éviter les faux positifs dans les chaînes.
import fs from "node:fs";
import path from "node:path";
import ts from "typescript";

const ROOTS = ["apps/mobile/src", "packages/ui/src"];
const INTERACTIVE = new Set(["Pressable", "TextInput"]);
const EXTENSIONS = new Set([".tsx"]);

function walk(directory, files = []) {
  if (!fs.existsSync(directory)) return files;
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "node_modules") continue;
      walk(full, files);
    } else if (EXTENSIONS.has(path.extname(entry.name))) {
      files.push(full);
    }
  }
  return files;
}

const violations = [];

for (const file of ROOTS.flatMap((root) => walk(root))) {
  const source = ts.createSourceFile(
    file,
    fs.readFileSync(file, "utf8"),
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX,
  );

  const visit = (node) => {
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      const tag = node.tagName.getText(source);
      if (INTERACTIVE.has(tag)) {
        const attributes = new Set(
          node.attributes.properties
            .filter(ts.isJsxAttribute)
            .map((attribute) => attribute.name.getText(source)),
        );
        if (!attributes.has("accessibilityLabel") && !attributes.has("aria-label")) {
          const { line } = source.getLineAndCharacterOfPosition(node.getStart(source));
          violations.push(`${file}:${line + 1} ${tag} sans accessibilityLabel`);
        }
      }
    }
    ts.forEachChild(node, visit);
  };

  visit(source);
}

if (violations.length > 0) {
  console.error(`Audit WCAG : ${violations.length} libellé(s) manquant(s).`);
  for (const violation of violations) console.error(`- ${violation}`);
  process.exit(1);
}

console.log("Audit WCAG : tous les Pressable et TextInput portent un libellé.");
