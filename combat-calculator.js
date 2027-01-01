/* Stateless calculator: the same shared combat functions used by campaign previews. */
(function(root){
 'use strict';
 const G=root.KingdomsV36,N=root.KingdomsNext;
 const clamp=(n,max)=>Math.max(0,Math.min(max,Math.floor(Number(n)||0)));
 function calculate({experimental=false,attacker={},defender={},fortification=0,tower=false}={}){
  const a=clamp(attacker.troops,10000000),d=clamp(defender.troops,10000000),fort=clamp(fortification,100);
  if(!a||!d)throw Error('Both armies must have at least one soldier.');
  const side=s=>{
   const warfare=clamp(s.warfare,100),level=clamp(s.provisioning??1,3),council={seats:s.warmaster?{marshal:'aldric'}:{}};
   // Use representative food production/demand at the chosen status. Actual
   // combat only consumes the resulting modifier, not the kingdom economy.
   const food=experimental?(level===0?90:100*N.provisioningMultipliers[level]):[90,100,110,120][level];
   if(experimental)return N.modifiers(warfare,council,food,100,Math.max(1,level));
   return {warfare:Math.max(1,warfare),warmaster:G.warmasterAttack(council),provisions:G.provisioning(food,100).attack,total:G.combatAttack(warfare,council,food,100)};
  };
  const attack=side(attacker),defense=side(defender);
  return {a,d,attack,defense,...G.battleDamage(a,d,attack.total,defense.total,fort,!!tower,experimental),...G.deterministicBattle(a,d,attack.total,defense.total,fort,!!tower,experimental)};
 }
 function open(){
  const target=document.getElementById('combatCalculator');if(!target||target.dataset.ready)return;
  target.dataset.ready='true';
  const field=(id,label,html)=>'<label for="'+id+'">'+label+html+'</label>';
  const num=(id,value,min,max)=>'<input type="number" id="'+id+'" min="'+min+'" max="'+max+'" step="1" value="'+value+'">';
  const provision=id=>'<select id="'+id+'"><option value="0">Badly provisioned</option><option value="1" selected>Adequately provisioned</option><option value="2">Well provisioned</option><option value="3">Excellently provisioned</option></select>';
  const side=(prefix,label,count)=>'<fieldset><legend>'+label+'</legend>'+field(prefix+'Troops','Troops',num(prefix+'Troops',count,1,10000000))+field(prefix+'Warfare','Warfare level',num(prefix+'Warfare',1,0,100))+field(prefix+'Provision','Provisioning',provision(prefix+'Provision'))+'<label class="combat-check"><input type="checkbox" id="'+prefix+'Warmaster"> Warmaster</label></fieldset>';
  target.innerHTML='<label for="combatVersion" class="combat-version">Ruleset<select id="combatVersion"><option value="current">Current build</option><option value="experimental">Experimental build</option></select></label><div class="combat-inputs">'+side('calcA','Attacker',500)+side('calcD','Defender',300)+'</div><div class="combat-fort">'+field('calcFort','Defender fortification level',num('calcFort',0,0,100))+'<label class="combat-check"><input type="checkbox" id="calcTower"> Watchtower (+1 defense)</label></div><div id="combatResult" aria-live="polite"></div><p class="menu-note">Deterministic combat · defender strikes first. Post-battle healing and reinforcements are not included.</p>';
  const $=id=>document.getElementById(id);
  const number=id=>Number($(id).value);
  const read=p=>({troops:number(p+'Troops'),warfare:number(p+'Warfare'),provisioning:number(p+'Provision'),warmaster:$(p+'Warmaster').checked});
  const fmt=n=>Number(n.toFixed(3)).toLocaleString();
  const plus=n=>n>=0?'+'+fmt(n):fmt(n);
  function render(){
   const experimental=$('combatVersion').value==='experimental';
   for(const p of ['calcA','calcD']){
    const opts=$(p+'Provision').options;
    opts[1].textContent=experimental?'Adequately provisioned (100%)':'Normally provisioned';
    opts[2].textContent=experimental?'Well provisioned ('+(N.provisioningMultipliers[2]*100)+'%)':'Well provisioned';
    opts[3].textContent=experimental?'Excellently provisioned ('+(N.provisioningMultipliers[3]*100)+'%)':'Excellently provisioned';
   }
   try{
    const r=calculate({experimental,attacker:read('calcA'),defender:read('calcD'),fortification:number('calcFort'),tower:$('calcTower').checked});
    const rows=[['Starting troops',fmt(r.a),fmt(r.d)],['Army size',plus(r.armySizeA),plus(r.armySizeD)],['Warfare',plus(r.attack.warfare),plus(r.defense.warfare)],['Provisioning',plus(r.attack.provisions),plus(r.defense.provisions)],['Warmaster',plus(r.attack.warmaster),plus(r.defense.warmaster)],['Fortifications','—',plus(r.armor)],['Damage per strike',fmt(r.attDamage),fmt(r.defDamage)],['Casualties',fmt(r.al),fmt(r.dl)],['Surviving troops',fmt(r.as),fmt(r.ds)]];
    $('combatResult').innerHTML='<div class="combat-victor">'+(r.won?'Attacker victory':'Defender victory')+'</div><table class="combat-results"><thead><tr><th>Modifier</th><th>Attacker</th><th>Defender</th></tr></thead><tbody>'+rows.map(([k,a,d])=>'<tr><th scope="row">'+k+'</th><td>'+a+'</td><td>'+d+'</td></tr>').join('')+'</tbody></table><p class="menu-note">'+(experimental?'Relative army-size bonus (maximum +2); fractional damage, final casualty rounding.':'Army-size bonus for each 100 troops (maximum +5); minimum Warfare 1.')+' · '+fmt(r.rounds)+' strikes</p>';
   }catch(e){$('combatResult').textContent=e.message;}
  }
  target.addEventListener('input',render);target.addEventListener('change',render);render();
 }
 root.KingdomsCombatCalculator={calculate,open};
})(globalThis);
