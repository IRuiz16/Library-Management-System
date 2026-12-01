// Vite proxies /api to Python locally. Override only for another deployment.
const baseUrl = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/$/, '')

export async function request(path, options = {}) {
  const { notifyExpiration = true, ...fetchOptions } = options
  const response = await fetch(`${baseUrl}${path}`, {
    credentials: 'include',
    ...fetchOptions,
    headers: { 'Content-Type': 'application/json', ...options.headers },
  })
  if (!response.ok) {
    const body = await response.json().catch(() => ({}))
    const detail = Array.isArray(body.detail)
      ? body.detail.map((item) => `${item.loc?.at(-1) || 'Input'}: ${item.msg}`).join(' ')
      : body.detail
    if (
      response.status === 401 &&
      notifyExpiration &&
      !path.startsWith('/auth/') &&
      path !== '/librarian/login'
    ) {
      window.dispatchEvent(new Event('library:session-expired'))
    }
    const error = new Error(
      typeof detail === 'string'
        ? detail
        : 'The library service could not complete your request. Please try again.',
    )
    error.status = response.status
    throw error
  }
  return response.status === 204 ? null : response.json()
}

export function managementRequest(path, options = {}) {
  const timeout = AbortSignal.timeout(15000)
  return request(path, {
    ...options,
    signal: options.signal ? AbortSignal.any([options.signal, timeout]) : timeout,
  })
}
