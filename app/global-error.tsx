"use client";
import { useEffect } from "react";
export default function GlobalError() {
  useEffect(() => { (window as unknown as { __heal?: () => void }).__heal?.(); }, []);
  return <html lang="en"><body style={{ fontFamily: "system-ui, sans-serif", display: "grid", placeItems: "center", minHeight: "100vh", margin: 0, textAlign: "center", color: "#0f241a" }}><div><h1 style={{ fontSize: 24 }}>Premathilaka Stores</h1><p>This page did not load. නැවත උත්සාහ කරන්න.</p><button type="button" onClick={() => location.reload()} style={{ minHeight: 48, padding: "0 28px", borderRadius: 99, border: 0, background: "#fdb515", fontWeight: 700, fontSize: 16 }}>Reload</button></div></body></html>;
}
