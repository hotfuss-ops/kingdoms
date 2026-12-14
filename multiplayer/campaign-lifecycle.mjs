// Server-side lifecycle policy. Never identify a normal running campaign by inactivity.
export const TEST_TTL=60*60*1000;
export const RESERVATION_GRACE=2*60*1000;
export const UNUSED_LOBBY_TTL=24*60*60*1000;
// Exact synthetic host name verified in qa/v48-live-verification/v48-verification.yml.
// Only single-member legacy QA worlds with the same kingdom as that script qualify.
export function isLegacyQA(lobby){
 const p=lobby?.players?.[0];
 return !!lobby&&lobby.players.length===1&&p.id===lobby.hostId&&p.name==='V48 QA disposable'&&(!p.kingdom||p.kingdom==='sol');
}
export function temporaryExpiry(lobby){
 if(!lobby)return null;
 if(Number.isFinite(lobby.temporaryExpiresAt)&&lobby.temporaryExpiresAt>0)return lobby.temporaryExpiresAt;
 if(isLegacyQA(lobby)&&Number.isFinite(lobby.createdAt))return lobby.createdAt+TEST_TTL;
 return null;
}
export function cleanupReason(lobby,hasWorld,reservedAt,now){
 if(!lobby)return !hasWorld&&now-reservedAt>=RESERVATION_GRACE?'staleReservation':null;
 const expiry=temporaryExpiry(lobby);
 if(expiry!==null&&now>=expiry)return 'expiredTest';
 if(!hasWorld&&lobby.status==='lobby'&&lobby.players.length===1&&!lobby.players[0].kingdom&&Number.isFinite(lobby.createdAt)&&now-lobby.createdAt>=UNUSED_LOBBY_TTL)return 'unusedLobby';
 return null;
}
