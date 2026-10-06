"use client";

import { useState, type ReactNode } from "react";

const DESCRIPTION_LIMIT = 100;

function shortenDescription(value: string, limit: number) {
  return value.length > limit ? `${value.slice(0, limit).trimEnd()}...` : value;
}

export function ExpandableDescription({ text, limit = DESCRIPTION_LIMIT, className = "", emptyText = "", footer }: { text: string; limit?: number; className?: string; emptyText?: string; footer?: ReactNode }) {
  const [expanded, setExpanded] = useState(false);
  const isLong = text.length > limit;
  const displayedText = expanded ? text : shortenDescription(text, limit);

  return (
    <div className={`home-description-wrap${className ? ` ${className}` : ""}${expanded ? " expanded" : ""}`}>
      <p className="album-description">{text ? `“${displayedText}”` : emptyText ? <span className="description-placeholder">{emptyText}</span> : " "}{isLong && <button className="home-description-toggle" type="button" onClick={() => setExpanded((current) => !current)}>{expanded ? "Show less" : "Read more"}</button>}</p>
      {footer}
      {expanded && <button className="collection-note-close" type="button" onClick={() => setExpanded(false)} aria-label="Close description"><span className="search-clear-glyph" aria-hidden="true" /></button>}
    </div>
  );
}
