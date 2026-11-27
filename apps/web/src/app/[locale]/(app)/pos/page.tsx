"use client";

import dynamic from "next/dynamic";
import PosTerminalSkeleton from "@/components/pos/PosTerminalSkeleton";

// This layout's `ssr: false` is only valid in a Client Component; loading the
// terminal this way keeps it out of the initial page chunk and shows a skeleton
// while it downloads (see node_modules/next/dist/docs/01-app/02-guides/lazy-loading.md).
const PosTerminalEnhanced = dynamic(() => import("@/components/pos/PosTerminalEnhanced"), {
  ssr: false,
  loading: () => <PosTerminalSkeleton />,
});

export default function POSPage() {
  return <PosTerminalEnhanced />;
}
