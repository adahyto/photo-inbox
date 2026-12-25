# photo-inbox

This repository is public: no server addresses, clients' data or people's names, also in examples and test photos.

- The protocol is tus 1.0: server in `src/lib/server/tus.ts` and `inbox.ts`, browser in `src/lib/tus-client.ts`.
- How much of a photo has arrived is the length of its `.part` file, never a number in the database.
- A photo counts only after `check.ts`: decoded whole, metadata cut out by `clean.ts` (an allow-list: a new kind goes).
- The sender's page never gives photos back, not even a thumbnail. Otherwise the demo becomes free hosting.
- Everything of the owner is under `/panel`; the one check of who comes in is in `src/hooks.server.ts`. Demo links are
  never shown there.
- What is stored, or for how long, changes `src/routes/prywatnosc` in the same pull request.
- Server modules import each other with relative paths and `.ts`: the unit tests run them in Node without a bundler.
- Before a commit: `npm run lint && npm run check && npm test`, then `npm run test:e2e`.
