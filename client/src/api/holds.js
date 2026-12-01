import { request } from './client.js'

export function getMyHolds(signal) {
  return request('/readers/me/holds', { signal })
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
