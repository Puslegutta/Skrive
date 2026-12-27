/** The two places a round can live. Book rounds have ids with a dot, which Sanity keeps out of the public API. */
export const CHANNELS = {
  app: { type: 'iddiotRound', label: 'App', name: 'Runde', path: '/', edit: '/round/', prefix: '' },
  book: { type: 'iddiotBookRound', label: 'Bok', name: 'Bokrunde', path: '/bok', edit: '/bok/', prefix: 'bok.' },
}
export const channelOf = type => Object.keys(CHANNELS).find(c => CHANNELS[c].type === type) || 'app'
export const editPath = (channel, id) => CHANNELS[channel].edit + id.slice(CHANNELS[channel].prefix.length)
export const roundName = (channel, round) => (round.roundNumber ? `${CHANNELS[channel].name} ${round.roundNumber}` : 'Utkast')
