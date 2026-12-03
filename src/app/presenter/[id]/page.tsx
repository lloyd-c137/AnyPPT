"use client";

import { useParams } from "next/navigation";
import { Presenter } from "@/components/presenter";

export default function PresenterPage() {
  const params = useParams<{ id: string }>();
  return <Presenter id={params.id} />;
}
