"use client";

import { useState } from "react";

const DESCRIPTION_LIMIT = 100;

function shortenDescription(value: string) {
  return value.length > DESCRIPTION_LIMIT ? `${value.slice(0, DESCRIPTION_LIMIT).trimEnd()}...` : value;
}

export function ExpandableDescription({ text }: { text: string }) {
  const [expanded, setExpanded] = useState(false);
  const isLong = text.length > DESCRIPTION_LIMIT;
  const displayedText = expanded ? text : shortenDescription(text);

  return (
    <div className={`home-description-wrap${expanded ? " expanded" : ""}`}>
      <p className="album-description">{text ? `“${displayedText}”` : " "}{isLong && <button className="home-description-toggle" type="button" onClick={() => setExpanded((current) => !current)}>{expanded ? "Show less" : "Read more"}</button>}</p>
      {expanded && <button className="collection-note-close" type="button" onClick={() => setExpanded(false)} aria-label="Close description"><span className="search-clear-glyph" aria-hidden="true" /></button>}
    </div>
  );
}
