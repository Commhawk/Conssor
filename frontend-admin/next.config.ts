import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The default corner covers Log out in the sidebar
  devIndicators: { position: "bottom-right" },
  // Pages that were renamed in the redesign
  redirects: async () => [
    { source: "/projects", destination: "/engagements", permanent: false },
    { source: "/support", destination: "/disputes", permanent: false },
  ],
};

export default nextConfig;
