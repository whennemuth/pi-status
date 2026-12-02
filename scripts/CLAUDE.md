# scripts: memory

- **`LocalLaunch.ts` is offline only** until the first deployment (there is no deployed landscape to target yet).
  Its options are decided without side effects in `LocalLaunchOptions.ts`, which is tested; add new flags there.
- **`LocalSignIn.ts` (copied)** signs every request in as the local user with a JWT made as `shibboleth-sp`'s
  `JwtTools` makes it, and answers `/logout` itself.
- **Port 3000 held after a stop:** on Windows a stopped `npm run dev` can leave `node` listening; stop the process
  listening on the port.
