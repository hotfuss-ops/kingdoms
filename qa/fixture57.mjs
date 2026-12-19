/* Isolate deterministic combat math from provisioning for historical combat regressions.
   Explicit provisioning tests exercise the new modifiers independently. */
export function balanceFood(e,w,k){
 for(const [id,v] of Object.entries(w.site))if(v.owner===k&&v.b)v.b.barracks=0;
 const income=e.economy(w,k),capital=w.site[k+'0'];
 if(capital?.owner===k)capital.pop=Math.max(1,Math.round(capital.pop+(income.food-income.consume)*10));
}
