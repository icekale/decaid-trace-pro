import { localizedError } from './i18n.js'

export const metrics = ['pressure','goal','deviation','inlet','outlet','temperature']

export function defaults(theme) {
  return { language: 'auto', theme: theme === 'unified' ? 'auto' : theme, layout: 'pro', colors: {}, stroke: 1, fullLevel: 0, order: [...metrics], inlet: true, outlet: true, temperature: true, weight: true, threshold: 1, review: true, chime: true, precision: 2 }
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


const bookmarkPath = 'store/trace-pro/bookmarks'
const validId = value => typeof value === 'string' && value.length > 0

function validateBookmarks(data) {
  const library = data?.library
  if (!Array.isArray(library?.pins) || library.pins.length !== 5 ||
      !library.pins.every(pin => pin === null || validId(pin?.id) && typeof pin.title === 'string') ||
      !Array.isArray(library.stars) || !library.stars.every(validId) ||
      !Array.isArray(library.recent) || !library.recent.every(validId) ||
      !Array.isArray(data.best) || !data.best.every(pair => Array.isArray(pair) && pair.length === 2 && pair.every(validId))) {
    throw localizedError('未找到可用的收藏备份。')
  }
  return data
}

export async function saveBookmarks(host, data, allowEmpty = false) {
  if (host.demo) throw localizedError('演示数据仅在本页使用。')
  const { library, best } = validateBookmarks(data)
  if (!allowEmpty && !library.pins.some(Boolean) && !library.stars.length && !library.recent.length && !best.length) return false
  await host.request(bookmarkPath,'POST',{version:1,library,best})
  return true
}

export async function loadBookmarks(host) {
  if (host.demo) throw localizedError('演示数据仅在本页使用。')
  const saved = await host.request(bookmarkPath).catch(error => {
    if (error.status === 404) return null
    throw error
  })
  if (saved?.version !== 1) throw localizedError('未找到可用的收藏备份。')
  return validateBookmarks({library:saved.library, best:saved.best})
}

export function restoreBookmarks(data, storage = localStorage) {
  validateBookmarks(data)
  const old = storage.getItem('trace-pro:library')
  storage.setItem('trace-pro:library',JSON.stringify(data.library))
  try {
    storage.setItem('trace-pro:best',JSON.stringify(data.best))
  } catch {
    if (old == null) storage.removeItem('trace-pro:library')
    else storage.setItem('trace-pro:library',old)
    throw localizedError('本机存储空间不足，恢复失败。')
  }
}
