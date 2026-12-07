import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "NavExpress",
    short_name: "NavExpress",
    description: "NavExpress: punto de venta para minimarket, con soporte offline",
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#13274f",
    orientation: "portrait",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
