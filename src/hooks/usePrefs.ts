import { useCallback, useEffect, useState } from 'react'
import { loadPrefs, savePrefs, type Prefs } from '../lib/prefs'

export function usePrefs(): [Prefs, (patch: Partial<Prefs>) => void] {
  const [prefs, setPrefs] = useState<Prefs>(loadPrefs)
  useEffect(() => savePrefs(prefs), [prefs])
  const update = useCallback((patch: Partial<Prefs>) => setPrefs((p) => ({ ...p, ...patch })), [])
  return [prefs, update]
}
