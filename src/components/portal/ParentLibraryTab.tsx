import { useEffect, useState } from 'react'
import { pushToast } from '../../hooks/useToasts.ts'
import { isApiError } from '../../service/apiClient.ts'
import { downloadMaterialPdf, viewMaterialPdf } from '../../service/library.ts'
import {
  fetchChildLibrary,
  type PortalChildLibrary,
} from '../../service/parentPortal.ts'
import { Badge, type BadgeTone } from '../Badge.tsx'
import { Button } from '../Button.tsx'
import { EmptyState, ErrorState } from '../EmptyState.tsx'
import { LoadingState } from '../LoadingState.tsx'

function loanTone(status: string): BadgeTone {
  switch (status) {
    case 'RETURNED':
      return 'success'
    case 'OVERDUE':
      return 'danger'
    default:
      return 'info'
  }
}

export function ParentLibraryTab({ studentId }: { studentId: string }) {
  const [data, setData] = useState<PortalChildLibrary | null>(null)
  const [busyId, setBusyId] = useState('')
  const [loadedId, setLoadedId] = useState<string | null>(null)
  const [error, setError] = useState('')
  const loading = loadedId !== studentId

  useEffect(() => {
    let cancelled = false
    void fetchChildLibrary(studentId)
      .then((res) => {
        if (!cancelled) {
          setError('')
          setData(res)
          setLoadedId(studentId)
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(isApiError(err) ? err.detail : 'Unable to load library records.')
          setLoadedId(studentId)
        }
      })
    return () => {
      cancelled = true
    }
  }, [studentId])

  async function handlePreview(id: string, filename: string) {
    setBusyId(id)
    try {
      await viewMaterialPdf(id, filename)
    } catch (err) {
      pushToast(isApiError(err) ? err.detail : 'Unable to open PDF material.', 'danger')
    } finally {
      setBusyId('')
    }
  }

  async function handleDownload(id: string, filename: string) {
    setBusyId(id)
    try {
      await downloadMaterialPdf(id, filename || 'study-material.pdf')
    } catch (err) {
      pushToast(isApiError(err) ? err.detail : 'Unable to download PDF material.', 'danger')
    } finally {
      setBusyId('')
    }
  }

  if (loading) {
    return <LoadingState variant="card" label="Loading library loans and study materials..." />
  }
  if (error) {
    return <ErrorState>{error}</ErrorState>
  }
  if (!data) {
    return <EmptyState>No library information available.</EmptyState>
  }

  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <h2 className="text-sm font-semibold text-main">Checked-Out Textbooks &amp; Loans</h2>
        <div className="crm-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b crm-border text-[11px] font-semibold uppercase text-sub">
                  <th className="px-4 py-3">Book</th>
                  <th className="px-4 py-3">Code</th>
                  <th className="px-4 py-3">Due Date</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y crm-border text-xs">
                {data.loans.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-6">
                      <EmptyState>No books currently checked out by this child.</EmptyState>
                    </td>
                  </tr>
                ) : (
                  data.loans.map((loan) => (
                    <tr key={loan.id} className="crm-hover">
                      <td className="px-4 py-3">
                        <div className="font-medium text-main">{loan.book_title}</div>
                        {loan.book_author ? (
                          <div className="text-[11px] text-sub">{loan.book_author}</div>
                        ) : null}
                      </td>
                      <td className="num-tabular px-4 py-3 text-body">{loan.book_code}</td>
                      <td className="num-tabular px-4 py-3 text-body">{loan.due_date}</td>
                      <td className="px-4 py-3">
                        <Badge tone={loanTone(loan.status)}>{loan.status}</Badge>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div className="space-y-2">
        <h2 className="text-sm font-semibold text-main">Grade Study Materials (PDF)</h2>
        <div className="crm-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b crm-border text-[11px] font-semibold uppercase text-sub">
                  <th className="px-4 py-3">Title</th>
                  <th className="px-4 py-3">Subject</th>
                  <th className="px-4 py-3">Grade</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y crm-border text-xs">
                {data.materials.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-6">
                      <EmptyState>No study materials uploaded for this grade yet.</EmptyState>
                    </td>
                  </tr>
                ) : (
                  data.materials.map((mat) => (
                    <tr key={mat.id} className="crm-hover">
                      <td className="px-4 py-3">
                        <div className="font-medium text-main">{mat.title}</div>
                        <div className="text-[11px] text-sub">{mat.original_filename}</div>
                      </td>
                      <td className="px-4 py-3 text-body">{mat.subject_name}</td>
                      <td className="px-4 py-3 text-sub">
                        {mat.grade_name}
                        {mat.department_name ? ` · ${mat.department_name}` : ''}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex justify-end gap-1.5">
                          <Button
                            variant="secondary"
                            className="px-2.5 py-1 text-[11px]"
                            disabled={busyId === mat.id}
                            onClick={() => void handlePreview(mat.id, mat.original_filename)}
                          >
                            Preview
                          </Button>
                          <Button
                            variant="secondary"
                            className="px-2.5 py-1 text-[11px]"
                            disabled={busyId === mat.id}
                            onClick={() => void handleDownload(mat.id, mat.original_filename)}
                          >
                            Download
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  )
}
