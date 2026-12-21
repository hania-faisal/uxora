# Contributing to UXora

Thanks for helping make UXora better for students! 🦉

## Run it locally

```bash
npm install
npm run build
npm start          # http://localhost:3001
# or, for hot reload while developing:
npm run dev        # frontend :5173, API :3001
```

Copy `.env.example` to `.env` only if you want Ora's generative AI
chat or the `ADMIN_EMAIL` legacy claim — never commit `.env` or any
real key/token.

## Before opening a pull request

```bash
npm run typecheck
npm run build
npm test
```

All three must pass (CI runs the same checks). The test suite boots
the real server against a throwaway database and covers sign up /
sign in / guest, per-user library isolation, and the `ADMIN_EMAIL`
legacy claim — please add a test when you change auth or storage.

## Ground rules

- **Honest labels:** scoring is deterministic and rule-based; only
  Ora's chat is generative AI, and its badge must always say which
  mode answered. A limited scan or a scroll tour must never be
  dressed up as more than it is.
- **Privacy:** every website/screenshot/PDF/chat query stays scoped
  to its owner. Another user's site id must return `404`.
- **Accessibility:** UXora teaches HCI, so it must practise it —
  labels on controls, visible focus, keyboard reachability, AA
  contrast, `prefers-reduced-motion` respected.
- **No secrets in Git:** keys and tokens live in `.env` (local) or
  Vercel Environment Variables (deployed). `.env.example` stays blank.
- Keep changes focused, and describe *why* in the PR, with a
  screenshot for UI changes.

## Reporting bugs / ideas

Use the issue templates. For security problems, follow
[SECURITY.md](SECURITY.md) instead of a public issue.
