/** @type {import('next').NextConfig} */
const nextConfig = {
  output: "standalone",
  reactCompiler: true,
  transpilePackages: ["@skillgap/interfaces", "@skillgap/api-data-access"],
  compiler: {
    removeConsole: process.env.NODE_ENV === "production",
  },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "res.cloudinary.com",
      },
      {
        protocol: "https",
        hostname: "flagcdn.com",
      },
    ],
  },
  redirects() {
    return [
      {
        source: "/dashboard/default",
        destination: "/dashboard",
        permanent: true,
      },
    ];
  },
};

export default nextConfig;
