"use client";

import { FormEvent, useState } from "react";

export function InlineReview({ albumId, collectionId, compact = false, onReviewSaved }: { albumId?: number; collectionId?: number; compact?: boolean; onReviewSaved?: (review: { author: string; body: string; score: number; averageRating: number | null }) => void }) {
  const [score, setScore] = useState(0);
  const [hoverScore, setHoverScore] = useState(0);
  const [body, setBody] = useState("");
  const [message, setMessage] = useState("");

  async function submitReview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const response = await fetch("/api/reviews", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ albumId, collectionId, score, body }),
    });
    const result = await response.json() as { error?: string; review?: { author: string; body: string; score: number }; averageRating?: number | null };
    if (response.ok) {
      if (result.review) onReviewSaved?.({ ...result.review, averageRating: result.averageRating ?? null });
      setMessage("Review saved.");
    } else {
      setMessage(result.error ?? "Could not save your review.");
    }
  }

  return (
    <div className="inline-review">
      <form className={`inline-review-form${compact ? " compact" : ""}`} onSubmit={submitReview}>
        <div className="rating-rail">
          <div className="star-rating" onMouseLeave={() => setHoverScore(0)} aria-label="Your rating">
            {[1, 2, 3, 4, 5].map((value) => {
              const activeScore = hoverScore || score;
              const fill = activeScore >= value ? "full" : activeScore >= value - 0.5 ? "half" : "empty";
              return <button key={value} type="button" className={`star ${fill}`} onMouseMove={(event) => { const bounds = event.currentTarget.getBoundingClientRect(); setHoverScore(value - (event.clientX - bounds.left < bounds.width / 2 ? 0.5 : 0)); }} onClick={() => setScore(hoverScore || value)} aria-label={`${value} star${value === 1 ? "" : "s"}`}>★</button>;
            })}
          </div>
          <button className="save-review" type="submit" disabled={!score}>Save review <span aria-hidden="true">-&gt;</span></button>
        </div>
        <textarea value={body} onChange={(event) => setBody(event.target.value)} placeholder="What did you think? (optional)" rows={compact ? 2 : 3} />
        <p className={`inline-review-message${message ? " visible" : ""}`} role="status">{message || " "}</p>
      </form>
    </div>
  );
}
