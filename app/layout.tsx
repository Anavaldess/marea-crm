import type { Metadata } from "next";
import Link from "next/link";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Bloque CRM · single source of truth for a bouldering gym",
  description: "Student CRM project. All data is invented.",
};

const NAV = [
  ["/", "Overview"],
  ["/contacts", "Contacts"],
  ["/segments", "Segments"],
  ["/quality", "Data quality"],
  ["/identity", "Identity rule"],
  ["/model", "Data model"],
] as const;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col font-sans">
        <header className="border-b border-stone-200 bg-white">
          <div className="mx-auto max-w-6xl px-4 py-3 flex flex-wrap items-center gap-x-6 gap-y-2">
            <Link href="/" className="font-semibold tracking-tight">
              <span className="inline-block rounded bg-orange-600 text-white px-1.5 mr-1.5">B</span>Bloque CRM
            </Link>
            <nav className="flex flex-wrap gap-4 text-sm text-stone-600">
              {NAV.map(([href, label]) => (
                <Link key={href} href={href} className="hover:text-stone-900">{label}</Link>
              ))}
            </nav>
          </div>
        </header>
        <main className="mx-auto w-full max-w-6xl px-4 py-6 flex-1">{children}</main>
        <footer className="border-t border-stone-200 text-xs text-stone-500">
          <div className="mx-auto max-w-6xl px-4 py-3">
            Individual project · Build your own CRM. Bloque Boulder Club is fictional and every name, email and phone here is invented.
          </div>
        </footer>
      </body>
    </html>
  );
}
