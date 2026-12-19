import { roastLevel } from './espresso.js'

const traditional = {
  點:'点',轉:'转',兩:'两',調:'调',從:'从',換:'换',淺:'浅',這:'这',個:'个',還:'还',剛:'刚',覺:'觉',
  實:'实',際:'际',記:'记',試:'试',適:'适',應:'应',線:'线',極:'极',為:'为',設:'设',時:'时',動:'动',
  計:'计',劃:'划',畫:'划',沒:'没',確:'确',間:'间',會:'会',約:'约',許:'许',備:'备',過:'过',較:'较',繼:'继',續:'续',細:'细',嗎:'吗',
  議:'议',準:'准',讓:'让',慮:'虑',樣:'样',麼:'么',該:'该',別:'别',並:'并',現:'现',幾:'几',號:'号',預:'预',問:'问',
  後:'后',來:'来',著:'着',終:'终',結:'结',經:'经',機:'机',鐘:'钟',選:'选',萬:'万',隨:'随',請:'请',薦:'荐',壓:'压',溫:'温',變:'变',說:'说',復:'复',
  兒:'儿',頭:'头',標:'标',當:'当',對:'对',檔:'档',將:'将',長:'长'
}
const numerals = '0-9零〇一二三四五六七八九十百千万两'
const readout = '['+numerals+']+(?:[.点]['+numerals+']+)?'
const continuation = '(?:不过|但是|但|然后|接着|后来|随后|之后|中途|最后|最终|结果|又|再|我|就|把它){0,5}'
const correctionPause = new RegExp('(['+numerals+'](?:转|rpm)?)[,;。、\\n]+(?='+continuation+
  '(?:[往向][细粗高低])?[调改换](?:[细粗高低整]?[至回成为到]|['+numerals+']))','g')
const roastPause = new RegExp('(['+numerals+'转]|rpm)(?=[浅中深]{1,2}度?烘)','g')
const label = '(?:研磨刻度|研磨度?|磨豆刻度|刻度|磨到|磨回|调[细粗]到|^调回)'
const boundary = '了?$|转速|研磨|刻度|磨豆机|流速|出液|杯流|流量|速度|压力|水温|粉量|豆子|烘焙|口感|味道|感觉|喝起来|还是昨天'
const complete = '(?='+boundary+')'
const motorUnit = '(?:转(?!速)(?:[/每]分钟)?|rpm)'
const rpmMention = new RegExp('转速|['+numerals+']'+motorUnit)
const directedChange = new RegExp('[细粗高低]|'+motorUnit+'$')
const readingToken = new RegExp(readout,'g')
const otherMeasurement = /水温|温度|压力|流量|流速|进水|杯流|出液|粉量|液重|时间|时长/
const measuredValue = new RegExp('(?:'+otherMeasurement.source+')(?:从|是|为|在|约|调[高低]?到了?|升到|降到|改到)?'+
  readout+'(?:[升降]?到'+readout+')?|v[0-9]+','g')
const statement = /^(?:我的?|这一?[杯次把]的?|本[杯次]的?|今天的?|刚才|刚刚?|已经|实际|现在|目前|最后|最终|后来|磨豆机的?|肯定|确定|用的是|用了?|是|把|从){0,8}/
const startsWithSetting = new RegExp('^(?:'+label+'|转速|'+readout+motorUnit+')')
const future = /下一?个?[次回杯把]|改天|明[天日早晚]|后天|^以后|[等待过]一?会|回头|准备|打算|计划|预计|想|试|建议|提议|推荐|请|希望|考虑|考量|需要|[会要该得](?:把|用|选|调)|应当|最好|目标是?(?:刻度|转速)|若|例如|比如|将要/

function reading(directions,unit='') {
  const change = '(?:(?:[往向]['+directions+'])?(?:调['+directions+'整]?|改|换)(?:至|回|成|为|到)|[调改换](?=['+numerals+']))'
  const assignment = '也?(?:是|还是|为|用了|用|在|到|设在|设为|'+change+')?了?'
  const previous = '(?:[从由]?'+readout+unit+' ?'+continuation+change+'了?)*'
  return assignment+previous+'('+readout+')'+unit+complete
}

const settings = new RegExp(label+reading('细粗')+'|转速'+reading('高低',motorUnit+'?')+'|^'+reading('高低',motorUnit),'g')
const roast = new RegExp('(?:^|这杯|本杯|今天|这次|是|用了|用|选|包|批|豆子?|烘焙度|烘焙程度)'+
  '((?:中[浅深]?|浅|深)度?烘焙?|(?:medium[-_]?(?:light|dark)|light|medium|dark)roast)(?=的|豆|咖啡|'+boundary+')','g')

function spokenNumber(value) {
  const digits = '零一二三四五六七八九'
  const normalized = value.replace(/两/g,'二').replace(/[〇零一二三四五六七八九]/g,char=>String(Math.max(0,digits.indexOf(char)))).replace('点','.')
  const [whole,decimal] = normalized.split('.')
  if (decimal!==undefined && !/^\d{1,4}$/.test(decimal)) return ''
  if (/^\d+$/.test(whole)) return normalized
  const units = {'十':10,'百':100,'千':1000,'万':10000}
  let previous=100000,total=0,digit='',gap=false
  for (const char of whole) {
    const unit = units[char]
    if (!unit) {
      if (char==='0') { gap=true; continue }
      if (digit) return ''
      digit=char
      continue
    }
    if (unit>=previous || !digit && !(unit===10 && !total)) return ''
    total+=Number(digit||1)*unit
    previous=unit
    digit=''
    gap=false
  }
  if (!total || previous>10 && digit && !gap) return ''
  return (total+Number(digit))+(decimal===undefined?'':'.'+decimal)
}

function unresolvedReading(text) {
  const rest=text.replace(measuredValue,'')
  for (const match of rest.matchAll(readingToken)) {
    const word=match[0]
    const after=rest.slice(match.index+word.length)
    if (/^(?:秒|分|克|毫|杯|度|巴|bar|ml|g|s|°|%)/.test(after)) continue
    if (/^[一两]$/.test(word) && /^[点些下把次回样直贯起开口包般段半种个]/.test(after)) continue
    return true
  }
  return false
}

export function spokenFields(value) {
  const candidates = {grind:new Set(),rpm:new Set(),speed:new Set(),taste:new Set(),roast:new Set()}
  const cleaned = value.slice(0,2000)
    .replace(/[\u3400-\u9fff]/g,char=>traditional[char] || char)
    .replace(/(转速\s*\d{1,2}),(?=\d{3}(?:\D|$))/g,'$1')
    .replace(/((?:刻度|研磨度?)\s*\d+),(\d{1,4})(?=\s*[,，。\n]|$)/g,'$1.$2')
    .normalize('NFKC').toLowerCase()
    .replace(/([0-9零〇一二三四五六七八九十百千万两])\s+(?=[0-9零〇一二三四五六七八九十百千万两]+\s*(?:转(?!速)|rpm))/g,'$1,')
    .replace(/[^\S\n]+/g,'')
    .replace(correctionPause,'$1 ')
    .replace(roastPause,'$1,')
    .replace(/(建议|推荐|提议|请|计划|准备|打算|想问)[,、]/g,'$1')
    .replace(/\?/g,'吗,')
    .replace(/(?:不过|但是|但|而)(?=这杯|这一杯|本杯|今天|这次|现在)/g,',')
    .replace(/([0-9零〇一二三四五六七八九十百千万两转])(?=这杯|这一杯|本杯|今天|这次|现在)/g,'$1,')
  const parts = cleaned.split(/[,。!;、\n]+|(?=下一?[次回杯把]|明天|实际用了|我想试|打算)/g)
  const uncertain = new Set()
  let context='now', recent=[]
  function pick(match,dial,rpm,withUnit) {
    const key = dial ? 'grind' : 'rpm'
    const number = spokenNumber(dial || rpm || withUnit)
    const other = dial ? 'rpm' : 'grind'
    if (candidates[other].size && match.includes(' ') && !directedChange.test(match)) {
      uncertain.add(key)
      uncertain.add(other)
      return ''
    }
    const valid = key==='rpm' ? /^\d{1,5}$/.test(number) && +number>0 : /^\d{1,6}(?:\.\d{1,4})?$/.test(number)
    if (valid) candidates[key].add(number)
    else uncertain.add(key)
    recent.push(key)
    return ''
  }
  for (const text of parts) {
    if (!text) continue
    if (/^(今天|这一?[杯次把]|本杯|刚才|实际用了|现在|口感|喝起来|味道)/.test(text)) context='now'
    if (/昨天|前天|上一?[回次杯把]|^我?之前/.test(text.replace(/还是昨天|比昨天|比上杯/g,''))) context='history'
    if (/吗|是否|应否|是不是|会不会|怎样|怎么|能否|可否|能不能|要不要|如果|假如|假设|要是|有没有|几号刻度|提问|想问/.test(text)) context='question'
    const intent=text.replace(/还想再?调(?:一下)?$|想继续调$|想复现$/,'')
    if (future.test(intent)) context='plan'
    if (context!=='now') continue
    if (/不确定|记不[太大]?清|说不准|记不得|忘了|先留空|不记得/.test(text)) {
      const keys=[]
      if (/刻度|研磨/.test(text)) keys.push('grind')
      if (/转速|转|rpm/.test(text)) keys.push('rpm')
      for (const key of keys.length?keys:recent) uncertain.add(key)
      continue
    }
    const clause = text.split(/不(?!过)|没|并非|别|未调|未改/)[0]
    if (!clause) continue
    const adjustTaste = /还想再?调|想继续调/.test(clause)
    const tentative = /好像|应该|大概|可能|好似|或者|也许|估计|似乎|平时|常用|通常|一般用|约|疑似|[到至].*之间|[0-9零一二三四五六七八九十](?:或|还是|到|至|[-~]|和)[0-9零一二三四五六七八九十]/.test(text)
    let remaining = clause.replace(statement,'')
    if (!tentative && startsWithSetting.test(remaining)) {
      recent=[]
      remaining=remaining.replace(settings,pick)
    }
    if (unresolvedReading(remaining)) {
      const motorChange = rpmMention.test(remaining)
      const dialChange = /刻度|研磨|磨[细粗]|调[细粗]|档|格/.test(remaining)
      const ambiguous = motorChange===dialChange
      if (candidates.grind.size && (dialChange || ambiguous)) uncertain.add('grind')
      if (candidates.rpm.size && (motorChange || ambiguous)) uncertain.add('rpm')
    } else if (!adjustTaste && /[调改换].+|磨[细粗]|[往向][细粗]磨|^或者|之间$/.test(remaining) &&
        !otherMeasurement.test(remaining) && !remaining.includes('豆')) {
      for (const key of recent) uncertain.add(key)
    }
    if (tentative) continue
    const speed = clause.match(/(?:流速|出液|杯流|流量|速度|水流|流得|流的|流出来)(?:感觉|是|偏|略|略微|稍微|稍|稍稍|有点|有一点|有些|太|比较|很|还|有点儿|偏了|特别|明显|更|比昨天|比上杯){0,3}(快|慢|刚好|正好|合适)/) || clause.match(/^偏(快|慢)/)
    if (speed) candidates.speed.add(speed[1]==='快'?'fast':speed[1]==='慢'?'slow':'right')
    if (/^(还行|还可以)|(?:喝起来|味道|口感|这杯|喝着|感觉)(?:也|挺)?(?:还行|还可以|一般般)/.test(clause)) candidates.taste.add('ok')
    if (adjustTaste) candidates.taste.add('adjust')
    if (!/烘焙v[23]|自适应|曲线|配方/.test(clause)) {
      for (const match of clause.matchAll(roast)) candidates.roast.add(roastLevel(match[1]))
    }
  }
  const result={}
  for (const [key,set] of Object.entries(candidates)) {
    if (set.size===1 && !uncertain.has(key)) result[key]=[...set][0]
  }
  return result
}
