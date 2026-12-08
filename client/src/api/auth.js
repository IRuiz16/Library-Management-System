import { request } from './client.js'
import { getMyLoans } from './reader.js'

export async function getAccount(signal, notifyExpiration = true) {
  const reader = await request('/readers/me', { signal, notifyExpiration })
  const loans = await getMyLoans(signal, notifyExpiration)
  if (!reader || typeof reader.name !== 'string' || !Array.isArray(loans)) {
    throw new Error('The library service returned an unexpected account format.')
  }
  return { reader, loans }
}

export async function signIn(email, password, signal) {
  await request('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
    signal,
  })
  return getAccount(signal)
}

export async function registerAccount(details, signal) {
  await request('/auth/register', { method: 'POST', body: JSON.stringify(details), signal })
  try {
    return await getAccount(signal)
  } catch (error) {
    if (error.status !== 401) {
      throw new Error(
        'Your account was created, but its details could not be loaded. Please try signing in with your new account.',
        { cause: error },
      )
    }
    throw error
  }
}

export async function signInLibrarian(identifier, password, signal) {
  await request('/librarian/login', {
    method: 'POST',
    body: JSON.stringify({
      identifier: String(identifier).trim(),
      password,
    }),
    signal,
  })

  return request('/librarian/dashboard', { signal })
}

export function signOut(type = 'reader') {
  return type === 'librarian'
    ? request('/librarian/logout', { method: 'POST', signal: AbortSignal.timeout(15000) })
    : request('/auth/logout', { method: 'POST', signal: AbortSignal.timeout(15000) })
}
