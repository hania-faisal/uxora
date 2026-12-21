# Security Policy

## Reporting a vulnerability

Please **do not** open a public issue for security problems.
Instead, contact the maintainer privately:

- GitHub: [@hania-faisal](https://github.com/hania-faisal)
  (use GitHub's private vulnerability reporting on this repository
  if it is enabled: Security tab → Report a vulnerability)
- LinkedIn: https://www.linkedin.com/in/hania-faisal-7314432a3/

Include what you found, how to reproduce it, and the impact. You
will get a reply as soon as the maintainer can — UXora is a student
project, so please be patient and give us a chance to fix it before
disclosing publicly.

## How UXora protects accounts

- Passwords are hashed with Node `crypto` scrypt and a random
  per-user salt; plaintext passwords are never stored or logged.
- Session tokens are random; only their SHA-256 hash is stored
  server-side. The cookie is `httpOnly`, `SameSite=Lax`, and
  `Secure` on HTTPS/Vercel.
- Sign-in errors are generic and timing-equalised, so responses do
  not reveal whether an email is registered.
- Auth, evaluate and chat endpoints are rate-limited.
- Every library query is scoped to its owner; another user's site
  id returns `404`.
- API keys/tokens live only in `.env` (local, git-ignored) or
  Vercel Environment Variables — never in frontend code or Git.

## Known limitations (honest list)

- No email verification or password-reset flow yet.
- Guest libraries are tied to the browser cookie; clearing cookies
  loses access to a guest library.
- Rate limiting is per server instance (best-effort on serverless).
