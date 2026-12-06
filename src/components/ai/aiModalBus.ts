import type { AiActionType } from '../../service/ai.ts'

export type AiModalSeed = {
  actionType: AiActionType
  prompt: string
  answer: string
}

type Listener = (seed: AiModalSeed) => void

const listeners = new Set<Listener>()

export function openAiModalWithSeed(seed: AiModalSeed) {
  for (const listener of listeners) {
    listener(seed)
  }
}

export function subscribeAiModalOpen(listener: Listener) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
