import type { Metadata } from "next";
import { Inter, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { Shell } from "@/components/Shell";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
const jakarta = Plus_Jakarta_Sans({ subsets: ["latin"], variable: "--font-display", weight: ["500", "600", "700"] });

export const metadata: Metadata = {
  title: "Lia · Soft Line IA · Enterprise ERP",
  description: "Lia — Assistente de inteligência de dados somente leitura do Enterprise ERP (Soft Line Sistemas)",
  icons: {
    icon: "/brand/lia-favicon.png",
    apple: "/brand/lia-icon.png",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" className={`${inter.variable} ${jakarta.variable} font-sans`}>
      <body>
        <Shell>{children}</Shell>
      </body>
    </html>
  );
}
