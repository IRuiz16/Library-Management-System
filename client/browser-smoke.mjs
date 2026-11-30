/* global Buffer, process */
// Run with Vite on port 5173. API responses are isolated fixtures; no MySQL writes.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { createDemoAccount, createLibrarianDemoAccount } from './src/data.js'
import { createDemoCatalog } from './src/catalog.js'

const profile = await mkdtemp(join(tmpdir(), 'library-merge-browser-'))
const browser = spawn(process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe', [
  '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
  '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank',
], { windowsHide: true, stdio: 'ignore' })
let socket
try {
  let port
  for (let attempt = 0; attempt < 100; attempt++) {
    try { port = Number((await readFile(join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0]); break }
    catch { await delay(100) }
  }
  assert.ok(port, 'Chrome must start with a debugging port')
  const pages = await fetch(`http://127.0.0.1:${port}/json/list`).then(response => response.json())
  socket = new WebSocket(pages.find(page => page.type === 'page').webSocketDebuggerUrl)
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject })
  let nextId = 0
  const pending = new Map()
  const exceptions = []
  const reader = createDemoAccount()
  const librarian = createLibrarianDemoAccount()
  const catalog = createDemoCatalog()
  let role = null
  function send(method, params = {}) {
    const id = ++nextId
    return new Promise((resolve, reject) => {
      pending.set(id, { resolve, reject })
      socket.send(JSON.stringify({ id, method, params }))
    })
  }
  async function respond(event) {
    const path = new URL(event.request.url).pathname.replace(/^\/api/, '')
    let status = 200
    let body
    if (path === '/auth/register') {
      const data = JSON.parse(event.request.postData)
      reader.reader.name = data.name
      reader.reader.email = data.email
      role = 'reader'
      status = 201
      body = { message: 'Created' }
    } else if (path === '/auth/login' || path === '/librarian/login') {
      const data = JSON.parse(event.request.postData)
      if (data.password === 'wrong') { status = 401; body = { detail: 'Invalid credentials' } }
      else { role = path.startsWith('/librarian') ? 'librarian' : 'reader'; body = { message: 'Signed in' } }
    } else if (path.endsWith('/logout')) { role = null; body = { message: 'Signed out' } }
    else if (path === '/librarian/dashboard' && role === 'librarian') body = librarian
    else if (path === '/readers/me' && role === 'reader') body = reader.reader
    else if (path === '/readers/me/loans' && role === 'reader') body = reader.loans
    else if (path === '/books') body = catalog
    else if (path === '/readers/me/holds') { status = 404; body = { detail: 'Not Found' } }
    else if (path.startsWith('/librarian/search/') && role === 'librarian') {
      const field = path.endsWith('/catalog') ? 'catalog' : path.endsWith('/loans') ? 'loans' : 'readers'
      const query = new URL(event.request.url).searchParams.get('q').toLowerCase()
      body = librarian[field].filter(item => Object.values(item).join(' ').toLowerCase().includes(query))
    } else { status = 401; body = { detail: 'Sign in required' } }
    await send('Fetch.fulfillRequest', {
      requestId: event.requestId, responseCode: status,
      responseHeaders: [{ name: 'Content-Type', value: 'application/json' }],
      body: Buffer.from(JSON.stringify(body)).toString('base64'),
    })
  }
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data)
    if (message.id) {
      const entry = pending.get(message.id)
      pending.delete(message.id)
      if (message.error) entry?.reject(new Error(message.error.message))
      else entry?.resolve(message.result)
    } else if (message.method === 'Fetch.requestPaused') {
      respond(message.params).catch(error => {
        // React StrictMode and navigation cancel in-flight requests.
        if (error.message !== 'Invalid InterceptionId.') exceptions.push(error.message)
      })
    } else if (message.method === 'Runtime.exceptionThrown') {
      exceptions.push(message.params.exceptionDetails.exception?.description || message.params.exceptionDetails.text)
    }
  }
  await send('Runtime.enable')
  await send('Page.enable')
  await send('Fetch.enable', { patterns: [{ urlPattern: '*/api/*' }] })
  async function evaluate(expression) {
    const result = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text)
    return result.result.value
  }
  async function wait(expression) {
    for (let attempt = 0; attempt < 150; attempt++) {
      if (await evaluate(expression)) return
      await delay(50)
    }
    throw new Error(`Timed out waiting for ${expression}`)
  }
  const text = value => `document.body.innerText.includes(${JSON.stringify(value)})`
  async function click(label) {
    await evaluate(`(() => {
      const button = [...document.querySelectorAll('button')].find(item => item.offsetParent !== null && (item.textContent.includes(${JSON.stringify(label)}) || item.getAttribute('aria-label')?.startsWith(${JSON.stringify(label)})));
      if (!button) throw new Error('Missing button: ' + ${JSON.stringify(label)});
      button.click();
    })()`)
  }
  async function fill(id, value) {
    await evaluate(`(() => {
      const input = document.getElementById(${JSON.stringify(id)});
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, ${JSON.stringify(value)});
      input.dispatchEvent(new Event('input', { bubbles: true }));
    })()`)
  }
  async function logout() {
    await evaluate("document.querySelector('button.signout').click()")
    await wait("Boolean(document.getElementById('email'))")
  }
  async function reload() { await send('Page.reload'); await delay(150) }
  await send('Page.navigate', { url: 'http://127.0.0.1:5173' })
  await wait("Boolean(document.getElementById('email')) && !document.getElementById('email').disabled")
  await click('Create an account')
  await fill('full-name', 'Browser Reader')
  await fill('email', 'browser@example.com')
  await fill('password', 'LibraryTest123!')
  await fill('confirm-password', 'LibraryTest123!')
  await click('Create account')
  await wait(text('Hello, Browser.'))
  await reload()
  await wait(text('Hello, Browser.'))
  await click('Search books')
  await wait(text('6 books found'))
  assert.equal(await evaluate(text('Reservations are currently unavailable')), false)
  await fill('catalog-query', 'austen')
  await wait(text('1 book found'))
  await click('View details for')
  await wait(text('About this book'))
  await click('Close')
  await logout()
  console.log('PASS reader registration, refresh restoration, catalog despite missing holds, search, details, logout')

  await fill('email', '100')
  await fill('password', 'wrong')
  await click('Sign in')
  await wait(text('Invalid credentials'))
  await fill('password', 'LibraryTest123!')
  await click('Sign in')
  await wait(text('LIBRARIAN DESK'))
  await reload()
  await wait(text('LIBRARIAN DESK'))
  await click('Catalog')
  await wait(text('6 titles found'))
  await evaluate(`(() => {
    const input = document.querySelector('input[type="search"]');
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, 'austen');
    input.dispatchEvent(new Event('input', { bubbles: true }));
  })()`)
  await wait(text('1 title found'))
  await click('Active Loans')
  await wait(text('4 loans found'))
  await click('Members')
  await wait(text('5 members found'))
  await logout()
  console.log('PASS librarian invalid login, login, refresh restoration, catalog search, loans, members, logout')

  await fill('email', 'browser@example.com')
  await fill('password', 'LibraryTest123!')
  await click('Sign in')
  await wait(text('Hello, Browser.'))
  await logout()
  await click('Explore demo account')
  await wait(text('Hello, Alex.'))
  await click('Search books')
  await wait(text('6 books found'))
  await logout()
  await click('Librarian demo')
  await wait(text('LIBRARIAN DESK'))
  await click('Catalog')
  await wait(text('6 titles found'))
  assert.deepEqual(exceptions, [], 'No browser JavaScript exceptions')
  console.log('PASS reader login and both demo dashboards; no browser JavaScript exceptions')
} finally {
  socket?.close()
  browser.kill()
  await delay(500)
  await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
}
