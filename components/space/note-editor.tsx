"use client";

import { useImperativeHandle, useLayoutEffect, useRef, type Ref } from "react";
import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import { Annotation, EditorState, StateEffect, StateField, Transaction, type Range } from "@codemirror/state";
import { Decoration, EditorView, keymap, placeholder, type DecorationSet } from "@codemirror/view";
import type { WashLine } from "@/lib/changed-lines";
import { formatting, markdownLanguage, setRawText } from "@/lib/note-editor/language";
import { liveMarkdown } from "@/lib/note-editor/live-markdown";
import { animateHeight, FORMAT_TIMING, prefersReducedMotion } from "@/lib/note-editor/morph";
import { tableGrid, washTables } from "@/lib/note-editor/table-grid";

export interface NoteEditorHandle {
  focus: () => void;
}

interface NoteEditorProps {
  ref?: Ref<NoteEditorHandle>;
  value: string;
  onChange: (value: string) => void;
  isRaw: boolean;
  wash: { id: number; lines: WashLine[] } | null;
}

const fromOutside = Annotation.define<boolean>();

const setWash = StateEffect.define<WashLine[] | null>();
const washMark = Decoration.mark({ class: "animate-wash rounded-[3px] box-decoration-clone" });

const washField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(value, tr) {
    let next = value.map(tr.changes);
    for (const effect of tr.effects) {
      if (!effect.is(setWash)) continue;
      const { doc } = tr.state;
      const marks: Range<Decoration>[] = [];
      effect.value?.slice(0, doc.lines).forEach(({ changed }, index) => {
        const line = doc.line(index + 1);
        if (changed && line.length) marks.push(washMark.range(line.from, line.to));
      });
      next = Decoration.set(marks);
    }
    return next;
  },
  provide: (field) => EditorView.decorations.from(field),
});

const look = EditorView.theme({
  "&": { color: "inherit", backgroundColor: "transparent", flex: "1 1 auto", minHeight: "0" },
  "&.cm-focused": { outline: "none" },
  ".cm-scroller": { fontFamily: "inherit", lineHeight: "inherit", overflow: "auto" },
  ".cm-content": { padding: "0", caretColor: "var(--foreground)" },
  ".cm-line": {
    padding: "0",
    transition: `font-size ${FORMAT_TIMING}, padding ${FORMAT_TIMING}, text-indent ${FORMAT_TIMING}`,
  },
  ".cm-placeholder": { color: "var(--muted-foreground)" },
  "@media (prefers-reduced-motion: reduce)": {
    ".cm-line": { transition: "none" },
  },
});

function toLineFeeds(text: string): string {
  return text.replace(/\r\n?/g, "\n");
}

function smallestChange(current: string, next: string) {
  const shortest = Math.min(current.length, next.length);
  let start = 0;
  while (start < shortest && current[start] === next[start]) start++;
  let end = 0;
  while (end < shortest - start && current[current.length - 1 - end] === next[next.length - 1 - end]) end++;
  return { from: start, to: current.length - end, insert: next.slice(start, next.length - end) };
}

export function NoteEditor({ ref, value, onChange, isRaw, wash }: NoteEditorProps) {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const hasBeenFocused = useRef(false);
  const latestOnChange = useRef(onChange);

  useLayoutEffect(() => {
    latestOnChange.current = onChange;
  });

  useLayoutEffect(() => {
    if (!hostRef.current) return;
    const view = new EditorView({
      parent: hostRef.current,
      state: EditorState.create({
        doc: toLineFeeds(value),
        extensions: [
          history(),
          markdownLanguage,
          formatting,
          liveMarkdown,
          tableGrid,
          washField,
          look,
          keymap.of([...defaultKeymap, ...historyKeymap]),
          placeholder("Start typing here..."),
          EditorView.lineWrapping,
          EditorView.contentAttributes.of({
            "aria-label": "Note",
            spellcheck: "true",
            autocorrect: "on",
            autocapitalize: "sentences",
          }),
          EditorView.updateListener.of((update) => {
            if (update.focusChanged) hasBeenFocused.current = true;
            const isOutside = update.transactions.some((tr) => tr.annotation(fromOutside));
            if (update.docChanged && !isOutside) latestOnChange.current(update.state.doc.toString());
          }),
        ],
      }),
    });
    viewRef.current = view;
    return () => {
      view.destroy();
      viewRef.current = null;
    };
    // The view is built once; the effects below keep it in step with the props
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useLayoutEffect(() => {
    const view = viewRef.current;
    const wrapper = wrapperRef.current;
    const next = toLineFeeds(value);
    if (!view || !wrapper || view.state.doc.toString() === next) return;
    const before = wrapper.offsetHeight;
    view.dispatch({
      changes: smallestChange(view.state.doc.toString(), next),
      annotations: [fromOutside.of(true), Transaction.addToHistory.of(false)],
    });
    animateHeight(wrapper, before);
  }, [value]);

  useLayoutEffect(() => {
    const view = viewRef.current;
    const wrapper = wrapperRef.current;
    if (!view || !wrapper || view.state.field(formatting).isRaw === isRaw) return;
    const before = wrapper.offsetHeight;
    view.dispatch({ effects: setRawText.of(isRaw) });
    animateHeight(wrapper, before, { fade: true });
  }, [isRaw]);

  useLayoutEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const lines = wash && !prefersReducedMotion() ? wash.lines : null;
    view.dispatch({ effects: setWash.of(lines) });
    if (lines) washTables(view, lines);
  }, [wash]);

  useImperativeHandle(ref, () => ({
    focus() {
      const view = viewRef.current;
      if (!view) return;
      if (!hasBeenFocused.current) view.dispatch({ selection: { anchor: view.state.doc.length } });
      view.focus();
    },
  }));

  return (
    <div ref={wrapperRef} data-note-editor>
      <div
        ref={hostRef}
        className="flex max-h-[35dvh] min-h-32 flex-col font-heading text-base md:max-h-[60dvh] md:min-h-48 md:text-sm"
      />
    </div>
  );
}
