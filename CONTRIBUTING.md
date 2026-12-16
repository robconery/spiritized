# Contributing

Thanks for helping. This kit stays small on purpose: it holds what nearly every paid web app needs on day one (sign-in, billing, an account page, deploy) and nothing more. A pull request that fixes a bug, closes a security hole or makes the docs clearer will almost always go in. A new feature should be one that most people who clone the kit would otherwise build themselves in the first week.

## Before you start

- For a bug, [open an issue](https://github.com/robconery/sevenfigs-starter-kit/issues/new) with the steps to reproduce it.
- For a feature, open an issue first and describe the problem it solves, so nobody spends an evening on a pull request that won't merge.
- For a security problem, follow [SECURITY.md](SECURITY.md) instead of opening an issue.

## Set up

```bash
git clone https://github.com/<you>/sevenfigs-starter-kit.git
cd sevenfigs-starter-kit
bun install
cp .dev.vars.example .dev.vars
bun run dev
```

## Make the change

1. Branch from `main`: `git switch -c fix/short-name`.
2. Follow the rules in [CLAUDE.md](CLAUDE.md) and [How the code is built](docs/guides/architecture.md): rules in `src/core`, outside services in `src/adapters`, everything connected in `src/wiring.ts`.
3. Add or update specs in given/when/then style, one assertion per test, fakes over mocks.
4. If you change setup, a command or a secret, update the README and the guide in `docs/guides/` that covers it.
5. Run `bun run check`. CI runs the same thing.

## Pull requests

- Keep each one to a single change.
- Say what it changes and why, and how you tested it. The template asks for this.
- Screenshots help for anything you can see.

## Code of conduct

Be kind and assume good intent. Criticize code, not people. Maintainers may remove comments or contributors that make this a worse place to work.
