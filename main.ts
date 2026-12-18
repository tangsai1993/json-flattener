// Flatten nested JSON objects into a dotted-column CSV table.
//
// Usage: node main.ts < input.json
// Input:  a JSON array of objects.
// Output: CSV with lexicographically sorted dotted column names in the
//         header row, input row order preserved, arrays kept as compact
//         JSON strings, null/missing fields as empty strings, and
//         RFC 4180 quoting for fields with commas, quotes or newlines.
// When MAKEFUN_INPUT_DIR / MAKEFUN_OUTPUT_DIR are set, every *.in file in
// the input directory is converted to the matching *.out file instead.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

type Row = Record<string, string>;

function flattenInto(value: unknown, prefix: string, row: Row, columns: Set<string>): void {
  if (value !== null && typeof value === "object" && !Array.isArray(value)) {
    const keys = Object.keys(value as Record<string, unknown>);
    if (keys.length === 0) {
      if (prefix) {
        row[prefix] = "";
        columns.add(prefix);
      }
      return;
    }
    for (const key of keys) {
      const child = (value as Record<string, unknown>)[key];
      flattenInto(child, prefix ? `${prefix}.${key}` : key, row, columns);
    }
    return;
  }
  row[prefix] =
    value === null || value === undefined
      ? ""
      : Array.isArray(value)
        ? JSON.stringify(value)
        : String(value);
  columns.add(prefix);
}

function csvField(text: string): string {
  const needsQuoting = text.includes(",") || text.includes('"') || text.includes("\n") || text.includes("\r");
  return needsQuoting ? `"${text.replaceAll('"', '""')}"` : text;
}

function convert(text: string): string {
  const data = JSON.parse(text) as unknown[];
  const rows: Row[] = [];
  const columns = new Set<string>();
  for (const item of data) {
    const row: Row = {};
    flattenInto(item, "", row, columns);
    rows.push(row);
  }
  const header = [...columns].sort();
  const lines = [header.map(csvField).join(",")];
  for (const row of rows) {
    lines.push(header.map((col) => csvField(row[col] ?? "")).join(","));
  }
  return lines.join("\n") + "\n";
}

const inDir = process.env.MAKEFUN_INPUT_DIR;
const outDir = process.env.MAKEFUN_OUTPUT_DIR;
let handled = false;
if (inDir && existsSync(inDir)) {
  const names = readdirSync(inDir)
    .filter((f) => f.endsWith(".in"))
    .sort();
  if (names.length > 0) {
    mkdirSync(outDir || "/output", { recursive: true });
    for (const name of names) {
      const result = convert(readFileSync(join(inDir, name), "utf8"));
      writeFileSync(join(outDir || "/output", `${name.slice(0, -3)}.out`), result);
    }
    handled = true;
  }
}
if (!handled) {
  process.stdout.write(convert(readFileSync(0, "utf8")));
}
