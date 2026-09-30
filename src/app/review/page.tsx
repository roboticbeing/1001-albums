"use client";

import { FormEvent, useState } from "react";

export default function ReviewPage() {
  const [score, setScore] = useState(0);
  const [body, setBody] = useState("");
  const [message, setMessage] = useState("");

  async function submitReview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    const response = await fetch("/api/reviews", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ score, body }),
    });
    const result = await response.json();
    setMessage(response.ok ? "Your review was saved." : result.error ?? "Could not save your review.");
  }

  return (
    <main className="simple-page">
      <p className="section-label">In the Court of the Crimson King</p>
      <h1>Add your review</h1>
      <form className="review-form" onSubmit={submitReview}>
        <fieldset>
          <legend>Your rating</legend>
          <div className="rating-options">
            {[1, 2, 3, 4, 5].map((value) => <button key={value} type="button" className={score === value ? "selected" : ""} onClick={() => setScore(value)} aria-label={`${value} out of 5`}>{value}</button>)}
          </div>
        </fieldset>
        <label htmlFor="review-body">Your thoughts</label>
        <textarea id="review-body" value={body} onChange={(event) => setBody(event.target.value)} placeholder="What did you think? (optional)" rows={6} />
        <button type="submit" disabled={!score}>Save review <span aria-hidden="true">→</span></button>
      </form>
      {message && <p className="form-message" role="status">{message}</p>}
    </main>
  );
}
