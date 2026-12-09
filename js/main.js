/* =========================================================
   頁面互動：選單、倒數、海報放大、回到頁首、捲動動畫
   ========================================================= */
(function(){
  // 行動版選單
  const btn=document.getElementById('menuBtn'), menu=document.getElementById('menu');
  btn.addEventListener('click',()=>{const o=menu.classList.toggle('open');btn.setAttribute('aria-expanded',o)});
  menu.querySelectorAll('a').forEach(a=>a.addEventListener('click',()=>menu.classList.remove('open')));

  // 海報放大檢視
  const pbox=document.getElementById('posterBox');
  const openBox=()=>{pbox.showModal?pbox.showModal():pbox.setAttribute('open','')};
  document.querySelectorAll('#posterOpen,.js-poster-open').forEach(b=>b.addEventListener('click',openBox));
  const closeBox=()=>{pbox.classList.add('closing');setTimeout(()=>{pbox.classList.remove('closing');pbox.close?pbox.close():pbox.removeAttribute('open')},220)};
  document.getElementById('posterClose').addEventListener('click',closeBox);
  pbox.addEventListener('click',e=>{if(e.target===pbox)closeBox()});
  pbox.addEventListener('cancel',e=>{e.preventDefault();closeBox()});
  pbox.querySelector('.pb-dl').href=CONFIG.posterUrl;

  // 回到頁首
  const toTop=document.getElementById('toTop'), ring=toTop.querySelector('.ring circle');
  toTop.addEventListener('click',()=>scrollTo({top:0,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'}));

  // 倒數計時（數字變動時翻動）
  const cd=document.getElementById('countdown'), end=new Date(CONFIG.deadline).getTime();
  let cells=null;
  function tick(){
    const d=end-Date.now();
    if(d<=0){cd.innerHTML='<span class="cell"><span class="num">已截止</span><span class="lbl">感謝踴躍投稿</span></span>';return}
    const v=[Math.floor(d/864e5),Math.floor(d%864e5/36e5),Math.floor(d%36e5/6e4),Math.floor(d%6e4/1e3)].map(n=>String(n).padStart(2,'0'));
    if(!cells){cd.innerHTML='<span style="font-size:14px">距離截止還有</span>'+['天','時','分','秒'].map(l=>`<span class="cell"><span class="num"></span><span class="lbl">${l}</span></span>`).join('');cells=[...cd.querySelectorAll('.num')]}
    cells.forEach((c,i)=>{if(c.textContent!==v[i]){c.textContent=v[i];c.classList.remove('tick');void c.offsetWidth;c.classList.add('tick')}});
  }
  tick(); setInterval(tick,1000);
  const days=Math.ceil((end-Date.now())/864e5), ad=document.getElementById('aboutDays');
  if(ad) ad.innerHTML=days>0?`自公告日起收件・距離截止還有 <b>${days}</b> 天`:'收件已截止，感謝踴躍投稿。';

  // 複製
  document.querySelectorAll('.copy').forEach(b=>b.addEventListener('click',async()=>{
    const t=document.getElementById(b.dataset.copy).textContent, label=b.textContent;
    try{await navigator.clipboard.writeText(t)}catch(e){const r=document.createRange();r.selectNodeContents(document.getElementById(b.dataset.copy));getSelection().removeAllRanges();getSelection().addRange(r);document.execCommand('copy')}
    b.textContent='已複製 ✓';b.classList.add('ok');setTimeout(()=>{b.textContent=label;b.classList.remove('ok')},1600);
  }));

  const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fine=matchMedia('(pointer: fine)').matches;

  // 同一層的 .reveal 依序錯開出場
  const order=new Map();
  document.querySelectorAll('.reveal').forEach(el=>{
    const p=el.parentElement, i=order.get(p)||0; order.set(p,i+1);
    el.style.setProperty('--rd',(Math.min(i,6)*0.09)+'s');
    const m=el.querySelector('.meter span'); if(m) m.style.transitionDelay=(Math.min(i,6)*0.09+0.3)+'s';
  });
  // 入場完成後加上 settled，讓 hover 反應更即時
  document.addEventListener('transitionend',e=>{
    const t=e.target;
    if(t.classList&&t.classList.contains('reveal')&&t.classList.contains('in')&&e.propertyName==='opacity'){t.style.setProperty('--rd','0s');t.classList.add('settled')}
  });

  // 數字跳動
  const fmt=n=>n.toLocaleString('en-US');
  const counts=[...document.querySelectorAll('.count')];
  if(!reduce){
    counts.forEach(el=>el.textContent='0');
    const cio=new IntersectionObserver(es=>es.forEach(e=>{
      if(!e.isIntersecting) return; cio.unobserve(e.target);
      const el=e.target, to=+el.dataset.to, t0=performance.now()+250, dur=1700;
      (function f(t){const p=Math.max(0,Math.min(1,(t-t0)/dur)), k=1-Math.pow(1-p,4);
        el.textContent=fmt(Math.round(to*k)); if(p<1) requestAnimationFrame(f)})(performance.now());
    }),{threshold:.6});
    counts.forEach(el=>cio.observe(el));
  }

  // 捲動：進度條、導覽列陰影、目前區段指示、背景視差
  const bar=document.getElementById('progress'), nav=document.querySelector('.nav'), hero=document.querySelector('.hero');
  const links=[...document.querySelectorAll('#menu a')], ink=document.querySelector('#menu .ink');
  const secs=links.map(a=>document.querySelector(a.getAttribute('href')));
  let ticking=false;
  function onScroll(){
    ticking=false;
    const y=scrollY, h=document.documentElement.scrollHeight-innerHeight;
    bar.style.transform=`scaleX(${h>0?Math.min(1,y/h):0})`;
    nav.classList.toggle('scrolled',y>10);
    toTop.classList.toggle('show',y>innerHeight*.6);
    ring.style.strokeDashoffset=(1-(h>0?Math.min(1,y/h):0)).toFixed(3);
    if(!reduce && y<innerHeight*1.3) hero.style.setProperty('--sy',(y*.18).toFixed(1));
    let cur=-1; secs.forEach((s,i)=>{if(s&&s.getBoundingClientRect().top<innerHeight*.35) cur=i});
    links.forEach((a,i)=>a.classList.toggle('active',i===cur));
    if(cur>=0&&ink){const a=links[cur]; ink.style.width=(a.offsetWidth-24)+'px'; ink.style.transform=`translateX(${a.offsetLeft+12}px)`; ink.style.opacity=1}
    else if(ink) ink.style.opacity=0;
  }
  addEventListener('scroll',()=>{if(!ticking){ticking=true;requestAnimationFrame(onScroll)}},{passive:true});
  addEventListener('resize',onScroll); onScroll();

  // 主視覺插畫：滑鼠視差（帶慣性）
  const art=document.querySelector('.hero-art'), layers=[...document.querySelectorAll('.px')];
  if(!reduce&&fine&&art){
    let tx=0,ty=0,cx=0,cy=0,run=false;
    const kick=()=>{if(!run){run=true;requestAnimationFrame(loop)}};
    hero.addEventListener('pointermove',e=>{const r=art.getBoundingClientRect();
      tx=(e.clientX-(r.left+r.width/2))/r.width; ty=(e.clientY-(r.top+r.height/2))/r.height; kick()});
    hero.addEventListener('pointerleave',()=>{tx=0;ty=0;kick()});
    function loop(){
      cx+=(tx-cx)*.07; cy+=(ty-cy)*.07;
      layers.forEach(l=>{const d=+l.dataset.depth; l.style.transform=`translate(${(-cx*d).toFixed(2)}px,${(-cy*d).toFixed(2)}px)`});
      if(Math.abs(tx-cx)>.0005||Math.abs(ty-cy)>.0005) requestAnimationFrame(loop); else run=false;
    }
  }

  // 卡片 3D 傾斜
  if(!reduce&&fine){
    document.querySelectorAll('.cat,.astep').forEach(c=>{
      c.addEventListener('pointermove',e=>{
        if(!c.classList.contains('settled')) return;
        const r=c.getBoundingClientRect(), x=(e.clientX-r.left)/r.width-.5, y=(e.clientY-r.top)/r.height-.5;
        c.style.transform=`perspective(900px) rotateX(${(-y*8).toFixed(2)}deg) rotateY(${(x*10).toFixed(2)}deg) translateY(-6px)`;
      });
      c.addEventListener('pointerleave',()=>{c.style.transform=''});
    });
  }

  // FAQ 平滑展開／收合
  document.querySelectorAll('#faq details').forEach(d=>{
    const sm=d.querySelector('summary'), ans=d.querySelector('.ans');
    sm.addEventListener('click',e=>{
      if(reduce||!ans.animate) return;
      e.preventDefault(); if(d.dataset.busy) return; d.dataset.busy=1;
      const opt={duration:480,easing:'cubic-bezier(.22,1,.36,1)'};
      if(!d.open){d.open=true; const h=ans.scrollHeight;
        ans.animate([{height:'0px',opacity:0,transform:'translateY(-6px)'},{height:h+'px',opacity:1,transform:'none'}],opt).onfinish=()=>delete d.dataset.busy;
      }else{const h=ans.scrollHeight;
        ans.animate([{height:h+'px',opacity:1},{height:'0px',opacity:0}],{...opt,duration:360}).onfinish=()=>{d.open=false;delete d.dataset.busy};
      }
    });
  });

  // 捲動淡入＋評分條動畫
  const io=new IntersectionObserver(es=>es.forEach(e=>{
    if(e.isIntersecting){e.target.classList.add('in');e.target.querySelectorAll('.meter span').forEach(s=>s.style.width=(s.dataset.w*5)+'%');io.unobserve(e.target)}
  }),{threshold:.12,rootMargin:'0px 0px -6% 0px'});
  document.querySelectorAll('.reveal').forEach(el=>io.observe(el));
})();
