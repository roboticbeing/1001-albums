import { redirect } from "next/navigation";
import { getSharedCollectionId } from "@/lib/db";

export default async function CollectionPage({ searchParams }: { searchParams: Promise<{ day?: string | string[] }> }) {
  const params = await searchParams;
  const day = typeof params.day === "string" && /^\d{4}-\d{2}-\d{2}$/.test(params.day) ? `?day=${params.day}` : "";
  redirect(`/collections/${getSharedCollectionId()}${day}`);
}
