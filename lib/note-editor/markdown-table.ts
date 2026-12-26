import { ensureSyntaxTree, syntaxTree } from "@codemirror/language";
import type { EditorState } from "@codemirror/state";

const PARSE_TIMEOUT_MS = 100;

export interface TableCell {
  // Offsets from the start of the table
  from: number;
  to: number;
  text: string;
}

export interface MarkdownTable {
  from: number;
  to: number;
  source: string;
  columns: number;
  rows: { from: number; to: number; cells: TableCell[] }[];
}

function splitRow(line: string, offset: number): TableCell[] {
  const pipes: number[] = [];
  for (let i = 0; i < line.length; i++) {
    if (line[i] === "\\") i++;
    else if (line[i] === "|") pipes.push(i);
  }
  const start = line.length - line.trimStart().length;
  const end = line.trimEnd().length;
  const bounds = [...pipes];
  if (bounds[0] !== start) bounds.unshift(start - 1);
  if (bounds[bounds.length - 1] !== end - 1 || bounds.length === 1) bounds.push(end);

  return bounds.slice(1).map((close, index) => {
    const open = bounds[index] + 1;
    const raw = line.slice(open, close);
    const text = raw.trim();
    const lead = text ? raw.length - raw.trimStart().length : Math.min(1, raw.length);
    const from = offset + open + lead;
    return { from, to: from + text.length, text: text.replace(/\\\|/g, "|") };
  });
}

export function parseTable(source: string, from: number): MarkdownTable {
  const rows: MarkdownTable["rows"] = [];
  let offset = 0;
  source.split("\n").forEach((line, index) => {
    if (index !== 1) {
      rows.push({ from: offset, to: offset + line.length, cells: splitRow(line, offset) });
    }
    offset += line.length + 1;
  });
  return { from, to: from + source.length, source, columns: rows[0].cells.length, rows };
}

export function findTables(state: EditorState): MarkdownTable[] {
  const { doc } = state;
  const text = doc.toString();
  if (!text.includes("|")) return [];
  const tree = ensureSyntaxTree(state, doc.length, PARSE_TIMEOUT_MS) ?? syntaxTree(state);
  return tree.topNode.getChildren("Table").map((node) => {
    const from = doc.lineAt(node.from).from;
    return parseTable(text.slice(from, doc.lineAt(node.to).to), from);
  });
}

export function toCellText(text: string): string {
  return text.replace(/\s+/g, " ").trim().replace(/\|/g, "\\|");
}

export function emptyRow(columns: number): string {
  return `|${"  |".repeat(columns)}`;
}
