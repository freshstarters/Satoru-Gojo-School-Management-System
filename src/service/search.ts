import { apiRequest } from './apiClient.ts'

export type SearchHit = {
  type: string
  id: string
  title: string
  meta: string
  href: string
}

export function fetchSearch(q: string) {
  const params = new URLSearchParams()
  params.set('q', q)
  return apiRequest<{ results: SearchHit[]; count: number }>(`/search/?${params}`)
}
