import type { Metadata } from "next";
import {
  IBM_Plex_Mono,
  IBM_Plex_Sans_Thai,
  IBM_Plex_Sans_Thai_Looped,
} from "next/font/google";
import { Providers } from "@/providers/app-providers";
import "./globals.css";
import { cn } from "@repo/ui/lib/utils";

const ibmPlexSansThai = IBM_Plex_Sans_Thai({
  subsets: ["thai", "latin"],
  weight: ["400", "500", "600"],
  display: "swap",
  variable: "--font-sans",
});

const ibmPlexSansThaiLooped = IBM_Plex_Sans_Thai_Looped({
  subsets: ["thai", "latin"],
  weight: ["600", "700"],
  display: "swap",
  variable: "--font-heading",
});

const ibmPlexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  display: "swap",
  variable: "--font-mono",
});

export const metadata: Metadata = {
  title: {
    template: "%s | Automate Monorepo",
    default: "Automate Monorepo",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="th"
      suppressHydrationWarning
      className={cn(
        ibmPlexSansThai.variable,
        ibmPlexSansThaiLooped.variable,
        ibmPlexMono.variable,
        "font-sans antialiased",
      )}
    >
      <body className="min-h-svh bg-background text-foreground flex selection:bg-primary/15 selection:text-primary antialiased">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
