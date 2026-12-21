/* Multiplayer lobby client. No local gameplay simulation is started here. */
(() => {
  'use strict';
  const WORKER = 'https://kingdoms.swkraths89.workers.dev';
  const API = location.origin===WORKER?'':WORKER;
  const KEY = 'kingdoms-multiplayer-sessions-v1';
  const JOIN_KEY='kingdoms-pending-join-v1';
  const pendingJoins=new Map();
  const kingdoms = {sol:'Solgard',alder:'Alderhold',frost:'Frostmere',azure:'Azure Collegium',gild:'Gilded League',mire:'Mirefen',raven:'Ravenhold',iron:'Ironcrest'};
  const mapLabel={2:'3-player',9:'5-player',10:'6-player',11:'8-player',12:'3-player',13:'5-player',14:'6-player',15:'8-player',16:'3-player',17:'5-player',18:'6-player',19:'8-player'};
  const newMaps=[16,17,18,19];
  const availableKingdoms=lobby=>Array.isArray(lobby?.kingdoms)?lobby.kingdoms:['sol','alder','frost'];
  const maxPlayers=lobby=>lobby?.maxPlayers??3;
  const by = id => document.getElementById(id);
  const el = (tag,text,cls) => {const e=document.createElement(tag);if(text)e.textContent=text;if(cls)e.className=cls;return e;};
  let active=null, view=null, generation=0, busy=false, timer=null, mode='', gameplay=false, checkedHealth=false, commandBusy=false, pollInFlight=false;
  let synced=null,syncToken=null,syncEpoch=0,localRevision=0,failures=0,syncMono=0;
  // New unseen movements can appear at any time: never assume an empty map is safe.
  const GAMEPLAY_POLL=15*60*1000;
  function livePollDelay(snapshot,elapsed=0,errors=0){
    if(errors)return Math.min(120000,15000*2**Math.min(errors-1,3));
    if(!snapshot)return 2000;if(snapshot.victory)return GAMEPLAY_POLL;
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
  const ACCOUNT_KEY='kingdoms-beta-username-v1', ACCOUNT_CACHE='kingdoms-beta-account-cache-v1';
  const isKey=k=>typeof k==='string'&&/^[a-z0-9_-]{3,32}$/.test(k);
  let afterAccount=null;
  let accountKey=null;
  try{const k=localStorage.getItem(ACCOUNT_KEY);if(isKey(k))accountKey=k;}catch{}
  function loadSessions(key){
    try{const saved=JSON.parse(localStorage.getItem(key)||'{}');if(saved&&typeof saved==='object'&&!Array.isArray(saved))return saved;}catch{}
    return {};
  }
  let sessions=loadSessions(accountKey?ACCOUNT_CACHE:KEY);
  let accountBusy=false;
  const validCode=code=>typeof code==='string'&&/^\d{5}$/.test(code);
  const validId=id=>typeof id==='string'&&/^[a-f0-9]{32}$/i.test(id);
  const validSession=s=>s&&validId(s.id)&&typeof s.token==='string'&&/^[0-9a-f-]{72}$/i.test(s.token);
  function persist(){try{localStorage.setItem(accountKey?ACCOUNT_CACHE:KEY,JSON.stringify(sessions));return true;}catch{return false;}}
  const hex=bytes=>Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
  const encoder=new TextEncoder(), decoder=new TextDecoder();
  async function accountDigest(key,purpose){return new Uint8Array(await crypto.subtle.digest('SHA-256',encoder.encode('kingdoms-account-v1:'+purpose+':'+key)));}
  async function accountAuth(key){return hex(await accountDigest(key,'auth'));}
  async function cipherKey(key){return crypto.subtle.importKey('raw',await accountDigest(key,'encryption'),'AES-GCM',false,['encrypt','decrypt']);}
  async function encryptSession(key,s){
    const iv=crypto.getRandomValues(new Uint8Array(12)),data=encoder.encode(JSON.stringify({id:s.id,token:s.token,name:s.name,invitation:s.invitation??null,host:s.host===true}));
    const cipher=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:encoder.encode(s.id)},await cipherKey(key),data));
    const packed=new Uint8Array(iv.length+cipher.length);packed.set(iv);packed.set(cipher,iv.length);
    return btoa(String.fromCharCode(...packed));
  }
  async function decryptSession(key,row){
    const packed=Uint8Array.from(atob(row.ciphertext),c=>c.charCodeAt(0));
    const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:packed.slice(0,12),additionalData:encoder.encode(row.id)},await cipherKey(key),packed.slice(12));
    const s=JSON.parse(decoder.decode(plain));
    if(!validSession(s)||s.id!==row.id)throw Error('Invalid account record.');
    return s;
  }
  async function fetchAccount(key){
    const r=await request('/api/account',{token:await accountAuth(key)});
    const items=await Promise.all(r.sessions.map(row=>decryptSession(key,row)));
    return Object.fromEntries(items.map(s=>[s.id,s]));
  }
  async function saveAccountSession(s,key=accountKey){
    if(!key)return true;
    s.unsynced=true;persist();
    await request('/api/account',{method:'POST',token:await accountAuth(key),data:{action:'save',id:s.id,ciphertext:await encryptSession(key,s)}});
    if(key===accountKey){delete s.unsynced;persist();}
    return true;
  }
  async function removeAccountSession(s,key=accountKey){
    if(!key)return;
    await request('/api/account',{method:'POST',token:await accountAuth(key),data:{action:'remove',id:s.id}});
  }
  async function refreshAccount(){
    if(!accountKey||accountBusy)return;
    const key=accountKey,g=generation;accountBusy=true;
    try{
      const remote=await fetchAccount(key);
      if(key!==accountKey||g!==generation||mode!=='resume'||busy)return;
      for(const s of Object.values(sessions)){
        if(s.unsynced){remote[s.id]=s;continue;}
        if(remote[s.id]&&s.pending)remote[s.id].pending=s.pending;
      }
      sessions=remote;persist();body.replaceChildren();renderSessions();
    }catch(e){if(g===generation&&mode==='resume')message('Account sync failed: '+e.message);}
    finally{accountBusy=false;}
  }
  async function forgetSession(s){
    await removeAccountSession(s);delete sessions[s.id];persist();
  }
  function renderAccount(){
    const box=el('div','','save-row account-row'),detail=el('div','','save-detail');
    detail.append(el('strong',accountKey?'Playing as '+accountKey:'Enter your username'));
    if(accountKey){
      detail.append(el('small','Testing only · anyone using this username can access these campaigns.'));
      box.append(detail,action('Sync',async()=>{if(accountBusy||busy)return;accountBusy=true;try{for(const s of Object.values(sessions).filter(s=>s.unsynced))await saveAccountSession(s);message('Campaigns synced.');}catch(e){message(e.message);}finally{accountBusy=false;}await refreshAccount();}),
        action('Switch username',()=>{if(accountBusy||busy)return;if(Object.values(sessions).some(s=>s.unsynced)){message('Sync unsaved campaigns before switching username.');return;}try{localStorage.removeItem(ACCOUNT_KEY);localStorage.removeItem(ACCOUNT_CACHE);}catch{message('Could not clear the username from this browser.');return;}accountKey=null;sessions=loadSessions(KEY);body.replaceChildren();renderSessions();}));
    }else{
      detail.append(el('small','Use the same username on any device. No password or email. Testing only: usernames are not private.'));
      const form=el('form');form.className='menu-actions';
      const field=el('input');field.placeholder='Your username';field.autocomplete='username';field.required=true;field.minLength=3;field.maxLength=32;field.setAttribute('aria-label','Username');form.append(field);
      const submit=el('button','Connect username','menu-button primary');submit.type='submit';form.append(submit);
      form.addEventListener('submit',async e=>{
        e.preventDefault();if(accountBusy||busy)return;
        const key=field.value.trim().toLowerCase();
        if(!isKey(key)){message('Use 3–32 letters, numbers, underscores or hyphens.');return;}
        const local=Object.values(sessions).filter(validSession),g=generation;accountBusy=true;submit.disabled=true;
        try{
          await request('/api/account',{method:'POST',token:await accountAuth(key),data:{action:'create'}});
          const remote=await fetchAccount(key);
          if(g!==generation||mode!=='resume')return;
          const importLocal=local.length>0&&confirm('Move the campaigns saved in this browser to '+key+'?');
          localStorage.removeItem(ACCOUNT_CACHE);localStorage.setItem(ACCOUNT_KEY,key);
          accountKey=key;sessions=remote;persist();
          if(importLocal){
            const guest=loadSessions(KEY);
            for(const s of local){
              if(!sessions[s.id]){sessions[s.id]=s;await saveAccountSession(s,key);}
              if(sessions[s.id]?.token===s.token){delete guest[s.id];localStorage.setItem(KEY,JSON.stringify(guest));}
            }
          }
          message('Username connected.');
          const next=afterAccount;afterAccount=null;
          if(next){accountBusy=false;show(next.which,next.id);}else{body.replaceChildren();renderSessions();}
        }catch(e){if(g===generation){message(e.message);body.replaceChildren();renderSessions();}}
        finally{accountBusy=false;submit.disabled=false;}
      });
      box.append(detail,form);
    }
    body.append(box);
  }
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
  // The authenticated lobby already supplies the immutable running campaign roster.
  // Keep this display separate from simulation state, sync packets and saved sessions.
  function showCampaignPlayers(lobby){
    const row=by('campaignPlayers');if(!row)return;
    const players=(Array.isArray(lobby?.players)?lobby.players:[]).filter(p=>p&&Object.hasOwn(kingdoms,p.kingdom)&&typeof p.name==='string');
    row.replaceChildren();
    row.hidden=!players.length;
    if(!players.length)return;
    row.append(el('span','Players','campaign-player-label'));
    for(const p of players){
      const entry=el('span','','campaign-player');
      entry.dataset.kingdom=p.kingdom;
      entry.append(el('span',kingdoms[p.kingdom]+':','campaign-player-kingdom'),el('strong',p.name+(p.id===lobby.me?' (you)':'')));
      row.append(entry);
    }
  }
  function stop(){showCampaignPlayers(null);generation++;syncEpoch++;synced=null;syncToken=null;localRevision=0;failures=0;syncMono=0;clearTimeout(timer);timer=null;busy=false;commandBusy=false;pollInFlight=false;active=null;view=null;gameplay=false;checkedHealth=false;}
  function back(){afterAccount=null;stop();panel.hidden=true;mode='';menuPage('home');}
  function showTestSaves(){afterAccount=null;stop();mode='';panel.hidden=true;menuPage('continue-tests');}
  function leaveGame(){stop();panel.hidden=true;mode='';}
  async function checkHealth(){const g=generation;try{const health=await request('/api/health');if(g!==generation)return;gameplay=health.gameplay===true;checkedHealth=true;}catch{if(g===generation){gameplay=false;checkedHealth=false;}}}
  function capacityNotice(){
    const note=el('p','Checking server campaign slots…','menu-note');body.append(note);
    request('/api/capacity').then(v=>{if(!note.isConnected)return;const n=Object.values(v.cleaned||{}).reduce((a,b)=>a+b,0);note.textContent=v.used+' / '+v.max+' server campaign slots occupied · '+v.available+' available.'+(n?' Automatically cleared '+n+' unused or test campaign slot'+(n===1?'':'s')+'.':'')+(v.counts?' '+v.counts.running+' running · '+v.counts.lobby+' waiting lobbies.':'')+' Continue lists only campaigns linked to your username.';}).catch(()=>{if(note.isConnected)note.textContent='Server capacity could not be checked. The four-slot limit is server-wide.';});
  }
  function show(which,id=''){
    if((which==='host'||which==='join')&&!accountKey){afterAccount={which,id};which='resume';}
    stop();mode=which;home.hidden=true;cont.hidden=true;by('menuTest').hidden=true;by('menuAdmin').hidden=true;panel.hidden=false;body.replaceChildren();message('');
    by('multiplayerTitle').textContent=which==='host'?'Host game':which==='join'?'Join game':'Continue campaign';
    if(which==='resume'){renderSessions();void refreshAccount();return;}
    if(which==='host')capacityNotice();
    const form=el('form');form.className='menu-actions';form.noValidate=true;
    const name=el('input');name.required=true;name.id='mpPlayerName';name.maxLength=32;name.placeholder='Player name';name.autocomplete='nickname';if(accountKey)name.value=accountKey;name.setAttribute('aria-label','Player name');
    const nameLabel=el('label','Player name');nameLabel.htmlFor=name.id;form.append(nameLabel,name);
    let code,temporary,mapSelect,lengthSelect;
    if(which==='host'){const mapLabelEl=el('label','Campaign map');mapLabelEl.htmlFor='mpMapVersion';mapSelect=el('select');mapSelect.id='mpMapVersion';mapSelect.setAttribute('aria-label','Campaign map');
      for(const v of newMaps){const o=el('option',mapLabel[v]+' map');o.value=v;o.disabled=true;mapSelect.append(o);}form.append(mapLabelEl,mapSelect);const lengthLabel=el('label','Campaign length');lengthLabel.htmlFor='mpVictoryTarget';lengthSelect=el('select');lengthSelect.id='mpVictoryTarget';for(const [v,label] of [[1000,'Short · 1,000 VP'],[1500,'Medium · 1,500 VP'],[2000,'Long · 2,000 VP']]){const o=el('option',label);o.value=v;lengthSelect.append(o);}lengthSelect.value='1500';form.append(lengthLabel,lengthSelect);
      // Do not offer expanded worlds until the deployed server confirms capability.
      request('/api/health').then(h=>{if(!mapSelect.isConnected)return;for(const o of mapSelect.options)o.disabled=!h.newMapVersions?.includes(Number(o.value));}).catch(()=>{});
      const label=el('label');temporary=el('input');temporary.type='checkbox';temporary.id='mpTemporary';label.append(temporary,document.createTextNode(' Temporary test campaign (automatically deleted after 1 hour)'));form.append(label);}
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
        const result=await request(which==='host'?'/api/games':validCode(gameId)?'/api/join/'+gameId:'/api/games/'+gameId+'/join',{method:'POST',data:{name:player,...(which==='host'?{temporary:temporary.checked,mapVersion:Number(mapSelect.value),victoryTarget:Number(lengthSelect.value)}:{}),...(attemptKey?{joinToken:pendingJoin(attemptKey)}:{})}});
        const s={id:result.lobby.id,token:result.sessionToken,name:player,invitation:result.lobby.invitation??null,host:result.lobby.me===result.lobby.hostId};
        if(!validSession(s))throw Error('Invalid session returned by server.');
        sessions[s.id]=s;let saved=persist();
        if(accountKey){try{await saveAccountSession(s);saved=true;}catch{saved=false;}}
        if(attemptKey&&saved)clearPending(attemptKey);
        if(g!==generation)return;
        active=s;view=result.lobby;mode='lobby';renderLobby();message(saved?(which==='join'?'Joined campaign. Choose your kingdom.':'Campaign created. Share your invitation code.'):'Account or browser could not save your session. Keep this tab open and use Sync under Continue Game.');
        busy=false;poll();if(view.status==='running')await enterLive();else{await checkHealth();if(g===generation&&mode==='lobby')renderLobby();}
      }catch(e){if(g===generation){message(e.message==='Failed to fetch'?'Cannot connect to the multiplayer API. Check the Worker deployment and CORS settings.':e.message);if(e.code==='CAMPAIGN_LIMIT'&&!by('manageCampaigns')){const b=action('Manage campaigns',()=>show('resume'));b.id='manageCampaigns';body.append(b);}}}
      finally{if(g===generation){busy=false;submit.disabled=false;submit.textContent=which==='host'?'Create lobby':'Join game';}}
    };
    form.addEventListener('submit',submitJoin);
    body.append(form);
    if(which==='join'){body.append(el('p','Enter your name and code, then press Join game.','menu-note'));code.addEventListener('input',()=>{if(validCode(code.value.trim())&&name.value.trim()){if(form.requestSubmit)form.requestSubmit();else submitJoin({preventDefault(){}});}});}
  }
  function renderBrowserRecovery(){
    if(!accountKey)return;
    const unlinked=Object.values(loadSessions(KEY)).filter(s=>validSession(s)&&!sessions[s.id]);
    if(!unlinked.length)return;
    const row=el('div','','save-row'),detail=el('div','','save-detail');
    detail.append(el('strong',unlinked.length+' unlinked browser campaign'+(unlinked.length===1?'':'s')),el('small','These older sessions are saved on this browser but not linked to your username.'));
    const recover=action('Recover browser campaigns',async()=>{
      if(accountBusy||busy||!confirm('Link the saved browser campaigns to '+accountKey+'?'))return;
      const key=accountKey,g=generation;accountBusy=true;recover.disabled=true;let linked=0,unavailable=0;
      try{
        const remote=await fetchAccount(key);
        if(key!==accountKey||g!==generation||mode!=='resume')return;
        const guest=loadSessions(KEY);
        for(const s of unlinked){
          if(key!==accountKey||g!==generation||mode!=='resume')break;
          if(remote[s.id]||sessions[s.id])continue;
          try{
            const lobby=await request('/api/games/'+s.id,{token:s.token});
            if(key!==accountKey||g!==generation||mode!=='resume')break;
            s.host=lobby.me===lobby.hostId;sessions[s.id]=s;
            await saveAccountSession(s,key);
            delete guest[s.id];localStorage.setItem(KEY,JSON.stringify(guest));linked++;
          }catch{unavailable++;}
        }
        if(key===accountKey&&g===generation){body.replaceChildren();renderSessions();message(linked+' campaign'+(linked===1?'':'s')+' recovered.'+(unavailable?' '+unavailable+' could not be linked; their browser sessions were retained.':''));}
      }catch(e){if(g===generation)message(e.message);}
      finally{accountBusy=false;recover.disabled=false;}
    });
    row.append(detail,recover);body.append(row);
  }
  function campaignPlayerSummary(lobby){
    const players=Array.isArray(lobby?.players)?lobby.players:[];
    return players.filter(p=>p&&typeof p.name==='string').map(p=>
      (Object.hasOwn(kingdoms,p.kingdom)?kingdoms[p.kingdom]:'Selecting kingdom')+': '+p.name+(p.id===lobby.me?' (you)':'')+(p.id===lobby.hostId?' · host':''));
  }
  function renderSessions(){
    const tabs=el('div','','continue-tabs');tabs.setAttribute('role','group');tabs.setAttribute('aria-label','Campaign type');const multi=action('Multiplayer',()=>show('resume'));multi.classList.add('continue-active');multi.setAttribute('aria-pressed','true');const tests=action('Test games',showTestSaves);tests.setAttribute('aria-pressed','false');tabs.append(multi,tests);body.append(tabs);
    renderAccount();renderBrowserRecovery();
    const items=Object.values(sessions).filter(validSession);
    if(!items.length){body.append(el('p',accountKey?'No multiplayer campaigns for this username. Other usernames may still have active server campaigns.':'No multiplayer campaigns saved in this browser.','muted'));return;}
    for(const s of items){
      const row=el('div','','save-row'), detail=el('div','','save-detail');
      detail.append(el('strong',s.name||'Campaign'),el('small',(s.invitation?.code?'Campaign '+s.invitation.code:s.id)+(s.unsynced?' · Not synced':'')));
      const roster=el('small','Loading players…');detail.append(roster);
      row.append(detail,action('Reconnect',()=>resume(s.id)),action('Forget',async()=>{if(busy||accountBusy||!confirm('Remove this saved session? This does not stop the campaign, but you may lose access to your player.'))return;busy=true;try{await forgetSession(s);if(row.isConnected){body.replaceChildren();renderSessions();}}catch(e){message(e.message);}finally{busy=false;}}));body.append(row);
      // Old saved sessions do not include host metadata; verify with the server.
      const addDelete=()=>{
        if(!row.isConnected)return;
        const remove=action('Delete campaign',async()=>{
          if(busy||accountBusy||!confirm('Permanently delete this campaign for ALL players? Its world, armies, and progress will be lost. This cannot be undone.'))return;
          busy=true;remove.disabled=true;
          try{
            const result=await request('/api/games/'+s.id+'/delete',{method:'POST',token:s.token,data:{confirm:s.id}});
            if(!result.deleted)throw Error('Deletion was not confirmed.');
            let syncFailed=false;try{await forgetSession(s);}catch{syncFailed=true;delete sessions[s.id];persist();}
            if(syncFailed){sessions[s.id]=s;persist();message('World deleted. Account list cleanup failed; use Forget on this stale entry.');return;}
            if(row.isConnected){body.replaceChildren();renderSessions();message('Campaign deleted for all players.');}
          }catch(e){if(row.isConnected)message(e.message);}
          finally{busy=false;remove.disabled=false;}
        });row.append(remove);
      };
      request('/api/games/'+s.id,{token:s.token}).then(lobby=>{
        if(!row.isConnected)return;s.host=lobby.me===lobby.hostId;persist();const players=campaignPlayerSummary(lobby);roster.textContent=(lobby.status==='running'?'Running':'Waiting in lobby')+' · '+players.length+'/'+maxPlayers(lobby)+' players · '+(mapLabel[lobby.mapVersion??2]||'Campaign')+' map'+(players.length?' — '+players.join(' | '):'');if(lobby.temporaryExpiresAt)detail.append(el('small','Temporary · auto-deletes '+new Date(lobby.temporaryExpiresAt).toLocaleString()));if(s.host)addDelete();
      }).catch(e=>{if(!row.isConnected)return;roster.textContent=e.status===404?'Campaign no longer exists.':'Player list unavailable.';if(e.status===404&&s.host)addDelete();});
    }
  }
  async function resume(id){
    if(busy||accountBusy||!validSession(sessions[id]))return;const g=generation;busy=true;message('Reconnecting…');
    try{const s=sessions[id];const next=await request('/api/games/'+id,{token:s.token});if(g!==generation)return;active=s;view=next;mode=view.status==='running'?'review':'lobby';renderLobby();message('Reconnected.');busy=false;if(mode==='lobby'){poll();await checkHealth();if(g===generation&&mode==='lobby')renderLobby();}}
    catch(e){if(g===generation)message(e.message);}
    finally{if(g===generation)busy=false;}
  }
  function renderLobby(){
    if(!active||!view||!['lobby','review'].includes(mode))return;
    by('multiplayerTitle').textContent='Campaign lobby';body.replaceChildren();
    const me=view.players.find(p=>p.id===view.me);
    body.append(el('p',view.players.length+' / '+maxPlayers(view)+' players · '+(mapLabel[view.mapVersion??2]||'Campaign')+' map'+(view.victoryTarget?' · '+view.victoryTarget.toLocaleString()+' VP to win':'')+' · '+(view.status==='lobby'?'Waiting in lobby':view.status),'muted'));
    if(view.temporaryExpiresAt)body.append(el('p','Temporary test campaign · automatically deletes at '+new Date(view.temporaryExpiresAt).toLocaleString()+'.','menu-note'));
    if(view.status==='running'){
      const list=el('div','','menu-actions');
      for(const player of campaignPlayerSummary(view))list.append(el('p',player));
      body.append(el('h3','Campaign players'),list);
      const enter=action('Enter campaign',()=>enterLive());enter.className='menu-button primary';body.append(enter);
      return;
    }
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
    for(const id of availableKingdoms(view)){const name=kingdoms[id]??id;
      const owner=view.players.find(p=>p.kingdom===id);
      const b=action(name+' — '+(owner?(owner.id===view.me?'Your kingdom':owner.name):'Available'),()=>command('claim',{kingdom:id}),view.status!=='lobby'||!!owner&&owner.id!==view.me);
      if(owner?.id===view.me)b.setAttribute('aria-pressed','true');seats.append(b);
    }
    body.append(el('h3','Choose your kingdom'),seats);
    if(me?.kingdom&&view.status==='lobby')body.append(action('Release kingdom',()=>command('claim',{kingdom:null})));
    const list=el('div','','menu-actions');for(const p of view.players)list.append(el('p',p.name+(p.id===view.hostId?' (host)':'')+' · '+(kingdoms[p.kingdom]||'Selecting kingdom')));
    body.append(el('h3','Players'),list);
    if(view.me===view.hostId){const start=action(gameplay?'Start campaign ('+view.players.length+' '+(view.players.length===1?'player':'players')+')':(checkedHealth?'Start campaign — server not enabled':'Start campaign — checking server'),()=>command('start',{}),!gameplay||!view.canStart);start.className='menu-button primary';body.append(start);}
    body.append(el('p',gameplay?'Start with 1–'+maxPlayers(view)+' players. Every joined player must choose a different kingdom. Empty kingdoms remain passive; no new players can join after start.':(checkedHealth?'The deployed server has not enabled gameplay yet.':'Could not verify the deployed gameplay API.'),'menu-note'));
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
    const path='/api/games/'+session.id+'/view?sync=1&mapVersion='+encodeURIComponent(view?.mapVersion??2)+'&economyVersion=57'+(!force&&syncToken?'&since='+encodeURIComponent(syncToken):'');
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
      const snapshot=acceptSync(packet);if(!snapshot)throw Error('Campaign state missing.');window.KingdomsLive.enter(snapshot,dispatch);showCampaignPlayers(view);mode='live';connection(true);message('');poll();
    }catch(e){if(g===generation){mode=view?.status==='running'?'review':'lobby';renderLobby();message(e.message);}}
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
        try{result=await request('/api/games/'+s.id+'/actions',{method:'POST',token:s.token,data:{...cmd,syncVersion:1,syncToken,mapVersion:view?.mapVersion??2,economyVersion:57}});break;}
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
  window.Multiplayer={show,back,leaveGame,showTestSaves};
  const id=new URL(location.href).searchParams.get('game');
  if(validCode(id))show('join',id);
  else if(validId(id)){show(validSession(sessions[id.toLowerCase()])?'resume':'join',id.toLowerCase());if(validSession(sessions[id.toLowerCase()]))resume(id.toLowerCase());}
})();

