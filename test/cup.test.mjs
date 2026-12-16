import test from 'node:test'
import assert from 'node:assert/strict'
import { JSDOM } from 'jsdom'
import { cupLevel, renderCup } from '../src/cup.js'

const {window} = new JSDOM('<!doctype html><html><body style="--weight:#b5a4ff;--paper:#0c0e11"></body></html>')
const {document} = window

function strictContext(calls, log = []) {
  const finite = (name,args) => {
    for (const value of args) if (typeof value === 'number' && !Number.isFinite(value)) throw TypeError(name + ' received ' + value)
  }
  const gradient = args => {
    const stops = []
    return {args,stops,addColorStop(at,color) {
      if (!(at >= 0 && at <= 1)) throw RangeError('addColorStop offset ' + at)
      if (typeof color !== 'string' || !color) throw SyntaxError('addColorStop color ' + color)
      stops.push([at,color])
    }}
  }
  let state = {matrix:[1,0,0,1,0,0],globalCompositeOperation:'source-over',fillStyle:'#000',strokeStyle:'#000',lineWidth:1}
  const stack = []
  let path = []
  const point = (x,y) => {
    const [a,b,c,d,e,f] = state.matrix
    return {x:a*x + c*y + e,y:b*x + d*y + f}
  }
  const segment = (name,args) => path.push({name,points:[[args[0],args[1]],[args[2],args[3]],[args[4],args[5]]].filter(pair=>pair[1] != null).map(([x,y])=>point(x,y))})
  const draw = (name,detail) => log.push({name,...detail,state:{...state}})
  const target = {
    createLinearGradient(...args) {finite('createLinearGradient',args);return gradient(args)},
    createRadialGradient(...args) {
      finite('createRadialGradient',args)
      if (args[2] < 0 || args[5] < 0) throw RangeError('createRadialGradient radius')
      return gradient(args)
    },
    ellipse(...args) {
      finite('ellipse',args)
      if (args[2] < 0 || args[3] < 0) throw RangeError('ellipse radius ' + args[2] + ',' + args[3])
      path.push({name:'ellipse',points:[point(args[0],args[1])],rx:args[2],ry:args[3]})
    },
    arc(...args) {
      finite('arc',args)
      if (args[2] < 0) throw RangeError('arc radius ' + args[2])
    },
    setLineDash(list) {finite('setLineDash',list)},
    save() {stack.push({...state})},
    restore() {if (stack.length) state = stack.pop()},
    setTransform(...args) {finite('setTransform',args);state.matrix = args},
    translate(x,y) {
      finite('translate',[x,y])
      const [a,b,c,d,e,f] = state.matrix
      state.matrix = [a,b,c,d,a*x + c*y + e,b*x + d*y + f]
    },
    scale(x,y) {
      finite('scale',[x,y])
      const [a,b,c,d,e,f] = state.matrix
      state.matrix = [a*x,b*x,c*y,d*y,e,f]
    },
    beginPath() {path = []},
    moveTo(...args) {finite('moveTo',args);segment('moveTo',args)},
    lineTo(...args) {finite('lineTo',args);segment('lineTo',args)},
    quadraticCurveTo(...args) {finite('quadraticCurveTo',args);segment('quadraticCurveTo',args)},
    bezierCurveTo(...args) {finite('bezierCurveTo',args);segment('bezierCurveTo',args)},
    fill(shape) {draw('fill',{path:shape ? null : path})},
    stroke(shape) {draw('stroke',{path:shape ? null : path})},
    fillRect(...args) {
      finite('fillRect',args)
      const [x,y,width,height] = args
      draw('fillRect',{corners:[point(x,y),point(x + width,y + height)]})
    }
  }
  return new Proxy(target,{
    get(object,name) {
      if (name in object) return (...args) => {calls.push(name);return object[name](...args)}
      return (...args) => {calls.push(name);finite(name,args)}
    },
    set(object,name,value) {
      if (typeof value === 'number' && !Number.isFinite(value)) throw TypeError(name + ' set to ' + value)
      if (name in state) state[name] = value
      return true
    }
  })
}

function cup(width,height) {
  const button = document.createElement('button')
  const canvas = document.createElement('canvas')
  canvas.style.cssText = '--weight:#b5a4ff;--paper:#0c0e11'
  button.append(canvas)
  document.body.append(button)
  canvas.getBoundingClientRect = () => ({width,height})
  const calls = []
  const log = []
  canvas.getContext = () => strictContext(calls,log)
  const nodes = {'#cup':button,'#cup canvas':canvas}
  return {calls,log,canvas,get:selector => nodes[selector] ?? document.createElement('span')}
}

function withCanvasGlobals(run) {
  const Path2D = class {constructor(path) {if (path != null && typeof path !== 'string') throw TypeError('Path2D')}}
  for (const name of ['moveTo','lineTo','quadraticCurveTo','bezierCurveTo','ellipse','arc','rect','closePath']) Path2D.prototype[name] = function(...args) {strictContext([])[name](...args)}
  const globals = {window,document,Path2D,getComputedStyle:window.getComputedStyle.bind(window)}
  const saved = Object.fromEntries(Object.keys(globals).map(key=>[key,globalThis[key]]))
  Object.assign(globalThis,globals)
  try {
    run()
  } finally {
    Object.assign(globalThis,saved)
    delete document.documentElement.dataset.base
  }
}

test('the cup paints every pouring state without invalid canvas arguments',()=>withCanvasGlobals(()=>{
  for (const base of ['night','day']) {
    document.documentElement.dataset.base = base
    for (const [width,height] of [[340,296],[244,216],[420,520],[620,180]]) {
      for (const outlet of [.01,.4,.74,.75,1.65,4.5,12]) {
        for (const netYield of [.05,4.1,36,60]) {
          for (const time of [0,4.2,99999.7]) {
            for (const reduceMotion of [false,true]) {
              const {calls,get} = cup(width,height)
              const view = {live:true,inspector:false,netYield,plan:{weight:36,dose:18},point:{outlet,time},statsSummary:{first:4.2}}
              const state = [base,width,height,outlet,netYield,time,reduceMotion].join(' ')
              assert.doesNotThrow(()=>renderCup(view,get,()=>{},false,false,reduceMotion),state)
              assert.ok(calls.length > 40,state)
            }
          }
        }
      }
    }
  }
}))

const near = (first,second) => Math.abs(first - second) < 1e-6

function pourOf({width=340,height=296,outlet,netYield=18,time=4.2,reduceMotion=false,stopped=false,live=true,inspector=false}) {
  const {log,canvas,get} = cup(width,height)
  const view = {live,inspector,netYield,plan:{weight:36,dose:18},point:{outlet,time},statsSummary:{first:4.2}}
  renderCup(view,get,()=>{},false,stopped,reduceMotion)
  const centre = canvas.width / 2
  const {surface} = cupLevel(netYield,36)
  const level = ({state}) => state.matrix[3] * surface + state.matrix[5]
  const axial = point => near(point.x,centre)
  const streams = log.filter(entry=>entry.name === 'stroke' && entry.path?.[0]?.name === 'moveTo' && axial(entry.path[0].points[0]) && near(entry.path[0].points[0].y,0))
  const drops = log.filter(entry=>entry.name === 'fill' && entry.path?.length === 1 && entry.path[0].name === 'ellipse' && axial(entry.path[0].points[0]) && entry.path[0].ry > entry.path[0].rx)
  const fades = log.filter(entry=>entry.state.globalCompositeOperation !== 'source-over')
  return {log,streams,drops,fades,level,centre}
}

test('the stream and first drops fall from the top edge of the cup panel with no spout',()=>withCanvasGlobals(()=>{
  for (const base of ['night','day']) {
    document.documentElement.dataset.base = base
    for (const [width,height] of [[340,296],[244,216],[420,520],[620,180]]) {
      for (const netYield of [.05,4.1,36,60]) {
        for (const outlet of [.75,1.65,12]) {
          for (const reduceMotion of [false,true]) {
            const state = [base,width,height,outlet,netYield,reduceMotion].join(' ')
            const {streams,drops,level} = pourOf({width,height,outlet,netYield,reduceMotion})
            assert.equal(streams.length,1,state)
            assert.equal(drops.length,0,state)
            const [stream] = streams
            const {points} = stream.path[stream.path.length - 1]
            const end = points[points.length - 1]
            assert.ok(near(end.y,level(stream)),state)
            assert.ok(stream.state.lineWidth >= 2,state)
          }
        }
        for (const outlet of [.01,.4,.74]) {
          const slow = pourOf({width,height,outlet,netYield,reduceMotion:true})
          assert.equal(slow.streams.length,1,'reduced motion streams below the bead threshold')
          assert.equal(slow.drops.length,0)
          for (const time of [0,4.2,99999.7]) {
            const state = [base,width,height,outlet,netYield,time].join(' ')
            const {streams,drops,level} = pourOf({width,height,outlet,netYield,time})
            assert.equal(streams.length,0,state)
            assert.equal(drops.length,1,state)
            const {y} = drops[0].path[0].points[0]
            if (time === 0) assert.ok(near(y,0),state)
            assert.ok(y >= -1e-6 && y <= level(drops[0]) + 1e-6,state)
          }
        }
      }
    }
  }
}))

test('the top fade only erases the falling stream and is restored before the rim and goal',()=>withCanvasGlobals(()=>{
  for (const [outlet,time] of [[.4,0],[.4,4.2],[1.65,4.2]]) {
    for (const [width,height] of [[340,296],[620,180]]) {
      const {log,streams,drops,fades,centre} = pourOf({width,height,outlet,time})
      const state = [outlet,time,width,height].join(' ')
      assert.equal(fades.length,1,state)
      const [fade] = fades
      assert.equal(fade.name,'fillRect',state)
      assert.equal(fade.state.globalCompositeOperation,'destination-out',state)
      const [first,second] = fade.corners
      assert.ok(Math.min(first.y,second.y) <= 0 && Math.max(first.y,second.y) > 0,state)
      assert.ok(Math.min(first.x,second.x) < centre && Math.max(first.x,second.x) > centre,state)
      const [x1,y1,x2,y2] = fade.state.fillStyle.args
      const {matrix} = fade.state
      assert.equal(x1,x2,state)
      assert.ok(near(matrix[1]*x1 + matrix[3]*y1 + matrix[5],0) && y2 > y1,state)
      const index = log.indexOf(fade)
      const painted = log.indexOf(streams[0] ?? drops[0])
      assert.ok(painted >= 0 && painted < index,state)
      const after = log.slice(index + 1)
      assert.ok(after.length > 0,state)
      for (const entry of after) assert.equal(entry.state.globalCompositeOperation,'source-over',state)
    }
  }
}))

test('stopped, replay and inspector states draw no pour',()=>withCanvasGlobals(()=>{
  for (const outlet of [.4,1.65]) {
    for (const state of [{stopped:true},{inspector:true},{live:false},{netYield:0}]) {
      const {streams,drops,fades} = pourOf({outlet,...state})
      const label = JSON.stringify({outlet,...state})
      assert.equal(streams.length,0,label)
      assert.equal(drops.length,0,label)
      assert.equal(fades.length,0,label)
    }
  }
}))

test('a goal reached through float noise fills the cup, shows 100% and the check, unlike a real 35.99 g',()=>withCanvasGlobals(()=>{
  for (const [netYield,percent,reached] of [[136.2 - 100.2,'100%',true],[36,'100%',true],[35.99,'99%',false],[36.04,'100%',true]]) {
    const {log,canvas,get} = cup(340,296)
    const view = {live:false,inspector:false,netYield,plan:{weight:36,dose:18},point:null,statsSummary:{first:4.2}}
    renderCup(view,get,()=>{},false,true,true)
    const goal = cupLevel(netYield,36)
    assert.equal(goal.percent,percent,String(netYield))
    const left = entry=>entry.path[0].points[0].x < canvas.width / 2 - 95 * entry.state.matrix[0]
    const marker = log.find(entry=>entry.name === 'fill' && entry.path?.[0]?.name === 'ellipse' && left(entry))
    assert.ok(marker,String(netYield))
    assert.equal(marker.path[0].rx > 5,reached,String(netYield))
    assert.equal(goal.surface <= 32,reached,String(netYield))
  }
}))
