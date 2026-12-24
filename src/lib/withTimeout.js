// Race a promise against a timeout so a hung network/auth/RPC call surfaces
// as an error state instead of an indefinite loading screen.
export function withTimeout(promise, ms = 20000) {
  let timer = null
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => {
      const err = new Error('Request timed out')
      err.code = 'timeout'
      reject(err)
    }, ms)
  })
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer))
}

export function isTimeoutError(e) {
  return e?.code === 'timeout' || /timed out/i.test(String(e?.message || ''))
}
