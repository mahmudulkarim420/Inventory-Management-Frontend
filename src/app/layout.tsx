import type { Metadata } from "next";
import { Suspense } from "react";
import { Plus_Jakarta_Sans, Geist_Mono } from "next/font/google";
import { ToastProvider } from "@/components/ui/ToastProvider";
import { AuthProvider } from "@/components/auth/AuthContext";
import {
  NavigationProvider,
  NavigationViewport,
  PersistentMobileNav,
  PersistentTopNav,
} from "@/components/layout/WorkspaceLayout";
import "./globals.css";

const plusJakartaSans = Plus_Jakarta_Sans({
  variable: "--font-plus-jakarta",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "AKE Enterprise — Inventory Management Overview",
  description:
    "Modern inventory management dashboard overview with real-time stock analytics and GSAP motion.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${plusJakartaSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body
        suppressHydrationWarning
        className="min-h-full flex flex-col bg-[#F5F6F8] text-[#18181B] selection:bg-[#0D7A47]/15 selection:text-[#0D7A47]"
      >
        <ToastProvider>
          <AuthProvider>
            <NavigationProvider>
              <Suspense fallback={null}>
                <PersistentTopNav />
              </Suspense>
              <NavigationViewport>{children}</NavigationViewport>
              <Suspense fallback={null}>
                <PersistentMobileNav />
              </Suspense>
            </NavigationProvider>
          </AuthProvider>
        </ToastProvider>
      </body>
    </html>
  );
}
