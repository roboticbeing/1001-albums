type SpotifyAlbum = {
  id: string;
  name: string;
  album_type: string;
  artists: Array<{ name: string }>;
  images: Array<{ url: string }>;
  external_urls: { spotify: string };
  release_date: string;
};

type SpotifySearchResponse = {
  albums?: { items: SpotifyAlbum[] };
};

export async function searchSpotifyAlbum(query: string) {
  const results = await searchSpotifyAlbums(query);
  return results[0];
}

export async function searchSpotifyAlbums(query: string) {
  const clientId = process.env.SPOTIFY_CLIENT_ID;
  const clientSecret = process.env.SPOTIFY_CLIENT_SECRET;
  if (!clientId || !clientSecret) throw new Error("Spotify search is not configured. Add SPOTIFY_CLIENT_ID and SPOTIFY_CLIENT_SECRET to .env.local.");

  const credentials = Buffer.from(`${clientId}:${clientSecret}`).toString("base64");
  const tokenResponse = await fetch("https://accounts.spotify.com/api/token", {
    method: "POST",
    headers: { Authorization: `Basic ${credentials}`, "Content-Type": "application/x-www-form-urlencoded" },
    body: "grant_type=client_credentials",
    cache: "no-store",
  });
  if (!tokenResponse.ok) throw new Error("Spotify authentication failed. Check your API credentials.");
  const { access_token: accessToken } = await tokenResponse.json();

  const searchResponse = await fetch(`https://api.spotify.com/v1/search?q=${encodeURIComponent(query)}&type=album&limit=3`, {
    headers: { Authorization: `Bearer ${accessToken}` },
    cache: "no-store",
  });
  if (!searchResponse.ok) throw new Error("Spotify search failed. Try again in a moment.");
  const searchResult = await searchResponse.json() as SpotifySearchResponse;
  return (searchResult.albums?.items ?? []).filter((album) => album.album_type === "album");
}

export async function getSpotifyAlbum(albumId: string) {
  const clientId = process.env.SPOTIFY_CLIENT_ID;
  const clientSecret = process.env.SPOTIFY_CLIENT_SECRET;
  if (!clientId || !clientSecret) return undefined;

  const credentials = Buffer.from(`${clientId}:${clientSecret}`).toString("base64");
  const tokenResponse = await fetch("https://accounts.spotify.com/api/token", {
    method: "POST",
    headers: { Authorization: `Basic ${credentials}`, "Content-Type": "application/x-www-form-urlencoded" },
    body: "grant_type=client_credentials",
    cache: "no-store",
  });
  if (!tokenResponse.ok) return undefined;
  const { access_token: accessToken } = await tokenResponse.json();
  const albumResponse = await fetch(`https://api.spotify.com/v1/albums/${encodeURIComponent(albumId)}`, { headers: { Authorization: `Bearer ${accessToken}` }, cache: "no-store" });
  if (!albumResponse.ok) return undefined;
  return await albumResponse.json() as SpotifyAlbum;
}
