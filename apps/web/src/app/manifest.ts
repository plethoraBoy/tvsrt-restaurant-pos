import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Skyview POS",
    short_name: "Skyview",
    description: "Restaurant Management",
    start_url: "/en",
    scope: "/",
    display: "standalone",
    background_color: "#0B2B33",
    theme_color: "#0B2B33",
    icons: [
      { src: "/brand/icons/app-icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/brand/icons/app-icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/brand/icons/app-icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
