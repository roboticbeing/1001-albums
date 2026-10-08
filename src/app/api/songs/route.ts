import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getCollectionAccess } from "@/lib/collections";
import { getDatabase, getSharedSongsCollectionId } from "@/lib/db";
import { searchSpotifyTracks } from "@/lib/spotify";

export async function GET(request: Request) {
  const query = new URL(request.url).searchParams.get("query")?.trim() ?? "";
  if (query.length < 2) return NextResponse.json({ songs: [] });

  try {
    const tracks = await searchSpotifyTracks(query);
    return NextResponse.json({ songs: tracks.map((track) => ({
      id: track.id,
      title: track.name,
      artist: track.artists.map((artist) => artist.name).join(", ") || "Unknown artist",
      coverUrl: track.album.images[0]?.url ?? null,
      spotifyUrl: track.external_urls.spotify,
      releaseYear: Number.parseInt(track.album.release_date.slice(0, 4), 10) || null,
      durationMs: track.duration_ms,
    })) });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Spotify search failed." }, { status: 503 });
  }
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const selected = body?.selectedSong;
  const selectedId = typeof selected?.id === "string" && /^[a-zA-Z0-9]{22}$/.test(selected.id) ? selected.id : null;
  const title = typeof selected?.title === "string" ? selected.title.trim() : "";
  const artist = typeof selected?.artist === "string" ? selected.artist.trim() : "";
  const durationMs = Number.isSafeInteger(selected?.durationMs) && selected.durationMs > 0 ? selected.durationMs as number : null;
  let coverUrl: string | null = null;
  try {
    const candidateCover = typeof selected?.coverUrl === "string" ? new URL(selected.coverUrl) : null;
    coverUrl = candidateCover?.protocol === "https:" && (candidateCover.hostname === "i.scdn.co" || candidateCover.hostname.endsWith(".scdn.co")) ? candidateCover.toString() : null;
  } catch {
    coverUrl = null;
  }
  const selectedReleaseYear = selected?.releaseYear;
  const releaseYear = typeof selectedReleaseYear === "number" && Number.isInteger(selectedReleaseYear) && selectedReleaseYear >= 1900 && selectedReleaseYear <= 2100 ? selectedReleaseYear : null;
  const whyAdded = typeof body?.whyAdded === "string" ? body.whyAdded.trim() : null;
  const collectionId = body?.collectionId === undefined ? getSharedSongsCollectionId() : body.collectionId;
  if (!selectedId || !title || title.length > 200 || !artist || artist.length > 500) return NextResponse.json({ error: "Choose a valid song from Spotify search results." }, { status: 400 });
  if (!Number.isSafeInteger(collectionId) || collectionId < 1) return NextResponse.json({ error: "Choose a valid song collection." }, { status: 400 });

  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Log in before adding a song." }, { status: 401 });
  const access = getCollectionAccess(collectionId, user.id);
  if (!access) return NextResponse.json({ error: "Collection not found." }, { status: 404 });
  if (access.collection.media_type !== "song") return NextResponse.json({ error: "Songs can only be added to song collections." }, { status: 400 });
  if (!access.canAddItems) return NextResponse.json({ error: "You cannot add songs to this collection." }, { status: 403 });

  const database = getDatabase();
  const providerItemId = `spotify:track:${selectedId}`;
  const existing = database.prepare("SELECT id FROM collection_items WHERE collection_id = ? AND provider_item_id = ?").get(collectionId, providerItemId) as { id: number } | undefined;
  if (existing) return NextResponse.json({ song: { title, artist, coverUrl, durationMs }, alreadyAdded: true });
  database.prepare(`
    INSERT INTO collection_items (collection_id, provider_item_id, title, creator, release_year, cover_url, external_url, added_by, why_added)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(collectionId, providerItemId, title, artist, releaseYear, coverUrl, `https://open.spotify.com/track/${selectedId}`, user.id, whyAdded);

  return NextResponse.json({ song: { title, artist, coverUrl, durationMs } }, { status: 201 });
}