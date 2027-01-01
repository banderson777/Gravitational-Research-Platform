"""Search south-polar passes in the Saturn–Enceladus circular restricted problem."""
import json
import numpy as np
from numpy.linalg import norm
from rhea_fit import baseline,options,init,nb

R=nb.RADII[602]
H=3600

def frame(t):
    moon=nb.state(602,t,699)
    a=norm(moon[:3])
    x=moon[:3]/a
    z=np.cross(x,moon[3:])
    z/=norm(z)
    return moon,np.column_stack((x,np.cross(z,x),z)),a

def grid(a):
    ms,mu=nb.GM[699],nb.GM[602]
    n=np.sqrt((ms+mu)/a**3)
    hill=a*(mu/(3*ms))**(1/3)
    def field(s):
        x,y,z,u,v,w=s
        f=-mu/(x*x+y*y+z*z)**1.5
        g=-ms/((x+a)**2+y*y+z*z)**1.5
        return np.array([u,v,w,(f+g+n*n)*x+a*g+ms/a**2+2*n*v,(f+g+n*n)*y-2*n*u,(f+g)*z])
    def step(s,h):
        p=field(s)
        q=field(s+h*p/2)
        l=field(s+h*q/2)
        return s+h/6*(p+2*q+2*l+field(s+h*l))
    # At the south pole rotation contributes zero instantaneous speed.
    alt,az,fraction=np.array(np.meshgrid([25,45,75,110],np.arange(0,360,3),np.arange(780,1000,3))).reshape(3,-1)
    speed=np.sqrt(2*mu/(R+alt))*fraction/1000
    zero=alt*0.
    initial=np.array([zero,zero,-R-alt,speed*np.cos(np.radians(az)),speed*np.sin(np.radians(az)),zero])
    index=np.arange(len(alt))
    s=initial.copy()
    visits=np.ones(len(index),int)
    polar=np.ones(len(index),bool)
    for _ in range(48*60):
        s=step(s,60)
        r=norm(s[:3],axis=0)
        now=s[2]<-r*np.sin(np.radians(75))
        visits[index]+=now&~polar[index]
        polar[index]=now
        keep=(r>R+10)&(r<R+1250)
        index,s=index[keep],s[:,keep]
    stats=dict(hill=hill,samples=len(alt),resident=len(index))
    index=index[visits[index]>=2]
    stats['repeat']=len(index)
    s=initial[:,index]
    exterior=np.zeros(len(alt))
    entry=np.zeros(len(alt))
    for k in range(1,36*60+1):
        s=step(s,-60)
        x,y,z,u,v,w=s
        r=norm(s[:3],axis=0)
        cross=r>hill
        entry[index[cross&(entry[index]==0)]]=k
        energy=((u-n*y)**2+(v+n*x)**2+w*w)/2-mu/r
        exterior[index[cross&(energy>0)]]=k
        keep=(r>R+10)&(exterior[index]==0)
        index,s=index[keep],s[:,keep]
        if not len(index):break
    eligible=np.flatnonzero(exterior)
    order=eligible[np.argsort(exterior[eligible],kind='stable')]
    stats.update(inbound=int(sum(entry>0)),positive=len(order))
    print(stats)
    return dict(stats=stats,seeds=[dict(id=int(i),alt=int(alt[i]),az=int(az[i]),speed=speed[i],
        visits=int(visits[i]),lead=exterior[i]/60,entry=entry[i]/60,state=initial[:,i].tolist()) for i in order])

if __name__=='__main__':
    args=options()
    ref=init(args)
    t=baseline()['t'][-1]
    result=grid(frame(t)[2])
    print(result['seeds'][:2])
    (args.folder/'polar.json').write_text(json.dumps(result))
