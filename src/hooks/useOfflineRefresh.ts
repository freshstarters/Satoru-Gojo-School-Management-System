import { useEffect, useRef, useState } from 'react'
import { subscribeOfflineRefresh } from '../offline/syncEngine.ts'

export function useOfflineRefresh(
  resources: string[],
  onRefresh: () => void,
  options: { isDirty?: boolean } = {},
) {
  const [hasStaleUpdate, setHasStaleUpdate] = useState(false)
  const onRefreshRef = useRef(onRefresh)
  const isDirtyRef = useRef(Boolean(options.isDirty))
  const resourcesKey = resources.join('|')

  useEffect(() => {
    onRefreshRef.current = onRefresh
  }, [onRefresh])

  useEffect(() => {
    isDirtyRef.current = Boolean(options.isDirty)
  }, [options.isDirty])

  useEffect(() => {
    const watched = new Set(resourcesKey.split('|').filter(Boolean))
    return subscribeOfflineRefresh((updated) => {
      if (!updated.some((name) => watched.has(name))) return
      if (isDirtyRef.current) {
        setHasStaleUpdate(true)
      } else {
        setHasStaleUpdate(false)
        onRefreshRef.current()
      }
    })
  }, [resourcesKey])

  function dismissStaleUpdate() {
    setHasStaleUpdate(false)
  }

  return { hasStaleUpdate, dismissStaleUpdate }
}
