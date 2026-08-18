"use client";

import dynamic from "next/dynamic";

const HiveExperience = dynamic(
  () => import("@/components/HiveExperience"),
  { ssr: false },
);

export default function Page() {
  return <HiveExperience />;
}
