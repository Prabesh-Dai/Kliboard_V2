import { redo, undo } from "@codemirror/commands";
import {
  EditorSelection,
  EditorState,
  Prec,
  StateEffect,
  StateField,
  Transaction,
  type Extension,
} from "@codemirror/state";
import { Decoration, EditorView, WidgetType, keymap, type Command, type DecorationSet } from "@codemirror/view";
import type { WashLine } from "@/lib/changed-lines";
import { formatting, markdownParser } from "@/lib/note-editor/language";
import { emptyRow, findTables, toCellText, type MarkdownTable } from "@/lib/note-editor/markdown-table";
import { animateHeight } from "@/lib/note-editor/morph";

const TABLE_EDIT = "input.table";

type MarkdownNode = ReturnType<typeof markdownParser.parse>["topNode"];

const CELL_TAGS: Record<string, string> = {
  StrongEmphasis: "strong",
  Emphasis: "em",
  Strikethrough: "s",
  InlineCode: "code",
  Link: "span",
};
const CELL_MARKS = new Set(["EmphasisMark", "StrikethroughMark", "CodeMark", "LinkMark", "LinkTitle"]);

function appendFormatted(parent: HTMLElement, node: MarkdownNode, text: string) {
  let pos = node.from;
  for (let child = node.firstChild; child; child = child.nextSibling) {
    if (child.from > pos) parent.append(text.slice(pos, child.from));
    pos = child.to;
    const isPlainBracket = child.name === "Link" && !child.getChild("URL");
    if (CELL_MARKS.has(child.name) || (child.name === "URL" && node.name === "Link")) continue;
    if (CELL_TAGS[child.name] && !isPlainBracket) {
      const element = document.createElement(CELL_TAGS[child.name]);
      if (child.name === "Link") element.className = "cm-link";
      if (child.name === "InlineCode") element.className = "cm-code";
      appendFormatted(element, child, text);
      parent.append(element);
    } else {
      parent.append(text.slice(child.from, child.to));
    }
  }
  if (pos < node.to) parent.append(text.slice(pos, node.to));
}

const rawText = new WeakMap<HTMLElement, string>();

function showFormatted(cell: HTMLElement, text: string) {
  rawText.set(cell, text);
  const paragraph = markdownParser.parse(text).topNode.firstChild;
  cell.textContent = "";
  if (paragraph?.name === "Paragraph" && !paragraph.nextSibling) appendFormatted(cell, paragraph, text);
  else cell.textContent = text;
}

function showRaw(cell: HTMLElement) {
  const raw = rawText.get(cell) ?? "";
  if (cell.textContent === raw) return;
  cell.textContent = raw;
  placeCaret(cell);
}

function placeCaret(cell: HTMLElement) {
  const selection = cell.ownerDocument.getSelection();
  selection?.selectAllChildren(cell);
  selection?.collapseToEnd();
}

function cellPosition(cell: HTMLElement) {
  return { row: Number(cell.dataset.row), column: Number(cell.dataset.column) };
}

function toCell(target: EventTarget | null): HTMLElement | null {
  return target instanceof Element ? target.closest<HTMLElement>("[data-row]") : null;
}

const drawnBy = new WeakMap<HTMLElement, TableWidget>();

class TableWidget extends WidgetType {
  constructor(
    readonly table: MarkdownTable,
    readonly isNew: boolean
  ) {
    super();
  }

  eq(other: TableWidget) {
    return other.table.source === this.table.source;
  }

  toDOM(view: EditorView) {
    const wrap = document.createElement("div");
    wrap.className = "cm-table-wrap";
    const grid = document.createElement("table");
    grid.className = "cm-table";
    this.table.rows.forEach((row, rowIndex) => {
      const line = grid.insertRow();
      for (let column = 0; column < this.table.columns; column++) {
        const cell = document.createElement(rowIndex === 0 ? "th" : "td");
        cell.dataset.row = String(rowIndex);
        cell.dataset.column = String(column);
        cell.contentEditable = "true";
        showFormatted(cell, row.cells[column]?.text ?? "");
        line.append(cell);
      }
    });
    wrap.append(grid);
    drawnBy.set(wrap, this);
    listen(wrap, view);

    if (this.isNew) {
      const typedHeight = this.table.source.split("\n").length * view.defaultLineHeight;
      queueMicrotask(() => {
        if (!wrap.isConnected) return;
        animateHeight(wrap, typedHeight, { fade: true, onDone: () => view.requestMeasure() });
      });
    }
    return wrap;
  }

  updateDOM(wrap: HTMLElement) {
    const previous = drawnBy.get(wrap);
    if (
      previous?.table.columns !== this.table.columns ||
      previous.table.rows.length !== this.table.rows.length
    ) {
      return false;
    }
    drawnBy.set(wrap, this);
    for (const cell of wrap.querySelectorAll<HTMLElement>("[data-row]")) {
      const { row, column } = cellPosition(cell);
      const text = this.table.rows[row].cells[column]?.text ?? "";
      if (cell !== document.activeElement) {
        if (rawText.get(cell) !== text) showFormatted(cell, text);
      } else {
        rawText.set(cell, text);
        if (toCellText(cell.textContent ?? "") !== toCellText(text)) showRaw(cell);
      }
    }
    return true;
  }

  ignoreEvent() {
    return true;
  }
}

function locate(view: EditorView, wrap: HTMLElement): MarkdownTable | null {
  const widget = drawnBy.get(wrap);
  if (!widget) return null;
  const from = view.posAtDOM(wrap);
  const { source } = widget.table;
  if (view.state.sliceDoc(from, from + source.length) !== source) return null;
  return { ...widget.table, from, to: from + source.length };
}

function writeCell(view: EditorView, wrap: HTMLElement, cell: HTMLElement) {
  const table = locate(view, wrap);
  if (!table) return;
  const { row, column } = cellPosition(cell);
  const line = table.rows[row];
  const text = toCellText(cell.textContent ?? "");
  const target = line.cells[column];
  if (target) {
    if (table.source.slice(target.from, target.to) === text) return;
    view.dispatch({
      changes: { from: table.from + target.from, to: table.from + target.to, insert: text },
      userEvent: TABLE_EDIT,
    });
    return;
  }
  const cells = Array.from({ length: table.columns }, (_, index) =>
    index === column ? text : toCellText(line.cells[index]?.text ?? "")
  );
  view.dispatch({
    changes: { from: table.from + line.from, to: table.from + line.to, insert: `| ${cells.join(" | ")} |` },
    userEvent: TABLE_EDIT,
  });
}

function focusCell(view: EditorView, tableFrom: number, row: number, column: number): boolean {
  const wrap = [...view.contentDOM.querySelectorAll<HTMLElement>(".cm-table-wrap")].find(
    (element) => view.posAtDOM(element) === tableFrom
  );
  const cell = wrap?.querySelector<HTMLElement>(`[data-row="${row}"][data-column="${column}"]`);
  if (!cell) return false;
  cell.focus({ preventScroll: true });
  showRaw(cell);
  placeCaret(cell);
  cell.scrollIntoView({ block: "nearest", inline: "nearest" });
  return true;
}

function addRow(view: EditorView, table: MarkdownTable) {
  view.dispatch({
    changes: { from: table.to, insert: `\n${emptyRow(table.columns)}` },
    userEvent: TABLE_EDIT,
  });
  focusCell(view, table.from, table.rows.length, 0);
}

function removeRow(view: EditorView, table: MarkdownTable, row: number) {
  const { from, to } = table.rows[row];
  view.dispatch({ changes: { from: table.from + from - 1, to: table.from + to }, userEvent: TABLE_EDIT });
}

function removeTable(view: EditorView, table: MarkdownTable) {
  view.dispatch({
    changes: { from: table.from, to: table.to },
    selection: { anchor: table.from },
    userEvent: TABLE_EDIT,
  });
  view.focus();
}

function leaveTable(view: EditorView, table: MarkdownTable, isDown: boolean) {
  const { doc } = view.state;
  if (isDown && table.to === doc.length) {
    // Text right under a table would become its next row, so keep a blank line between
    view.dispatch({
      changes: { from: table.to, insert: "\n\n" },
      selection: { anchor: table.to + 2 },
      userEvent: TABLE_EDIT,
      scrollIntoView: true,
    });
  } else if (!isDown && table.from === 0) {
    view.dispatch({ changes: { from: 0, insert: "\n\n" }, selection: { anchor: 0 }, userEvent: TABLE_EDIT });
  } else {
    view.dispatch({ selection: { anchor: isDown ? table.to + 1 : table.from - 1 }, scrollIntoView: true });
  }
  view.focus();
}

function listen(wrap: HTMLElement, view: EditorView) {
  const travelHistory = (command: Command, table: MarkdownTable, row: number, column: number) => {
    command(view);
    // Rows coming or going redraw the grid, which drops the focused cell
    if (toCell(document.activeElement)) return;
    if (focusCell(view, table.from, row, column) || focusCell(view, table.from, row - 1, column)) return;
    view.focus();
  };

  const isRowEmpty = (table: MarkdownTable, row: number) => table.rows[row].cells.every((cell) => !cell.text);

  const pressEnter = (cell: HTMLElement) => {
    const table = locate(view, wrap);
    if (!table) return;
    const { row, column } = cellPosition(cell);
    if (row < table.rows.length - 1) {
      focusCell(view, table.from, row + 1, column);
    } else if (row > 0 && isRowEmpty(table, row)) {
      const removed = table.rows[row];
      removeRow(view, table, row);
      leaveTable(view, { ...table, to: table.to - (removed.to - removed.from + 1) }, true);
    } else {
      addRow(view, table);
    }
  };

  wrap.addEventListener("focusin", (event) => {
    const cell = toCell(event.target);
    if (cell) showRaw(cell);
  });
  wrap.addEventListener("focusout", (event) => {
    const cell = toCell(event.target);
    if (cell) showFormatted(cell, rawText.get(cell) ?? "");
  });
  wrap.addEventListener("input", (event) => {
    const cell = toCell(event.target);
    if (cell && !(event as InputEvent).isComposing) writeCell(view, wrap, cell);
  });
  wrap.addEventListener("compositionend", (event) => {
    const cell = toCell(event.target);
    if (cell) writeCell(view, wrap, cell);
  });
  wrap.addEventListener("beforeinput", (event) => {
    const cell = toCell(event.target);
    if (!cell) return;
    if (event.inputType === "insertParagraph" || event.inputType === "insertLineBreak") {
      event.preventDefault();
      pressEnter(cell);
    } else if (event.inputType.startsWith("format")) {
      event.preventDefault();
    }
  });
  wrap.addEventListener("paste", (event) => {
    event.preventDefault();
    event.stopPropagation();
    const text = (event.clipboardData?.getData("text/plain") ?? "").replace(/\s+/g, " ").trim();
    document.execCommand("insertText", false, text);
  });
  wrap.addEventListener("drop", (event) => event.preventDefault());

  wrap.addEventListener("keydown", (event) => {
    const cell = toCell(event.target);
    const table = cell && locate(view, wrap);
    if (!cell || !table || event.isComposing) return;
    const { row, column } = cellPosition(cell);
    const lastRow = table.rows.length - 1;
    const key = event.key.toLowerCase();

    if (event.ctrlKey || event.metaKey) {
      if (key === "z") travelHistory(event.shiftKey ? redo : undo, table, row, column);
      else if (key === "y") travelHistory(redo, table, row, column);
      else return;
    } else if (key === "tab") {
      const next = row * table.columns + column + (event.shiftKey ? -1 : 1);
      if (next < 0) return;
      if (next >= table.rows.length * table.columns) addRow(view, table);
      else focusCell(view, table.from, Math.floor(next / table.columns), next % table.columns);
    } else if (key === "arrowdown" && !event.shiftKey) {
      if (row < lastRow) focusCell(view, table.from, row + 1, column);
      else leaveTable(view, table, true);
    } else if (key === "arrowup" && !event.shiftKey) {
      if (row > 0) focusCell(view, table.from, row - 1, column);
      else leaveTable(view, table, false);
    } else if (key === "escape") {
      leaveTable(view, table, true);
    } else if (key === "backspace" && column === 0 && !cell.textContent && isRowEmpty(table, row)) {
      if (row > 0) {
        removeRow(view, table, row);
        focusCell(view, table.from, row - 1, 0);
      } else if (table.rows.every((_, index) => isRowEmpty(table, index))) {
        removeTable(view, table);
      } else {
        return;
      }
    } else {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
  });
}

export function washTables(view: EditorView, lines: WashLine[]) {
  const { doc } = view.state;
  for (const wrap of view.contentDOM.querySelectorAll<HTMLElement>(".cm-table-wrap")) {
    const table = locate(view, wrap);
    if (!table) continue;
    const isChanged = lines
      .slice(doc.lineAt(table.from).number - 1, doc.lineAt(table.to).number)
      .some(({ changed }) => changed);
    if (!isChanged) continue;
    wrap.classList.add("animate-wash");
    wrap.addEventListener("animationend", () => wrap.classList.remove("animate-wash"), { once: true });
  }
}

interface Grids {
  decorations: DecorationSet;
  tables: MarkdownTable[];
  typed: MarkdownTable[];
}

const finishTyping = StateEffect.define<null>();

function buildGrids(
  tables: MarkdownTable[],
  typed: MarkdownTable[],
  wasTyped: (table: MarkdownTable) => boolean
): Grids {
  return {
    tables,
    typed,
    decorations: Decoration.set(
      tables.map((table) =>
        Decoration.replace({ widget: new TableWidget(table, wasTyped(table)), block: true }).range(
          table.from,
          table.to
        )
      )
    ),
  };
}

const grids = StateField.define<Grids>({
  create: (state) => buildGrids(state.field(formatting).isOn ? findTables(state) : [], [], () => false),
  update(value, tr) {
    const { state } = tr;
    const isOn = state.field(formatting).isOn;
    const wasOn = tr.startState.field(formatting).isOn;
    const isFinished = tr.effects.some((effect) => effect.is(finishTyping));
    const mayFinish = value.typed.length > 0 && (isFinished || tr.selection !== undefined);
    if (!tr.docChanged && isOn === wasOn && !mayFinish) return value;

    const found = isOn ? findTables(state) : [];
    const drawn = new Set(value.tables.map((table) => tr.changes.mapPos(table.from, 1)));
    const wasTyped = new Set(value.typed.map((table) => tr.changes.mapPos(table.from, -1)));
    const isTyping =
      (tr.isUserEvent("input") || tr.isUserEvent("delete")) && !tr.isUserEvent("input.paste");
    const { head } = state.selection.main;

    // A table being typed by hand stays text until the cursor leaves it and the line right below
    const isBeingTyped = (table: MarkdownTable) =>
      !drawn.has(table.from) &&
      !isFinished &&
      head >= table.from &&
      head <= table.to + 1 &&
      (isTyping || wasTyped.has(table.from));

    return buildGrids(
      found.filter((table) => !isBeingTyped(table)),
      found.filter(isBeingTyped),
      (table) => wasTyped.has(table.from)
    );
  },
  provide: (field) => [
    EditorView.decorations.from(field, (value) => value.decorations),
    EditorView.atomicRanges.of((view) => view.state.field(field).decorations),
  ],
});

// Typing or deleting beside a grid must not leak into the table's markdown
const guard = EditorState.transactionFilter.of((tr) => {
  const isTyped = tr.isUserEvent("input") || tr.isUserEvent("delete") || tr.isUserEvent("move");
  if (!tr.docChanged || !isTyped || tr.isUserEvent(TABLE_EDIT)) return tr;
  const { doc } = tr.startState;
  const { tables } = tr.startState.field(grids);
  if (!tables.length) return tr;

  let isRefused = false;
  let cursor: number | null = null;
  const changes: { from: number; to: number; insert: string }[] = [];

  tr.changes.iterChanges((from, to, _newFrom, _newTo, inserted) => {
    let insert = inserted.toString();
    for (const table of tables) {
      if (from <= table.from && to >= table.to) continue;
      const isInsertion = from === to;
      if (isInsertion && from === table.from) {
        cursor = from + insert.length;
        insert += "\n\n";
      } else if (isInsertion && from === table.to) {
        insert = `\n\n${insert}`;
        cursor = from + insert.length;
      } else if (
        isInsertion &&
        from === table.to + 1 &&
        doc.lineAt(from).length === 0 &&
        insert.trim() !== ""
      ) {
        insert = `\n${insert}`;
        cursor = from + insert.length;
      } else if (from < table.to + (isInsertion ? 0 : 1) && to > table.from - (isInsertion ? 0 : 1)) {
        isRefused = true;
      }
    }
    changes.push({ from, to, insert });
  });

  if (isRefused) return [];
  if (cursor === null) return tr;
  return {
    changes,
    selection: EditorSelection.cursor(cursor),
    userEvent: tr.annotation(Transaction.userEvent),
    scrollIntoView: true,
  };
});

function enterGrid(isDown: boolean): Command {
  return (view) => {
    const selection = view.state.selection.main;
    if (!selection.empty) return false;
    const line = view.state.doc.lineAt(selection.head);
    const table = view.state
      .field(grids)
      .tables.find((candidate) =>
        isDown ? candidate.from === line.to + 1 : candidate.to === line.from - 1
      );
    if (!table) return false;
    const { head } = view.moveVertically(selection, isDown);
    if (head >= line.from && head <= line.to && head !== selection.head) return false;
    focusCell(view, table.from, isDown ? 0 : table.rows.length - 1, 0);
    return true;
  };
}

const look = EditorView.theme({
  ".cm-table-wrap": { overflowX: "auto", padding: "0.3em 0" },
  ".cm-table": { borderCollapse: "collapse", fontSize: "0.92em", lineHeight: "1.45" },
  ".cm-table th, .cm-table td": {
    border: "1px solid var(--panel-edge)",
    padding: "0.35em 0.7em",
    minWidth: "4.5em",
    textAlign: "left",
    verticalAlign: "top",
    cursor: "text",
    outline: "none",
    whiteSpace: "pre-wrap",
    wordBreak: "normal",
    overflowWrap: "break-word",
    transition: "background-color 150ms ease-out",
  },
  ".cm-table th": { fontWeight: "600", backgroundColor: "var(--surface-container-high)" },
  ".cm-table th:focus, .cm-table td:focus": {
    backgroundColor: "color-mix(in oklab, var(--primary) 14%, transparent)",
  },
});

export const tableGrid: Extension = [
  grids,
  guard,
  look,
  EditorView.focusChangeEffect.of((state, isFocusing) =>
    !isFocusing && state.field(grids).typed.length ? finishTyping.of(null) : null
  ),
  Prec.high(
    keymap.of([
      { key: "ArrowDown", run: enterGrid(true) },
      { key: "ArrowUp", run: enterGrid(false) },
    ])
  ),
];
