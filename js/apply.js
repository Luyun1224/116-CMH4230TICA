/* =========================================================
   線上報名：分步表單、檔案上傳、列印報名表、送出至雲端硬碟
   ========================================================= */
(function(){
  const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
  const form=$('#appForm'); if(!form) return;
  const E=form.elements;
  const panes=$$('.pane'), stepBtns=$$('.stepper .st'), stepper=$('.stepper');
  const prevBtn=$('#prevBtn'), nextBtn=$('#nextBtn'), submitBtn=$('#submitBtn');
  const DEMO=!CONFIG.submitEndpoint;
  const CLOSED=Date.now()>new Date(CONFIG.deadline).getTime();
  const MB=1048576;
  let step=1;

  const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const fmtSize=b=>b>=1073741824?(b/1073741824).toFixed(2)+' GB':b>=MB?(b/MB).toFixed(1)+' MB':Math.max(1,Math.round(b/1024))+' KB';
  const fmtDur=s=>`${Math.floor(s/60)}:${String(Math.round(s%60)).padStart(2,'0')}`;
  const roc=ym=>{if(!/^\d{4}-\d{2}$/.test(ym||''))return ym||'';const[y,m]=ym.split('-');return `${+y-1911}年${+m}月`};
  const sleep=ms=>new Promise(r=>setTimeout(r,ms));

  if(DEMO) $('#demoBanner').hidden=false;
  if(CLOSED){
    $('#closedBanner').hidden=false; form.classList.add('is-closed');
    form.querySelectorAll('input,textarea,button').forEach(e=>e.disabled=true);
    stepBtns.forEach(b=>b.disabled=true);
  }
  $('#videoHint').textContent=`MP4／MOV 等格式・片長 ${CONFIG.maxVideoMinutes} 分鐘以內・${fmtSize(CONFIG.maxVideoMB*MB)} 以內（建議壓縮至 ${CONFIG.bigVideoMB}MB 內，上傳較快）`;

  /* ---------- 共同作者 ---------- */
  const coList=$('#coauthors');
  function addCo(v={},focus){
    if(coList.children.length>=10) return;
    const row=document.createElement('div'); row.className='co-row';
    row.innerHTML='<input class="inp" data-co="name" placeholder="姓名" maxlength="20"><input class="inp" data-co="title" placeholder="職稱" maxlength="30"><input class="inp" data-co="unit" placeholder="單位" maxlength="40"><button type="button" class="co-del" aria-label="移除這位共同作者">×</button>';
    ['name','title','unit'].forEach(k=>row.querySelector(`[data-co=${k}]`).value=v[k]||'');
    row.querySelector('.co-del').addEventListener('click',()=>{row.classList.add('out');setTimeout(()=>{row.remove();toggleAddCo();saveDraft()},240)});
    coList.append(row); toggleAddCo();
    if(focus) row.querySelector('input').focus();
  }
  const toggleAddCo=()=>{$('#addCo').hidden=coList.children.length>=10};
  $('#addCo').addEventListener('click',()=>addCo({},true));
  const coauthors=()=>[...coList.children].map(r=>({name:r.querySelector('[data-co=name]').value.trim(),title:r.querySelector('[data-co=title]').value.trim(),unit:r.querySelector('[data-co=unit]').value.trim()}));

  /* ---------- 「其他」欄位、字數 ---------- */
  function syncOthers(){
    form.querySelectorAll('[data-other]').forEach(cb=>{
      const tgt=form.querySelector(`[name="${cb.dataset.other}"]`);
      const on=cb.checked; if(tgt.hidden===!on) return;
      tgt.hidden=!on; if(on&&document.activeElement===cb) setTimeout(()=>tgt.focus(),50);
    });
  }
  form.addEventListener('change',e=>{if(e.target.type==='checkbox'||e.target.type==='radio') syncOthers()});
  const abs=E.abstract, absCount=$('#absCount');
  const updCount=()=>{absCount.textContent=abs.value.length;absCount.parentElement.classList.toggle('full',abs.value.length>=150)};
  abs.addEventListener('input',updCount);

  /* ---------- 檔案 ---------- */
  const LIMITS={
    proposal:{label:'作品說明書',mb:50,exts:['pdf','doc','docx']},
    video:{label:'教學影片',mb:CONFIG.maxVideoMB,exts:['mp4','mov','m4v','avi','wmv','mkv','webm']}
  };
  const files={proposal:null,video:null};
  let videoDur=null;
  const extOf=n=>(n.split('.').pop()||'').toLowerCase();
  const badge=ext=>{const v=['mp4','mov','m4v','avi','wmv','mkv','webm'].includes(ext)?'v':ext==='pdf'?'p':['doc','docx'].includes(ext)?'w':['jpg','jpeg','png'].includes(ext)?'i':'';return `<span class="fbadge ${v}">${esc(ext.toUpperCase().slice(0,4))}</span>`};

  function setErr(el,msg){
    const f=el.closest('.field'); if(!f) return; f.classList.add('invalid');
    let m=f.querySelector(':scope > .err'); if(!m){m=document.createElement('p');m.className='err';f.append(m)}
    m.textContent=msg;
  }
  function clearErr(f){if(!f)return;f.classList.remove('invalid');const m=f.querySelector(':scope > .err');if(m)m.textContent=''}

  function addFiles(kind,list){
    const L=LIMITS[kind], dz=form.querySelector(`.drop[data-kind=${kind}]`); clearErr(dz.closest('.field'));
    for(const f of list){
      const ext=extOf(f.name);
      if(!L.exts.includes(ext)){setErr(dz,`不支援的格式：${f.name}（可接受 ${L.exts.join('、').toUpperCase()}）`);continue}
      if(f.size===0){setErr(dz,`檔案是空的：${f.name}`);continue}
      if(f.size>L.mb*MB){setErr(dz,`檔案超過 ${fmtSize(L.mb*MB)} 上限：${f.name}`);continue}
      if(L.multi){
        if(files[kind].length>=L.max){setErr(dz,`最多 ${L.max} 個檔案`);break}
        if(files[kind].some(x=>x.name===f.name&&x.size===f.size)) continue;
        files[kind].push(f);
      }else{
        files[kind]=f;
        if(kind==='video'){ probeVideo(f); measureSpeed() }
      }
    }
    renderFiles(kind);
  }
  function probeVideo(f){
    videoDur=undefined;
    const v=document.createElement('video'), url=URL.createObjectURL(f); v.preload='metadata';
    const done=d=>{videoDur=d;URL.revokeObjectURL(url);renderFiles('video');
      if(d&&d>CONFIG.maxVideoMinutes*60) setErr(form.querySelector('.drop[data-kind=video]'),`影片長度 ${fmtDur(d)}，超過 ${CONFIG.maxVideoMinutes} 分鐘上限，請剪輯後重新上傳。`)};
    v.onloadedmetadata=()=>done(isFinite(v.duration)?v.duration:null);
    v.onerror=()=>done(null);
    setTimeout(()=>{if(videoDur===undefined) done(null)},8000);
    v.src=url;
  }
  function renderFiles(kind){
    const ul=form.querySelector(`[data-list=${kind}]`), dz=form.querySelector(`.drop[data-kind=${kind}]`);
    const arr=LIMITS[kind].multi?files[kind]:(files[kind]?[files[kind]]:[]);
    ul.innerHTML='';
    arr.forEach((f,i)=>{
      let meta=fmtSize(f.size);
      if(kind==='video'){
        if(videoDur===undefined) meta+='・讀取片長中…';
        else if(videoDur===null) meta+='・無法讀取片長，請自行確認在 '+CONFIG.maxVideoMinutes+' 分鐘內';
        else meta+=videoDur>CONFIG.maxVideoMinutes*60?`・<span class="warn">片長 ${fmtDur(videoDur)}（超過上限）</span>`:`・<span class="okd">片長 ${fmtDur(videoDur)} ✓</span>`;
        if(f.size>CONFIG.bigVideoMB*MB) meta+=`<br><span class="big-tip">檔案較大，上傳需要較久時間，建議先壓縮影片（例如轉成 1080p 或 720p 的 MP4）再上傳，畫質仍清楚。</span>`;
      }
      const li=document.createElement('li'); li.className='fitem';
      li.innerHTML=`${badge(extOf(f.name))}<div><div class="fname">${esc(f.name)}</div><div class="fmeta">${meta}</div></div><button type="button" class="fdel" aria-label="移除 ${esc(f.name)}">×</button>`;
      li.querySelector('.fdel').addEventListener('click',()=>{
        li.classList.add('out');
        setTimeout(()=>{ if(LIMITS[kind].multi) files[kind].splice(files[kind].indexOf(f),1); else {files[kind]=null; if(kind==='video') videoDur=null;}
          clearErr(dz.closest('.field')); renderFiles(kind)},240);
      });
      ul.append(li);
    });
    dz.classList.toggle('has',arr.length>0&&!LIMITS[kind].multi);
    if(!LIMITS[kind].multi) dz.querySelector('.d-t').textContent=arr.length?'更換檔案':(kind==='video'?'點擊或拖曳影片到這裡':'點擊或拖曳檔案到這裡');
    renderEta();
  }

  /* ---------- 影片繳交方式：上傳檔案／雲端連結 ---------- */
  const vmode=()=>radio('videoMode')||'file';
  function applyVmode(){
    const m=vmode();
    form.querySelectorAll('.vpanel').forEach(p=>p.hidden=p.dataset.vmode!==m);
    form.querySelector('.vmode').classList.toggle('is-link',m==='link');
    clearErr(form.querySelector('.drop[data-kind=video]').closest('.field'));
    renderEta();
  }
  function setVmode(m,focus){
    form.querySelector(`[name=videoMode][value=${m}]`).checked=true; applyVmode(); saveDraft();
    if(focus&&m==='link') setTimeout(()=>{E.videoLink.focus();E.videoLink.closest('.field').scrollIntoView({behavior:'smooth',block:'center'})},80);
  }
  form.querySelectorAll('[name=videoMode]').forEach(r=>r.addEventListener('change',applyVmode));
  const parseLen=s=>{const m=/^(\d{1,2})[:：](\d{2})$/.exec(String(s||'').trim());return m&&+m[2]<60?(+m[1])*60+(+m[2]):null};

  /* ---------- 網速測試與預估上傳時間 ---------- */
  let speed=null, speedP=null;
  const fmtEta=sec=>{if(sec<60)return '不到 1 分鐘';const m=Math.ceil(sec/60);if(m<60)return `約 ${m} 分鐘`;const h=Math.floor(m/60),r=m%60;return `約 ${h} 小時${r?` ${r} 分鐘`:''}`};
  function directProbe(url){   // 實際傳 8MB 到雲端硬碟（不會完成、不留下檔案），量測上傳速度
    return new Promise((res,rej)=>{
      const N=8*MB, x=new XMLHttpRequest(); let t0=0, last=0, lastT=0;
      x.open('PUT',url); x.setRequestHeader('Content-Range',`bytes 0-${N-1}/${1024*MB}`);
      x.upload.onprogress=e=>{last=e.loaded;lastT=performance.now()};
      const timer=setTimeout(()=>x.abort(),9000);
      x.onload=()=>{clearTimeout(timer); x.status===308||x.status<300 ? res(N/((performance.now()-t0)/1000)) : rej(new Error('HTTP '+x.status))};
      x.onerror=()=>{clearTimeout(timer); rej(Object.assign(new Error('direct blocked'),{network:true}))};
      x.onabort=()=>{ last>0&&lastT>t0 ? res(last/((lastT-t0)/1000)) : rej(Object.assign(new Error('no progress'),{network:true})) };
      t0=performance.now(); x.send(new Blob([new Uint8Array(N)]));
    });
  }
  function measureSpeed(){
    if(speedP) return speedP;
    speed=null;
    speedP=(async()=>{
      if(DEMO) return {bps:2.5*MB,mode:'guess'};
      try{
        const {uploadUrl}=await api('speedTest',{origin:location.origin});
        try{ return {bps:await directProbe(uploadUrl),mode:'direct'} }
        catch(e){
          if(!e.network) throw e;
          const data=await toB64(new Blob([new Uint8Array(4*MB)])), t0=performance.now();
          await api('speedRelay',{uploadUrl,data});
          return {bps:4*MB/((performance.now()-t0)/1000),mode:'relay'};
        }
      }catch(e){ return {bps:2.5*MB,mode:'guess'} }
    })();
    speedP.then(r=>{speed=r; if(r.mode==='guess'&&!DEMO) speedP=null; renderEta()});
    return speedP;
  }
  function etaSec(){ if(!speed||!files.video) return null; return (files.video.size+(files.proposal?files.proposal.size:0))/speed.bps+5 }
  function renderEta(){
    const el=$('#eta'); if(!el) return;
    if(!files.video||vmode()!=='file'){el.hidden=true;return}
    el.hidden=false;
    if(!speed){el.className='eta wait';el.innerHTML='<b>正在測試您的網路上傳速度<span class="dots"></span></b><small>約需 10 秒，用來粗估影片需要上傳多久</small>';return}
    const sec=etaSec(), slow=sec>CONFIG.slowUploadMinutes*60;
    const how=speed.mode==='direct'?`依您目前的網路上傳速度（約 ${fmtSize(speed.bps)}/秒）估算`
      :speed.mode==='relay'?`您的瀏覽器需經伺服器轉傳（約 ${fmtSize(speed.bps)}/秒），速度較慢`
      :DEMO?'預覽模式，以一般網路速度粗估':'暫時無法測速，以一般網路速度粗估';
    el.className='eta'+(slow?' slow':'');
    el.innerHTML=`⏱ 預估上傳時間：<b>${fmtEta(sec)}</b><small>${how}；實際時間依送出當下的網路狀況而定。</small>`+
      (slow?`<div style="margin-top:8px">需要等待較久。如果影片已經放在雲端硬碟，可以改提供下載連結，送出時就不必等影片上傳。</div><button type="button" class="eta-sw">改用雲端連結繳交</button>`:'');
    const sw=el.querySelector('.eta-sw'); if(sw) sw.addEventListener('click',()=>setVmode('link',true));
  }
  form.querySelectorAll('.drop').forEach(dz=>{
    const input=dz.querySelector('input[type=file]'), kind=dz.dataset.kind;
    dz.addEventListener('click',()=>input.click());
    dz.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();input.click()}});
    input.addEventListener('change',()=>{addFiles(kind,input.files);input.value=''});
    ['dragenter','dragover'].forEach(t=>dz.addEventListener(t,e=>{e.preventDefault();dz.classList.add('over')}));
    ['dragleave','dragend','drop'].forEach(t=>dz.addEventListener(t,e=>{e.preventDefault();dz.classList.remove('over')}));
    dz.addEventListener('drop',e=>{if(e.dataTransfer&&e.dataTransfer.files.length) addFiles(kind,e.dataTransfer.files)});
  });
  // 拖曳到表單以外的地方時，不要讓瀏覽器直接開啟檔案
  ['dragover','drop'].forEach(t=>window.addEventListener(t,e=>{if(!e.target.closest||!e.target.closest('.drop')) e.preventDefault()}));

  /* ---------- 收集資料 ---------- */
  const val=k=>(E[k]&&E[k].value||'').trim();
  const checked=n=>[...form.querySelectorAll(`input[name="${n}"]:checked`)].map(i=>i.value);
  const radio=n=>(form.querySelector(`input[name="${n}"]:checked`)||{}).value||'';
  function collect(){
    return {
      unit:val('unit'),title:val('title'),author:val('author'),authorTitle:val('authorTitle'),phone:val('phone'),email:val('email'),
      coauthors:coauthors().filter(c=>c.name||c.title||c.unit),
      audience:checked('audience'),audienceOther:checked('audience').includes('其他')?val('audienceOther'):'',
      types:checked('types'),typeOther:checked('types').includes('其他')?val('typeOther'):'',
      abstract:val('abstract'),periodStart:val('periodStart'),periodEnd:val('periodEnd'),learners:val('learners'),
      implStatus:radio('implStatus'),aiUse:radio('aiUse'),
      videoMode:vmode(),videoLink:vmode()==='link'?val('videoLink'):'',videoLen:vmode()==='link'?val('videoLen'):'',
      signature:val('signature'),
      agreements:{consent:E.agreeConsent.checked,noDuplicate:E.agreeNoDuplicate.checked,privacy:E.agreePrivacy.checked}
    };
  }

  /* ---------- 驗證 ---------- */
  function validate(n){
    const p=panes[n-1]; p.querySelectorAll('.field.invalid').forEach(clearErr);
    let ok=true; const bad=(el,msg)=>{ok=false;setErr(el,msg)};
    const need=(k,msg='此欄位為必填')=>{if(!val(k)) bad(E[k],msg)};
    if(n===1){
      ['unit','title','author','authorTitle','phone'].forEach(k=>need(k));
      if(!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(val('email'))) bad(E.email,'請輸入正確的 E-mail');
      if(coauthors().some(c=>!c.name&&(c.title||c.unit))) bad(coList,'請填寫共同作者姓名，或移除空白列');
    }
    if(n===2){
      const a=checked('audience'), t=checked('types');
      if(!a.length) bad(form.querySelector('[name=audience]'),'請至少選擇一項教學對象');
      else if(a.includes('其他')&&!val('audienceOther')) bad(E.audienceOther,'請說明其他教學對象');
      if(!t.length) bad(form.querySelector('[name=types]'),'請至少選擇一種作品類型');
      else if(t.includes('其他')&&!val('typeOther')) bad(E.typeOther,'請說明其他作品類型');
      need('abstract','請填寫作品摘要');
      const ym=/^\d{4}-\d{2}$/;
      if(!ym.test(val('periodStart'))) bad(E.periodStart,'請選擇起始年月');
      if(!ym.test(val('periodEnd'))) bad(E.periodEnd,'請選擇結束年月');
      else if(ym.test(val('periodStart'))&&val('periodEnd')<val('periodStart')) bad(E.periodEnd,'結束年月不可早於起始年月');
      need('learners','請填寫學員人數／場次');
      if(!radio('implStatus')) bad(form.querySelector('[name=implStatus]'),'請選擇實施狀態');
      if(!radio('aiUse')) bad(form.querySelector('[name=aiUse]'),'請選擇是否使用生成式 AI');
    }
    if(n===3){
      if(!files.proposal) bad(form.querySelector('.drop[data-kind=proposal]'),'請上傳作品說明書');
      if(vmode()==='file'){
        if(!files.video) bad(form.querySelector('.drop[data-kind=video]'),'請上傳教學影片，或改選「提供雲端連結」');
        else if(videoDur&&videoDur>CONFIG.maxVideoMinutes*60) bad(form.querySelector('.drop[data-kind=video]'),`影片長度 ${fmtDur(videoDur)}，超過 ${CONFIG.maxVideoMinutes} 分鐘上限`);
      }else{
        const u=val('videoLink'), len=parseLen(val('videoLen'));
        if(!u) bad(E.videoLink,'請貼上影片的下載連結');
        else if(!/^https?:\/\/[^\s/]+\.[^\s]+$/.test(u)) bad(E.videoLink,'連結格式不正確，請貼上以 https:// 開頭的完整網址');
        if(!val('videoLen')) bad(E.videoLen,'請填寫影片長度');
        else if(len===null) bad(E.videoLen,'請用「分:秒」格式，例如 8:30');
        else if(len<1||len>CONFIG.maxVideoMinutes*60) bad(E.videoLen,`影片長度須在 ${CONFIG.maxVideoMinutes} 分鐘以內`);
        if(!E.linkConfirm.checked) bad(E.linkConfirm,'請確認連結的共用權限');
      }
    }
    if(n===4){
      if(!E.agreeConsent.checked||!E.agreeNoDuplicate.checked||!E.agreePrivacy.checked) bad(E.agreeConsent,'請勾選以上三項確認');
      if(!val('signature')) bad(E.signature,'請輸入投稿作者姓名');
      else if(val('signature').replace(/\s/g,'')!==val('author').replace(/\s/g,'')) bad(E.signature,`請輸入與投稿作者相同的姓名（${val('author')}）`);
    }
    if(!ok){
      const f=p.querySelector('.field.invalid');
      if(f){f.scrollIntoView({behavior:'smooth',block:'center'});f.classList.remove('shake');void f.offsetWidth;f.classList.add('shake')}
    }
    return ok;
  }
  form.addEventListener('input',e=>{const f=e.target.closest('.field.invalid');if(f&&!f.querySelector('.drop'))clearErr(f)});
  form.addEventListener('change',e=>{const f=e.target.closest('.field.invalid');if(f&&!f.querySelector('.drop'))clearErr(f)});

  /* ---------- 換步驟 ---------- */
  function show(n){
    const back=n<step; step=n;
    panes.forEach((p,i)=>{p.classList.toggle('active',i===n-1);p.classList.toggle('back',back)});
    stepBtns.forEach((b,i)=>{b.classList.toggle('active',i===n-1);b.classList.toggle('done',i<n-1);b.setAttribute('aria-selected',i===n-1)});
    stepper.style.setProperty('--p',(n-1)/3);
    prevBtn.hidden=n===1; nextBtn.hidden=n===4; submitBtn.hidden=n!==4;
    if(n===4) buildSummary();
    const top=$('#formShell').getBoundingClientRect().top;
    if(top<0||top>innerHeight*.5) $('#formShell').scrollIntoView({behavior:'smooth',block:'start'});
  }
  function go(n){
    if(n>step){for(let i=step;i<n;i++){if(!validate(i)){if(i!==step)show(i);return}}}
    show(n);
  }
  nextBtn.addEventListener('click',()=>go(step+1));
  prevBtn.addEventListener('click',()=>go(step-1));
  stepBtns.forEach(b=>b.addEventListener('click',()=>go(+b.dataset.go)));

  /* ---------- 確認頁摘要 ---------- */
  function buildSummary(){
    const d=collect();
    const list=a=>a.map(x=>x==='其他'?null:x).filter(Boolean);
    const aud=[...list(d.audience),d.audienceOther&&`其他：${d.audienceOther}`].filter(Boolean).join('、');
    const typ=[...list(d.types),d.typeOther&&`其他：${d.typeOther}`].filter(Boolean).join('、');
    const co=d.coauthors.length?d.coauthors.map(c=>[c.name,c.title,c.unit].filter(Boolean).join('／')).map(esc).join('<br>'):'（無）';
    const fl=(k)=>{const a=LIMITS[k].multi?files[k]:files[k]?[files[k]]:[];return a.length?a.map(f=>`${esc(f.name)}（${fmtSize(f.size)}）`).join('<br>'):'（未上傳）'};
    const block=(title,s,rows)=>`<div class="sum-block"><div class="sum-head"><h4>${title}</h4><button type="button" class="sum-edit" data-go="${s}">修改</button></div><dl>${rows.map(([k,v])=>`<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl></div>`;
    $('#summary').innerHTML=
      block('基本資料',1,[['申請單位',esc(d.unit)],['作品名稱',esc(d.title)],['投稿作者／職稱',esc(d.author+'／'+d.authorTitle)],['聯絡電話／E-mail',esc(d.phone+'／'+d.email)],['共同作者／單位',co]])+
      block('作品資訊',2,[['教學對象',esc(aud)],['作品類型',esc(typ)],['作品摘要',esc(d.abstract)],['實施期間',esc(`${roc(d.periodStart)} ～ ${roc(d.periodEnd)}`)],['學員／場次',esc(d.learners)],['實施狀態',esc(d.implStatus)],['生成式 AI',esc(d.aiUse)]])+
      block('上傳檔案',3,[['作品說明書',fl('proposal')],['教學影片',d.videoMode==='link'
        ? `雲端連結：<a href="${esc(d.videoLink)}" target="_blank" rel="noopener">${esc(d.videoLink)}</a>・片長 ${esc(d.videoLen)}<br><span class="tip">送出時不需等待影片上傳</span>`
        : fl('video')+(videoDur?`・片長 ${fmtDur(videoDur)}`:'')+(etaSec()?`<br><span class="tip">預估上傳時間 ${fmtEta(etaSec())}</span>`:'')]]);
    $('#summary').querySelectorAll('.sum-edit').forEach(b=>b.addEventListener('click',()=>show(+b.dataset.go)));
  }

  /* ---------- 草稿自動儲存（只存文字，不存檔案） ---------- */
  const DKEY='cti116_draft_v1', draftEl=$('#draftState');
  let draftT;
  function saveDraft(){
    clearTimeout(draftT);
    draftT=setTimeout(()=>{try{
      const d=collect(); delete d.agreements; delete d.signature;
      localStorage.setItem(DKEY,JSON.stringify(d));
      const t=new Date(); draftEl.textContent=`草稿已自動儲存於此瀏覽器（${String(t.getHours()).padStart(2,'0')}:${String(t.getMinutes()).padStart(2,'0')}）`;
    }catch(e){}},500);
  }
  form.addEventListener('input',saveDraft); form.addEventListener('change',saveDraft);
  function restoreDraft(){
    let d; try{d=JSON.parse(localStorage.getItem(DKEY)||'null')}catch(e){}
    if(!d||CLOSED) return;
    ['unit','title','author','authorTitle','phone','email','audienceOther','typeOther','abstract','periodStart','periodEnd','learners','videoLink','videoLen'].forEach(k=>{if(d[k]!=null&&E[k])E[k].value=d[k]});
    (d.audience||[]).forEach(v=>{const i=form.querySelector(`[name=audience][value="${CSS.escape(v)}"]`);if(i)i.checked=true});
    (d.types||[]).forEach(v=>{const i=form.querySelector(`[name=types][value="${CSS.escape(v)}"]`);if(i)i.checked=true});
    ['implStatus','aiUse','videoMode'].forEach(n=>{if(d[n]){const i=form.querySelector(`[name=${n}][value="${CSS.escape(d[n])}"]`);if(i)i.checked=true}});
    (d.coauthors||[]).forEach(c=>addCo(c));
    syncOthers(); updCount(); applyVmode();
    draftEl.innerHTML='已載入上次未送出的草稿・<button type="button" id="clearDraft">清除重填</button>';
    $('#clearDraft').addEventListener('click',()=>{if(confirm('確定要清除已填寫的內容嗎？'))resetForm()});
  }
  function resetForm(){
    form.reset(); coList.innerHTML=''; toggleAddCo();
    Object.keys(files).forEach(k=>files[k]=LIMITS[k].multi?[]:null); videoDur=null;
    Object.keys(files).forEach(renderFiles);
    form.querySelectorAll('.field.invalid').forEach(clearErr);
    try{localStorage.removeItem(DKEY)}catch(e){}
    syncOthers(); updCount(); applyVmode(); draftEl.textContent=''; show(1);
  }
  restoreDraft();

  /* ---------- 列印已填好的報名表（附件二） ---------- */
  function printForm(id,when){
    const d=collect(), B=on=>on?'■':'□';
    const opt=(arr,vals)=>arr.map(v=>`${B(vals.includes(v))} ${esc(v)}`).join('　');
    const aud=d.audience, typ=d.types;
    const co=d.coauthors.length?d.coauthors.map(c=>esc([c.name,c.title].filter(Boolean).join(' ')+(c.unit?`／${c.unit}`:''))).join('；'):'（無）';
    const t=when||new Date();
    const names=[d.author,...d.coauthors.map(c=>c.name)].filter(Boolean).map(esc).join('、');
    $('#printSheet').innerHTML=`
      <div class="ps-top"><span>附件二 ／ 參賽者填寫</span><span>奇美醫院 ／ 臨床技能中心</span></div>
      <h1>116 年度臨床創新教學競賽報名表</h1>
      ${id?`<p class="ps-id">報名編號：${esc(id)}</p>`:'<p class="ps-id ps-pre">預覽（尚未送出）</p>'}
      <table>
        <tr><th>申請單位</th><td>${esc(d.unit)}</td></tr>
        <tr><th>作品名稱</th><td>${esc(d.title)}</td></tr>
        <tr><th>投稿作者／職稱</th><td>${esc(d.author)}／${esc(d.authorTitle)}</td></tr>
        <tr><th>聯絡電話／E-mail</th><td>${esc(d.phone)}／${esc(d.email)}</td></tr>
        <tr><th>共同作者／單位</th><td>${co}</td></tr>
        <tr><th>教學對象</th><td>${opt(['UGY','PGY','住院醫師','畢業後醫事人員'],aud)}<br>${opt(['臨床教師'],aud)}　${B(aud.includes('其他'))} 其他：<u>${esc(d.audienceOther)||'　　　　　　'}</u></td></tr>
        <tr><th>作品類型（可複選）</th><td>${opt(['AI及數位科技教學','遊戲化與互動教學'],typ)}<br>${opt(['創新教材與教具','創新教學與評量方法'],typ)}<br>${B(typ.includes('其他'))} 其他：<u>${esc(d.typeOther)||'　　　　　　'}</u></td></tr>
        <tr><th>作品摘要（150字內）</th><td class="ps-abs">${esc(d.abstract)}</td></tr>
        <tr><th>實際應用情形</th><td>實施期間：<u>${esc(roc(d.periodStart))} ～ ${esc(roc(d.periodEnd))}</u>　學員／場次：<u>${esc(d.learners)}</u><br>${B(d.implStatus==='已正式實施')} 已正式實施　${B(d.implStatus==='已完成小規模試行')} 已完成小規模試行</td></tr>
        <tr><th>繳交資料確認</th><td>■ 報名表（線上填寫）　■ 作品說明書（含實際應用佐證）<br>■ 教學影片（必繳${d.videoMode==='link'?'，以雲端連結繳交':''}）</td></tr>
      </table>
      <h2>同意書</h2>
      <p class="ps-consent">本人及共同作者確認作品及教學影片之原創性與相關授權，並同意本院於保留作者署名之前提下，將作品及影片用於非營利院內教學及成果交流；如需對外公開、投稿或另行利用，依相關規範及授權辦理。</p>
      <p class="ps-sign">作者／共同作者：${names}　　線上確認簽名：${esc(d.signature)||'（送出時填寫）'}</p>
      <p>日期：民國 ${t.getFullYear()-1911} 年 ${t.getMonth()+1} 月 ${t.getDate()} 日</p>
      <h2>初步審核結果（此欄由臨床技能中心填寫）</h2>
      <table>
        <tr><th>受理日期</th><td>民國＿＿＿＿年＿＿＿＿月＿＿＿＿日</td></tr>
        <tr><th>初步審核結果</th><td>□ 同意受理，列入評審案件。<br>□ 待補件，補件項目：＿＿＿＿＿＿＿＿＿＿＿＿＿＿<br>□ 不同意受理，原因：＿＿＿＿＿＿＿＿＿＿＿＿＿＿</td></tr>
      </table>
      <p class="ps-note">本表由線上報名系統依填寫內容自動產生，免親筆簽名。列印時可選擇「另存為 PDF」留存。</p>`;
    // 「另存為 PDF」時的預設檔名：116年度臨床創新教學競賽－單位－作者－報名編號
    const fname=['116年度臨床創新教學競賽',d.unit,d.author,id||'預覽'].filter(Boolean).join('－').replace(/[\\/:*?"<>|]+/g,'_');
    if(!pageTitle) pageTitle=document.title;
    document.title=fname;
    document.body.classList.add('printing');
    setTimeout(()=>{window.print()},60);
  }
  let pageTitle=null;
  window.addEventListener('afterprint',()=>{document.body.classList.remove('printing');if(pageTitle){document.title=pageTitle;pageTitle=null}});
  $('#printBtn').addEventListener('click',()=>printForm());

  /* ---------- 上傳視窗 ---------- */
  const ov=$('#upOverlay'), upList=$('#upList');
  let run=null, busy=false;
  function openOverlay(items){
    ov.hidden=false; ov.classList.remove('ok','fail'); $('#upErr').hidden=true;
    $('#upTitle').textContent='正在上傳報名資料'; $('#upSub').textContent='請勿關閉或重新整理此頁面';
    upList.innerHTML=items.map(([k,f],i)=>`<li data-i="${i}"><span class="nm"><small>${esc(LIMITS[k].label)}</small>${esc(f.name)}</span><span class="pc">等待中</span><div class="bar"><span></span></div></li>`).join('');
    document.body.style.overflow='hidden';
  }
  function closeOverlay(){ov.hidden=true;document.body.style.overflow=''}
  function setProgress(items,sent){
    const total=items.reduce((s,[,f])=>s+f.size,0), done=sent.reduce((s,b)=>s+b,0), r=total?done/total:0;
    $('#upBar').style.transform=`scaleX(${r})`; $('#upPct').textContent=Math.floor(r*100)+'%';
    $('#upBytes').textContent=`${fmtSize(done)} / ${fmtSize(total)}`;
    const now=Date.now(); run.samples=(run.samples||[]).filter(x=>now-x[0]<15000); run.samples.push([now,done]);
    const s0=run.samples[0], dt=(now-s0[0])/1000, rate=dt>2?(done-s0[1])/dt:0;
    if(rate>0&&r<1){const left=(total-done)/rate, m=Math.floor(left/60), sec=Math.round(left%60);
      $('#upSpeed').textContent=`上傳速度 ${fmtSize(rate)}/秒・預估剩餘 ${m?m+' 分 ':''}${sec} 秒`}
    else if(r<1) $('#upSpeed').textContent='計算上傳速度中…'; else $('#upSpeed').textContent='';
    const um=$('#upMode'); um.hidden=DEMO;
    if(run.mode==='relay'){um.className='up-mode';um.textContent='傳輸方式：備援傳輸（經伺服器轉傳，速度較慢）'}
    else if(run.directOK||run.directSeen){um.className='up-mode ok';um.textContent='傳輸方式：直接上傳至雲端硬碟（速度取決於您的網路上傳頻寬）'}
    else um.hidden=true;
    items.forEach(([,f],i)=>{const li=upList.children[i];if(!li)return;const p=f.size?sent[i]/f.size:0;
      li.querySelector('.bar span').style.transform=`scaleX(${p})`;
      if(p>=1){li.classList.add('done');li.querySelector('.pc').textContent='完成 ✓'}else if(sent[i]>0)li.querySelector('.pc').textContent=Math.floor(p*100)+'%'});
  }
  function fail(err){
    ov.classList.add('fail'); $('#upTitle').textContent='上傳未完成'; $('#upSub').textContent='已上傳的檔案會保留，重新嘗試時會從中斷處繼續。';
    $('#upErrMsg').textContent=err&&err.message?err.message:'網路連線發生問題'; $('#upErr').hidden=false;
  }
  $('#upClose').addEventListener('click',()=>{closeOverlay();busy=false});
  $('#upRetry').addEventListener('click',()=>{$('#upErr').hidden=true;ov.classList.remove('fail');$('#upTitle').textContent='正在上傳報名資料';$('#upSub').textContent='請勿關閉或重新整理此頁面';execute()});
  window.addEventListener('beforeunload',e=>{if(busy){e.preventDefault();e.returnValue=''}});

  /* ---------- 與雲端（Google Apps Script）溝通 ---------- */
  async function api(action,payload){
    let r;
    try{ r=await fetch(CONFIG.submitEndpoint,{method:'POST',body:JSON.stringify(Object.assign({action},payload))}) }
    catch(e){ throw Object.assign(new Error('無法連線到報名伺服器，請檢查網路後再試一次。'),{network:true}) }
    let j; try{ j=await r.json() }catch(e){ throw new Error('報名伺服器回應異常，請稍後再試。') }
    if(!j.ok) throw Object.assign(new Error(j.error||'報名伺服器發生錯誤'),{server:true});
    return j;
  }
  const DIRECT_CHUNK=256*MB, RELAY_CHUNK=8*MB;   // 須為 256KB 的倍數；直傳用大區塊，幾乎一次傳完，速度最快
  function putChunk(url,blob,start,total,onBytes){
    return new Promise((res,rej)=>{
      const x=new XMLHttpRequest(); x.open('PUT',url);
      const end=start+blob.size-1;
      if(blob.size) x.setRequestHeader('Content-Range',`bytes ${start}-${end}/${total}`);
      else x.setRequestHeader('Content-Range',`bytes */${total}`);
      x.upload.onprogress=e=>{if(e.loaded>0&&run)run.directSeen=true;onBytes&&onBytes(start+e.loaded)};
      x.onload=()=>{
        if(x.status===308){const rg=x.getResponseHeader('Range');res({next:rg?+rg.split('-')[1]+1:(blob.size?end+1:0)})}
        else if(x.status===200||x.status===201){let id;try{id=JSON.parse(x.responseText).id}catch(e){}res({done:true,fileId:id})}
        else rej(new Error(`上傳失敗（HTTP ${x.status}）`));
      };
      x.onerror=()=>rej(Object.assign(new Error('上傳連線中斷'),{network:true}));
      x.send(blob.size?blob:null);
    });
  }
  const toB64=blob=>new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(String(r.result).split(',')[1]||'');r.onerror=()=>rej(new Error('讀取檔案失敗'));r.readAsDataURL(blob)});
  async function uploadStatus(url,total){
    return run.mode==='relay'
      ? api('relayStatus',{id:run.id,token:run.token,uploadUrl:url,total})
      : putChunk(url,new Blob([]),0,total);
  }
  async function uploadOne(i,kind,f,onBytes){
    if(!run.urls[i]) run.urls[i]=(await api('createUpload',{id:run.id,token:run.token,kind,name:f.name,mimeType:f.type||'application/octet-stream',size:f.size,origin:location.origin})).uploadUrl;
    const url=run.urls[i]; let off=0, fails=0;
    if(run.started[i]){ const st=await uploadStatus(url,f.size).catch(()=>null); if(st&&st.done){onBytes(f.size);return} if(st&&typeof st.next==='number') off=st.next }
    run.started[i]=true;
    while(true){
      const relay=run.mode==='relay', end=Math.min(off+(relay?RELAY_CHUNK:DIRECT_CHUNK),f.size), blob=f.slice(off,end);
      let r;
      try{
        r=relay ? await api('relayChunk',{id:run.id,token:run.token,uploadUrl:url,start:off,total:f.size,data:await toB64(blob)})
                : await putChunk(url,blob,off,f.size,onBytes);
        if(!relay) run.directOK=true; fails=0;
      }catch(e){
        if(e.server&&relay) throw e;
        if(!relay&&e.network&&!run.directOK){ run.mode='relay' }        // 瀏覽器無法直傳時，改由伺服器轉傳
        else if(++fails>5) throw e;
        else await sleep(1200*fails);
        const st=await uploadStatus(url,f.size).catch(()=>null);
        if(st&&st.done){onBytes(f.size);return}
        if(st&&typeof st.next==='number') off=st.next;
        continue;
      }
      if(r.done){onBytes(f.size);return}
      off=r.next; onBytes(off);
    }
  }
  async function execute(){
    busy=true;
    const {data,items}=run, sent=items.map((_,i)=>run.finished[i]?items[i][1].size:0);
    setProgress(items,sent);
    try{
      if(DEMO){
        for(let i=0;i<items.length;i++){ if(run.finished[i]) continue;
          const steps=24; for(let s=1;s<=steps;s++){ await sleep(45); sent[i]=items[i][1].size*s/steps; setProgress(items,sent) }
          run.finished[i]=true }
        run.id=run.id||('DEMO-'+String(Math.floor(Math.random()*900)+100));
      }else{
        if(!run.id){ const r=await api('init',{data,videoDuration:data.videoMode==='link'?parseLen(data.videoLen):videoDur,files:items.map(([k,f])=>({kind:k,name:f.name,size:f.size,type:f.type}))}); run.id=r.id; run.token=r.token }
        for(let i=0;i<items.length;i++){ if(run.finished[i]) continue;
          const [k,f]=items[i]; upList.children[i].querySelector('.pc').textContent='上傳中';
          await uploadOne(i,k,f,b=>{sent[i]=Math.min(b,f.size);setProgress(items,sent)});
          sent[i]=f.size; run.finished[i]=true; setProgress(items,sent);
        }
        $('#upSub').textContent='正在建立報名紀錄…';
        await api('finalize',{id:run.id,token:run.token});
      }
      ov.classList.add('ok'); $('#upTitle').textContent='上傳完成'; $('#upSub').textContent='';
      await sleep(700); closeOverlay(); busy=false; success();
    }catch(err){ busy=false; fail(err) }
  }
  form.addEventListener('submit',e=>{
    e.preventDefault(); if(CLOSED||busy) return;
    for(let i=1;i<=4;i++){ if(!validate(i)){ if(i!==step) show(i); return } }
    const data=collect();
    const items=data.videoMode==='link'?[['proposal',files.proposal]]:[['proposal',files.proposal],['video',files.video]];
    run={data,items,id:null,token:null,mode:'direct',directOK:false,urls:[],started:[],finished:[]};
    openOverlay(items); execute();
  });

  /* ---------- 完成 ---------- */
  function success(){
    const id=run.id; run.when=new Date();
    form.hidden=true; stepper.hidden=true; $('#donePane').hidden=false;
    $('#doneId').textContent=id;
    $('#doneMsg').textContent=DEMO
      ? '（預覽模式）這是模擬結果，資料並未真正送出。連接雲端硬碟後，資料會存入主辦單位的雲端硬碟，並寄送確認信。'
      : `報名表已存入主辦單位雲端硬碟，確認信（附報名表 PDF）已寄至 ${run.data.email}。如需修改報名資料，請來信 ${CONFIG.email} 或洽分機 57425，並註明報名編號。`;
    try{localStorage.removeItem(DKEY)}catch(e){}
    $('#formShell').scrollIntoView({behavior:'smooth',block:'start'});
  }
  $('#donePrint').addEventListener('click',()=>printForm(run&&run.id,run&&run.when));
  $('#doneAgain').addEventListener('click',()=>{
    $('#donePane').hidden=true; form.hidden=false; stepper.hidden=false; run=null; resetForm();
  });
})();
