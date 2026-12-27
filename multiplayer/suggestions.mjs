import {LobbyError} from './lobby.mjs';

// Called only after campaign membership is authenticated by the Worker.
// A retried submission with the same member/id is idempotent, including on reconnect.
export function suggestionBox(sql,player,body=null,now=Date.now()){
  if(body!==null){
    const {id,text}=body;
    if(typeof id!=='string'||!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id))throw new LobbyError(400,'INVALID_SUGGESTION','Invalid suggestion identifier.');
    if(typeof text!=='string'||!text.trim()||text.trim().length>2000)throw new LobbyError(400,'INVALID_SUGGESTION','Enter a suggestion of 1–2,000 characters.');
    const prior=[...sql.exec('SELECT text FROM campaign_suggestions WHERE member=? AND id=?',player.id,id)][0];
    if(prior&&prior.text!==text.trim())throw new LobbyError(409,'SUGGESTION_CONFLICT','Suggestion identifier already used.');
    if(!prior)sql.exec('INSERT INTO campaign_suggestions(member,id,author,text,created_at) VALUES(?,?,?,?,?)',player.id,id,player.name,text.trim(),now);
  }
  // No credentials or internal member identifiers are exposed.
  return {entries:[...sql.exec('SELECT author,text,created_at AS createdAt FROM campaign_suggestions ORDER BY created_at DESC, rowid DESC')]};
}
