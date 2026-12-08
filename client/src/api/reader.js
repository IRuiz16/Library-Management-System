import { request } from './client.js'

export function getMyLoans(signal, notifyExpiration = true) {
  return request('/readers/me/loans', { signal, notifyExpiration })
}

export function payDemoFines(amountCents, paymentId) {
  return request('/readers/me/fines/demo-payment', {
    method: 'POST',
    body: JSON.stringify({ amount_cents: amountCents, payment_id: paymentId }),
    signal: AbortSignal.timeout(15000),
  })
}
