import type { Metadata } from "next";
import { Setup } from "@/components/app/login";
export const metadata: Metadata = { title: "First-time setup", robots: { index: false } };
export default function Page() { return <Setup />; }
