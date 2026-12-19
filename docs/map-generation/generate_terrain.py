#!/usr/bin/env python3
"""Generate/validate draft terrain on a prior grid; no runtime changes.
Usage: generate_terrain.py BASE_PLAN OUTPUT_PLAN [seed]
Retains land budget, region counts and allocated site coordinates.
Lake reshaping exchanges land/water cells inside the same region.
"""
import json,sys,math,random,collections,itertools
from pathlib import Path
D=[(1,0),(0,1),(-1,1),(-1,0),(0,-1),(1,-1)]
def ns(a):return [(a[0]+x,a[1]+y) for x,y in D]
def ds(a,b):return max(abs(a[0]-b[0]),abs(a[1]-b[1]),abs(a[0]+a[1]-b[0]-b[1]))
def xy(a):return (1.5*a[0],math.sqrt(3)*(a[1]+a[0]/2))
def comps(s):
 rem=set(s);out=[]
 while rem:
  a=min(rem);q=[a];rem.remove(a)
  for b in q:
   for c in ns(b):
    if c in rem:rem.remove(c);q.append(c)
  out.append(set(q))
 return sorted(out,key=lambda a:(-len(a),min(a)))
def bfs(s,start):
 q=list(start);d=dict.fromkeys(q,0)
 for a in q:
  for b in ns(a):
   if b in s and b not in d:d[b]=d[a]+1;q.append(b)
 return d
def center(s):
 X=sum(xy(a)[0] for a in s)/len(s);Y=sum(xy(a)[1] for a in s)/len(s)
 return min(s,key=lambda a:((xy(a)[0]-X)**2+(xy(a)[1]-Y)**2,a))
def centroid(s):return tuple(sum(xy(a)[i] for a in s)/len(s) for i in [0,1])
def main(m,seed):
 rng=random.Random(seed); rows={tuple(r[:2]):r[:] for r in m['rows']};water={tuple(r[:2]):r[:] for r in m['water']}
 land=set(rows);original_land=land.copy();allcells=land|set(water)
 player=m['playerKeys'];n=len(player);caps=[tuple(r) for r in m['metrics']['capital_hexes']]
 capset=set(caps);sites={a:r for a,r in rows.items() if len(r)>6};harbors={a for a,r in sites.items() if r[7]=='harbor'}
 reg={k:{a for a,r in rows.items() if r[4]==k} for k in m['regions']};own={a:r[4] for a,r in rows.items()}
 lakecomps=comps(set(water));ocean=lakecomps[0];lakes=[v for v in lakecomps[1:] if len(v)>4]
 orig_lakes=[s.copy() for s in lakes];protect=set(sites)|{tuple(m['metrics']['center'])}
 # Keep adjacent lake mouths available for every feature harbor. Candidate swaps are paired by region.
 def valid_swap(a,b,lake):
  k=own[a]
  if a in protect or any(c in ocean for c in ns(a)):return False
  if not any(c in reg[k]-{a} for c in ns(b)):return False
  sr=(reg[k]-{a})|{b}
  if len(bfs(sr,[min(sr)]))!=len(sr):return False
  sl=(lake-{b})|{a}
  if len(bfs(sl,[min(sl)]))!=len(sl):return False
  if any(all(v in (land-{a})|{b} for v in ns(h)) for h in harbors if b in ns(h)):return False
  # Preserve player/neutral borders at towers and camps.
  if any(r[7]=='watchtower' and r[11] and not any(own.get(v)==r[11] and v!=a or v==b and k==r[11] for v in ns(h)) for h,r in sites.items() if a in ns(h) or b in ns(h)):return False
  if any(r[7]=='barbarian' and not any((own.get(v) in player and v!=a) or (v==b and k in player) for v in ns(h)) for h,r in sites.items() if a in ns(h) or b in ns(h)):return False
  return True
 # Sculpt each lake using several directional arms and asymmetric opposite recesses.
 # Optimize toward an elongated, multi-lobed shoreline with more perimeter at fixed area.
 for idx,lake in enumerate(lakes):
  cx,cy=centroid(lake);theta=rng.uniform(0,math.tau);angle2=theta+rng.choice([1.5,2.1,2.6]);size=len(lake);R=math.sqrt(size*2.598/math.pi)
  def score(a):
   x,y=xy(a);x-=cx;y-=cy
   u=x*math.cos(theta)+y*math.sin(theta);v=-x*math.sin(theta)+y*math.cos(theta)
   th=math.atan2(y,x);rho=math.hypot(x,y)
   # Two different lobes + asymmetric elongated trunk, jagged intermediate shoreline.
   trunk=1-math.hypot(u/(R*1.52),v/(R*.67))
   def lobe(ang,offs,w,h):
    u=x*math.cos(ang)+y*math.sin(ang)-offs;v=-x*math.sin(ang)+y*math.cos(ang)
    return 1-math.hypot(u/w,v/h)
   z=max(trunk,lobe(angle2,R*.83,R*.82,R*.38),lobe(theta-1.0,R*.8,R*.64,R*.43))
   return z+0.12*math.sin(th*5+idx)+0.06*math.cos(th*9+seed%9)
  # Replacements may backfill a whole side of the lake while digging a longer arm.
  for step in range(round(size*.65)):
   add={a for b in lake for a in ns(b) if a in land and a not in protect and not any(c in ocean for c in ns(a))}
   rem={b for b in lake if any(c in land for c in ns(b))}
   pairs=[]
   for a in sorted(add,key=score,reverse=True)[:28]:
    for b in sorted(rem,key=score)[:28]:
     if score(a)-score(b)<.025:continue
     if a not in ns(b) and any(c in reg[own[a]] for c in ns(b)):
      pairs.append((score(a)-score(b),a,b))
   pairs.sort(reverse=True)
   swap=next(((a,b) for _,a,b in pairs if valid_swap(a,b,lake)),None)
   if swap is None:break
   a,b=swap;k=own.pop(a);old=rows.pop(a);wb=water.pop(b);water[a]=old[:4]+['water'];rows[b]=wb[:4]+[k,'grassland'];own[b]=k;reg[k].remove(a);reg[k].add(b)
   land.remove(a);land.add(b);lake.remove(b);lake.add(a)
 # Validate geography before any capital adjustments. If existing capital distance off by >1,
 # choose the closest compatible interior capital tile giving a common radius (swap its site).
 cent=center(land);dc=bfs(land,[cent]);assert len(dc)==len(land)
 old_caps=caps[:]
 current=[dc[a] for a in caps]
 if max(current)-min(current)>1:
  avail=[[a for a in reg[k] if a==caps[i] or (a not in sites and all(own.get(b)==k for b in ns(a)))] for i,k in enumerate(player)]
  common=set.intersection(*(set(dc[a] for a in z) for z in avail))
  if common:
   R=min(common,key=lambda r:sum(abs(r-x) for x in current));new=[min((a for a in z if dc[a]==R),key=lambda a:(ds(a,caps[i]),a)) for i,z in enumerate(avail)]
   for i,(a,b) in enumerate(zip(caps,new)):
    if a==b:continue
    rows[b]=rows[b][:6]+rows[a][6:];rows[a]=rows[a][:6];sites[b]=rows[b];sites.pop(a);caps[i]=b
   capset=set(caps)
 # No arbitrary new region ownership: areas are invariant by construction.
 coast={a for a in land if any(b not in land for b in ns(a))}
 # Reset old biome assignment, explicitly mark new terrain and coastal adjacency.
 terrain={a:'coast' if a in coast else 'grassland' for a in land}
 for a,r in sites.items():
  if r[7]=='mine' and a not in coast:terrain[a]='hill'
  if r[7] in ('farm','town') and a not in coast:terrain[a]='grassland'
 used=set();river_paths=[]
 # River path search: snake single induced paths (no touching non-consecutive river hexes).
 # Generate many candidates per lake; greedily maximize coverage of different capital approaches.
 empty=land-set(sites)-{cent};all_lake=set().union(*lakes);lake_near={a for a in land if any(b in all_lake for b in ns(a))}
 def river_candidate(lake):
  starts=[a for b in sorted(lake) for a in ns(b) if a in empty and a not in used]
  if not starts:return None
  a=rng.choice(starts);path=[a];L=rng.randint(6,10);dir0=None;turns=0
  for i in range(1,L):
   opts=[]
   for d,b in enumerate(ns(path[-1])):
    if b not in empty or b in used or b in path or b in lake_near or any(c in path[:-1] for c in ns(b)) or any(c in used for c in ns(b)):continue
    # Prefer bends, outward motion, avoid straight canals; coast can terminate the river.
    md=min(ds(b,c) for c in lake);old=min(ds(path[-1],c) for c in lake)
    if md<old-1:continue
    val=(1 if dir0 is not None and d!=dir0 else 0)*.9+(.32 if md>old else 0)+rng.random()*1.5
    opts.append((val,b,d))
   if not opts:break
   _,b,d=max(opts);turns+=dir0 is not None and d!=dir0;dir0=d;path.append(b)
  if len(path)<6 or turns<2:return None
  if any(c in used for a in path for c in ns(a)):return None
  return path
 # Desired output: 4/6/8 independent river courses (roughly one per player),
 # with each lake represented and approaches as broadly served as geometry permits.
 target={5:5,6:6,8:8}.get(n,n);lake_counts=[0]*len(lakes)
 while len(river_paths)<target:
  candidates=[]
  for li,lake in enumerate(lakes):
   for j in range(100):
    p=river_candidate(lake)
    if not p:continue
    # Favor a new underserved capital approach and avoid stacking outlets.
    d0=[min([ds(c,a) for pp in river_paths for a in pp['hexes']] or [99]) for c in caps]
    d1=[min(d,min(ds(c,a) for a in p)) for d,c in zip(d0,caps)]
    coverage=sum(min(d,20)-min(t,20) for d,t in zip(d0,d1))
    spacing=min([ds(a,b) for pp in river_paths for a in p for b in pp['hexes']] or [10])
    value=coverage*3+min(spacing,8)*1.5+len(p)*.18-lake_counts[li]*3+min(ds(p[0],p[-1]),8)*.2
    if lake_counts[li]==0:value+=25
    candidates.append((value+rng.random()*.25,li,p))
  if not candidates:raise ValueError('Unable to allocate requested river coverage')
  _,li,p=max(candidates);lake_counts[li]+=1
  for a in p:terrain[a]='river';used.add(a)
  river_paths.append({'lake':li+1,'hexes':p,'length':len(p)})
 # Force forest terrain around actual resource forests, then add additional groves.
 # Biomes are separate from coast adjacency. Components never merge inadvertently.
 forestsites={a for a,r in sites.items() if r[7]=='forest'}
 forestgroups=[];forest_set=set()
 for grp in comps(forestsites):
  if len(grp)>5:raise ValueError('Connected forest sites >5')
  forestgroups.append(set(grp));forest_set|=grp
 for grp in forestgroups:
  goal=max(len(grp),rng.randint(3,5))
  while len(grp)<goal:
   opt={b for a in grp for b in ns(a) if b in empty and b not in used and b not in forest_set and not any(c in forest_set-grp for c in ns(b))}
   if not opt:
    if len(grp)>=3:break
    raise ValueError('Cannot grow resource forest grove')
   b=rng.choice(sorted(opt));grp.add(b);forest_set.add(b)
 for a in forest_set:terrain[a]='forest'
 used|=forest_set
 # Mountains: exactly one small cluster in every player region; one in each
 # neutral approach sector; two smaller central clusters. Keep 1-hex gaps.
 mountains=set();mountgroups=[]
 def spread_sector(a):
  x,y=xy(a);u,v=xy(cent);ang=math.atan2(y-v,x-u)
  return min(range(n),key=lambda i:abs(math.atan2(math.sin(ang-math.atan2(xy(caps[i])[1]-v,xy(caps[i])[0]-u)),math.cos(ang-math.atan2(xy(caps[i])[1]-v,xy(caps[i])[0]-u)))))
 def grow(seed,allowed,L,existing=set(),shape=None):
  grp={seed}
  for _ in range(L-1):
   opts={b for a in grp for b in ns(a) if b in allowed-grp and not any(c in existing for c in ns(b))}
   if not opts:return None
   # Randomized compact growth with occasional small lobes.
   b=max(sorted(opts),key=lambda b:(sum(c in grp for c in ns(b))*.30 + rng.random()*2+(shape(b) if shape else 0)))
   grp.add(b)
  return grp
 def mountain(allowed):
  allowed={a for a in allowed&empty-used-coast if not any(b in mountains for b in ns(a))}
  for a in sorted(allowed,key=lambda a:(min([ds(a,b) for b in mountains] or [15])+rng.random()*5),reverse=True)[:100]:
   g=grow(a,allowed,rng.randint(2,4),mountains)
   if g:
    mountains.update(g);mountgroups.append(g);used.update(g)
    for b in g:terrain[b]='mountain'
    return True
  return False
 for i,k in enumerate(player):
  if not mountain(reg[k]):raise ValueError('Missing player mountain')
 neutral=land-set().union(*(reg[k] for k in player))
 for i in range(n):
  if not mountain({a for a in neutral if spread_sector(a)==i}):raise ValueError('Missing sector mountain')
 for _ in range(2):mountain({a for a in neutral if ds(a,cent)<=16})
 # Distinct large terrain regions with one connected patch of each type.
 def biome(kind,L,rank):
  allowed=empty-used-coast
  pool=sorted(allowed,key=lambda a:rank(a)+rng.random()*4,reverse=True)
  for start in pool[:150]:
   if len(bfs(allowed,[start]))<L:continue
   g=grow(start,allowed,L,shape=lambda a:rank(a)*.09-ds(a,start)*.09)
   if not g:continue
   used.update(g)
   for a in g:terrain[a]=kind
   return g
  raise ValueError('Could not generate '+kind)
 snow=biome('snow',rng.randint(30,46),lambda a:-xy(a)[1])
 desert=biome('desert',rng.randint(28,48),lambda a:xy(a)[1]*.83+xy(a)[0]*.15)
 swamp=biome('swamp',rng.randint(25,42),lambda a:-min(ds(a,b) for b in all_lake)*1.8-abs(xy(a)[1]-7)*.18)
 dark=biome('darklands',rng.randint(22,39),lambda a:min(ds(a,b) for b in snow|desert|swamp)*.7+xy(a)[0]*.35)
 # Add non-resource groves of 3-5 tiles, scattered around all sectors.
 for sector in range(n):
  for j in range(3):
   allowed={a for a in empty-used if not any(b in forest_set for b in ns(a)) and spread_sector(a)==sector}
   pool=sorted(allowed,key=lambda a:(min([ds(a,b) for b in forest_set] or [10])+rng.random()*4),reverse=True)
   for a in pool[:60]:
    g=grow(a,allowed,rng.randint(3,5),forest_set)
    if g:
     forest_set.update(g);used.update(g)
     for b in g:terrain[b]='forest'
     break
 # Low rolling hills in small groups; open land remains abundant.
 for i in range(n):
  for j in range(2):
   allowed={a for a in empty-used-coast if spread_sector(a)==i}
   if allowed:
    start=rng.choice(sorted(allowed));g=grow(start,allowed,rng.randint(4,8))
    if g:
     used.update(g)
     for a in g:terrain[a]='hill'
 # Final hard validations and updated route metrics.
 counts=collections.Counter(terrain.values());groups={k:[len(g) for g in comps({a for a in land if terrain[a]==k})] for k in ('mountain','forest','river','desert','snow','swamp','darklands')}
 assert all(2<=s<=4 for s in groups['mountain']) and all(3<=s<=5 for s in groups['forest'])
 assert all(6<=s<=10 for s in groups['river'])
 for k,lo,hi in [('desert',20,50),('snow',20,50),('swamp',20,50),('darklands',10,40)]:assert len(groups[k])==1 and lo<=groups[k][0]<=hi
 assert len(land)==len(original_land) and len(bfs(land,[cent]))==len(land)
 assert len(comps(set(water)))==len(lakecomps)
 for k,s in reg.items():assert len(bfs(s,[min(s)]))==len(s) and len(s)==sum(r[4]==k for r in m['rows'])
 assert all(any(b not in land for b in ns(a)) for a in harbors)
 for a,r in sites.items():
  if r[7]=='forest':assert terrain[a]=='forest'
  if r[7]=='watchtower':assert any(own.get(b)==r[11] for b in ns(a))
  if r[7]=='barbarian':assert any(own.get(b) in player for b in ns(a))
 assert len(sites)==sum(len(r)>6 for r in m['rows'])
 dc=bfs(land,[cent]);dists=[dc[a] for a in caps];paths=[bfs(land,[c]) for c in caps];ring=[paths[i][caps[(i+1)%n]] for i in range(n)]
 assert max(dists)-min(dists)<=1 and max(ring)-min(ring)<=4,(dists,ring)
 # Preserve site network under existing 10-hex order range. Check all sites within each region
 # can be reached via repeated legal orders from its capital (one command per <=10 connected steps).
 for k,c in zip(player,caps):
  ss={a for a in sites if own[a]==k};seen={c}
  for a in list(seen):pass
  q=[c]
  for a in q:
   for b in ss-seen:
    if bfs(land,[a]).get(b,999)<=10:seen.add(b);q.append(b)
  assert seen==ss
 # Update capital, route and region separation metrics.
 M=m['metrics'];M['center']=list(cent);M['center_id']='h%d_%d'%cent;M['center_xy']=rows[cent][2:4];M['capital_hexes']=[list(c) for c in caps];M['capital_center_distances']=dists;M['capital_distances']=[[d[c] for c in caps] for d in paths];M['adjacent_capital_distances']=ring;M['nearest_capital_distances']=[min(d[c] for c in caps if c!=caps[i]) for i,d in enumerate(paths)]
 fronts=[bfs(land,reg[k]) for k in player];M['frontier_distances']=[[min(d[a] for a in reg[k]) for k in player] for d in fronts];M['adjacent_frontier_distances']=[M['frontier_distances'][i][(i+1)%n] for i in range(n)]
 adj={k:{own[b] for a in s for b in ns(a) if b in land and own[b]!=k} for k,s in reg.items()}
 def regdist(k):
  q=[k];d={k:0}
  for a in q:
   for b in sorted(adj[a]):
    if b not in d:d[b]=d[a]+1;q.append(b)
  return d
 M['neutral_regions_between']=[[max(0,regdist(k)[l]-1) for l in player] for k in player];M['adjacent_neutral_region_counts']=[M['neutral_regions_between'][i][(i+1)%n] for i in range(n)]
 assert min(M['adjacent_neutral_region_counts'])>=1
 M['terrain_counts']=dict(counts);M['components']=groups;M['rivers']=river_paths
 def perim(s):return sum(b not in s for a in s for b in ns(a))
 M['lakes']=[{'hexes':len(s),'perimeter_edges':perim(s),'previous_perimeter_edges':perim(old),'changed_tiles':len(s-old),'hex_coordinates':sorted(s)} for s,old in zip(lakes,orig_lakes)]
 M['obstacle_sectors']=[{'kingdom':k,'mountains':sum(spread_sector(a)==i for a in mountains),'river_hexes':sum(spread_sector(a)==i for a in used if terrain[a]=='river'),'nearest_river':min(ds(c,a) for p in river_paths for a in p['hexes'])} for i,(k,c) in enumerate(zip(player,caps))]
 M['moved_capitals']=[{'kingdom':k,'from':a,'to':b} for k,a,b in zip(player,old_caps,caps) if a!=b];M['water_hexes']=len(water)
 for a,r in rows.items():r[5]=terrain[a]
 for k,c in zip(player,caps):m['regions'][k]['hub']=rows[c][2:4]
 m['rows']=[rows[a] for a in sorted(rows)];m['water']=[water[a] for a in sorted(water)];m['coastal_hexes']=sorted(coast);m['terrain_generation_seed']=seed
 return m
if __name__=='__main__':
 source,out=sys.argv[1:3];seed=int(sys.argv[3]) if len(sys.argv)>3 else 7619
 data=json.load(open(source));best=None
 for i in range(30):
  try:
   m=main(json.loads(json.dumps(data)),seed+i);M=m['metrics']
   s=M['obstacle_sectors'];quality=sum(min(p['changed_tiles'],20) for p in M['lakes'])*2+sum(p['perimeter_edges']-p['previous_perimeter_edges'] for p in M['lakes'])-2*(max(x['river_hexes'] for x in s)-min(x['river_hexes'] for x in s))-sum(x['river_hexes']==0 for x in s)*10
   if best is None or quality>best[0]:best=(quality,m);print('candidate',seed+i,round(quality,2),M['capital_center_distances'],M['adjacent_capital_distances'],[(p['hexes'],p['changed_tiles'],p['perimeter_edges']) for p in M['lakes']],M['obstacle_sectors'],flush=True)
   if i>=4 and best and all(x['river_hexes']>0 for x in best[1]['metrics']['obstacle_sectors']):break
  except (AssertionError,ValueError) as e:print('retry',seed+i,repr(e),flush=True)
 if not best:raise SystemExit('No validated terrain plan')
 # Final artwork footprints use the updated owner-approved 5–8-hex rule.
 from refine_terrain_groups import refine
 from expand_biomes import expand
 for j in range(60):
  try:
   final_plan=refine(json.loads(json.dumps(best[1])),seed+j)
   final_plan=expand(final_plan,seed+j+1927);break
  except (AssertionError,ValueError):continue
 else:raise SystemExit('No validated cohesive final terrain plan')
 best=(best[0],final_plan)
 Path(out).write_text(json.dumps(best[1],separators=(',',':')))
 print('FINAL',len(data['playerKeys']),best[1]['metrics']['terrain_counts'],best[1]['metrics']['components'],flush=True)
