"use client";

import type { ComponentProps } from "react";
import Link from "next/link";
import { useMainHref } from "@/hooks/use-main-href";

type MainLinkProps = Omit<ComponentProps<typeof Link>, "href"> & { href: string };

export function MainLink({ href, ...props }: MainLinkProps) {
  const mainHref = useMainHref();
  return <Link href={mainHref(href)} {...props} />;
}
