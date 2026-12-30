import { isOfflineNow } from './syncEngine.ts'

type FetchGet = (path: string) => Promise<unknown>

const BATCH_SIZE = 4
const WAVE2_DELAY_MS = 300

let prefetchRunning = false

function wave1PathsForRole(role: string): string[] {
  if (role === 'parent') {
    return ['/portal/parent/children/', '/portal/parent/preferences/', '/portal/parent/inquiries/']
  }
  if (role === 'student') {
    return ['/portal/student/me/']
  }
  return [
    '/dashboard/',
    '/settings/',
    '/campuses/',
    '/academic-years/',
    '/grade-levels/',
    '/departments/',
    '/classes/',
  ]
}

function wave2PathsForRole(role: string): string[] {
  if (role === 'parent' || role === 'student') {
    return ['/announcements/']
  }
  const paths: string[] = [
    '/students/',
    '/announcements/',
    '/teachers/',
    '/parents/',
    '/library/books/',
    '/library/loans/',
    '/library/materials/',
    '/transport/routes/',
    '/transport/assignments/',
    '/waec/candidates/',
    '/payroll/my-payslips/',
  ]
  if (
    role === 'principal' ||
    role === 'registrar' ||
    role === 'business_manager' ||
    role === 'vice_principal_administration'
  ) {
    paths.push('/fees/staff-wards/assignments/')
  }
  if (role === 'principal' || role === 'registrar' || role === 'business_manager') {
    paths.push(
      '/admissions/',
      '/fees/schedules/',
      '/fees/invoices/',
      '/fees/payments/',
      '/fees/scholarships/programs/',
      '/fees/scholarships/assignments/',
    )
  }
  if (role === 'principal' || role === 'business_manager') {
    paths.push(
      '/payroll/runs/',
      '/payroll/compensation/',
      '/fees/cashbook/summary/',
      '/fees/expenses/',
    )
  }
  if (
    role === 'principal' ||
    role === 'registrar' ||
    role === 'vice_principal_instruction' ||
    role === 'vice_principal_student_affairs' ||
    role === 'business_manager' ||
    role === 'teacher'
  ) {
    paths.push('/inquiries/')
  }
  return paths
}

async function runBatched(paths: string[], fetchGet: FetchGet) {
  for (let i = 0; i < paths.length; i += BATCH_SIZE) {
    if (isOfflineNow()) return
    const batch = paths.slice(i, i + BATCH_SIZE)
    await Promise.allSettled(
      batch.map((path) => fetchGet(path).catch(() => undefined)),
    )
  }
}

export async function runTwoWavePrefetch(role: string, fetchGet: FetchGet): Promise<void> {
  if (prefetchRunning || isOfflineNow()) return
  prefetchRunning = true
  try {
    await runBatched(wave1PathsForRole(role), fetchGet)
    if (isOfflineNow()) return
    await new Promise((resolve) => setTimeout(resolve, WAVE2_DELAY_MS))
    if (isOfflineNow()) return
    await runBatched(wave2PathsForRole(role), fetchGet)
  } finally {
    prefetchRunning = false
  }
}
