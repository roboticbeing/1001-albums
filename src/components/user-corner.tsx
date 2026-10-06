import { getCurrentUser } from "@/lib/auth";
import { UserMenu } from "@/components/user-menu";

export async function UserCorner() {
  const user = await getCurrentUser();
  const avatarUrl = user?.avatar_content_type ? `/api/users/${encodeURIComponent(user.username)}/avatar` : undefined;
  return <UserMenu username={user?.username} avatarUrl={avatarUrl} />;
}