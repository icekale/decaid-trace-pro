export const metrics = ['pressure','goal','deviation','inlet','outlet','temperature']

export function defaults(theme) {
  return { language: 'auto', theme: theme === 'unified' ? 'auto' : theme, layout: 'pro', colors: {}, stroke: 1, fullLevel: 0, order: [...metrics], inlet: true, outlet: true, temperature: true, weight: true, threshold: 1, review: true, precision: 2 }
}

export function readPreferences(edition, storage) {
  const preferences = defaults(edition)
  try {
    const store = storage ?? window.localStorage
    const saved = JSON.parse(store.getItem('trace-pro:preferences:' + edition) || '{}')
    if (['auto','zh','en'].includes(saved?.language)) preferences.language = saved.language
    const theme = saved?.theme ?? store.getItem('trace-pro:theme:' + edition)
    if (['night', 'day', 'auto'].includes(theme)) preferences.theme = theme
    if (['pro','classic','simple'].includes(saved?.layout)) preferences.layout = saved.layout
    if ([.75,1,1.5,2].includes(saved?.stroke)) preferences.stroke = saved.stroke
    if (Number.isFinite(saved?.fullLevel) && saved.fullLevel > 0) preferences.fullLevel = saved.fullLevel
    if (Array.isArray(saved?.order) && saved.order.length === metrics.length && metrics.every(key => saved.order.includes(key))) preferences.order = saved.order
    for (const key of ['pressure','target','inlet','outlet','temperature','weight','draft']) {
      if (/^#[a-f0-9]{6}$/i.test(saved?.colors?.[key])) preferences.colors[key] = saved.colors[key]
    }
    if ([.5, 1, 1.5, 2].includes(saved?.threshold)) preferences.threshold = saved.threshold
    if ([1, 2].includes(saved?.precision)) preferences.precision = saved.precision
    for (const key of Object.keys(preferences)) {
      if (typeof preferences[key] === 'boolean' && typeof saved?.[key] === 'boolean') preferences[key] = saved[key]
    }
  } catch {}
  return preferences
}

export function savePreferences(edition, preferences, storage) {
  try {
    const store = storage ?? window.localStorage
    store.setItem('trace-pro:preferences:' + edition, JSON.stringify(preferences))
    return true
  } catch { return false }
}
