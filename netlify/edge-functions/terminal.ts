// curl gets a page made for a terminal instead of a wall of HTML. Netlify runs
// this only for requests whose user agent matches, ahead of the page cache, so
// browsers never pass through it. Asking for HTML by name still gets HTML.

export default function terminal(request: Request): URL | undefined {
  if (request.headers.get('accept')?.includes('text/html')) return undefined
  const { pathname } = new URL(request.url)
  // Essays' old dated addresses redirect in next.config.mjs; let them, and curl
  // arrives back here at the new one.
  if (/^\/blog\/\d{4}\./.test(pathname)) return undefined
  return new URL(`/api/ansi${pathname.replace(/\/+$/, '')}/`, request.url)
}

export const config = {
  header: { 'user-agent': '^(curl|HTTPie|xh)/' },
  method: 'GET',
  // Any trouble here and curl gets the ordinary page.
  onError: 'bypass',
  path: ['/', '/about', '/blog', '/blog/*', '/lab', '/lab/*', '/projects', '/projects/*', '/resume'],
}
