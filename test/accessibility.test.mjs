import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const css = await readFile(new URL('../src/style.css', import.meta.url), 'utf8')

function luminance(channels) {
  const linear = channels.map(channel => {
    const value = channel / 255
    return value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4
  })
  return linear[0] * .2126 + linear[1] * .7152 + linear[2] * .0722
}

test('Stop labels retain ordinary-text contrast through the Classic tint and hover', () => {
  const background = css.match(/\.primary\.stop\s*\{[^}]*background:\s*([^;}]+)/)[1]
  const color = background.startsWith('#') ? background : css.match(/\.screen\{[^}]*--danger:(#[a-f\d]{6})/i)[1]
  const channels = color.slice(1).match(/../g).map(value => parseInt(value, 16))
  const hover = Number(css.match(/button:hover\{filter:brightness\(([\d.]+)\)/)[1])
  const action = css.match(/\[data-layout=classic\] #action:enabled\s*\{([^}]+)\}/)[1]
  const tint = parseInt(action.match(/#ffffff([a-f\d]{2})/i)[1], 16) / 255
  assert.match(css, /\.primary\{[^}]*color:white/)
  for (const brightness of [1, hover]) for (const alpha of [0, tint]) {
    const rendered = channels.map(channel => Math.min(255, (channel * (1 - alpha) + 255 * alpha) * brightness))
    const ratio = 1.05 / (luminance(rendered) + .05)
    assert.ok(ratio >= 4.5, `Stop contrast is ${ratio.toFixed(3)}:1 with brightness ${brightness} and tint ${alpha}`)
  }
})

test('enabled Stop buttons remain opaque while pressed in every layout', () => {
  assert.ok(/\.primary\.stop:enabled:active\s*\{[^}]*opacity:\s*1(?:[;}])/.test(css), 'Stop needs an opaque enabled pressed state')
})

test('curve handles use the shared 44px touch minimum in every layout', () => {
  const touch = Number(css.match(/--touch:\s*(\d+)px/)[1])
  const minimum = css.match(/\.node\s*\{min-width:([^;]+);min-height:([^}]+)\}/)
  assert.ok(touch >= 44)
  assert.equal(minimum[1], 'var(--touch)')
  assert.equal(minimum[2], 'var(--touch)')
})
