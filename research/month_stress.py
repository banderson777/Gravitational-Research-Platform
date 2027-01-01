"""Stress the R01 two-hour guidance with imperfect navigation and burns."""
import csv
from maintenance import np,norm,step,nb,setup,options,R
from rhea_report import ROOT

def run(args):
    batch=setup(args)
    with np.load(args.folder/'plan-reference.npz') as d:t,y=d['t'],d['y']
    # Paired draws across three illustrative navigation error levels.
    n=12
    ids=np.arange(n*3)
    rng=np.random.default_rng(20381028)
    noise=rng.normal(size=(360,n,10))
    sigmas=np.repeat([1.,10.,100.],n)
    actual=np.tile(y[0],(len(ids),1))
    keep=np.zeros(len(ids))
    rows=[]
    for h in range(360):
        if len(ids)==0:break
        u=noise[h,ids%n]
        sigma=sigmas[ids,None] if h else np.zeros((len(ids),1))
        epoch=np.full(len(ids),t[h])
        trial=np.tile(y[h],(len(ids),1))
        trial[:,:3]=actual[ids,:3]+sigma*u[:,:3]/1000
        for _ in range(2):
            out=step(batch,epoch,trial,7200.,5.)
            residual=y[h+1,:3]-out[:,:3]
            if norm(residual,axis=1).max()<1e-6:break
            j=out[:,6:42].reshape(-1,6,6).transpose(0,2,1)[:,:3,3:]
            jt=j.transpose(0,2,1)
            trial[:,3:]+=np.linalg.solve(jt@j+150.**2*np.eye(3),jt@residual[:,:,None])[:,:,0]
        if h:
            cmd=trial[:,3:]-actual[ids,3:]-sigma*u[:,3:6]/1.e6
            # 0.7% magnitude and small rotations about random axes.
            vec=cmd+.009*np.cross(u[:,6:9],cmd)
            dv=vec*((1+.007*u[:,9])*norm(cmd,axis=1)/np.maximum(1.e-15,norm(vec,axis=1)))[:,None]
            keep[ids]+=norm(dv,axis=1)*1000
            actual[ids,3:]+=dv
        else:actual[:,3:]=trial[:,3:]
        for k in range(24):
            if len(ids)==0:break
            now=t[h]+300.*k
            out=step(batch,np.full(len(ids),now),actual[ids],300.,5.)
            actual[ids]=out[:,:6]
            alt=norm(actual[ids,:3]-nb.state(602,now+300.,699)[:3],axis=1)-R
            valid=(out[:,49]>=R+10)&(alt>=10)&(alt<=1250)
            for i in ids[~valid]:rows.append([i%n+1,sigmas[i],sigmas[i],2*h+(k+1)/12,keep[i],0])
            ids=ids[valid]
    for i in ids:rows.append([i%n+1,sigmas[i],sigmas[i],720.,keep[i],1])
    with (ROOT/'resonance-stress.csv').open('w',newline='') as f:
        writer=csv.writer(f,lineterminator='\n')
        writer.writerow('draw position_m velocity_mm_s hours keep_ms completed'.split())
        writer.writerows(sorted(rows,key=lambda r:(r[1],r[0])))

if __name__=='__main__':run(options())
