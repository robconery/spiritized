# Google sign-in

The Google button appears on the sign-in page only when both keys are set. GitHub sign-in was removed (D-017). Email codes keep working either way.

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
bunx wrangler secret put GOOGLE_CLIENT_ID --name <your-app-name>
bunx wrangler secret put GOOGLE_CLIENT_SECRET --name <your-app-name>
```

`BETTER_AUTH_URL` must be your production URL (`https://your-domain.com`) or the callbacks will fail.

## Where the code is

Better Auth is set up in `src/adapters/auth/auth.ts`. The buttons are in `src/app/sign-in/sign-in-form.tsx`.
