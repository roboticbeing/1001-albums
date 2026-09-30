import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDatabase } from "@/lib/db";
import { searchSpotifyAlbum, searchSpotifyAlbums } from "@/lib/spotify";

export async function GET(request: Request) {
  const query = new URL(request.url).searchParams.get("query")?.trim() ?? "";
  if (query.length < 2) return NextResponse.json({ albums: [] });
  try {
    const albums = await searchSpotifyAlbums(query);
    return NextResponse.json({ albums: albums.map((album) => ({ id: album.id, title: album.name, artist: album.artists.map((artist) => artist.name).join(", "), coverUrl: album.images[0]?.url ?? null })) });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Spotify search failed." }, { status: 503 });
  }
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const albumName = typeof body?.albumName === "string" ? body.albumName.trim() : "";
  if (albumName.length < 2) return NextResponse.json({ error: "Enter an album name to search for." }, { status: 400 });

  let album;
  try {
    album = await searchSpotifyAlbum(albumName);
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Spotify search failed." }, { status: 503 });
  }
  if (!album) return NextResponse.json({ error: "No Spotify album matched that name." }, { status: 404 });

  const user = await getCurrentUser();
  const database = getDatabase();
  const whyAdded = typeof body?.whyAdded === "string" ? body.whyAdded.trim() : null;
  database.prepare(`INSERT OR IGNORE INTO albums (spotify_id, title, artist, cover_url, spotify_url, added_by, release_year, why_added) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).run(album.id, album.name, album.artists.map((artist) => artist.name).join(", ") || "Unknown artist", album.images[0]?.url ?? null, album.external_urls.spotify, user?.id ?? null, Number.parseInt(album.release_date.slice(0, 4), 10) || null, whyAdded);
  return NextResponse.json({ album: { title: album.name, artist: album.artists[0]?.name ?? "Unknown artist" } });
}
