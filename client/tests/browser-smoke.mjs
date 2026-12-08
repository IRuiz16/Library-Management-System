/* global Buffer, process */
// Run with Vite on port 5173. API responses are isolated fixtures; no MySQL writes.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { createDemoAccount, createLibrarianDemoAccount } from '../src/data/demoAccounts.js'
import { createDemoCatalog } from '../src/data/demoCatalog.js'

const profile = await mkdtemp(join(tmpdir(), 'library-merge-browser-'))
const browser = spawn(
  process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  [
    '--headless=new',
    '--disable-gpu',
    '--no-first-run',
    '--no-default-browser-check',
    '--remote-debugging-port=0',
    `--user-data-dir=${profile}`,
    'about:blank',
  ],
  { windowsHide: true, stdio: 'ignore' },
)
let socket
try {
  let port
  for (let attempt = 0; attempt < 100; attempt++) {
    try {
      port = Number((await readFile(join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0])
      break
    } catch {
      await delay(100)
    }
  }
  assert.ok(port, 'Chrome must start with a debugging port')
  const pages = await fetch(`http://127.0.0.1:${port}/json/list`).then((response) =>
    response.json(),
  )
  socket = new WebSocket(pages.find((page) => page.type === 'page').webSocketDebuggerUrl)
  await new Promise((resolve, reject) => {
    socket.onopen = resolve
    socket.onerror = reject
  })
  let nextId = 0
  const pending = new Map()
  const exceptions = []
  const reader = createDemoAccount()
  const librarian = createLibrarianDemoAccount()
  const catalog = createDemoCatalog()
  const inventory = new Map()
  let nextCopyId = 100
  function bookDetails(ISBN) {
    const book =
      catalog.find((item) => item.ISBN === ISBN) ||
      librarian.catalog.find((item) => item.ISBN === ISBN)
    return (
      book && {
        auth_id: 1,
        publisher_id: 1,
        publisher: 'Test Press',
        publication_year: 2024,
        summary: '',
        ...book,
      }
    )
  }
  function syncCopies(ISBN) {
    const copies = inventory.get(ISBN) || []
    const total = copies.length
    const available = copies.filter((copy) => copy.available).length
    const row = librarian.catalog.find((item) => item.ISBN === ISBN)
    if (row) Object.assign(row, { copiesTotal: total, copiesAvailable: available })
    const book = catalog.find((item) => item.ISBN === ISBN)
    if (book) Object.assign(book, { total_copies: total, available_copies: available })
  }
  const staff = []
  let role = null
  let assessedFineCents = 0
  let apiRequests = 0
  let holdServiceAvailable = false
  let nextHoldId = 1
  const holds = []
  const staffHolds = [
    {
      hold_id: 100,
      reader_id: 1001,
      readerName: 'Alex Morgan',
      ISBN: '9780141439518',
      title: 'Pride and Prejudice',
      created_at: '2026-12-01',
      status: 'WAITING',
    },
  ]
  function send(method, params = {}) {
    const id = ++nextId
    return new Promise((resolve, reject) => {
      pending.set(id, { resolve, reject })
      socket.send(JSON.stringify({ id, method, params }))
    })
  }
  async function respond(event) {
    apiRequests++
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
      if (path === '/librarian/login') {
        assert.equal(typeof data.identifier, 'string')
        assert.equal(data.login_id, undefined)
      }
      if (
        data.password === 'wrong' ||
        (path === '/librarian/login' &&
          !/^\d+$/.test(data.identifier) &&
          !staff.some((member) => member.email === data.identifier))
      ) {
        status = 401
        body = { detail: 'Invalid credentials' }
      } else {
        role = path.startsWith('/librarian') ? 'librarian' : 'reader'
        body = { message: 'Signed in' }
      }
    } else if (path.endsWith('/logout')) {
      role = null
      body = { message: 'Signed out' }
    } else if (path === '/librarian/dashboard' && role === 'librarian') body = librarian
    else if (path === '/librarian/staff' && role === 'librarian') {
      if (event.request.method === 'POST') {
        const data = JSON.parse(event.request.postData)
        assert.deepEqual(Object.keys(data).sort(), ['email', 'name', 'password'])
        if (staff.some((member) => member.email === data.email)) {
          status = 400
          body = { detail: 'A staff account with this email already exists.' }
        } else {
          body = { staff_id: 7, login_id: 107, name: data.name, email: data.email }
          staff.push(body)
          status = 201
        }
      } else body = staff
    } else if (path === '/readers/me' && role === 'reader')
      body = {
        ...reader.reader,
        fine_balance_cents: assessedFineCents,
        hold_blocked: assessedFineCents >= 500,
        daily_fine_cents: 25,
        hold_limit_cents: 500,
      }
    else if (path === '/readers/me/loans' && role === 'reader') body = reader.loans
    else if (path === '/readers/me/fines/demo-payment' && role === 'reader') {
      const data = JSON.parse(event.request.postData)
      assert.deepEqual(Object.keys(data).sort(), ['amount_cents', 'payment_id'])
      assert.equal(data.amount_cents, assessedFineCents)
      assessedFineCents = 0
      body = {
        paid_cents: data.amount_cents,
        fine_balance_cents: 0,
        hold_blocked: false,
        payment_id: data.payment_id,
        demo: true,
      }
    } else if (path === '/books') body = catalog
    else if (path.startsWith('/books/')) {
      body = bookDetails(path.split('/').at(-1))
      if (!body) {
        status = 404
        body = { detail: 'Book not found.' }
      }
    } else if (path === '/librarian/books/options' && role === 'librarian')
      body = {
        authors: [{ auth_id: 1, name: 'Jane Austen' }],
        publishers: [{ publisher_id: 1, name: 'Test Press' }],
      }
    else if (path.startsWith('/librarian/books') && role === 'librarian') {
      const method = event.request.method
      const data = event.request.postData ? JSON.parse(event.request.postData) : null
      const parts = path.split('/')
      const ISBN = parts[3]
      if (parts[4] === 'copies') {
        const copies = inventory.get(ISBN) || []
        const id = Number(parts[5])
        const copy = copies.find((item) => item.copy_id === id)
        if (method === 'GET') body = copies
        else if (method === 'POST') {
          body = {
            copy_id: nextCopyId++,
            ISBN,
            ...data,
            available: data.copy_condition === 'REPAIR' ? 0 : 1,
            has_loans: 0,
          }
          copies.push(body)
          inventory.set(ISBN, copies)
          status = 201
        } else if (!copy) {
          status = 404
          body = { detail: 'Copy not found.' }
        } else if (method === 'PATCH') {
          Object.assign(copy, data, { available: data.copy_condition === 'REPAIR' ? 0 : 1 })
          body = copy
        } else if (copy.has_loans) {
          status = 409
          body = { detail: 'Cannot delete a copy with borrowing history.' }
        } else {
          copies.splice(copies.indexOf(copy), 1)
          status = 204
        }
        syncCopies(ISBN)
      } else if (method === 'POST') {
        if (bookDetails(data.ISBN)) {
          status = 409
          body = { detail: 'A book with this ISBN already exists.' }
        } else {
          const book = {
            ...data,
            author: 'Jane Austen',
            publisher: 'Test Press',
            total_copies: 1,
            available_copies: 1,
          }
          catalog.push(book)
          librarian.catalog.push({ ...book, copiesTotal: 1, copiesAvailable: 1 })
          inventory.set(data.ISBN, [
            {
              copy_id: nextCopyId++,
              ISBN: data.ISBN,
              shelf_location: data.shelf_location || 'New arrivals',
              copy_condition: 'GOOD',
              available: 1,
              has_loans: 0,
            },
          ])
          body = { ISBN: data.ISBN, message: 'Book added with one available copy.' }
          status = 201
        }
      } else if (method === 'PATCH') {
        Object.assign(
          catalog.find((item) => item.ISBN === ISBN),
          data,
        )
        Object.assign(
          librarian.catalog.find((item) => item.ISBN === ISBN),
          data,
        )
        body = bookDetails(ISBN)
      } else if ((inventory.get(ISBN) || []).length) {
        status = 409
        body = { detail: 'Cannot delete a book with existing copies, loans, or reports.' }
      } else {
        catalog.splice(
          catalog.findIndex((item) => item.ISBN === ISBN),
          1,
        )
        librarian.catalog.splice(
          librarian.catalog.findIndex((item) => item.ISBN === ISBN),
          1,
        )
        status = 204
      }
    } else if (path.startsWith('/readers/me/holds') && role === 'reader') {
      if (!holdServiceAvailable) {
        status = 404
        body = { detail: 'Not Found' }
      } else if (event.request.method === 'GET')
        body =
          new URL(event.request.url).searchParams.get('include_history') === 'true'
            ? holds
            : holds.filter((hold) => hold.status === 'WAITING')
      else if (event.request.method === 'DELETE') {
        const hold = holds.find((item) => item.hold_id === Number(path.split('/').at(-1)))
        if (!hold) {
          status = 404
          body = { detail: 'Hold not found.' }
        } else {
          hold.status = 'CANCELLED'
          status = 204
        }
      } else {
        const data = JSON.parse(event.request.postData)
        const book = catalog.find((item) => item.ISBN === data.ISBN)
        if (!book) {
          status = 404
          body = { detail: 'Book not found.' }
        } else if (book.available_copies > 0) {
          status = 409
          body = { detail: 'Copies are available.' }
        } else if (holds.some((hold) => hold.ISBN === data.ISBN && hold.status === 'WAITING')) {
          status = 409
          body = { detail: 'You already have a hold on this book.' }
        } else {
          body = {
            hold_id: nextHoldId++,
            ISBN: book.ISBN,
            title: book.title,
            author: book.author,
            created_at: '2026-12-05T12:00:00',
            status: 'WAITING',
            queue_position: 1,
          }
          holds.push(body)
          status = 201
        }
      }
    } else if (path === '/librarian/holds/active' && role === 'librarian') {
      const query = new URL(event.request.url).searchParams.get('q').toLowerCase()
      body = staffHolds.filter(
        (hold) =>
          hold.status === 'WAITING' && Object.values(hold).join(' ').toLowerCase().includes(query),
      )
    } else if (path === '/librarian/copies/available' && role === 'librarian') {
      body = [{ copy_id: 500, shelf_location: 'A1', copy_condition: 'GOOD' }]
    } else if (path === '/librarian/loans/checkout' && role === 'librarian') {
      const data = JSON.parse(event.request.postData)
      assert.equal(data.reader_id, 1001)
      assert.equal(data.copy_id, 500)
      librarian.loans.push({
        reserve_id: 500,
        ISBN: '9780141439518',
        title: 'Pride and Prejudice',
        readerName: 'Alex Morgan',
        readerId: 1001,
        author: 'Jane Austen',
        reserve_date: '2026-12-05',
        due_date: '2026-12-19',
        return_date: null,
      })
      staffHolds[0].status = 'FULFILLED'
      body = { message: 'Book checked out successfully.', reserve_id: 500 }
    } else if (path === '/librarian/loans/500/return' && role === 'librarian') {
      librarian.loans.find((loan) => loan.reserve_id === 500).return_date = '2026-12-06'
      body = { message: 'Book returned successfully.' }
    } else if (path.startsWith('/librarian/search/') && role === 'librarian') {
      const field = path.endsWith('/catalog')
        ? 'catalog'
        : path.endsWith('/loans')
          ? 'loans'
          : 'readers'
      const query = new URL(event.request.url).searchParams.get('q').toLowerCase()
      body = librarian[field].filter((item) =>
        Object.values(item).join(' ').toLowerCase().includes(query),
      )
    } else {
      status = 401
      body = { detail: 'Sign in required' }
    }
    await send('Fetch.fulfillRequest', {
      requestId: event.requestId,
      responseCode: status,
      responseHeaders: [{ name: 'Content-Type', value: 'application/json' }],
      ...(status === 204 ? {} : { body: Buffer.from(JSON.stringify(body)).toString('base64') }),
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
      respond(message.params).catch((error) => {
        // React StrictMode and navigation cancel in-flight requests.
        if (error.message !== 'Invalid InterceptionId.') exceptions.push(error.message)
      })
    } else if (message.method === 'Runtime.exceptionThrown') {
      exceptions.push(
        message.params.exceptionDetails.exception?.description ||
          message.params.exceptionDetails.text,
      )
    }
  }
  await send('Runtime.enable')
  await send('Page.enable')
  await send('Fetch.enable', {
    patterns: [{ urlPattern: 'http://127.0.0.1:5173/api/*' }],
  })
  async function evaluate(expression) {
    const result = await send('Runtime.evaluate', {
      expression,
      returnByValue: true,
      awaitPromise: true,
    })
    if (result.exceptionDetails)
      throw new Error(
        result.exceptionDetails.exception?.description || result.exceptionDetails.text,
      )
    return result.result.value
  }
  async function wait(expression) {
    for (let attempt = 0; attempt < 150; attempt++) {
      if (await evaluate(expression)) return
      await delay(50)
    }
    const pageText = await evaluate('document.body.innerText')
    throw new Error(
      `Timed out waiting for ${expression}\nBrowser errors: ${exceptions.join('\n')}\nPage: ${pageText}`,
    )
  }
  const text = (value) => `document.body.innerText.includes(${JSON.stringify(value)})`
  async function click(label) {
    await evaluate(`(() => {
      const root = document.querySelector('dialog[open]') || document;
      const button = [...root.querySelectorAll('button')].find(item => item.offsetParent !== null && (item.textContent.includes(${JSON.stringify(label)}) || item.getAttribute('aria-label')?.startsWith(${JSON.stringify(label)})));
      if (!button) throw new Error('Missing button: ' + ${JSON.stringify(label)});
      button.click();
    })()`)
  }
  async function fill(id, value) {
    await evaluate(`(() => {
      const input = document.getElementById(${JSON.stringify(id)});
      const prototype = input instanceof HTMLSelectElement ? HTMLSelectElement.prototype : input instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(prototype, 'value').set.call(input, ${JSON.stringify(value)});
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
    })()`)
  }
  async function logout() {
    for (const width of [1280, 390]) {
      await send('Emulation.setDeviceMetricsOverride', {
        width,
        height: 720,
        deviceScaleFactor: 1,
        mobile: false,
      })
      assert.equal(
        await evaluate(`(() => {
        const button = document.querySelector('.topbar-actions button.signout');
        if (!button) return false;
        const rect = button.getBoundingClientRect();
        return button.textContent.trim() === 'Log out' && !button.disabled && rect.width > 0 && rect.top >= 0 && rect.bottom <= innerHeight && rect.left >= 0 && rect.right <= innerWidth;
      })()`),
        true,
        `Header logout is visible at width ${width}`,
      )
    }
    await evaluate("document.querySelector('.topbar-actions button.signout').click()")
    await wait("Boolean(document.getElementById('email'))")
    await send('Emulation.clearDeviceMetricsOverride')
  }
  async function reload() {
    await send('Page.reload')
    await delay(150)
  }
  async function verifyPDFExport(page) {
    await evaluate('window.__pdfPrintCalls = 0; window.print = () => { window.__pdfPrintCalls++ }')
    await click('Export PDF')
    assert.equal(
      await evaluate('window.__pdfPrintCalls'),
      1,
      `${page} export opens the print dialog`,
    )
    try {
      await send('Emulation.setEmulatedMedia', { media: 'print' })
      assert.equal(
        await evaluate(`(() => {
        const portal = document.querySelector('.librarian-dashboard');
        return Boolean(portal) && [...portal.querySelectorAll('.sidebar, .topbar, button, .dashboard-footer, .demo-banner')].every(element => getComputedStyle(element).display === 'none') && getComputedStyle(portal.querySelector('.dashboard-main')).display !== 'none' && [...portal.querySelectorAll('.table-scroll')].every(element => getComputedStyle(element).overflow === 'visible');
      })()`),
        true,
        `${page} print layout hides controls and shows report content`,
      )
      const pdf = await send('Page.printToPDF', { printBackground: true })
      const bytes = Buffer.from(pdf.data, 'base64')
      assert.equal(bytes.subarray(0, 5).toString(), '%PDF-')
      assert.ok(bytes.length > 1000, `${page} exports a populated PDF`)
    } finally {
      await send('Emulation.setEmulatedMedia', { media: '' })
    }
    assert.equal(
      await evaluate(
        "getComputedStyle(document.querySelector('.print-button')).display !== 'none'",
      ),
      true,
    )
    try {
      await send('Emulation.setDeviceMetricsOverride', {
        width: 390,
        height: 844,
        deviceScaleFactor: 1,
        mobile: false,
      })
      assert.equal(
        await evaluate(`(() => {
        const button = document.querySelector('.print-button');
        const rect = button.getBoundingClientRect();
        return rect.width > 0 && rect.left >= 0 && rect.right <= innerWidth;
      })()`),
        true,
        `${page} export button fits on mobile`,
      )
    } finally {
      await send('Emulation.clearDeviceMetricsOverride')
    }
    console.log(`PASS ${page} PDF export and print layout`)
  }
  await send('Page.navigate', { url: 'http://127.0.0.1:5173' })
  await wait(
    "Boolean(document.getElementById('email')) && !document.getElementById('email').disabled",
  )
  await click('Create an account')
  await fill('full-name', 'Browser Reader')
  await fill('email', 'browser@example.com')
  await fill('password', 'LibraryTest123!')
  await fill('confirm-password', 'LibraryTest123!')
  await click('Create account')
  await wait(text('Hello, Browser.'))
  assert.equal(
    await evaluate("Boolean(document.querySelector('.print-button'))"),
    false,
    'Reader dashboard is unchanged',
  )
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
  holdServiceAvailable = true
  await reload()
  await wait(text('Hello, Browser.'))
  await click('Search books')
  await wait(text('6 books found'))
  await fill('catalog-query', 'hobbit')
  await wait(text('1 book found'))
  await click('Place hold')
  await wait(text('Hold placed for The Hobbit'))
  assert.equal(
    await evaluate(
      "[...document.querySelectorAll('button')].some(button => button.textContent === 'On hold' && button.disabled)",
    ),
    true,
  )
  await click('Books')
  await wait(text('5 records found'))
  await fill('reader-books-filter', 'holds')
  await wait(text('1 record found'))
  await wait(text('Queue position 1'))
  await fill('reader-books-filter', 'current')
  await wait(text('3 records found'))
  await fill('reader-books-filter', 'overdue')
  await wait(text('1 record found'))
  assert.equal(
    await evaluate(
      "document.querySelector('section[aria-label=\"Your books\"] tbody').textContent.includes('overdue')",
    ),
    true,
  )
  await fill('reader-books-filter', 'history')
  await wait(text('1 record found'))
  await fill('reader-books-filter', 'all')
  await fill('reader-books-query', '  AUSTEN  ')
  await wait(text('1 record found'))
  await fill('reader-books-query', 'no-match')
  await wait(text('No books match your search.'))
  await fill('reader-books-query', '')
  await wait(text('5 records found'))
  await reload()
  await wait(text('Hello, Browser.'))
  await click('Books')
  await fill('reader-books-filter', 'holds')
  await wait(text('Queue position 1'))
  await click('Cancel hold')
  await wait(text('Your hold has been cancelled.'))
  await wait(text('You have no books on hold.'))
  await fill('reader-books-filter', 'history')
  await wait(text('2 records found'))
  await wait(text('Hold cancelled'))
  await click('Search books')
  await wait(text('6 books found'))
  await click('Books')
  await fill('reader-books-filter', 'history')
  await wait(text('Hold cancelled'))
  console.log(
    'PASS reader Books filters, search, hold queue, cancellation history, and refresh persistence',
  )
  assessedFineCents = 525
  await click('My profile')
  await wait(text('Fines: $5.25'))
  await wait("!document.body.textContent.includes('Updating your balance...')")
  assert.equal(
    await evaluate(`(() => {
    const heading = document.querySelector('.profile-name-and-fines h2').getBoundingClientRect();
    const balance = document.querySelector('.profile-name-and-fines .badge').getBoundingClientRect();
    return balance.left > heading.right;
  })()`),
    true,
    'Fine balance appears to the right of the reader name',
  )
  await click('Pay fees online (demo)')
  await wait(text('Online fee payment (demo)'))
  assert.equal(
    await evaluate(
      "[...document.querySelectorAll('.fee-payment-demo input')].every(input => input.readOnly && input.value)",
    ),
    true,
  )
  const requestsBeforePreview = apiRequests
  await click('Pay $5.25 (demo)')
  await wait(text('Demo payment of $5.25 applied.'))
  assert.equal(
    apiRequests,
    requestsBeforePreview + 1,
    'Payment submits only one simulated credit request',
  )
  assert.equal(
    await evaluate(text('Fines: $0.00')),
    true,
    'Simulated payment clears the displayed fine balance',
  )
  await send('Emulation.setDeviceMetricsOverride', {
    width: 390,
    height: 844,
    deviceScaleFactor: 1,
    mobile: false,
  })
  assert.equal(
    await evaluate(
      "[...document.querySelectorAll('.fee-payment-demo input')].every(input => input.getBoundingClientRect().right <= innerWidth)",
    ),
    true,
  )
  await send('Emulation.clearDeviceMetricsOverride')
  await click('Close payment')
  await reload()
  await wait(text('Hello, Browser.'))
  await click('My profile')
  await wait(text('Fines: $0.00'))
  await click('Search books')
  await wait(
    "[...document.querySelectorAll('.reserve-button')].some(button => !button.disabled && button.textContent === 'Place hold')",
  )
  assessedFineCents = 500
  await click('My profile')
  await wait(text('Fines: $5.00'))
  await click('Search books')
  await wait(text('Holds unavailable: fines $5.00 or more'))
  assert.equal(
    await evaluate(
      "[...document.querySelectorAll('.reserve-button')].every(button => button.disabled)",
    ),
    true,
  )
  assessedFineCents = 475
  await click('My profile')
  await wait(text('Fines: $4.75'))
  await click('Search books')
  await wait(
    "[...document.querySelectorAll('.reserve-button')].some(button => !button.disabled && button.textContent === 'Place hold')",
  )
  assessedFineCents = 0
  console.log(
    'PASS simulated payment clears fines across refresh and restores hold eligibility; $5 cutoff enforced',
  )
  await logout()
  console.log(
    'PASS reader registration, refresh restoration, catalog despite missing holds, search, details, logout',
  )

  await fill('email', '100')
  await fill('password', 'wrong')
  await click('Sign in')
  await wait(text('Invalid credentials'))
  await fill('password', 'LibraryTest123!')
  await click('Sign in')
  await wait(text('LIBRARIAN DESK'))
  await reload()
  await wait(text('LIBRARIAN DESK'))
  await verifyPDFExport('Overview')
  await click('Catalog')
  await wait(text('6 titles found'))
  await evaluate(`(() => {
    const input = document.querySelector('input[type="search"]');
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, 'austen');
    input.dispatchEvent(new Event('input', { bubbles: true }));
  })()`)
  await wait(text('1 title found'))
  await verifyPDFExport('Filtered catalog')
  await fill('librarian-catalog-search', '')
  await wait(text('6 titles found'))
  await click('Add book')
  await wait("Boolean(document.getElementById('book-isbn'))")
  await fill('book-isbn', '9780000000000')
  await fill('book-title', 'Browser Test Book')
  await fill('book-author', '1')
  await fill('book-genre', 'Fiction')
  await fill('book-publisher', '1')
  await fill('book-year', '2025')
  await click('Add book')
  await wait(text('7 titles found'))
  assert.equal(
    await evaluate(
      "[...document.querySelectorAll('tbody tr')].find(row => row.textContent.includes('Browser Test Book'))?.textContent.includes('1 / 1 available')",
    ),
    true,
  )
  await click('Edit: Browser Test Book')
  await wait("document.getElementById('book-title')?.value === 'Browser Test Book'")
  await fill('book-title', 'Revised Browser Book')
  await fill('book-summary', 'Updated in the browser check.')
  await click('Save book')
  await wait(text('Revised Browser Book'))
  await wait("!document.querySelector('dialog[open]')")
  await click('Manage copies: Revised Browser Book')
  await wait("Boolean(document.getElementById('copy-location-new'))")
  assert.equal(await evaluate("document.querySelectorAll('.copy-form strong').length"), 1)
  await fill('copy-location-new', 'B4')
  await click('Add copy')
  await wait("document.querySelectorAll('.copy-form strong').length === 2")
  const copyId = await evaluate(
    "document.querySelector('.copy-form strong').textContent.replace('Copy #', '')",
  )
  await fill(`copy-condition-${copyId}`, 'REPAIR')
  await click('Save copy')
  await wait(
    "document.querySelector('.copy-form select')?.value === 'REPAIR' && document.querySelector('.copy-form .badge')?.textContent === 'In repair'",
  )
  await click('Close')
  await click('Delete: Revised Browser Book')
  await click('Delete title')
  await wait(text('Cannot delete a book with existing copies'))
  await click('Close')
  await click('Manage copies: Revised Browser Book')
  await wait("document.querySelectorAll('.copy-form strong').length === 2")
  for (const remaining of [1, 0]) {
    await click('Remove copy')
    await click('Confirm removal')
    await wait(`document.querySelectorAll('.copy-form strong').length === ${remaining}`)
  }
  await click('Close')
  await click('Delete: Revised Browser Book')
  await click('Delete title')
  await wait(text('6 titles found'))
  assert.equal(await evaluate(text('Revised Browser Book')), false)
  console.log(
    'PASS title creation/edit/deletion, copy creation/repair/removal, and blocked deletion feedback',
  )
  await click('Active Loans')
  await wait(text('4 loans found'))
  await verifyPDFExport('Loans')
  await click('Active Holds')
  await wait(text('1 active hold found'))
  await click('Active Loans')
  await wait("Boolean(document.getElementById('checkout-reader'))")
  await fill('checkout-reader', '1001')
  await fill('checkout-book', '9780141439518')
  await wait("document.querySelectorAll('#checkout-copy option').length === 2")
  await fill('checkout-copy', '500')
  await click('Check Out')
  await wait(text('Book checked out successfully.'))
  await wait(text('5 loans found'))
  await click('Active Holds')
  await wait(text('No active holds found.'))
  await click('Active Loans')
  await wait(text('5 loans found'))
  await evaluate(`(() => {
    window.confirm = () => true;
    [...document.querySelectorAll('tbody tr')].at(-1).querySelector('button').click();
  })()`)
  await wait(text('Book returned successfully.'))
  await wait("[...document.querySelectorAll('tbody tr')].at(-1).querySelector('button') === null")
  console.log('PASS active holds, checkout fulfillment, refreshed loans, and returns')
  await click('Members')
  await wait(text('5 members found'))
  await verifyPDFExport('Members')
  await click('Staff Management')
  await wait(text('No staff members found.'))
  await fill('staff-name', 'Browser Librarian')
  await fill('staff-email', 'staff@example.com')
  await fill('staff-password', 'StaffTest123!')
  await click('Create Staff Account')
  await wait(text('Sign in with staff@example.com or login ID 107.'))
  await wait("document.querySelector('tbody').innerText.includes('Browser Librarian')")
  assert.equal(await evaluate("document.getElementById('staff-password').value"), '')
  await fill('staff-name', 'Duplicate Librarian')
  await fill('staff-email', 'staff@example.com')
  await fill('staff-password', 'StaffTest123!')
  await click('Create Staff Account')
  await wait(text('A staff account with this email already exists.'))
  await reload()
  await wait(text('LIBRARIAN DESK'))
  await click('Staff Management')
  await wait("document.querySelector('tbody')?.innerText.includes('staff@example.com')")
  console.log('PASS staff creation, login ID, duplicate handling, and restored staff list')
  await logout()
  console.log(
    'PASS librarian invalid login, login, refresh restoration, catalog search, loans, members, logout',
  )

  await fill('email', 'staff@example.com')
  await fill('password', 'StaffTest123!')
  await click('Sign in')
  await wait(text('LIBRARIAN DESK'))
  await logout()
  console.log('PASS staff email sign-in')

  await fill('email', 'browser@example.com')
  await fill('password', 'LibraryTest123!')
  await click('Sign in')
  await wait(text('Hello, Browser.'))
  await logout()
  await click('Explore demo account')
  await wait(text('Hello, Alex.'))
  const requestsBeforeDemoPayment = apiRequests
  await click('My profile')
  await wait(text('Fines: $1.50'))
  await click('Pay fees online (demo)')
  await click('Pay $1.50 (demo)')
  await wait(text('Demo payment of $1.50 applied.'))
  await wait(text('Fines: $0.00'))
  assert.equal(apiRequests, requestsBeforeDemoPayment, 'Offline demo payment stays local')
  await click('Search books')
  await wait(text('6 books found'))
  await logout()
  await click('Librarian demo')
  await wait(text('LIBRARIAN DESK'))
  await click('Catalog')
  await wait(text('6 titles found'))
  const requestsBeforeDemoStaff = apiRequests
  await click('Staff Management')
  await wait(text('Staff management is unavailable in demo mode.'))
  assert.equal(apiRequests, requestsBeforeDemoStaff, 'Demo staff management makes no API requests')
  assert.deepEqual(exceptions, [], 'No browser JavaScript exceptions')
  console.log('PASS reader login and both demo dashboards; no browser JavaScript exceptions')
} finally {
  socket?.close()
  browser.kill()
  await delay(500)
  await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
}
