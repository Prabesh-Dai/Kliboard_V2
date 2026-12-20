"use client";

import { useEffect, useRef, type RefObject } from "react";
import type { WashLine } from "@/lib/changed-lines";

interface ChangeWashProps {
  lines: WashLine[];
  textareaRef: RefObject<HTMLTextAreaElement | null>;
  className?: string;
}

export function ChangeWash({ lines, textareaRef, className = "" }: ChangeWashProps) {
  const layerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const textarea = textareaRef.current;
    const layer = layerRef.current;
    if (!textarea || !layer) return;
    const syncScroll = () => {
      layer.scrollTop = textarea.scrollTop;
    };
    syncScroll();
    textarea.addEventListener("scroll", syncScroll, { passive: true });
    return () => textarea.removeEventListener("scroll", syncScroll);
  }, [textareaRef]);

  return (
    <div
      ref={layerRef}
      aria-hidden
      className={`pointer-events-none absolute inset-0 overflow-y-auto whitespace-pre-wrap text-transparent ${className}`}
    >
      {lines.map((line, index) => (
        <span key={index}>
          <span className={line.changed ? "animate-wash rounded-[3px] box-decoration-clone" : undefined}>
            {line.text}
          </span>
          {index < lines.length - 1 ? "\n" : null}
        </span>
      ))}
    </div>
  );
}
