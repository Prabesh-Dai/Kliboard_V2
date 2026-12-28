"use client";

import { useSyncExternalStore } from "react";
import { MAIN_ORIGIN, getSubdomain } from "@/lib/subdomain";

const subscribeToNothing = () => () => {};

export function useMainHref() {
  const onSubdomain = useSyncExternalStore(
    subscribeToNothing,
    () => getSubdomain(window.location.host) !== null,
    () => false
  );
  return (path: string) => (onSubdomain ? `${MAIN_ORIGIN}${path}` : path);
}
