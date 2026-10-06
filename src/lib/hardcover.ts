const apiEndpoint = "https://api.hardcover.app/v1/graphql";

export async function hardcoverGraphql<T>(query: string, variables: Record<string, unknown>) {
  const token = process.env.HARDCOVER_API_TOKEN?.trim();
  if (!token) throw new Error("Hardcover is not configured. Add HARDCOVER_API_TOKEN to .env.local.");

  const response = await fetch(apiEndpoint, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ query, variables }),
    cache: "no-store",
  });
  const payload = await response.json().catch(() => null) as { data?: T; errors?: Array<{ message?: string }> } | null;
  if (!response.ok || payload?.errors?.length || !payload?.data) {
    throw new Error(payload?.errors?.[0]?.message ?? "Hardcover API request failed.");
  }
  return payload.data;
}