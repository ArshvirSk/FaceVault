"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

import { API_URL } from "@/lib/config";

export default function DashboardPage() {
  const router = useRouter();
  useEffect(() => {
    router.replace("/albums");
  }, [router]);
  return null;
}


