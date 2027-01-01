/* Multiplayer lobby client. No local gameplay simulation is started here. */
(() => {
  'use strict';
  const WORKER = location.origin;
  const API = location.origin===WORKER?'':WORKER;
  const KEY = 'kingdoms-multiplayer-sessions-v1';
  const JOIN_KEY='kingdoms-pending-join-v1';
  const pendingJoins=new Map();
  const kingdoms = {sol:'Solgard',alder:'Alderhold',frost:'Frostmere',azure:'Azure Collegium',gild:'Gilded League',mire:'Mirefen',raven:'Ravenhold',iron:'Ironcrest'};
  const mapLabel={2:'3-player',9:'5-player',10:'6-player',11:'8-player',12:'3-player',13:'5-player',14:'6-player',15:'8-player',16:'3-player',17:'5-player',18:'6-player',19:'8-player',20:'3-player',21:'5-player',22:'6-player',23:'8-player',24:'3-player',25:'5-player',26:'6-player',27:'8-player',28:'3-player',29:'5-player',30:'6-player',31:'8-player',32:'7-player'};
  function campaignPreview(version){
    const preview=el('img','','campaign-preview');
    preview.alt='';
    preview.loading='lazy';
    preview.addEventListener('error',()=>{preview.hidden=true;});
    preview.addEventListener('load',()=>{preview.hidden=false;});
    updatePreview(preview,version);
    return preview;
  }
  function updatePreview(preview,version){
    preview.hidden=Number(version)>=20&&Number(version)<28;if(preview.hidden)return;const players=parseInt(mapLabel[version],10);
    if(Number(version)===32){preview.src='assets/map-next-7.webp';return;}if(Number(version)>=28){preview.src='assets/map-next-v93-'+players+'.webp';return;}
    preview.src=[5,6,8].includes(players)?'assets/map-realm-'+players+'-ink.webp':'assets/map.jpg';
  }
  const newMaps=[28,29,30,32,31];
  const availableKingdoms=lobby=>Array.isArray(lobby?.kingdoms)?lobby.kingdoms:['sol','alder','frost'];
  const maxPlayers=lobby=>lobby?.maxPlayers??3;
  const campaignTitle=lobby=>lobby?.campaignName||(lobby?.invitation?.code?'Campaign '+lobby.invitation.code:'Campaign '+(lobby?.id||'').slice(0,8));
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
  // Player-facing release notes. Append a new, strictly increasing integer version
  // with concise bullets for EVERY player-facing release; never edit a published version.
  const PATCH_NOTES=[
    {version:70,date:'26 December 2026',changes:[
      'Cities under construction now display a small hammer on your world map. It disappears when construction ends.',
      'What’s new? announces game improvements when you sign in. Tick “Don’t show this again” to dismiss these notes on every device using your username.'
    ]},
    {version:71,date:'26 December 2026',changes:['Global Stats now includes War Status. Select any kingdom to see soldiers killed and lost against every other kingdom. Retained battle reports contribute to historical totals; future casualties are tracked permanently.']},
    {version:72,date:'27 December 2026',changes:['The campaign lobby now has a Suggestion Box. Submit ideas under your player name and read suggestions from everyone in the campaign.']},
    {version:73,date:'27 December 2026',changes:['The Suggestion Box now opens as a full page, with a player filter and the ability for every campaign member to delete any suggestion.']},
    {version:74,date:'27 December 2026',changes:['Committed army orders continue to their original destination even if its owner changes. Friendly arrivals reinforce; hostile arrivals fight the current owner. Queued waypoints are locked once confirmed.']},
    {version:75,date:'27 December 2026',changes:['Battle forecasts and Simulate now include queued waypoint arrivals in chronological order. Only surviving troops from the first leg continue, and each movement leg is limited to 8 hexes.']},
    {version:76,date:'28 December 2026',changes:['Marching armies and their troop counts are smaller on the world map, making nearby cities and tiles easier to see and select. Stationed armies are unchanged.']},
    {version:77,date:'29 December 2026',changes:['Global Stats is now State of the Realm. Explore Overview, War Casualties and Chronicles of War, including the first historical entries for the original five-player invitational campaign.']},
    {version:78,date:'29 December 2026',changes:['Fixed sabotage for detected incoming enemy armies that were originally transfers or return marches. The existing price, speed penalty and one-use-per-journey limit are unchanged.']},
    {version:79,date:'29 December 2026',changes:['All eight kingdoms now have distinctive heraldic sigils in the header, State of the Realm Overview and War Casualties.','Player names now appear beside their kingdoms in Overview instead of the separate header strip, freeing up map space.']},
    {version:80,date:'29 December 2026',changes:['The main menu now has a Map Generator for designing and editing terrain-only hex maps, locations and regions. Measure routes, inspect balance and save or export a draft without changing existing campaigns.']},
    {version:81,date:'29 December 2026',changes:['Fixed an intermittent problem where detected armies could not be sabotaged after server restarts. Army references now survive restarts; outdated references refresh safely without charging gold. Existing sabotage costs, effects and detection rules are unchanged.']},
    {version:82,date:'30 December 2026',changes:['Each capital earns 1 VP/hour and the Ancient City earns 2. Every kingdom starts with one mine, harbor, logging camp and pasture.','Next preview only. Start at Warfare 0. Cancel a new army dispatch from Army within one minute.','Check hourly income, battle modifiers, upcoming fights and three military history charts.','Explore four draft maps with impassable mountains, three-hour hills and balanced shared frontiers.']},
    {version:83,date:'30 December 2026',changes:['Development preview: the Kingdom panel now shows controlled pastures, and Chronicles of War lists the latest entries first. New-ruleset Warfare starts at zero; the Army tab lists field armies first and calls neutral provisioning Adequately provisioned.']},
    {version:84,date:'30 December 2026',changes:['Development preview: the Royal Chronicle shows battle reports and news from the last 24 hours, with collapsible groups and map navigation.','View upcoming battle reports including queued second legs. Sabotage March previews the new ETA before you confirm, with the delay applied only to remaining travel.']},
    {version:85,date:'30 December 2026',changes:['Development preview: only the larger army receives its relative size ratio minus one, up to +5. Fractional damage carries through combat; casualties round only at the end. Tracked modifiers and damage are shown in battle reports.']},
    {version:86,date:'30 December 2026',changes:['Development preview: appoint up to three advisors, including the High Cleric, who recovers 10% of battle casualties. Field Medics recovers an additional 3% per level. Recovered soldiers return to your capital; battle reports show recovery and net losses.']},
    {version:87,date:'30 December 2026',changes:['Development preview: only soldiers consume food. Pastures produce 50 food/hour, Granaries 25 per level; start with one pasture and no Granaries. Palaces and the kingdom base no longer produce food.','Army provisioning can be set to Adequate, Well or Excellent if affordable; shortages automatically downgrade. Growth is 4% daily plus 1 percentage point per 100 surplus food/hour.']},
    {version:88,date:'30 December 2026',changes:['Development preview: Farming adds 25 food/hour per pasture each level. Switch each harbor between gold and food; Sea Trade adds 3 per level to the selected output.','Hover over or tap Gold, Food or Knowledge for an exact hourly breakdown of building, site, innovation, council and military consumption contributions.']},
    {version:89,date:'30 December 2026',changes:['Development preview: cancel a new attack or transfer in Army or its army-details popup for 60 seconds after dispatch. Troops return to the original garrison if still eligible.','Cancel a newly queued second waypoint within its own 60-second window, without interrupting the first march. Combat, arrival, expiry or loss of the original garrison closes the applicable dispatch cancellation window. Military orders only.']},
    {version:90,date:'30 December 2026',changes:['Development preview: Chronicles of War now record each completed UTC day automatically, with the largest battles and changes of control, newest first.','Military history shows four-hour army size, kills and losses samples for the preceding 72 hours, with a draggable timestamp and no invented historical values.']},
    {version:91,date:'30 December 2026',changes:['Development preview: ordinary land now takes 2.5 hours per hex, forests 3 hours and rivers 3.5 hours; hills remain 3 hours. New marches use the new timings, while existing marching orders retain their scheduled paths.','Hold any capital for 1 VP per hour, any Circle of Power for 1 VP per hour, or the Ancient City for 2 VP per hour. The score tooltip shows the sources of your hourly VP.']},
    {version:92,date:'30 December 2026',changes:['Development preview: four newly balanced 3-, 5-, 6- and 8-player maps use the revised travel costs. Neighboring kingdoms share exactly one neutral region, with a third inward region per kingdom. Shared Circles are equidistant and village/settlement travel gaps stay within four hours on the traversable terrain.','Mountains and water block army paths, hills take three hours and each kingdom starts with one mine, logging camp, harbor and pasture. Older map versions and campaigns retain their saved layouts. Artwork remains pending.']},
    {version:93,date:'30 December 2026',changes:['Development preview: enlarged illustrated biome landscapes and eight distinctive kingdom home themes, including golden fields, enchanted woodland, snowy tundra, Mediterranean vineyards, Sapphire Highlands, rust foothills, heather moors and desert oases.','The Ancient City has its own illustrated landmark. All art is decorative: terrain, capital and site positions, movement and balance remain the same. Previous map versions remain available to their saved campaigns.']}
,
    {version:96,date:'31 December 2026',changes:['Reconnect now opens running campaigns directly. Find campaign suggestions under Suggestion Box on the main menu. Back buttons return to the menu you came from.','Continue shows multiplayer only. Host and Join are under New Game; Test Mode, Map Generator, Admin and the Combat Calculator are under Tools and Testing.']}
,
    {version:97,date:'1 January 2027',changes:['Development preview: battle previews, predictions and reports share the parchment layout with faction sigils. Battle reports show expandable modifier totals, survivors and recovered troops.','Development combat: the relative Army Size bonus is capped at +2 rather than +5. Stable multiplayer rules remain unchanged.']}
,
    {version:98,date:'1 January 2027',changes:['Development preview: Adequately provisioned requires 100% of base military food demand, Well requires 125%, and Excellent requires 150%. Combat bonuses stay 0, +1 and +2; shortages still automatically downgrade. Stable campaigns are unchanged.']},
    {version:99,date:'1 January 2027',changes:['Continue campaign now highlights Reconnect, with discreet Forget and Delete campaign controls. Deletion still requires explicit confirmation.']}
  ];
  let patchShownFor=null,patchDialogKey=null,patchDialogVersion=0,patchSaving=false;
  function showWhatsNew(key,dismissedThrough){
    if(key!==accountKey||patchShownFor===key)return;
    const pending=PATCH_NOTES.filter(p=>p.version>dismissedThrough).sort((a,b)=>b.version-a.version);
    if(!pending.length)return;
    const modal=by('whatsNewModal');if(!modal||modal.open)return;
    const notes=by('whatsNewNotes');notes.replaceChildren();
    for(const patch of pending){
      const section=el('section','','patch-note-release');
      section.append(el('h4','V'+patch.version+' · '+patch.date));
      const list=el('ul');for(const change of patch.changes)list.append(el('li',change));section.append(list);notes.append(section);
    }
    patchDialogKey=key;patchDialogVersion=pending[0].version;patchShownFor=key;
    by('whatsNewDismiss').checked=false;by('whatsNewError').textContent='';
    modal.showModal();
  }
  async function checkWhatsNew(key){
    if(!key||patchShownFor===key)return;
    try{const r=await request('/api/account',{token:await accountAuth(key)});
      if(key===accountKey)showWhatsNew(key,r.dismissedPatchThrough??0);
    }catch{ /* Announcements must never block login or account recovery. */ }
  }
  async function closeWhatsNew(){
    const modal=by('whatsNewModal');if(!modal.open||patchSaving)return;
    if(!by('whatsNewDismiss').checked){modal.close();return;}
    const key=patchDialogKey,version=patchDialogVersion;
    if(!key||key!==accountKey){modal.close();return;}
    patchSaving=true;by('whatsNewContinue').disabled=true;by('whatsNewDismiss').disabled=true;
    by('whatsNewError').textContent='';
    try{
      await request('/api/account',{method:'POST',token:await accountAuth(key),data:{action:'dismissPatchNotes',version}});
      modal.close();
    }catch{by('whatsNewError').textContent='Could not save your preference. Try again, or untick the box to continue.';}
    finally{patchSaving=false;by('whatsNewContinue').disabled=false;by('whatsNewDismiss').disabled=false;}
  }
  const isKey=k=>typeof k==='string'&&/^[a-z0-9_-]{3,32}$/.test(k);
  let afterAccount=null, resumePurpose='continue', resumeParent=null, lobbySource=null;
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
    const iv=crypto.getRandomValues(new Uint8Array(12)),data=encoder.encode(JSON.stringify({id:s.id,token:s.token,name:s.name,campaignName:s.campaignName??null,invitation:s.invitation??null,host:s.host===true}));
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
    const items=await Promise.all(r.sessions.map(async row=>{
      try{return {session:await decryptSession(key,row)};}catch{return {unreadableId:row.id};}
    }));
    const result=Object.fromEntries(items.filter(x=>x.session).map(x=>[x.session.id,x.session]));
    // An unreadable record must not block other campaigns or be overwritten.
    Object.defineProperty(result,'dismissedPatchThrough',{value:r.dismissedPatchThrough??0,enumerable:false});
    Object.defineProperty(result,'unreadable',{value:new Set(items.filter(x=>x.unreadableId).map(x=>x.unreadableId)),enumerable:false});
    return result;
  }
  async function saveAccountSession(s,key=accountKey,onlyMissing=false){
    if(!key)return true;
    if(key!==accountKey)throw Error('Username changed. Try Sync again.');
    s.unsynced=true;persist();
    await request('/api/account',{method:'POST',token:await accountAuth(key),data:{action:onlyMissing?'link':'save',id:s.id,ciphertext:await encryptSession(key,s)}});
    if(key===accountKey){delete s.unsynced;persist();}
    return true;
  }
  async function removeAccountSession(s,key=accountKey){
    if(!key)return;
    await request('/api/account',{method:'POST',token:await accountAuth(key),data:{action:'remove',id:s.id}});
  }
  // A server-side account entry links an existing player token; it is not the
  // campaign itself. Never discard an authenticated browser's only copy of that
  // token just because its account row is absent or unreadable.
  function mergeAccount(remote,local=sessions){
    const merged={...remote};
    for(const s of Object.values(local).filter(validSession)){
      const linked=remote[s.id];
      if(linked?.token===s.token){
        if(s.pending)merged[s.id].pending=s.pending;
      }else{
        merged[s.id]={...s,unsynced:true};
        if(linked||remote.unreadable.has(s.id))merged[s.id].syncConflict=true;
        else delete merged[s.id].syncConflict;
      }
    }
    return merged;
  }
  function accountStatus(remote,linked=0,unavailable=0){
    const saved=Object.values(sessions).filter(validSession);
    const missing=saved.filter(s=>s.unsynced&&!s.syncConflict).length,conflicts=saved.filter(s=>s.syncConflict).length;
    const verified=Object.values(remote).length;
    const parts=[linked?linked+' campaign'+(linked===1?'':'s')+' recovered and linked.':'',verified+' campaign'+(verified===1?'':'s')+' linked to '+accountKey+'.',
      missing?missing+' saved only on this device. '+(unavailable?'Could not verify or upload; try Sync again.':'Use Sync on this device to link them.'):'',
      conflicts?conflicts+' campaign'+(conflicts===1?' has':'s have')+' a different or unreadable account record. Local access was retained; no other player was overwritten.':'',
      remote.unreadable.size?remote.unreadable.size+' unreadable account record'+(remote.unreadable.size===1?'':'s')+'.':'',
      !verified&&!saved.length?'Check the username shown on the device that can enter the campaign (not the player name). Sync there first, then here.':''];
    return parts.filter(Boolean).join(' ');
  }
  async function refreshAccount(repair=false){
    if(!accountKey||accountBusy||busy)return;
    const key=accountKey,g=generation;accountBusy=true;
    const current=()=>key===accountKey&&g===generation&&mode==='resume'&&!busy;
    message(repair?'Checking and syncing campaigns…':'Checking linked campaigns…');
    try{
      let remote=await fetchAccount(key);
      if(!current())return;
      sessions=mergeAccount(remote);persist();
      let linked=0,unavailable=0;const uploaded=[];
      if(repair){
        // Only explicit Sync relinks cache-only records (an absent row can also
        // mean another device intentionally used Forget). Check the original
        // player token before writing, and never replace a different seat.
        for(const s of Object.values(sessions).filter(s=>s.unsynced&&!s.syncConflict)){
          if(!current())return;
          try{
            const lobby=await request('/api/games/'+s.id,{token:s.token});
            if(!current())return;
            s.host=lobby.me===lobby.hostId;s.campaignName=lobby.campaignName??null;s.invitation=lobby.invitation??null;
            await saveAccountSession(s,key,true);uploaded.push(s);
          }catch{unavailable++;}
        }
        remote=await fetchAccount(key);
        if(!current())return;
        sessions=mergeAccount(remote);persist();
        // A successful POST alone is not proof the link can be read on a new device.
        linked=uploaded.filter(s=>remote[s.id]?.token===s.token).length;unavailable+=uploaded.length-linked;
      }
      body.replaceChildren();renderSessions();message(accountStatus(remote,linked,unavailable));
      showWhatsNew(key,remote.dismissedPatchThrough);
    }catch(e){if(current())message('Account sync failed: '+e.message+' Local campaigns were retained.');}
    finally{accountBusy=false;}
  }
  async function forgetSession(s){
    // If the server has a different seat for the same campaign, Forget must
    // remove only this device's conflicting copy, never that remote seat.
    if(accountKey){
      const remote=await fetchAccount(accountKey);
      if(remote[s.id]?.token===s.token)await removeAccountSession(s);
    }
    delete sessions[s.id];persist();
  }
  async function handleKicked(s,g){
    if(!s||g!==generation)return;
    const key=accountKey;
    // Do not touch a replacement session or a different username.
    if(sessions[s.id]?.token===s.token){delete sessions[s.id];persist();}
    clearPending(s.id+'|'+(s.name||'').toLowerCase());
    if(s.invitation?.code)clearPending(s.invitation.code+'|'+(s.name||'').toLowerCase());
    stop();mode='removed';
    const removedGeneration=generation;
    by('multiplayerTitle').textContent='Removed from lobby';body.replaceChildren();
    body.append(el('p','The host removed you from '+campaignTitle(s)+'.','menu-note'));
    body.append(action('Join game',()=>show('join')),action('Back to menu',back));
    message('Your previous player session is no longer valid.');
    if(key){
      try{
        const remote=await fetchAccount(key);
        if(removedGeneration===generation&&accountKey===key&&remote[s.id]?.token===s.token)await removeAccountSession(s,key);
      }catch{ /* Revoked server credentials stay invalid even if account cleanup cannot complete. */ }
    }
  }
  function renderAccount(){
    const box=el('div','','save-row account-row'),detail=el('div','','save-detail');
    detail.append(el('strong',accountKey?'Playing as '+accountKey:'Enter your username'));
    if(accountKey){
      detail.append(el('small','Testing only · anyone using this username can access these campaigns.'));
      box.append(detail,action('Sync',()=>{if(accountBusy){message('Still checking the account. Wait a moment, then click Sync again.');return;}void refreshAccount(true);}),
        action('Switch username',()=>{if(accountBusy||busy)return;if(Object.values(sessions).some(s=>s.unsynced)){message('Sync unsaved campaigns before switching username.');return;}try{localStorage.removeItem(ACCOUNT_KEY);localStorage.removeItem(ACCOUNT_CACHE);}catch{message('Could not clear the username from this browser.');return;}accountKey=null;patchShownFor=null;sessions=loadSessions(KEY);body.replaceChildren();renderSessions();}));
    }else{
      detail.append(el('small','Use the same account username on any device (shown as “Playing as” on the other device), not necessarily your in-game player name. No password or email. Testing only: usernames are not private.'));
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
              if(!sessions[s.id]&&!remote.unreadable.has(s.id)){
                try{const lobby=await request('/api/games/'+s.id,{token:s.token});s.host=lobby.me===lobby.hostId;s.campaignName=lobby.campaignName??null;sessions[s.id]=s;await saveAccountSession(s,key,true);}catch{ /* Keep the browser's original session for a later recovery. */ }
              }
              if(sessions[s.id]?.token===s.token&&!sessions[s.id].unsynced){delete guest[s.id];localStorage.setItem(KEY,JSON.stringify(guest));}
            }
          }
          const confirmed=await fetchAccount(key);
          if(g!==generation||mode!=='resume'||key!==accountKey)return;
          sessions=mergeAccount(confirmed);persist();
          message('Username connected. '+accountStatus(confirmed));
          const next=afterAccount;afterAccount=null;
          if(next){accountBusy=false;show(next.which,next.id);}else{body.replaceChildren();renderSessions();}
          showWhatsNew(key,confirmed.dismissedPatchThrough);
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
  function campaignRoster(lobby){
    return (Array.isArray(lobby?.players)?lobby.players:[]).filter(p=>p&&Object.hasOwn(kingdoms,p.kingdom)&&typeof p.name==='string').map(p=>({kingdom:p.kingdom,name:p.name}));
  }
  function stop(){closeSuggestions();generation++;syncEpoch++;synced=null;syncToken=null;localRevision=0;failures=0;syncMono=0;clearTimeout(timer);timer=null;busy=false;commandBusy=false;pollInFlight=false;active=null;view=null;gameplay=false;checkedHealth=false;}
  function back(){
    if(['lobby','review','entering','removed'].includes(mode)&&lobbySource){const source=lobbySource;return show(source.which,source.id,source.parent);}
    if(mode==='resume'&&resumeParent){const source=resumeParent;return show(source.which,source.id);}
    const target=afterAccount||['host','join'].includes(mode)?'new':'home';
    afterAccount=null;resumeParent=null;lobbySource=null;stop();panel.hidden=true;mode='';menuPage(target);
  }
  function showTestSaves(){afterAccount=null;stop();mode='';panel.hidden=true;menuPage('continue-tests');}
  function leaveGame(){stop();panel.hidden=true;mode='';}
  async function checkHealth(){const g=generation;try{const health=await request('/api/health');if(g!==generation)return;gameplay=health.gameplay===true;checkedHealth=true;}catch{if(g===generation){gameplay=false;checkedHealth=false;}}}
  function capacityNotice(){
    const note=el('p','Checking server campaign slots…','menu-note');body.append(note);
    request('/api/capacity').then(v=>{if(!note.isConnected)return;const n=Object.values(v.cleaned||{}).reduce((a,b)=>a+b,0);note.textContent=v.used+' / '+v.max+' server campaign slots occupied · '+v.available+' available.'+(n?' Automatically cleared '+n+' unused or test campaign slot'+(n===1?'':'s')+'.':'')+(v.counts?' '+v.counts.running+' running · '+v.counts.lobby+' waiting lobbies.':'')+' Continue lists only campaigns linked to your username.';}).catch(()=>{if(note.isConnected)note.textContent='Server capacity could not be checked. The four-slot limit is server-wide.';});
  }
  function show(which,id='',parent=null){
    resumePurpose=which==='suggestions'?'suggestions':'continue';
    if(which==='suggestions')which='resume';
    afterAccount=null;resumeParent=parent;lobbySource={which,id,parent};
    if((which==='host'||which==='join')&&!accountKey){afterAccount={which,id};which='resume';}
    stop();mode=which;menuPage('multiplayer');panel.hidden=false;body.replaceChildren();message('');
    by('multiplayerTitle').textContent=which==='host'?'Host game':which==='join'?'Join game':resumePurpose==='suggestions'?'Suggestion Box':'Continue campaign';
    if(which==='resume'){const g=generation;renderSessions();void refreshAccount().then(()=>{if(g===generation&&mode==='resume'&&validId(id)&&validSession(sessions[id]))void resume(id);});return;}
    if(which==='host')capacityNotice();
    const form=el('form');form.className='menu-actions';form.noValidate=true;
    const name=el('input');name.required=true;name.id='mpPlayerName';name.maxLength=32;name.placeholder='Player name';name.autocomplete='nickname';if(accountKey)name.value=accountKey;name.setAttribute('aria-label','Player name');
    const nameLabel=el('label','Player name');nameLabel.htmlFor=name.id;form.append(nameLabel,name);
    let code,temporary,mapSelect,lengthSelect,campaignName,listed;
    if(which==='host'){
      campaignName=el('input');campaignName.id='mpCampaignName';campaignName.required=true;campaignName.maxLength=64;campaignName.placeholder='e.g. War of the Three Crowns';campaignName.autocomplete='off';
      const titleLabel=el('label','Game name');titleLabel.htmlFor=campaignName.id;form.prepend(titleLabel,campaignName);
      const visibilityLabel=el('label','','campaign-visibility');listed=el('input');listed.type='checkbox';listed.id='mpListed';listed.checked=true;visibilityLabel.append(listed,document.createTextNode(' Show in Join Game list'));form.append(visibilityLabel);
      const mapLabelEl=el('label','Campaign map');mapLabelEl.htmlFor='mpMapVersion';mapSelect=el('select');mapSelect.id='mpMapVersion';mapSelect.setAttribute('aria-label','Campaign map');
      for(const v of newMaps){const o=el('option',mapLabel[v]+' map');o.value=v;o.disabled=true;mapSelect.append(o);}const preview=campaignPreview(mapSelect.value||newMaps[0]);
      mapSelect.addEventListener('change',()=>updatePreview(preview,mapSelect.value));
      form.append(mapLabelEl,mapSelect,preview);
      const lengthLabel=el('label','Campaign length');lengthLabel.htmlFor='mpVictoryTarget';lengthSelect=el('select');lengthSelect.id='mpVictoryTarget';for(const [v,label] of [[1000,'Short · 1,000 VP'],[1500,'Medium · 1,500 VP'],[2000,'Long · 2,000 VP']]){const o=el('option',label);o.value=v;lengthSelect.append(o);}lengthSelect.value='1500';form.append(lengthLabel,lengthSelect);
      // Do not offer expanded worlds until the deployed server confirms capability.
      request('/api/health').then(h=>{if(!mapSelect.isConnected)return;for(const o of mapSelect.options)o.disabled=!h.newMapVersions?.includes(Number(o.value));updatePreview(preview,mapSelect.value||newMaps[0]);}).catch(()=>{});
      const label=el('label','','campaign-visibility');temporary=el('input');temporary.type='checkbox';temporary.id='mpTemporary';label.append(temporary,document.createTextNode(' Temporary test campaign (automatically deleted after 1 hour)'));form.append(label);}
    if(which==='join'){code=el('input');code.id='mpInviteCode';code.type='text';code.autocomplete='off';code.spellcheck=false;code.placeholder='e.g. 48271';code.value=id;code.setAttribute('aria-label','Campaign code');const codeLabel=el('label','5-digit invitation code or link');codeLabel.htmlFor=code.id;form.append(codeLabel,code);}
    const submit=el('button',which==='host'?'Create lobby':'Join game','menu-button primary');submit.type='submit';form.append(submit);
    const submitJoin=async (e,selection=null)=>{
      e.preventDefault();if(busy)return;
      const player=name.value.trim();if(!player||player.length>32){message('Enter a player name of 1–32 characters.');return;}
      if(which==='host'&&(!campaignName.value.trim()||campaignName.value.trim().length>64)){message('Enter a game name of 1–64 characters.');campaignName.focus();return;}
      const gameId=which==='join'?(selection?.id||inviteId(code.value)):null;
      if(which==='join'&&!gameId){message('Choose a listed game, or enter a five-digit invitation code or link.');return;}
      if(gameId&&validSession(sessions[gameId])){await resume(gameId);return;}
      if(validCode(gameId)){const saved=Object.values(sessions).find(s=>validSession(s)&&s.invitation?.code===gameId&&s.invitation.expiresAt>Date.now()&&(s.name||'').toLowerCase()===player.toLowerCase());if(saved){await resume(saved.id);return;}}
      const g=generation;busy=true;submit.disabled=true;submit.textContent=which==='host'?'Creating…':'Joining…';message(which==='host'?'Creating campaign…':'Joining '+(selection?.campaignName||'campaign')+'…');
      const attemptKey=which==='join'?gameId+'|'+player.toLowerCase():null;
      try{
        const result=await request(which==='host'?'/api/games':validCode(gameId)?'/api/join/'+gameId:'/api/games/'+gameId+'/join',{method:'POST',data:{name:player,...(which==='host'?{campaignName:campaignName.value.trim(),listed:listed.checked,temporary:temporary.checked,mapVersion:Number(mapSelect.value),victoryTarget:Number(lengthSelect.value)}:{}),...(attemptKey?{joinToken:pendingJoin(attemptKey)}:{})}});
        const s={id:result.lobby.id,token:result.sessionToken,name:player,campaignName:result.lobby.campaignName??null,invitation:result.lobby.invitation??null,host:result.lobby.me===result.lobby.hostId};
        if(!validSession(s))throw Error('Invalid session returned by server.');
        if(accountKey)s.unsynced=true;
        sessions[s.id]=s;let saved=persist();
        if(accountKey){try{await saveAccountSession(s);saved=true;}catch{saved=false;}}
        if(attemptKey&&saved)clearPending(attemptKey);
        if(g!==generation)return;
        active=s;view=result.lobby;mode='lobby';if(view.status!=='running')renderLobby();message(saved?(which==='join'?'Joined campaign. Choose your kingdom.':'Campaign created. Share your invitation code.'):'Account or browser could not save your session. Keep this tab open and use Sync under Continue Game.');
        busy=false;poll();if(view.status==='running')await enterLive();else{await checkHealth();if(g===generation&&mode==='lobby')renderLobby();}
      }catch(e){if(g===generation){if(e.code==='KICKED'&&attemptKey)clearPending(attemptKey);message(e.message==='Failed to fetch'?'Cannot connect to the multiplayer API. Check the Worker deployment and CORS settings.':e.message);if(e.code==='CAMPAIGN_LIMIT'&&!by('manageCampaigns')){const b=action('Manage campaigns',()=>show('resume','',{which,id}));b.id='manageCampaigns';body.append(b);}}}
      finally{if(g===generation){busy=false;submit.disabled=false;submit.textContent=which==='host'?'Create lobby':'Join game';}}
    };
    form.addEventListener('submit',submitJoin);
    body.append(form);
    if(which==='join'){
      const directory=el('section','','campaign-directory');directory.setAttribute('aria-label','Available campaigns');
      const heading=el('div','','campaign-directory-heading');heading.append(el('strong','Listed games'));
      const list=el('div','','campaign-list');list.setAttribute('aria-live','polite');list.append(el('p','Loading games…','muted'));
      const refresh=action('Refresh',loadDirectory);heading.append(refresh);directory.append(heading,list);
      form.insertBefore(directory,code.previousElementSibling);
      async function loadDirectory(){
        refresh.disabled=true;
        try{
          const result=await request('/api/games');if(!directory.isConnected)return;
          list.replaceChildren();
          const campaigns=Array.isArray(result.campaigns)?result.campaigns:[];
          if(!campaigns.length)list.append(el('p',result.unavailable?'Some games could not be loaded. Try Refresh.':'No listed games. You can still join by invitation.','menu-note'));
          for(const game of campaigns){
            if(!validId(game.id)||typeof game.campaignName!=='string')continue;
            const row=el('div','','campaign-list-row'),detail=el('div','','save-detail');
            const state=game.status==='running'?'Running':game.joinable?'Waiting for players':'Full';
            detail.append(el('strong',game.campaignName),el('small',(mapLabel[game.mapVersion]||'Campaign')+' map · '+game.playerCount+'/'+game.maxPlayers+' players · '+state));
            const joined=validSession(sessions[game.id]);
            const join=action(joined?'Reconnect':game.joinable?'Join':state,()=>{if(busy)return;if(joined){void resume(game.id);return;}void submitJoin({preventDefault(){}},game);},!joined&&!game.joinable);
            detail.prepend(campaignPreview(game.mapVersion));row.append(detail,join);list.append(row);
          }
          if(result.unavailable&&campaigns.length)list.append(el('small','Some games could not be loaded.','muted'));
        }catch(e){if(directory.isConnected)list.replaceChildren(el('p','Game list unavailable. Join by invitation or try Refresh.','menu-note'));}
        finally{refresh.disabled=false;}
      }
      void loadDirectory();body.append(el('p','You can also join a private game using its invitation.','menu-note'));code.addEventListener('input',()=>{if(validCode(code.value.trim())&&name.value.trim()){if(form.requestSubmit)form.requestSubmit();else submitJoin({preventDefault(){}});}});}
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
          if(remote[s.id]||remote.unreadable.has(s.id)||sessions[s.id]){unavailable++;continue;}
          try{
            const lobby=await request('/api/games/'+s.id,{token:s.token});
            if(key!==accountKey||g!==generation||mode!=='resume')break;
            s.host=lobby.me===lobby.hostId;s.campaignName=lobby.campaignName??null;sessions[s.id]=s;
            await saveAccountSession(s,key,true);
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
    renderAccount();renderBrowserRecovery();
    if(resumePurpose==='suggestions'){renderSuggestionCampaigns();return;}
    const items=Object.values(sessions).filter(validSession);
    if(!items.length){body.append(el('p',accountKey?'No multiplayer campaigns linked to this username. On the device where you can enter your campaign, open Continue, check the account username and click Sync. Then Sync here.':'No multiplayer campaigns saved in this browser.','muted'));return;}
    for(const s of items){
      const row=el('div','','save-row campaign-save-row'), detail=el('div','','save-detail campaign-save-title');
      const title=el('strong',campaignTitle(s));detail.append(title);
      const meta=el('div','','campaign-save-meta'),status=el('span','Loading…','campaign-save-status');
      meta.append(status,el('small',s.invitation?.code?'Code '+s.invitation.code:''),el('small',s.syncConflict?'Account conflict · local copy retained':s.unsynced?'Not synced':''));
      const roster=el('div','Loading players…','campaign-save-roster'),actions=el('div','','campaign-save-actions');
      const reconnect=action('Reconnect',()=>resume(s.id));reconnect.className='action campaign-reconnect';
      const management=el('div','','campaign-save-management');
      const forget=action('Forget',async()=>{if(busy||accountBusy||!confirm('Remove this saved session? This does not stop the campaign, but you may lose access to your player.'))return;busy=true;try{await forgetSession(s);if(row.isConnected){body.replaceChildren();renderSessions();}}catch(e){message(e.message);}finally{busy=false;}});forget.classList.add('campaign-management-action');management.append(forget);
      actions.append(reconnect,management);row.append(detail,meta,roster,actions);body.append(row);
      // Old saved sessions do not include host metadata; verify with the server.
      const addDelete=()=>{
        if(!row.isConnected)return;
        const remove=action('Delete campaign',async()=>{
          if(busy||accountBusy||!confirm('Are you sure you want to permanently delete this campaign for ALL players? Its world, armies, and progress will be lost. This cannot be undone.'))return;
          busy=true;remove.disabled=true;
          try{
            const result=await request('/api/games/'+s.id+'/delete',{method:'POST',token:s.token,data:{confirm:s.id}});
            if(!result.deleted)throw Error('Deletion was not confirmed.');
            let syncFailed=false;try{await forgetSession(s);}catch{syncFailed=true;delete sessions[s.id];persist();}
            if(syncFailed){sessions[s.id]=s;persist();message('World deleted. Account list cleanup failed; use Forget on this stale entry.');return;}
            if(row.isConnected){body.replaceChildren();renderSessions();message('Campaign deleted for all players.');}
          }catch(e){if(row.isConnected)message(e.message);}
          finally{busy=false;remove.disabled=false;}
        });remove.classList.add('campaign-management-action');management.append(remove);
      };
      request('/api/games/'+s.id,{token:s.token}).then(lobby=>{
        if(!row.isConnected)return;s.host=lobby.me===lobby.hostId;s.campaignName=lobby.campaignName??null;title.textContent=campaignTitle(lobby);persist();const players=Array.isArray(lobby.players)?lobby.players:[];
        status.textContent=lobby.status==='running'?'Running':'Waiting in lobby';
        meta.append(el('small',(mapLabel[lobby.mapVersion??2]||'Campaign')+' map · '+players.length+'/'+maxPlayers(lobby)+' players'));
        if(lobby.temporaryExpiresAt)meta.append(el('small','Expires '+new Date(lobby.temporaryExpiresAt).toLocaleString()));
        roster.replaceChildren();
        for(const player of players){
          if(!player||typeof player.name!=='string')continue;
          const item=el('div','','campaign-roster-player'),crest=el('img');
          if(Object.hasOwn(kingdoms,player.kingdom)){crest.src='assets/sigil-'+player.kingdom+'.webp';crest.alt=kingdoms[player.kingdom];crest.title=kingdoms[player.kingdom];item.append(crest);}
          const name=el('span',player.name+(player.id===lobby.me?' (you)':''));if(player.id===lobby.hostId)name.title='Host';item.append(name);roster.append(item);
        }
        if(!roster.children.length)roster.textContent='No players yet.';
        if(s.host)addDelete();
      }).catch(e=>{if(!row.isConnected)return;status.textContent=e.status===404?'Unavailable':'Could not load';roster.textContent=e.code==='KICKED'?'Removed by the host.':e.status===404?'Campaign no longer exists.':'Player list unavailable.';if(e.status===404&&s.host)addDelete();});
    }
  }
  async function resume(id){
    if(busy||!validSession(sessions[id]))return;const g=generation;busy=true;message('Reconnecting…');
    try{const s=sessions[id];const next=await request('/api/games/'+id,{token:s.token});if(g!==generation)return;active=s;view=next;mode='lobby';if(view.status==='running'){await enterLive();return;}renderLobby();message('Reconnected.');busy=false;poll();await checkHealth();if(g===generation&&mode==='lobby')renderLobby();}
    catch(e){if(g===generation){if(e.code==='KICKED')await handleKicked(sessions[id],g);else message(e.message);}}
    finally{if(g===generation)busy=false;}
  }
  // Suggestions remain scoped to the existing campaign and its authenticated player.
  function renderSuggestionCampaigns(){
    body.append(el('p','Choose a campaign to read or submit suggestions.','menu-note'));
    const items=Object.values(sessions).filter(validSession);
    if(!items.length){body.append(el('p','No multiplayer campaigns saved. Connect your username to find linked campaigns.','muted'));return;}
    for(const s of items){
      const row=el('div','','save-row'),detail=el('div','','save-detail');
      const title=el('strong',campaignTitle(s)),info=el('small','Checking campaign…');detail.append(title,info);
      const open=action('Open suggestions',()=>{},true);row.append(detail,open);body.append(row);
      const g=generation;
      request('/api/games/'+s.id,{token:s.token}).then(lobby=>{
        if(g!==generation||!row.isConnected||resumePurpose!=='suggestions')return;
        title.textContent=campaignTitle(lobby);info.textContent=lobby.status==='running'?'Running':'Waiting in lobby';
        open.disabled=false;
        open.addEventListener('click',()=>{if(busy||g!==generation||mode!=='resume')return;active=s;view=lobby;mode='suggestions-board';openSuggestions();});
      }).catch(e=>{if(g===generation&&row.isConnected)info.textContent=e.message;});
    }
  }
  // Full-page board, independent of lobby roster rerenders and world state.
  let suggestionRequest=null;
  function closeSuggestions(){
    const page=by('suggestionPage');if(page.hidden)return;
    page.hidden=true;by('mainMenu').hidden=false;suggestionRequest=null;
    window.scrollTo(0,0);
  }
  function openSuggestions(){
    if(!active||mode!=='suggestions-board')return;
    const page=by('suggestionPage');if(!page.hidden)return;
    const form=by('suggestionForm'),input=by('suggestionText'),submit=by('suggestionSubmit'),refresh=by('suggestionRefresh'),list=by('suggestionList'),feedback=by('suggestionFeedback'),filter=by('suggestionFilter'),add=by('suggestionAdd');
    const session=active,g=generation,path='/api/games/'+session.id+'/suggestions';
    const valid=()=>!page.hidden&&g===generation&&active===session&&suggestionRequest===load;
    let pending=false,retry=null,entries=[];
    by('suggestionCampaign').textContent=campaignTitle(view);
    input.value='';form.hidden=true;add.setAttribute('aria-expanded','false');list.replaceChildren();feedback.textContent='';submit.disabled=false;refresh.disabled=false;filter.replaceChildren();input.disabled=false;
    function updateFilter(){
      const selected=filter.value;
      const players=new Map((view?.players||[]).map(p=>[p.id,p.name]));
      for(const entry of entries)if(!players.has(entry.member))players.set(entry.member,entry.author);
      const counts=new Map();for(const e of entries)counts.set(e.member,(counts.get(e.member)||0)+1);
      filter.replaceChildren(new Option('All players ('+entries.length+')',''));
      for(const [member,name] of [...players].sort((a,b)=>a[1].localeCompare(b[1])))filter.add(new Option(name+' ('+(counts.get(member)||0)+')',member));
      if(players.has(selected))filter.value=selected;
    }
    function display(){
      list.replaceChildren();
      const rows=entries.filter(e=>!filter.value||e.member===filter.value);
      if(!rows.length){list.append(el('li',filter.value?'No suggestions from this player.':'No suggestions yet.','suggestion-empty'));return;}
      for(const entry of rows){
        const item=el('li','','suggestion-entry'),head=el('div','','suggestion-entry-head');
        const author=el('strong',entry.author);const remove=action('Delete',()=>{
          if(pending||!valid())return;
          if(window.confirm('Delete this suggestion by '+entry.author+' for everyone?'))void load({action:'delete',member:entry.member,id:entry.id});
        },!entry.id||!entry.member||pending);
        remove.classList.add('suggestion-delete');remove.setAttribute('aria-label','Delete suggestion by '+entry.author);
        head.append(author,remove);item.append(head,el('p',entry.text));list.append(item);
      }
    }
    function setComposer(open){form.hidden=!open;add.setAttribute('aria-expanded',String(open));if(open)input.focus();}
    async function load(data){
      if(!valid()||pending)return;
      const deleting=data?.action==='delete';pending=true;submit.disabled=true;refresh.disabled=true;input.disabled=!!data;
      for(const button of list.querySelectorAll('button'))button.disabled=true;
      feedback.textContent=deleting?'Deleting…':data?'Saving…':'Loading suggestions…';
      try{
        const result=await request(path,data?{method:'POST',token:session.token,data}:{token:session.token});
        if(!valid())return;entries=result.entries;updateFilter();
        if(data&&!deleting){input.value='';retry=null;filter.value='';setComposer(false);}
        feedback.textContent=deleting?'Suggestion deleted.':data?'Suggestion submitted.':'';
      }catch(e){if(valid())feedback.textContent=e.message;}
      finally{if(valid()){pending=false;submit.disabled=false;refresh.disabled=false;input.disabled=false;display();}}
    }
    form.onsubmit=e=>{e.preventDefault();const text=input.value.trim();if(!text||pending||!valid())return;if(retry?.text!==text)retry={id:crypto.randomUUID(),text};void load(retry);};
    add.onclick=()=>setComposer(form.hidden);by('suggestionCancel').onclick=()=>setComposer(false);
    by('suggestionBack').onclick=()=>show('suggestions');
    filter.onchange=display;refresh.onclick=()=>void load();suggestionRequest=load;
    updateFilter();by('mainMenu').hidden=true;page.hidden=false;window.scrollTo(0,0);void load();
  }
  function renderLobby(){
    if(!active||!view||!['lobby','review'].includes(mode))return;
    by('multiplayerTitle').textContent=campaignTitle(view);body.replaceChildren();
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
    const list=el('div','','menu-actions');for(const p of view.players){
      const row=el('div','','campaign-list-row'),detail=el('div','','save-detail');
      detail.append(el('strong',p.name+(p.id===view.hostId?' (host)':'')),el('small',kingdoms[p.kingdom]||'Selecting kingdom'));
      row.append(detail);
      if(view.me===view.hostId&&p.id!==view.hostId){
        const kick=action('Kick',()=>{if(!busy&&confirm('Remove '+p.name+' from this lobby? Their kingdom will become available.'))void command('kick',{playerId:p.id});});
        kick.setAttribute('aria-label','Kick '+p.name);row.append(kick);
      }
      list.append(row);
    }
    body.append(el('h3','Players'),list);
    if(view.me===view.hostId){const start=action(gameplay?'Start campaign ('+view.players.length+' '+(view.players.length===1?'player':'players')+')':(checkedHealth?'Start campaign — server not enabled':'Start campaign — checking server'),()=>command('start',{}),!gameplay||!view.canStart);start.className='menu-button primary';body.append(start);}
    body.append(el('p',gameplay?'Start with 1–'+maxPlayers(view)+' players. Every joined player must choose a different kingdom. Empty kingdoms remain passive; no new players can join after start.':(checkedHealth?'The deployed server has not enabled gameplay yet.':'Could not verify the deployed gameplay API.'),'menu-note'));
  }
  async function command(kind,data){
    if(!active)return;if(busy){message('An order is already being processed. Try again shortly.');return;}const g=generation,s=active;busy=true;message(kind==='start'?'Starting campaign…':kind==='kick'?'Removing player…':'Updating kingdom selection…');
    try{const next=await request('/api/games/'+s.id+'/'+kind,{method:'POST',token:s.token,data});if(g===generation){view=next;renderLobby();message(kind==='start'?'Campaign started.':kind==='kick'?'Player removed.':data.kingdom?'Kingdom selected.':'Kingdom released.');if(view.status==='running')await enterLive();}}
    catch(e){if(g===generation){if(e.code==='KICKED')await handleKicked(s,g);else message(e.message);}}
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
    closeSuggestions();const g=generation,s=active;mode='entering';message('Loading campaign…');
    try{
      const packet=await refreshLive(s,true);
      if(g!==generation)return;
      if(!window.KingdomsLive)throw Error('Refresh the game to load the latest version.');
      const snapshot=acceptSync(packet);if(!snapshot)throw Error('Campaign state missing.');window.KingdomsLive.enter(snapshot,dispatch,campaignRoster(view));mode='live';connection(true);message('');poll();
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
      }catch(e){if(g===generation){if(mode==='lobby'&&e.code==='KICKED')await handleKicked(active,g);else if(mode==='lobby')message('Refresh failed: '+e.message);else connection(false);}}
      finally{if(g===generation)pollInFlight=false;}}
      if(g===generation)poll();
    },delay??(mode==='live'?livePollDelay(synced,performance.now()-syncMono,failures):5000));
  }
  function onResume(){if(document.hidden){clearTimeout(timer);timer=null;return;}if(active&&['lobby','live'].includes(mode)&&!pollInFlight&&!commandBusy&&!busy)poll(0);}
  document.addEventListener('visibilitychange',onResume);window.addEventListener('focus',onResume);
  by('whatsNewContinue').addEventListener('click',()=>void closeWhatsNew());
  by('whatsNewModal').addEventListener('cancel',e=>{e.preventDefault();void closeWhatsNew();});
  window.Multiplayer={show,back,leaveGame,showTestSaves};
  // A remembered username counts as a login on a fresh page load.
  if(accountKey)void checkWhatsNew(accountKey);
  const id=new URL(location.href).searchParams.get('game');
  if(validCode(id))show('join',id);
  else if(validId(id)){show(validSession(sessions[id.toLowerCase()])?'resume':'join',id.toLowerCase());}
})();

