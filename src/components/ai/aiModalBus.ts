import type { AiActionType } from '../../service/ai.ts'

export type AiModalSeed = {
  actionType: AiActionType
  prompt: string
  answer?: string
  pane?: string
  subtab?: string
}

type Listener = (seed: AiModalSeed | null) => void

const listeners = new Set<Listener>()

export function openAiModalWithSeed(seed: AiModalSeed) {
  for (const listener of listeners) {
    listener(seed)
  }
}

export function openAiModalForPane(
  pane: string,
  prompt = '',
  actionType: AiActionType = 'custom_query',
  subtab?: string,
) {
  openAiModalWithSeed({ actionType, prompt, pane, subtab })
}

export function subscribeAiModalOpen(listener: Listener) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
