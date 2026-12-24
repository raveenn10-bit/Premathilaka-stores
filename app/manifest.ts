import type { MetadataRoute } from "next";
export default function manifest(): MetadataRoute.Manifest {
  return { id: "/pos", name: "Premathilaka Stores", short_name: "Premathilaka", description: "Point of sale and shop management", start_url: "/pos", scope: "/", display: "standalone", background_color: "#fbf8f1", theme_color: "#1b4332",
    icons: [{ src: "/icons/shop-192.png", sizes: "192x192", type: "image/png" }, { src: "/icons/shop-512.png", sizes: "512x512", type: "image/png" }, { src: "/icons/shop-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" }],
    shortcuts: [{ name: "Till", url: "/pos" }, { name: "Dashboard", url: "/admin" }] };
}
