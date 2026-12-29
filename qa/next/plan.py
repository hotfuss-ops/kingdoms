"""Generate frozen axial grids. Run after exporting classic map JSON to /tmp/m16..19."""
from scipy.sparse import csr_matrix
from scipy.sparse.csgraph import dijkstra
import numpy as np,json,math,itertools,collections
from scipy.spatial.distance import cdist
dirs=[(1,0),(0,1),(-1,1),(-1,0),(0,-1),(1,-1)]
def norm(x):return np.linalg.norm(x,axis=-1)
def connected(ids):
 ids=set(ids)
 if not ids:return False
 q=[ids.pop()]
 for j in q:
  for x in A[j]:
   if x in ids:q.append(x);ids.remove(x)
 return not ids
def make(v):
 global A,K
 base=json.load(open('/tmp/m'+str(v)));P=base['clockwise'];N=len(P);L=[k for k in base['regions'] if k not in P];M=len(L);total=len(base['hexes'])
 # Choose an equal hex radius, minimizing adjacent step spread.
 grid=np.array(list(itertools.product(range(-36,37),repeat=2)));xy=grid@np.array([[.866025403784,.5],[0,1.]])
 angle=np.arange(N)*math.tau/N+[0,-1.8,-1.8,-1.2][v-16]
 U=np.stack([np.cos(angle),np.sin(angle)],axis=1)
 rad=np.sqrt(total*.866/math.pi);capR=[12,17,18,22][v-16]
 polar=np.arctan2(xy[:,1],xy[:,0])
 select=np.argsort(norm(xy)-.65*np.cos(N*(polar-angle[0]))-.48*np.sin(11*polar)-.3*np.cos(17*polar))[:total]
 K=xy[select];ax=grid[select];idx={tuple(h):i for i,h in enumerate(ax)}
 A=[[idx[q+x,r+y] for x,y in dirs if (q+x,r+y) in idx] for q,r in ax]
 steps=lambda d:np.maximum(np.abs(d).max(axis=-1),np.abs(d.sum(axis=-1)))
 pool=np.where(steps(ax)==capR)[0]
 opt=[pool[np.argsort(norm(K[pool]-u*(rad-4)))[:5]] for u in U]
 combos=np.array(list(itertools.product(*opt)));gaps=steps(ax[combos]-np.roll(ax[combos],1,axis=1))
 B=combos[np.argmin(np.ptp(gaps,axis=1)*10+(gaps%2).sum(axis=1)*25+norm(K[combos]-U*(rad-4)).sum(axis=1))]
 R=np.full(total,-1)
 for i,u in enumerate(U):
  home=np.argsort(norm(K-u*(rad-3.6)))[:100];assert (R[home]<0).all();R[home]=M+i
  assert sum(len(A[j])<6 for j in home)>=5
 origin=idx[0,0]
 for i in range(N):
  left=set(np.where(R<0)[0]);q=[origin];left.remove(origin)
  for j in q:
   for x in A[j]:
    if x in left:q.append(x);left.remove(x)
  for j in sorted(left,key=lambda j:-sum(R[x]==M+i for x in A[j])):
   if min(norm(K[j]-K[B]))==norm(K[j]-K[B[i]]):
    R[j]=M+i
    candidates=[l for l in np.where(R==M+i)[0] if any(x in q for x in A[l])]
    R[min(candidates,key=lambda l:norm(K[l]))]=-1
 free=np.where(R<0)[0];W=U+np.roll(U,1,axis=0);W/=norm(W)[:,None]
 n=M-2*N;theta=np.arange(n)*math.tau/n+angle[0]+(0 if N==3 else math.pi/N)
 hubs=np.vstack([W*(rad-(5.8 if N==3 else 4.1)),U*(rad-9.5),np.stack([np.cos(theta),np.sin(theta)],axis=1)*max(3,rad-17)])
 cost=cdist(K[free],hubs)**2
 if N<=5:
  for i,u in enumerate(U):
   lateral=K[free]@np.array([-u[1],u[0]]);out=K[free]@u
   cost[:,N+i]+=np.maximum(0,out-rad+6.5)*18
   cost[:,i]-=np.maximum(0,out-rad+7)*np.clip(-lateral-3,0,2)*6
   cost[:,(i+1)%N]-=np.maximum(0,out-rad+7)*np.clip(lateral-3,0,2)*6
 for ix,j in enumerate(free):
  for x in A[j]:
   if R[x]>=M:
    i=R[x]-M;cost[ix,[l for l in range(M) if l not in (i,(i+1)%N,N+i)]]+=10000
 weights=np.zeros(M)
 for z in range(800):
  R[free]=np.argmin(cost+weights,axis=1);sizes=np.bincount(R[free],minlength=M)
  if max(abs(sizes-68))<=3:break
  weights+=.04*(sizes-68)
 for i in range(M):
  left=set(np.where(R==i)[0]);parts=[]
  while left:
   q=[left.pop()]
   for j in q:
    for x in A[j]:
     if x in left:q.append(x);left.remove(x)
   parts.append(q)
  for part in sorted(parts,key=len,reverse=True)[1:]:
   print('island',i,len(part),K[part][:3],set(R[x] for j in part for x in A[j]))
   for j in part:
    others=collections.Counter(R[x] for x in A[j] if R[x]<M and R[x]!=i)
    if others:R[j]=others.most_common(1)[0][0]
 for i in range(M):
  assert connected(np.where(R==i)[0]) and 55<=sum(R==i)<=81,('split',i,sum(R==i))
 for i in range(N):
  assert {R[x] for j in np.where(R==M+i)[0] for x in A[j] if R[x]<M}=={i,(i+1)%N,N+i},i
 print(v,'sizes',min(sizes),max(sizes),'steps',steps(ax[B]-np.roll(ax[B],1,axis=0)), 'cap',B)
 rng=np.random.default_rng(v)
 # Freeze home sites before obstacles. One harbor requires a coastal hex.
 types={};homeSites=[]
 for i,b in enumerate(B):
  home=np.where(R==M+i)[0];coast=[j for j in home if len(A[j])<6]
  chosen=[b]
  for l in range(6):
   choices=coast if l==0 else [j for j in home if all(R[x]==M+i for x in A[j])]
   chosen.append(max(choices,key=lambda j:min(norm(K[chosen]-K[j]))-.28*abs(norm(K[j]-K[b])-4)))
  chosen+=list(j for j in home if j not in chosen)[:3]
  homeSites.append(chosen)
 # Seek terrain layouts with routes through open saddles between mountain ranges.
 src,dst=map(np.array,zip(*[(j,x) for j,a in enumerate(A) for x in a]))
 for trial in range(2200):
  T=np.zeros(total,int)
  for i in range(N):
   eligible=np.where((R<M)&(norm(K)>4)&(T==0))[0]
   for terrain in [1,2,2,3]:
    for j in rng.permutation(eligible):
     group=[j]+A[j]
     if len(group)>=5 and not T[group].any() and max(R[group])<M and min(norm(K[group]))>1 and all(T[x]!=terrain for j0 in group for x in A[j0]):
      T[group]=terrain;break
   # Narrow river entering the sea
   for j in rng.permutation(np.where(R==i)[0]):
    if len(A[j])==6:continue
    for dq,dr in dirs:
     line=[idx.get(tuple(ax[j]+l*np.array([dq,dr]))) for l in range(6)]
     if None not in line and not T[line].any() and max(R[line])<M and norm(K[line[-1]])<norm(K[j])-3 and all(T[x]!=4 for j0 in line for x in A[j0]):
      T[line]=4;break
    if T[j]==4:break
  w=np.array([2,np.inf,2.5,3,3])[T]
  D=dijkstra(csr_matrix((w[dst],(src,dst)),shape=(total,total)),indices=B)
  if not np.isfinite(D[:,T!=1]).all() or np.ptp(D[:,origin])>0:continue
  if np.ptp([D[i,B[i-1]] for i in range(N)])>5:continue
  plans=[]
  stepsGraph=csr_matrix((np.where(T[dst]==1,np.inf,1),(src,dst)),shape=(total,total))
  for i in range(M):
   region=np.where((R==i)&(T!=1)&(norm(K)>1))[0];center=K[region].mean(axis=0);land=region[(T[region]!=4)&(T[region]!=2)]
   if i<N:
    delta=np.subtract(D[i],D[i-1],out=np.zeros(total),where=T!=1);ties=land[delta[land]==0];land=land[abs(delta[land])<=4]
   else:ties=land
   if not len(ties) or len(land)<3:break
   # A mountain detour may briefly leave the region. Use the actual land
   # graph to minimize total steps to every passable member of this region.
   scores=dijkstra(stepsGraph,indices=ties)[:,(R==i)&(T!=1)].sum(axis=1)
   c=ties[scores.argmin()]
   if norm(K[c]-center)>4:break
   pairs=[(a,b) for a,b in itertools.combinations(land,2) if min(norm(K[a]-K[c]),norm(K[b]-K[c]))>=1.7 and (K[a]-K[c])@(K[b]-K[c])<0]
   if not pairs:break
   a,b=min(pairs,key=lambda ab:norm(K[list(ab)].sum(axis=0)-2*K[c])+sum(abs(norm(K[j]-K[c])-3) for j in ab))
   chosen=[c,a,b]
   for l in range(3):
    choices=[j for j in region if j not in chosen and T[j]!=4 and norm(K[j]-K[c])<=5.2 and (i>=N or (delta[j]<0 if l<2 else delta[j]>0))]
    if not choices:break
    chosen.append(max(choices,key=lambda j:min(norm(K[chosen]-K[j]))-1.1*abs(norm(K[j]-K[c])-3)))
   if len(chosen)<6:break
   plans.append([c,a,chosen[3],b,chosen[4],chosen[5]])
  if len(plans)==M:break
 else:raise ValueError('no terrain '+str(v))
 print('terrain',trial,np.bincount(T),[float(D[i,t[0]]) for i,t in enumerate(plans[:N])])
 return dict(ax=ax.tolist(),terrain=''.join(map(str,T)),regions=''.join(chr(65+i) for i in R),keys=L+P,plans=plans,home=homeSites)
if __name__=='__main__':
 result={}
 for v in range(16,20):
  result[v+4]=make(v)
 json.dump(result,open('/tmp/plans','w'),default=int,separators=(',',':'))
