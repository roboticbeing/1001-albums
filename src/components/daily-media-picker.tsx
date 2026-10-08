'use client';

import Link from "next/link";
import { useEffect, useRef } from "react";

type BookCollectionOption = { id: number; name: string };

export function DailyMediaPicker({ active, bookCollections = [], activeBookCollectionId }: {
  active: "album" | "song" | "book";
  bookCollections?: BookCollectionOption[];
  activeBookCollectionId?: number;
}) {
  const pickerRef = useRef<HTMLDetailsElement>(null);
  const activeLabel = active === "book" ? "Book of the Day" : `${active === "album" ? "Album" : "Song"} of the Day`;

  useEffect(() => {
    function closeOnOutsideClick(event: PointerEvent) {
      if (event.target instanceof Node && !pickerRef.current?.contains(event.target)) {
        if (pickerRef.current) pickerRef.current.open = false;
      }
    }
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape" && pickerRef.current?.open) {
        pickerRef.current.open = false;
        pickerRef.current.querySelector("summary")?.focus();
      }
    }
    document.addEventListener("pointerdown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, []);

  return <details className="daily-media-picker" ref={pickerRef}>
    <summary className="album-kicker" aria-label={`${activeLabel}${active === "book" ? ` from ${bookCollections.find((collection) => collection.id === activeBookCollectionId)?.name ?? "your collection"}` : ""}. Choose daily media`}>
      {activeLabel}
      <svg viewBox="0 0 16 16" aria-hidden="true"><path d="m4 6 4 4 4-4" /></svg>
    </summary>
    <nav className="daily-media-menu" aria-label="Choose daily media">
      <Link href="/" aria-current={active === "album" ? "page" : undefined}>Album of the Day</Link>
      <Link href="/?type=song" aria-current={active === "song" ? "page" : undefined}>Song of the Day</Link>
      {bookCollections.map((collection) => <Link key={collection.id} href={`/?type=book&collectionId=${collection.id}`} aria-current={active === "book" && activeBookCollectionId === collection.id ? "page" : undefined}>{collection.name} — Book of the Day</Link>)}
    </nav>
  </details>;
}