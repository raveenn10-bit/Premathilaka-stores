import type { NextConfig } from "next";
const security = [
  { key: "X-Content-Type-Options", value: "nosniff" }, { key: "Cross-Origin-Opener-Policy", value: "same-origin" }, { key: "X-Frame-Options", value: "DENY" }, { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=(), payment=()" }, { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
  { key: "Content-Security-Policy", value: "default-src 'self'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; media-src 'self' blob:; worker-src 'self' blob:; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'" },
];
const nextConfig: NextConfig = { async headers() { const hide = [{ key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" }, { key: "Cache-Control", value: "no-store" }];
  return [{ source: "/:path*", headers: security }, ...["/admin", "/admin/:path*", "/pos", "/login", "/setup", "/account", "/r/:path*"].map((source) => ({ source, headers: hide }))]; } };
export default nextConfig;
