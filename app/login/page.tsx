import type { Metadata } from "next";
import { Suspense } from "react";
import { Login } from "@/components/app/login";
export const metadata: Metadata = { title: "Staff sign in", robots: { index: false } };
export default function Page() { return <Suspense><Login /></Suspense>; }
