#!/usr/bin/env python3
"""Grid-first enlargement of existing snow, desert and swamp footprints.
Decorative landmarks are metadata only, never gameplay locations."""
import json,sys,random,math,collections
from pathlib import Path
from refine_terrain_groups import ns,ds,comps
KINDS=('snow','desert','swamp')
def expand(m,seed=1927,factor=2):
 if m.get('terrain_art_revision',0)>=4:raise ValueError('This plan already contains the expanded biome pass')
 rng=random.Random(seed)
 rows={tuple(r[:2]):r for r in m['rows']}
 water={tuple(r[:2]):r for r in m['water']}
 land=set(rows);sites={a:r for a,r in rows.items() if len(r)>6}
 centre=tuple(m['metrics']['center'])
 old={a:r[5] for a,r in rows.items()};ter=old.copy()
 def distance(a,pts):return min(ds(a,b) for b in pts)
 old_counts={t:sum(v==t for v in old.values()) for t in KINDS}
 for t in KINDS:
  g={a for a in land if ter[a]==t}
  if not g:raise ValueError('Missing '+t)
  starting=g.copy();c=(sum(a[0] for a in g)/len(g),sum(a[1] for a in g)/len(g))
  # Preserve all settlements/resource sites, coastal geography, forests,
  # mountains, river routes, and the central hex. Grow organically through
  # connected unoccupied grassland/hills.
  goal=math.ceil(len(g)*factor)
  while len(g)<goal:
   opts={b for a in g for b in ns(a) if b in land and b not in sites and b!=centre and ter[b] in ('grassland','hill')}
   if not opts:
    # If absolutely necessary, convert an unoccupied coastal land cell; actual land/water geometry is unchanged.
    opts={b for a in g for b in ns(a) if b in land and b not in sites and b!=centre and ter[b]=='coast'}
   if not opts:raise ValueError('No room to enlarge '+t)
   def score(a):
    adjacent=sum(b in g for b in ns(a))
    d=distance(a,starting)
    near_river=sum(b in rows and ter[b]=='river' for b in ns(a))
    near_water=sum(b in water for b in ns(a))
    return adjacent*.65 - d*.34 + rng.random()*1.95 + (0.32*near_river+0.15*near_water if t=='swamp' else 0)
   b=max(sorted(opts),key=score)
   g.add(b);ter[b]=t
  assert len(comps(g))==1
  assert len(g)>=2*old_counts[t]
 for a,r in rows.items():r[5]=ter[a]
 assert all(ter[a]==old[a] for a in sites)
 assert all(ter[a]==old[a] for a in land if old[a] in ('river','forest','mountain','darklands'))
 detail=[r for r in m.get('grassland_art',[]) if ter[tuple(r[:2])]=='grassland']
 m['grassland_art']=detail
 M=m['metrics']
 # Split remaining field groups after biome growth if necessary.
 detail_map={tuple(r[:2]):r[2] for r in detail}
 M['grassland_art_groups']=[{'art_class':k,'hexes':sorted(g)} for k in sorted(set(detail_map.values())) for g in comps({a for a,v in detail_map.items() if v==k})]
 M['grassland_art_counts']=dict(collections.Counter(detail_map.values()))
 groups={k:comps({a for a in land if ter[a]==k}) for k in ['mountain','forest','river','desert','snow','swamp','darklands']}
 M['components']={k:[len(g) for g in v] for k,v in groups.items()}
 M['terrain_counts']=dict(collections.Counter(ter.values()))
 M['terrain_art_footprints']=[{'terrain':k,'hexes':sorted(g)} for k in ('mountain','forest','desert','snow','swamp','darklands') for g in groups[k]]
 M['biome_expansion']={t:{'before':old_counts[t],'after':M['terrain_counts'][t]} for t in KINDS}
 # Landmarks are small scattered illustrations, not capturable sites.
 marks=[];taken=[]
 def add(kind,eligible,prefer):
  candidates=sorted(a for a in eligible if a not in taken and a not in sites and a!=centre and all(ds(a,b)>=5 for b in taken))
  if not candidates:raise ValueError('No landmark space '+kind)
  a=max(candidates,key=lambda a:prefer(a)+rng.random()*.7)
  taken.append(a);r=rows.get(a,water.get(a))
  marks.append(dict(kind=kind,hex=list(a),xy=r[2:4],terrain=ter.get(a,'water'),decorative=True))
 def clearance(a):return min(5,distance(a,sites))
 desert={a for a in land if ter[a]=='desert'}
 add('desert_tower',desert,lambda a:clearance(a)+.3*sum(b in desert for b in ns(a)))
 fields={a for a,v in detail_map.items() if v=='cultivated_fields'}
 grass={a for a in land if ter[a]=='grassland'}
 add('windmill',fields or grass,lambda a:clearance(a)+.35*sum(b in fields for b in ns(a)))
 add('windmill',fields or grass,lambda a:clearance(a)+.13*min(10,distance(a,taken)))
 # Ruins on grass or hills, one near marsh and one away from it.
 marsh={a for a in land if ter[a]=='swamp'}
 hills={a for a in land if ter[a] in ('hill','grassland')}
 add('temple_ruins',hills,lambda a:clearance(a)*.5-abs(distance(a,marsh)-2)*.75)
 add('temple_ruins',hills,lambda a:clearance(a)+.25*min(15,distance(a,taken))+.5*(ter[a]=='hill'))
 # Offshore at a hex bordering land and with enough open sea, avoid harbors.
 harbors={a for a,r in sites.items() if r[7]=='harbor'}
 ocean=comps(set(water))[0]
 coastwater={a for a in water if any(b in land for b in ns(a)) and sum(b in water for b in ns(a))>=4 and 80<water[a][2]<2320 and 80<water[a][3]<1720}
 add('lighthouse',coastwater,lambda a:min(10,distance(a,harbors))+.4*sum(b in water for b in ns(a)))
 if tuple(marks[-1]['hex']) not in ocean:
  marks.pop();taken.pop()
  add('lighthouse',coastwater & ocean,lambda a:min(10,distance(a,harbors))+.4*sum(b in water for b in ns(a)))
 m['decorative_landmarks']=marks;m['terrain_art_revision']=4;m['biome_art_seed']=seed
 return m
if __name__=='__main__':
 src,dst=sys.argv[1:3];m=expand(json.load(open(src)),int(sys.argv[3]) if len(sys.argv)>3 else 1927)
 Path(dst).write_text(json.dumps(m,separators=(',',':')))
 print(len(m['playerKeys']),m['metrics']['biome_expansion'],m['decorative_landmarks'])
