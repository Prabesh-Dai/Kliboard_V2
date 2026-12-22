"use client";

import { useEffect, useRef, useState } from "react";

const COPIED_MS = 2000;

export function useCopied() {
  const [copied, setCopied] = useState(false);
  const timeout = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => () => clearTimeout(timeout.current), []);

  function showCopied() {
    setCopied(true);
    clearTimeout(timeout.current);
    timeout.current = setTimeout(() => setCopied(false), COPIED_MS);
  }

  return [copied, showCopied] as const;
}
