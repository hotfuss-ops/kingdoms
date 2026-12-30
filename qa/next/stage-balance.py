"""Refine legal 8-hex staging routes after direct-distance balancing.
Read current frozen atlas (including midpoint towers); only move named anchors
on the existing graph. Integer half-hours are used throughout. Run in repo root.
"""
import json, random, subprocess, itertools, sys, math
from pathlib import Path
import numpy as np
from scipy.sparse import csr_matrix
from scipy.sparse.csgraph import dijkstra
source=Path('next-maps.js').read_text()
grids=json.loads(next(l for l in source.splitlines() if l.startswith('{"20"')).removesuffix(' ;'))
balanced=json.loads(next(l for l in source.splitlines() if 'const balancedPlans=' in l).split('=',1)[1].rstrip(';'))
refined=next((json.loads(l.split('=',1)[1].rstrip(';')) for l in source.splitlines() if 'const refinedPlans=' in l),{})
towers=json.loads(subprocess.check_output(['node','--input-type=module','-e',"""import * as E from './multiplayer/engine-v36.mjs';let out={};for(let v=24;v<=27;v++){let m=E.campaignMap(v),w=E.createWorld(0,1234,{},v,1500,'next-1'),index=Object.fromEntries(m.hexes.map((h,i)=>[h.id,i])),sites=m.sites.map(s=>({...s,...w.layout[s.id]}));out[v]=m.clockwise.map(k=>sites.filter(s=>s.r===k&&s.type==='watchtower').map(s=>index[s.hex]));}console.log(JSON.stringify(out));"""],text=True))
DIRS=[(1,0),(0,1),(-1,1),(-1,0),(0,-1),(1,-1)]
def solve(v,g,plans):
    rng=random.Random(v)
    ax=np.array(g['ax']);xy=ax@np.array([[.866025403784,.5],[0,1.]])
    n=len(ax);lookup={tuple(p):i for i,p in enumerate(ax)}
    A=[[lookup[q+dq,r+dr] for dq,dr in DIRS if (q+dq,r+dr) in lookup] for q,r in ax]
    T=np.array(list(map(int,g['terrain'])));R=np.array([ord(c)-65 for c in g['regions']]);P=len(g['home']);M=len(plans);origin=lookup[0,0]
    src,dst=map(np.array,zip(*[(i,j) for i,a in enumerate(A) for j in a]))
    weight=np.array([5,16000,6,6,7],np.int16)[T]
    graph=csr_matrix((np.where(T[dst]==1,np.inf,1),(src,dst)),shape=(n,n))
    S=dijkstra(graph);D=dijkstra(csr_matrix((np.where(T[dst]==1,np.inf,weight[dst]),(src,dst)),shape=(n,n)),indices=[p[0] for p in g['home']])
    # Dynamic shortest travel cost using no more than eight edges.
    # Matrix entry is directed arrival cost; its reversal differs by endpoint weights.
    W=np.full((n,n),16000,dtype=np.int16);np.fill_diagonal(W,0)
    near=np.array([a+[n]*(6-len(a)) for a in A])
    for step in range(8):
        prior=np.pad(W,((0,0),(0,1)),constant_values=16000);z=W.copy()
        for i in range(6):
            w=np.minimum(prior[:,near[:,i]].astype(np.int32)+weight,16000).astype(np.int16);np.minimum(z,w,out=z)
        W=z
    homes=[list(p[:7])+list(towers[str(v)][i]) for i,p in enumerate(g['home'])]
    npos=6*M;capidx=np.arange(P)*10+npos
    positions=np.array([p for region in plans for p in region]+[p for home in homes for p in home]+[origin],dtype=int)
    initial=positions.copy()
    realms=np.repeat(np.arange(M+P),[6]*M+[10]*P).tolist()+[int(R[origin])]
    realms=np.array(realms);regiongroups=[np.where(realms==i)[0] for i in range(M+P)]
    # Only use cells within the region that keep planned movement/type rules.
    pools={}
    deltas=[]
    for i,plan in enumerate(plans):
        delta=np.subtract(D[i],D[i-1],out=np.zeros(n),where=T!=1) if i<P else np.zeros(n)
        deltas.append(delta);reg=np.where((R==i)&(T!=1)&(np.arange(n)!=origin))[0]
        cands=[j for j in reg if T[j] in (0,3) and (i>=P or delta[j]==0)]
        medoid=min(cands,key=lambda j:S[j,reg].sum())
        pools[6*i]=[j for j in cands if S[j,medoid]<=2]
        for j in (1,3):pools[6*i+j]=[x for x in reg if T[x] in (0,3) and (i>=P or abs(delta[x])<=8)]
        for j in (2,4,5):pools[6*i+j]=[x for x in reg if T[x]!=4 and (i>=P or delta[x]*delta[plan[j]]>0)]
    for i,home in enumerate(homes):
        # Do not change capital, port or midpoint towers. Use only internal
        # home land for the mine/logging camp/towns/pasture (safe for towers).
        reg=[j for j in np.where((R==M+i)&(T==0))[0] if len(A[j])==6 and all(R[x]==M+i for x in A[j])]
        for j in (2,3,4,5,6):pools[npos+10*i+j]=reg+[home[j]]
    def pressure(pos):
        ds=np.stack([S[pos[ids],:].min(axis=0) for ids in regiongroups])
        best=ds.min(axis=0);win=ds.argmin(axis=0)
        win[(best>3)|(np.sum(ds==best,axis=0)>1)]=-1
        win[pos]=realms
        counts=[int(sum(win==k)) for k in range(M,M+P)]
        if max(counts)-min(counts)>5:return False
        for k in range(M,M+P):
            ids=set(np.where(win==k)[0]);q=[pos[capidx[k-M]]];ids.discard(q[0])
            for j in q:
                for x in A[j]:
                    if x in ids:ids.remove(x);q.append(x)
            if ids:return False
        return True
    def legal(pos,slot,location):
        if location in pos:return False
        if slot>=npos:
            h=(slot-npos)//10;other=pos[npos+h*10:npos+(h+1)*10]
            return min(S[location,j] for j in other if j!=pos[slot])>=2
        i,j=divmod(slot,6);q=pos[6*i:6*i+6].copy();q[j]=location
        c,a,_,b,_,_=q
        return (xy[a]-xy[c])@(xy[b]-xy[c])<0 and (R[origin]!=i or S[c,origin]<=8) and max(S[c,q])<=8 and min(S[u,z] for u,z in itertools.combinations(q,2))>=2
    def measure(pos):
        g=W[np.ix_(pos,pos)].astype(float);g[g>=16000]=0
        dist=dijkstra(csr_matrix(g),indices=capidx)
        if not np.isfinite(dist).all():return (1e9,[])
        c=[];t=[];over=0
        for i in range(P):
            j=(i-1)%P;cg=abs(dist[i,6*i]-dist[j,6*i]);c.append(cg)
            for x in (1,3):t.append(abs(dist[i,6*i+x]-dist[j,6*i+x]))
            for x in (0,1,3):over+=dist[i,6*i+x]+dist[j,6*i+x]-D[i,pos[6*i+x]]-D[j,pos[6*i+x]]
        # Exact staged Circle equality first, populated-site tolerance next.
        # Prefer shorter staging detours and minimal displacement as tie-breaks.
        cost=20*sum(c)+12*max(c)+14*sum(max(0,x-8) for x in t)+8*max(0,max(t)-8)+.22*sum(t)+.05*over+.12*sum(pos!=initial)+.02*sum(S[initial,pos])
        return (cost,(c,t))
    before=measure(positions)
    assert pressure(positions),v
    best=positions.copy();score=before[0];slots=list(pools)
    # Randomized deterministic coordinate descent: try objectively valid moves,
    # check painted-area spread/connectivity before accepting any improvement.
    for sweep in range(7):
        changed=0;rng.shuffle(slots)
        for slot in slots:
            opts=list(pools[slot]);opts.sort(key=lambda j:(S[positions[slot],j],j))
            # nearby alternatives first, with additional more distant choices.
            opts=opts[:18]+rng.sample(opts[18:],min(10,max(0,len(opts)-18)))
            old=positions[slot];chosen=old;bestScore=score
            for loc in opts:
                if not legal(positions,slot,loc):continue
                positions[slot]=loc
                new,_=measure(positions)
                if new<bestScore-1e-8 and pressure(positions):chosen=loc;bestScore=new
                positions[slot]=old
            if chosen!=old:
                positions[slot]=chosen;score=bestScore;changed+=1
        if not changed:break
        print(v,'sweep',sweep,changed,measure(positions),flush=True)
    # On the three-seat map, consider every bridge cell on an optimal
    # capital-to-Circle path rather than relying on random nearby samples.
    if v==24 and any(measure(positions)[1][0]):
        for attempt in range(3):
            pending=[]
            for slot in slots:
                old=positions[slot]
                for loc in pools[slot]:
                    if not legal(positions,slot,loc):continue
                    positions[slot]=loc;new,metrics=measure(positions)
                    if new<score-1e-8:pending.append((new,slot,int(loc)))
                    positions[slot]=old
            pending.sort()
            chosen=False
            for new,slot,loc in pending:
                old=positions[slot];positions[slot]=loc
                if pressure(positions):
                    score=new;chosen=True;break
                positions[slot]=old
            if not chosen:
                # A pressure-safe pair may require exchanging two independently
                # helpful placements. Do not retain a pressure-invalid result.
                for new,slot,loc in pending[:25]:
                    old=positions[slot];positions[slot]=loc
                    for _,s2,l2 in pending[:80]:
                        if s2==slot or not legal(positions,s2,l2):continue
                        o2=positions[s2];positions[s2]=l2;n2,_=measure(positions)
                        if n2<score-1e-8 and pressure(positions):
                            score=n2;chosen=True;break
                        positions[s2]=o2
                    if chosen:break
                    positions[slot]=old
            if not chosen or not any(measure(positions)[1][0]):break
            print(v,'bridge',attempt,measure(positions),flush=True)
    after=measure(positions);print(v,'before',before,'after',after,'moved',sum(initial!=positions),flush=True)
    newPlans=positions[:npos].reshape(M,6).tolist()
    newHomes=[positions[npos+i*10:npos+i*10+7].tolist()+g['home'][i][7:] for i in range(P)]
    return newPlans,newHomes

if __name__=='__main__':
    out=refined.copy()
    for v in ([int(x) for x in sys.argv[1:]] or range(24,28)):
        g={**grids[str(v-4)],**refined.get(str(v),{})}
        p,h=solve(v,g,g.get('plans') if str(v) in refined else balanced[str(v)])
        out[str(v)]={'plans':p,'home':h}
        Path('/tmp/kingdom-stage-balanced.json').write_text(json.dumps(out,separators=(',',':')))
