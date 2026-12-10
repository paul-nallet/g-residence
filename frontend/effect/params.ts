export const paramsOf = (query: string) => new URLSearchParams(query)

export const pageParam = (params: URLSearchParams, key = 'page') => {
  return Math.max(1, Math.floor(Number(params.get(key) ?? '1')) || 1)
}
