import { createLazyChunk } from "@/lib/lazy-chunk";

export const noteEditorChunk = createLazyChunk("note editor", () =>
  import("@/components/space/note-editor").then((module) => module.NoteEditor)
);

export const markdownRendererChunk = createLazyChunk("markdown renderer", () =>
  import("@/components/space/markdown-renderer").then((module) => module.MarkdownRenderer)
);

export function preloadNoteChunks() {
  noteEditorChunk.preload();
  markdownRendererChunk.preload();
}
