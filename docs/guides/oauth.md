# GitHub and Google sign-in

Each button appears on the sign-in page only when both of its keys are set. Email codes keep working either way.

## GitHub

1. Go to [GitHub Developer settings](https://github.com/settings/developers), then **OAuth Apps** and **New OAuth App**.
2. Homepage URL: `http://localhost:5173`. Authorization callback URL: `http://localhost:5173/api/auth/callback/github`.
3. Copy the client ID, generate a client secret, and put both in `.dev.vars`:
   ```
   GITHUB_CLIENT_ID=...
   GITHUB_CLIENT_SECRET=...
   ```
4. Restart `bun run dev`.

A GitHub OAuth app takes only one callback URL, so make a second app for production with your real domain.

## Google

1. In the [Google Cloud console](https://console.cloud.google.com/apis/credentials), set up the OAuth consent screen.
2. Click **Create credentials**, then **OAuth client ID**, of type **Web application**.
3. Authorized redirect URI: `http://localhost:5173/api/auth/callback/google`. Add your production URL too: `https://your-domain.com/api/auth/callback/google`.
4. Put the client ID and secret in `.dev.vars`:
   ```
   GOOGLE_CLIENT_ID=...
   GOOGLE_CLIENT_SECRET=...
   ```
5. Restart `bun run dev`.

Before real people sign in, publish the consent screen. While it is in **Testing**, only the test users you list can sign in.

## In production

```bash
bunx wrangler secret put GITHUB_CLIENT_ID --name <your-app-name>
bunx wrangler secret put GITHUB_CLIENT_SECRET --name <your-app-name>
bunx wrangler secret put GOOGLE_CLIENT_ID --name <your-app-name>
bunx wrangler secret put GOOGLE_CLIENT_SECRET --name <your-app-name>
```

`BETTER_AUTH_URL` must be your production URL (`https://your-domain.com`) or the callbacks will fail.

## Where the code is

Better Auth is set up in `src/adapters/auth/auth.ts`. The buttons are in `src/app/sign-in/sign-in-form.tsx`.
