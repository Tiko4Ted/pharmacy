export const json = (res, status, payload) => {
  res.status(status).setHeader('Content-Type', 'application/json').end(JSON.stringify(payload))
}

export const methodNotAllowed = (res, methods) => {
  res.setHeader('Allow', methods.join(', '))
  json(res, 405, { error: 'Method not allowed' })
}

export const readJson = async (req, maxBytes = 32 * 1024) => {
  if (req.body && typeof req.body === 'object') return req.body
  let raw = ''
  for await (const chunk of req) {
    raw += chunk
    if (Buffer.byteLength(raw, 'utf8') > maxBytes) {
      const error = new Error('Request body is too large')
      error.statusCode = 413
      throw error
    }
  }
  return raw ? JSON.parse(raw) : {}
}

export const parseCookies = (req) => Object.fromEntries((req.headers.cookie || '').split(';').filter(Boolean).map((part) => {
  const index = part.indexOf('=')
  return [part.slice(0, index).trim(), decodeURIComponent(part.slice(index + 1).trim())]
}))

export const setSessionCookie = (res, token, maxAge = 60 * 60 * 24 * 30) => {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : ''
  res.setHeader('Set-Cookie', `duka_session=${encodeURIComponent(token)}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${maxAge}${secure}`)
}

export const clearSessionCookie = (res) => {
  res.setHeader('Set-Cookie', 'duka_session=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0')
}
