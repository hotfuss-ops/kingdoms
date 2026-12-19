#!/usr/bin/env python3
"""Design-time refinement: 5–8-hex cohesive forest/mountain footprints and
cosmetic cultivated/meadow field plans; preserve the frozen geography/sites.
Usage: python refine_terrain_groups.py INPUT_PLAN OUTPUT_PLAN [SEED]
"""
import json,sys,math,random,collections
from pathlib import Path
D=[(1,0),(0,1),(-1,1),(-1,0),(0,-1),(1,-1)]
def ns(a):return [(a[0]+q,a[1]+r) for q,r in D]
def ds(a,b):return max(abs(a[0]-b[0]),abs(a[1]-b[1]),abs(a[0]+a[1]-b[0]-b[1]))
def xy(a):return (1.5*a[0],math.sqrt(3)*(a[1]+a[0]/2))
def comps(s):
 rem=set(s);out=[]
 while rem:
  q=[min(rem)];rem.remove(q[0])
  for a in q:
   for b in ns(a):
    if b in rem:rem.remove(b);q.append(b)
  out.append(set(q))
 return sorted(out,key=lambda a:(-len(a),min(a)))
def refine(m,seed=1926):
 rng=random.Random(seed);rows={tuple(r[:2]):r for r in m['rows']};land=set(rows);sites={a:r for a,r in rows.items() if len(r)>6};coast={tuple(a) for a in m.get('coastal_hexes',[]) } or {a for a in land if any(b not in land for b in ns(a))}
 terrain={a:r[5] for a,r in rows.items()};old=terrain.copy();empty=land-set(sites);center=tuple(m['metrics']['center']);caps=[tuple(a) for a in m['metrics']['capital_hexes']];n=len(caps);player=m['playerKeys']
 def sector(a):
  x,y=xy(a);u,v=xy(center);angle=math.atan2(y-v,x-u)
  return min(range(n),key=lambda i:abs(math.atan2(math.sin(angle-math.atan2(xy(caps[i])[1]-v,xy(caps[i])[0]-u)),math.cos(angle-math.atan2(xy(caps[i])[1]-v,xy(caps[i])[0]-u)))))
 # Retain exact forest resource coordinates and previous groves where possible.
 forests={a for a,t in old.items() if t=='forest'};fg=comps(forests)
 # Previous peaks become open ground until new, larger connected ranges are assigned.
 for a,t in old.items():
  if t=='mountain':terrain[a]='coast' if a in coast else 'grassland'
 forestall=set(forests)
 for g in fg:
  # More compact and organic connected silhouette, not a row of individual tiles.
  goal=max(len(g),rng.randint(5,8))
  while len(g)<goal:
   opts={b for a in g for b in ns(a) if b in empty and terrain[b] in ('coast','grassland','hill') and not any(q in forestall-g for q in ns(b)) and b!=center}
   if not opts:
    if len(g)>=5:break
    if not any(a in sites for a in g):
     for a in g:terrain[a]='coast' if a in coast else 'grassland'
     forestall-=g;g.clear();break
    raise ValueError('Insufficient contiguous space at resource forest')
   b=max(sorted(opts),key=lambda a:(sum(c in g for c in ns(a))*.8+rng.random()*1.25-(.20 if a in coast else 0)))
   g.add(b);forestall.add(b);terrain[b]='forest'
 # Keep sparse total mountain coverage: one 5–8 range per approach, with an
 # optional central range; fewer, larger footprints rather than additional peaks.
 mountains=set();old_mountain={a for a,t in old.items() if t=='mountain'}
 def grow(s,allowed,k):
  g={s}
  while len(g)<k:
   opts={b for a in g for b in ns(a) if b in allowed-g and not any(c in mountains for c in ns(b))}
   if not opts:return None
   b=max(sorted(opts),key=lambda a:sum(c in g for c in ns(a))*.7+rng.random()*1.3-0.09*ds(a,s))
   g.add(b)
  return g
 def add_range(allowed,k):
  allowed={a for a in allowed&empty-coast if terrain[a] in ('grassland','hill') and a!=center and not any(b in mountains for b in ns(a))}
  for a in sorted(allowed,key=lambda a:3*(-min(ds(a,b) for b in old_mountain))+min([ds(a,b) for b in mountains] or [15])*.30+rng.random()*3,reverse=True)[:110]:
   g=grow(a,allowed,k)
   if g:
    mountains.update(g)
    for b in g:terrain[b]='mountain'
    return True
  return False
 for i in range(n):
  assert add_range({a for a in land if sector(a)==i},rng.randint(5,7)), 'mountain sector '+str(i)
 # Central range is optional, only if not creating a concentration or obstructing any existing site.
 target=sum(t=='mountain' for t in old.values())
 if len(mountains)+5<=target+3:add_range({a for a in land if 4<=ds(center,a)<=13},min(7,max(5,target-len(mountains))))
 # Cosmetic view-only farmland/pasture/grass mosaics are explicit grid metadata;
 # they never create economic sites or change terrain travel/production semantics.
 detail={};detail_groups=[]
 def detail_group(start,typ,size):
  allowed={a for a in land if terrain[a]=='grassland' and a not in detail and (a not in sites or sites[a][7]=='farm') and a!=center}
  if start not in allowed:return
  g={start}
  while len(g)<size:
   opts={b for a in g for b in ns(a) if b in allowed-g and not any(c in detail and detail[c]==typ for c in ns(b))}
   if not opts:break
   b=max(sorted(opts),key=lambda a:sum(c in g for c in ns(a))*.55+rng.random()*1.5-.15*ds(a,start))
   g.add(b)
  if len(g)<2 and start not in sites:return
  for a in g:detail[a]=typ
  detail_groups.append({'art_class':typ,'hexes':sorted(g)})
 # Every actual pasture is represented. Adjacent farmland is only cosmetic.
 for a,r in sorted(sites.items()):
  if r[7]=='farm':detail_group(a,'cultivated_fields',rng.randint(4,8))
 # Place patchwork fields and greener pasture/meadow in a subset of settlement approaches.
 towns=[a for a,r in sites.items() if r[7]=='town']
 for k in m['regions']:
  candidates=[a for a in empty if rows[a][4]==k and terrain[a]=='grassland' and a not in detail and min(ds(a,t) for t in towns)<=3 and not any(b in detail for b in ns(a))]
  if candidates:
   a=rng.choice(sorted(candidates));detail_group(a,rng.choice(['cultivated_fields','pastoral_meadow','pastoral_meadow']),rng.randint(4,9))
 # A few natural meadows in open unoccupied plains to avoid blanket uniformity.
 for i in range(n):
  candidates=[a for a in empty if sector(a)==i and terrain[a]=='grassland' and a not in detail and not any(b in detail for b in ns(a))]
  if candidates:detail_group(rng.choice(sorted(candidates)),'wild_meadow',rng.randint(5,10))
 # Revalidate connected gameplay terrain; other terrain, sites and water are immutable.
 for a,r in rows.items():r[5]=terrain[a]
 groups={k:comps({a for a in land if terrain[a]==k}) for k in ['mountain','forest','river','desert','snow','swamp','darklands']}
 assert all(5<=len(g)<=8 for g in groups['mountain']+groups['forest']),[(k,[len(g) for g in v]) for k,v in groups.items()]
 for k in ['river','desert','snow','swamp','darklands']:assert {a for a in land if terrain[a]==k}=={a for a in land if old[a]==k}
 assert all(terrain[a]=='forest' for a,r in sites.items() if r[7]=='forest')
 assert all(terrain[a]!='mountain' for a in sites)
 M=m['metrics'];M['components']={k:[len(g) for g in v] for k,v in groups.items()};M['terrain_counts']=dict(collections.Counter(terrain.values()))
 M['terrain_art_footprints']=[{'terrain':k,'hexes':sorted(g)} for k in ('mountain','forest','desert','snow','swamp','darklands') for g in groups[k]]
 M['grassland_art_counts']=dict(collections.Counter(detail.values()));M['grassland_art_groups']=detail_groups
 for i,v in enumerate(M.get('obstacle_sectors',[])):v['mountains']=sum(sector(a)==i for a in mountains)
 m['grassland_art']=[[*a,v] for a,v in sorted(detail.items())];m['terrain_art_revision']=3;m['terrain_art_seed']=seed
 return m
if __name__=='__main__':
 source,out=sys.argv[1:3];seed=int(sys.argv[3]) if len(sys.argv)>3 else 1926
 base=json.load(open(source))
 for i in range(60):
  try:
   m=refine(json.loads(json.dumps(base)),seed+i);break
  except (AssertionError,ValueError) as e:
   print('retry',seed+i,str(e)[:110])
 else:raise SystemExit('No validated new grouping')
 Path(out).write_text(json.dumps(m,separators=(',',':')))
 M=m['metrics'];print('validated',len(m['playerKeys']),M['terrain_counts'],'mountains',M['components']['mountain'],'forests',M['components']['forest'],'cosmetic details',M['grassland_art_counts'])
