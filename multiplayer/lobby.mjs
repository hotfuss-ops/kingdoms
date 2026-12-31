export const KINGDOMS=Object.freeze(['sol','alder','frost']);
export const MAX_PLAYERS=3; // legacy/default lobby; selected map determines its actual limit
export const CAMPAIGN_MAPS=Object.freeze({2:KINGDOMS,9:Object.freeze(['sol','alder','frost','gild','mire']),10:Object.freeze(['sol','alder','frost','azure','gild','mire']),11:Object.freeze(['sol','alder','frost','azure','gild','mire','raven','iron']),12:KINGDOMS,13:Object.freeze(['sol','alder','frost','gild','mire']),14:Object.freeze(['sol','alder','frost','azure','gild','mire']),15:Object.freeze(['sol','alder','frost','azure','gild','mire','raven','iron']),16:KINGDOMS,17:Object.freeze(['sol','alder','frost','gild','mire']),18:Object.freeze(['sol','alder','frost','azure','gild','mire']),19:Object.freeze(['sol','alder','frost','azure','gild','mire','raven','iron']),20:KINGDOMS,21:Object.freeze(['sol','alder','frost','gild','mire']),22:Object.freeze(['sol','alder','frost','azure','gild','mire']),23:Object.freeze(['sol','alder','frost','azure','gild','mire','raven','iron']),24:KINGDOMS,25:Object.freeze(['sol','alder','frost','gild','mire']),26:Object.freeze(['sol','alder','frost','azure','gild','mire']),27:Object.freeze(['sol','alder','frost','azure','gild','mire','raven','iron']),28:KINGDOMS,29:Object.freeze(['sol','alder','frost','gild','mire']),30:Object.freeze(['sol','alder','frost','azure','gild','mire']),32:Object.freeze(['sol','alder','frost','azure','gild','mire','iron']),31:Object.freeze(['sol','alder','frost','azure','gild','mire','raven','iron'])});
export function validMapVersion(v){return Number.isInteger(v)&&Object.hasOwn(CAMPAIGN_MAPS,v);}
const seats=lobby=>CAMPAIGN_MAPS[lobby.mapVersion??2];
export class LobbyError extends Error {
  constructor(status,code,message){super(message);this.status=status;this.code=code;}
}
const fail=(status,code,message)=>{throw new LobbyError(status,code,message)};
function nameOf(name){
  if(typeof name!=='string')fail(400,'INVALID_NAME','Enter a player name.');
  const n=name.trim();
  if(n.length<1||n.length>32||/[\u0000-\u001f\u007f]/.test(n))fail(400,'INVALID_NAME','Use 1–32 printable characters.');
  return n;
}
export function validateCampaignName(name){
  if(name===undefined)return null; // older clients and existing campaigns remain compatible
  if(typeof name!=='string')fail(400,'INVALID_CAMPAIGN_NAME','Enter a game name.');
  const n=name.trim();
  if(n.length<1||n.length>64||/[\u0000-\u001f\u007f]/.test(n))fail(400,'INVALID_CAMPAIGN_NAME','Use 1–64 printable characters for the game name.');
  return n;
}
export function publicLobbySummary(lobby){
  if(!lobby||lobby.listed!==true||typeof lobby.campaignName!=='string'||!lobby.campaignName||!['lobby','running'].includes(lobby.status))return null;
  const maxPlayers=seats(lobby).length;
  return {id:lobby.id,campaignName:lobby.campaignName,mapVersion:lobby.mapVersion??2,status:lobby.status,playerCount:lobby.players.length,maxPlayers,joinable:lobby.status==='lobby'&&lobby.players.length<maxPlayers,...(lobby.victoryTarget?{victoryTarget:lobby.victoryTarget}:{})};
}
export function createLobby(id,playerId,name,tokenHash,now,invitation=null,mapVersion=2,victoryTarget=1500,campaignName=undefined,listed=false){
  if(!validMapVersion(mapVersion))fail(400,'INVALID_MAP','Choose an available campaign map.');
  if(mapVersion>=16&&![1000,1500,2000].includes(victoryTarget))fail(400,'INVALID_VICTORY_TARGET','Choose Short, Medium or Long.');
  const title=validateCampaignName(campaignName);
  return {id,mapVersion,...(title?{campaignName:title,listed:listed===true}:{}),...(mapVersion>=16?{victoryTarget}:{}),status:'lobby',hostId:playerId,createdAt:now,revision:1,players:[{id:playerId,name:nameOf(name),tokenHash,kingdom:null}],startedAt:null,invitation};
}
export function member(lobby,hash){
  if(lobby.kickedTokens?.includes(hash))fail(403,'KICKED','The host removed you from this lobby.');
  const p=lobby.players.find(p=>p.tokenHash===hash);
  if(!p)fail(401,'UNAUTHORIZED','Invalid or missing player session.');
  return p;
}
export function joinLobby(lobby,playerId,name,tokenHash){
  if(lobby.kickedTokens?.includes(tokenHash))fail(403,'KICKED','The host removed you from this lobby. Join again with a new session.');
  if(lobby.status!=='lobby')fail(409,'ALREADY_STARTED','This campaign has started. Reconnect using your existing session.');
  if(lobby.players.length>=seats(lobby).length)fail(409,'LOBBY_FULL','All player seats are taken.');
  const n=nameOf(name);
  if(lobby.players.some(p=>p.name.toLowerCase()===n.toLowerCase()))fail(409,'NAME_TAKEN','Choose another player name.');
  if(lobby.players.some(p=>p.id===playerId||p.tokenHash===tokenHash))fail(409,'SESSION_EXISTS','Session already exists.');
  lobby.players.push({id:playerId,name:n,tokenHash,kingdom:null});
  lobby.revision++;
  return lobby;
}
export function kickPlayer(lobby,hash,playerId){
  const host=member(lobby,hash);
  if(host.id!==lobby.hostId)fail(403,'HOST_ONLY','Only the host can remove a player.');
  if(lobby.status!=='lobby')fail(409,'ALREADY_STARTED','Players can only be removed before the campaign starts.');
  if(typeof playerId!=='string'||!playerId)fail(400,'INVALID_PLAYER','Choose a player to remove.');
  if(playerId===lobby.hostId)fail(400,'CANNOT_KICK_HOST','The host cannot be removed.');
  const index=lobby.players.findIndex(p=>p.id===playerId);
  if(index<0)fail(404,'PLAYER_NOT_FOUND','That player is no longer in the lobby.');
  const [player]=lobby.players.splice(index,1);
  // Retain only the revoked credential hash in private lobby state, not the public roster.
  (lobby.kickedTokens??=[]).push(player.tokenHash);
  lobby.revision++;
  return lobby;
}
export function claimKingdom(lobby,hash,kingdom){
  const p=member(lobby,hash);
  if(lobby.status!=='lobby')fail(409,'ALREADY_STARTED','Kingdom assignments are locked.');
  if(kingdom!==null&&!seats(lobby).includes(kingdom))fail(400,'INVALID_KINGDOM','Choose a kingdom on this campaign map.');
  if(kingdom&&lobby.players.some(q=>q.id!==p.id&&q.kingdom===kingdom))fail(409,'KINGDOM_TAKEN','Another player already controls this kingdom.');
  if(p.kingdom!==kingdom){p.kingdom=kingdom;lobby.revision++;}
  return lobby;
}
export function canStart(lobby){
  return lobby.status==='lobby'&&lobby.players.length>=1&&lobby.players.length<=seats(lobby).length&&lobby.players.every(p=>seats(lobby).includes(p.kingdom))&&new Set(lobby.players.map(p=>p.kingdom)).size===lobby.players.length;
}
export function validateStart(lobby,hash){
  const p=member(lobby,hash);
  if(p.id!==lobby.hostId)fail(403,'HOST_ONLY','Only the host can start the campaign.');
  if(lobby.status!=='lobby')fail(409,'ALREADY_STARTED','The campaign has already started.');
  if(!canStart(lobby))fail(409,'NOT_READY','Every joined player must choose a different kingdom.');
  return true;
}
export function lobbyView(lobby,hash){
  const me=member(lobby,hash);
  return {id:lobby.id,campaignName:lobby.campaignName??null,listed:lobby.listed===true,mapVersion:lobby.mapVersion??2,...(lobby.victoryTarget?{victoryTarget:lobby.victoryTarget}:{}),maxPlayers:seats(lobby).length,kingdoms:seats(lobby),status:lobby.status,revision:lobby.revision,hostId:lobby.hostId,me:me.id,canStart:me.id===lobby.hostId&&canStart(lobby),players:lobby.players.map(({id,name,kingdom})=>({id,name,kingdom})),startedAt:lobby.startedAt,invitation:lobby.invitation??null,temporaryExpiresAt:lobby.temporaryExpiresAt??null};
}

