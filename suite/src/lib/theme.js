// Light/dark theme: persisted, applied to <html data-theme>.
const KEY = 'wapora_theme'

export function getTheme() {
  return localStorage.getItem(KEY) || 'dark'
}

export function applyTheme(t) {
  document.documentElement.setAttribute('data-theme', t)
}

export function setTheme(t) {
  localStorage.setItem(KEY, t)
  applyTheme(t)
}

export function initTheme() {
  applyTheme(getTheme())
}
