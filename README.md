# Collections

Shared collections for albums, songs, and books.

This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out [the Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

## Collection scheduling

New items can become today's pick if the day is still empty, but are never
scheduled before the local date they were added. If today's pick already exists,
new items stay in To Listen (or To Read) until a later day selects them.
Historical gaps are filled only with items that were available on those dates.

Run the scheduling regression tests with `npm test` (Node.js 24 or newer).

## Collection browsing

The collection page uses a stacked layout on small screens and keeps album
details and reviews beside the cover on larger screens. Rating summaries appear
below the review box. Removing an item requires
confirmation; failed requests display an error and leave the item in place.
Removing the last item in To Listen switches to History when history is available.

## Progressive web app

The production app includes a web manifest and can be installed from supported
browsers when served over HTTPS. The service worker is registered only in
production and caches only the offline page and app icons; authenticated pages,
collection data, and API responses are not stored offline. Navigating without
a connection shows an offline message until the device reconnects.

## Provider sign-in setup

Username and password sign-in remain available. Spotify and Google each create an account on first sign-in and reuse it on later sign-ins; provider accounts are not merged by email.

Add the client IDs and secrets to `.env.local` (keep secret values out of source control):

```env
AUTH_BASE_URL=http://localhost:3000
SPOTIFY_AUTH_BASE_URL=http://127.0.0.1:3000
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
SPOTIFY_CLIENT_ID=
SPOTIFY_CLIENT_SECRET=
```

Register these authorized redirect URIs in the provider consoles:

- Google: `http://localhost:3000/api/auth/google/callback`
- Spotify: `http://127.0.0.1:3000/api/auth/spotify/callback`

For deployment, set both `AUTH_BASE_URL` and `SPOTIFY_AUTH_BASE_URL` to the public site origin and register the matching production redirect URIs.

## Hardcover book search

Book search and edition covers use the Hardcover GraphQL API. Create a Hardcover API key with only `read:catalog:search` and `read:catalog:data` scopes from [Hardcover API keys](https://hardcover.app/account/api/keys/new?scope=read%3Acatalog%3Asearch%2Bread%3Acatalog%3Adata), then add it to `.env.local`:

```env
HARDCOVER_API_TOKEN=your-token
```

Keep this token private and never commit it. Restart the development server after adding it. For a public deployment, use Hardcover OAuth instead of sharing a personal API token.
