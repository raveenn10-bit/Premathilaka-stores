import type { Metadata } from "next";
import { Till } from "@/components/app/till";
import { AppProvider } from "@/components/app/session";
export const metadata: Metadata = { title: "Till", robots: { index: false } };
export default function Page() { return <AppProvider single><Till /></AppProvider>; }
