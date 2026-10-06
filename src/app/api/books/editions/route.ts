import { NextResponse } from "next/server";
import { hardcoverGraphql } from "@/lib/hardcover";

type HardcoverEdition = {
  id: number;
  title: string | null;
  release_date: string | null;
  release_year: number | null;
  publisher?: { name?: string | null } | null;
  image?: { url?: string | null } | null;
};

export async function GET(request: Request) {
  const bookId = Number(new URL(request.url).searchParams.get("bookId"));
  if (!Number.isSafeInteger(bookId) || bookId < 1) return NextResponse.json({ error: "Choose a valid Hardcover book." }, { status: 400 });

  try {
    const result = await hardcoverGraphql<{ editions: HardcoverEdition[] }>(`
      query GetBookEditions($bookId: Int!) {
        editions(where: { book_id: { _eq: $bookId } }, order_by: { release_date: desc }, limit: 24) {
          id
          title
          release_date
          release_year
          publisher { name }
          image { url }
        }
      }
    `, { bookId });
    const editions = result.editions.map((edition) => ({
      id: String(edition.id),
      title: edition.title ?? "Edition",
      publisher: edition.publisher?.name ?? null,
      publishDate: edition.release_date,
      releaseYear: edition.release_year,
      coverUrl: edition.image?.url ?? null,
    }));
    return NextResponse.json({ editions });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Hardcover edition lookup failed." }, { status: 503 });
  }
}