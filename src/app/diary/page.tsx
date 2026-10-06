import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";

export default async function DiaryPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  redirect(`/diary/${encodeURIComponent(user.username)}`);
}