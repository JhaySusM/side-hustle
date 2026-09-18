/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {
    // Railway terminates TLS and proxies to this server, so the incoming
    // Host header is Railway's, not ours. Trust it to build the correct
    // origin (e.g. for the Google OAuth redirect_uri) instead of falling
    // back to the server's own bind hostname/port ("localhost:8080").
    trustHostHeader: true,
  },
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "images.unsplash.com" },
      { protocol: "https", hostname: "img.icons8.com" },
      { protocol: "https", hostname: "upload.wikimedia.org" },
    ],
  },
};

export default nextConfig;
