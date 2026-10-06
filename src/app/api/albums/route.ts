import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getCollectionAccess } from "@/lib/collections";
import { getDatabase, getSharedCollectionId } from "@/lib/db";
import { searchSpotifyAlbum, searchSpotifyAlbums } from "@/lib/spotify";

export async function GET(request: Request) {
  const query = new URL(request.url).searchParams.get("query")?.trim() ?? "";
  if (query.length < 2) return NextResponse.json({ albums: [] });
  try {
    const albums = await searchSpotifyAlbums(query);
    return NextResponse.json({ albums: albums.map((album) => ({ id: album.id, title: album.name, artist: album.artists.map((artist) => artist.name).join(", "), coverUrl: album.images[0]?.url ?? null, spotifyUrl: album.external_urls.spotify, releaseYear: Number.parseInt(album.release_date.slice(0, 4), 10) || null })) });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Spotify search failed." }, { status: 503 });
  }
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const selected = body?.selectedAlbum;
  const selectedId = typeof selected?.id === "string" && /^[a-zA-Z0-9]{22}$/.test(selected.id) ? selected.id : null;
  const selectedTitle = typeof selected?.title === "string" ? selected.title.trim() : "";
  const selectedArtist = typeof selected?.artist === "string" ? selected.artist.trim() : "";
  let spotifyId: string;
  let title: string;
  let artist: string;
  let coverUrl: string | null;
  let releaseYear: number | null;

  if (selectedId && selectedTitle.length > 0 && selectedTitle.length <= 200 && selectedArtist.length > 0 && selectedArtist.length <= 500) {
    spotifyId = selectedId;
    title = selectedTitle;
    artist = selectedArtist;
    try {
      const candidateCover = typeof selected.coverUrl === "string" ? new URL(selected.coverUrl) : null;
      coverUrl = candidateCover?.protocol === "https:" && (candidateCover.hostname === "i.scdn.co" || candidateCover.hostname.endsWith(".scdn.co")) ? candidateCover.toString() : null;
    } catch {
      coverUrl = null;
    }
    releaseYear = Number.isInteger(selected.releaseYear) && selected.releaseYear >= 1900 && selected.releaseYear <= 2100 ? selected.releaseYear : null;
  } else {
    const albumName = typeof body?.albumName === "string" ? body.albumName.trim() : "";
    if (albumName.length < 2) return NextResponse.json({ error: "Enter an album name to search for." }, { status: 400 });

    let album;
    try {
      album = await searchSpotifyAlbum(albumName);
    } catch (error) {
      return NextResponse.json({ error: error instanceof Error ? error.message : "Spotify search failed." }, { status: 503 });
    }
    if (!album) return NextResponse.json({ error: "No Spotify album matched that name." }, { status: 404 });
    spotifyId = album.id;
    title = album.name;
    artist = album.artists.map((item) => item.name).join(", ") || "Unknown artist";
    coverUrl = album.images[0]?.url ?? null;
    releaseYear = Number.parseInt(album.release_date.slice(0, 4), 10) || null;
  }

  const user = await getCurrentUser();
  const database = getDatabase();
  const whyAdded = typeof body?.whyAdded === "string" ? body.whyAdded.trim() : null;
  const spotifyUrl = `https://open.spotify.com/album/${spotifyId}`;
  const collectionId = body?.collectionId === undefined ? getSharedCollectionId() : body.collectionId;
  if (!Number.isSafeInteger(collectionId) || collectionId < 1) return NextResponse.json({ error: "Choose a valid collection." }, { status: 400 });
  if (!user) return NextResponse.json({ error: "Log in before adding an album." }, { status: 401 });
  const access = getCollectionAccess(collectionId, user.id);
  if (!access) return NextResponse.json({ error: "Collection not found." }, { status: 404 });
  if (access.collection.media_type !== "album") return NextResponse.json({ error: "Albums can only be added to album collections." }, { status: 400 });
  if (!access.canAddItems) return NextResponse.json({ error: "You cannot add albums to this collection." }, { status: 403 });
  const existing = database.prepare("SELECT id FROM collection_items WHERE collection_id = ? AND provider_item_id = ?").get(collectionId, spotifyId) as { id: number } | undefined;
  if (existing) return NextResponse.json({ album: { title, artist, coverUrl }, alreadyAdded: true });
  database.prepare(`INSERT INTO collection_items (collection_id, provider_item_id, title, creator, release_year, cover_url, external_url, added_by, why_added)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(collectionId, spotifyId, title, artist, releaseYear, coverUrl, spotifyUrl, user.id, whyAdded);
  return NextResponse.json({ album: { title, artist, coverUrl } }, { status: 201 });
}
