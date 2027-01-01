/** What Claude can be asked to do with one question. The page shows the label, and the local server reads the task. */
export const ASKS = [
  { key: 'short', label: 'Kortere', task: 'Kort ned spørsmålet til rundt 12 ord. Behold det som trengs for at bare ett svar er riktig, og det som gir en vei inn.' },
  { key: 'info', label: 'Flytt til Visste du', task: 'Ta fakta som ikke hjelper noen å svare, ut av spørsmålet og skriv dem om til en god, kort tekst i extraInfo. Bruk bare fakta som allerede står i spørsmålet eller i extraInfo. Finnes det tekst i extraInfo fra før, slå dem sammen.' },
  { key: 'angle', label: 'Ny vinkel', task: 'Behold svaret og koblingene, men spør på en annen måte: en uventet vinkel, et bilde i hodet, eller noe man kan tenke seg fram til.', only: 'app' },
  { key: 'apart', label: 'Annen vinkel enn appen', task: 'Spør om noe annet enn apputgaven gjør, helst med et annet svar som også passer i kjeden. Behold det som kobler til spørsmålet før og etter. Går det ikke, behold svaret og bytt vinkel helt.', only: 'book' },
  { key: 'alone', label: 'Løses uten alternativer', task: 'Boka har ingen svaralternativer. Skriv om så leseren har en vei inn: et hint, et kjent navn eller noe å resonnere fra. Bare ett svar skal være riktig.', only: 'book' },
  { key: 'hide', label: 'Røper mindre', task: 'Leseren ser hele siden. Skriv om så spørsmålet ikke røper svaret på noe annet spørsmål, verken med hele ord eller deler av ord. Se på merknadene fra Skrive.', only: 'book' },
  { key: 'voice', label: 'Mer muntlig', task: 'Skriv om så det høres ut som noe en venn spør om over bordet. Ingen ros, ingen innskudd, ingen leksikonsetninger.' },
  { key: 'options', label: 'Gale svar', task: 'Lag tre nye gale svar i options. Samme type og lengde som det riktige, fristende, og umulige å forsvare som riktige.', only: 'app' },
  { key: 'link', label: 'Bedre kobling', task: 'Finn en bedre kobling mellom forrige svar og dette spørsmålet. Helst del av et ord, et ord gjemt i et ord, eller lyd. Skriv om spørsmålet så ordet inn står der på en naturlig måte, og oppgi transitionIn slik det står i teksten.' },
]

/** What a good round is in each place, and what to look for when the whole round is read. */
export const PLACES = {
  app: {
    aim: 'Runden er til appen. Spilleren ser ett spørsmål om gangen og har fått svaret før neste, så et spørsmål kan bygge på forrige svar. Ordet som kobler inn, vises før spilleren svarer og skal ikke røpe noe. Hvert spørsmål har tre gale svar av samme type.',
    review: 'Gå gjennom hele runden som apprunde. Finn det som bør bli bedre: for lange spørsmål, fyll, svake koblinger, koblingsord som røper, gale svar som er for lette eller kan forsvares, spørsmål som er brukt før, og fakta som hører hjemme i Visste du.',
  },
  book: {
    aim: 'Runden er til boka. Leseren ser hele siden samtidig og har ingen svaralternativer, så ikke foreslå options. Ingen spørsmål kan røpe svaret på et annet, alt må kunne løses uten alternativer, og fakta må stå seg i årevis. Høyst tre spørsmål kan ha samme svar og vinkel som i appen.',
    review: 'Gå gjennom hele runden og gjør den klar for boka. Ta det viktigste først: spørsmål som røper hverandre, spørsmål som er for like appen, spørsmål som ikke kan løses uten alternativer, og fakta som kan bli utdatert. Deretter lengde, fyll og koblinger. Velg selv hvilke tre som best tåler å stå som i appen, og la dem være.',
  },
}

/** Asks for a look at the whole round. The local server adds what to look for. */
export const REVIEW = 'Gå gjennom hele runden'

/** Ways to start a chat. */
export const STARTS = {
  question: { app: ['Gi meg en helt annen vinkel', 'Er dette for lett eller for vanskelig?', 'Har vi brukt dette før?'], book: ['Kan dette løses uten alternativer?', 'Finn et annet svar enn i appen', 'Har vi brukt dette før?'] },
  several: { app: ['Gjør dem bedre', 'Finn nye spørsmål og svar, men hold kjeden', 'Gjør dem kortere og mer muntlige'], book: ['Gjør dem klare for boka', 'Finn andre svar enn i appen, men hold kjeden', 'Gjør dem kortere og mer muntlige'] },
  round: { app: ['Hva er svakest i runden?', 'Hvilken kobling er dårligst?', 'Hva må endres for at den passer i boka?'], book: ['Hva mangler før den er klar for boka?', 'Hvilke tre kan stå som i appen?', 'Røper noen av spørsmålene hverandre?'] },
}
