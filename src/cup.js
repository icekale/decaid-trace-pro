import { canvasContext } from './graph.js'
import { t } from './i18n.js'
import { clamp, one, pretty } from './recipe.js'

const floor = 124
const target = 32
const rim = 8

export function cupLevel(mass, goal) {
  const measured = Number.isFinite(mass) && mass >= 0
  const fraction = measured && goal > 0 ? mass / goal : null
  let percent = ''
  if (fraction != null) {
    const whole = Math.floor(fraction * 100 + 1e-9)
    percent = fraction > 0 && !whole ? '<1%' : whole + '%'
  }
  const fill = fraction ?? (measured ? mass / 60 : 0)
  return { surface: Math.max(rim, floor - fill * (floor - target)), percent }
}

function gradient(ctx, x1, y1, x2, y2, stops) {
  const paint = ctx.createLinearGradient(x1, y1, x2, y2)
  for (const [at, color] of stops) paint.addColorStop(at, color)
  return paint
}

function oval(ctx, x, y, rx, ry, fill, edge, width = 1) {
  ctx.beginPath()
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2)
  if (fill) { ctx.fillStyle = fill; ctx.fill() }
  if (edge) { ctx.lineWidth = width; ctx.strokeStyle = edge; ctx.stroke() }
}

function glass(ctx, day) {
  const edge = day ? '#7c7369a6' : '#efe6d082'
  const highlight = day ? '#ffffffed' : '#ffffffa6'
  const shadow = ctx.createRadialGradient(0,0,3,0,0,105)
  shadow.addColorStop(0, day ? '#36180650' : '#000000d9')
  shadow.addColorStop(.64, day ? '#5e36141c' : '#00000066')
  shadow.addColorStop(1, '#32140000')
  ctx.save()
  ctx.translate(3,151)
  ctx.scale(1,.19)
  oval(ctx,0,0,105,105,shadow)
  ctx.restore()

  const handle = new Path2D('M81 32 C136 7 132 86 75 96')
  ctx.lineCap = 'round'
  ctx.strokeStyle = edge
  ctx.lineWidth = 13
  ctx.stroke(handle)
  ctx.strokeStyle = gradient(ctx,0,26,0,95,[[0,highlight],[.18,'#b3a997'],[.42,'#e4ded6'],[.82,'#988979'],[1,highlight]])
  ctx.lineWidth = 10
  ctx.stroke(handle)
  ctx.strokeStyle = highlight
  ctx.lineWidth = 2.2
  ctx.stroke(new Path2D('M87 27 C121 17 132 59 94 83'))

  const body = new Path2D('M-88 0 C-85 42 -82 96 -69 132 Q-66 144 -53 147 C-26 154 26 154 53 147 Q66 144 69 132 C82 96 85 42 88 0 Z')
  ctx.fillStyle = gradient(ctx,-88,0,88,0,[[0,'#b8ada273'],[.07,'#94857540'],[.19,'#f6e6d335'],[.45,'#f8e3c312'],[.83,'#aa96732e'],[.94,'#fff0d351'],[1,'#d0beab8c']])
  ctx.fill(body)
  ctx.strokeStyle = edge
  ctx.lineWidth = 1.6
  ctx.stroke(body)
  oval(ctx,0,0,88,13,day?'#d5c9b939':'#2a241d80',edge,1.8)
  oval(ctx,0,0,85,11,null,highlight,1)
  oval(ctx,0,140,63,10,day?'#c8b6a53d':'#f6e6d31c',highlight)
  oval(ctx,0,141,54,6.5,null,edge,1.3)
  return body
}

function espresso(ctx, surface, ripple) {
  const depth = floor - surface
  const radius = Math.max(5,(57 + 24 * Math.sqrt(depth / floor)) * Math.min(1,Math.sqrt(depth / 3)))
  const lip = radius * .145
  const foam = Math.min(depth * .55, 6.5)
  const base = new Path2D()
  base.moveTo(-radius,surface)
  base.lineTo(radius,surface)
  const foot = Math.min(53,radius)
  base.quadraticCurveTo(radius - 5, floor, foot, floor + lip * .6)
  base.bezierCurveTo(foot*.6,floor+lip*1.24,-foot*.6,floor+lip*1.24,-foot,floor+lip*.6)
  base.quadraticCurveTo(5 - radius,floor,-radius,surface)
  ctx.fillStyle = gradient(ctx,0,surface,0,floor+12,[[0,'#b5601d'],[.26,'#71310e'],[.57,'#421b0a'],[1,'#170b07']])
  ctx.fill(base)
  ctx.fillStyle = gradient(ctx,-radius,0,radius,0,[[0,'#2c0b04c7'],[.15,'#ff953921'],[.45,'#30100d26'],[.9,'#18050094'],[1,'#dc691c44']])
  ctx.fill(base)
  oval(ctx,0,surface+foam,radius-.5,lip,'#9b4711')
  oval(ctx,0,surface+foam*.66,radius-.3,lip,'#d68331')
  const crema = gradient(ctx,0,surface-lip,0,surface+lip,[[0,'#f6ca78'],[.32,'#d98831'],[.72,'#e9a344'],[1,'#ffda86']])
  oval(ctx,0,surface,radius,lip,crema,'#ffd594',1)
  for (let i=1; i<=48; i++) {
    const angle = i * 2.4
    const distance = .32 + .62 * (i % 11) / 10
    const x = Math.cos(angle) * radius * distance
    const y = Math.sin(angle) * lip * distance
    oval(ctx,x,surface+y,.45 + (i%5)*.32,.55,i%3?'#883f0d70':'#fff8c8ab')
  }
  if (ripple != null && radius > 40) {
    oval(ctx,0,surface,10,2.8,'#7d310b75')
    oval(ctx,0,surface,6,1.6,'#4a1c09ab')
    ctx.globalAlpha = 1 - ripple
    oval(ctx,0,surface,10 + 36*ripple,2 + 5*ripple,null,'#fff1ad',1.3)
    ctx.globalAlpha = 1
  }
}

function pour(ctx, surface, flow, time, top) {
  const metal = gradient(ctx,-12,0,12,0,[
    [0,'#675f56'], [.14,'#afa9a1'], [.3,'#f5f4ed'], [.5,'#a8a19a'], [.74,'#5a554e'], [1,'#c6bcae']
  ])
  ctx.fillStyle = metal
  ctx.beginPath()
  ctx.moveTo(-12,top)
  ctx.lineTo(12,top)
  ctx.lineTo(9,top+9)
  ctx.quadraticCurveTo(0,top+13,-9,top+9)
  ctx.fill()
  const start = top + 9
  oval(ctx,0,start,8,1.8,'#50301b')
  const width = clamp(2 + flow * 1.5, 2, 8)
  if (flow < .75 && time != null) {
    const phase = time * 1.65 % 1
    const y = start + (surface - start) * phase * phase
    oval(ctx,0,start+1,2,1+phase*3,'#b46521')
    oval(ctx,0,y,2+flow,4+flow,'#b46521','#f9be67',.6)
    return
  }
  const sway = time == null ? 0 : Math.sin(time*11) * 1.2
  ctx.beginPath()
  ctx.moveTo(0,start)
  ctx.bezierCurveTo(sway*2,start/2,-sway,surface-30,0,surface)
  ctx.strokeStyle = gradient(ctx,-width/2,0,width/2,0,[[0,'#8f4514'],[.35,'#ffbe5b'],[.72,'#ba611b'],[1,'#6a2e0c']])
  ctx.lineWidth = width
  ctx.stroke()
}

function paint(canvas, surface, goal, flow, time) {
  const {width,height} = canvas.getBoundingClientRect()
  if (!width || !height) return
  const ctx = canvasContext(canvas,width,height)
  const day = document.documentElement.dataset.base === 'day'
  const scale = Math.min(width/256, height/216)
  const top = (height / scale - 150) * .68
  ctx.translate(width/2 - scale*9,top*scale)
  ctx.scale(scale,scale)
  const body = glass(ctx, day)
  ctx.save()
  ctx.clip(body)
  const inside = new Path2D('M-82 -2 C-79 35 -76 119 -53 130 C-30 139 30 139 53 130 C76 119 79 35 82 -2')
  ctx.strokeStyle = day ? '#745b4542' : '#fff2cc39'
  ctx.lineWidth = 1.5
  ctx.stroke(inside)
  ctx.save()
  ctx.clip(inside)
  if (surface < floor) espresso(ctx,surface,flow && time != null ? time*1.65%1 : null)
  ctx.restore()
  ctx.fillStyle = gradient(ctx,-88,0,88,-18,[
    [0,'#ffffff00'],[.07,'#ffffff09'],[.105,'#ffffff78'],[.13,'#ffffff11'],[.16,'#ffffff2b'],[.23,'#ffffff00'],
    [.76,'#ffffff00'],[.89,'#ffffff2b'],[.9,'#ffffff00'],[.96,'#ffffff66'],[1,'#ffffff00']
  ])
  ctx.fillRect(-88,0,176,150)
  ctx.restore()
  if (flow) pour(ctx,surface,flow,time,-top)
  ctx.beginPath()
  ctx.ellipse(0,0,88,13,0,0,Math.PI)
  ctx.strokeStyle = day ? '#fffffff5' : '#fff5dfbf'
  ctx.lineWidth = 2.5
  ctx.stroke()
  if (!(goal > 0)) return
  const colors = getComputedStyle(canvas)
  const accent = colors.getPropertyValue('--weight').trim()
  ctx.lineWidth = Math.max(1.6,1/scale)
  ctx.strokeStyle = accent
  ctx.beginPath()
  ctx.moveTo(-106,target)
  ctx.lineTo(-67,target)
  ctx.stroke()
  if (surface <= target) {
    oval(ctx,-106,target,9.5,9.5,accent)
    ctx.strokeStyle = colors.getPropertyValue('--paper').trim()
    ctx.lineWidth = 2.2
    ctx.beginPath()
    ctx.moveTo(-110,target)
    ctx.lineTo(-107,target+3)
    ctx.lineTo(-102,target-3)
    ctx.stroke()
    ctx.strokeStyle = accent
    ctx.lineWidth = Math.max(1.6,1/scale)
  } else oval(ctx,-106,target,3.6,3.6,accent)
  ctx.setLineDash([4,6])
  ctx.globalAlpha = surface <= target ? .38 : .72
  ctx.beginPath()
  ctx.moveTo(-64,target)
  ctx.lineTo(75,target)
  ctx.stroke()
  ctx.globalAlpha = 1
  ctx.setLineDash([])
}

export function renderCup(view, get, put, expanded, stopped, reduceMotion) {
  const { netYield, plan, point, statsSummary } = view
  const goal = plan?.weight
  const {surface,percent} = cupLevel(netYield,goal)
  const cup = get('#cup')
  const mass = one(netYield)
  const targetText = goal > 0 ? ' / ' + pretty(goal) : ''
  const ratio = netYield > 0 && plan?.dose > 0 ? t('粉液比 1:') + (netYield / plan.dose).toFixed(2) : ''
  put(get('#cupMass'),mass)
  put(get('#cupGoal'),targetText)
  put(get('#cupRatio'),ratio)
  put(get('#cupPercent'),percent)
  cup.title = expanded ? t('缩小动态杯') : t('放大动态杯')
  cup.setAttribute('aria-label',[cup.title, t('出液进度'), mass + targetText + ' g', percent, ratio].filter(Boolean).join(' · '))
  const pouring = view.live && !view.inspector && !stopped && netYield > 0 && statsSummary.first != null
  const flow = pouring && point?.outlet > 0 ? point.outlet : 0
  paint(get('#cup canvas'),surface,goal,flow,reduceMotion ? null : point?.time)
}
