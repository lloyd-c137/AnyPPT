import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "AnyPPT · The next slide doesn't exist. Yet.",
  description: "A predictive presentation engine for live expression.",
  icons: { icon: "/favicon.svg" },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
