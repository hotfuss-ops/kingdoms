/* Multiplayer lobby client. No local gameplay simulation is started here. */
(() => {
  'use strict';
  const API = 'https://kingdoms.swkraths89.workers.dev';
  const KEY = 'kingdoms-multiplayer-sessions-v1';
  const kingdoms = {sol:'Solgard',alder:'Alderhold',frost:'Frostmere'};
  const by = id => document.getElementById(id);
  const el = (tag,text,cls) => {const e=document.createElement(tag);if(text)e.textContent=text;if(cls)e.className=cls;return e;};
  let active=null, view=null, generation=0, busy=false, timer=null, mode='';
  const panel=by('menuMultiplayer'), home=by('menuHome'), cont=by('menuContinue');
  const status=by('multiplayerStatus'), body=by('multiplayerBody');
  let sessions={};
  try {const saved=JSON.parse(localStorage.getItem(KEY)||'{}');if(saved&&typeof saved==='object'&&!Array.isArray(saved))sessions=saved;}catch{}
  const validId=id=>typeof id==='string'&&/^[a-f0-9]{32}$/i.test(id);
  const validSession=s=>s&&validId(s.id)&&typeof s.token==='string'&&/^[0-9a-f-]{72}$/i.test(s.token);
  function persist(){try{localStorage.setItem(KEY,JSON.stringify(sessions));return true;}catch{return false;}}
  function message(t){status.textContent=t||'';}
  function action(label,fn,disabled=false){const b=el('button',label,'action secondary');b.type='button';b.disabled=disabled;b.addEventListener('click',fn);return b;}
  function inviteId(input){
    const s=input.trim();if(validId(s))return s.toLowerCase();
    try {const id=new URL(s).searchParams.get('game');return validId(id)?id.toLowerCase():null;}catch{return null;}
  }
  function invitation(id){const u=new URL(location.href);u.search='';u.hash='';u.searchParams.set('game',id);return u.href;}
  async function request(path,{method='GET',token, data}={}){
    const headers={};if(token)headers.Authorization='Bearer '+token;
    if(data!==undefined)headers['Content-Type']='application/json';
    const controller=new AbortController();const timeout=setTimeout(()=>controller.abort(),12000);
    try{
      const response=await fetch(API+path,{method,headers,body:data===undefined?undefined:JSON.stringify(data),signal:controller.signal,cache:'no-store'});
      const result=await response.json().catch(()=>null);
      if(!response.ok||!result){const e=new Error(result?.error?.message||('Server returned HTTP '+response.status+'.'));e.code=result?.error?.code;e.status=response.status;throw e;}
      return result;
    }finally{clearTimeout(timeout);}
  }
  function stop(){generation++;clearTimeout(timer);timer=null;busy=false;active=null;view=null;}
  function back(){stop();panel.hidden=true;mode='';menuPage('home');}
  function show(which,id=''){
    stop();mode=which;home.hidden=true;cont.hidden=true;panel.hidden=false;body.replaceChildren();message('');
    by('multiplayerTitle').textContent=which==='host'?'Host game':which==='join'?'Join game':'Multiplayer campaigns';
    if(which==='resume'){renderSessions();return;}
    const form=el('form');form.className='menu-actions';
    const name=el('input');name.required=true;name.maxLength=32;name.placeholder='Player name';name.autocomplete='nickname';name.setAttribute('aria-label','Player name');
    form.append(el('label','Player name'),name);
    let code;
    if(which==='join'){code=el('input');code.required=true;code.placeholder='Invitation link or campaign code';code.value=id;code.setAttribute('aria-label','Campaign code');form.append(el('label','Campaign code or invitation link'),code);}
    const submit=el('button',which==='host'?'Create lobby':'Join lobby','action');submit.type='submit';form.append(submit);
    form.addEventListener('submit',async e=>{
      e.preventDefault();if(busy)return;
      const player=name.value.trim();if(!player||player.length>32){message('Enter a player name of 1–32 characters.');return;}
      const gameId=which==='join'?inviteId(code.value):null;
      if(which==='join'&&!gameId){message('Enter a valid invitation link or campaign code.');return;}
      if(gameId&&validSession(sessions[gameId])){await resume(gameId);return;}
      const g=generation;busy=true;submit.disabled=true;message('Connecting…');
      try{
        const result=await request(which==='host'?'/api/games':'/api/games/'+gameId+'/join',{method:'POST',data:{name:player}});
        const s={id:result.lobby.id,token:result.sessionToken,name:player};
        if(!validSession(s))throw Error('Invalid session returned by server.');
        sessions[s.id]=s;const saved=persist();
        if(g!==generation)return;
        active=s;view=result.lobby;mode='lobby';renderLobby();message(saved?'':'Browser could not save your session. Keep this tab open.');poll();
      }catch(e){if(g===generation)message(e.message==='Failed to fetch'?'Cannot connect to the multiplayer API. Check the Worker deployment and CORS settings.':e.message);}
      finally{if(g===generation){busy=false;submit.disabled=false;}}
    });
    body.append(form);
  }
  function renderSessions(){
    const items=Object.values(sessions).filter(validSession);
    if(!items.length){body.append(el('p','No multiplayer campaigns saved in this browser.','muted'));return;}
    for(const s of items){
      const row=el('div','','save-row'), detail=el('div','','save-detail');
      detail.append(el('strong',s.name||'Campaign'),el('small',s.id));
      row.append(detail,action('Reconnect',()=>resume(s.id)),action('Forget',()=>{if(confirm('Forget this local session? You will lose access to this player unless you have another saved session.')){delete sessions[s.id];persist();body.replaceChildren();renderSessions();}}));body.append(row);
    }
  }
  async function resume(id){
    if(busy||!validSession(sessions[id]))return;const g=generation;busy=true;message('Reconnecting…');
    try{const s=sessions[id];const next=await request('/api/games/'+id,{token:s.token});if(g!==generation)return;active=s;view=next;mode='lobby';renderLobby();message('');poll();}
    catch(e){if(g===generation)message(e.message);}
    finally{if(g===generation)busy=false;}
  }
  function renderLobby(){
    if(!active||!view||mode!=='lobby')return;
    by('multiplayerTitle').textContent='Campaign lobby';body.replaceChildren();
    const me=view.players.find(p=>p.id===view.me);
    body.append(el('p',view.players.length+' / 3 players · '+(view.status==='lobby'?'Waiting in lobby':view.status),'muted'));
    const invite=el('input');invite.readOnly=true;invite.value=invitation(active.id);invite.setAttribute('aria-label','Invitation link');
    body.append(el('label','Share invitation link'),invite,action('Copy invitation',async()=>{try{await navigator.clipboard.writeText(invite.value);message('Invitation copied.');}catch{invite.select();message('Copy the selected invitation link.');}}));
    const seats=el('div','','menu-actions');
    for(const [id,name] of Object.entries(kingdoms)){
      const owner=view.players.find(p=>p.kingdom===id);
      const b=action(name+' — '+(owner?(owner.id===view.me?'Your kingdom':owner.name):'Available'),()=>command('claim',{kingdom:id}),view.status!=='lobby'||!!owner&&owner.id!==view.me);
      if(owner?.id===view.me)b.setAttribute('aria-pressed','true');seats.append(b);
    }
    body.append(el('h3','Choose your kingdom'),seats);
    if(me?.kingdom&&view.status==='lobby')body.append(action('Release kingdom',()=>command('claim',{kingdom:null})));
    const list=el('div','','menu-actions');for(const p of view.players)list.append(el('p',p.name+(p.id===view.hostId?' (host)':'')+' · '+(kingdoms[p.kingdom]||'Selecting kingdom')));
    body.append(el('h3','Players'),list);
    // Keep the game-start gate closed until the authoritative engine is implemented.
    if(view.me===view.hostId)body.append(action('Start campaign — engine pending',()=>{},true));
    body.append(el('p','Lobby is live. Shared gameplay is not enabled yet. You can reconnect to this campaign from the main menu.','menu-note'));
  }
  async function command(kind,data){
    if(!active||busy)return;const g=generation,s=active;busy=true;message('');
    try{const next=await request('/api/games/'+s.id+'/'+kind,{method:'POST',token:s.token,data});if(g===generation){view=next;renderLobby();}}
    catch(e){if(g===generation)message(e.message);}
    finally{if(g===generation)busy=false;}
  }
  function poll(){
    clearTimeout(timer);const g=generation;
    timer=setTimeout(async()=>{
      if(g!==generation||!active||mode!=='lobby')return;
      if(!busy&&!document.hidden){busy=true;try{const next=await request('/api/games/'+active.id,{token:active.token});if(g!==generation)return;if(!view||next.revision!==view.revision){view=next;renderLobby();}}
      catch(e){if(g===generation)message('Refresh failed: '+e.message);}
      finally{if(g===generation)busy=false;}}
      if(g===generation)poll();
    },5000);
  }
  window.Multiplayer={show,back};
  const id=new URL(location.href).searchParams.get('game');
  if(validId(id))show('join',id.toLowerCase());
})();
