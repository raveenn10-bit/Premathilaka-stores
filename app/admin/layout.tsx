import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AppProvider } from "@/components/app/session";
import { Shell } from "@/components/app/shell";
export const metadata: Metadata = { title: "Management", robots: { index: false } };
export default function L({ children }: { children: ReactNode }) { return <AppProvider><Shell>{children}</Shell></AppProvider>; }
