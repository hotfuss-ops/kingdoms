"""Rebalance the frozen 20–23 plans under V91 travel without changing terrain.
Output new version 24–27 neutral anchor arrays. Run from repository root.
"""
import json, itertools, math
from pathlib import Path
import numpy as np
from scipy.sparse import csr_matrix
from scipy.sparse.csgraph import dijkstra

src=Path('next-maps.js').read_text()
grids=json.loads(next(l for l in src.splitlines() if l.startswith('{"20"')).removesuffix(' ;'))
DIRS=[(1,0),(0,1),(-1,1),(-1,0),(0,-1),(1,-1)]

def rebalance(v,g):
    ax=np.array(g['ax']);xy=ax@np.array([[.866025403784,.5],[0,1.]])
    n=len(ax);lookup={tuple(p):i for i,p in enumerate(ax)}
    A=[[lookup[q+dq,r+dr] for dq,dr in DIRS if (q+dq,r+dr) in lookup] for q,r in ax]
    T=np.array(list(map(int,g['terrain'])));R=np.array([ord(c)-65 for c in g['regions']]);P=len(g['home']);M=len(g['plans']);caps=[p[0] for p in g['home']]
    src,dst=map(np.array,zip(*[(i,j) for i,a in enumerate(A) for j in a]))
    # Integer half-hours give exact equality, including river costs.
    weights=np.array([5,np.inf,6,6,7])[T]
    D=dijkstra(csr_matrix((weights[dst],(src,dst)),shape=(n,n)),indices=caps)
    S=dijkstra(csr_matrix((np.where(T[dst]==1,np.inf,1),(src,dst)),shape=(n,n)))
    origin=lookup[0,0]
    assert np.isfinite(D[:,T!=1]).all() and np.ptp(D[:,origin])==0
    plans=[p.copy() for p in g['plans']]
    for i,old in enumerate(g['plans']):
        region=np.where((R==i)&(T!=1))[0]
        build=[j for j in region if T[j] in (0,3) and j!=origin]
        if i>=P:continue # inward/interior sites unchanged
        delta=np.subtract(D[i],D[i-1],out=np.zeros(n),where=T!=1)
        circle=[j for j in build if delta[j]==0]
        towns=[j for j in build if abs(delta[j])<=8]
        assert circle and len(towns)>=2,(v,i,'no equidistant location')
        econ=[old[j] for j in (2,4,5)]
        assert sum(delta[j]<0 for j in econ)==2 and sum(delta[j]>0 for j in econ)==1
        best=None
        medoid=min(circle,key=lambda c:S[c,region].sum())
        # For a few regions the formerly balanced anchors collide with the new
        # exact-equality corridor, so allow a minimal move of economic anchors.
        for c in circle:
            if S[c,medoid]>2:continue
            for a,b in itertools.permutations(towns,2):
                if c in (a,b) or min(S[c,a],S[c,b])<1 or max(S[c,a],S[c,b])>8:continue
                if (xy[a]-xy[c])@(xy[b]-xy[c])>=0:continue
                fixed=[c,a,b]
                # Each old resource retains its clockwise side of the border.
                picks=[]
                for j in econ:
                    opts=[q for q in region if T[q]!=4 and q!=origin and q not in fixed and 0<S[c,q]<=8 and delta[q]*delta[j]>0]
                    opts.sort(key=lambda q:(q!=j,S[j,q],-min(S[q,t] for t in fixed),abs(S[c,q]-3)))
                    picks.append(opts[:8])
                for e in itertools.product(*picks):
                    allsites=fixed+list(e)
                    if len(set(allsites))!=6:continue
                    spacing=min(S[j,k] for j,k in itertools.combinations(allsites,2))
                    changed=[c,a,e[0],b,e[1],e[2]]
                    moved=sum(q!=k for q,k in zip(changed,old))
                    displacement=sum(S[q,k] for q,k in zip(changed,old))
                    # Prefer separated anchors, minimal actual change, and the graph medoid.
                    score=(spacing<2,moved,displacement,S[c,region].sum(),abs(delta[a])+abs(delta[b]),np.linalg.norm(xy[a]+xy[b]-2*xy[c]))
                    if best is None or score<best[0]:best=(score,changed)
        assert best is not None,(v,i,'no feasible pair',circle,towns)
        _,changed=best;c,a,_,b,_,_=changed
        plans[i]=list(map(int,changed))
        if plans[i]!=old: print(v+4,g['keys'][i],old,'=>',plans[i],'hours',D[i,c]/2,D[i-1,c]/2,'town gaps',delta[a]/2,delta[b]/2)
    return plans

if __name__=='__main__':
    new={str(int(v)+4):rebalance(int(v),g) for v,g in grids.items()}
    Path('/tmp/kingdom-balanced-plans.json').write_text(json.dumps(new,separators=(',',':')))
