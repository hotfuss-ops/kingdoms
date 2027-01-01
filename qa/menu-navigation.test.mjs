import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {webcrypto} from 'node:crypto';
const source=readFileSync('multiplayer-client.js','utf8');
const html=readFileSync('index.html','utf8');
const id='a'.repeat(32),token='b'.repeat(72);
const session={id,token,name:'Tester',campaignName:'Campaign'};
const wait=()=>new Promise(r=>setImmediate(r));
class Element {
 constructor(tag='div',text=''){this.tagName=tag;this.textContent=text;this.children=[];this.events={};this.style={};this.hidden=false;this.disabled=false;this.isConnected=true;this.value='';this.className='';this.classList={add:(...names)=>{this.className=[...new Set([...this.className.split(/\s+/).filter(Boolean),...names])].join(' ');},toggle(){},contains:name=>this.className.split(/\s+/).includes(name)};}
 append(...items){this.children.push(...items);for(const n of items)if(n&&typeof n==='object')n.parent=this;}
 prepend(...items){this.children.unshift(...items);}
 replaceChildren(...items){this.children=[];this.append(...items);}
 setAttribute(){} addEventListener(k,fn){(this.events[k]??=[]).push(fn);}
 querySelectorAll(tag){return this.children.flatMap(n=>n instanceof Element?[...(n.tagName===tag?[n]:[]),...n.querySelectorAll(tag)]:[]);}
 querySelector(){return null;}
 insertBefore(e){this.append(e);}
 add(e){this.append(e);}
 focus(){}
 get options(){return this.children;}
 get previousElementSibling(){return null;}
 get open(){return false;}
}
function fixture(status='running',isHost=true){
 const nodes=new Map(), get=id=>{if(!nodes.has(id))nodes.set(id,new Element());return nodes.get(id);};
 get('suggestionPage').hidden=true;
 const calls=[],entries=[{id:'one',member:'me',author:'Tester',text:'Keep this suggestion'}],lobby={id,campaignName:'Campaign',status,me:'me',hostId:isHost?'me':'other',players:[{id:'me',name:'Tester',kingdom:'sol'}],mapVersion:16,kingdoms:['sol'],maxPlayers:3};
 const values=new Map([['kingdoms-beta-username-v1','tester'],['kingdoms-beta-account-cache-v1',JSON.stringify({[id]:session})]]);
 const context={window:null,document:{getElementById:get,createElement:t=>new Element(t),createTextNode:t=>new Element('text',t),addEventListener(){},hidden:false},location:{origin:'https://kingdoms.swkraths89.workers.dev',href:'https://kingdoms.swkraths89.workers.dev/'},
 URL,AbortController,TextEncoder,TextDecoder,crypto:webcrypto,performance,Option:Element,localStorage:{getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)},menuPage:p=>{calls.push(['menu',p]);},setTimeout:()=>1,clearTimeout(){},scrollTo(){},addEventListener(){},confirm:()=>true,
 fetch:async(url)=>{const path=new URL(url,context.location.origin).pathname;calls.push(['fetch',path]);let data;
 if(path==='/api/account')data={sessions:[],dismissedPatchThrough:999};
 else if(path.endsWith('/suggestions'))data={entries};
 else if(path.endsWith('/view'))data={site:{},realm:{},serverNow:1};
 else if(path==='/api/games/'+id)data=lobby;
 else if(path==='/api/health')data={gameplay:true,newMapVersions:[16,17,18,19]};
 else if(path==='/api/capacity')data={used:1,max:4,available:3};
 else if(path==='/api/games')data={campaigns:[]};
 else throw Error('Unexpected '+path);
 return {ok:true,json:async()=>data};},
 KingdomsLive:{enter:()=>calls.push(['enter']),connection(){}}
 };
 context.window=context;vm.createContext(context);vm.runInContext(source.replace(/\}\)\(\);\s*$/,'window.__navTest={resume,mode:()=>mode,accountBusy:()=>accountBusy};})();'),context);
 return {context,get,calls,click:async label=>{const b=get('multiplayerBody').querySelectorAll('button').find(b=>b.textContent===label&&!b.disabled);assert.ok(b,'missing '+label);for(const f of b.events.click||[])await f(); await wait();},settle:async()=>{for(let i=0;i<100;i++){await wait();if(!context.__navTest.accountBusy())break;await new Promise(r=>setTimeout(r,5));}assert.equal(context.__navTest.accountBusy(),false);for(let i=0;i<3;i++)await wait();}};
}
test('running reconnect enters live state without a campaign review or suggestions',async()=>{
 const f=fixture();f.context.Multiplayer.show('resume');await f.settle();
 await f.context.__navTest.resume(id);assert.equal(f.context.__navTest.mode(),'live');assert.ok(f.calls.some(c=>c[0]==='enter'));assert.ok(!f.calls.some(c=>String(c[1]).endsWith('/suggestions')));assert.equal(f.get('suggestionPage').hidden,true);
});
test('waiting lobby Back returns to Continue, then main menu',async()=>{
 const f=fixture('lobby');f.context.Multiplayer.show('resume');await f.settle();await f.context.__navTest.resume(id);
 assert.equal(f.context.__navTest.mode(),'lobby');assert.ok(!f.get('multiplayerBody').querySelectorAll('button').some(b=>b.textContent==='Suggestion Box'));
 f.context.Multiplayer.back();assert.equal(f.context.__navTest.mode(),'resume');f.context.Multiplayer.back();assert.deepEqual(f.calls.at(-1),['menu','home']);
});
test('suggestions are opened independently and Back returns to campaign selector',async()=>{
 const f=fixture();f.context.Multiplayer.show('suggestions');await f.settle();await f.click('Open suggestions');
 assert.equal(f.context.__navTest.mode(),'suggestions-board');assert.equal(f.get('suggestionPage').hidden,false);assert.ok(f.calls.some(c=>String(c[1]).endsWith('/suggestions')));assert.ok(!f.calls.some(c=>c[0]==='enter'));
 f.get('suggestionBack').onclick();await f.settle();assert.equal(f.get('suggestionPage').hidden,true);assert.equal(f.get('multiplayerTitle').textContent,'Suggestion Box');f.context.Multiplayer.back();assert.deepEqual(f.calls.at(-1),['menu','home']);
});
test('host and join forms return to New Game; a joined lobby returns to Join first',async()=>{
 const f=fixture('lobby');f.context.Multiplayer.show('host');f.context.Multiplayer.back();assert.deepEqual(f.calls.at(-1),['menu','new']);
 f.context.Multiplayer.show('join');await f.settle();await f.context.__navTest.resume(id);f.context.Multiplayer.back();assert.equal(f.get('multiplayerTitle').textContent,'Join game');f.context.Multiplayer.back();assert.deepEqual(f.calls.at(-1),['menu','new']);
});
test('main menu and local test hubs maintain parents and editor leaves to origin',()=>{
 assert.match(html,/Tools and Testing<\/button><button[^>]+>Suggestion Box<\/button>/);
 const game=readFileSync('game.js','utf8');const fragment=game.slice(game.indexOf("let menuCurrent='home'"),game.indexOf('function resetTestView'));
 const panels=new Map(),$=k=>{if(!panels.has(k))panels.set(k,{hidden:false});return panels.get(k);};const c={window:{},$,menuStatus(){},renderSaveList(){}};vm.createContext(c);vm.runInContext(fragment,c);
 c.menuPage('tools');c.menuPage('test-hub');c.menuPage('test');c.menuBack('test-hub');assert.equal($('menuTestHub').hidden,false);c.menuBack('tools');assert.equal($('menuTools').hidden,false);
 c.menuPage('home');c.menuPage('test-hub');c.menuBack('tools');assert.equal($('menuHome').hidden,false);
 const editor=readFileSync('map-editor.js','utf8');assert.match(editor,/function close\(\)\{if\(m\)\{library\(\);return;\}/);assert.doesNotMatch(editor,/root.menuPage\('home'\)/);
});

test('Continue makes Reconnect primary and groups muted management actions, with host-only confirmed deletion',async()=>{
 const f=fixture();f.context.Multiplayer.show('resume');await f.settle();
 const buttons=f.get('multiplayerBody').querySelectorAll('button'), reconnect=buttons.find(b=>b.textContent==='Reconnect'),forget=buttons.find(b=>b.textContent==='Forget'),remove=buttons.find(b=>b.textContent==='Delete campaign');
 assert.ok(reconnect?.classList.contains('campaign-reconnect'));assert.ok(!reconnect.classList.contains('secondary'));
 assert.ok(forget?.classList.contains('campaign-management-action'));assert.ok(remove?.classList.contains('campaign-management-action'));assert.equal(forget.parent,remove.parent);assert.equal(forget.parent.className,'campaign-save-management');assert.equal(reconnect.parent.children[0],reconnect);
 const confirmations=[];f.context.confirm=message=>{confirmations.push(message);return false;};await f.click('Delete campaign');assert.match(confirmations[0],/permanently delete this campaign for ALL players/);assert.ok(!f.calls.some(c=>String(c[1]).endsWith('/delete')));
 const guest=fixture('running',false);guest.context.Multiplayer.show('resume');await guest.settle();assert.ok(!guest.get('multiplayerBody').querySelectorAll('button').some(b=>b.textContent==='Delete campaign'));
});
