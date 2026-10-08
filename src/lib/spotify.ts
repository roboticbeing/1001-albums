type SpotifyAlbum = {
  id: string;
  name: string;
  album_type: string;
  artists: Array<{ name: string }>;
  images: Array<{ url: string }>;
  external_urls: { spotify: string };
  release_date: string;
  tracks?: { items: Array<{ duration_ms: number }>; next: string | null };
  durationMs?: number;
};

type SpotifyTrackPage = { items: Array<{ duration_ms: number }>; next: string | null };

export type SpotifyTrack = {
  id: string;
  name: string;
  artists: Array<{ name: string }>;
  album: { images: Array<{ url: string }>; release_date: string };
  external_urls: { spotify: string };
  duration_ms: number;
  is_local?: boolean;
};

type SpotifySearchResponse = {
  albums?: { items: SpotifyAlbum[] };
  tracks?: { items: SpotifyTrack[] };
};

let tokenCache: { accessToken: string; expiresAt: number } | undefined;
let spotifyRetryAt = 0;
const albumCache = new Map<string, { album: SpotifyAlbum; expiresAt: number }>();

async function getSpotifyAccessToken() {
  if (tokenCache && tokenCache.expiresAt > Date.now() + 30_000) return tokenCache.accessToken;

  const clientId = process.env.SPOTIFY_CLIENT_ID;
  const clientSecret = process.env.SPOTIFY_CLIENT_SECRET;
  if (!clientId || !clientSecret) return undefined;

  const credentials = Buffer.from(`${clientId}:${clientSecret}`).toString("base64");
  const response = await fetch("https://accounts.spotify.com/api/token", {
    method: "POST",
    headers: { Authorization: `Basic ${credentials}`, "Content-Type": "application/x-www-form-urlencoded" },
    body: "grant_type=client_credentials",
    cache: "no-store",
  });
  if (!response.ok) return undefined;

  const token = await response.json() as { access_token: string; expires_in: number };
  tokenCache = { accessToken: token.access_token, expiresAt: Date.now() + token.expires_in * 1000 };
  return token.access_token;
}

export async function searchSpotifyAlbum(query: string) {
  const results = await searchSpotifyAlbums(query);
  return results[0];
}

export async function searchSpotifyAlbums(query: string) {
  const accessToken = await getSpotifyAccessToken();
  if (!accessToken) throw new Error("Spotify authentication failed. Check your API credentials.");

  const searchResponse = await fetch(`https://api.spotify.com/v1/search?q=${encodeURIComponent(query)}&type=album&limit=3`, {
    headers: { Authorization: `Bearer ${accessToken}` },
    cache: "no-store",
  });
  if (!searchResponse.ok) throw new Error("Spotify search failed. Try again in a moment.");
  const searchResult = await searchResponse.json() as SpotifySearchResponse;
  return (searchResult.albums?.items ?? []).filter((album) => album.album_type === "album");
}

export async function searchSpotifyTracks(query: string) {
  const accessToken = await getSpotifyAccessToken();
  if (!accessToken) throw new Error("Spotify authentication failed. Check your API credentials.");

  const searchResponse = await fetch(`https://api.spotify.com/v1/search?q=${encodeURIComponent(query)}&type=track&limit=6`, {
    headers: { Authorization: `Bearer ${accessToken}` },
    cache: "no-store",
  });
  if (!searchResponse.ok) throw new Error("Spotify search failed. Try again in a moment.");
  const searchResult = await searchResponse.json() as SpotifySearchResponse;
  return (searchResult.tracks?.items ?? []).filter((track) => !track.is_local);
}

export async function getSpotifyTrack(trackId: string) {
  if (spotifyRetryAt > Date.now()) return undefined;
  const accessToken = await getSpotifyAccessToken();
  if (!accessToken) return undefined;
  const response = await fetch(`https://api.spotify.com/v1/tracks/${encodeURIComponent(trackId)}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
    cache: "no-store",
  });
  if (!response.ok) {
    if (response.status === 429) {
      const retryAfter = Number(response.headers.get("retry-after")) || 60;
      spotifyRetryAt = Date.now() + retryAfter * 1000;
    }
    return undefined;
  }
  return await response.json() as SpotifyTrack;
}

export async function getSpotifyAlbum(albumId: string) {
  const cachedAlbum = albumCache.get(albumId);
  if (cachedAlbum && cachedAlbum.expiresAt > Date.now()) return cachedAlbum.album;
  if (spotifyRetryAt > Date.now()) return undefined;

  const accessToken = await getSpotifyAccessToken();
  if (!accessToken) return undefined;
  const albumResponse = await fetch(`https://api.spotify.com/v1/albums/${encodeURIComponent(albumId)}`, { headers: { Authorization: `Bearer ${accessToken}` }, cache: "no-store" });
  if (!albumResponse.ok) {
    if (albumResponse.status === 429) {
      const retryAfter = Number(albumResponse.headers.get("retry-after")) || 60;
      spotifyRetryAt = Date.now() + retryAfter * 1000;
    }
    return undefined;
  }
  const album = await albumResponse.json() as SpotifyAlbum;
  if (!album.tracks) return album;

  let durationMs = album.tracks.items.reduce((total, track) => total + track.duration_ms, 0);
  let next = album.tracks.next;
  let allTracksLoaded = true;
  while (next) {
    const tracksResponse = await fetch(next, { headers: { Authorization: `Bearer ${accessToken}` }, cache: "no-store" });
    if (!tracksResponse.ok) {
      allTracksLoaded = false;
      if (tracksResponse.status === 429) {
        const retryAfter = Number(tracksResponse.headers.get("retry-after")) || 60;
        spotifyRetryAt = Date.now() + retryAfter * 1000;
      }
      break;
    }
    const trackPage = await tracksResponse.json() as SpotifyTrackPage;
    durationMs += trackPage.items.reduce((total, track) => total + track.duration_ms, 0);
    next = trackPage.next;
  }
  const result = { ...album, ...(allTracksLoaded ? { durationMs } : {}) };
  albumCache.set(albumId, { album: result, expiresAt: Date.now() + 6 * 60 * 60 * 1000 });
  return result;
}
