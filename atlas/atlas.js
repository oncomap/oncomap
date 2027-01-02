'use strict'
async function openAtlas() {
  const files = {"120": "120-34b49bd3d2d846c3.json", "121": "121-12b748b24f797b7e.json", "125": "125-caec17c9b45fbed1.json", "127": "127-4081153d9871e789.json", "149": "149-0a3d5263d36aeb66.json", "153": "153-e8acf428f5d857bc.json", "204": "204-5fececa5323604c3.json", "221": "221-14d296434630a2c1.json", "232": "232-c91c33a1e2969f57.json", "234": "234-b9e0a2d80e47fecd.json", "270": "270-e0de4f7d58f31eeb.json", "271": "271-764e62cd6dbd7e23.json", "assaylinks": "assaylinks-b52c9f303b818b7d.json", "assays": "assays-72cd954157212d1a.json", "catalog-records": "catalog-records-af0c8c165cb075b8.json", "cohorts": "cohorts-4ae99498763ba22c.json", "histograms": "histograms-05dd62d472c0438b.json", "info": "info-3bb8fe4f7f04ef71.json", "markers": "markers-00af44de5d9c956d.json", "matched": "matched-d7ced8018c0768da.json", "regions": "regions-4c3922193c9e4837.json", "single": "single-dfeacbab06bbef32.json", "sp": "sp-84c1595a7e34b2d5.json", "studies": "studies-82ee3a7d6ccf12d9.json", "unmatched": "unmatched-cb5032bdf83455a4.json", "values": "values-fad1616222da9f82.json"}
  const blocks = Object.create(null)
  const pending = new Map()
  let cycle = 0, selection = null
  function block(id) {
    if (!Object.hasOwn(blocks, id)) throw Error('Missing data section')
    return blocks[id]
  }
  function load(id) {
    if (!Object.hasOwn(files, id)) throw Error('Unknown data section')
    if (!pending.has(id)) {
      pending.set(id, fetch('/data/' + files[id], {credentials:'omit', mode:'same-origin'})
        .then(response => {
          if (!response.ok || !response.headers.get('content-type')?.includes('application/json')) throw Error('Missing release data')
          return response.json()
        })
        .then(value => { blocks[id] = value })
        .catch(error => { pending.delete(id); throw error }))
    }
    return pending.get(id)
  }
  await Promise.all(['catalog-records', 'cohorts', 'assaylinks', 'assays', 'histograms'].map(load))
  const data = block('catalog-records')
  function prepareAnalysis() {
    const current = ++cycle
    const required = {
      'CPTAC': assay === '341' ? [] : [assay],
      'Protein benchmark': pOrder.filter(k => !isSite(k) && k !== '341'),
      'Pan-cancer RNA': ['studies','values'],
      'Single cell': ['single'],
      'Spatial proteins': ['markers','sp','info','regions','matched','unmatched']
    }[mode] || []
    const missing = required.filter(key => !Object.hasOwn(blocks,key))
    if (missing.length === 0) {
      if (mode === 'CPTAC' && selection !== null) {
        selectProtein(assay, selection)
        selection = null
      }
      return true
    }
    $('main').innerHTML = '<section class="panel pad" role="status"><h1>Statistics</h1><p>Loading '+esc(mode)+'…</p></section>'
    Promise.all(missing.map(load)).then(() => {
      if (cycle === current) statistics()
    }, () => {
      if (cycle !== current) return
      $('main').innerHTML = '<h1>Statistics</h1><p role="alert">The analysis data could not load. Check your connection and try again.</p><button id="retry" class="btn primary">Retry</button>'
      $('retry').addEventListener('click', statistics)
    })
    return false
  }
  function sources(record) {
    if (record.source !== 'OncoMap') return link(record.url,'Open source record')
    const links = []
    for (const part of record.accession.split(';')) {
      const id = part.trim()
      const suffix = id.slice(id.indexOf(':') + 1)
      const url = /^GSE\d+$/i.test(id) ? 'https://www.ncbi.nlm.nih.gov/geo/query/acc.cgi?acc='+id
        : /^10\.\d{4,9}\//.test(id) ? 'https://doi.org/'+id
        : /^PRJNA\d+$/i.test(id) ? 'https://www.ncbi.nlm.nih.gov/bioproject/'+id
        : /^CELLxGENE:/i.test(id) ? 'https://cellxgene.cziscience.com/collections/'+suffix
        : /^10X:/i.test(id) ? 'https://www.10xgenomics.com/datasets/'+suffix
        : /^SYNAPSE:syn\d+$/i.test(id) ? 'https://www.synapse.org/Synapse:'+suffix
        : /^E-(MTAB|GEOD|PROT)-\d+$/i.test(id) ? 'https://www.ebi.ac.uk/biostudies/arrayexpress/studies/'+id
        : /^S-BIAD\d+$/i.test(id) ? 'https://www.ebi.ac.uk/biostudies/bioimages/studies/'+id
        : /^https:\/\//i.test(id) ? id : ''
      if (url) links.push(link(url,'Open source record'+(links.length?' '+(links.length+1):'')))
    }
    return links.join(' ')
  }
// The offline HTML keeps its fragment router. Public URLs use same-origin paths.
const pages = {
  Atlas:'/', Explore:'/explore', Statistics:'/statistics', Reference:'/reference',
  About:'/about', Contact:'/contact', Cohorts:'/cohorts', Assays:'/assays'
}
const panels = {
  Coverage:'/statistics',
  CPTAC:'/statistics/cptac',
  'Protein benchmark':'/statistics/protein-benchmark',
  'Pan-cancer RNA':'/statistics/pan-cancer-rna',
  'Single cell':'/statistics/single-cell',
  'Spatial proteins':'/statistics/spatial-proteins',
  'TCGA RNA':'/statistics/tcga-rna',
  'Molecular profiles':'/statistics/molecular-profiles',
  Relationships:'/statistics/relationships'
}
const pageFor = new Map(Object.entries(pages).map(([key,path]) => [path,key]))
const panelFor = new Map(Object.entries(panels).map(([key,path]) => [path,key]))
const legacyFilters = {
  Explore:['q','type','source','access','cancer_type_name','status','method','record'],
  Cohorts:['project','review','manifests','record'],
  Assays:['mode','method','q','p']
}

function withQuery(path, params) {
  const query = new URLSearchParams(params)
  for (const [key,value] of [...query]) if (!value) query.delete(key)
  return path + (query.size ? '?' + query : '')
}
function navigate(path) {
  if (path !== location.pathname + location.search) history.pushState(null,'',path)
  render()
}
function go(name,filters={}) {
  if (Object.hasOwn(pages,name)) navigate(withQuery(pages[name],filters))
}
function panelPath(name) {
  if (name === 'CPTAC' && assay !== '270') return panels.CPTAC + '?study=PDC000' + assay
  return panels[name]
}
function openModule(name) {
  if (Object.hasOwn(panels,name)) navigate(panelPath(name))
}
function pageLink(name) {
  const active = view === name ? ' class="active" aria-current="page"' : ''
  return '<a href="'+pages[name]+'" data-arg="'+name+'"'+active+'>'+name+'</a>'
}
function panelLinks() {
  return Object.keys(panels).map(name => {
    const active = mode === name ? ' aria-current="page"' : ''
    const demo = ['Molecular profiles','Relationships'].includes(name) ? ' · demo' : ''
    return '<a class="panelLink" href="'+panelPath(name)+'" data-panel="'+name+'"'+active+'>'+name+demo+'</a>'
  }).join('')
}

function catalogQuery(params) {
  const query = new URLSearchParams({source:'OncoMap'})
  for (const [param,field,key] of [['status','curation_status','status'],['cancer','cancer_type','cancer_type_name'],['access','access','access']]) {
    const value = params.get(param)?.toLowerCase()
    if (!value) continue
    const match = spatialRecords.find(d => String(d[field]||'').toLowerCase() === value ||
      String(d[key]||'').toLowerCase() === value.replaceAll('_',' '))
    if (match) query.set(key,match[key])
  }
  if (params.has('q')) query.set('q',params.get('q'))
  return query
}

// Only recognised public filters may move from a legacy fragment into a query.
function currentRoute() {
  let path = location.pathname.replace(/\/+$/,'') || '/'
  let query = new URLSearchParams(location.search)
  if (location.hash) {
    const fragment = location.hash.slice(1)
    const name = fragment.split('?',1)[0]
    const old = new URLSearchParams(fragment.slice(name.length+1))
    path = Object.hasOwn(pages,name) ? pages[name] : '/'
    query = new URLSearchParams()
    for (const key of Object.hasOwn(legacyFilters,name) ? legacyFilters[name] : []) {
      if (old.has(key)) query.set(key,old.get(key))
    }
  }
  if (path === '/index.html') path = '/'
  if (path === '/stats') path = pages.Statistics
  if (path === '/catalog') {
    path = pages.Explore
    query = catalogQuery(query)
  }
  let record
  if (path.startsWith('/dataset/')) {
    record = data.find(d => encodeURIComponent(d.id) === path.slice(9))
    if (!record) path = pages.Explore
  }
  const panel = panelFor.get(path)
  const name = record ? 'Explore' : panel ? 'Statistics' : pageFor.get(path)
  const canonical = name ? withQuery(path,query) : '/'
  if (location.pathname + location.search + location.hash !== canonical) {
    history.replaceState(null,'',canonical)
  }
  if (record) query = new URLSearchParams({source:record.source,record:record.id})
  if (panel === 'CPTAC') {
    const code = pOrder.find(code => query.get('study') === 'PDC000'+code) || '270'
    if (assay !== code) {
      assay = code
      pPage = pMin = 0
      pq = selection = 'EGFR'
    }
  }
  document.title = (panel && panel !== 'Coverage' ? panel : name === 'Atlas' ? 'The open oncology data atlas' : name || 'Atlas') + ' · OncoMap'
  return {name:name || 'Atlas',panel,query}
}

function watchNavigation() {
  // Keep standard open-in-new-tab, download, and external link behaviour.
  document.addEventListener('click', event => {
    if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return
    const link = event.target.closest('a[href]')
    if (!link || link.target || link.hasAttribute('download') || link.origin !== location.origin) return
    if (!pageFor.has(link.pathname) && !panelFor.has(link.pathname)) return
    event.preventDefault()
    navigate(link.pathname + link.search)
  })
  window.addEventListener('popstate',render)
  window.addEventListener('hashchange',() => { if (location.hash) render() })
}
const logo = document.getElementById('brand-logo').innerHTML;
const $=id=>document.getElementById(id),esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const paths={info:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 11v6m0-10v.4',normal:'M3 4h18v6H3zM3 14h18v6H3z',compact:'M3 4h18M3 9h18M3 14h18M3 19h18',search:'M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0M16 16l6 6',save:'M5 3h14v18l-7-5-7 5z',close:'M5 5l14 14M19 5 5 19',down:'M6 9l6 6 6-6',download:'M12 3v12m-5-5 5 5 5-5M3 15v6h18v-6',open:'M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0',person:'M16 7a4 4 0 1 0-8 0 4 4 0 1 0 8 0M4 21v-2a8 6 0 0 1 16 0v2',grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z'}
const icon=n=>'<svg viewBox="0 0 24 24" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" fill="none" stroke-width="1.8" aria-hidden="true"><path d="'+paths[n]+'"/></svg>'
const types=['Genomics','Transcriptomics','Proteomics','Spatial omics','Imaging','Clinical trials'],colors=['#245bff','#7351db','#008e99','#c33880','#4568a9','#167b70']

function wave(){try{drawWave()}catch(e){console.warn(e)}}
function drawWave(){
const c=$('wave');if(!c)return;const g=c.getContext('2d');if(!g)return;const W=c.clientWidth,H=c.clientHeight,d=Math.min(devicePixelRatio,2);c.width=W*d;c.height=H*d;g.scale(d,d);const v=W/1500,mid=H/2
g.save();g.translate(0,mid);g.scale(Math.max(v,.59),Math.max(v,.85))
for(let m=0;m<2;m++){
g.save();if(m){g.translate(-75,15);g.scale(-.87,-1);g.translate(-1500,0)}else g.translate(W/Math.max(v,.59)-1400,0)
for(let j=0;j<36;j++){
let a=j/35;g.strokeStyle='rgba('+Math.round(44+104*a)+','+Math.round(93+96*a)+',255,'+(m?.55:.76)+')';g.lineWidth=1.55
g.beginPath();for(let i=0;i<=440;i++){
let t=i*Math.PI/220,r=1+.20*Math.cos(3*t+.88*a)+.13*Math.sin(2*t+1.7*a)+.04*Math.sin(5*t)
let X=1420+55*a+(124+300*a)*r*Math.cos(t),Y=65-130*a+(90+251*a)*r*Math.sin(t)-.46*(X-1420)
g.lineTo(X,Y)}g.closePath();g.stroke()
}g.restore()}g.restore()
let grad=g.createLinearGradient(0,0,W,0),b=W<850?.13:.23
for(let [x,a] of [[0,.02],[b*.32,.08],[b,1],[1-b,1],[1-b*.32,.08],[1,.02]])grad.addColorStop(x,'rgba(6,22,65,'+a+')')
g.fillStyle=grad;g.fillRect(0,0,W,H)}
window.addEventListener('resize',wave)
const spatialRecords = data.filter(record => record.source === 'OncoMap');
const spatialCount = spatialRecords.length;
const verifiedRecords = spatialRecords.filter(record => record.curation_status === 'verified');
const latestVerification = verifiedRecords.map(record => record.last_verified).sort().at(-1);
const externalCount = data.length - spatialCount;
let timer,results=[],page=0,f={},view='Atlas',sort='Featured first'
function toast(t){$('toast').textContent=t;clearTimeout(timer);timer=setTimeout(()=>$('toast').textContent='',2500)}
function show(title,content){let m=$('modal');m.innerHTML='<div class=row><strong>'+title+'</strong><button aria-label="Close" class=push data-click="closeBox">'+icon('close')+'</button></div>'+content;if(!m.open)m.showModal();m.scrollTop=0}
function closeBox(){const box=$('modal');if(box.open && box.close)box.close();else box.removeAttribute('open');box.replaceChildren()}
const link=(url,name)=>'<a class="btn primary" href="'+esc(url)+'" target="_blank" rel="noopener">'+name+'</a>'
function search(e){e.preventDefault();go('Explore',{...(view==='Explore'?f:{}),q:e.target.elements.term.value.trim()})}
const logoBtn='<button class=logo aria-label="OncoMap home" data-click="navigate" data-arg="Atlas">'+logo+'</button>'
function topbar(){
$('header').innerHTML=logoBtn+'<nav>'+['Atlas','Explore','Statistics','Reference','About'].map(pageLink).join('')+
  '</nav><a class="link push" href="/contact" data-arg="Contact">Contact</a>'
$('foot').innerHTML=logoBtn+`<span class=muted>${verifiedRecords.length} of ${spatialCount} datasets verified · Latest verification ${esc(latestVerification)} · ${externalCount} external links</span><button class=push data-click="navigate" data-arg="About">Data sources</button><a href="/contact">Contact</a>`}
let compact=false
function setDensity(i){compact=!!i;rows()}
window.addEventListener('keydown',e=>{if(e.key!=='/'||e.ctrlKey||e.metaKey||e.altKey||$('modal').open||/INPUT|SELECT|TEXTAREA/.test(e.target.tagName))return;let input=document.querySelector('.search input');if(input){e.preventDefault();input.focus()}})
function render(){

cycle++
const {name,panel,query:q} = currentRoute()
view = name
if (panel) mode = panel
if(!['Atlas','Explore','About'].includes(view)) AtlasRoutes.unmount()
f=Object.fromEntries(new URLSearchParams(q));page=0;sort='Featured first';$('main').className=view==='Atlas'?'home':'';topbar();closeBox();scrollTo(0,0)
if(view==='Assays')return assayCuration();
if(view==='Cohorts')return cohorts();
if(view==='Statistics')return statistics();if(view==='Reference')return reference();
if(view==='Atlas'){results=data.slice(0,5);return rows()}

if(view==='Explore'){
    refresh()
    const index = f.record ? results.findIndex(d => d.id === f.record) : -1
    if(index>=0) {
        const detailURL = location.href
        detail(index)
        $('modal').addEventListener('close', () => {
            if (detailURL !== location.href) return
            delete f.record
            history.replaceState(null,'',withQuery(pages.Explore,f))
        }, {once:true})
    }
    return
}
if(view==='About') return about()
$('main').innerHTML=`<h1>Contact</h1><section class="panel pad"><h2>Get in touch with OncoMap</h2>
<p>For dataset corrections, missing studies or research enquiries, email <a class="link" href="mailto:contact@oncomap.org">contact@oncomap.org</a>.</p>
<p>For a correction, include the accession and a link to the source or publication. Please leave out personal and patient information.</p></section>`
}

const filters={type:'Data type',cancer_type_name:'Cancer type',source:'Source',access:'Access',status:'Curation',method:'Method'}
const values=k=>k==='type'?types:[...new Set(data.map(d=>d[k]))].sort()
function matches(d,query){
if(query.type&&!d.group.includes(types.indexOf(query.type)))return false
if(!Object.keys(filters).every(k=>k==='type'||!query[k]||d[k]===query[k]))return false
if(!query.q)return true;let txt=d.searchCache??=[d.title,d.source,d.accession,d.cancer_type,d.cancer_type_name,d.tissue_label,d.method,d.group.map(i=>types[i]).join(' '),d.paper_title,d.kind,d.notes,d.access].join(' ').toLowerCase()
let terms=(query.q||'').toLowerCase().split(/\s+/).filter(x=>!['the','for','in','of','and','cancer','cancers','data','datasets','studies'].includes(x))
return terms.every(t=>types.some(v=>v.toLowerCase()===t)?d.group.includes(types.findIndex(v=>v.toLowerCase()===t)):txt.includes(t)||({'brain':'glioblastoma','kidney':'renal','liver':'hepatocellular','pancreas':'pancreatic','rna':'transcriptomics','dna':'genomics','trial':'clinical trials','colon':'colorectal','breast':'brca'}[t]&&txt.includes({'brain':'glioblastoma','kidney':'renal','liver':'hepatocellular','pancreas':'pancreatic','rna':'transcriptomics','dna':'genomics','trial':'clinical trials','colon':'colorectal','breast':'brca'}[t])))}
function sortResults(){
if(sort!=='Featured first')results.sort((a,b)=>sort==='Title A–Z'?a.title.localeCompare(b.title):sort==='Most samples'?Number(b.n_samples||0)-Number(a.n_samples||0):a.source.localeCompare(b.source))
}
function refresh(){
results=data.filter(d=>matches(d,f))
sortResults()
page=Math.max(0,Math.min(page,Math.ceil(results.length/10)-1));rows()}
const chip=d=>`<span class="tag ${d.access==='Open'?'open':''}">${d.access==='Open'?icon('open'):''}${esc(d.access)}</span>`
const typeCounts=types.map((_,i)=>data.filter(d=>d.group.includes(i)).length)
const filterOptions=Object.entries(filters).map(([key,label])=>({key,label,options:values(key)}))
function rows(){
    const search={query:f.q||'',placeholder:innerWidth<730?'Search the atlas':'Search by cancer type, study, data type or accession…',searchPath:paths.search}
    const props={records:results.slice(page*10,page*10+10),total:results.length,page,compact,sort,paths,types,
        select(key,value){
            if(key==='sort'){sort=value;page=0;refresh()}
            else go('Explore',{...f,[key]:value})
        }}
    if(view==='Atlas')return AtlasRoutes.mountAtlas($('main'),{...props,search,banner:$('banner'),wave,counts:typeCounts,colors})
    AtlasRoutes.mountExplore($('main'),location.pathname+location.search,{...props,
        search:{...search,onQuery(term){f.q=term;page=0;refresh()}},
        filters:filterOptions.map(option=>({...option,value:f[option.key]||''}))})
}
const assayData = block('assaylinks')

function assayCuration() {
  const mode = f.mode || 'release'
  const query = (f.q || '').trim().toLowerCase()
  const all = assayData.datasets
  const filtered = all.filter(row =>
    (mode !== 'review' || row.status === 'review') &&
    (mode !== 'cptac' || row.pdc_review) &&
    (mode !== 'release' || row.release_outputs.length || row.inventory_note) &&
    (!f.method || row.method === f.method) &&
    (!query || [row.dataset_id, row.source_cohort, row.accession, row.layer, row.protocol,
                ...(row.pdc_review?.accessions || []), ...row.study_tcga_projects, ...row.review_reasons].join(' ').toLowerCase().includes(query)))
  const pages = Math.ceil(filtered.length / 25)
  const current = Math.max(0, Math.min(pages - 1, parseInt(f.p, 10) || 0))
  const options = Object.keys(assayData.summary.methods).map(method =>
    '<option '+(method === f.method ? 'selected' : '')+'>'+esc(method)+'</option>').join('')
  const rows = filtered.slice(current * 25, current * 25 + 25).map(row => {
    const outputs = row.release_outputs.map(o => esc(o.kind)+' · '+o.rows.toLocaleString('en-GB')+' rows')
    const projects = row.study_tcga_projects.map(projectLink)
    const pairs = assayData.pdc_roster_comparisons.filter(pair => pair.accessions.includes(row.dataset_id))
    return '<article class="line"><h3>'+esc(row.profile_name || row.layer)+' · '+esc(row.dataset_id)+'</h3>'+
      '<p>'+esc([row.layer, row.method, row.protocol].filter(Boolean).join(' · '))+'</p>'+
      '<p>Source cohort · <a class="link" target="_blank" rel="noopener" href="'+esc(row.study_url)+'">'+esc(row.source_cohort)+'</a> · '+esc(row.accession)+'</p>'+
      (projects.length ? '<p>TCGA study contributors · '+projects.join(', ')+'</p>' : '')+
      '<p>'+ (outputs.join(' · ') || esc(row.inventory_note || 'Source profile only'))+'</p>'+
      pdcEvidence(row.pdc_review)+
      pairs.map(pair => '<p>Roster overlap with '+esc(pair.accessions.find(acc => acc !== row.dataset_id))+
        ' · '+pair.shared_cases+' shared cases and '+pair.shared_aliquots+' shared aliquots. '+
        pair.accessions.map((acc,i) => esc(acc)+' has '+pair.case_counts[i]+' cases and '+pair.aliquot_counts[i]+' aliquots').join('. ')+'.</p>').join('')+
      (row.review_reasons.length ? '<strong>Needs review</strong><ul>'+row.review_reasons.map(reason => '<li>'+esc(reason)+'</li>').join('')+'</ul>' : '')+
      '<a class="link" target="_blank" rel="noopener" href="'+esc(row.evidence_url)+'">Source evidence ↗</a></article>'
  })
  $('main').innerHTML = '<h1>Assay cohorts</h1><p>Each dataset links to its source study. Participant overlap is shown where PDC case and aliquot manifests were compared.</p>'+
    '<p><a class="link" target="_blank" rel="noopener" href="'+esc(assayData.portal_source)+'">Frozen cBioPortal metadata ↗</a></p>'+
    '<div class="wrap statnav"><a class="btn" href="/assays">Release assays</a><a class="btn" href="/assays?mode=all">All datasets ('+all.length+')</a>'+
    '<a class="btn" href="/assays?mode=cptac">CPTAC accession review</a><a class="btn" href="/assays?mode=review">Needs review ('+assayData.summary.review+')</a></div>'+
    '<form id="assay-filter" class="wrap stfilters"><label>Search cohorts or datasets<input type="search" name="term" value="'+esc(f.q)+'"></label>'+
    '<label>Assay method<select name="method"><option value="">All methods</option>'+options+'</select></label><button class="btn">Apply</button></form>'+
    '<section class="panel pad stack"><h2>'+({review:'Needs review',all:'All datasets',release:'Release assays',cptac:'CPTAC accession review'}[mode] || 'Datasets')+
    ' · '+filtered.length+' datasets</h2>'+ (rows.join('') || '<p>No datasets match these filters.</p>')+'</section>'+
    (pages > 1 ? '<div class="wrap pages"><small>Page '+(current+1)+' of '+pages+'</small><div class="row"><button id="assay-prev" class="btn" '+(!current?'disabled':'')+'>Previous</button>'+
      '<button id="assay-next" class="btn" '+(current+1===pages?'disabled':'')+'>Next</button></div></div>' : '')
  $('assay-filter').addEventListener('submit', event => {
    event.preventDefault()
    const fields = event.currentTarget.elements
    go('Assays', {mode, q:fields.term.value.trim(), method:fields.method.value})
  })
  if (pages > 1) {
    $('assay-prev').addEventListener('click', () => go('Assays', {...f, p:current-1}))
    $('assay-next').addEventListener('click', () => go('Assays', {...f, p:current+1}))
  }
}

function pdcEvidence(review) {
  if (!review) return ''
  const registry = assayData.pdc_profile_provenance.studies
  const sources = review.accessions.map(acc => link('https://pdc.cancer.gov/pdc/study/'+acc,esc(acc)))
  const counts = Object.entries(review.comparison).map(([acc,c]) =>
    '<a class="link" target="_blank" rel="noopener" href="'+esc(registry[acc].roster_url)+'">'+esc(acc)+'</a> · '+
    c.matched+' of '+review.portal_columns+' columns')
  const check = review.matrix_spot_check
  return '<p>Supported PDC accessions · '+sources.join(' ')+'</p><p>Manifest matches · '+counts.join(' / ')+'</p>'+
    review.notes.map(note => '<p>'+esc(note)+'</p>').join('')+
    (review.specimen_trace ? ovarianSpecimenTrace(review.specimen_trace) : '')+
    (check ? '<p>'+check.nonmissing_values_equal.toLocaleString('en-GB')+' source values matched across '+check.overlapping_features_checked+' features in the matrix spot check.</p>' : '')+
    '<p>'+link(review.source_manifest,'Source manifest or import notes')+' '+link(review.roster_url,'Imported roster')+'</p>'
}

function ovarianSpecimenTrace(profile) {
  const trace = assayData.pdc_profile_provenance.ovarian_firehose_trace
  const zscores = profile === 'z_scores'
  const headings = zscores ? ['Verified z-scores','Missing z-scores'] :
    ['Two-center mean','JHU only available','PNNL only available','One-center match with both available','Other first-pass exceptions']
  const rows = trace.specimens.map(row => {
    const n = row.counts
    const values = zscores ? [row.z_verified,row.z_missing] :
      [n.two_center_mean,n.jhu_only,n.pnnl_only,
       (n.jhu_value_only_with_both_present || 0)+(n.pnnl_value_only_with_both_present || 0),
       (n.no_named_center_value || 0)+(n.unreproduced || 0)]
    return '<tr><th>'+esc(row.specimen)+'</th>'+values.map(x => '<td>'+(x || 0).toLocaleString('en-GB')+'</td>').join('')+'</tr>'
  })
  const archive = trace.archive_review
  const decisions = Object.keys(archive.counts)
  const archiveTable = '<details><summary>Archive review of 2,722 exceptions</summary><div class="tabbox"><table><thead><tr><th>Specimen</th>'+
    decisions.map(key => '<th>'+esc(key)+'</th>').join('')+'</tr></thead><tbody>'+
    Object.entries(archive.specimens).map(([s, counts]) => '<tr><th>'+esc(s)+'</th>'+
      decisions.map(key => '<td>'+(counts[key] || 0)+'</td>').join('')+'</tr>').join('')+
    '</tbody><tfoot><tr><th>Total</th>'+decisions.map(key => '<td>'+archive.counts[key].toLocaleString('en-GB')+'</td>').join('')+
    '</tr></tfoot></table></div><p>'+link(archive.evidence.import.recipe.url,'Ovarian import recipe')+' '+
    link(archive.evidence.import.code.url,'Averaging and phosphosite annotation code')+'</p></details>'
  const scanRows = archive.spectra.map(r => {
    const url = 'https://proteomecentral.proteomexchange.org/usi/?usi='+encodeURIComponent(r.spectrum_usi)
    return '<tr><th>'+esc(r.specimen)+'</th><td>'+esc(r.firehose_feature)+'</td><td>'+link(url,esc(r.scan))+
      '</td><td>'+esc(r.phosphors_percent)+'%</td><td>'+r.localized_reference_sites.split('|').map(esc).join('<br>')+
      '</td><td>'+esc(r.decision)+(r.firehose_feature === '#row-8906' ? '<br>'+esc(r.reason) : '')+(r.protein_context ? '<br>'+esc(r.protein_context)+' Same raw fraction: '+
        esc(r.same_fraction_genes.split('|').filter(Boolean).join(', ') || 'no specific marker')+'.' : '')+'</td></tr>'
  })
  const scanTable = zscores ? '' : '<details><summary>PNNL spectra for 19 phosphosite values</summary><div class="tabbox"><table>'+
    '<thead><tr><th>Specimen</th><th>Firehose row</th><th>Scan</th><th>PhosphoRS</th><th>RefSeq positions</th><th>Finding</th></tr></thead>'+
    '<tbody>'+scanRows.join('')+'</tbody></table></div></details>'
  const usp36Table = zscores ? '' : '<details><summary>USP36 S713 scan aggregates</summary><div class="tabbox"><table>'+
    '<thead><tr><th>Specimen</th><th>Firehose</th><th>PDC</th><th>Contributing scans</th></tr></thead><tbody>'+
    archive.usp36.map(r => '<tr><th>'+esc(r.specimen)+'</th><td>'+esc(r.firehose_value)+'</td><td>'+
      esc(r.pdc_value)+'</td><td>'+esc(r.reason)+'</td></tr>').join('')+'</tbody></table></div></details>'
  return usp36Table+scanTable+archiveTable+'<details><summary>First-pass value trace for 32 shared specimens (local case labels)</summary><div class="tabbox"><table><thead><tr><th>Specimen</th>'+
    headings.map(x => '<th>'+x+'</th>').join('')+'</tr></thead><tbody>'+rows.join('')+'</tbody></table></div></details>'
}

const cohortData = block('cohorts')
const cohortByRecord = new Map(cohortData.records.map(row => [row.record_id, row]))
const cohortProjects = cohortData.records.filter(row => row.status === 'anchor')
const cohortReview = cohortData.records.filter(row => row.status === 'review')
const manifestRows = cohortData.records.filter(row => row.manifest_review)

function projectLink(project) {
  return `<a class="link" href="/cohorts?project=${encodeURIComponent(project)}">${esc(project)}</a>`
}

function cohortDetail(record) {
  const row = cohortByRecord.get(record.id)
  if (!row) return ''
  if (row.manifest_review) {
    const label = row.status === 'review' ? 'TCGA contributions · open question' : 'TCGA project evidence'
    return `<h3>${label}</h3><p>${esc(row.reason)}</p>
      <a class="link" href="/cohorts?manifests=1&amp;record=${encodeURIComponent(row.record_id)}">See manifest evidence</a>`
  }
  if (row.status === 'review') {
    return `<h3>TCGA parent project · needs review</h3><p>${esc(row.reason)}</p>
      <a class="link" href="/cohorts?review=1&amp;record=${encodeURIComponent(row.record_id)}">See review evidence</a>`
  }
  return `<h3>TCGA parent project</h3><p>${projectLink(row.parent_project)} · ${esc(row.reason)}</p>`
}

function manifestEvidence(evidence) {
  if (!evidence) return ''
  const sourceLink = (url, label) => `<a class="link" href="${esc(url)}" target="_blank" rel="noopener">${esc(label)} ↗</a>`
  const counts = Object.entries(evidence.project_counts).map(([key, n]) => projectLink(key)+' ('+n+')')
  const links = [sourceLink(evidence.manifest_url, 'Sample manifest'), sourceLink(evidence.portal_url, 'Portal roster')]
  if (evidence.donor_sheet_url) links.push(sourceLink(evidence.donor_sheet_url, 'PCAWG donor sheet'))
  if (evidence.patient_manifest_url) links.push(sourceLink(evidence.patient_manifest_url, 'Cohort labels'))
  if (evidence.publication_url) links.push(sourceLink(evidence.publication_url, 'Study publication'))
  const archive = evidence.archive_review
  const labels = {redacted: 'Historical redaction', unresolved: 'Project unresolved', patient_only: 'Patient record only'}
  const archiveDetails = archive ? `<details><summary>Archived release evidence · local case labels · ${archive.cases.length} cases</summary>
    ${archive.cases.map(c => `<p><strong>${esc(c.participant_id)}</strong> · ${labels[c.disposition]}${c.project ? ' · '+esc(c.project) : ''}<br>${esc(c.finding)}</p>`).join('')}
    ${archive.limitation ? '<p>'+esc(archive.limitation)+'</p>' : ''}
    <div class="wrap">${Object.values(archive.sources).map(s => sourceLink(s.url, s.label)).join(' ')}
    ${archive.issue_url ? sourceLink(archive.issue_url, 'Datahub correction') : ''}</div></details>` : ''
  return `<p>Matched participants by GDC project · ${counts.join(', ')}</p>
    <small>Distinct participants · ${evidence.manifest_participants} staged · ${evidence.portal_participants} in portal · ${evidence.common_participants} in both</small>
    <div class="wrap">${links.join(' ')}</div>${archiveDetails}`
}

function cohortEvidence(row) {
  const assay = row.assay
  const rna = assay.rna_profile
  const candidates = row.candidate_projects.map(projectLink).join(' · ')
  return `<article class="line">
    <a class="link" target="_blank" rel="noopener" href="${esc(row.source_url)}">${esc(row.accession)} ↗</a>
    <small>${esc(row.source)}</small><p>${esc(row.title)}</p>
    <p>${esc(assay.method)} · ${esc(assay.modalities.join(' · '))}</p>
    ${assay.project_strategies ? '<p>Reported strategies · '+esc(assay.project_strategies.join(', '))+'</p>' : ''}
    ${rna ? '<p><a class="link" target="_blank" rel="noopener" href="'+esc(rna.source_url)+'">RNA measurement source ↗</a> · '+rna.profiles.toLocaleString('en-GB')+' profiles</p>' : ''}
    <small>${esc(row.reason)}</small>${manifestEvidence(row.manifest_review)}${candidates ? '<p>Candidate projects · '+candidates+'</p>' : ''}
  </article>`
}

function cohorts() {
  const review = f.review === '1'
  const manifests = f.manifests === '1'
  const list = manifests ? manifestRows : cohortReview
  const queue = f.record ? list.filter(row => row.record_id === f.record) : list
  const project = f.project || cohortProjects[0]?.parent_project
  const members = cohortData.records.filter(row => row.supported_projects.includes(project))
  const choices = cohortProjects.map(row => {
    const key = row.parent_project
    return `<option value="${esc(key)}" ${key === project ? 'selected' : ''}>${esc(key)}</option>`
  }).join('')
  const panel = review || manifests
    ? `<div class="wrap"><h2 class="grow">${manifests ? 'Manifest decisions' : 'Needs review'} (${queue.length})</h2>
        ${f.record ? '<a class="link" href="/cohorts?manifests=1">All manifest decisions</a>' : ''}
        <button class="btn" data-click="cohortExport" data-arg="${manifests ? 'manifests' : 'review'}">Export ${manifests ? 'decisions' : 'full queue'}</button></div>
        ${queue.map(cohortEvidence).join('') || '<p>No matching review items.</p>'}`
    : `<div class="wrap stfilters"><label>Parent project<select data-change="project">${choices}</select></label></div>
        <h2>${esc(project || 'TCGA')} · ${members.length} source records</h2>
        ${members.map(cohortEvidence).join('') || '<p>No linked records for this project.</p>'}`
  $('main').innerHTML = `<h1>TCGA cohorts</h1><p>Explore GDC projects, IDC collections and cBioPortal study releases. A project link identifies shared study lineage. Participant overlap and assay compatibility remain unverified.</p>
    <div class="wrap statnav"><a class="btn" href="/assays">Assay cohorts</a><a class="btn" href="/cohorts">Linked projects (${cohortProjects.length})</a>
    <a class="btn" href="/cohorts?manifests=1">Manifest decisions (${manifestRows.length})</a>
    <a class="btn" href="/cohorts?review=1">Open questions (${cohortReview.length})</a></div>
    <section class="panel pad stack">${panel}</section>`
}

function detail(i){
let d=results[i],fields={'Cancer type':d.cancer_type_name,'Source':d.source,'Data type':d.group.map(j=>types[j]).join(' · '),'Method':d.method,'Samples':d.n_samples,'Patients':d.n_patients,'Tissue':d.tissue_label,'Curation':d.status,'Last verified':d.last_verified,'Reusability score':d.reusability_score!=null?d.reusability_score+'%':''}
show(esc(d.kind),`<h2>${esc(d.title)}</h2><div class=wrap>${chip(d)}<small>${esc(d.accession)}</small></div><div class=details>${Object.entries(fields).filter(([k,v])=>v).map(([k,v])=>'<div><small>'+k+'</small>'+esc(v)+'</div>').join('')}</div><button class=link data-click="recordStats" data-arg="${i}">View coverage for this cancer type</button><br>${pOrder.some(k=>d.accession==='PDC000'+k)?'<button class=btn data-click="assay" data-arg="'+d.accession.slice(-3)+'">Open CPTAC statistics</button>':''}${d.accession==='GSE176078'?'<button class=btn data-click="module">Single cell</button>':d.accession==='Keren-TNBC'?'<button class=btn data-click="module">Spatial proteins</button>':''}${cohortDetail(d)}<h3>Access and reuse</h3><p>${esc(d.notes||'Confirm access and reuse terms with the source repository.')}${d.source==='ClinicalTrials.gov'?' · ClinicalTrials.gov processed 18 Dec 2026. Title and ID retained. Phase reformatted and condition grouped by keyword.':''}</p>${d.paper_title?'<p>'+esc(d.paper_title)+'</p>':''}<div class=wrap>${sources(d)}${d.paper_doi?link('https://doi.org/'+d.paper_doi,'Publication'):''}</div><div class=line><button class=link data-click="relatedRecords" data-arg="${i}">Browse records for this cancer type</button></div>`)}
function exportDialog(){show('Export metadata',`<p>Download all ${results.length} matching records, including source links and access notes. Study files remain with their repositories.</p><div class=wrap><button class=btn data-click="download" data-arg="csv">Download CSV</button><button class="btn primary" data-click="download" data-arg="json">Download JSON</button></div>`)}
const entry=d=>({id:d.id,title:d.title,accession:d.accession,cancer:d.cancer_type_name,data_types:d.group.map(i=>types[i]).join(', '),source:d.source,access:d.access,curation:d.status,method:d.method,samples:d.n_samples||'',url:d.url,notes:d.notes,provenance:d.source==='OncoMap'?'OncoMap v0.1.0 CC BY 4.0':d.source==='ClinicalTrials.gov'?'ClinicalTrials.gov processed 2026-12-18. Title and ID retained. Phase reformatted and condition grouped by keyword.':'External source link · snapshot 2026-12-20'})
function download(ext){
let a=document.createElement('a'),list=results.map(entry),keys=Object.keys(list[0]),csv=v=>'"'+String(v??'').replace(/^[=+@-]/,"'$&").replaceAll('"','""')+'"'
a.download='OncoMap-'+list.length+'.'+ext;a.href=URL.createObjectURL(new Blob([ext==='json'?JSON.stringify(list,null,2):[keys.join(','),...list.map(x=>keys.map(k=>csv(x[k])).join(','))].join('\r\n')],{type:ext==='json'?'application/json':'text/csv;charset=utf-8'}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000);closeBox()}
function about(){
    const counts = new Map()
    for (const record of data) counts.set(record.source, (counts.get(record.source) || 0) + 1)
    const sources = Array.from(counts.keys()).sort().map(source => [source, counts.get(source)])
    AtlasRoutes.mountAbout($('main'), {spatialCount, externalCount, sources})
}
const sum=x=>x.reduce((a,b)=>a+b,0),avg=x=>sum(x)/x.length,sd=x=>Math.sqrt(sum(x.map(y=>(y-avgCached(x))**2))/(x.length-1))
const means=new WeakMap()
function avgCached(x){if(!means.has(x))means.set(x,avg(x));return means.get(x)}
const fmtNum=(v,n=2)=>Number.isFinite(v)?v.toFixed(n):'—'
function quant(x,p){if(!x.length)return NaN;let v=[...x].sort((a,b)=>a-b),i=(v.length-1)*p,j=Math.floor(i);return v[j]+(v[Math.ceil(i)]-v[j])*(i-j)}
function rank(x,v){return x.length?100*(x.filter(n=>n<v).length+.5*x.filter(n=>n===v).length)/x.length:NaN}
function cor(x,y){if(x.length<3||sd(x)===0||sd(y)===0)return NaN;return sum(x.map((t,i)=>(t-avgCached(x))*(y[i]-avgCached(y))))/((x.length-1)*sd(x)*sd(y))}
const card=(name,value,caption)=>`<div><small>${name}</small><b>${value}</b><small>${caption}</small></div>`
const opt=(arr,v)=>arr.map(a=>`<option ${a===v?'selected':''}>${esc(a)}</option>`).join('')
const featureNames=['EGFR','ERBB2','MET','CDH1','EPCAM','KRT19']
const cancers=['Pancreatic Adenocarcinoma','Invasive Breast Carcinoma','Lung Adenocarcinoma']
let cancer=cancers[0],gene='EGFR',layer='Protein',stage='All stages',mode='Coverage',context='',selectedType='',report,comparison=null,refFeature=0
const demo=[]
for(let j=0;j<3;j++){
let seed=4540+j,r=()=>((seed=seed*16807%2147483647)/2147483647),noise=()=>sum(Array.from({length:6},r))-3
for(let i=0;i<120;i++){
let st=i%4,signal=noise(),batch=Math.floor(r()*2),profile={c:cancers[j],stage:['I','II','III','IV'][st],batch}
for(let [k,v] of featureNames.entries()){
let z=6+.5*k+.35*st+.19*batch+.6*Math.sin(2*j+k)+noise()+signal*Math.cos(k)
profile[v]={Protein:z,RNA:.52*z+noise()+1.4,Copy:Math.round(2+noise()+.22*(z-7)),Variant:r()<.14+.03*k?1:0}}
demo.push(profile)}}
function statsFile(name,obj){let a=document.createElement('a');a.href=URL.createObjectURL(new Blob([typeof obj==='string'?obj:JSON.stringify(obj,null,2)],{type:typeof obj==='string'?'text/csv':'application/json'}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1800)}
function viewStats(i=-1,scope=false){
mode='Coverage';selectedType=scope?f.type||'':'';context=i>=0?results[i].cancer_type_name:scope?f.cancer_type_name||'':''
go('Statistics')}
// Numeric geometry stays in SVG user space, including exact fractional widths.
function bar(percent, fill, className) {
    return `<svg class="${className}" aria-hidden="true"><rect width="${percent}%" height="100%" rx="3" fill="${fill}"/></svg>`
}
function swatch(fill, opacity=1) {
    return `<svg class="swatch" aria-hidden="true"><rect width="100%" height="100%" fill="${fill}" fill-opacity="${opacity}"/></svg>`
}
function rail(label,n,max,after,col='#245bff',action=''){
return `<button class="rail" ${action || 'disabled'}><span>${esc(label)}</span><i>${bar(max ? 100*n/max : 0, col, 'railBar')}</i><strong>${after}</strong></button>`}
function histogram(a,b=[],axis='Log₂ intensity',marker=null){
let all=a.concat(b),lo=Math.floor(Math.min(...all)),hi=Math.max(lo+1,Math.ceil(Math.max(...all))),N=20
let bins=x=>{let q=Array(N).fill(0);for(let v of x)q[Math.min(N-1,Math.floor((v-lo)*N/(hi-lo)))]++;return q.map(v=>v/x.length*100)}
let h=bins(a),k=b.length?bins(b):[],top=Math.max(5,Math.ceil(Math.max(...h,...k)/5)*5)
let s='<svg class="chart" viewBox="0 0 540 228" role="img" aria-label="Relative frequency histogram">'
for(let i=0;i<=4;i++){let y=178-i*39;s+='<path d="M42 '+y+'H528" stroke="#dfe7f3"/><text x="35" y="'+(y+4)+'" text-anchor="end">'+Number((top*i/4).toFixed(2))+'%</text>'}
for(let i=0;i<N;i++){
for(let [j,x] of [h,k].entries()){if(!x.length)continue;let ht=x[i]*156/top;s+=`<rect x="${44+24*i+j*10}" y="${178-ht}" width="${k.length?10:20}" height="${ht}" fill="${j?'#0a998b':'#416aff'}" rx="2"><title>${fmtNum(lo+i*(hi-lo)/N)} to ${fmtNum(lo+(i+1)*(hi-lo)/N)} · ${fmtNum(x[i],1)}%</title></rect>`}}
for(let i=0;i<5;i++)s+=`<text x="${44+120*i}" y="198" text-anchor="middle">${Number((lo+(hi-lo)*i/4).toFixed(2))}</text>`
if(Number.isFinite(marker)){let x=44+(marker-lo)/(hi-lo)*480;s+=`<path stroke="#bb407c" stroke-width="2" stroke-dasharray="4 3" d="M${x} 16 V178"/>`}
return s+'<text x="280" y="222" text-anchor="middle">'+esc(axis)+'</text></svg>'}
const storedRNA = block('histograms')
let rc='paad',rg='EGFR'
const rn={paad:'Pancreatic adenocarcinoma',brca:'Breast invasive carcinoma',luad:'Lung adenocarcinoma'}
function realRNA(){
let z=storedRNA[rc][rg],max=Math.max(...z.bins),url='https://www.cbioportal.org/study/summary?id='+rc+'_tcga_pan_can_atlas_2018'
report={source:'TCGA PanCancer Atlas via cBioPortal',url,extracted:'2026-12-20',unit:'log2(batch-normalised RSEM + 1)',bin_rule:'Bin i covers [i,i+1)',gene:rg,cohort:rn[rc],...z}
return `<div class="wrap stfilters"><label>TCGA study<select data-change="rc">${Object.keys(rn).map(c=>'<option value="'+c+'" '+(rc===c?'selected':'')+'>'+rn[c]+'</option>').join('')}</select></label><label>Gene<select data-change="rg">${opt(Object.keys(storedRNA[rc]),rg)}</select></label>${link(url,'Open cBioPortal study')}</div>
<div class="metrics panel">${card('Primary tumour samples',z.n,'TCGA · '+rc.toUpperCase())}${card('Median',fmtNum(z.median),'log₂ (RSEM + 1)')}${card('Middle 50%',fmtNum(z.q1)+' – '+fmtNum(z.q3),'25th to 75th percentile')}${card('Standard deviation',fmtNum(z.sd),'Sample SD')}</div>
<div class="grid statgrid"><section class="panel pad"><h2>${rg} RNA expression</h2><p>Samples per interval · log₂ (RSEM + 1)</p><svg class=chart viewBox="0 0 550 245" role="img" aria-label="Sample counts by expression interval">${z.bins.map((n,i)=>{let w=514/z.bins.length,x=15+w*i,h=173*n/max;return '<g fill="#245bff"><title>['+i+', '+(i+1)+') · '+n+' samples</title><rect x="'+x+'" y="'+(201-h)+'" width="'+(w-3)+'" height="'+h+'"/><text x="'+(x+w/2-1)+'" y="'+(193-h)+'" text-anchor="middle" font-size="12" fill="#101828">'+(n||'')+'</text><text x="'+x+'" y="220" font-size="12" fill="#536483">'+i+'</text></g>'}).join('')}<path stroke="#b6c7e0" d="M14 202H530"/><text x="530" y="220" font-size="12">${z.bins.length}</text></svg></section><section class="panel pad"><h2>Median by study</h2><p>${rg} · select a study to see its distribution</p>${Object.keys(rn).map(c=>rail('TCGA-'+c.toUpperCase(),storedRNA[c][rg].median,18,fmtNum(storedRNA[c][rg].median),rc===c?'#245BFF':'#899BFF',`data-click="rnaStudy" data-arg="${esc(c)}"`)).join('')}<p>Each study is summarised separately. Case mix and processing can affect differences between studies.</p></section></div>
<p class=note>TCGA PanCancer Atlas via cBioPortal · 20 December 2026 · Illumina HiSeq RNASeqV2, batch-normalised RSEM. One primary tumour sample per participant within each study. Intervals include the lower boundary only. These descriptive values are unsuitable as diagnostic thresholds.</p>` }

function lazy(obj,key,id){
 Object.defineProperty(obj,key,{enumerable:true,configurable:true,get(){
 const result=block(id)
 Object.defineProperty(obj,key,{value:result,enumerable:true})
 return result
 }})
}
const prot={},aud=block('assays'),atlasRNA={},cellSet={}
for(const k of Object.keys(aud))if(k!=='341')lazy(prot,k,k)
for(const k of ['single','markers','sp','info','regions','matched','unmatched'])lazy(cellSet,k,k)
lazy(atlasRNA,'studies','studies')
lazy(atlasRNA,'values','values')

let lookup='EGFR',subgroup='All',phenotype='All cells',marker='EGFR',field='1',spatialBin=0
const labelsP={120:'Breast',121:'Breast',153:'Lung adenocarcinoma',149:'Lung adenocarcinoma',234:'Lung squamous',232:'Lung squamous',125:'Endometrial',127:'Clear cell renal',204:'Glioblastoma',221:'Head and neck',270:'Pancreatic',271:'Pancreatic',341:'Pancreatic'}
const isSite=k=>['121','149','232','271'].includes(k)
const pOrder=['270','271','120','121','153','149','234','232','125','127','204','221','341']
const pLabel=k=>labelsP[k]+' · '+(k==='341'?'DIA coverage':aud[k].experiment_type+(isSite(k)?' phosphosites':' proteome'))
function chooseLookup(v){lookup=v.trim().toUpperCase();statistics()}
const fmt=v=>Number.isFinite(v)?v.toFixed(2):'—'
function searchHeader(title,keys){
 const matches=keys.filter(x=>x.startsWith(lookup)&&x!==lookup).slice(0,6)
 return `<form class="wrap stfilters" data-submit="symbol"><label>${title}<input class="pFind symbolInput" name=symbol value="${esc(lookup)}" placeholder="EGFR" maxlength="60"></label><button class="btn primary">Compare</button>${['EGFR','ERBB2','CDH1','TP53'].map(x=>'<button type=button class=link data-click="lookup">'+x+'</button>').join('')}</form>${matches.length?'<div class="wrap hint">Related '+matches.map(x=>'<button class=link type=button data-click="lookup">'+esc(x)+'</button>').join('')+'</div>':''}`
}
function proteinBench(){
 let keys=[...new Set(pOrder.filter(k=>!isSite(k)&&k!=='341').flatMap(k=>Object.keys(prot[k])))],a=[]
 for(let k of pOrder.filter(k=>!isSite(k)&&k!=='341')){
 let r=Object.hasOwn(prot[k],lookup)?prot[k][lookup]:null
 if(r)a.push({study:aud[k].pdc_study_id,tissue:labelsP[k],assay:aud[k].experiment_type,n:r[9],delta:r[11],q1:r[10],q3:r[12],higher:r[13],tied:r[14],source:'https://proteomic.datacommons.cancer.gov/pdc/study/'+aud[k].pdc_study_id})
 }
 report={feature:lookup,source:'CPTAC / NCI PDC',metric:'Within-case primary tumour minus normal log2 ratio. No pooling.',studies:a}
 return searchHeader('Protein symbol',keys)+`<section class="panel pad"><h2>${esc(lookup)} · paired protein differences</h2><p>Each row uses complete pairs within one study. Select a tissue to inspect the observations behind the summary.</p><div class=pScroll><table class=pTable><tr><th>Study</th><th>Assay</th><th>Pairs</th><th>Median Δ</th><th>Middle 50%</th><th>Higher in tumour</th></tr>${a.map(r=>`<tr><td><button class=link data-click="benchmarkStudy" data-arg="${r.study.slice(-3)}">${r.tissue}</button></td><td>${r.assay}</td><td>${r.n}</td><td>${fmt(r.delta)}</td><td>${r.delta===null?'—':fmt(r.q1)+' to '+fmt(r.q3)}</td><td>${r.higher==null?'—':bar(100*r.higher/r.n, '#4777fb', 'prop')+''+r.higher+' / '+r.n}</td></tr>`).join('')}</table></div>${a.length?'':'<p>No exact match. Check the protein symbol or select a related feature.</p>'}</section><p class=note>Δ is tumour minus normal on the PDC log₂ ratio scale. Ties stay in the denominator. Fewer than 10 pairs suppresses the estimate. Different reference channels, cohorts and processing limit comparisons. No pooled effects or significance tests.</p>`
}
function wideRNA(){
 let results=Object.hasOwn(atlasRNA.values,lookup)?atlasRNA.values[lookup]:[]
 let a=results.map(([id,e,n,q1,median,q3])=>({study:atlasRNA.studies[id].study,code:atlasRNA.studies[id].code,entrez:e,n,q1,median,q3})).sort((x,y)=>y.median-x.median)
 report={symbol:lookup,source:'cBioPortal TCGA PanCancer Atlas 2018',units:'log2(RSEM+1)',profiles:a}
 const max=Math.max(1,...a.map(r=>r.q3))
 return searchHeader('RNA gene symbol',Object.keys(atlasRNA.values))+`<section class="panel pad"><div class=wrap><h2 class=grow>${esc(lookup)} · ${a.length} study profiles</h2><button class=btn data-click="module" data-arg="TCGA RNA">Six-gene histograms</button></div><p>Median and middle 50% · log₂ (RSEM + 1). Bar positions share a scale from 0 to ${fmt(max)}.</p><div class=pScroll><table class=pTable><tr><th>Study</th><th>Specimen</th><th>Entrez</th><th>n</th><th>Distribution</th><th>Median</th><th>Middle 50%</th></tr>${a.map(r=>`<tr><td><a class=link target=_blank rel=noopener href="https://www.cbioportal.org/study/summary?id=${esc(r.study)}">${r.study.split('_')[0].toUpperCase()} ↗</a></td><td>${({'01':'Primary','03':'Blood · AML','06':'Metastatic','02':'Recurrent'})[r.code]||'Code '+esc(r.code)}</td><td>${esc(r.entrez)}</td><td>${r.n}</td><td><svg class="prop rnaRange" aria-hidden="true"><rect x="${r.q1/max*100}%" width="${(r.q3-r.q1)/max*100}%" height="8" rx="4" fill="#4777fb"/><rect x="${r.median/max*100}%" y="-3" width="3" height="14" fill="#061641"/></svg></td><td>${fmt(r.median)}</td><td>${fmt(r.q1)} to ${fmt(r.q3)}</td></tr>`).join('')}</table></div>${!a.length?'<p>No eligible result. Search by the source gene symbol.</p>':''}</section><p class=note>TCGA PanCancer Atlas via cBioPortal. One sample per participant within each study. Entries require 10 finite non-negative measurements. Study-specific profiles have no cross-study correction. Tissue and cell composition can influence the apparent differences.</p>`
}
function cellView(){
 let d=cellSet.single[subgroup]
 report={study:'GSE176078',subgroup,fields:['cell count','sample count','Q1 %','median %','Q3 %'],...d}
 return `<div class="wrap stfilters"><label>Breast cancer subtype<select data-change="subgroup">${opt(Object.keys(cellSet.single),subgroup)}</select></label>${link('https://www.ncbi.nlm.nih.gov/geo/query/acc.cgi?acc=GSE176078','GSE176078 ↗')}</div><div class="panel metrics">${card('Samples',d.samples,'Source sample IDs')}${card('Cells',d.cells.toLocaleString('en-GB'),'Annotated cells')}${card('Cell classes',9,'Major groups')}${card('Subtype',subgroup,'Wu et al.')}</div><section class="panel pad"><h2>Breast tumour microenvironment</h2><p>Each sample contributes equally. A missing cell class within a sample contributes zero.</p><div class=pScroll><table class=pTable><tr><th>Cell class</th><th>Cells</th><th>Median share</th><th>Middle 50%</th></tr>${Object.entries(d.types).sort((a,b)=>b[1][3]-a[1][3]).map(([k,[n,m,l,x,h]])=>`<tr><td>${esc(k)}</td><td>${n.toLocaleString('en-GB')}</td><td>${bar(x, '#4777fb', 'prop')}${fmt(x)}%</td><td>${fmt(l)} – ${fmt(h)}%</td></tr>`).join('')}</table></div></section><p class=note>Wu et al., 2021 · scRNA-seq annotations. These proportions describe captured cells. Sampling and dissociation can affect the apparent composition. Small subgroups are exploratory.</p>`
}
function spatialView(){
 let k=cellSet.markers.indexOf(marker)+1,rows=cellSet.regions[field],vs=rows.map(x=>x[k]).filter(Number.isFinite),lo=Math.min(...vs),hi=Math.max(...vs)
 let a=cellSet.sp[phenotype][marker],reg=rows[spatialBin]
 report={source:'Keren et al. via NIPMAP',marker,phenotype,image:field,summary_n_q1_median_q3:a,tiles:rows.map(x=>({cells:x[0],all_cell_median:x[k]??null}))}
 return `<div class="wrap stfilters"><label>MIBI marker<select data-change="marker">${opt(cellSet.markers,marker)}</select></label><label>Image ID<select data-change="field">${opt(Object.keys(cellSet.regions),field)}</select></label>${link('https://github.com/jhausserlab/NIPMAP','NIPMAP ↗')}</div><div class="grid statgrid"><section class="panel pad"><h2>${esc(marker)} · image ${field}</h2><p>All cells · median marker value by region</p><div class=heat>${rows.map((v,i)=>'<button aria-label="Region '+(i+1)+'" title="Region '+(i+1)+' · '+v[0]+' cells · '+fmt(v[k])+'" data-click="spatialRegion" data-arg="'+i+'" aria-pressed="'+(i===spatialBin)+'">'+swatch(v.length>1?'hsl(225,85%,'+(95-62*(v[k]-lo)/(hi-lo||1))+'%)':'#e2e5eb')+'</button>').join('')}</div><div class=wrap><small>${fmt(lo)}</small><i class=heatLegend></i><small>${fmt(hi)}</small></div><p>Region ${spatialBin+1} · ${reg[0]} cells · median ${fmt(reg[k])}</p><small>Image-specific colour scale. Grey regions have fewer than 10 cells. Coordinates increase rightwards and downwards.</small></section><section class="panel pad"><h2>Across images</h2><p>Reference distribution of image medians</p><label>Cell phenotype<select class=pFind data-change="phenotype">${opt(Object.keys(cellSet.sp),phenotype)}</select></label><div class=pScroll><table class=pTable>${['Images','Lower quartile','Median','Upper quartile'].map((x,i)=>'<tr><td>'+x+'</td><td>'+(i?fmt(a[i]):a[i])+'</td></tr>').join('')}</table></div><p>Each image contributes one median from at least 10 cells of the selected phenotype. The map always shows all cells.</p><small>Triple-negative breast cancer · 40 images · 197,678 cells · 39 markers. Values use the processed source scale. Marker intensities are assay specific.</small></section></div>`
}

let assay='270',selectedP='EGFR',pq='EGFR',pPage=0,pList=[],pMin=0
function switchP(s,q='EGFR'){
 assay=s;pPage=0;pMin=0;pq=q
 selection=q
 openModule('CPTAC')
}
function selectProtein(s,q){
 if(s!=='341'){selectedP=Object.keys(prot[s]).filter(k=>k===q||prot[s][k][0]===q).sort((a,b)=>prot[s][b][9]-prot[s][a][9])[0];if(!selectedP){selectedP=Object.keys(prot[s]).find(k=>prot[s][k][1]>=10);pq=''}}
}
function pResults(){
 let a=prot[assay],term=pq.trim().toUpperCase()
 pList=Object.keys(a).filter(k=>a[k][9]>=pMin&&(k.toUpperCase().includes(term)||a[k][0].toUpperCase().includes(term))).sort((x,y)=>Number(a[y][0]===term)-Number(a[x][0]===term)||a[y][9]-a[x][9]||x.localeCompare(y))
 return `<div class=wrap><strong class=grow>${pList.length.toLocaleString('en-GB')} matches</strong><button class=btn data-click="featurePage" data-arg="-1" ${pPage?'':'disabled'}>Previous</button>${pPage+1} / ${Math.max(1,Math.ceil(pList.length/8))}<button class=btn data-click="featurePage" data-arg="1" ${(pPage+1)*8>=pList.length?'disabled':''}>Next</button></div><div class=pScroll><table class=pTable><thead><tr><th>Feature</th><th>Gene</th><th>Tumour n</th><th>Normal n</th><th>Pairs</th><th>Median Δ</th></tr></thead><tbody>${pList.slice(pPage*8,pPage*8+8).map((k,j)=>{let v=a[k];return '<tr '+(k===selectedP?'class=pSel':'')+'><td><button class=link data-click="proteinFeature" data-arg="'+(pPage*8+j)+'">'+esc(k)+'</button></td><td>'+esc(v[0]||'—')+'</td><td>'+v[1]+'</td><td>'+v[5]+'</td><td>'+v[9]+'</td><td>'+fmtNum(v[11],3)+'</td></tr>'}).join('')}</tbody></table></div>${pList.length?'':'<p>No matching features. Try another identifier or reduce the pair minimum.</p>'}`
}
function pRefresh(){$('pResults').innerHTML=pResults()}
function pView(){
 let m=aud[assay],url='https://proteomic.datacommons.cancer.gov/pdc/study/'+m.pdc_study_id
 report={source:'NCI PDC · CPTAC',retrieved:'2026-12-20',url,study:m,counts_order:['primary tumour','solid tissue normal','matched cases']}
 let intro=`<div class="wrap stfilters"><label>CPTAC study<select data-change="assay">${pOrder.map((s,i)=>'<option value="'+s+'" '+(assay===s?'selected':'')+'>'+pLabel(s)+'</option>').join('')}</select></label>${link(url,m.pdc_study_id+' ↗')}</div>`
 if(assay==='341')return intro+`<div class="metrics panel">${card('Cases',105,'PDC manifest')}${card('Primary tumour',97,'Aliquots')}${card('Normal tissue',81,'Aliquots')}${card('Matched cases',73,'Both tissue types')}</div><section class="panel pad"><h2>DIA specimen coverage</h2><p>93 tumour and 67 normal aliquot identifiers also occur in the TMT manifests. These studies overlap. The PDC matrix queries returned no DIA abundance values. Only manifest counts are shown.</p></section>`
 let r=prot[assay][selectedP],vals=[1,5,9].map((i,j)=>({group:['Primary tumour','Normal tissue','Paired Δ'][j],n:r[i],q1:r[i+1],median:r[i+2],q3:r[i+3]}))
 Object.assign(report,{feature:selectedP,gene:r[0],scale:assay==='121'?'PDC assembly Log Ratio':'PDC log2_ratio',delta:'Within case, primary tumour minus solid tissue normal',quartile_minimum:10,values:vals,positive_pairs:r[13],tied_pairs:r[14]})
 let bound=Math.max(.1,...vals.flatMap(z=>[Math.abs(z.q1),Math.abs(z.q3)]))*1.12,pos=x=>290+x/bound*150
 let chart='<svg class=chart viewBox="0 0 545 193" role="img" aria-label="Median and middle 50 percent"><path d="M290 8V151" stroke="#9daed2" stroke-dasharray="4 4"/>'+vals.map((z,j)=>{let y=32+48*j,col=j===0?'#245bff':j===1?'#899bff':'#10245b';return '<g font-size="13" fill="#142547"><text x="0" y="'+y+'">'+z.group+'</text><text text-anchor="end" x="534" y="'+y+'">'+fmtNum(z.median,3)+'</text>'+(z.median===null?'': '<path d="M'+pos(z.q1)+' '+(y-4)+'H'+pos(z.q3)+'" stroke="'+col+'" stroke-width="8" stroke-linecap="round"/><circle cx="'+pos(z.median)+'" cy="'+(y-4)+'" r="6.5" stroke="white" stroke-width="2" fill="'+col+'"/>')+'</g>'}).join('')+'<path d="M140 154H440" stroke="#bcc8e0"/><g font-size="12" text-anchor="middle" fill="#526482"><text x="140" y="175">−'+fmtNum(bound)+'</text><text x="290" y="175">0</text><text x="440" y="175">'+fmtNum(bound)+'</text></g></svg>'
 return intro+`<div class="wrap" id=pHead><h2 class=grow>${esc(selectedP)} ${isSite(assay)?' · '+esc(r[0]||'Unmapped'):''}</h2><small>${esc(labelsP[assay])} · PDC ${assay==='121'?'assembly log ratio':'log₂ ratio'}</small></div><div class="metrics panel">${card('Tumour',r[1],'of '+m.matrix[0]+' matched columns')}${card('Normal tissue',r[5],'of '+m.matrix[1]+' matched columns')}${card('Complete pairs',r[9],'of '+m.matrix[2]+' matched cases')}${card('Median paired Δ',fmtNum(r[11],3),'Tumour minus normal')}</div>
 <div class="grid statgrid"><section class="panel pad"><h2>Median and middle 50%</h2>${chart}</section><section class="panel pad"><h2>Within-case differences</h2><p>${r[9]<10?'Fewer than 10 complete pairs. Summary withheld.':r[13]+' higher in tumour · '+(r[9]-r[13]-r[14])+' lower · '+r[14]+' tied. The middle 50% of differences range from '+fmtNum(r[10],3)+' to '+fmtNum(r[12],3)+'.'}</p><p>Each difference uses two observed values from the same case. Missing measurements are excluded. Descriptive only.</p></section></div>
 <section class="panel pad"><h2>Browse ${m.features.toLocaleString('en-GB')} ${!isSite(assay)?'protein':'phosphosite'} features</h2><div class="wrap stfilters"><input aria-label="Filter features" class=pFind value="${esc(pq)}" placeholder="Gene or feature ID" data-input="featureSearch"><select aria-label="Minimum complete pairs" data-change="minimumPairs">${[0,10,30,50,67].map(v=>'<option value="'+v+'" '+(v===pMin?'selected':'')+'>'+(v?v+'+ pairs':'All features')+'</option>').join('')}</select><button class=link data-click="resetFeatures">Clear filters</button></div><div id=pResults>${pResults()}</div></section>
 <p class=note>Source · CPTAC / NCI PDC, 20 December 2026. ${m.manifest[2]} cases have both tissue types in the manifest. ${m.matrix[2]} have both after matching. Provisional linkage by unique aliquot submitter ID. Ambiguous and repeated identifiers are excluded. Quartiles require 10 observations per group. ${isSite(assay)?'Phosphosite labels retain RefSeq versions. Gene names come from the assembly file for breast and exact UCSC ncbiRefSeqLink matches elsewhere. Site ratios are unadjusted for protein abundance.':''}</p>`
}

function statistics(){
 if (!prepareAnalysis()) return
$('main').innerHTML=`<div class=wrap><h1 class=grow>Statistics</h1><button class=btn data-click="exportStats">${icon('download')} Export statistics</button></div>
<p>Explore measured distributions by study. Simulated examples are labelled separately.</p>
<div class="wrap statnav">${panelLinks()}</div>
${mode==='Coverage'?coverage():mode==='Protein benchmark'?proteinBench():mode==='Pan-cancer RNA'?wideRNA():mode==='Single cell'?cellView():mode==='Spatial proteins'?spatialView():mode==='CPTAC'?pView():mode==='TCGA RNA'?realRNA():molecules()}`
attachNotice(mode === 'CPTAC' && assay === '341' ? 'DIA specimen coverage' : mode)
}
function coverage(){
let a=data.filter(d=>(!context||context===d.cancer_type_name)&&(!selectedType||d.group.includes(types.indexOf(selectedType)))),n=a.length
let number=k=>a.filter(x=>x[k]!==''&&x[k]!=null&&Number.isFinite(+x[k])).map(x=>+x[k])
let pts=number('n_patients'),smp=number('n_samples'),open=a.filter(d=>d.access==='Open').length
const tally=k=>Object.entries(a.reduce((o,x)=>{o[x[k]]=(o[x[k]]||0)+1;return o},{})).sort((a,b)=>b[1]-a[1])
let sites=tally('source'),access=tally('access'),cats=types.map((v,i)=>a.filter(x=>x.group.includes(i)).length),external=a.filter(x=>x.source!=='OncoMap').length
report={scope:{cancer:context||'All',type:selectedType||'All'},records:n,source_counts:sites,access_counts:access,type_counts:Object.fromEntries(types.map((t,i)=>[t,cats[i]])),patient_counts_reported:pts.length,sample_counts_reported:smp.length,median_reported_patient_count:quant(pts,.5),source:'OncoMap v0.1.0 (15 July 2026), CC BY 4.0 and external links',entries:a.map(x=>({id:x.id,source:x.url,patients:x.n_patients||null,samples:x.n_samples||null}))}
return `<div class="wrap stfilters"><label>Cancer type<select data-change="context"><option value="">All cancer types</option>${opt(values('cancer_type_name'),context)}</select></label><label>Data type<select data-change="selectedType"><option value="">All data types</option>${opt(types,selectedType)}</select></label><button class=link data-click="resetCoverage">Reset</button><button class="btn primary push" data-click="browseCoverage">Browse ${n} records</button></div>
<div class="metrics panel">${card('Records',n,(n-external)+' catalogue · '+external+' links')}${card('Patients reported',pts.length,'of '+n+' records')}${card('Samples reported',smp.length,'of '+n+' records')}${card('Open datasets',open,'Explicit open label')}</div>
<div class="grid statgrid"><section class="panel pad"><h2>Data types</h2><p>One record can appear in several categories.</p>${types.map((t,i)=>rail(t,cats[i],n,cats[i],colors[i],`data-click="coverageType" data-arg="${i}"`)).join('')}</section><section class="panel pad"><h2>Access conditions</h2><p>Summary results do not imply access to participant files.</p>${access.map(([k,v])=>rail(k,v,n,v,'#4367cf')).join('')||'No records'}</section><section class="panel pad"><h2>Patients per record</h2><p>${pts.length?'Median '+fmtNum(quant(pts,.5),1)+' · '+pts.length+' records with counts.':'No patient counts in this selection.'}</p>${pts.length?histogram(pts,[],'Reported patients per record'):''}</section><section class="panel pad"><h2>Sources</h2><p>Counts represent records. Patient cohorts may overlap.</p>${sites.map(([k,v])=>rail(k,v,n,v)).join('')}</section></div>
<p class=note>Based on the embedded OncoMap snapshot and selected source links. Missing fields are excluded from distributions. Only structured counts are used. Select a category to browse it within the chosen cancer type.</p>`}
function scatter(x,y){
let min=Math.min(...x),max=Math.max(...x),lo=Math.min(...y),hi=Math.max(...y)
return `<svg class=chart viewBox="0 0 450 230" role=img aria-label="Paired RNA and protein values"><path d="M44 12V190H425" stroke="#92a2bf" fill="none"/>${x.map((v,i)=>`<circle cx="${52+361*(v-min)/(max-min)}" cy="${182-160*(y[i]-lo)/(hi-lo)}" r="3.6" fill="#245bff" opacity=".65"><title>RNA ${fmtNum(v)} · Protein ${fmtNum(y[i])}</title></circle>`).join('')}<text x="44" y="205">${fmtNum(min,1)}</text><text x="386" y="205">${fmtNum(max,1)}</text><text x="6" y="20">${fmtNum(hi,1)}</text><text x="6" y="187">${fmtNum(lo,1)}</text><text x="215" y="222">RNA</text><text transform="translate(18 126) rotate(-90)">Protein</text></svg>`}
function showCorrelation(button, value) {
    const [i, j] = value.split(',').map(Number)
    const n = report.correlation_matrix[i][j]
    show('Simulated correlation', `<h2>${featureNames[i]} · ${featureNames[j]}</h2><p>Pearson r = ${fmtNum(n,3)} across ${report.n} synthetic profiles. The selected layer is ${layer.toLowerCase()}.</p>`)
}
function molecules(){
const rows=c=>demo.filter(d=>d.c===c&&(stage==='All stages'||d.stage===stage)),a=rows(cancer),series=(g,l=layer,arr=a)=>arr.map(d=>d[g][l]),x=series(gene),rna=series(gene,'RNA'),prot=series(gene,'Protein'),r=cor(rna,prot)
let median=quant(x,.5),q1=quant(x,.25),q3=quant(x,.75),diff=cancers.map(c=>{let v=series(gene,layer,rows(c));return {cancer:c,n:v.length,median:quant(v,.5),difference:quant(v,.5)-median,percentile:rank(v,median)}})
let matrix=featureNames.map(g=>featureNames.map(h=>cor(series(g),series(h))))
function eta(k){let keys=[...new Set(a.map(d=>d[k]))];if(keys.length<2)return null;return sum(keys.map(v=>{let y=series(gene,layer,a.filter(d=>d[k]===v));return y.length*(avg(y)-avg(x))**2}))/sum(x.map(v=>(v-avgCached(x))**2))}
let variation={stage:eta('stage'),batch:eta('batch')},variant=sum(series(gene,'Variant'))
report={source:'SIMULATED ONLY · OncoMap demo v1 · arbitrary log2 units',cancer,gene,stage,layer,n:x.length,median,q1,q3,sd:sd(x),variant_count:variant,comparisons:diff,features:featureNames,correlation_matrix:matrix,rna_protein_r:r,one_factor_eta_squared:variation}
return `<div class=sim><b>Simulated data</b> · 120 synthetic profiles per cancer type. These values illustrate the interface and have no biological interpretation.</div>
<div class="wrap stfilters"><label>Cancer type<select data-change="cancer">${opt(cancers,cancer)}</select></label><label>Feature<select data-change="gene">${opt(featureNames,gene)}</select></label><label>Measurement<select data-change="layer">${opt(['Protein','RNA'],layer)}</select></label><label>Stage<select data-change="stage">${opt(['All stages','I','II','III','IV'],stage)}</select></label><button class="btn primary push" data-click="demoReference">Try benchmark</button></div>
<div class="metrics panel">${card(gene+' · '+layer,x.length,'Simulated profiles')}${card('Median',fmtNum(median),'Log₂ units')}${card('Middle 50%',fmtNum(q1,1)+' – '+fmtNum(q3,1),'25th to 75th percentile')}${card('RNA–protein r',fmtNum(r),'Paired measurements')}</div>
${mode==='Molecular profiles'?`<div class="grid statgrid"><section class="panel pad"><h2>${gene} distribution</h2><p>Simulated ${layer.toLowerCase()} · SD ${fmtNum(sd(x))}</p>${histogram(x,[],'Arbitrary log₂ units')}</section><section class="panel pad"><h2>Cross-cancer position</h2><p>Where the selected median falls within each reference group. The dashed line marks the 50th percentile.</p>${diff.map((d,i)=>rail(d.cancer,d.percentile,100,fmtNum(d.percentile,1)+'%',colors[i],`data-click="demoCancer" data-arg="${i}"`)).join('').replaceAll('<i>','<i class=half>')}<p class=muted>Median differences relative to ${esc(cancer)}</p>${diff.map(d=>'<div class="row line">'+esc(d.cancer)+'<strong class=push>'+fmtNum(d.difference)+'</strong></div>').join('')}</section></div><section class="panel pad stack"><h3>Other measurements · ${gene}</h3><p>Variant present in ${variant} of ${x.length} synthetic profiles. Copy number ranges from ${Math.min(...series(gene,'Copy'))} to ${Math.max(...series(gene,'Copy'))}.</p></section>`:`<div class="grid statgrid"><section class="panel pad"><h2>Molecular correlations</h2><p>Pearson r · ${layer} · Select a cell to inspect the pair.</p><div class=matrix><span></span>${featureNames.map(x=>'<b>'+x+'</b>').join('')}${matrix.map((row,i)=>'<b>'+featureNames[i]+'</b>'+row.map((n,j)=>`<button class="${Math.abs(n)>.82?'strongCorrelation':''}" data-click="correlation" data-arg="${i},${j}">${swatch(n<0?'#cb4678':'#245bff',Math.abs(n)*.68+.07)}<span>${fmtNum(n)}</span></button>`).join('')).join('')}</div><small>Blue indicates positive correlation and rose indicates negative correlation.</small></section><section class="panel pad"><h2>${gene} concordance</h2><p>Each point pairs RNA and protein measurements in the same synthetic profile. Both axes use arbitrary log₂ units.</p>${scatter(rna,prot)}</section></div><section class="panel pad stack"><h2>Variation by group</h2><p>Each percentage is the share of total variation associated with one factor alone (η²). The two estimates can overlap and should not be added.</p>${Object.entries(variation).map(([k,v])=>rail(k==='batch'?'Technical batch':'Stage',v||0,1,v==null?'One group':fmtNum(100*v,1)+'%')).join('')}</section>`}`}

function demoCSV(){
let eligible=demo.filter(d=>d.c===cancer&&(stage==='All stages'||d.stage===stage)),base=[...eligible,...Array.from({length:50},(_,i)=>eligible[(i*7)%eligible.length])]
return [['group','sample','cancer','assay','scale',...featureNames].join(','),...base.map((d,i)=>[i<eligible.length?'reference':'query','DEMO-'+(i+1),cancer,'Simulated '+layer+' '+stage,'log2 demo',...featureNames.map((g,j)=>i>=eligible.length&&j===4&&i%5===0?'':fmtNum(d[g][layer]+(i<eligible.length?0:Math.sin(i*37+j)*.43+(j===0?.86:-.22)),4))].join(','))].join('\n')}
function parseMatrix(text){
if(text.length>4000000)throw Error('Use a CSV smaller than 4 MB.')
let lines=text.replace(/^\uFEFF/,'').trim().split(/\r?\n/).filter(x=>x.trim())
if(lines.length<3||lines.length>10001)throw Error('Include both groups and no more than 10,000 rows.')
function split(line){
let a=[],v='',quoted=false
for(let i=0;i<line.length;i++){let c=line[i];if(c==='"'){if(quoted&&line[i+1]==='"'){v+='"';i++}else quoted=!quoted}else if(c===','&&!quoted){a.push(v.trim());v=''}else v+=c}
if(quoted)throw Error('Unclosed quote. Use one sample per line.');return [...a,v.trim()]}
let fields=split(lines.shift()),features=fields.slice(5)
if(fields.slice(0,5).join(',')!=='group,sample,cancer,assay,scale'||!features.length||features.length>100||features.some(t=>!t||t.length>60)||new Set(fields).size!==fields.length)throw Error('Use the template header followed by 1–100 unique feature names.')
let ids=new Set(),meta,rows=[]
for(let [i,line] of lines.entries()){
let x=split(line),[group,id,c,a,s]=x
if(x.length!==fields.length||!['reference','query'].includes(group)||!id||!c||!a||!s||ids.has(id))throw Error('Check row '+(i+2)+'. Each row needs a valid group, unique sample ID, all three labels and the correct number of columns.')
ids.add(id)
let tag=JSON.stringify([c,a,s]);if(meta&&tag!==meta)throw Error('Cancer, assay or scale differs on row '+(i+2)+'. Separate incompatible groups before benchmarking.');meta=tag
let values=x.slice(5).map(v=>{if(!v||/^NA$/i.test(v))return null;if(!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(v)||!Number.isFinite(+v)||Math.abs(+v)>1e100)throw Error('Invalid measurement on row '+(i+2));return Number(v)})
rows.push({group,id,values})}
let ref=rows.filter(x=>x.group==='reference'),query=rows.filter(x=>x.group==='query')
if(ref.length<2||!query.length)throw Error('At least two reference rows and one query row are required.')
let results=features.map((name,i)=>{
let get=arr=>arr.map(d=>d.values[i]).filter(v=>v!==null),a=get(ref).sort((x,y)=>x-y),b=get(query),m=avg(a),sigma=sd(a),median=quant(b,.5)
function percentile(v){
if(a.length<2||!Number.isFinite(v))return null
function bound(up){let l=0,h=a.length;while(l<h){let j=(l+h)>>1;if(a[j]<v||(up&&a[j]===v))l=j+1;else h=j}return l}
return (bound(false)+bound(true))*50/a.length}
let scores=query.map(row=>{let v=row.values[i];return {sample:row.id,value:v,percentile:percentile(v),z:v!==null&&sigma>0?(v-m)/sigma:null}})
return {name,a,b,median,refMedian:quant(a,.5),m,sigma,position:percentile(median),scores,flagged:scores.filter(x=>x.z!==null&&Math.abs(x.z)>=2).length}})
return {labels:JSON.parse(meta),ref:ref.length,query:query.length,results}}
function loadDemo(){comparison=parseMatrix(demoCSV());comparison.sim=true;refFeature=featureNames.indexOf(gene)}
function exportMatrix(){
let d=comparison
statsFile('OncoMap-Reference.json',{origin:'Simulated example',labels:{cancer:d.labels[0],assay:d.labels[1],scale:d.labels[2]},reference_rows:d.ref,query_rows:d.query,method:'Empirical percentile with midranks. Z uses sample SD. Absolute z >= 2 is a descriptive flag only.',features:d.results.map(({a,b,...v})=>({...v,referenceN:a.length,queryN:b.length}))})}

function reference(){
  if(!comparison) loadDemo()
  $('main').innerHTML=`<div class=wrap><h1 class=grow>Reference</h1>
    <button class=btn data-click="exampleCsv">Download example CSV</button>
    <button class=btn data-click="exportMatrix">Export results</button></div>
    <p>Explore how simulated query measurements compare with a reference distribution.</p>
    ${referenceReport(comparison)}`
  attachNotice('Reference')
}
function referenceReport(d){
let z=d.results[refFeature],ok=z.a.length>=2&&z.b.length>0
return `<div class=sim>${'Simulated example · No biological interpretation'} · ${d.labels.map(esc).join(' · ')}</div>
<div class="metrics panel">${card('Reference',d.ref,'Rows supplied')}${card('Query',d.query,'Rows supplied')}${card('Features',d.results.length,'Measurement columns')}${card('Query coverage',fmtNum(100*sum(d.results.map(x=>x.b.length))/(d.query*d.results.length),1)+'%','Non-missing cells')}</div>
<div class="grid statgrid"><section class="panel pad"><div class=wrap><h2 class=grow>Distribution</h2><select aria-label="Feature" data-change="referenceFeature">${opt(d.results.map(x=>x.name),z.name)}</select></div>
<p><i class="dot referenceDot"></i>Reference · ${z.a.length} &nbsp; <i class="dot queryDot"></i>Query · ${z.b.length}</p>${ok?histogram(z.a,z.b,d.labels[2],z.median):'Insufficient measurements for this feature.'}</section>
<section class="panel pad"><h2>${esc(z.name)}</h2><p>Query median at the ${ok?fmtNum(z.position,1)+' percentile':'unavailable percentile'}. The dashed line marks the query median.</p>
${[['Reference median',fmtNum(z.refMedian)],['Query median',fmtNum(z.median)],['Missing query values',d.query-z.b.length],['Reference SD',fmtNum(z.sigma)],['Absolute z ≥ 2',ok&&z.sigma>0?z.flagged:'Unavailable']].map(([k,v])=>'<div class="line row">'+k+'<strong class=push>'+v+'</strong></div>').join('')}</section></div>
<section class="panel pad stack"><h2>Feature summary</h2><p>Choose a feature to update the chart. Percentiles count tied reference values at half weight. Standardised scores use the reference mean and sample SD. A zero SD leaves z undefined.</p>
<div class=tabbox><table><thead><tr><th>Feature</th><th>Reference n</th><th>Query n</th><th>Median shift</th><th>Percentile</th><th>|z| ≥ 2</th></tr></thead><tbody>${d.results.map((x,i)=>`<tr><td><button class=link data-click="referenceRow" data-arg="${i}">${esc(x.name)}</button></td><td>${x.a.length}</td><td>${x.b.length}</td><td>${fmtNum(x.median-x.refMedian)}</td><td>${fmtNum(x.position,1)}</td><td>${x.sigma>0&&x.b.length?x.flagged:'—'}</td></tr>`).join('')}</tbody></table></div><small>Median shift is query minus reference. Flags are descriptive only. Export results for individual query values and scores.</small></section>`}



// Controls are re-rendered as filters change. Dispatch only fixed application actions.
function listenForControls(type, actions) {
    document.addEventListener(type, event => {
        const control = event.target.closest('[data-' + type + ']')
        if (!control || control.disabled) return
        const action = control.dataset[type]
        if (Object.hasOwn(actions, action)) actions[action](control, control.dataset.arg, event)
    })
}
listenForControls('click', {
    closeBox: () => closeBox(),
    viewStats: () => viewStats(),
    exportDialog: () => exportDialog(),
    exportMatrix: () => exportMatrix(),
    navigate: (_, value) => go(value),
    module: (button, value) => openModule(value || button.textContent),
    assay: (_, value) => switchP(value),
    density: (_, value) => setDensity(Number(value)),
    exampleSearch: button => go('Explore', {q:button.textContent}),
    browseType: (_, value) => go('Explore', {type:value}),
    filteredStats: () => viewStats(-1, true),
    detail: (_, value) => detail(Number(value)),
    recordStats: (_, value) => viewStats(Number(value)),
    relatedRecords: (_, value) => go('Explore', {cancer_type_name:results[value].cancer_type_name}),
    page: (_, value) => { page += Number(value); rows(); scrollTo(0, 0) },
    featurePage: (_, value) => { pPage += Number(value); pRefresh() },
    cohortExport: (_, value) => statsFile('OncoMap-TCGA-records.json', value === 'manifests' ? manifestRows : cohortReview),
    download: (_, value) => download(value),
    source: button => go('Explore', {source:button.value}),
    lookup: button => chooseLookup(button.textContent),
    benchmarkStudy: (_, value) => switchP(value, lookup),
    spatialRegion: (_, value) => { spatialBin = Number(value); statistics() },
    proteinFeature: (_, value) => { selectedP = pList[value]; statistics(); $('pHead').scrollIntoView({block:'center'}) },
    resetFeatures: () => { pq = ''; pPage = 0; pMin = 0; statistics() },
    exportStats: () => statsFile('OncoMap-'+mode+'.json', report),
    resetCoverage: () => { context = selectedType = ''; statistics() },
    browseCoverage: () => go('Explore', {cancer_type_name:context, type:selectedType}),
    demoReference: () => { loadDemo(); go('Reference') },
    exampleCsv: () => statsFile('OncoMap-Example.csv', demoCSV()),
    referenceRow: (_, value) => { refFeature = Number(value); reference(); document.querySelector('.statgrid').scrollIntoView() },
    correlation: showCorrelation,
    rnaStudy: (_, value) => { rc = value; statistics() },
    coverageType: (_, value) => go('Explore', {type:types[value], cancer_type_name:context}),
    demoCancer: (_, value) => { cancer = cancers[value]; statistics() },
})
listenForControls('change', {
    project: select => go('Cohorts', {project:select.value}),
    rc: select => { rc = select.value; statistics() },
    rg: select => { rg = select.value; statistics() },
    subgroup: select => { subgroup = select.value; statistics() },
    marker: select => { marker = select.value; statistics() },
    field: select => { field = select.value; statistics() },
    phenotype: select => { phenotype = select.value; statistics() },
    context: select => { context = select.value; statistics() },
    selectedType: select => { selectedType = select.value; statistics() },
    cancer: select => { cancer = select.value; statistics() },
    gene: select => { gene = select.value; statistics() },
    layer: select => { layer = select.value; statistics() },
    stage: select => { stage = select.value; statistics() },
    assay: select => switchP(select.value),
    minimumPairs: select => { pMin = Number(select.value); pPage = 0; pRefresh() },
    referenceFeature: select => { refFeature = select.selectedIndex; reference() },
})
listenForControls('submit', {
    search: (_, value, event) => search(event),
    symbol: (form, value, event) => { event.preventDefault(); chooseLookup(form.elements.symbol.value) },
})
listenForControls('input', {
    featureSearch: input => { pq = input.value; pPage = 0; pRefresh() },
})
// Notices live only for this page load. Changing a filter must never interrupt an analysis.
const seenNotices = new Set()
const notices = {
  'Spatial proteins': {
    label: 'Study preview', summary: 'Keren et al. · Triple-negative breast cancer',
    description: 'Explore 39 protein markers across 40 tissue images from one study of triple-negative breast cancer. This preview uses a fixed set of measurements.',
    action: 'Explore markers',
  },
  'Single cell': {
    label: 'Study preview', summary: 'Wu et al. · Breast cancer · GSE176078',
    description: 'This preview uses 26 samples from one breast cancer study. Switch between subtypes to compare the proportions of nine cell classes captured in those samples.',
    action: 'Explore cell types',
  },
  'Molecular profiles': {
    label: 'Simulated data', summary: 'Synthetic profiles for exploring the controls',
    description: 'Change the gene, cancer type or stage to see how the distributions change. The profiles are simulated and cannot support biological conclusions.',
    action: 'Explore demo',
  },
  'Relationships': {
    label: 'Simulated data', summary: 'Example correlations from synthetic profiles',
    description: 'Select a pair of features to explore their correlation. The values are simulated, so the relationships you see here do not establish biological associations.',
    action: 'Explore demo',
  },
  'Reference': {
    label: 'Simulated data', summary: 'Built-in example only',
    description: 'Compare two simulated groups to see how OncoMap calculates percentiles and flags outliers. The public Atlas uses the built-in example only.',
    action: 'Explore example',
  },
  'DIA specimen coverage': {
    label: 'Coverage only', summary: 'PDC000341 · Specimen counts',
    description: 'The study manifest lists 105 cases, including 73 with both tumour and normal tissue. This release includes specimen counts only. Protein abundance values are unavailable for this assay.',
    action: 'View specimen counts',
  },
}

// Show the actual alternative image, with the same scale and cell threshold as the map.
function egfrPreview() {
  const column = cellSet.markers.indexOf('EGFR') + 1
  const tiles = cellSet.regions['2'].map(row => row[column])
  const values = tiles.filter(Number.isFinite)
  const low = Math.min(...values), range = Math.max(...values) - low || 1
  const cells = tiles.map((value,i) => {
    const fill = Number.isFinite(value) ? 'hsl(225,85%,' + (95-62*(value-low)/range) + '%)' : '#e2e5eb'
    return '<rect x="' + i%8*10 + '" y="' + Math.floor(i/8)*10 + '" width="9" height="9" rx="1.5" fill="' + fill + '"/>'
  })
  return '<svg viewBox="0 0 79 79" role="img" aria-label="EGFR regional medians in image 2">' + cells.join('') + '</svg>'
}

function attachNotice(key) {
  if (!Object.hasOwn(notices, key)) return
  const note = notices[key]
  const intro = $('main').querySelector(':scope > p')
  const trigger = document.createElement('button')
  trigger.type = 'button'
  trigger.className = 'noticeTrigger'
  trigger.setAttribute('aria-haspopup', 'dialog')
  trigger.setAttribute('aria-label', note.label + ' · About ' + key)
  trigger.innerHTML = icon('info') + esc(note.label)
  intro.className = 'noticeSummary'
  intro.replaceChildren(trigger, document.createTextNode(note.summary))
  trigger.addEventListener('click', openNotice)
  if (!seenNotices.has(key)) openNotice()

  function openNotice() {
    const offerImage = key === 'Spatial proteins' && marker === 'EGFR' && field === '1'
    const dialog = document.createElement('dialog')
    dialog.id = 'analysisNotice'
    dialog.setAttribute('aria-labelledby', 'noticeTitle')
    dialog.setAttribute('aria-describedby', offerImage ? 'noticeText noticeTip' : 'noticeText')
    dialog.innerHTML = `<div class="noticeCard">
      <div class="noticeTop">
        <span class="noticeLabel">${icon('info')}${esc(note.label)}</span>
        <button type="button" class="noticeClose" aria-label="Close">${icon('close')}</button>
      </div>
      <h2 id="noticeTitle" tabindex="-1" autofocus>${esc(key)}</h2>
      <p id="noticeText">${esc(note.description)}</p>
      ${offerImage ? `<div class="noticeExample">
        ${egfrPreview()}
        <div id="noticeTip"><strong>Try EGFR on image 2</strong>
        <p>All 64 regions in image 1 have the same median EGFR value. Image 2 shows how it varies across the tissue.</p></div>
      </div>` : ''}
      <div class="noticeActions">
        ${offerImage ? '<button type="button" class="btn noticeKeep">Keep image 1</button>' : ''}
        <button type="button" class="btn primary">${offerImage ? 'View image 2' : esc(note.action)}</button>
      </div>
    </div>`
    $('main').append(dialog)
    dialog.addEventListener('click', event => {
      if (event.target === dialog || event.target.closest('.noticeClose, .noticeKeep')) dialog.close()
      else if (event.target.closest('.primary')) dialog.close(offerImage ? 'image2' : '')
    })
    dialog.addEventListener('close', () => {
      dialog.remove()
      if (!trigger.isConnected) return
      if (dialog.returnValue === 'image2') {
        field = '2'
        spatialBin = 0
        statistics()
        $('main').querySelector('[data-change="field"]').focus()
      } else {
        trigger.focus({preventScroll:true})
      }
    }, {once:true})
    dialog.showModal()
    seenNotices.add(key)
  }
}

watchNavigation()
render()
}
openAtlas().catch(() => {
  document.getElementById('main').innerHTML = '<h1>OncoMap</h1><p role="alert">The Atlas could not load. Check your connection and try again.</p><button id="reload" class="btn primary">Reload</button>'
  document.getElementById('reload').addEventListener('click', () => location.reload())
})
