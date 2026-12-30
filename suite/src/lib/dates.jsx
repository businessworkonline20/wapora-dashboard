import { createContext, useContext, useEffect, useState } from 'react'
import { defaultRange } from './google'

// One reporting date range shared across every module and persisted, per the
// spec's global date bar. Change it on any page, it applies everywhere.
const KEY = 'wapora_dates'
const Ctx = createContext(null)

function load() {
  try { const v = JSON.parse(localStorage.getItem(KEY)); if (v && v.range && v.range.startDate) return v } catch {}
  return null
}

export function DatesProvider({ children }) {
  const saved = load()
  const [range, setRange] = useState(saved ? saved.range : defaultRange(28))
  const [preset, setPreset] = useState(saved ? saved.preset : 28)
  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify({ range, preset })) } catch {} }, [range, preset])
  const applyPreset = (d) => { setPreset(d); setRange(defaultRange(d)) }
  const applyCustom = (from, to) => { if (from && to && from <= to) { setPreset(0); setRange({ startDate: from, endDate: to }) } }
  return <Ctx.Provider value={{ range, preset, applyPreset, applyCustom }}>{children}</Ctx.Provider>
}

export function useDates() { return useContext(Ctx) }
