// `npm run lokal`: Skrive on this machine with the real rounds. Reading and saving go through the deployed site, with the same login.
const SITE = 'https://puslegutta-skrive.pages.dev'

export const live = {
  '/api': {
    target: SITE,
    changeOrigin: true,
    configure(proxy) {
      // The guard in claude.js has already turned away other pages
      proxy.on('proxyReq', req => req.setHeader('Origin', SITE))
      // This server has no https, and Safari does not keep a Secure cookie without it
      proxy.on('proxyRes', res => {
        const cookies = res.headers['set-cookie']
        if (cookies) res.headers['set-cookie'] = cookies.map(c => c.replace(/;\s*Secure/i, ''))
      })
    },
  },
}
