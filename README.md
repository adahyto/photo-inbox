# Photo inbox

A link for sending photos from a phone. A client opens it, picks photos and that is all: no account, no app, no e-mail
with twenty attachments. When the connection drops, sending goes on from where it stopped. The photos and the link are
deleted on a date the client knows from the start.

It was made for [rezerwi.pl](https://rezerwi.pl), a booking system for small places to stay, where a new site starts
with "please send us your photos". The pages are in Polish.

**[Try the demo](https://zdjecia.rezerwi.pl)**: up to 10 photos of 10 MB. Nobody sees them and they are deleted after
15 minutes.

<p>
	<img src="docs/choose.png" alt="The page on a phone: a section with an Add photos button for each room" width="260">
	<img src="docs/sending.png" alt="18 of 30 photos sent, no internet, the rest will go by itself" width="260">
	<img src="docs/done.png" alt="Thank you, I have all 30 photos, with the number for each room" width="260">
</p>

The guest house in the pictures is made up.

The person who asked for the photos has a view of their own: links and what came through each of them, a look at the
photos, and one ZIP with a directory for every room.

<img src="docs/panel.png" alt="The owner's view: a list of links, photos by room and a Download ZIP button" width="800">

## What happens to a photo

1. **The browser** reads the first bytes, so that a price list in PDF is refused before it is sent, and counts the
   SHA-256.
2. **It goes in pieces**, with the open [tus 1.0](https://tus.io/protocols/resumable-upload) protocol. A piece takes
   about four seconds, on a fast connection and on a slow one: that is the most that can be lost.
3. **The server checks it**: the SHA-256, and whether it is a photo, by decoding all of it. A file that says it is a
   JPEG and is not, or one that would unpack into gigabytes, is deleted.
4. **The place goes.** GPS, date, phone model, previews and anything behind the end of the picture are cut out.

## Decisions

**Cut out, not saved again.** Metadata is usually removed by compressing the photo once more, which costs quality. Here
[the file is copied without it](src/lib/server/clean.ts), and tests compare every pixel before and after. What may stay
is a short list, so a kind of metadata that nobody has thought of yet goes too.

**The length of the file is the state.** How much of a photo has arrived is not written anywhere else, so a restart of
the server in the middle loses nothing. When a phone comes back before the server has noticed it was gone, the newer
request takes over from the one that hangs.

**The same photo is the same upload.** A phone forgets the chosen files when the page is closed. The client picks them
again, and only what is missing is sent. Nothing is kept in the browser.

**Photos never come back.** The page for sending gives nothing back, not even a thumbnail: the small pictures on it are
drawn from the files on the phone. An open demo that shows what was uploaded soon becomes somebody's file hosting.

**Room is counted before the photo arrives.** Limits for a link, for all links and for the disk use the announced size.
The demo has its own space and cannot fill the clients'.

**The ZIP is made while it is being sent.** Nothing is written to the disk and its size is known from the start, so the
browser shows how much is left. Photos are compressed already, so they are only put together.

**Two locks on the owner's view.** [Cloudflare Access](https://developers.cloudflare.com/cloudflare-one/) asks for a
code sent by e-mail, and [the app checks its signed token](src/lib/server/access.ts) on every request: a mistake in the
settings there opens nothing. There are no passwords here to keep or to lose.

## Run it

Node 22:

```sh
npm install
npm run dev
```

or Docker, at <http://localhost:3029>:

```sh
docker compose up --build
```

Settings are in [`.env.example`](.env.example). The owner's view is at `/panel`. In development it is open; in a build it is
closed until the three `ACCESS_` settings are there, for an Access application on that path. Behind a proxy set `ORIGIN` and `ADDRESS_HEADER`, and let it pass
requests of 6 MB. The [privacy page](src/routes/prywatnosc/+page.svelte) describes the server it was written for: change
it before you put this anywhere else.

## Tests

```sh
npm run lint && npm run check && npm test
npx playwright install chromium && npm run test:e2e
```

The unit tests send photos with [tus-js-client](https://github.com/tus/tus-js-client), a client that knows nothing of
this server, and feed the check with damaged files. The browser tests cut the connection halfway, close the page halfway,
go from a new link to the ZIP, try to get into the owner's view without a token, and check every state with axe (WCAG 2.2 AA) and at 320 px.

## Built with

SvelteKit 3, Svelte 5 and TypeScript, SQLite from Node itself, a strict Content Security Policy. Beside the fonts from
Fontsource there are two runtime dependencies: [sharp](https://sharp.pixelplumbing.com) and
[yazl](https://github.com/thejoshwolfe/yazl).

The [first version](https://github.com/adahyto/photo-inbox/tree/a76f406), from 2019, was a small Express and MongoDB
server that took any file from anyone.

## Licence

The code is [MIT](LICENSE). Source Serif 4 and Source Sans 3 are under the SIL Open Font License. The photos in the
pictures are CC0, from the [WordPress Photo Directory](https://wordpress.org/photos/).
