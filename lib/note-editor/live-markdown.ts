import { syntaxTree } from "@codemirror/language";
import { EditorSelection, Prec, StateEffect, type Extension, type Range } from "@codemirror/state";
import {
  Decoration,
  EditorView,
  ViewPlugin,
  keymap,
  type Command,
  type DecorationSet,
  type ViewUpdate,
} from "@codemirror/view";
import { formatting } from "@/lib/note-editor/language";
import { FORMAT_MS, FORMAT_TIMING } from "@/lib/note-editor/morph";

type SyntaxNode = ReturnType<typeof syntaxTree>["topNode"];

const markerSettled = StateEffect.define<null>();

const hidden = Decoration.replace({});
const marker = Decoration.mark({ class: "cm-marker" });
const markerEntering = Decoration.mark({ class: "cm-marker cm-marker-in" });
const markerLeaving = Decoration.mark({ class: "cm-marker cm-marker-out" });
const bullet = Decoration.mark({ class: "cm-bullet" });
const listNumber = Decoration.mark({ class: "cm-list-number" });
const quoteMark = Decoration.mark({ class: "cm-quote-mark" });
const link = Decoration.mark({ class: "cm-link" });
const quoteLine = Decoration.line({ class: "cm-quote" });
const codeLine = Decoration.line({ class: "cm-code-line" });
const codeFirstLine = Decoration.line({ class: "cm-code-first" });
const codeLastLine = Decoration.line({ class: "cm-code-last" });
const ruleLine = Decoration.line({ class: "cm-rule" });
const activeRuleLine = Decoration.line({ class: "cm-rule cm-rule-active" });

const INLINE_STYLES: Record<string, Decoration> = {
  StrongEmphasis: Decoration.mark({ class: "cm-strong" }),
  Emphasis: Decoration.mark({ class: "cm-em" }),
  Strikethrough: Decoration.mark({ class: "cm-strike" }),
  InlineCode: Decoration.mark({ class: "cm-code" }),
};
const INLINE_MARKS = new Set(["EmphasisMark", "StrikethroughMark"]);

const headingLines = [1, 2, 3, 4, 5, 6].map((level) =>
  Decoration.line({ class: `cm-heading cm-h${Math.min(level, 3)}` })
);

function listLine(depth: number, isOrdered: boolean) {
  return Decoration.line({
    class: "cm-list-line",
    attributes: { style: `--list-depth:${depth};--list-hang:${isOrdered ? "1.6em" : "1.1em"}` },
  });
}

function listDepth(item: SyntaxNode): number {
  let depth = -1;
  for (let node = item.parent; node; node = node.parent) {
    if (node.name === "BulletList" || node.name === "OrderedList") depth++;
  }
  return Math.max(depth, 0);
}

interface Marker {
  from: number;
  to: number;
  isShown: boolean;
  changedAt: number;
}

class LiveMarkdown {
  decorations: DecorationSet = Decoration.none;
  private markers: Marker[] = [];
  private isPointerDown = false;
  private settleTimer: ReturnType<typeof setTimeout> | undefined;
  private readonly releasePointer = () => {
    if (!this.isPointerDown) return;
    this.isPointerDown = false;
    this.view.dispatch({ effects: markerSettled.of(null) });
  };

  constructor(private readonly view: EditorView) {
    window.addEventListener("pointerup", this.releasePointer);
    window.addEventListener("pointercancel", this.releasePointer);
    this.rebuild();
  }

  destroy() {
    window.removeEventListener("pointerup", this.releasePointer);
    window.removeEventListener("pointercancel", this.releasePointer);
    clearTimeout(this.settleTimer);
  }

  pressPointer() {
    this.isPointerDown = true;
  }

  update(update: ViewUpdate) {
    if (update.docChanged) {
      this.markers = this.markers.map((known) => ({
        ...known,
        from: update.changes.mapPos(known.from, 1),
        to: update.changes.mapPos(known.to, -1),
      }));
    }
    const isSettling = update.transactions.some((tr) =>
      tr.effects.some((effect) => effect.is(markerSettled))
    );
    if (
      isSettling ||
      update.docChanged ||
      update.viewportChanged ||
      update.selectionSet ||
      update.focusChanged ||
      update.startState.field(formatting) !== update.state.field(formatting) ||
      syntaxTree(update.startState) !== syntaxTree(update.state)
    ) {
      this.rebuild();
    }
  }

  private rebuild() {
    const { view } = this;
    const { state } = view;
    if (!state.field(formatting).isOn) {
      this.markers = [];
      this.decorations = Decoration.none;
      return;
    }

    const { doc } = state;
    const selection = state.selection.main;
    // Markers opening up mid-drag would slide the text away from the pointer
    const isFrozen = this.isPointerDown || !selection.empty;
    const isTouched = (from: number, to: number) =>
      view.hasFocus && selection.head >= from && selection.head <= to;

    const known = new Map(this.markers.map((entry) => [entry.from, entry]));
    const markers: Marker[] = [];
    const decorations: Range<Decoration>[] = [];
    const now = performance.now();
    let isAnimating = false;

    const addMarker = (from: number, to: number, owner: { from: number; to: number }) => {
      if (to <= from || to > doc.lineAt(from).to) return;
      const previous = known.get(from);
      const isShown = isFrozen ? (previous?.isShown ?? false) : isTouched(owner.from, owner.to);
      const hasChanged = previous !== undefined && previous.isShown !== isShown;
      const changedAt = hasChanged ? now : (previous?.changedAt ?? -Infinity);
      const isMoving = now - changedAt < FORMAT_MS;
      if (isMoving) isAnimating = true;
      markers.push({ from, to, isShown, changedAt });
      const decoration = isShown
        ? isMoving
          ? markerEntering
          : marker
        : isMoving
          ? markerLeaving
          : hidden;
      decorations.push(decoration.range(from, to));
    };

    const addLines = (from: number, to: number, decoration: Decoration) => {
      for (let pos = doc.lineAt(from).from; pos <= to; ) {
        const line = doc.lineAt(pos);
        decorations.push(decoration.range(line.from));
        pos = line.to + 1;
      }
    };

    const withSpaces = (to: number, limit = Infinity) => {
      const line = doc.lineAt(to);
      let end = to;
      while (end < line.to && end - to < limit && /[ \t]/.test(doc.sliceString(end, end + 1))) end++;
      return end;
    };

    const visit = (node: SyntaxNode): boolean => {
      const { name, from, to } = node;
      const parent = node.parent;

      const heading = /^(?:ATX|Setext)Heading([1-6])$/.exec(name);
      if (heading) {
        const underline = name.startsWith("Setext") ? node.getChild("HeaderMark") : null;
        const lastLine = underline ? doc.lineAt(underline.from).from - 1 : to;
        addLines(from, lastLine, headingLines[Number(heading[1]) - 1]);
        return true;
      }

      if (name === "HeaderMark" && parent) {
        if (parent.name.startsWith("Setext")) {
          decorations.push(marker.range(from, to));
        } else if (from === parent.from) {
          addMarker(from, withSpaces(to), doc.lineAt(from));
        } else {
          const line = doc.lineAt(from);
          const before = doc.sliceString(line.from, from);
          addMarker(line.from + before.trimEnd().length, to, line);
        }
        return false;
      }

      if (INLINE_STYLES[name]) decorations.push(INLINE_STYLES[name].range(from, to));
      if (INLINE_MARKS.has(name) && parent) addMarker(from, to, parent);
      if (name === "CodeMark" && parent) {
        if (parent.name === "InlineCode") addMarker(from, to, parent);
        else decorations.push(marker.range(from, to));
      }
      if (name === "CodeInfo") decorations.push(marker.range(from, to));

      if (name === "FencedCode" || name === "CodeBlock") {
        addLines(from, to, codeLine);
        decorations.push(codeFirstLine.range(doc.lineAt(from).from));
        decorations.push(codeLastLine.range(doc.lineAt(to).from));
        return true;
      }

      if (name === "Link" || name === "Image") {
        const [open, close] = node.getChildren("LinkMark");
        if (!open || !close || !node.getChild("URL") || close.from <= open.to) return false;
        decorations.push(link.range(open.to, close.from));
        addMarker(open.from, open.to, node);
        addMarker(close.from, to, node);
        return true;
      }
      if (name === "URL" && parent?.name !== "Link" && parent?.name !== "Image") {
        decorations.push(link.range(from, to));
      }

      if (name === "Blockquote" && parent?.name !== "Blockquote") addLines(from, to, quoteLine);
      if (name === "QuoteMark") decorations.push(quoteMark.range(from, withSpaces(to, 1)));

      if (name === "ListItem") {
        const line = doc.lineAt(from);
        const isOrdered = parent?.name === "OrderedList";
        const indent = doc.sliceString(line.from, from);
        decorations.push(listLine(listDepth(node), isOrdered).range(line.from));
        if (indent && !indent.trim()) decorations.push(hidden.range(line.from, from));
      }
      if (name === "ListMark" && parent) {
        const isOrdered = parent.parent?.name === "OrderedList";
        const end = withSpaces(to, 1);
        decorations.push((isOrdered ? listNumber : bullet).range(from, end));
      }

      if (name === "HorizontalRule") {
        const line = doc.lineAt(from);
        decorations.push((isTouched(line.from, line.to) ? activeRuleLine : ruleLine).range(line.from));
      }

      return name !== "Table";
    };

    for (const { from, to } of view.visibleRanges) {
      syntaxTree(state).iterate({ from, to, enter: (ref) => visit(ref.node) });
    }

    this.markers = markers;
    this.decorations = Decoration.set(decorations, true);

    clearTimeout(this.settleTimer);
    if (isAnimating) {
      this.settleTimer = setTimeout(
        () => view.dispatch({ effects: markerSettled.of(null) }),
        FORMAT_MS
      );
    }
  }
}

const liveMarkdownPlugin = ViewPlugin.fromClass(LiveMarkdown, {
  decorations: (plugin) => plugin.decorations,
  eventHandlers: {
    pointerdown() {
      this.pressPointer();
    },
  },
});

const LIST_ITEM = /^(\s*)(?:([-*+])|(\d+)([.)]))(\s+)(\[[ xX]\]\s+)?/;

const continueList: Command = (view) => {
  const { state } = view;
  const selection = state.selection.main;
  if (!selection.empty || !state.field(formatting).isOn) return false;

  const line = state.doc.lineAt(selection.head);
  const item = LIST_ITEM.exec(line.text);
  if (!item || selection.head < line.from + item[0].length) return false;
  for (let node: SyntaxNode | null = syntaxTree(state).resolveInner(line.from, 1); node; node = node.parent) {
    if (node.name === "FencedCode") return false;
  }

  if (line.text.length === item[0].length) {
    view.dispatch({ changes: { from: line.from, to: line.to }, userEvent: "delete" });
    return true;
  }
  const [, indent, symbol, number, delimiter, space, task] = item;
  const next = symbol ?? `${Number(number) + 1}${delimiter}`;
  view.dispatch(state.replaceSelection(`\n${indent}${next}${space}${task ? "[ ] " : ""}`), {
    scrollIntoView: true,
    userEvent: "input",
  });
  return true;
};

function toggleWrap(mark: string): Command {
  return (view) => {
    const { state } = view;
    const size = mark.length;
    const edit = state.changeByRange((range) => {
      const isWrapped =
        state.sliceDoc(range.from - size, range.from) === mark &&
        state.sliceDoc(range.to, range.to + size) === mark;
      const shift = isWrapped ? -size : size;
      return {
        changes: isWrapped
          ? [
              { from: range.from - size, to: range.from },
              { from: range.to, to: range.to + size },
            ]
          : [
              { from: range.from, insert: mark },
              { from: range.to, insert: mark },
            ],
        range: EditorSelection.range(range.anchor + shift, range.head + shift),
      };
    });
    view.dispatch(state.update(edit, { userEvent: "input" }));
    return true;
  };
}

const look = EditorView.theme({
  "@keyframes cm-marker-in": {
    from: { fontSize: "0", opacity: "0" },
    to: { fontSize: "1em", opacity: "1" },
  },
  "@keyframes cm-marker-out": {
    from: { fontSize: "1em", opacity: "1" },
    to: { fontSize: "0", opacity: "0" },
  },
  ".cm-marker": { color: "var(--muted-foreground)", fontWeight: "400", fontStyle: "normal" },
  ".cm-marker-in": { animation: `cm-marker-in ${FORMAT_TIMING}` },
  ".cm-marker-out": { fontSize: "0", animation: `cm-marker-out ${FORMAT_TIMING}` },
  "@media (prefers-reduced-motion: reduce)": {
    ".cm-marker-in, .cm-marker-out": { animation: "none" },
  },
  ".cm-line.cm-heading": { fontWeight: "600", letterSpacing: "-0.01em", paddingTop: "0.35em" },
  ".cm-line.cm-heading:first-child": { paddingTop: "0" },
  ".cm-h1": { fontSize: "1.35em" },
  ".cm-h2": { fontSize: "1.2em" },
  ".cm-h3": { fontSize: "1.08em" },
  ".cm-strong": { fontWeight: "600" },
  ".cm-em": { fontStyle: "italic" },
  ".cm-strike": { textDecoration: "line-through" },
  ".cm-link": { color: "var(--primary)" },
  ".cm-code": {
    fontFamily: "var(--font-mono)",
    fontSize: "0.88em",
    backgroundColor: "var(--surface-container-high)",
    borderRadius: "3px",
    padding: "0.1em 0.3em",
  },
  ".cm-line.cm-code-line": {
    fontFamily: "var(--font-mono)",
    fontSize: "0.88em",
    backgroundColor: "var(--surface-container-high)",
    padding: "0 0.8em",
  },
  ".cm-line.cm-code-first": { borderRadius: "6px 6px 0 0", paddingTop: "0.35em" },
  ".cm-line.cm-code-last": { borderRadius: "0 0 6px 6px", paddingBottom: "0.35em" },
  ".cm-line.cm-code-first.cm-code-last": { borderRadius: "6px" },
  ".cm-line.cm-quote": {
    color: "var(--muted-foreground)",
    paddingLeft: "1em",
    textIndent: "-1em",
    boxShadow: "inset 2px 0 0 color-mix(in oklab, var(--primary) 40%, transparent)",
  },
  ".cm-quote-mark": {
    color: "transparent",
    display: "inline-block",
    width: "1em",
    textIndent: "0",
  },
  ".cm-line.cm-list-line": {
    paddingLeft: "calc(var(--list-depth) * 1.4em + var(--list-hang))",
    textIndent: "calc(-1 * var(--list-hang))",
  },
  ".cm-bullet": {
    position: "relative",
    display: "inline-block",
    width: "1.1em",
    textIndent: "0",
    color: "transparent",
  },
  ".cm-bullet::before": {
    content: '"•"',
    position: "absolute",
    left: "0.15em",
    color: "var(--muted-foreground)",
  },
  ".cm-list-number": {
    display: "inline-block",
    minWidth: "1.6em",
    textIndent: "0",
    color: "var(--muted-foreground)",
  },
  ".cm-line.cm-rule": {
    color: "transparent",
    backgroundImage: "linear-gradient(var(--panel-edge), var(--panel-edge))",
    backgroundSize: "100% 1px",
    backgroundPosition: "0 50%",
    backgroundRepeat: "no-repeat",
  },
  ".cm-line.cm-rule-active": { color: "var(--muted-foreground)", backgroundImage: "none" },
});

export const liveMarkdown: Extension = [
  liveMarkdownPlugin,
  look,
  Prec.high(
    keymap.of([
      { key: "Enter", run: continueList },
      { key: "Mod-b", run: toggleWrap("**") },
      { key: "Mod-i", run: toggleWrap("_") },
    ])
  ),
];
