export type Theme = 'ucl' | 'pl'
export function getTheme(): Theme { return (localStorage.getItem('theme') as Theme) || 'ucl' }
export function applyTheme(t: Theme) {
  document.documentElement.dataset.theme = t
  localStorage.setItem('theme', t)
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', t === 'ucl' ? '#040a24' : '#1d0021')
}
