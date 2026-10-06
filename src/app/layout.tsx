import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { UserCorner } from "@/components/user-corner";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "1001 Albums",
  description: "One shared album, every day.",
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="min-h-full"><UserCorner />{children}</body>
    </html>
  );
}
