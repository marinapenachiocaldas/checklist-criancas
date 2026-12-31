// Checklist das crianças: app web com Supabase.
{
const C = window.APP_CONFIG || {};
const sb = window.supabase.createClient(C.supabaseUrl, C.supabaseAnonKey, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });

// ---------- constantes ----------
const ALL = [0,1,2,3,4,5,6], UTEIS = [1,2,3,4,5];
const DN = ['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'];
const ORD = [1,2,3,4,5,6,0];
const MESES = ['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
// id, nome, prazo, minuto aproximado em que começa (para destacar "agora")
const BL = [
 ['b1','Saída para a escola','até 7h50',5*60],
 ['b2','Volta da escola','',13*60],
 ['b3','Saída para a atividade','17h10 ou 14h30',14*60+15],
 ['b4','Volta da rua','',17*60],
 ['b5','Antes da janta','',17*60+45],
 ['b6','Janta','',18*60+45],
 ['b7','Preparar para dormir','20h30, exceto segunda',19*60+45],
 ['b8','Tarefas semanais','',0]
];
const BIDS = BL.map(b => b[0]);
const DEF = {b1:UTEIS,b2:UTEIS,b3:UTEIS,b4:ALL,b5:ALL,b6:ALL,b7:ALL,b8:ALL};
const CFGKEYS = ['b1','b2','b3','b4','b5','b6','b7'];
const COLORS = ['#c2255c','#15803d','#7c3aed','#c2410c'];
// lista inicial de atividades (da planilha da família)
const SEED = [
 ['b1','Café da manhã','Fazer o café e comer em 20 min'],['b1','Vitaminas','Tomar todas as vitaminas'],['b1','Pratos e copos','Limpos na lava-louça'],
 ['b1','Roupa','Trocada e pijama guardado. Sem roupa nem cabide no chão, na cômoda ou na cama'],['b1','Armário','Arrumado'],['b1','Arrumar a cama','Arrumada'],
 ['b1','Pijama','No travesseiro, embaixo da colcha'],['b1','Dentes','Escovados, 10 min'],['b1','Lancheira','Escolher, fazer o lanche e colocar na mala'],
 ['b1','Água','Feita e na mala'],['b1','Pronto para a escola','Às 7h50'],
 ['b2','Sapato','Na sapateira'],['b2','Lancheira','Desfeita e na lava-louça'],['b2','Mala','Colocada no armário'],['b2','Mãos','Lavadas'],
 ['b2','Arrumar a mesa','Mesa colocada e tirada'],['b2','Almoço','Fazer o prato, esquentar e comer, 40 min'],['b2','Pratos e copos','Limpos na lava-louça'],
 ['b2','Dentes','Escovados, 10 min'],['b2','Leitura','Feita, 20 min'],['b2','Matemática / lição','Feita, 20 min'],['b2','Roupa (se precisar)','Trocada e no cesto de roupa suja'],
 ['b3','Uniforme e cabelo','Trocado. Sem roupa nem cabide espalhado'],['b3','Água e lanche','Feitos'],['b3','Pronto para sair','17h10 ou 14h30'],
 ['b4','Mãos','Lavadas'],['b4','Água','Garrafa vazia e na pia'],
 ['b5','Roupa suja','No cesto'],['b5','Banho','Tomado e toalha guardada'],['b5','Pijama','Colocado'],['b5','Brinquedos e material escolar','Arrumados'],
 ['b6','Arrumar a mesa','Mesa colocada e tirada'],['b6','Janta','Fazer o prato, esquentar e comer, 40 min'],['b6','Pratos e copos','Limpos na lava-louça'],
 ['b7','Dentes','Escovados, 10 min'],['b7','Pronto para a cama','20h30, exceto segunda'],
 ['b8','Guardar as roupas limpas no armário','Às terças e sextas',[2,5]],['b8','Tirar o lixo','Colocar o latão para fora e depois recolher',[1]]
];
const SEED_RULES = ['Enquanto a roupa anterior não for guardada, as outras roupas não serão lavadas','Roupa do avesso não será lavada','Comer na mesa ou no balcão. No sofá, só se for algo especial','Para comer doce, precisa comer 2 frutas diferentes','Fechar a gaveta e a porta do armário','Apagar a luz'];
const VALID = {f:1,n:1,na:1};

// ---------- estado ----------
let session = null, me = null, family = null;
let KIDS = {};            // slug -> {id, nome, cor, fem, rules, bnames, bdays}
const slugById = {};
let lists = {};           // slug -> [{id,b,nome,esp,dias,desde,removida,pos}]
let dias = {};            // slug_AAAA-MM-DD -> {activityId: status}
let reminders = {};       // slug -> {b1:{id,at,enabled}}
let off = 0, draft = null, editorKid = null, confirmDel = null, flashMsg = '', loading = true;

// ---------- utilidades ----------
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ymd = d => d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const addDays = (s,n) => { const d = new Date(s+'T12:00:00'); d.setDate(d.getDate()+n); return ymd(d); };
const today = () => ymd(new Date());
const wd = s => new Date(s+'T12:00:00').getDay();
const fmtDate = s => { const d = new Date(s+'T12:00:00'); return DN[d.getDay()]+', '+d.getDate()+'/'+(d.getMonth()+1); };
const pct = (a,b) => b ? Math.round(100*a/b) : null;
const money = v => v.toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2});
const isParent = () => me && me.role === 'parent';
const kidList = () => Object.entries(KIDS);
const slugify = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,20) || 'crianca';

const blName = (kid,b) => (KIDS[kid]?.bnames || {})[b] || BL.find(x => x[0] === b)[1];
const getList = kid => lists[kid] || [];
// horário do aviso de uma parte do dia numa data: o do dia da semana, se houver, ou o padrão
const remAt = (kid,b,date) => { const r = (reminders[kid] || {})[b]; if (!r) return null; return (r.dt || {})[wd(date)] || r.at || null; };
const hasDayTimes = (kid,b) => Object.keys(((reminders[kid] || {})[b] || {}).dt || {}).length > 0;
const hhmm = t => t ? t.replace(':','h') : '';
const hintOf = (kid,b,date) => hasDayTimes(kid,b[0]) ? (remAt(kid,b[0],date) ? 'às '+hhmm(remAt(kid,b[0],date)) : '') : b[2];
const daysOf = (kid,key) => { const v = (KIDS[kid]?.bdays || {})[key]; return Array.isArray(v) ? v : DEF[key]; };
const ativa = (t,date) => (!t.desde || t.desde <= date) && (!t.removida || date < t.removida);
const tasksFor = (kid,date) => { const w = wd(date); return getList(kid).filter(t => ativa(t,date) && (Array.isArray(t.dias) ? t.dias : daysOf(kid,t.b)).includes(w)); };
const marks = (kid,date) => dias[kid+'_'+date] || {};
const hasDay = (kid,date) => Object.values(marks(kid,date)).some(v => VALID[v]);

function dayStats(kid,date){
 const ts = tasksFor(kid,date), m = marks(kid,date);
 let f=0,n=0,na=0,vazio=0;
 for (const t of ts){ const v = m[t.id]; if (v==='f') f++; else if (v==='n') n++; else if (v==='na') na++; else vazio++; }
 return {total:ts.length, apl:ts.length-na, f, n, na, vazio};
}
function range(kid,from,to){
 let f=0,apl=0,dd=0;
 for (let d=from; d<=to; d=addDays(d,1)){ if (!hasDay(kid,d)) continue; const s = dayStats(kid,d); f+=s.f; apl+=s.apl; dd++; }
 return {f,apl,dd,p:pct(f,apl)};
}
function firstDay(kid){ let m=null; for (const k in dias){ if (!k.startsWith(kid+'_')) continue; const d = k.slice(kid.length+1); if (Object.values(dias[k]).some(v => VALID[v]) && (!m || d<m)) m=d; } return m; }
function mesada(kid,ym){
 const total = Number(family?.allowance ?? 50);
 const f0 = firstDay(kid); if (!f0) return null;
 const first = ym+'-01', d0 = new Date(first+'T12:00:00'); d0.setMonth(d0.getMonth()+1); d0.setDate(0);
 const last = ymd(d0), t = today();
 if (f0>last || first>t) return null;
 const start = f0>first ? f0 : first;
 let f=0,aplMes=0,aplAte=0;
 for (let d=start; d<=last; d=addDays(d,1)){ const s = dayStats(kid,d); aplMes+=s.apl; if (d<=t){ aplAte+=s.apl; f+=s.f; } }
 if (!aplMes) return null;
 return {total,f,aplMes,ganho:total*f/aplMes,ritmo:aplAte?total*f/aplAte:0,start,mes:MESES[+ym.slice(5,7)-1]};
}

// ---------- dados ----------
async function fetchAll(q){ // passa das 1000 linhas por consulta
 const out = []; for (let i=0;;i+=1000){ const {data,error} = await q().range(i,i+999); if (error) throw error; out.push(...data); if (data.length<1000) break; } return out;
}
async function loadAll(){
 const {data:fam} = await sb.from('families').select('*').eq('id', me.family_id).single();
 family = fam;
 const {data:ks} = await sb.from('kids').select('*').order('position');
 KIDS = {}; for (const k of ks || []){ KIDS[k.slug] = {id:k.id, nome:k.name, cor:k.color, fem:k.fem, rules:k.rules||[], bnames:k.block_names||{}, bdays:k.block_days||{}}; slugById[k.id] = k.slug; }
 const ids = Object.values(KIDS).map(k => k.id);
 if (!ids.length) return;
 const acts = await fetchAll(() => sb.from('activities').select('*').in('kid_id', ids).order('position'));
 lists = {}; for (const s in KIDS) lists[s] = [];
 for (const a of acts) { const s = slugById[a.kid_id]; if (s) lists[s].push(actFromRow(a)); }
 const start = addDays(today(), -120);
 const ms = await fetchAll(() => sb.from('marks').select('kid_id,day,activity_id,status').in('kid_id', ids).gte('day', start).order('day'));
 dias = {}; for (const m of ms) setMark(m);
 const {data:rs} = await sb.from('reminders').select('*').in('kid_id', ids);
 reminders = {}; for (const r of rs || []) { const s = slugById[r.kid_id]; (reminders[s] ||= {})[r.block] = {id:r.id, at:String(r.at_time).slice(0,5), enabled:r.enabled, dt:r.day_times||{}, lead:r.lead_min||0}; }
}
const actFromRow = a => ({id:a.id, b:a.block, nome:a.name, esp:a.expected, dias:Array.isArray(a.days)?a.days:undefined, desde:a.created_on||undefined, removida:a.removed_on||undefined, pos:a.position});
function setMark(m){ const s = slugById[m.kid_id]; if (!s) return; const k = s+'_'+m.day; (dias[k] ||= {})[m.activity_id] = m.status; }

let channel = null;
function subscribeLive(){
 if (channel) return;
 channel = sb.channel('live')
  .on('postgres_changes', {event:'*', schema:'public', table:'marks'}, p => {
    if (p.eventType === 'DELETE') { const o = p.old; const s = slugById[o.kid_id]; if (s && dias[s+'_'+o.day]) delete dias[s+'_'+o.day][o.activity_id]; else refresh(); }
    else setMark(p.new);
    render();
  })
  .on('postgres_changes', {event:'*', schema:'public', table:'activities'}, () => refresh())
  .on('postgres_changes', {event:'*', schema:'public', table:'kids'}, () => refresh())
  .subscribe();
}
let refreshing = null;
function refresh(){ if (refreshing) return refreshing; refreshing = loadAll().then(render).catch(()=>{}).finally(() => { refreshing = null; }); return refreshing; }
document.addEventListener('visibilitychange', () => { if (!document.hidden && me) refresh(); });

// ---------- escrita ----------
async function mark(kid,date,tid,v){
 const cur = marks(kid,date)[tid], nv = cur === v ? '' : v, k = kid+'_'+date;
 dias[k] = {...marks(kid,date)}; if (nv) dias[k][tid] = nv; else delete dias[k][tid];
 flashMsg = ''; render();
 const kid_id = KIDS[kid].id;
 const {error} = nv
  ? await sb.from('marks').upsert({kid_id, day:date, activity_id:tid, status:nv, updated_at:new Date().toISOString()}, {onConflict:'kid_id,day,activity_id'})
  : await sb.from('marks').delete().match({kid_id, day:date, activity_id:tid});
 if (error) { flashMsg = 'Uma marcação não foi salva. Toque de novo.'; render(); }
}
async function saveOrFail(p){ const {error} = await p; if (error) { flashMsg = 'Uma mudança não foi salva. Tente de novo.'; render(); return false; } return true; }

// ---------- telas ----------
function statusNote(){ return flashMsg || (loading ? 'Carregando…' : ''); }
function nav(){
 const h = location.hash.slice(1);
 $('navbar').hidden = !isParent();
 if (!isParent()) return;
 $('kidlinks').innerHTML = kidList().map(([s,k]) => `<a href="#k-${esc(s)}">${esc(k.nome)}</a>`).join('');
 for (const a of $('nav').querySelectorAll('a')){ const ah = a.getAttribute('href').slice(1); if (ah===h || (ah==='atividades' && h.startsWith('atividades'))) a.setAttribute('aria-current','page'); else a.removeAttribute('aria-current'); }
}
function render(){
 const y = scrollY;
 if (!session) { loginView(); return; }
 if (!me) { setupView(); return; }
 nav();
 let h = location.hash.slice(1);
 if (!isParent()) { const s = slugById[me.kid_id]; if (h !== 'k-'+s) { history.replaceState(null,'','#k-'+s); h = 'k-'+s; } }
 if (h.startsWith('k-') && KIDS[h.slice(2)]) kidView(h.slice(2));
 else if (h === 'atividades') { location.replace('#atividades-'+(kidList()[0]?.[0]||'')); return; }
 else if (h.startsWith('atividades-') && KIDS[h.slice(11)]) editor(h.slice(11));
 else if (h === 'ajustes') ajustes();
 else painel();
 scrollTo(0,y);
}

// --- entrar ---
let loginMode = null, kidChoices = null, codeTyped = '';
function loginView(){
 $('navbar').hidden = true;
 let body = '';
 if (!loginMode) body = `<p>Quem está usando este aparelho?</p><div class="login"><button class="big" id="lm-k">Sou criança</button><button class="big alt" id="lm-p">Sou responsável</button></div>`;
 else if (loginMode === 'parent') body = `<form class="login" id="lf"><label>Seu e-mail<input id="l-email" type="email" autocomplete="email" required></label><button class="big" type="submit">Receber o link de entrada</button><p id="l-msg" role="status"></p><button type="button" class="sec" id="lm-back">Voltar</button></form>`;
 $('app').innerHTML = `<div class="band sun"><div class="wrap"><h1>Checklist das crianças</h1><p>Rotina do dia, avisos e mesada.</p></div></div><div class="wrap">${body}</div>`;
 if (!loginMode){
  $('lm-p').onclick = () => { loginMode = 'parent'; render(); };
  $('lm-k').onclick = async () => {
   const {error} = await sb.auth.signInAnonymously();
   if (error) { flashMsg = 'Não consegui preparar este aparelho. Peça ajuda a um responsável.'; alertMsg(); return; }
  };
 } else {
  $('lm-back').onclick = () => { loginMode = null; render(); };
  $('lf').onsubmit = async e => {
   e.preventDefault();
   const email = $('l-email').value.trim();
   const {error} = await sb.auth.signInWithOtp({email, options:{emailRedirectTo: location.origin + location.pathname}});
   $('l-msg').textContent = error ? 'Não consegui mandar o e-mail. Confira o endereço e tente de novo.' : 'Pronto. Abra o link que chegou no seu e-mail, neste mesmo aparelho.';
  };
 }
}
function alertMsg(){ const p = document.createElement('p'); p.className='note'; p.textContent = flashMsg; $('app').querySelector('.wrap:last-child')?.prepend(p); }

// --- primeira vez: criar família ou ligar o aparelho ---
function setupView(){
 $('navbar').hidden = true;
 const anon = session.user.is_anonymous;
 if (anon){
  $('app').innerHTML = `<div class="band sun"><div class="wrap"><h1>Ligar este aparelho</h1><p>Digite o código da família que a mamãe ou o papai mostram no app.</p></div></div>
  <div class="wrap"><form class="login" id="jf"><label>Código da família<input id="j-code" autocapitalize="characters" autocomplete="off" required value="${esc(codeTyped)}"></label><button class="big" type="submit">Continuar</button><p id="j-msg" role="status"></p></form>
  <div id="j-kids" class="who"></div><button type="button" class="sec" id="j-out">Voltar</button></div>`;
  const showKids = () => {
   $('j-kids').innerHTML = (kidChoices||[]).map(k => `<a href="#" data-s="${esc(k.slug)}" style="--c:${esc(k.color)}"><b>${esc(k.name)}</b><span>Sou eu</span></a>`).join('');
   for (const a of $('j-kids').querySelectorAll('a')) a.onclick = async ev => {
    ev.preventDefault();
    const {error} = await sb.rpc('join_family', {p_code:codeTyped, p_kid_slug:a.dataset.s});
    if (error) { $('j-msg').textContent = 'Não deu certo. Confira o código.'; return; }
    await afterLogin();
   };
  };
  showKids();
  $('jf').onsubmit = async e => {
   e.preventDefault(); codeTyped = $('j-code').value.trim().toUpperCase();
   const {data,error} = await sb.rpc('family_kids_by_code', {p_code:codeTyped});
   kidChoices = data || [];
   $('j-msg').textContent = error || !kidChoices.length ? 'Código não encontrado.' : 'Agora toque no seu nome.';
   showKids();
  };
  $('j-out').onclick = async () => { await sb.auth.signOut(); loginMode = null; };
  return;
 }
 $('app').innerHTML = `<div class="band sun"><div class="wrap"><h1>Criar a família</h1><p>Só na primeira vez. Depois você mostra o código da família nos aparelhos das crianças.</p></div></div>
 <div class="wrap"><form class="login" id="cf">
 <label>Nome da 1ª criança<input id="c-n1" required maxlength="30"></label>
 <label>Atividade da tarde dela ou dele<input id="c-a1" maxlength="40" placeholder="Ex.: ballet / ginástica"></label>
 <label>Nome da 2ª criança (opcional)<input id="c-n2" maxlength="30"></label>
 <label>Atividade da tarde dela ou dele<input id="c-a2" maxlength="40" placeholder="Ex.: futebol"></label>
 <button class="big" type="submit">Criar com as 38 tarefas da planilha</button><p id="c-msg" role="status"></p></form>
 <form class="login" id="pf"><p>Já existe uma família e você é o outro responsável?</p><label>Código da família<input id="p-code" autocapitalize="characters"></label><button class="big alt" type="submit">Entrar na família</button></form>
 <button type="button" class="sec" id="c-out">Sair</button></div>`;
 $('cf').onsubmit = async e => {
  e.preventDefault();
  const kids = [[$('c-n1').value,$('c-a1').value],[$('c-n2').value,$('c-a2').value]].filter(x => x[0].trim()).map(([n,a],i) => ({
   slug: slugify(n), name: n.trim(), color: COLORS[i], fem: false, rules: SEED_RULES,
   block_names: a.trim() ? {b3: 'Saída para ' + a.trim()} : {},
   activities: SEED.map(([b,nome,esp,d]) => ({block:b, name:nome, expected:esp, days:d||null}))
  }));
  if (kids.length === 2 && kids[0].slug === kids[1].slug) kids[1].slug += '-2';
  const {error} = await sb.rpc('create_family', {p_name:'Família', p_kids:kids, p_tz:Intl.DateTimeFormat().resolvedOptions().timeZone});
  if (error) { $('c-msg').textContent = 'Não consegui criar. Tente de novo.'; return; }
  await afterLogin();
 };
 $('pf').onsubmit = async e => { e.preventDefault(); const {error} = await sb.rpc('join_as_parent', {p_code:$('p-code').value}); if (error) { alert0('Código não encontrado.'); return; } await afterLogin(); };
 $('c-out').onclick = () => sb.auth.signOut();
}
function alert0(t){ flashMsg = t; alertMsg(); flashMsg=''; }

// --- tela da criança ---
function currentBlock(kid,date){
 if (date !== today()) return null;
 const now = new Date(), mins = now.getHours()*60+now.getMinutes(), ts = tasksFor(kid,date);
  const start = b => { const at = remAt(kid,b[0],date); if (at) { const [h,m] = at.split(':').map(Number); return h*60+m-((reminders[kid]||{})[b[0]]?.lead||0); } return b[3]; };
 const bs = BL.filter(b => b[0] !== 'b8' && ts.some(t => t.b === b[0]) && start(b) <= mins);
 return bs.length ? bs[bs.length-1] : null;
}
function kidView(kid){
 const K = KIDS[kid], date = addDays(today(),-off), ts = tasksFor(kid,date), m = marks(kid,date), s = dayStats(kid,date);
 const cur = currentBlock(kid,date), can = !loading;
 const pend = b => ts.filter(t => t.b === b && !VALID[m[t.id]]).length;
 let nowHtml = '';
 if (cur){ const p = pend(cur[0]); nowHtml = `<div class="now"><span>Agora: ${esc(blName(kid,cur[0]))}${hintOf(kid,cur,date)?' ('+esc(hintOf(kid,cur,date))+')':''}. ${p?`Falta${p>1?'m':''} ${p} tarefa${p>1?'s':''}.`:'Tudo marcado!'}</span><button type="button" data-go="${cur[0]}">Ver agora</button></div>`; }
 const blocks = BL.filter(b => ts.some(t => t.b === b[0])).map(b => {
  const bt = ts.filter(t => t.b === b[0]), done = bt.filter(t => VALID[m[t.id]]).length;
  return `<section class="blk" id="sec-${b[0]}"><div class="bh"><h2>${esc(blName(kid,b[0]))}${cur&&cur[0]===b[0]?'<span class="tag">agora</span>':''}</h2><small>${hintOf(kid,b,date)?esc(hintOf(kid,b,date))+' · ':''}${done}/${bt.length}</small></div>
  ${bt.map(t => { const v = m[t.id]; return `<div class="row${v==='f'?' f':''}"><div class="tx"><b>${esc(t.nome)}</b><span>${esc(t.esp)}</span></div><div class="bt" role="group" aria-label="${esc(t.nome)}">
   <button type="button" data-t="${esc(t.id)}" data-v="f" aria-pressed="${v==='f'}" aria-label="Feito" ${can?'':'disabled'}>✓</button>
   <button type="button" data-t="${esc(t.id)}" data-v="n" aria-pressed="${v==='n'}" aria-label="Não feito" ${can?'':'disabled'}>✗</button>
   <button type="button" data-t="${esc(t.id)}" data-v="na" aria-pressed="${v==='na'}" aria-label="Não se aplica hoje" ${can?'':'disabled'}>–</button></div></div>`; }).join('')}</section>`; }).join('');
 const p = pct(s.f,s.apl) ?? 0, mm = mesada(kid, today().slice(0,7));
 $('app').innerHTML = `<div class="band" style="--c:${esc(K.cor)}"><div class="wrap">
 <h1>Oi, ${esc(K.nome)}!</h1><p>${s.total?`${s.f} de ${s.apl} tarefas feitas${date===today()?' hoje':''}${s.vazio?`, faltam ${s.vazio} para marcar`:''}.`:'Nenhuma tarefa neste dia.'}</p>
 <div class="prog" aria-hidden="true"><i style="width:${p}%"></i></div>
 ${mm?`<p>Mesada de ${mm.mes} até agora: <b>${money(mm.ganho)}</b> de ${money(mm.total)}.</p>`:''}
 <div class="dnav"><button type="button" id="prev" aria-label="Dia anterior" ${off>=14?'disabled':''}>‹</button><strong>${date===today()?'Hoje, ':''}${fmtDate(date)}</strong><button type="button" id="next" aria-label="Próximo dia" ${off<=0?'disabled':''}>›</button>${off?'<button type="button" id="hoje">Hoje</button>':''}</div>
 </div></div>
 <div class="wrap" style="--c:${esc(K.cor)}"><div class="note">${esc(statusNote())}</div>
 <div class="push" id="pushbox" hidden><span id="pushtx"></span><button type="button" class="save" style="margin:0" id="pushbtn">Ativar avisos</button></div>
 ${nowHtml}
 <p class="legend">✓ feito · ✗ não feito · – não se aplica hoje. Toque de novo para desmarcar.</p>
 ${blocks}
 <div class="rules"><h3>Regras da casa</h3><ul>${(K.rules||[]).map(r => `<li>${esc(r)}</li>`).join('')}</ul></div>
 ${isParent()?`<p class="legend" style="margin-bottom:40px"><a href="#atividades-${esc(kid)}">Criar, editar ou excluir atividades</a></p>`:''}</div>`;
 $('prev').onclick = () => { off = Math.min(14,off+1); render(); };
 $('next').onclick = () => { off = Math.max(0,off-1); render(); };
 if ($('hoje')) $('hoje').onclick = () => { off = 0; render(); };
 const go = $('app').querySelector('[data-go]');
 if (go) go.onclick = () => $('sec-'+go.dataset.go).scrollIntoView({behavior:'smooth'});
 for (const b of $('app').querySelectorAll('.bt button')) b.onclick = () => mark(kid,date,b.dataset.t,b.dataset.v);
 if (!isParent()) setupPushBox(kid);
}

// --- avisos (web push) ---
const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
function b64ToBytes(b){ const p = '='.repeat((4 - b.length % 4) % 4); const s = atob((b + p).replace(/-/g,'+').replace(/_/g,'/')); return Uint8Array.from(s, c => c.charCodeAt(0)); }
async function setupPushBox(kid){
 const box = $('pushbox'), tx = $('pushtx'), btn = $('pushbtn'); if (!box) return;
 if (!('serviceWorker' in navigator)) return;
 if (isIOS && !standalone){ box.hidden = false; btn.hidden = true; tx.textContent = 'Para receber avisos: toque em Compartilhar e depois em “Adicionar à Tela de Início”. Abra o Checklist pelo ícone novo.'; return; }
 if (!('PushManager' in window) || !('Notification' in window)) { box.hidden = false; btn.hidden = true; tx.textContent = isIOS ? 'Para receber avisos, atualize o aparelho para o iOS 16.4 ou mais novo.' : 'Este navegador não recebe avisos. Abra o Checklist no Chrome ou no Safari atualizado.'; return; }
 const reg = await navigator.serviceWorker.ready;
 const sub = await reg.pushManager.getSubscription();
 if (sub && Notification.permission === 'granted') { await saveSub(sub, kid); return; }
 if (Notification.permission === 'denied'){ box.hidden = false; btn.hidden = true; tx.textContent = 'Os avisos estão bloqueados neste aparelho. Libere nas configurações de notificações.'; return; }
 const {data:kv} = await sb.from('app_public').select('value').eq('name','vapid_public').maybeSingle();
 const vapid = kv?.value;
 box.hidden = false;
 if (!vapid) { btn.hidden = true; tx.textContent = 'Os avisos ainda estão sendo preparados. Abra o app de novo daqui a alguns minutos.'; return; }
 tx.textContent = 'Receba um aviso na hora de cada parte do dia.';
 btn.onclick = () => {
  Notification.requestPermission().then(async perm => {
   if (perm !== 'granted') { tx.textContent = 'Sem permissão, os avisos não chegam.'; return; }
   try {
    const s = await reg.pushManager.subscribe({userVisibleOnly:true, applicationServerKey:b64ToBytes(vapid)});
    await saveSub(s, kid); box.hidden = true;
   } catch (e) { tx.textContent = 'Não consegui ativar os avisos. Tente de novo.'; }
  });
 };
}
async function saveSub(s, kid){
 const j = s.toJSON();
 await sb.from('push_subscriptions').upsert({endpoint:j.endpoint, user_id:session.user.id, kid_id:KIDS[kid].id, p256dh:j.keys.p256dh, auth:j.keys.auth}, {onConflict:'endpoint'});
}

// --- painel ---
function painel(){
 const t = today(), d7 = addDays(t,-6), d14 = addDays(t,-13), d30 = addDays(t,-29);
 const R = {};
 for (const [k] of kidList()) R[k] = {a7:range(k,d7,t), p7:range(k,d14,addDays(t,-7)), a30:range(k,d30,t), hj:dayStats(k,t)};
 const any = kidList().some(([k]) => R[k].a30.dd);
 const title = any ? kidList().map(([k,v]) => R[k].a7.p==null ? `${v.nome} ainda sem marcações na semana` : `${v.nome} fez ${R[k].a7.p}%`).join(' e ')+' nos últimos 7 dias' : 'Ainda não há marcações para mostrar';
 const kp = kidList().map(([k,v]) => {
  const r = R[k], diff = r.a7.p!=null && r.p7.p!=null ? r.a7.p - r.p7.p : null;
  const tr = diff==null ? 'Tendência aparece depois de duas semanas de uso.' : diff===0 ? 'Igual à semana anterior.' : `<span class="${diff>0?'up':'dn'}">${diff>0?'+':''}${diff} ponto${Math.abs(diff)>1?'s':''}</span> em relação aos 7 dias anteriores.`;
  return `<div class="kp" style="--c:${esc(v.cor)}"><h2>${esc(v.nome)}</h2><div class="nums">
  <div><b>${r.hj.apl&&hasDay(k,t)?pct(r.hj.f,r.hj.apl)+'%':'–'}</b>hoje</div><div><b>${r.a7.p??'–'}${r.a7.p!=null?'%':''}</b>7 dias</div><div><b>${r.a30.p??'–'}${r.a30.p!=null?'%':''}</b>30 dias</div></div><p>${tr}</p></div>`; }).join('');
 const ymNow = t.slice(0,7), dp = new Date(t+'T12:00:00'); dp.setDate(1); dp.setMonth(dp.getMonth()-1); const ymPrev = ymd(dp).slice(0,7);
 const total = Number(family?.allowance ?? 50);
 const mesadaHtml = kidList().map(([k,v]) => {
  const m = mesada(k,ymNow), pv = mesada(k,ymPrev);
  return `<div class="kp" style="--c:${esc(v.cor)}"><h2>${esc(v.nome)}</h2>${m?`<div class="nums" style="grid-template-columns:repeat(2,minmax(0,1fr))"><div><b>${money(m.ganho)}</b>ganhou em ${m.mes} até hoje</div><div><b>${money(m.ritmo)}</b>se mantiver o ritmo até o fim do mês</div></div>
  <div class="prog" style="background:var(--line)" aria-hidden="true"><i style="width:${Math.min(100,100*m.ganho/total)}%;background:var(--c)"></i></div>
  <p>${m.f} tarefas feitas de ${m.aplMes} previstas no mês${m.start.slice(8)!=='01'?`, contando desde ${+m.start.slice(8)}/${+m.start.slice(5,7)}, quando começou a usar o app`:''}.</p>`:'<p>Ainda sem marcações neste mês.</p>'}
  ${pv?`<p>Em ${pv.mes}: <b>${money(pv.ganho)}</b> de ${money(total)}.</p>`:''}</div>`; }).join('');
 const monday = s => addDays(s,-((wd(s)+6)%7));
 const wk = []; for (let i=7;i>=0;i--) wk.push(addDays(monday(t),-7*i));
 const weekBars = k => wk.map(ini => { const r = range(k,ini,addDays(ini,6)); const d = new Date(ini+'T12:00:00'); return `<div class="br"><span>Sem. ${d.getDate()}/${d.getMonth()+1}</span><div class="tr"><i style="width:${r.p??0}%"></i></div><b>${r.p==null?'–':r.p+'%'}</b></div>`; }).join('');
 const blockBars = k => {
  const acc = {};
  for (let d=d30; d<=t; d=addDays(d,1)){ if (!hasDay(k,d)) continue; const m = marks(k,d); for (const x of tasksFor(k,d)){ const v = m[x.id]; if (v==='na') continue; const a = acc[x.b] ||= {f:0,apl:0}; a.apl++; if (v==='f') a.f++; } }
  return BL.filter(b => acc[b[0]]).map(b => { const p = pct(acc[b[0]].f, acc[b[0]].apl); return `<div class="br"><span>${esc(blName(k,b[0]))}</span><div class="tr"><i style="width:${p}%"></i></div><b>${p}%</b></div>`; }).join('') || '<p>Sem dados ainda.</p>';
 };
 const fails = k => {
  const acc = {};
  for (let d=d30; d<=t; d=addDays(d,1)){ if (!hasDay(k,d)) continue; const m = marks(k,d), past = d<t; for (const x of tasksFor(k,d)){ const v = m[x.id]; if (v==='na') continue; if (!past && !VALID[v]) continue; const a = acc[x.id] ||= {x,miss:0,apl:0}; a.apl++; if (v!=='f') a.miss++; } }
  const top = Object.values(acc).filter(a => a.miss>0 && a.apl>=2).sort((a,b) => b.miss/b.apl - a.miss/a.apl || b.miss - a.miss).slice(0,5);
  return top.length ? '<ol class="fails">'+top.map(a => `<li><b>${esc(a.x.nome)}</b> <small>(${esc(blName(k,a.x.b))})</small>: ficou sem fazer ${a.miss} de ${a.apl} dias</li>`).join('')+'</ol>' : '<p>Nenhuma tarefa falhando por enquanto.</p>';
 };
 const per = (fn,ttl,sub) => `<div class="panel"><h2>${ttl}</h2><p>${sub}</p><div class="cols">${kidList().map(([k,v]) => `<div class="bars" style="--c:${esc(v.cor)}"><h3>${esc(v.nome)}</h3>${fn(k)}</div>`).join('')}</div></div>`;
 $('app').innerHTML = `<div class="band sun"><div class="wrap"><h1>${esc(title)}</h1><p>Porcentagem de tarefas feitas, sem contar as marcadas como “não se aplica”. Só entram os dias em que a criança marcou alguma coisa; nesses dias, tarefa sem marcação conta como não feita.</p></div></div>
 <div class="wrap"><div class="note">${esc(statusNote())}</div><div class="kpis">${kp}</div>
 <div class="panel"><h2>Mesada do mês</h2><p>${money(total)} por mês, proporcional às tarefas feitas. “Não se aplica” sai da conta; tarefa não feita ou sem marcação conta contra.</p><div class="kpis" style="margin:0">${mesadaHtml}</div></div>
 <div class="panel"><h2>Dia a dia, últimos 30 dias</h2><p>Cada ponto é um dia com marcações.</p><div id="chart"></div></div>
 ${per(weekBars,'Semana a semana','Últimas 8 semanas, de segunda a domingo.')}
 ${per(blockBars,'Por momento do dia','Últimos 30 dias. Mostra em que parte do dia a rotina mais escapa.')}
 ${per(fails,'Tarefas que mais ficam para trás','Últimos 30 dias.')}
 </div>`;
 drawChart();
}
let ro = null;
function drawChart(){ const box = $('chart'); if (!box) return; if (ro) ro.disconnect(); ro = new ResizeObserver(() => paintChart(box)); ro.observe(box); }
function paintChart(box){
 const W = box.clientWidth, H = box.clientHeight, L = 38, Rr = 16, Tp = 12, B = 28; if (!W) return;
 const t = today(), days = []; for (let i=29;i>=0;i--) days.push(addDays(t,-i));
 const x = i => L+(W-L-Rr)*i/29, y = p => Tp+(H-Tp-B)*(1-p/100);
 let g = '';
 for (const p of [0,50,100]) g += `<line x1="${L}" x2="${W-Rr}" y1="${y(p)}" y2="${y(p)}" stroke="var(--line)"/><text x="${L-6}" y="${y(p)+4}" text-anchor="end" font-size="12" fill="var(--mut)">${p}%</text>`;
 for (const i of [0,10,20,29]){ const d = new Date(days[i]+'T12:00:00'); g += `<text x="${x(i)}" y="${H-8}" text-anchor="${i===0?'start':i===29?'end':'middle'}" font-size="12" fill="var(--mut)">${d.getDate()}/${d.getMonth()+1}</text>`; }
 for (const [k,v] of kidList()){
  const pts = days.map((d,i) => hasDay(k,d) ? [x(i), y(pct(dayStats(k,d).f, dayStats(k,d).apl) ?? 0)] : null).filter(Boolean);
  if (!pts.length) continue;
  g += `<polyline fill="none" stroke="${esc(v.cor)}" stroke-width="3" stroke-linejoin="round" points="${pts.map(p => p.join(',')).join(' ')}"/>`;
  g += pts.map(p => `<circle cx="${p[0]}" cy="${p[1]}" r="4" fill="${esc(v.cor)}"/>`).join('');
  const lp = pts[pts.length-1]; g += `<text x="${Math.min(lp[0],W-Rr-50)}" y="${Math.max(lp[1]-10,14)}" font-size="13" font-weight="800" fill="${esc(v.cor)}">${esc(v.nome)}</text>`;
 }
 box.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Porcentagem de tarefas feitas por dia nos últimos 30 dias">${g}</svg>`;
}

// --- atividades: criar, editar, excluir ---
function readForm(){
 if (!draft || !$('f-nome')) return;
 draft.nome = $('f-nome').value; draft.esp = $('f-esp').value; draft.b = $('f-b').value; draft.prop = $('f-prop').checked;
 draft.dias = ORD.filter(w => $('f-d'+w).checked);
 draft.todas = ORD.length && $('f-todas') ? $('f-todas').checked : false;
}
function formHtml(kid){
 if (!draft) return '';
 const d = draft, isNew = !d.id, others = kidList().filter(([s]) => s !== kid);
 return `<form id="fm" class="fm"><h2>${isNew?'Nova atividade':'Editar atividade'}</h2>
 <label>Nome<input id="f-nome" maxlength="80" required value="${esc(d.nome||'')}" placeholder="Ex.: Regar as plantas"></label>
 <label>Como deve ficar<input id="f-esp" maxlength="160" value="${esc(d.esp||'')}" placeholder="Ex.: Antes das 18h"></label>
 <label>Parte do dia<select id="f-b">${BIDS.map(b => `<option value="${b}" ${d.b===b?'selected':''}>${esc(blName(kid,b))}</option>`).join('')}</select></label>
 <label class="ck"><input type="checkbox" id="f-prop" ${d.prop?'checked':''}> Só em alguns dias da semana</label>
 <div class="dias" id="f-dias" ${d.prop?'':'hidden'}>${ORD.map(w => `<label class="ck"><input type="checkbox" id="f-d${w}" ${(d.dias||[]).includes(w)?'checked':''}> ${DN[w]}</label>`).join('')}</div>
 ${isNew && others.length ? `<label class="ck"><input type="checkbox" id="f-todas" ${d.todas?'checked':''}> Criar também para ${others.map(([,k]) => esc(k.nome)).join(' e ')}</label>` : ''}
 <div class="acts"><button type="submit" class="save">Salvar</button><button type="button" class="sec" id="f-cancel">Cancelar</button></div>
 <p id="f-msg" role="status"></p></form>`;
}
function listHtml(kid){
 const t = today(), all = getList(kid).filter(x => !x.removida || x.removida > t);
 return BL.map(b => {
  const bt = all.filter(x => x.b === b[0]); if (!bt.length) return '';
  const dd = daysOf(kid,b[0]);
  return `<section class="blk"><div class="bh"><h2>${esc(blName(kid,b[0]))}</h2><small>${dd.length===7?'todo dia':ORD.filter(w => dd.includes(w)).map(w => DN[w]).join(', ')}</small></div>
  ${bt.map((x,i) => confirmDel===x.id ? `<div class="row"><div class="tx"><b>Excluir “${esc(x.nome)}”?</b><span>Sai da lista a partir de hoje. O que já foi marcado continua no painel.</span></div><div class="acts"><button type="button" class="del" data-del="${esc(x.id)}">Sim, excluir</button><button type="button" class="sec" data-nodel="1">Não</button></div></div>` :
   `<div class="row"><div class="tx"><b>${esc(x.nome)}</b><span>${esc(x.esp)}${Array.isArray(x.dias)?` · só ${ORD.filter(w => x.dias.includes(w)).map(w => DN[w]).join(', ')||'nenhum dia'}`:''}</span></div>
   <div class="acts"><button type="button" class="ic" data-up="${esc(x.id)}" aria-label="Subir ${esc(x.nome)}" ${i>0?'':'disabled'}>↑</button><button type="button" class="ic" data-dn="${esc(x.id)}" aria-label="Descer ${esc(x.nome)}" ${i<bt.length-1?'':'disabled'}>↓</button><button type="button" class="sec" data-ed="${esc(x.id)}">Editar</button><button type="button" class="sec" data-askdel="${esc(x.id)}">Excluir</button></div></div>`).join('')}</section>`; }).join('');
}
async function moveAct(kid,id,dir){
 const t = today(), l = getList(kid), i = l.findIndex(x => x.id === id); if (i<0) return;
 let j = i+dir; while (j>=0 && j<l.length && !(l[j].b===l[i].b && (!l[j].removida || l[j].removida>t))) j += dir;
 if (j<0 || j>=l.length) return;
 [l[i],l[j]] = [l[j],l[i]];
 l.forEach((x,n) => x.pos = n);
 refreshList(kid);
 await saveOrFail(Promise.all([sb.from('activities').update({position:i}).eq('id',l[i].id), sb.from('activities').update({position:j}).eq('id',l[j].id)]).then(r => r.find(x => x.error) || {}));
}
function bindList(kid){
 const L = $('lista');
 for (const b of L.querySelectorAll('[data-ed]')) b.onclick = () => { const x = getList(kid).find(t => t.id === b.dataset.ed); if (!x) return; draft = {kid, id:x.id, nome:x.nome, esp:x.esp, b:x.b, prop:Array.isArray(x.dias), dias:Array.isArray(x.dias)?[...x.dias]:[]}; editorKid = null; render(); scrollTo(0,0); };
 for (const b of L.querySelectorAll('[data-askdel]')) b.onclick = () => { confirmDel = b.dataset.askdel; refreshList(kid); };
 for (const b of L.querySelectorAll('[data-nodel]')) b.onclick = () => { confirmDel = null; refreshList(kid); };
 for (const b of L.querySelectorAll('[data-del]')) b.onclick = async () => { const id = b.dataset.del, x = getList(kid).find(t => t.id === id); confirmDel = null; if (x) x.removida = today(); refreshList(kid); await saveOrFail(sb.from('activities').update({removed_on:today()}).eq('id',id)); };
 for (const b of L.querySelectorAll('[data-up]')) b.onclick = () => moveAct(kid,b.dataset.up,-1);
 for (const b of L.querySelectorAll('[data-dn]')) b.onclick = () => moveAct(kid,b.dataset.dn,1);
}
function refreshList(kid){ if ($('lista')) { $('lista').innerHTML = listHtml(kid); bindList(kid); } if ($('enote')) $('enote').textContent = statusNote(); }
function nextPos(kid,b){ const l = getList(kid); let p = -1; l.forEach(x => { if (x.b === b) p = Math.max(p, x.pos ?? 0); }); if (p < 0) { const bi = BIDS.indexOf(b); l.forEach(x => { if (BIDS.indexOf(x.b) < bi) p = Math.max(p, x.pos ?? 0); }); } return p + 0.5; }
function editor(kid){
 if (draft && draft.kid !== kid) draft = null;
 if (editorKid === kid && $('lista')) { refreshList(kid); return; }
 editorKid = kid;
 const K = KIDS[kid];
 $('app').innerHTML = `<div class="band" style="--c:${esc(K.cor)}"><div class="wrap"><h1>Atividades de ${esc(K.nome)}</h1>
 <p>Crie, edite, reordene ou exclua as atividades. As mudanças aparecem na tela da criança na hora.</p>
 <div class="dnav"><button type="button" id="novo">+ Nova atividade</button>${kidList().filter(([s]) => s!==kid).map(([s,k]) => `<a class="sw" href="#atividades-${esc(s)}">Ver de ${esc(k.nome)}</a>`).join('')}</div></div></div>
 <div class="wrap" style="--c:${esc(K.cor)}"><div class="note" id="enote">${esc(statusNote())}</div><div id="form">${formHtml(kid)}</div><div id="lista"></div></div>`;
 $('novo').onclick = () => { draft = {kid, nome:'', esp:'', b:'b2', prop:false, dias:[], todas:false}; editorKid = null; render(); scrollTo(0,0); $('f-nome')?.focus(); };
 const fm = $('fm');
 if (fm){
  fm.addEventListener('input', readForm);
  fm.addEventListener('change', () => { readForm(); $('f-dias').hidden = !draft.prop; });
  $('f-cancel').onclick = () => { draft = null; editorKid = null; render(); };
  fm.onsubmit = async e => {
   e.preventDefault(); readForm();
   const d = draft, nome = d.nome.trim();
   if (!nome) { $('f-msg').textContent = 'Escreva o nome da atividade.'; return; }
   if (d.prop && !d.dias.length) { $('f-msg').textContent = 'Escolha pelo menos um dia, ou desmarque “Só em alguns dias”.'; return; }
   const row = {name:nome, expected:d.esp.trim(), block:d.b, days:d.prop ? [...d.dias] : null};
   let ok;
   if (d.id){
    const old = getList(kid).find(x => x.id === d.id);
    if (old && old.b !== d.b) row.position = nextPos(kid,d.b);
    ok = await saveOrFail(sb.from('activities').update(row).eq('id',d.id));
   } else {
    const targets = [kid, ...(d.todas ? kidList().map(([s]) => s).filter(s => s !== kid) : [])];
    ok = await saveOrFail(sb.from('activities').insert(targets.map(s => ({...row, kid_id:KIDS[s].id, created_on:today(), position:nextPos(s,d.b)}))));
   }
   if (ok) { draft = null; editorKid = null; flashMsg = ''; await refresh(); }
  };
 }
 refreshList(kid);
}

// --- ajustes ---
function ajustes(){
 const rowsDays = k => CFGKEYS.map(key => { const nome = blName(k,key), ds = daysOf(k,key), r = reminders[k]?.[key] || {}, dt = r.dt || {}, open = Object.keys(dt).length > 0;
  return `<tr><td class="name"><input class="nm" id="n-${esc(k)}-${key}" value="${esc(nome)}" maxlength="50" aria-label="Nome da parte da rotina"><button type="button" class="lnk" data-dt="${esc(k)}-${key}" aria-expanded="${open}">Horário por dia</button></td>${ORD.map(w => `<td><input type="checkbox" id="c-${esc(k)}-${key}-${w}" aria-label="${esc(nome)}, ${DN[w]}" ${ds.includes(w)?'checked':''}></td>`).join('')}<td><input type="time" id="t-${esc(k)}-${key}" value="${esc(r.at||'')}" aria-label="Horário padrão de ${esc(nome)}"></td><td><input type="number" class="lmin" id="l-${esc(k)}-${key}" min="0" max="120" step="5" value="${esc(r.lead||0)}" aria-label="Minutos antes para o aviso de ${esc(nome)}"></td><td><input type="checkbox" id="e-${esc(k)}-${key}" ${r.enabled!==false?'checked':''} aria-label="Aviso de ${esc(nome)} ligado"></td></tr>
  <tr class="dtrow" id="dt-${esc(k)}-${key}" ${open?'':'hidden'}><td class="name"><small>Horário de cada dia. Vazio usa o padrão.</small></td>${ORD.map(w => `<td><input type="time" class="tday" id="d-${esc(k)}-${key}-${w}" value="${esc(dt[w]||'')}" aria-label="${esc(nome)}, horário de ${DN[w]}"></td>`).join('')}<td colspan="3"></td></tr>`; }).join('');
 $('app').innerHTML = `<div class="band sun"><div class="wrap"><h1>Ajustes</h1><p>Dias de cada parte da rotina, horário dos avisos, mesada e o código para ligar aparelhos.</p></div></div>
 <div class="wrap"><div class="note">${esc(statusNote())}</div>
 <div class="panel"><h2>Código da família</h2><p>No aparelho da criança, abra o app, toque em “Sou criança” e digite:</p><div class="code">${esc(family?.join_code||'')}</div><button type="button" class="sec" id="newcode">Gerar outro código</button></div>
 <div class="panel"><h2>Mesada por mês</h2><label class="ck" style="display:flex;gap:10px;align-items:center;font-weight:700">Valor <input id="allow" type="number" min="0" step="0.01" value="${esc(family?.allowance??50)}" style="font:inherit;font-size:16px;width:8em;min-height:44px;border:2px solid var(--line);border-radius:10px;padding:0 10px;background:var(--bg);color:var(--ink)"></label></div>
 ${kidList().map(([k,v]) => `<div class="panel" style="--c:${esc(v.cor)}"><h2>${esc(v.nome)}</h2><div class="scroll"><table><thead><tr><th>Parte da rotina</th>${ORD.map(w => `<th>${DN[w]}</th>`).join('')}<th>Horário</th><th>Avisar min antes</th><th>Aviso ligado</th></tr></thead><tbody>${rowsDays(k)}</tbody></table></div></div>`).join('')}
 <p class="legend">O aviso chega no horário menos os minutos de “Avisar min antes”, e só se ainda houver tarefa sem marcar naquela parte do dia. Toque em “Horário por dia” quando o horário muda de um dia para outro, como futebol, ballet ou tutora. Para uma atividade ter dias só dela, edite a atividade.</p>
 <button type="button" class="save" id="save">Salvar ajustes</button> <span id="saved" role="status"></span>
 <p><button type="button" class="sec" id="logout">Sair deste aparelho</button></p></div>`;
 for (const b of $('app').querySelectorAll('[data-dt]')) b.onclick = () => { const row = $('dt-'+b.dataset.dt); row.hidden = !row.hidden; b.setAttribute('aria-expanded', String(!row.hidden)); };
 $('newcode').onclick = async () => { const {data,error} = await sb.rpc('new_join_code'); if (!error) { family.join_code = data; render(); } };
 $('logout').onclick = () => sb.auth.signOut();
 $('save').onclick = async () => {
  $('save').disabled = true; $('saved').textContent = 'Salvando…';
  const jobs = [];
  const a = Number($('allow').value); if (Number.isFinite(a) && a >= 0) jobs.push(sb.from('families').update({allowance:a}).eq('id', family.id));
  for (const [k,v] of kidList()){
   const bd = {}, bn = {...(v.bnames || {})};
   for (const key of CFGKEYS){
    bd[key] = ORD.filter(w => $(`c-${k}-${key}-${w}`).checked);
    const nm = $(`n-${k}-${key}`).value.trim(), def = BL.find(x => x[0] === key)[1];
    if (nm && nm !== def) bn[key] = nm; else delete bn[key];
   }
   jobs.push(sb.from('kids').update({block_days:bd, block_names:bn}).eq('id', v.id));
   for (const key of CFGKEYS){
    const at = $(`t-${k}-${key}`).value, en = $(`e-${k}-${key}`).checked, dt = {}, lead = Math.max(0, Math.min(120, Math.round(Number($(`l-${k}-${key}`).value) || 0)));
    for (const w of ORD){ const x = $(`d-${k}-${key}-${w}`).value; if (x) dt[w] = x; }
    const base = at || Object.values(dt)[0];
    if (base) jobs.push(sb.from('reminders').upsert({kid_id:v.id, block:key, at_time:base, enabled:en, day_times:dt, lead_min:lead}, {onConflict:'kid_id,block'}));
   }
  }
  const res = await Promise.all(jobs);
  $('saved').textContent = res.some(r => r.error) ? 'Parte não salvou. Tente de novo.' : 'Salvo.';
  $('save').disabled = false;
  await refresh();
 };
}

// ---------- início ----------
async function afterLogin(){
 const {data} = await sb.from('members').select('*').eq('user_id', session.user.id).maybeSingle();
 me = data || null;
 if (me) { loading = true; render(); await loadAll(); loading = false; subscribeLive(); }
 render();
}
addEventListener('hashchange', () => { off = 0; flashMsg = ''; confirmDel = null; editorKid = null; render(); scrollTo(0,0); });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
sb.auth.onAuthStateChange((ev, s) => {
 const changed = (session?.user?.id) !== (s?.user?.id);
 session = s;
 if (!s) { me = null; KIDS = {}; lists = {}; dias = {}; render(); return; }
 if (changed) setTimeout(afterLogin, 0);
});
sb.auth.getSession().then(({data}) => { session = data.session; if (session) afterLogin(); else render(); });
}
