import { useEffect, useMemo, useState } from 'react'
import { pushToast } from '../../hooks/useToasts.ts'
import { isApiError } from '../../service/apiClient.ts'
import {
  createAnnouncement,
  updateAnnouncement,
  type AnnouncementAudienceType,
  type AnnouncementChannel,
  type AnnouncementRecord,
} from '../../service/communications.ts'
import type { CampusRecord, GradeLevel } from '../../service/settings.ts'
import { Button } from '../Button.tsx'
import { DateTimePicker } from '../DateTimePicker.tsx'
import { Modal } from '../Modal.tsx'
import { Select } from '../Select.tsx'

const AUDIENCE_OPTIONS: { value: AnnouncementAudienceType; label: string }[] = [
  { value: 'all_campus', label: 'All Campus' },
  { value: 'parents_only', label: 'Parents Only' },
  { value: 'teachers_only', label: 'Teachers Only' },
  { value: 'students_only', label: 'Students Only' },
  { value: 'campus', label: 'Specific Campus' },
  { value: 'division', label: 'Specific Division' },
  { value: 'grade', label: 'Specific Grade' },
  { value: 'waec_candidates', label: 'WAEC Candidates' },
]

function smsSegments(text: string) {
  if (text.length <= 160) return 1
  return Math.ceil(text.length / 153)
}

function toLocalWall(iso: string | null) {
  if (!iso) return ''
  const match = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2})/.exec(iso)
  return match ? match[1] : ''
}

export function AnnouncementFormModal({
  open,
  editing,
  initialBody,
  initialSmsMode,
  campuses,
  gradeLevels,
  whatsappConfigured,
  onClose,
  onSaved,
}: {
  open: boolean
  editing: AnnouncementRecord | null
  initialBody?: string
  initialSmsMode?: boolean
  campuses: CampusRecord[]
  gradeLevels: GradeLevel[]
  whatsappConfigured: boolean
  onClose: () => void
  onSaved: (record: AnnouncementRecord) => void
}) {
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [audienceType, setAudienceType] = useState<AnnouncementAudienceType>('parents_only')
  const [targetCampusId, setTargetCampusId] = useState('')
  const [targetDivisionId, setTargetDivisionId] = useState('')
  const [targetGradeId, setTargetGradeId] = useState('')
  const [channels, setChannels] = useState<AnnouncementChannel[]>(['IN_APP', 'SMS'])
  const [whatsappTemplateName, setWhatsappTemplateName] = useState('')
  const [scheduleEnabled, setScheduleEnabled] = useState(false)
  const [scheduledFor, setScheduledFor] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const divisions = useMemo(() => {
    const map = new Map<string, string>()
    for (const grade of gradeLevels) {
      if (!map.has(grade.division_id)) {
        map.set(grade.division_id, grade.division)
      }
    }
    return Array.from(map.entries()).map(([id, name]) => ({ value: id, label: name }))
  }, [gradeLevels])

  useEffect(() => {
    if (!open) return
    setError('')
    if (editing) {
      setTitle(editing.title)
      setBody(editing.body)
      setAudienceType(editing.audience_type)
      setTargetCampusId(editing.target_campus_id ?? campuses[0]?.id ?? '')
      setTargetDivisionId(editing.target_division_id ?? divisions[0]?.value ?? '')
      setTargetGradeId(editing.target_grade_id ?? gradeLevels[0]?.id ?? '')
      setChannels(editing.channels.length ? editing.channels : ['IN_APP'])
      setWhatsappTemplateName(editing.whatsapp_template_name ?? '')
      setScheduleEnabled(Boolean(editing.scheduled_for))
      setScheduledFor(toLocalWall(editing.scheduled_for))
    } else {
      setTitle('')
      setBody(initialBody ?? '')
      setAudienceType('parents_only')
      setTargetCampusId(campuses[0]?.id ?? '')
      setTargetDivisionId(divisions[0]?.value ?? '')
      setTargetGradeId(gradeLevels[0]?.id ?? '')
      setChannels(initialSmsMode === false ? ['IN_APP'] : ['IN_APP', 'SMS'])
      setWhatsappTemplateName('')
      setScheduleEnabled(false)
      setScheduledFor('')
    }
  }, [open, editing, initialBody, initialSmsMode, campuses, divisions, gradeLevels])

  const combinedSms = `${title.trim()}: ${body.trim()}`.trim()
  const segments = smsSegments(combinedSms)

  function toggleChannel(channel: AnnouncementChannel) {
    setChannels((prev) => {
      if (prev.includes(channel)) {
        return prev.length === 1 ? prev : prev.filter((item) => item !== channel)
      }
      return [...prev, channel]
    })
  }

  async function submit() {
    if (!title.trim()) {
      setError('Enter a notice title.')
      return
    }
    if (!body.trim()) {
      setError('Enter the notice message.')
      return
    }
    if (scheduleEnabled && !scheduledFor) {
      setError('Choose a scheduled date and time.')
      return
    }
    setSaving(true)
    setError('')
    try {
      const payload = {
        title: title.trim(),
        body: body.trim(),
        audience_type: audienceType,
        target_campus_id: audienceType === 'campus' ? targetCampusId || null : null,
        target_division_id: audienceType === 'division' ? targetDivisionId || null : null,
        target_grade_id: audienceType === 'grade' ? targetGradeId || null : null,
        channels,
        whatsapp_template_name: channels.includes('WHATSAPP') ? whatsappTemplateName.trim() : '',
        scheduled_for: scheduleEnabled && scheduledFor ? `${scheduledFor}:00+00:00` : null,
      }
      const saved = editing
        ? await updateAnnouncement(editing.id, payload)
        : await createAnnouncement(payload)
      pushToast(editing ? 'Announcement updated.' : 'Announcement saved.', 'success')
      onSaved(saved)
      onClose()
    } catch (err) {
      setError(isApiError(err) ? err.detail : 'Unable to save announcement.')
    } finally {
      setSaving(false)
    }
  }

  const availableChannels: { id: AnnouncementChannel; label: string }[] = [
    { id: 'IN_APP', label: 'In-App' },
    { id: 'EMAIL', label: 'Email' },
    { id: 'SMS', label: 'SMS' },
    ...(whatsappConfigured ? [{ id: 'WHATSAPP' as const, label: 'WhatsApp' }] : []),
  ]

  return (
    <Modal
      open={open}
      title={editing ? 'Edit Announcement' : 'New Announcement'}
      subtitle="Draft, target, and optionally schedule a multi-channel notice."
      maxWidthClass="max-w-lg"
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" className="px-3 py-1.5 text-xs" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="primary"
            className="px-3 py-1.5 text-xs"
            disabled={saving}
            onClick={() => void submit()}
          >
            {saving ? 'Saving...' : scheduleEnabled ? 'Save Schedule' : 'Save Draft'}
          </Button>
        </>
      }
    >
      <div className="max-h-[70vh] space-y-3 overflow-y-auto pr-1 text-xs">
        {error ? <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p> : null}
        <div>
          <label className="mb-1 block font-medium text-body" htmlFor="annTitleInput">
            Title
          </label>
          <input
            id="annTitleInput"
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g., Period 2 Report Card Issuance & PTA Forum"
            className="crm-input w-full px-3 py-2"
          />
        </div>
        <div>
          <label className="mb-1 block font-medium text-body">Audience</label>
          <Select
            ariaLabel="Target audience"
            value={audienceType}
            options={AUDIENCE_OPTIONS}
            onChange={(value) => setAudienceType(value as AnnouncementAudienceType)}
          />
        </div>
        {audienceType === 'campus' ? (
          <div>
            <label className="mb-1 block font-medium text-body">Target Campus</label>
            <Select
              ariaLabel="Target campus"
              value={targetCampusId}
              options={campuses.map((c) => ({ value: c.id, label: c.name }))}
              onChange={setTargetCampusId}
            />
          </div>
        ) : null}
        {audienceType === 'division' ? (
          <div>
            <label className="mb-1 block font-medium text-body">Target Division</label>
            <Select
              ariaLabel="Target division"
              value={targetDivisionId}
              options={divisions}
              onChange={setTargetDivisionId}
            />
          </div>
        ) : null}
        {audienceType === 'grade' ? (
          <div>
            <label className="mb-1 block font-medium text-body">Target Grade</label>
            <Select
              ariaLabel="Target grade"
              value={targetGradeId}
              options={gradeLevels.map((g) => ({ value: g.id, label: g.name }))}
              onChange={setTargetGradeId}
            />
          </div>
        ) : null}
        <div>
          <span className="mb-1.5 block font-medium text-body">Delivery Channels</span>
          <div className="flex flex-wrap gap-2">
            {availableChannels.map((ch) => {
              const active = channels.includes(ch.id)
              return (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => toggleChannel(ch.id)}
                  className={
                    active
                      ? 'btn-primary px-3 py-1 text-xs'
                      : 'btn-secondary px-3 py-1 text-xs'
                  }
                >
                  {ch.label}
                </button>
              )
            })}
          </div>
        </div>
        {channels.includes('WHATSAPP') ? (
          <div>
            <label className="mb-1 block font-medium text-body" htmlFor="annWaTemplate">
              WhatsApp Template Name (Optional)
            </label>
            <input
              id="annWaTemplate"
              type="text"
              value={whatsappTemplateName}
              onChange={(e) => setWhatsappTemplateName(e.target.value)}
              placeholder="Leave blank to use school default template"
              className="crm-input w-full px-3 py-2"
            />
          </div>
        ) : null}
        <div>
          <div className="mb-1 flex items-center justify-between">
            <label className="font-medium text-body" htmlFor="annBodyInput">
              Message
            </label>
            {channels.includes('SMS') ? (
              <span className="num-tabular text-[11px] text-sub">
                {combinedSms.length} chars · {segments} SMS {segments === 1 ? 'segment' : 'segments'}
              </span>
            ) : null}
          </div>
          <textarea
            id="annBodyInput"
            rows={4}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Write your notice..."
            className="crm-input w-full p-2.5"
          />
        </div>
        <div className="crm-subtle space-y-2 rounded-lg p-3">
          <label className="crm-switch justify-between text-xs text-main">
            <span className="font-medium">Schedule for later</span>
            <span className="relative inline-flex items-center">
              <input
                type="checkbox"
                checked={scheduleEnabled}
                onChange={(e) => setScheduleEnabled(e.target.checked)}
                className="crm-switch-input"
              />
              <span aria-hidden="true" className="crm-switch-track">
                <span className="crm-switch-thumb" />
              </span>
            </span>
          </label>
          {scheduleEnabled ? (
            <DateTimePicker
              ariaLabel="Scheduled publish date and time"
              value={scheduledFor}
              onChange={setScheduledFor}
            />
          ) : null}
        </div>
      </div>
    </Modal>
  )
}
