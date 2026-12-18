import type { Metadata, Viewport } from "next";
import { wire } from "@/wiring";
import "./globals.css";

export function generateMetadata(): Metadata {
  const name = wire().appName;
  return { title: { default: name, template: `%s · ${name}` }, description: `${name}: sign in, pick a plan, get to work.`, icons: { icon: [{ url: "/favicon.png", type: "image/png", sizes: "64x64" }], apple: "/apple-touch-icon.png" }, appleWebApp: { capable: true, title: name, statusBarStyle: "default" } };
}

export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#f3f1ec" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className="min-h-dvh font-sans">{children}</body>
    </html>
  );
}
