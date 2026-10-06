import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";

export default async function CollectionsPage() {
  const user = await getCurrentUser();
  if (user) redirect(`/profile/${encodeURIComponent(user.username)}`);
  redirect("/login");
}