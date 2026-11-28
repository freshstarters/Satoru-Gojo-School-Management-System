export function isLiberianPhoneLike(raw: string): boolean {
  const value = raw.trim()
  if (!value || value.includes('@')) return false
  if (/^(GI|STF)-/i.test(value)) return false
  const compact = value.replace(/[\s\-().]/g, '')
  if (!/^\+?\d+$/.test(compact)) return false
  const digits = compact.replace(/\D/g, '')
  if (digits.startsWith('231')) return digits.length >= 11
  if (digits.startsWith('0')) return digits.length >= 9
  return digits.length >= 7 && digits.length <= 12
}

export function normalizeLoginValue(raw: string): string {
  const value = raw.trim()
  if (!isLiberianPhoneLike(value)) return value
  const digits = value.replace(/\D/g, '')
  let local = digits
  if (local.startsWith('231')) local = local.slice(3)
  if (local.startsWith('0')) local = local.slice(1)
  return `+231${local}`
}

export function suggestUsername(fullName: string): string {
  const parts = fullName
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .map((part) => part.replace(/[^a-z0-9]/g, ''))
    .filter(Boolean)
  if (parts.length === 0) return ''
  if (parts.length === 1) return parts[0]
  return parts.join('.')
}

export function generateOfficePassword(length = 14): string {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ'
  const lower = 'abcdefghijkmnopqrstuvwxyz'
  const digits = '23456789'
  const special = '#@!'
  const pool = upper + lower + digits + special
  const pick = (chars: string) => chars[Math.floor(Math.random() * chars.length)]!
  const chars = [pick(upper), pick(lower), pick(digits), pick(special)]
  while (chars.length < length) chars.push(pick(pool))
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[chars[i], chars[j]] = [chars[j]!, chars[i]!]
  }
  return chars.join('')
}

export async function copyToClipboard(text: string) {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text)
    return
  }
  const node = document.createElement('textarea')
  node.value = text
  node.style.position = 'fixed'
  node.style.left = '-9999px'
  document.body.appendChild(node)
  node.select()
  document.execCommand('copy')
  document.body.removeChild(node)
}