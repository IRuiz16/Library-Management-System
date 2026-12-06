import { request } from './client.js'

export function getMyHolds(signal, includeHistory = false) {
  return request(`/readers/me/holds${includeHistory ? '?include_history=true' : ''}`, { signal })
}

export function placeBookHold(ISBN, signal) {
  return request('/readers/me/holds', {
    method: 'POST',
    body: JSON.stringify({ ISBN }),
    signal,
  })
}

export function cancelBookHold(holdId, signal) {
  return request(`/readers/me/holds/${holdId}`, { method: 'DELETE', signal })
}
