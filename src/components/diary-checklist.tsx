import Link from "next/link";

export type DiaryEntry = {
  collectionId: number;
  collectionName: string;
  mediaType: string;
  itemId: number;
  title: string;
  creator: string;
  coverUrl: string | null;
  day: string;
  status: "done" | "unfinished";
  reviewed: boolean;
  rating: number | null;
  review: string | null;
};

function mediaTypeLabel(mediaType: string) {
  const labels: Record<string, string> = { album: "Album", song: "Song", book: "Book", movie: "Movie", tv_show: "TV show", podcast: "Podcast", game: "Game" };
  return labels[mediaType] ?? mediaType.replaceAll("_", " ");
}

export function DiaryChecklist({ entries, showDates = false }: { entries: DiaryEntry[]; showDates?: boolean }) {
  const months: Array<{ key: string; label: string; days: Array<[string, DiaryEntry[]]> }> = [];

  if (showDates) {
    for (const entry of entries) {
      const monthKey = entry.day.slice(0, 7);
      let month = months[months.length - 1];
      if (!month || month.key !== monthKey) {
        month = {
          key: monthKey,
          label: new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${monthKey}-01T00:00:00Z`)),
          days: [],
        };
        months.push(month);
      }
      let dayGroup = month.days[month.days.length - 1];
      if (!dayGroup || dayGroup[0] !== entry.day) {
        dayGroup = [entry.day, []];
        month.days.push(dayGroup);
      }
      dayGroup[1].push(entry);
    }
  }

  function renderEntry(entry: DiaryEntry) {
    const key = `${entry.collectionId}:${entry.day}:${entry.itemId}`;
    const reviewText = entry.review?.replace(/^\d(?:\.5)?\/5\s*-?\s*/, "").trim();
    return <article className={`diary-entry${entry.status === "done" ? " is-done" : ""}`} key={key}>
      {entry.coverUrl && <span className="diary-entry-cover" role="img" aria-label={`${entry.title} cover`} style={{ backgroundImage: `url(${entry.coverUrl})` }} />}
      <div className="diary-entry-copy">
        <div className="diary-entry-main">
          <Link className="diary-entry-title" href={`/collections/${entry.collectionId}?day=${encodeURIComponent(entry.day)}`}><strong>{entry.title}</strong></Link>
          <Link className="diary-entry-collection" href={`/collections/${entry.collectionId}?day=${encodeURIComponent(entry.day)}`}>{entry.collectionName}</Link>
        </div>
        <div className="diary-entry-info">
          <span className="diary-entry-media-type">{mediaTypeLabel(entry.mediaType)}{entry.creator ? ` · ${entry.creator}` : ""}</span>
          {entry.status === "done" && entry.rating !== null && <span className="diary-entry-rating" aria-label={`${entry.rating} out of 5 stars`}>★ {entry.rating.toFixed(1)}</span>}
          {entry.status === "done" && reviewText && <span className="diary-entry-review">{reviewText}</span>}
        </div>
      </div>
    </article>;
  }

  return <div className="diary-checklist">
    {showDates ? months.map((month) => <section className="diary-month" key={month.key}>
      <header className="diary-month-heading"><h2>{month.label}</h2><span>{month.days.reduce((total, [, dayEntries]) => total + dayEntries.length, 0)}</span></header>
      {month.days.map(([day, dayEntries]) => <div className="diary-date-row" key={day}>
        <div className="diary-date-card"><span>{new Intl.DateTimeFormat("en-US", { month: "short", timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`))}</span><strong>{Number(day.slice(8, 10))}</strong></div>
        <div className="diary-date-entries">{dayEntries.map(renderEntry)}</div>
      </div>)}
    </section>) : <div className="diary-day-entries">{entries.map(renderEntry)}</div>}
  </div>;
}