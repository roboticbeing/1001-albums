import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDatabase } from "@/lib/db";

const maximumAvatarSize = 5 * 1024 * 1024;

function detectImageType(data: Buffer) {
  if (data.length >= 8 && data.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return "image/png";
  if (data.length >= 3 && data[0] === 255 && data[1] === 216 && data[2] === 255) return "image/jpeg";
  if (data.length >= 12 && data.toString("ascii", 0, 4) === "RIFF" && data.toString("ascii", 8, 12) === "WEBP") return "image/webp";
  return null;
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in before adding a profile picture." }, { status: 401 });

  const formData = await request.formData().catch(() => null);
  const file = formData?.get("avatar");
  if (!(file instanceof File) || file.size === 0) return NextResponse.json({ error: "Choose an image to upload." }, { status: 400 });
  if (file.size > maximumAvatarSize) return NextResponse.json({ error: "Profile pictures must be 5 MB or smaller." }, { status: 413 });

  const data = Buffer.from(await file.arrayBuffer());
  const contentType = detectImageType(data);
  if (!contentType) return NextResponse.json({ error: "Use a JPEG, PNG, or WebP image." }, { status: 400 });
  getDatabase().prepare("UPDATE users SET avatar_data = ?, avatar_content_type = ? WHERE id = ?").run(data, contentType, user.id);
  return NextResponse.json({ ok: true });
}

export async function DELETE() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in before removing your profile picture." }, { status: 401 });
  getDatabase().prepare("UPDATE users SET avatar_data = NULL, avatar_content_type = NULL WHERE id = ?").run(user.id);
  return NextResponse.json({ ok: true });
}