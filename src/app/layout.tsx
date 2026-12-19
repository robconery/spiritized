import type { Metadata, Viewport } from "next";
import { wire } from "@/wiring";
import "./globals.css";

export function generateMetadata(): Metadata {
  const { appName: name, appUrl } = wire();
  // The share card (public/og.jpg) is what links to Proofline show on X, Facebook, LinkedIn, Slack and iMessage.
  const share = {
    title: `${name}: month-end for craft distilleries`,
    description: "Close your distillery's month in an afternoon, with TTB reports you can trace line by line. Agents draft the month; you approve each draft and file in Pay.gov.",
    images: [{ url: "/og.jpg", width: 1200, height: 630, alt: `${name}: close your distillery's month in an afternoon. TTB reports for US craft distilleries that you can trace line by line.` }],
  };
  return {
    metadataBase: new URL(appUrl),
    title: { default: name, template: `%s · ${name}` },
    description: `${name}: sign in, pick a plan, get to work.`,
    openGraph: { type: "website", siteName: name, locale: "en_US", ...share },
    twitter: { card: "summary_large_image", ...share },
    icons: { icon: [{ url: "/favicon.png", type: "image/png", sizes: "64x64" }], apple: "/apple-touch-icon.png" },
    appleWebApp: { capable: true, title: name, statusBarStyle: "default" },
  };
}

export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#f3f1ec" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className="min-h-dvh font-sans">{children}</body>
    </html>
  );
}
