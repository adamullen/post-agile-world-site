# Working in a Post-Agile World: the site

Static, single-file website for the book *Working in a Post-Agile World* by Adam Mullen,
served at https://www.postagile.net. This repository is the authoritative source. The
old claude.ai artifact address (https://claude.ai/artifact/EvSRAs6uB9jAsEjimRNGKf) now
forwards to the domain.

## Layout

- `site/index.html` – the built site, the file that gets published. Do not hand-edit; rebuild it.
- `site/base.html` – the site without the reader: pages, assessment, toolkit, 4·40·400, about.
  Edit this for anything outside the book text.
- `site/og.png` – the link-preview image (Open Graph) that LinkedIn and others show for shared links.
- `site/moved.html` – the forwarding page served at the old claude.ai artifact address.
- `site/index.navy.html` – the look before the Signal restyle (December 2026), kept so the
  restyle can be reverted by publishing this file as is.
- `build/ex.py` – extracts the manuscript PDF into `build/book.json` (needs `pymupdf`;
  pass the PDF path as the first argument). Only re-run when the manuscript changes.
- `build/book.json` – the extracted book text, committed so the site builds without the PDF.
- `build/fixes.py` – text corrections applied on top of `book.json`: rewritten notes,
  the annotated bibliography (`build/appendix_d.py`), the edits made on the live site
  (`build/live_pairs.json`), table repairs, American spelling, the Chapter 7 tone pass.
  New book-text edits go here.
- `build/build.py` – renders the book as HTML (`fragment.html`) and the section index.
- `build/inject.py` – puts the reader into the site.
- `build/responsive.py` – phone and tablet rules.
- `build/links.py` – the "In the book" links from every page to the exact book section.
- `build/signal.py` – the Signal design system (paper, ink, one orange block per page,
  Archivo + Inter). It runs last; drop it from `make.sh` to get the navy look back.
- `make.sh` – runs the whole chain and checks the page scripts parse.
- `CHANGELOG.md` – every change with its need, input and output, back to the first version.

Each script opens with a docblock stating its need, input and output; commit messages
describe each change the same way.

## Build

```
./make.sh
```

Needs Python 3 and Node (Node only for the script check). The build is deterministic:
the same inputs give a byte-identical `site/index.html`.

## Publish

The site is served at https://www.postagile.net from the `site` folder; Cloudflare redeploys it
on every push to `main`, so a push is a publish. The claude.ai artifact above now serves `site/moved.html`, a forwarding page that
sends visitors of the old address on to www.postagile.net, keeping any #hash deep link. It is
no longer a mirror of the site.

## Revert the restyle

Publish `site/index.navy.html`, or remove the `signal.py` line from `make.sh`, rebuild and publish.

## License

Code (the build scripts and the page markup, styles and scripts) is MIT. The book text
and all other content are © 2026 Adam Mullen, all rights reserved. See `LICENSE` and `NOTICE.md`.
