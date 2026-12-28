import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { spaceNameSchema } from "@/lib/schemas/space.schema";
import { spaceUrl } from "@/lib/subdomain";

type Params = Promise<{ name: string }>;

const SHARE_IMAGE = {
  url: "/opengraph-image",
  width: 1200,
  height: 630,
  alt: "Kliboard: paste, share, expire. Temporary spaces for text and files.",
};

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { name } = await params;

  const description = `Open "${name}" on Kliboard, a temporary clipboard for text and files.`;
  const shareTitle = `${name} on Kliboard`;

  return {
    title: name,
    description,
    robots: { index: false, follow: false },
    openGraph: {
      title: shareTitle,
      description,
      url: spaceUrl(name, ""),
      siteName: "Kliboard",
      type: "website",
      images: [SHARE_IMAGE],
    },
    twitter: {
      card: "summary_large_image",
      title: shareTitle,
      description,
      images: [SHARE_IMAGE],
    },
  };
}

export default async function SpaceLayout({
  params,
  children,
}: {
  params: Params;
  children: React.ReactNode;
}) {
  const { name } = await params;
  if (!spaceNameSchema.safeParse(name).success) notFound();
  return children;
}
