"""Find polar science targets near the desired arrival direction."""
from leveraged import np,norm,options,setup,screen,LADDERS,frame,P,nb,R
from return_fit import target
from inner_targets import coast

def candidates(ref,t):
    rows=[]
    for tilt in range(0,71,5):
        for lat in range(-40,51,10):
            for roll in [-13,0,13]:
                for h in [25,40,70,100]:
                    for apo in [125,200,350,500,650,800,950]:
                        rows.append('_'.join(map(str,[tilt,lat,h,apo,roll])))
    moon=nb.state(602,t,699)
    x=np.array([target(t,q)-moon for q in rows])
    ids=coast(t,x,ref.batch.m.zs)
    print('SURVEY',len(rows),len(ids))
    return [rows[i] for i in ids]

if __name__=='__main__':
    args=options()
    base,ref=setup(args)
    for name in args.names:
        t=base['t'][-1]+sum(LADDERS[name])*P
        trials=candidates(ref,t)
        (args.folder/('goals-'+name+'.txt')).write_text('\n'.join(trials))
        for tilt in [0,20,40]:
            sel=[q for q in trials if tilt<=int(q.split('_')[0])<tilt+20]
            print(name,tilt,len(sel),sorted(sel,key=lambda q:-int(q.split('_')[3]))[:5])
