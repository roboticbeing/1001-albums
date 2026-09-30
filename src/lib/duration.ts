export function formatAlbumDuration(durationMs: number | null | undefined) {
  if (durationMs == null) return null;
  const totalMinutes = Math.round(durationMs / 60_000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return hours ? `${hours} hr${hours === 1 ? "" : "s"}${minutes ? ` ${minutes} min` : ""}` : `${totalMinutes} min`;
}