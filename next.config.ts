import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async redirects() {
    return [
      {
        source: "/space/:name([a-zA-Z-]+)",
        destination: "/:name",
        permanent: true,
      },
    ];
  },
  experimental: {
    optimizePackageImports: [
      "lucide-react",
      "motion",
      "@base-ui/react",
      "date-fns",
      "react-markdown",
      "sonner",
    ],
  },
};

export default nextConfig;
