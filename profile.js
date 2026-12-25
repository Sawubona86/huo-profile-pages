(() => {
'use strict'
const base = 'https://huo-academic-archive.gunspecial14.chatgpt.site'
const education = '人才培养'
const home = '学术主页', files = '下载中心', papers = '论文', projects = '科研项目与报告'
const sections = ['个人简历','教育与工作履历','学术任职',papers,'图书专著',projects,'专利与标准','证书与荣誉','人才培养','教学与课程','会议与讲座','社会服务','学术影响力','总结与申报']
const pubTypes = ['英文期刊','中文期刊','会议论文','教改论文']
const titles = {note:'条目',link:'在线资源',file:'文件'}
const $ = id => document.getElementById(id)
const uniq = a => Array.from(new Set(a.filter(Boolean)))
const compact = a => a.filter(Boolean).join('　')
const route = s => s === home ? '#home' : '#archive=' + encodeURIComponent(s)
const matchesId = s => typeof s === 'string' && /^[a-zA-Z0-9_-]{1,90}$/.test(s) && !/^(source-|proofmap-|drop-)/.test(s)
function node(tag, className, str) {
  const el = document.createElement(tag)
  if (className) el.className = className
  if (str !== undefined && str !== null) el.textContent = str
  return el
}
function button(label, fn, cls = '') {
  const el = node('button', cls, label)
  el.type = 'button'
  el.addEventListener('click',fn)
  return el
}
function link(label, path, cls = '', external = false) {
  const el = node('a', cls, label)
  el.href = path
  if (external) {el.target = '_blank'; el.rel = 'noopener noreferrer'}
  return el
}
function sourceURL(r) {
  try {const u = new URL(r.url); if (u.protocol === 'https:' && !u.username && !u.password) return u.href} catch {}
  return ''
}
const safe = r => r && r.published === true && !r.restricted && matchesId(r.id)
  && typeof r.title === 'string' && ['note','link','file'].includes(r.kind)
  && !['student','annotation','plan'].includes(r.recordType) && r.category !== '在投返修' && r.paperType !== '在投返修'
function unpack(snapshot) {
  const data = Array.isArray(snapshot) ? snapshot : snapshot?.rows
  if (!Array.isArray(data) || snapshot?.editor || snapshot?.owner) throw Error('未获取公开目录')
  return data.filter(safe)
}
const ext = r => (r.filename || '').split('.').pop().toLowerCase()
const isImage = r => ['jpg','jpeg','png','webp'].includes(ext(r))
let current = home, query = '', filters = {}, limit = 20, rows = [], byId = new Map(), mirrored = new Map(), bySection = new Map()
let connected = false, toastTimer = 0, request = 0, snapshotReady = false, fetched = false
const linked = r => Array.isArray(r.publicFiles) ? uniq(r.publicFiles).map(id => byId.get(id)).filter(v => v?.kind === 'file') : []
function isLocal(r) {
  const f = mirrored.get(r.id)
  return f && f.filename === r.filename && f.size === r.size && f.updated === r.updated && /^(docx?|xlsx?|pptx?|pdf|jpe?g|png|webp|csv|txt|zip|md|bib|ris)$/.test(ext(r))
}
function fileURL(r, preview = false) {
  if (!connected && isLocal(r) && !r.remoteOnly) return './' + r.id + '.' + ext(r)
  if (preview && /^\/proofs\/[a-zA-Z0-9._-]+\.(pdf|png|jpe?g|webp)$/i.test(r.publicPath || '')) return base + r.publicPath
  return base + '/api/archive?' + (preview ? 'preview=' : 'download=') + r.id
}
function thumb(r) {
  const pic = node('img','thumb')
  pic.alt = r.title
  pic.loading = 'lazy'
  const dynamic = /^\/api\/archive\?thumb=[a-zA-Z0-9_-]+$/.test(r.thumb || '')
  const asset = /^\/proofs\/[a-zA-Z0-9._-]+\.(png|jpe?g|webp)$/i.test(r.thumb || '')
  const local = dynamic ? './'+r.id+'.jpg' : asset ? '.'+r.thumb : ''
  const mirroredThumb = local && isLocal(r) && !r.remoteOnly
  if (dynamic || asset) pic.src = !connected && mirroredThumb ? local : base + r.thumb
  else if (isImage(r)) pic.src = fileURL(r,true)
  else return null
  pic.addEventListener('error', () => {
    if (pic.dataset.retried) return pic.remove()
    pic.dataset.retried = 'true'
    if (mirroredThumb && pic.src.startsWith(base)) pic.src = local
    else if (!pic.src.startsWith(base)) pic.src = base + (dynamic||asset ? r.thumb : '/api/archive?preview='+r.id)
    else pic.remove()
  })
  return pic
}
function dl(r, title = '下载') {
  const a = link(title,fileURL(r),'download')
  a.download = r.filename || r.title
  a.setAttribute('aria-label', '下载 ' + (r.filename || r.title))
  return a
}
function notify(s) {
  const box = $('notice')
  if ($('popup').open) $('popup').append(box)
  else document.body.append(box)
  clearTimeout(toastTimer)
  box.textContent = s
  box.hidden = false
  toastTimer = setTimeout(()=>box.hidden=true,2400)
}
async function copy(text) {
  try { await navigator.clipboard.writeText(text); notify('已复制') }
  catch {
    const box = node('textarea','srCopy')
    box.value = text
    const wrap = $('popup').open ? $('popup') : document.body
    wrap.append(box); box.select()
    let copied = false
    try {copied = document.execCommand('copy')} catch {}
    box.remove()
    if (copied) notify('已复制')
    else window.prompt('请选中文字复制', text)
  }
}
const copyText = r => r.citation || (r.recordType === 'project' ? [r.title,projectInfo(r),r.body].filter(Boolean).join('\n') : r.body || r.title)
const projectInfo = r => [r.agency,r.program,r.code,r.leader?'负责人 '+r.leader:'',r.role?'承担角色 '+r.role:'',r.date,r.status].filter(Boolean).join('　')
function sizeLabel(n) {
  return n ? n < 1024*1024 ? Math.ceil(n/1024)+' KB' : (n/1048576).toFixed(1)+' MB' : ''
}
function fileBox(r, showThumb = true) {
  const row = node('div','fileBox')
  const image = showThumb ? thumb(r) : null
  if (image) {
    const a = link('',fileURL(r,true),'mini',true); a.append(image); row.append(a)
  } else row.append(node('span','format',ext(r).toUpperCase()))
  const info = node('div','fileName')
  info.append(link(r.title, '#record='+r.id),node('small','',compact([sizeLabel(r.size),r.date])))
  row.append(info)
  const tools = node('div','action')
  if (ext(r)==='pdf' || isImage(r)) tools.append(link('预览',fileURL(r,true),'',true))
  tools.append(dl(r))
  row.append(tools)
  return row
}
function recordCard(r) {
  if (r.kind === 'file') return fileBox(r)
  const paper = !!r.citation
  const item = node('article', paper ? 'paper' : '')
  const attachments = linked(r)
  const cover = attachments.map(f=>[f,thumb(f)]).find(v=>v[1])
  if (cover) {
    const a = link('',fileURL(cover[0],true),'proofCover',true)
    a.setAttribute('aria-label','预览 '+cover[0].title)
    a.append(cover[1]); item.append(a)
  }
  const body = node('div','item')
  const title = link(r.citation || r.title, '#record='+r.id,'title')
  if (paper && r.language==='英文') title.lang = 'en'
  body.append(title)
  if (r.recordType === 'project') body.append(node('p','info',projectInfo(r)))
  else if (paper) {
    const notes = compact([r.paperType,r.utd==='是'?'UTD24':'',r.unit,r.speaker?'报告人 '+r.speaker:r.paperType==='会议论文'?'报告人待核':''])
    if (notes) body.append(node('p','info',notes))
  } else {
    if (r.date || r.topic) body.append(node('p','info',compact([r.date,r.topic,r.unit,r.speaker?'报告人 '+r.speaker:''])))
    if (r.body && r.body!==r.title) body.append(node('p','excerpt',r.body))
  }
  const line = node('div','action')
  if (r.kind==='link' && sourceURL(r)) line.append(link('访问主页',sourceURL(r),'',true))
  if (r.kind==='note') line.append(button(paper?'复制题录':'复制文字',()=>copy(copyText(r))))
  if (r.kind==='note' && sourceURL(r)) line.append(link(r.doi?'DOI':'原文',sourceURL(r),'',true))
  if (attachments.length===1) {
    const f = attachments[0]
    if (ext(f)==='pdf' || isImage(f)) line.append(link('预览附件',fileURL(f,true),'',true))
    line.append(dl(f,'下载附件'))
  } else if (attachments.length>1) line.append(link('查看 '+attachments.length+' 份附件','#record='+r.id))
  line.append(link('详情','#record='+r.id))
  body.append(line); item.append(body)
  return item
}
function showDetails(id) {
  const r = byId.get(id)
  if (!r) { if (fetched || !connected && snapshotReady) notify('当前公开目录中未找到这条资料'); return }
  const pop = $('popup'), box = $('popContent')
  $('popKind').textContent = compact([r.section,r.paperType || r.topic || titles[r.kind]])
  const title = node('h2','',r.title)
  title.id = 'popTitle'
  box.replaceChildren(title)
  const values = [['时间',r.date],['作者',r.authors],['刊名或会议',r.journal],['报告人',r.speaker || (r.paperType === '会议论文'?'待核':'')],['署名单位',r.unit],['项目来源',r.agency],['项目类别',r.program],['项目编号',r.code],['项目负责人',r.leader],['承担角色',r.role],['状态',r.status]].filter(a=>a[1])
  if (values.length) {
    const facts = node('dl')
    values.forEach(([k,v])=>facts.append(node('dt','',k),node('dd','',v)))
    box.append(facts)
  }
  if (r.kind==='file') {
    const image = thumb(r)
    if (image) {
      const preview=link('',fileURL(r,true),'large',true);preview.append(image);box.append(preview)
    }
    const actions=node('div','action')
    if (ext(r)==='pdf' || isImage(r)) actions.append(link('查看大图或原文',fileURL(r,true),'',true))
    actions.append(dl(r,'下载 '+ext(r).toUpperCase()));box.append(actions)
  }
  if (r.body || r.citation) box.append(node('p','passage',r.citation||r.body))
  const action = node('div','action')
  if (r.kind==='note') action.append(button(r.citation?'复制题录':'复制文字',()=>copy(copyText(r)),'primary'))
  if (sourceURL(r)) action.append(link('查看来源',sourceURL(r),'',true))
  action.append(button('复制分享链接',()=>copy(location.href.split('#')[0]+'#record='+id)))
  box.append(action)
  if (linked(r).length) {
    box.append(node('h3','','公开附件'))
    linked(r).forEach(f=>box.append(fileBox(f)))
  }
  if (r.source) box.append(node('h3','','出处与说明'),node('p','origin',r.source))
  if (!pop.open) pop.showModal()
  pop.scrollTop = 0
}
function closePopup() {
  $('popup').close()
  if (location.hash.startsWith('#record=')) history.replaceState(null,'',route(current))
}
function toc() {
  const nav = $('toc'); nav.replaceChildren()
  for (const s of [home,...sections,files]) {
    const a = link(s,route(s))
    if (s !== home) {
      const items = bySection.get(s) || []
      const count = s===files ? items.length : s===projects ? items.filter(r=>r.recordType==='project').length : s===papers ? items.filter(r=>r.citation).length : items.filter(r=>r.kind==='note').length
      if (count) a.append(node('span','count',count))
    }
    if (s===current && !query) a.setAttribute('aria-current','page')
    nav.append(a)
  }
  for (const a of $('top').children) {
    if (!query && decodeURIComponent(a.hash)===decodeURIComponent(route(current))) a.setAttribute('aria-current','page')
    else a.removeAttribute('aria-current')
  }
}
function heading(title, control) {
  const row = node('div','heading')
  row.append(node('h2','',title))
  if (control) row.append(control)
  return row
}
function overview(box) {
  const bio = byId.get('b2') || byId.get('b1')
  box.append(heading('个人简介',bio ? button('复制简介',()=>copy(bio.body)) : link('查看简历',route('个人简历'))))
  if (bio) box.append(node('p','intro',bio.body))
  const quick = node('div','quick')
  for (const id of ['cvword','refs4docx','certcsv']) {
    const r=byId.get(id)
    if (r?.kind==='file') quick.append(dl(r,({cvword:'简历 Word',refs4docx:'论文题录 Word',certcsv:'获奖记录 CSV'})[id]))
  }
  quick.append(link('全部下载',route(files)))
  box.append(quick)
  const shortcut=node('div','shortcuts')
  for (const section of [education,'教学与课程','学术任职','会议与讲座','总结与申报']) shortcut.append(link(section,route(section)))
  box.append(shortcut)
  const directions = ['b11','b12','b13','b14'].map(k=>byId.get(k)).filter(Boolean)
  if (directions.length) {
    box.append(heading('研究方向',link('科研项目',route(projects))))
    const list = node('div','directions')
    for (const r of directions) {
      const div=node('div')
      div.append(link(r.title,'#record='+r.id,'title'),node('p','',r.body.startsWith(r.title+'。')?r.body.slice(r.title.length+1):r.body))
      list.append(div)
    }
    box.append(list)
  }
  if (byId.has('w5') || byId.has('t6tj')) {
    box.append(heading(education,link('按培养层次查看',route(education))))
    const short=node('div','teachingSummary')
    for(const id of ['w5','t6zju','t6tj']){
      const r=byId.get(id)
      if(r)short.append(link(compact([r.title,r.date]),'#record='+r.id),node('p','',r.body))
    }
    box.append(short)
  }
  for (const s of ['专利与标准','证书与荣誉']) {
    const images = (bySection.get(s)||[]).filter(r=>r.kind==='note' && linked(r).length>0).slice(0,4)
    if (!images.length) continue
    box.append(heading(s,link('查看全部',route(s))))
    const picks=node('div','gallery')
    for (const r of images) {
      const a=link('','#record='+r.id)
      const image=linked(r).map(thumb).find(Boolean)
      if (image) a.append(image)
      a.append(node('span','',r.title)); picks.append(a)
    }
    box.append(picks)
  }
  const highlights = rows.filter(r=>r.category==='代表论文' && r.citation).sort(latest).slice(0,3)
  if (highlights.length) {
    box.append(heading('代表论文',link('检索论文',route(papers))))
    highlights.forEach(r=>box.append(recordCard(r)))
  }
}
function dates(r) {
  const matches=String(r.date||'').match(/(?:19|20)\d{2}/g)||[]
  const [a,b]=matches.map(Number)
  return b>a && b-a<60 ? Array.from({length:b-a+1},(_,i)=>String(a+i)) : matches
}
const latest = (a,b)=>Number(dates(b)[0]||0)-Number(dates(a)[0]||0)||Number(b.updated||0)-Number(a.updated||0)
const lane = r => r.kind==='file'?'附件':r.recordType==='summary'?'汇总文段':r.recordType==='project'?'项目名录':r.recordType==='report'?'研究报告':r.paperType?'论文题录':r.kind==='link'?'在线资源':'明细'
const normalize = s => String(s).normalize('NFKC').toLowerCase().trim()
function searchable(r) {
  return normalize([r.title,r.body,r.source,r.group,r.topic,r.section,r.citation,r.journal,r.authors,r.speaker,r.date,r.code,r.role,r.agency,r.leader,r.program,r.doi,r.utd==='是'?'UTD24':'',r.unit,r.filename].join(' '))
}

function trainingOverview(box) {
  const wrap=node('section','study')
  const bar=node('div','studyTitle')
  bar.append(node('h3','','分校培养记录'),link('授权查看学生名册',base+'/#archive='+encodeURIComponent(education)+'&login=1','teamlink',true))
  wrap.append(bar)
  const z=byId.get('t6zju')
  if(z)wrap.append(node('p','',z.body))
  const tj=byId.get('t6tj')
  if(tj)wrap.append(node('p','',tj.body))
  const data=Array.from({length:5},(_,i)=>byId.get('edu6t'+i)).filter(Boolean).map(r=>{
    const fields=/共\s*(\d+)\s*条培养记录。名册填报时，已毕业\s*(\d+)\s*条，已结业\s*(\d+)\s*条，在读\s*(\d+)\s*条，状态待核\s*(\d+)/.exec(r.body)
    return fields ? [r,...fields.slice(1).map(Number)] : null
  })
  if(tj && data.length===5 && data.every(a=>a && a[1]===a.slice(2).reduce((x,y)=>x+y,0))) {
    const table=node('table','byLevel')
    table.append(node('caption','','天津大学 2019—2024 级研究生名册（单位为条）'))
    const head=node('thead'),tr=node('tr'),body=node('tbody')
    const headings=['层次','合计','毕业','结业','原表在读','待核']
    for(const h of headings){const th=node('th','',h);th.scope='col';tr.append(th)}
    head.append(tr)
    for(const [r,...cells] of data){
      const row=node('tr'),label=node('th')
      label.scope='row';label.append(link(r.topic,'#record='+r.id))
      row.append(label,...cells.map(v=>node('td','',String(v))))
      body.append(row)
    }
    table.append(head,body)
    wrap.append(table)
    const tools=node('div','studyTitle')
    tools.append(node('p','context','点击层次查看出处。不同学校、聘期及名册之间可能重合，请分别引用。'),
      button('复制表格',()=>copy([['天津大学 2019—2024 级研究生名册（条）'],headings,...data.map(([r,...nums])=>[r.topic,...nums])].map(a=>a.join('\t')).join('\n'))))
    wrap.append(tools)
  }
  box.append(wrap)
}
function listPage(box) {
  const matches = query ? normalize(query).split(/\s+/) : []
  const title = query ? '搜索结果' : current
  const pool = query ? rows.filter(r=>matches.every(w=>searchable(r).includes(w))) : (bySection.get(current)||[])
  const isPapers = !query && current===papers
  const isProjects = !query && current===projects
  const lanes = ['项目名录','研究报告','论文题录','明细','汇总文段','在线资源','附件'].filter(v=>pool.some(r=>lane(r)===v))
  const defaults = isPapers ? '论文题录' : isProjects ? '项目名录' : ''
  if(!query && current!==files && lanes.length>1)lanes.unshift('全部')
  const selected = (query || current===files) ? '' : lanes.includes(filters.lane) ? filters.lane : defaults && lanes.includes(defaults) ? defaults : lanes[0]
  const group = selected && selected!=='全部' ? pool.filter(r=>lane(r)===selected) : pool
  const showPapers = isPapers && selected==='论文题录'
  const controls = node('div','controls')
  const active = []
  function option(k,label,opts,test) {
    const choices=uniq(opts)
    if (!choices.length) return
    const el = node('select')
    el.setAttribute('aria-label',label)
    el.add(new Option(label,''))
    choices.forEach(v=>el.add(new Option(v,v)))
    el.value = choices.includes(filters[k]) ? filters[k] : ''
    el.onchange = () => {filters[k] = el.value; limit=20; render(); Array.from(document.querySelectorAll('#content select')).find(x=>x.getAttribute('aria-label')===label)?.focus({preventScroll:true})}
    if (el.value) active.push(r=>test(r,el.value))
    controls.append(el)
  }
  if (!query && group.length) {
    const local = node('input','local')
    local.id='within'
    local.type='search'
    local.maxLength=150
    local.setAttribute('aria-label','当前列表内搜索')
    local.placeholder=showPapers?'题名、作者、期刊或 DOI':selected==='项目名录'?'项目名称或编号':'当前列表内搜索'
    local.value=filters.local||''
    const words=normalize(local.value).split(/\s+/).filter(Boolean)
    if (words.length) active.push(r=>words.every(w=>searchable(r).includes(w)))
    function applyLocal(){
      if (filters.local===local.value) return
      filters.local=local.value
      const at=local.selectionStart
      limit=20
      render()
      if ($('within')) {
        $('within').focus({preventScroll:true})
        $('within').setSelectionRange(at,at)
      }
    }
    local.addEventListener('input',e=>{if(!e.isComposing)applyLocal()})
    local.addEventListener('compositionend',applyLocal)
    controls.append(local)
  }
  if (query || current===files) option('category','全部栏目',sections.filter(s=>group.some(r=>r.section===s)),(r,v)=>r.section===v)
  if (!query && !showPapers && current!==files && !isProjects) {
    const headings=uniq(group.map(r=>r.group)).filter(g=>g!=='成果目录' && g)
    if(headings.length>1) option('report','资料来源',headings,(r,v)=>r.group===v)
    if(group.some(r=>r.unit))option('school','单位',uniq(group.map(r=>r.unit)),(r,v)=>r.unit===v)
  }
  if (showPapers) option('type','论文类别',pubTypes.concat(group.map(r=>r.paperType)).filter(t=>group.some(r=>r.paperType===t)),(r,v)=>r.paperType===v)
  if (selected === '项目名录') {
    option('role','承担角色',group.map(r=>r.role),(r,v)=>r.role===v)
    option('program','项目类别',group.map(r=>r.program),(r,v)=>r.program===v)
    option('status','项目状态',group.map(r=>r.status),(r,v)=>r.status===v)
  } else if (selected && !showPapers && selected!=='附件') option('topic',current===education?'培养层次或主题':'所有类型',group.map(r=>r.topic),(r,v)=>r.topic===v)
  if (current===files || selected==='附件') option('format','文件类型',group.map(r=>ext(r).toUpperCase()),(r,v)=>ext(r).toUpperCase()===v)
  option('year','全部年份',uniq(group.flatMap(dates)).sort().reverse(),(r,v)=>dates(r).includes(v))
  if (showPapers) {
    option('language','语种',group.map(r=>r.language),(r,v)=>r.language===v)
    option('utd','UTD24',['是','否','待核'],(r,v)=>(r.utd||'待核')===v)
    option('unit','署名单位',['浙江大学','天津大学','待核'],(r,v)=>v==='待核' ? !r.unit || r.unit.includes('待核') : (r.unit||'').includes(v))
    option('journal','期刊或会议',uniq(group.map(r=>r.journal)).sort(),(r,v)=>r.journal===v)
  }
  if (group.some(r=>linked(r).length)) option('attachment','附件情况',['有公开附件','无公开附件'],(r,v)=>Boolean(linked(r).length)===(v==='有公开附件'))
  if (active.length) controls.append(button('清除筛选',()=>{filters={lane:selected};limit=20;render()}))
  const list=group.filter(r=>active.every(test=>test(r)))
  if(!query && current===education) {
    const top=['w5','annual3036','t6zjuphd','edu6d','edu6p','t6challenge','annual3023','annual3035','edu6b','t6zju','t6tj']
    list.sort((a,b)=>(top.includes(a.id)?top.indexOf(a.id):30)-(top.includes(b.id)?top.indexOf(b.id):30))
  }
  if (showPapers || isProjects || ['证书与荣誉','专利与标准','会议与讲座'].includes(current)) list.sort((a,b)=>{
    if (['证书与荣誉','专利与标准'].includes(current)) return Number(!!linked(b).length)-Number(!!linked(a).length)||latest(a,b)
    return latest(a,b)
  })
  const refs=list.filter(r=>r.citation)
  const copyRefs=button('复制筛选题录（'+refs.length+'）',()=>copy(refs.map((r,i)=>'['+(i+1)+'] '+r.citation).join('\n')),'primary')
  box.append(heading(title, showPapers && refs.length ? copyRefs : null))
  if (!query && current===education && !active.length) trainingOverview(box)
  if (!query && current===education) {
    const topics=node('div','tabs')
    for(const tag of ['','本科','硕士','博士','博士后','MBA','EMBA','其他专业学位']) {
      if(tag&&!group.some(r=>r.topic===tag))continue
      const b=button(tag||'全部',()=>{filters=tag?{topic:tag}:{};limit=20;render()})
      b.setAttribute('aria-pressed',String((filters.topic||'')===tag))
      topics.append(b)
    }
    box.append(topics)
  }
  if (selected && lanes.length>1) {
    const tabs=node('div','tabs')
    for (const band of lanes) {
      const b = button(band,()=>{filters={lane:band};limit=20;render()})
      b.setAttribute('aria-pressed',String(band===selected))
      b.append(node('span','',band==='全部'?pool.length:pool.filter(r=>lane(r)===band).length))
      tabs.append(b)
    }
    box.append(tabs)
  }
  if (isProjects && selected==='项目名录') box.append(node('p','context','含主持、参与和指导项目。母项目与子课题分别列示。'))
  if (showPapers) box.append(node('p','context','署名单位按原文列示。会议论文的报告人仅在有明确记录时标注。'))
  if (query) box.append(button('结束搜索',()=>{$('query').value=''; query=''; filters={}; render()}))
  if (controls.childElementCount) box.append(controls)
  const result = node('div','result','共 '+list.length+' 条')
  if(!query && current!==files){
    const tools=node('div','resultTools')
    tools.append(link('查看资料库同栏目',base+'/#archive='+encodeURIComponent(current),'',true))
    const notes=list.filter(r=>r.kind==='note')
    if(notes.length && !showPapers)tools.append(button('复制筛选结果',()=>copy(notes.map(r=>r.citation || (r.recordType==='project'?copyText(r):[r.title,r.date,r.body].filter(Boolean).join('　'))).join('\n\n'))))
    result.append(tools)
  }
  result.setAttribute('aria-live','polite')
  box.append(result)
  if (!list.length) box.append(node('p','context','暂无匹配资料，请调整关键词或筛选条件。'))
  for (const r of list.slice(0,limit)) box.append(recordCard(r))
  if (list.length > limit) box.append(button('加载更多',()=>{limit+=30; render()},'more'))
}
function render() {
  const returnFocus = document.activeElement?.id==='within' ? document.activeElement.selectionStart : null
  const box = $('content')
  $('bio').hidden = current!==home || !!query
  box.replaceChildren()
  toc()
  document.title = (query?'搜索结果':current)+' · 霍宝锋教授'
  if (byId.has('f02')) $('position').textContent=byId.get('f02').body
  if (rows.length) {
    $('cv').hidden=!byId.has('cvpdf')
    if (byId.has('cvpdf')) $('cv').href=fileURL(byId.get('cvpdf'))
    if (!query && current===home) overview(box)
    else listPage(box)
  } else box.append(node('p','context',fetched?'暂时没有可展示的条目。请刷新目录或访问资料库。':'正在读取公开资料…'))
  if (returnFocus!==null && $('within')) { $('within').focus({preventScroll:true}); $('within').setSelectionRange(returnFocus,returnFocus) }
}
function navigate() {
  if (location.hash==='#reader') { $('reader').focus();history.replaceState(null,'',route(current));return }
  const p = new URLSearchParams(location.hash.slice(1))
  const id = p.get('record')
  const s = p.get('archive')
  $('tocButton').setAttribute('aria-expanded','false')
  $('aside').classList.remove('open')
  if (id && matchesId(id)) {
    if (rows.length) showDetails(id)
    return
  }
  if ($('popup').open) $('popup').close()
  current = [...sections,files].includes(s) ? s : home
  $('query').value=query=''
  filters={}; limit=20; render()
  window.scrollTo(0,0)
}
function apply(data,live) {
  rows = data
  byId = new Map(rows.map(r=>[r.id,r]))
  bySection = new Map(sections.map(s=>[s,rows.filter(r=>r.section===s)]))
  bySection.set(files,rows.filter(r=>r.kind==='file'))
  connected=live
  render()
  const id=new URLSearchParams(location.hash.slice(1)).get('record')
  if (id && matchesId(id)) {
    if (byId.has(id)) showDetails(id)
    else if (live) {if ($('popup').open) closePopup(); notify('当前公开目录中未找到这条资料')}
  }
}
async function refresh() {
  const serial=++request
  $('fresh').textContent='读取中'
  $('refresh').disabled=true
  const currentRequest = new AbortController()
  const timeout = setTimeout(()=>currentRequest.abort(),10500)
  if (!snapshotReady) {
    fetch('./catalog.json?v=6',{credentials:'omit'}).then(res=>res.ok?res.json():Promise.reject()).then(data=>{
      const snapshot = unpack(data)
      mirrored = new Map(snapshot.filter(r=>r.kind==='file').map(r=>[r.id,r]))
      snapshotReady=true
      if (serial!==request) return
      if (!connected) {
        apply(snapshot,false)
        if (fetched) $('fresh').textContent='本地快照'
      } else render()
    }).catch(()=>{})
  }
  try {
    const response = await fetch(base + '/api/archive?public=1',{cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',signal:currentRequest.signal})
    if (!response.ok) throw Error()
    const data=unpack(await response.json())
    if (serial!==request) return
    fetched=true;apply(data,true)
    $('fresh').textContent='已同步'
  } catch {
    if (serial!==request) return
    fetched=true
    $('fresh').textContent=connected?'保留上次同步':snapshotReady?'本地快照':'暂未连接'
    if (!rows.length) render()
  } finally {
    clearTimeout(timeout)
    if (serial===request) $('refresh').disabled=false
  }
}
$('close').onclick=closePopup
$('popup').oncancel=e=>{e.preventDefault();closePopup()}
$('popup').addEventListener('click',e=>{if(e.target===$('popup')){const rect=$('popup').getBoundingClientRect();if(e.clientX<rect.left||e.clientX>rect.right||e.clientY<rect.top||e.clientY>rect.bottom)closePopup()}})
$('refresh').onclick=refresh
function syncWhenVisible(){
 if(!document.hidden&&!$('refresh').disabled&&!$('popup').open&&!document.activeElement?.matches('input,select,textarea'))refresh()
}
window.addEventListener('focus',syncWhenVisible)
setInterval(syncWhenVisible,90000)
$('tocButton').onclick=()=>{
  const visible=$('aside').classList.toggle('open')
  $('tocButton').setAttribute('aria-expanded', String(visible))
}
$('query').oninput=()=>{
  const val=$('query').value.trim()
  if (val===query) return
  query=val;filters={};limit=20
  $('aside').classList.remove('open')
  $('tocButton').setAttribute('aria-expanded','false')
  render()
}
document.addEventListener('keydown',e=>{
  if (e.key==='/'&&!e.altKey&&!e.ctrlKey&&!e.metaKey&&!$('popup').open&&document.activeElement!==$('query')&&document.activeElement!==$('within')) {e.preventDefault();$('query').focus()}
  if (e.key==='Escape' && !$('popup').open) {
    $('aside').classList.remove('open');$('tocButton').setAttribute('aria-expanded','false')
  }
})
document.addEventListener('click',e=>{
  const a=e.target.closest('a')
  if (a && a.getAttribute('href')?.startsWith('#') && a.hash===location.hash && !e.metaKey && !e.ctrlKey) navigate()
})
window.addEventListener('hashchange',navigate)
navigate()
refresh()
})()
