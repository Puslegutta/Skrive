# Skrive

Skreddersydd visuell editor for å skrive innhold til Puslegutta-appene — uten markdown, uten VS Code, rett fra mobilen.

**Live:** https://puslegutta-skrive.pages.dev

## Hvorfor Skrive når vi har Sanity?

[Sanity Studio](https://github.com/Puslegutta/PusleguttaCMS) er bra som CMS og database, men er et generisk verktøy som ikke er designet for den kreative skriveprosessen. Å skrive quizrunder i Sanity Studio (eller i VS Code med markdown) krevde manuell nummerering, skjemafelt etter skjemafelt, og terminalen for å deploye. Det funket ikke på mobil, det var feilbarlig, og det var demotiverende — resultatet var at innholdsproduksjon stoppet opp.

Skrive er bygget for å løse dette: en mobilvennlig app der hele runden vises som et sammenhengende, redigerbart dokument — som å skrive i en bok, ikke fylle ut et skjema. Sanity lever videre som database og for bildehåndtering, mens Skrive er det daglige skriveverktøyet.

Appen er foreløpig bygget for [Iddiotquiz](https://github.com/Puslegutta/Iddiotquiz), men arkitekturen er laget for å enkelt legge til nye produkter (Wrd, fremtidige apper) som egne moduler med felles shell.

## Features

- Inline-editable quiz rounds: questions, answers, options, extra info
- Transition word annotations with sub-word selection (TipTap/ProseMirror)
- Pick link words by tapping them, with links nobody has marked suggested
- Playable preview of the app, and a preview of the book where the link words light up
- An app and a book edition of each round, with corrections carried over when they fit
- Lookup of what is used before, in every round in the app and the book
- Chat with Claude about the round when Skrive runs locally, with suggestions that go straight in
- Suggestions shown as before and after, and a log of what the help changed
- Idea bank sidebar for storing question ideas and transitions
- Auto-numbering: drafts get a round number when marked as done
- Merge-patch saves that never overwrite unmanaged Sanity fields
- Dark mode, responsive design, PWA-installable

## Tech Stack

Vue 3, Vite, TipTap 3, Sanity CMS (`@sanity/client`), Cloudflare Pages with Functions

## Try it

```bash
npm install
npm run demo   # http://localhost:5300, with a copy of the rounds. Nothing is saved
npm run lokal  # http://localhost:5400, with the real rounds. Needs a login, and saves for real
```

Both can ask Claude Code for help when it is installed and logged in, and PusleguttaCMS lies next to this folder.

## Getting Started

```bash
npm install
cp .dev.vars.example .dev.vars  # Fill in your own values
npm run build && npm run dev:api  # The server functions
npm run dev                       # In another terminal
```

## Deploy

```bash
npm run deploy
```

## Related

- [Iddiotquiz](https://github.com/Puslegutta/Iddiotquiz) — The quiz app that uses these rounds
- [PusleguttaCMS](https://github.com/Puslegutta/PusleguttaCMS) — Sanity CMS schemas
