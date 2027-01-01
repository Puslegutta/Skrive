# Puslegutta Skrive — Workflow Instructions

## Repos

All repos live under `/Users/nicolay/Puslegutta/`:

| Repo | GitHub | URL | Description |
|------|--------|-----|-------------|
| Skrive | Puslegutta/Skrive | https://puslegutta-skrive.pages.dev | Vue 3 skriveapp for quizrunder |
| Iddiotquiz | Puslegutta/Iddiotquiz | — | Vue 3 quiz app (frontend + Cloud Functions) |
| PusleguttaCMS | Puslegutta/PusleguttaCMS | — | Sanity CMS schemas and studio |

## What This App Does

Mobilvennlig web-app for å skrive og redigere Iddiotquiz-runder visuelt — uten markdown, uten VS Code. Hele runden vises som et inline-redigerbart dokument med spørsmål, svar, alternativer og overgangsord. Skriver til Sanity via serverfunksjonene.

## Tech Stack

- **Framework:** Vue 3 + Vite
- **Editor:** TipTap 3 (ProseMirror-basert) for Portable Text-redigering
- **Backend:** Pages Functions i `functions/api`, som sender lesing og lagring videre til Sanity
- **Auth:** Passord som sjekkes på serveren, og en signert kapsel som varer i 30 dager
- **Hosting:** Cloudflare Pages (`puslegutta-skrive.pages.dev`)
- **Language:** JavaScript (no TypeScript)
- **Styling:** Plain CSS with CSS custom properties (warm book-like theme)

## Architecture

### Data Flow

```
Sanity (zlkgs6oe/production)
  ↕ functions/api/sanity
  ↕ @sanity/client (read/write)
Skriveappen (Vue 3 SPA)
  → Portable Text ↔ TipTap JSON (bidirectional serialization)
  → localStorage (draft backup, dark mode pref)
```

### Key Directories

```
src/
  composables/     # Shared logic (Sanity client, rounds CRUD, ideas, auth)
  editor/          # TipTap setup + Portable Text serialization
  components/      # Reusable UI (QuestionBlock, IdeaBankPanel, etc.)
  views/           # Route-level pages
  styles/          # CSS custom properties + theme
  config/          # Sanity client config, app and book channels
  rules/           # What makes a question good. Plain JavaScript, also imported by PusleguttaCMS/scripts
  router/          # Vue Router with auth guard
```

### Composables

| File | Purpose |
|------|---------|
| `useSanityClient.js` | Singleton `@sanity/client` instance |
| `useRounds.js` | CRUD for rounds in one channel (`app` or `book`), saves only what changed and refuses when the round was saved elsewhere |
| `useLibrary.js` | All rounds in both channels, the index that finds repeats, and open suggestions |
| `drafts.js` | Where unsaved changes are kept on the device |
| `useIdeas.js` | CRUD for `iddiotIdea` docs (idea bank) |
| `rules/links.js` | Where the link word stands, moving it, finding links nobody has marked, and when the book shows a line instead of the word |
| `rules/pairs.js` | The app and book edition of the same round, and which corrections fit both |
| `rules/trim.js` | Changes a script can suggest: move an aside to «Visste du», strike praise, ask straight |
| `rules/used.js` | Looks up whether an answer, a name or a theme is used before, in every round in the app and the book |
| `rules/diff.js` | Before and after, word by word |
| `useClaude.js` | Asks Claude Code on this machine, and shows the answer while it is written. Only in `npm run lokal` and `npm run demo` |
| `chats.js` | The chat about each round, kept on the device: what is said, what is half written, which questions are picked, and the suggestions with the writer's own changes. Cleared when everything is decided and saved. Shown by `ChatPanel.vue`, with `ScopePicker.vue` and `SuggestionSteps.vue` |
| `rules/chain.js` | Whether the links still hold after a change, and where a new question goes |
| `useAutoNumber.js` | Assigns next `roundNumber` when marking round as done |
| `useAuth.js` | Login against `/api/session` |

### Editor (Portable Text ↔ TipTap)

| File | Purpose |
|------|---------|
| `portableTextToTiptap.js` | Converts Sanity PT block → TipTap JSON doc |
| `tiptapToPortableText.js` | Converts TipTap JSON → Sanity PT block |
| `TransitionInMark.js` | TipTap Mark extension for `transitionIn` annotations |
| `TransitionOutMark.js` | TipTap Mark extension for `transitionOut` annotations |
| `QuestionEditor.vue` | Reusable TipTap editor for a single PT block |

### Views

| View | Route | Purpose |
|------|-------|---------|
| `RoundListView` | `/`, `/bok` | Runder i appen eller boka, med søk og filter |
| `RoundEditorView` | `/round/:id`, `/bok/:id` | Ett spørsmål åpent om gangen, med `LinkPicker` mellom dem og `AppPreview` eller `BookPreview` ved siden av |
| `SuggestionsView` | `/forslag` | Alle åpne forslag |
| `ImageTasksView` | `/image-tasks` | Spørsmål med bildenotat men uten bilde |
| `LoginView` | `/login` | Passcode-innlogging |

## Key Patterns

- **Composition API** with `<script setup>` throughout
- **Portable Text:** Spørsmål og svar er Sanity Portable Text (arrays av blocks). Serialiseres til/fra TipTap JSON ved lesing/skriving
- **Options are plain strings** (not Portable Text)
- **Transition word marks:** `transitionIn`/`transitionOut` annotations med sub-word selection support
- **Unknown marks preserved:** `helpText` og andre ukjente annotations bevares gjennom round-trips via `preservedMarkDefs` sidecar
- **Merge-patch saves:** Henter eksisterende doc fra Sanity, sammenligner, og skriver kun endrede felter. Bevarer `extraImage` og andre felt appen ikke redigerer
- **Editions:** En bokrunde peker på apprunden med `appRound`, og spørsmålene med `origin`. De lagres hver for seg. `carryOver` finner rettelser som passer begge steder, og lar egen tekst stå
- **Gap:** I boka blir koblingsordet en strek når det røper svaret før. `gap` på spørsmålet overstyrer regelen
- **Previews:** Etterligner Iddiotquiz (`src/wall`) og en bokside på 120 × 190 mm. Endres spillet mye, må `AppPreview` følge etter
- **Claude:** `local/claude.js` starter `claude -p` uten verktøy, med regelboka og `MEDSKRIVER.md` fra PusleguttaCMS. Den bruker eierens egen innlogging, svarer bare den lokale siden, og er aldri med på nettet
- **Scope:** Claude leser alltid hele runden, men får bare endre spørsmålene som er valgt. `limits` i `local/prompt.js` sier hva overgangene til de låste krever, og `fromAnswer` kaster forslag til dem
- **Chain:** `brokenLinks` varsler når bare den ene enden av en kobling er endret. Den kan ikke høre rim eller dobbeltbetydninger, så brukeren kan si at koblingen er fin
- **History:** Hjelp som blir brukt, lagres som `iddiotSuggestion` med `before` og `final`. `HistoryList` viser det som en git-logg. Claude får de siste valgene med seg
- **Conflicts:** `saveRound` tar imot `_rev`. Er runden lagret et annet sted, kastes `RoundChanged`, og brukeren velger
- **Changes:** `rules/content.js` sammenligner innhold uten nøkler, så TipTap sin egen omskriving ikke teller som endring
- **Rules:** `docs/innhold/REGLER.md` i PusleguttaCMS er regelboka. Endres en regel der, endres den også i `src/rules/index.js`
- **Suggestions:** KI skriver aldri direkte i et spørsmål. Den legger et `iddiotSuggestion`, som brukes eller avvises her
- **Asker:** `asker` på spørsmålet sier hvem som spør i appen. Nøklene i `config/askers.js` er de samme som i Iddiotquiz (`src/wall/people.js`). Tomt betyr at Berrum og Beyer bytter på. Bokrunder har ikke feltet
- **Auto-numbering:** Runder uten `roundNumber` er utkast. Nummer tildeles automatisk ved status `done`
- **Dark mode:** `.dark-mode` class on `<html>` + `<body>`, tokens in `variables.css`
- **localStorage draft backup:** Ulagrede endringer caches i localStorage og gjenopprettes ved reload
- **Responsive:** Hamburger-meny på mobil, sidebar overlay for idebank, sticky top bar

## Sanity CMS

- **Project:** `zlkgs6oe`, dataset: `production`
- **Schema types:** Definert i `PusleguttaCMS/schemaTypes/`
- **Relevant types:** `iddiotRound` (app), `iddiotBookRound` (bok), `iddiotSuggestion` (forslag), `iddiotIdea` (idébank)
- **Private ids:** Datasettet er offentlig. Bokrunder og forslag har id med punktum (`bok.…`, `forslag.…`), som bare kan leses med token
- **CORS:** Trengs ikke, siden kallene går via serveren

## Deployment

```bash
# Try it with a copy of the rounds, without login. Nothing is saved
npm run demo

# The real rounds, with help from Claude Code on this machine. Saves for real
npm run lokal

# Local development
npm run dev

# Server functions on your own machine (values in .dev.vars)
npm run build && npm run dev:api

# Build and deploy to Cloudflare Pages
npm run deploy

# Set by the owner. Take effect at the next deploy
wrangler pages secret put SANITY_TOKEN --project-name puslegutta-skrive
wrangler pages secret put PASSCODE --project-name puslegutta-skrive   # at least 12 characters
```

## Commit Message Rules

- No `Co-Authored-By` lines
- Imperative mood, capitalize first word
- Short (under 72 chars), descriptive

## Code Style

- Follow existing patterns in the codebase
- Don't add unnecessary abstractions
- All color values must use CSS custom properties — no hardcoded rgba/hex
- Norwegian for user-facing text, English for code identifiers

## Shared Playbooks

- **SEO, Testing & Security**: See `/Users/nicolay/Puslegutta/Fathom/docs/playbooks/seo-testing-security-playbook.md` — reusable patterns for static SEO pages, structured data, AI discoverability, content obfuscation, and security testing
