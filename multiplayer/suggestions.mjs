import {LobbyError} from './lobby.mjs';

const uuid=value=>typeof value==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value);
// Called only after campaign membership is authenticated by the Worker.
export function suggestionBox(sql,player,body=null,now=Date.now()){
  if(body!==null){
    const {id,text,action,member}=body;
    if(!uuid(id))throw new LobbyError(400,'INVALID_SUGGESTION','Invalid suggestion identifier.');
    if(action==='delete'){
      if(!uuid(member))throw new LobbyError(400,'INVALID_SUGGESTION','Invalid suggestion author identifier.');
      // All authenticated campaign members may delete any entry. Erase the text,
      // retaining its UUID as an idempotency tombstone so delayed retries cannot restore it.
      sql.exec("UPDATE campaign_suggestions SET text='' WHERE member=? AND id=?",member,id);
    }else{
      if(action!==undefined&&action!=='submit')throw new LobbyError(400,'INVALID_SUGGESTION','Unknown suggestion action.');
      if(typeof text!=='string'||!text.trim()||text.trim().length>2000)throw new LobbyError(400,'INVALID_SUGGESTION','Enter a suggestion of 1–2,000 characters.');
      const prior=[...sql.exec('SELECT text FROM campaign_suggestions WHERE member=? AND id=?',player.id,id)][0];
      if(prior&&prior.text!==''&&prior.text!==text.trim())throw new LobbyError(409,'SUGGESTION_CONFLICT','Suggestion identifier already used.');
      if(!prior)sql.exec('INSERT INTO campaign_suggestions(member,id,author,text,created_at) VALUES(?,?,?,?,?)',player.id,id,player.name,text.trim(),now);
    }
  }
  // Public campaign roster identifiers only; never credentials or tokens.
  return {entries:[...sql.exec("SELECT member,id,author,text,created_at AS createdAt FROM campaign_suggestions WHERE text<>'' ORDER BY created_at DESC, rowid DESC")]};
}
