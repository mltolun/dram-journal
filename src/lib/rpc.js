export function isMissingRpc(error) {
  return error?.code === 'PGRST202' || /could not find the function/i.test(error?.message || '')
}
