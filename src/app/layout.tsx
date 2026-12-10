import type { Metadata, Viewport } from "next";
import { Bebas_Neue, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";

const display = Bebas_Neue({ weight: "400", subsets: ["latin"], variable: "--font-bebas", display: "swap" });
const body = Plus_Jakarta_Sans({ subsets: ["latin"], variable: "--font-jakarta", display: "swap" });

export const metadata: Metadata = {
  title: "Ente Wallet — My Money. My Records. My Control.",
  description: "A private, simple place to record your income and expenses. Your money, clearly organised. Not a bank.",
};
export const viewport: Viewport = { colorScheme: "dark", themeColor: "#09090b" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return <html lang="en" className={`${display.variable} ${body.variable}`}><body className="antialiased">{children}</body></html>;
}
