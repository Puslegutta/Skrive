/** What Claude can be asked to do with one question. The page shows the label, and the local server reads the task. */
export const ASKS = [
  { key: 'short', label: 'Kortere', task: 'Kort ned spørsmålet til rundt 12 ord. Behold det som trengs for at bare ett svar er riktig, og det som gir en vei inn.' },
  { key: 'info', label: 'Flytt til Visste du', task: 'Ta fakta som ikke hjelper noen å svare, ut av spørsmålet og skriv dem om til en god, kort tekst i extraInfo. Bruk bare fakta som allerede står i spørsmålet eller i extraInfo. Finnes det tekst i extraInfo fra før, slå dem sammen.' },
  { key: 'angle', label: 'Ny vinkel', task: 'Behold svaret og koblingene, men spør på en annen måte: en uventet vinkel, et bilde i hodet, eller noe man kan tenke seg fram til.' },
  { key: 'voice', label: 'Mer muntlig', task: 'Skriv om så det høres ut som noe en venn spør om over bordet. Ingen ros, ingen innskudd, ingen leksikonsetninger.' },
  { key: 'options', label: 'Gale svar', task: 'Lag tre nye gale svar i options. Samme type og lengde som det riktige, fristende, og umulige å forsvare som riktige.', only: 'app' },
  { key: 'link', label: 'Bedre kobling', task: 'Finn en bedre kobling mellom forrige svar og dette spørsmålet. Helst del av et ord, et ord gjemt i et ord, eller lyd. Skriv om spørsmålet så ordet inn står der på en naturlig måte, og oppgi transitionIn slik det står i teksten.' },
]
