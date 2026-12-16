import test from 'node:test'
import assert from 'node:assert/strict'
import { JSDOM } from 'jsdom'
import { renderCup } from '../src/cup.js'

const {window} = new JSDOM('<!doctype html><html><body style="--weight:#b5a4ff;--paper:#0c0e11"></body></html>')
const {document} = window

function strictContext(calls) {
  const finite = (name,args) => {
    for (const value of args) if (typeof value === 'number' && !Number.isFinite(value)) throw TypeError(name + ' received ' + value)
  }
  const gradient = () => ({addColorStop(at,color) {
    if (!(at >= 0 && at <= 1)) throw RangeError('addColorStop offset ' + at)
    if (typeof color !== 'string' || !color) throw SyntaxError('addColorStop color ' + color)
  }})
  const target = {
    createLinearGradient(...args) {finite('createLinearGradient',args);return gradient()},
    createRadialGradient(...args) {
      finite('createRadialGradient',args)
      if (args[2] < 0 || args[5] < 0) throw RangeError('createRadialGradient radius')
      return gradient()
    },
    ellipse(...args) {
      finite('ellipse',args)
      if (args[2] < 0 || args[3] < 0) throw RangeError('ellipse radius ' + args[2] + ',' + args[3])
    },
    arc(...args) {
      finite('arc',args)
      if (args[2] < 0) throw RangeError('arc radius ' + args[2])
    },
    setLineDash(list) {finite('setLineDash',list)}
  }
  return new Proxy(target,{
    get(object,name) {
      if (name in object) return (...args) => {calls.push(name);return object[name](...args)}
      return (...args) => {calls.push(name);finite(name,args)}
    },
    set(object,name,value) {
      if (typeof value === 'number' && !Number.isFinite(value)) throw TypeError(name + ' set to ' + value)
      return true
    }
  })
}

function cup(width,height) {
  const button = document.createElement('button')
  const canvas = document.createElement('canvas')
  button.append(canvas)
  document.body.append(button)
  canvas.getBoundingClientRect = () => ({width,height})
  const calls = []
  canvas.getContext = () => strictContext(calls)
  const nodes = {'#cup':button,'#cup canvas':canvas}
  return {calls,get:selector => nodes[selector] ?? document.createElement('span')}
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
