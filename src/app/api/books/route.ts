import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getCollectionAccess } from "@/lib/collections";
import { getDatabase } from "@/lib/db";
import { hardcoverGraphql } from "@/lib/hardcover";

type HardcoverSearchResult = {
  id?: number | string;
  title?: string;
  author_names?: string[];
  release_year?: number | null;
  slug?: string;
};

type HardcoverSearchHit = { document?: HardcoverSearchResult };

type HardcoverBook = {
  id: number;
  title: string | null;
  slug: string | null;
  release_year: number | null;
  image?: { url?: string | null } | null;
  default_cover_edition?: { image?: { url?: string | null } | null } | null;
};

const maximumCoverSize = 5 * 1024 * 1024;

function detectCoverType(data: Buffer) {
  if (data.length >= 8 && data.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return "image/png";
  if (data.length >= 3 && data[0] === 255 && data[1] === 216 && data[2] === 255) return "image/jpeg";
  if (data.length >= 12 && data.toString("ascii", 0, 4) === "RIFF" && data.toString("ascii", 8, 12) === "WEBP") return "image/webp";
  return null;
}

export async function GET(request: Request) {
  const query = new URL(request.url).searchParams.get("query")?.trim() ?? "";
  if (query.length < 2) return NextResponse.json({ books: [] });

  try {
    const searchData = await hardcoverGraphql<{ search: { ids?: number[]; results?: HardcoverSearchHit[] | { hits?: HardcoverSearchHit[] } | null } }>(`
      query SearchBooks($query: String!) {
        search(query: $query, query_type: "Book", per_page: 8, page: 1) {
          ids
          results
        }
      }
    `, { query });
    const search = searchData.search;
    const searchHits = Array.isArray(search.results) ? search.results : search.results?.hits ?? [];
    const searchResults = searchHits.flatMap((hit) => hit.document ? [hit.document] : []);
    const ids = (search.ids ?? searchResults.map((result) => Number(result.id))).filter((id) => Number.isSafeInteger(id) && id > 0);
    if (!ids.length) return NextResponse.json({ books: [] });
    const details = await hardcoverGraphql<{ books: HardcoverBook[] }>(`
      query GetBookSearchDetails($ids: [Int!]!) {
        books(where: { id: { _in: $ids } }) {
          id
          title
          slug
          release_year
          image { url }
          default_cover_edition { image { url } }
        }
      }
    `, { ids });
    const resultsById = new Map(searchResults.map((result) => [Number(result.id), result]));
    const books = ids.flatMap((id) => {
      const book = details.books.find((entry) => entry.id === id);
      const searchResult = resultsById.get(id);
      const title = book?.title ?? searchResult?.title;
      if (!book || !title) return [];
      const imageUrl = book.image?.url ?? book.default_cover_edition?.image?.url ?? null;
      return [{
        id: String(book.id),
        title,
        author: searchResult?.author_names?.join(", ") || "Unknown author",
        slug: book.slug ?? searchResult?.slug ?? null,
        coverUrl: imageUrl,
        releaseYear: book.release_year ?? searchResult?.release_year ?? null,
      }];
    });
    return NextResponse.json({ books });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Hardcover search is unavailable." }, { status: 503 });
  }
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Log in before adding a book." }, { status: 401 });

  const isMultipart = request.headers.get("content-type")?.includes("multipart/form-data") ?? false;
  const formData = isMultipart ? await request.formData().catch(() => null) : null;
  const body = formData ? null : await request.json().catch(() => null);
  const selectedValue = formData?.get("selectedBook") ?? body?.selectedBook;
  let selected: Record<string, unknown> | null = null;
  if (typeof selectedValue === "string") {
    try {
      selected = JSON.parse(selectedValue) as Record<string, unknown>;
    } catch {
      selected = null;
    }
  } else if (selectedValue && typeof selectedValue === "object") {
    selected = selectedValue as Record<string, unknown>;
  }
  const selectedId = selected?.id;
  const bookId = typeof selectedId === "string" && /^\d+$/.test(selectedId) ? Number(selectedId) : typeof selectedId === "number" ? selectedId : NaN;
  const selectedEditionId = selected?.editionId;
  const editionId = typeof selectedEditionId === "string" && /^\d+$/.test(selectedEditionId) ? Number(selectedEditionId) : typeof selectedEditionId === "number" ? selectedEditionId : null;
  const selectedTitle = typeof selected?.title === "string" ? selected.title.trim() : "";
  const author = typeof selected?.author === "string" ? selected.author.trim() : "";
  const whyAddedValue = formData?.get("whyAdded") ?? body?.whyAdded;
  const whyAdded = typeof whyAddedValue === "string" ? whyAddedValue.trim().slice(0, 2000) : null;
  const collectionIdValue = formData?.get("collectionId") ?? body?.collectionId;
  const collectionId = typeof collectionIdValue === "string" ? Number(collectionIdValue) : collectionIdValue;
  const coverFile = formData?.get("cover");
  if (!Number.isSafeInteger(bookId) || bookId < 1 || !selectedTitle || selectedTitle.length > 200 || !author || author.length > 500) {
    return NextResponse.json({ error: "Choose a valid book from the search results." }, { status: 400 });
  }
  if (!Number.isSafeInteger(collectionId) || collectionId < 1) return NextResponse.json({ error: "Choose a valid book collection." }, { status: 400 });
  if (coverFile !== null && coverFile !== undefined && !(coverFile instanceof File)) return NextResponse.json({ error: "Choose a JPEG, PNG, or WebP cover image." }, { status: 400 });
  if (coverFile instanceof File && coverFile.size > maximumCoverSize) return NextResponse.json({ error: "Cover images must be 5 MB or smaller." }, { status: 413 });

  let coverData: Buffer | null = null;
  let coverContentType: string | null = null;
  if (coverFile instanceof File && coverFile.size > 0) {
    coverData = Buffer.from(await coverFile.arrayBuffer());
    coverContentType = detectCoverType(coverData);
    if (!coverContentType) return NextResponse.json({ error: "Use a JPEG, PNG, or WebP cover image." }, { status: 400 });
  }

  const access = getCollectionAccess(collectionId, user.id);
  if (!access) return NextResponse.json({ error: "Collection not found." }, { status: 404 });
  if (access.collection.media_type !== "book") return NextResponse.json({ error: "Books can only be added to book collections." }, { status: 400 });
  if (!access.canAddItems) return NextResponse.json({ error: "You cannot add books to this collection." }, { status: 403 });

  let book: HardcoverBook;
  let catalogCoverUrl: string | null;
  try {
    const details = await hardcoverGraphql<{ books: HardcoverBook[] }>(`
      query GetSelectedBook($id: Int!) {
        books(where: { id: { _eq: $id } }) {
          id
          title
          slug
          release_year
          image { url }
          default_cover_edition { id image { url } }
        }
      }
    `, { id: bookId });
    const foundBook = details.books.find((candidate) => candidate.id === bookId);
    if (!foundBook) return NextResponse.json({ error: "That book is no longer available in Hardcover." }, { status: 404 });
    book = foundBook;
    catalogCoverUrl = book.image?.url ?? book.default_cover_edition?.image?.url ?? null;

    if (editionId !== null) {
      const editionDetails = await hardcoverGraphql<{ editions: Array<{ id: number; book_id: number; image?: { url?: string | null } | null }> }>(`
        query GetSelectedEdition($editionId: Int!, $bookId: Int!) {
          editions(where: { id: { _eq: $editionId }, book_id: { _eq: $bookId } }) {
            id
            book_id
            image { url }
          }
        }
      `, { editionId, bookId });
      const edition = editionDetails.editions.find((candidate) => candidate.id === editionId && candidate.book_id === bookId);
      if (!edition) return NextResponse.json({ error: "Choose an edition of the selected book." }, { status: 400 });
      catalogCoverUrl = edition.image?.url ?? catalogCoverUrl;
    }
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Hardcover is unavailable." }, { status: 503 });
  }

  const database = getDatabase();
  const providerItemId = `hardcover:${book.id}`;
  const existing = database.prepare("SELECT id FROM collection_items WHERE collection_id = ? AND provider_item_id = ?").get(collectionId, providerItemId) as { id: number } | undefined;
  if (existing) {
    if (coverData && coverContentType) {
      database.prepare("UPDATE collection_items SET cover_data = ?, cover_content_type = ?, cover_url = NULL WHERE id = ?").run(coverData, coverContentType, existing.id);
    } else if (catalogCoverUrl) {
      database.prepare("UPDATE collection_items SET cover_url = ? WHERE id = ? AND cover_content_type IS NULL").run(catalogCoverUrl, existing.id);
    }
    const coverUrl = coverData ? `/api/collections/${collectionId}/items/${existing.id}/cover` : catalogCoverUrl;
    return NextResponse.json({ book: { title: book.title ?? selectedTitle, author, coverUrl }, alreadyAdded: true });
  }

  const coverUrl = coverData ? null : catalogCoverUrl;
  const externalUrl = `https://hardcover.app/books/${book.slug ?? book.id}`;
  const result = database.prepare(`
    INSERT INTO collection_items (collection_id, provider_item_id, title, creator, release_year, cover_url, external_url, added_by, why_added, cover_data, cover_content_type)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(collectionId, providerItemId, book.title ?? selectedTitle, author, book.release_year, coverUrl, externalUrl, user.id, whyAdded, coverData, coverContentType);
  const itemId = Number(result.lastInsertRowid);
  const storedCoverUrl = coverData ? `/api/collections/${collectionId}/items/${itemId}/cover` : coverUrl;

  return NextResponse.json({ book: { title: book.title ?? selectedTitle, author, coverUrl: storedCoverUrl } }, { status: 201 });
}