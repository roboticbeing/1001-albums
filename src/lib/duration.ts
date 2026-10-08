export function formatAlbumDuration(durationMs: number | null | undefined) {
  if (durationMs == null) return null;
  const totalMinutes = Math.round(durationMs / 60_000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return hours ? `${hours} hr${hours === 1 ? "" : "s"}${minutes ? ` ${minutes} min` : ""}` : `${totalMinutes} min`;
}

export function formatTrackDuration(durationMs: number | null | undefined) {
  if (durationMs == null) return null;
  const totalSeconds = Math.floor(durationMs / 1000);
  return `${Math.floor(totalSeconds / 60)}:${String(totalSeconds % 60).padStart(2, "0")}`;
}