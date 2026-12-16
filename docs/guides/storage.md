# Files and uploads

The kit stores files in [Cloudflare R2](https://developers.cloudflare.com/r2/): uploads, images, exports, anything that isn't a database row. Locally it works with no setup, because `bun run dev` keeps a pretend bucket on your disk.

## How it works

- The bucket is bound as `FILES` in `cloudflare.config.ts`.
- **Public files** live under `public/` in the bucket and are served at `/files/<path>`. Cloudflare caches them at the edge, so this is also your CDN.
- **Private files** are everything else in the bucket. Nothing serves them until you write a route that checks who is asking.

The profile picture on the account page is the worked example. Sign in, open **Account**, and add a picture.

| Piece | File |
| --- | --- |
| The rules: 2 MB at most, a real image | `src/core/account/commands.ts` (`SetAvatar`) |
| Where pictures are stored | `avatarPath()` in `src/core/account/model.ts` |
| The port core uses to store a file | `src/core/files/ports.ts` (`FileWriter`) |
| The R2 code | `src/adapters/r2/files.ts` |
| The upload endpoint | `src/app/account/avatar/route.ts` |
| The route that serves `/files/...` | `src/app/files/[...key]/route.ts` |
| The form | `AvatarForm` in `src/app/account/forms.tsx` |

## Adding your own upload

1. Write a command in `src/core/<feature>/commands.ts` that takes the bytes, checks the size and the type, and calls `files.put(...)`. Copy `SetAvatar`.
2. Choose the key on the server, from ids you trust. Use `publicKey("invoices/" + id)` for a file anyone may see. Never use the file name the browser sent.
3. Check what the file really is. `sniffImage()` in `src/core/files/model.ts` reads the first bytes of an image; the type a browser claims can be a lie.
4. Add the command to `wire()` in `src/wiring.ts`.
5. Post the file to a route handler like `src/app/account/avatar/route.ts`. Server actions stop at 1 MB, so uploads use a route.

To show a public file, use `publicUrl(path, version)`. The version (a timestamp works) changes the address when the file changes, which lets browsers and Cloudflare cache it for a year.

## Going live

R2 has a free tier of 10 GB, but Cloudflare asks you to turn R2 on in the dashboard (**R2 Object Storage**, then **Purchase R2**) and add a card before your first bucket. See [Deploy to Cloudflare](deploy.md).
