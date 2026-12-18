import { useMemo, useState } from 'react'
import { pushToast } from '../../hooks/useToasts.ts'
import { fieldText, isApiError } from '../../service/apiClient.ts'
import {
  uploadLibraryMaterial,
  type MaterialUploadOptions,
} from '../../service/library.ts'
import { Button } from '../Button.tsx'
import { Modal } from '../Modal.tsx'
import { Select } from '../Select.tsx'

export function UploadMaterialModal(props: {
  open: boolean
  options: MaterialUploadOptions | null
  onClose: () => void
  onUploaded: () => void
}) {
  if (!props.open) return null
  return <UploadMaterialModalContent {...props} />
}

function UploadMaterialModalContent({
  open,
  options,
  onClose,
  onUploaded,
}: {
  open: boolean
  options: MaterialUploadOptions | null
  onClose: () => void
  onUploaded: () => void
}) {
  const firstSubj = options?.subjects[0]?.id ?? ''
  const initialGrade = options
    ? options.unrestricted
      ? (options.grade_levels[0]?.id ?? '')
      : (options.teacher_scopes.find((s) => s.subject_id === firstSubj)?.grade_level_id ??
        options.grade_levels[0]?.id ??
        '')
    : ''
  const initialDept =
    options && !options.unrestricted
      ? (options.teacher_scopes.find((s) => s.subject_id === firstSubj)?.department_id ?? '')
      : ''

  const [title, setTitle] = useState('')
  const [subjectId, setSubjectId] = useState(firstSubj)
  const [gradeLevelId, setGradeLevelId] = useState(initialGrade)
  const [departmentId, setDepartmentId] = useState(initialDept)
  const [pdfFile, setPdfFile] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const subjects = useMemo(() => options?.subjects ?? [], [options])

  const gradeChoices = useMemo(() => {
    if (!options) return []
    if (options.unrestricted) return options.grade_levels
    if (!subjectId) return options.grade_levels
    const allowedIds = new Set(
      options.teacher_scopes
        .filter((s) => s.subject_id === subjectId)
        .map((s) => s.grade_level_id),
    )
    return options.grade_levels.filter((g) => allowedIds.has(g.id))
  }, [options, subjectId])

  const effectiveGradeId = gradeChoices.some((g) => g.id === gradeLevelId)
    ? gradeLevelId
    : (gradeChoices[0]?.id ?? '')

  const selectedGrade = useMemo(
    () => options?.grade_levels.find((g) => g.id === effectiveGradeId) ?? null,
    [options, effectiveGradeId],
  )
  const isSeniorHigh = Boolean(selectedGrade?.is_senior_high)

  const departmentChoices = useMemo(() => {
    if (!options || !isSeniorHigh) return []
    if (options.unrestricted) return options.departments
    const allowedIds = new Set(
      options.teacher_scopes
        .filter((s) => s.subject_id === subjectId && s.grade_level_id === effectiveGradeId)
        .map((s) => s.department_id)
        .filter((id): id is string => Boolean(id)),
    )
    return options.departments.filter((d) => allowedIds.has(d.id))
  }, [options, isSeniorHigh, subjectId, effectiveGradeId])

  const effectiveDepartmentId =
    isSeniorHigh && departmentChoices.some((d) => d.id === departmentId) ? departmentId : ''

  async function submit() {
    if (!title.trim() || !subjectId || !effectiveGradeId || !pdfFile) return
    setBusy(true)
    setError('')
    try {
      await uploadLibraryMaterial({
        title: title.trim(),
        subject_id: subjectId,
        grade_level_id: effectiveGradeId,
        department_id: isSeniorHigh && effectiveDepartmentId ? effectiveDepartmentId : null,
        pdf_file: pdfFile,
      })
      pushToast(`Uploaded ${title.trim()}.`, 'success')
      onUploaded()
      onClose()
    } catch (caught) {
      setError(
        fieldText(caught, 'pdf_file') ||
          fieldText(caught, 'title') ||
          fieldText(caught, 'department_id') ||
          (isApiError(caught) ? caught.detail : 'Could not upload PDF material.'),
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open={open}
      title="Upload Study Material (PDF)"
      subtitle={
        options?.unrestricted
          ? 'Upload PDF study packs for any grade level and optional Senior High department.'
          : 'Teachers can upload PDFs for the subjects, grades, and departments they teach.'
      }
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" className="px-4 py-1.5 text-xs" onClick={onClose}>
            Cancel
          </Button>
          <Button
            className="px-4 py-1.5 text-xs"
            disabled={busy || !title.trim() || !subjectId || !gradeLevelId || !pdfFile}
            onClick={() => void submit()}
          >
            {busy ? 'Uploading...' : 'Upload PDF'}
          </Button>
        </>
      }
    >
      <div className="space-y-3 text-xs">
        <label className="block space-y-1">
          <span className="font-medium text-body">Material Title</span>
          <input
            type="text"
            className="crm-input w-full px-3 py-1.5 text-xs"
            placeholder="e.g. Grade 10 Mechanics Study Notes"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </label>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="block space-y-1">
            <span className="font-medium text-body">Subject</span>
            <Select
              ariaLabel="Subject"
              value={subjectId}
              options={subjects.map((s) => ({ value: s.id, label: s.name }))}
              onChange={setSubjectId}
            />
          </label>
          <label className="block space-y-1">
            <span className="font-medium text-body">Grade Level</span>
            <Select
              ariaLabel="Grade Level"
              value={effectiveGradeId}
              options={gradeChoices.map((g) => ({ value: g.id, label: g.name }))}
              onChange={setGradeLevelId}
            />
          </label>
        </div>

        {isSeniorHigh ? (
          <label className="block space-y-1">
            <span className="font-medium text-body">Department (Senior High)</span>
            <Select
              ariaLabel="Department"
              value={effectiveDepartmentId}
              options={[
                { value: '', label: 'All Departments (Core Subject)' },
                ...departmentChoices.map((d) => ({ value: d.id, label: d.name })),
              ]}
              onChange={setDepartmentId}
            />
          </label>
        ) : null}

        <label className="block space-y-1">
          <span className="font-medium text-body">PDF File (max 20 MB)</span>
          <input
            type="file"
            accept="application/pdf,.pdf"
            className="crm-input w-full px-3 py-1.5 text-xs"
            onChange={(e) => setPdfFile(e.target.files?.[0] ?? null)}
          />
        </label>

        {error ? (
          <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
            {error}
          </p>
        ) : null}
      </div>
    </Modal>
  )
}
