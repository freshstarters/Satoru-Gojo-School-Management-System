import { useState } from 'react'
import { pushToast } from '../../hooks/useToasts.ts'
import { isApiError } from '../../service/apiClient.ts'
import { downloadMaterialPdf, viewMaterialPdf } from '../../service/library.ts'
import type { PortalChildLibrary } from '../../service/parentPortal.ts'
import { Badge, type BadgeTone } from '../Badge.tsx'
import { Button } from '../Button.tsx'
import { Card } from '../Card.tsx'
import { EmptyState } from '../EmptyState.tsx'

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

export function StudentLibraryTab({
  loans,
  materials,
}: {
  loans: PortalChildLibrary['loans']
  materials: PortalChildLibrary['materials']
}) {
  const [busyId, setBusyId] = useState('')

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

  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <h2 className="text-sm font-semibold text-main">Borrowed Textbooks &amp; Loans</h2>
        {loans.length === 0 ? (
          <EmptyState>You have no library books checked out right now.</EmptyState>
        ) : (
          <>
            <div className="space-y-2 md:hidden">
              {loans.map((loan) => (
                <Card key={loan.id} className="space-y-1.5 p-3.5 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-semibold text-main">{loan.book_title}</div>
                      {loan.book_author ? (
                        <div className="text-[11px] text-sub">{loan.book_author}</div>
                      ) : null}
                    </div>
                    <Badge tone={loanTone(loan.status)}>{loan.status}</Badge>
                  </div>
                  <div className="num-tabular flex flex-wrap justify-between gap-1 text-[11px] text-sub">
                    <span>Code: {loan.book_code}</span>
                    <span>Due: {loan.due_date}</span>
                  </div>
                </Card>
              ))}
            </div>

            <div className="crm-card hidden overflow-hidden md:block">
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
                    {loans.map((loan) => (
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
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}
      </div>

      <div className="space-y-2">
        <h2 className="text-sm font-semibold text-main">PDF Study Materials</h2>
        {materials.length === 0 ? (
          <EmptyState>
            No PDF study materials are uploaded for your grade and department yet.
          </EmptyState>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {materials.map((mat) => (
              <Card key={mat.id} className="flex flex-col justify-between gap-3 p-4 text-xs">
                <div className="space-y-1">
                  <div className="font-semibold text-main">{mat.title}</div>
                  <div className="text-[11px] text-sub">
                    {mat.subject_name} · {mat.grade_name}
                    {mat.department_name ? ` · ${mat.department_name}` : ''}
                  </div>
                  <div className="text-[10px] text-sub">{mat.original_filename}</div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="secondary"
                    className="px-2.5 py-1 text-xs"
                    disabled={busyId === mat.id}
                    onClick={() => void handlePreview(mat.id, mat.original_filename)}
                  >
                    View PDF
                  </Button>
                  <Button
                    className="px-2.5 py-1 text-xs"
                    disabled={busyId === mat.id}
                    onClick={() => void handleDownload(mat.id, mat.original_filename)}
                  >
                    Download
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
