/* Multiplayer lobby client. No local gameplay simulation is started here. */
(() => {
  'use strict';
  const WORKER = 'https://kingdoms.swkraths89.workers.dev';
  const API = location.origin===WORKER?'':WORKER;
  const KEY = 'kingdoms-multiplayer-sessions-v1';
  const JOIN_KEY='kingdoms-pending-join-v1';
  const pendingJoins=new Map();
  const kingdoms = {sol:'Solgard',alder:'Alderhold',frost:'Frostmere'};
  const by = id => document.getElementById(id);
  const el = (tag,text,cls) => {const e=document.createElement(tag);if(text)e.textContent=text;if(cls)e.className=cls;return e;};
  let active=null, view=null, generation=0, busy=false, timer=null, mode='', gameplay=false, checkedHealth=false, commandBusy=false, pollInFlight=false;
  let synced=null,syncToken=null,syncEpoch=0,localRevision=0,failures=0,syncMono=0;
  // New unseen movements can appear at any time: never assume an empty map is safe.
  const GAMEPLAY_POLL=15*60*1000;
  function livePollDelay(snapshot,elapsed=0,errors=0){
    if(errors)return Math.min(120000,15000*2**Math.min(errors-1,3));
    if(!snapshot)return 2000;
    const now=snapshot.serverNow+Math.max(0,elapsed);
    const orders=snapshot.orders||[];
    let delay=GAMEPLAY_POLL;
    // Wake shortly after our known construction/movement completions or hourly tick.
    // Never use undisclosed enemy orders to set polling cadence.
    for(const due of [snapshot.nextTick,...orders.map(o=>o.end)])if(Number.isFinite(due)&&due>snapshot.serverNow)delay=Math.min(delay,Math.max(2000,due-now+1000));
    return delay;
  }
  const panel=by('menuMultiplayer'), home=by('menuHome'), cont=by('menuContinue');
  const status=by('multiplayerStatus'), body=by('multiplayerBody');
  let sessions={};
  try {const saved=JSON.parse(localStorage.getItem(KEY)||'{}');if(saved&&typeof saved==='object'&&!Array.isArray(saved))sessions=saved;}catch{}
  const validCode=code=>typeof code==='string'&&/^\d{5}$/.test(code);
  const validId=id=>typeof id==='string'&&/^[a-f0-9]{32}$/i.test(id);
  const validSession=s=>s&&validId(s.id)&&typeof s.token==='string'&&/^[0-9a-f-]{72}$/i.test(s.token);
  function persist(){try{localStorage.setItem(KEY,JSON.stringify(sessions));return true;}catch{return false;}}
  function message(t){status.textContent=t||'';status.hidden=!t;}
  function pendingJoin(key){
    let saved=pendingJoins.get(key);
    try{saved=saved||JSON.parse(localStorage.getItem(JOIN_KEY)||'{}')[key];}catch{}
    if(!saved||!(/^[0-9a-f-]{72}$/i.test(saved.token))||Date.now()-saved.at>86400000){saved={token:crypto.randomUUID()+crypto.randomUUID(),at:Date.now()};}
    pendingJoins.set(key,saved);
    try{const all=JSON.parse(localStorage.getItem(JOIN_KEY)||'{}');for(const k of Object.keys(all))if(Date.now()-all[k].at>86400000)delete all[k];all[key]=saved;localStorage.setItem(JOIN_KEY,JSON.stringify(all));}catch{}
    return saved.token;
  }
  function clearPending(key){pendingJoins.delete(key);try{const all=JSON.parse(localStorage.getItem(JOIN_KEY)||'{}');delete all[key];localStorage.setItem(JOIN_KEY,JSON.stringify(all));}catch{}}
  function action(label,fn,disabled=false){const b=el('button',label,'action secondary');b.type='button';b.disabled=disabled;b.addEventListener('click',fn);return b;}
  function inviteId(input){
    const s=input.trim();if(validCode(s))return s;if(validId(s))return s.toLowerCase();
    try {const id=new URL(s).searchParams.get('game');return validCode(id)?id:validId(id)?id.toLowerCase():null;}catch{return null;}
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
    }catch(e){if(e.name==='AbortError')throw Error('The server did not respond. Try again; your join request can be safely retried.');if(e instanceof TypeError)throw Error('Cannot reach the game server. Check your connection and try again.');throw e;}finally{clearTimeout(timeout);}
  }
  function stop(){generation++;syncEpoch++;synced=null;syncToken=null;localRevision=0;failures=0;syncMono=0;clearTimeout(timer);timer=null;busy=false;commandBusy=false;pollInFlight=false;active=null;view=null;gameplay=false;checkedHealth=false;}
  function back(){stop();panel.hidden=true;mode='';menuPage('home');}
  function leaveGame(){stop();panel.hidden=true;mode='';}
  async function checkHealth(){const g=generation;try{const health=await request('/api/health');if(g!==generation)return;gameplay=health.gameplay===true;checkedHealth=true;}catch{if(g===generation){gameplay=false;checkedHealth=false;}}}
  function show(which,id=''){
    stop();mode=which;home.hidden=true;cont.hidden=true;panel.hidden=false;body.replaceChildren();message('');
    by('multiplayerTitle').textContent=which==='host'?'Host game':which==='join'?'Join game':'Multiplayer campaigns';
    if(which==='resume'){renderSessions();return;}
    const form=el('form');form.className='menu-actions';form.noValidate=true;
    const name=el('input');name.required=true;name.id='mpPlayerName';name.maxLength=32;name.placeholder='Player name';name.autocomplete='nickname';name.setAttribute('aria-label','Player name');
    const nameLabel=el('label','Player name');nameLabel.htmlFor=name.id;form.append(nameLabel,name);
    let code;
    if(which==='join'){code=el('input');code.id='mpInviteCode';code.required=true;code.type='text';code.autocomplete='off';code.spellcheck=false;code.placeholder='e.g. 48271';code.value=id;code.setAttribute('aria-label','Campaign code');const codeLabel=el('label','5-digit invitation code or link');codeLabel.htmlFor=code.id;form.append(codeLabel,code);}
    const submit=el('button',which==='host'?'Create lobby':'Join game','menu-button primary');submit.type='submit';form.append(submit);
    const submitJoin=async e=>{
      e.preventDefault();if(busy)return;
      const player=name.value.trim();if(!player||player.length>32){message('Enter a player name of 1–32 characters.');return;}
      const gameId=which==='join'?inviteId(code.value):null;
      if(which==='join'&&!gameId){message('Enter a five-digit code or a valid invitation link.');return;}
      if(gameId&&validSession(sessions[gameId])){await resume(gameId);return;}
      if(validCode(gameId)){const saved=Object.values(sessions).find(s=>validSession(s)&&s.invitation?.code===gameId&&s.invitation.expiresAt>Date.now()&&s.name.toLowerCase()===player.toLowerCase());if(saved){await resume(saved.id);return;}}
      const g=generation;busy=true;submit.disabled=true;submit.textContent=which==='host'?'Creating…':'Joining…';message(which==='host'?'Creating campaign…':'Joining campaign '+gameId+'…');
      const attemptKey=which==='join'?gameId+'|'+player.toLowerCase():null;
      try{
        const result=await request(which==='host'?'/api/games':validCode(gameId)?'/api/join/'+gameId:'/api/games/'+gameId+'/join',{method:'POST',data:{name:player,...(attemptKey?{joinToken:pendingJoin(attemptKey)}:{})}});
        const s={id:result.lobby.id,token:result.sessionToken,name:player,invitation:result.lobby.invitation??null};
        if(!validSession(s))throw Error('Invalid session returned by server.');
        sessions[s.id]=s;const saved=persist();if(attemptKey&&saved)clearPending(attemptKey);
        if(g!==generation)return;
        active=s;view=result.lobby;mode='lobby';renderLobby();message(saved?(which==='join'?'Joined campaign. Choose your kingdom.':'Campaign created. Share your invitation code.'):'Browser could not save your session. Keep this tab open.');
        busy=false;poll();if(view.status==='running')await enterLive();else{await checkHealth();if(g===generation&&mode==='lobby')renderLobby();}
      }catch(e){if(g===generation)message(e.message==='Failed to fetch'?'Cannot connect to the multiplayer API. Check the Worker deployment and CORS settings.':e.message);}
      finally{if(g===generation){busy=false;submit.disabled=false;submit.textContent=which==='host'?'Create lobby':'Join game';}}
    };
    form.addEventListener('submit',submitJoin);
    body.append(form);
    if(which==='join'){body.append(el('p','Enter your name and code, then press Join game.','menu-note'));code.addEventListener('input',()=>{if(validCode(code.value.trim())&&name.value.trim()){if(form.requestSubmit)form.requestSubmit();else submitJoin({preventDefault(){}});}});}
  }
  function renderSessions(){
    const items=Object.values(sessions).filter(validSession);
    if(!items.length){body.append(el('p','No multiplayer campaigns saved in this browser.','muted'));return;}
    for(const s of items){
      const row=el('div','','save-row'), detail=el('div','','save-detail');
      detail.append(el('strong',s.name||'Campaign'),el('small',s.invitation?.code?'Campaign '+s.invitation.code:s.id));
      row.append(detail,action('Reconnect',()=>resume(s.id)),action('Forget',()=>{if(confirm('Forget this local session? You will lose access to this player unless you have another saved session.')){delete sessions[s.id];persist();body.replaceChildren();renderSessions();}}));body.append(row);
      // Old saved sessions do not include host metadata; verify with the server.
      request('/api/games/'+s.id,{token:s.token}).then(lobby=>{
        if(!row.isConnected||lobby.me!==lobby.hostId)return;
        const remove=action('Delete campaign',async()=>{
          if(busy||!confirm('Permanently delete this campaign for ALL players? Its world, armies, and progress will be lost. This cannot be undone.'))return;
          busy=true;remove.disabled=true;
          try{
            const result=await request('/api/games/'+s.id+'/delete',{method:'POST',token:s.token,data:{confirm:s.id}});
            if(!result.deleted)throw Error('Deletion was not confirmed.');
            delete sessions[s.id];persist();
            if(row.isConnected){body.replaceChildren();renderSessions();message('Campaign deleted for all players.');}
          }catch(e){if(row.isConnected)message(e.message);}
          finally{busy=false;remove.disabled=false;}
        });row.append(remove);
      }).catch(e=>{if(row.isConnected&&e.status===404)detail.append(el('small','Campaign no longer exists.'));});
    }
  }
  async function resume(id){
    if(busy||!validSession(sessions[id]))return;const g=generation;busy=true;message('Reconnecting…');
    try{const s=sessions[id];const next=await request('/api/games/'+id,{token:s.token});if(g!==generation)return;active=s;view=next;mode='lobby';renderLobby();message('Reconnected.');busy=false;poll();if(view.status==='running')await enterLive();else{await checkHealth();if(g===generation&&mode==='lobby')renderLobby();}}
    catch(e){if(g===generation)message(e.message);}
    finally{if(g===generation)busy=false;}
  }
  function renderLobby(){
    if(!active||!view||mode!=='lobby')return;
    by('multiplayerTitle').textContent='Campaign lobby';body.replaceChildren();
    const me=view.players.find(p=>p.id===view.me);
    body.append(el('p',view.players.length+' / 3 players · '+(view.status==='lobby'?'Waiting in lobby':view.status),'muted'));
    const info=view.invitation;
    if(info&&validCode(info.code)&&info.expiresAt>Date.now()&&view.status==='lobby'){
      const label=el('div','','invite-code');
      const value=el('strong',info.code);value.style.fontSize='2.2rem';value.style.letterSpacing='.2em';value.style.display='block';
      label.append(el('small','Invitation code'),value);
      body.append(label,action('Copy code',async()=>{try{await navigator.clipboard.writeText(info.code);message('Code copied.');}catch{message('Share code '+info.code+' with your friends.');}}),el('p','Friends can enter this code in Join Game. Valid for 24 hours after creation.','menu-note'));
    }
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
    if(view.status==='running'){body.append(action('Enter campaign',()=>enterLive()));return;}
    if(view.me===view.hostId){const start=action(gameplay?'Start campaign ('+view.players.length+' '+(view.players.length===1?'player':'players')+')':(checkedHealth?'Start campaign — server not enabled':'Start campaign — checking server'),()=>command('start',{}),!gameplay||!view.canStart);start.className='menu-button primary';body.append(start);}
    body.append(el('p',gameplay?'Start with 1–3 players. Every joined player must choose a different kingdom. Empty kingdoms remain passive; no new players can join after start.':(checkedHealth?'The deployed server has not enabled gameplay yet.':'Could not verify the deployed gameplay API.'),'menu-note'));
  }
  async function command(kind,data){
    if(!active)return;if(busy){message('An order is already being processed. Try again shortly.');return;}const g=generation,s=active;busy=true;message(kind==='start'?'Starting campaign…':'Updating kingdom selection…');
    try{const next=await request('/api/games/'+s.id+'/'+kind,{method:'POST',token:s.token,data});if(g===generation){view=next;renderLobby();message(kind==='start'?'Campaign started.':data.kingdom?'Kingdom selected.':'Kingdom released.');if(view.status==='running')await enterLive();}}
    catch(e){if(g===generation)message(e.message);}
    finally{if(g===generation)busy=false;}
  }
  function acceptSync(packet){
    syncMono=performance.now();
    // Full snapshots also provide a safe fallback when the Worker is restarted.
    if(!packet?.sync){if(!packet?.site)throw Error('Invalid server state.');synced={...packet,revision:++localRevision};syncToken=null;return synced;}
    if(packet.sync==='unchanged'){
      if(!synced||packet.token!==syncToken)throw Error('Synchronization baseline missing.');
      synced={...synced,serverNow:packet.serverNow};window.KingdomsLive?.clock?.(packet.serverNow);return null;
    }
    let next;
    if(packet.sync==='full')next=packet.state;
    else if(packet.sync==='delta'){
      if(!synced||packet.base!==syncToken)throw Error('Synchronization baseline missing.');
      const p=packet.patch;next={...synced,...p.fields,site:Object.keys(p.site).length?{...synced.site,...p.site}:synced.site};
      for(const [key,d] of Object.entries(p.lists)){
        const map=new Map((synced[key]||[]).map(x=>[x.id,x]));
        for(const id of d.remove)map.delete(id);for(const x of d.upsert)map.set(x.id,x);
        next[key]=d.ids.map(id=>map.get(id));if(next[key].some(x=>!x))throw Error('Incomplete synchronization response.');
      }
    }else throw Error('Unsupported synchronization response.');
    if(!next?.site||!next?.realm)throw Error('Invalid campaign projection.');
    syncToken=packet.token;synced={...next,serverNow:packet.serverNow,revision:++localRevision};return synced;
  }
  async function refreshLive(session,force=false){
    const path='/api/games/'+session.id+'/view?sync=1&mapVersion=2&economyVersion=43'+(!force&&syncToken?'&since='+encodeURIComponent(syncToken):'');
    return request(path,{token:session.token});
  }
  function connection(ok){
    failures=ok?0:failures+1;window.KingdomsLive?.connection?.(ok);
    const clock=by('campaignDay');if(clock)clock.title=ok?'Server connected':'Connection interrupted; orders require the server';
  }
  async function enterLive(){
    if(!active||mode==='live'||mode==='entering')return;
    const g=generation,s=active;mode='entering';message('Loading campaign…');
    try{
      const packet=await refreshLive(s,true);
      if(g!==generation)return;
      if(!window.KingdomsLive)throw Error('Refresh the game to load the latest version.');
      const snapshot=acceptSync(packet);if(!snapshot)throw Error('Campaign state missing.');window.KingdomsLive.enter(snapshot,dispatch);mode='live';connection(true);message('');poll();
    }catch(e){if(g===generation){mode='lobby';renderLobby();message(e.message);}}
  }
  async function dispatch(kind,payload){
    if(mode!=='live'||!active)throw Error('Campaign not connected.');
    if(commandBusy)throw Error('An order is already being processed.');
    const g=generation,s=active,old=s.pending;
    commandBusy=true;syncEpoch++;
    const equal=old&&JSON.stringify([old.kind,old.payload])===JSON.stringify([kind,payload]);
    const cmd=old||{commandId:crypto.randomUUID(),kind,payload};
    s.pending=cmd;persist();
    try{
      let result;
      for(let attempt=0;attempt<2;attempt++){
        try{result=await request('/api/games/'+s.id+'/actions',{method:'POST',token:s.token,data:{...cmd,syncVersion:1,syncToken,mapVersion:2,economyVersion:43}});break;}
        catch(e){if(attempt||e.status&&e.status!==503)throw e;}
      }
      if(!result)throw Error('Command outcome unknown. Retry to recover the result.');
      delete s.pending;persist();
      if(g!==generation)throw Error('Campaign disconnected.');
      try{result.state=acceptSync(result.state);}catch{const packet=await refreshLive(s,true);if(g!==generation)throw Error('Campaign disconnected.');result.state=acceptSync(packet);}
      connection(true);
      if(old&&!equal){if(result.state)window.KingdomsLive.receive(result.state);throw Error('Previous order reconciled. Review the current state and repeat your new order.');}
      return result;
    }catch(e){if(g===generation&&!e.status)connection(false);throw e;}finally{if(g===generation){commandBusy=false;if(mode==='live')poll();}}
  }
  function poll(delay=null){
    clearTimeout(timer);timer=null;const g=generation;
    if(document.hidden)return;
    timer=setTimeout(async()=>{
      if(g!==generation||!active||!['lobby','live'].includes(mode))return;
      if(!busy&&!commandBusy&&!pollInFlight&&!document.hidden){pollInFlight=true;try{
        if(mode==='live'){
          const epoch=syncEpoch,session=active,packet=await refreshLive(session);
          if(g!==generation||commandBusy||epoch!==syncEpoch){if(g===generation)poll();return;}
          let next;try{next=acceptSync(packet);}catch{const full=await refreshLive(session,true);if(g!==generation||commandBusy||epoch!==syncEpoch){if(g===generation)poll();return;}next=acceptSync(full);}
          if(next)window.KingdomsLive.receive(next);connection(true);
        }else{
          const next=await request('/api/games/'+active.id,{token:active.token});if(g!==generation||busy||next.revision<(view?.revision??0)){if(g===generation)poll();return;}
          const changed=!view||next.revision!==view.revision;view=next;
          const before=gameplay;if(!gameplay)await checkHealth();if(g!==generation||busy||mode!=='lobby'){if(g===generation)poll();return;}
          if(changed||gameplay!==before)renderLobby();
          if(view.status==='running')await enterLive();
        }
      }catch(e){if(g===generation){if(mode==='lobby')message('Refresh failed: '+e.message);else connection(false);}}
      finally{if(g===generation)pollInFlight=false;}}
      if(g===generation)poll();
    },delay??(mode==='live'?livePollDelay(synced,performance.now()-syncMono,failures):5000));
  }
  function onResume(){if(document.hidden){clearTimeout(timer);timer=null;return;}if(active&&['lobby','live'].includes(mode)&&!pollInFlight&&!commandBusy&&!busy)poll(0);}
  document.addEventListener('visibilitychange',onResume);window.addEventListener('focus',onResume);
  window.Multiplayer={show,back,leaveGame};
  const id=new URL(location.href).searchParams.get('game');
  if(validCode(id))show('join',id);
  else if(validId(id)){show(validSession(sessions[id.toLowerCase()])?'resume':'join',id.toLowerCase());if(validSession(sessions[id.toLowerCase()]))resume(id.toLowerCase());}
})();
