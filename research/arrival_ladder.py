"""Continue Titan retargeting in small stages. Keep the Rhea exit exact."""
from end_to_end import refine,setup,options

def ladder(batch,folder,case):
    name,start,end=case.split(':')
    old='first_'+name if int(start)==1 else 'pass'+str(int(start)-1)+'_'+name
    for n in range(int(start),int(end)+1):
        candidate='aimb+'+old
        refine(batch,folder,candidate)
        old='pass'+str(n)+'_'+name
        (folder/('chain-'+candidate+'.npz')).replace(folder/('chain-'+old+'.npz'))

if __name__=='__main__':
    args=options()
    batch=setup(args)
    for case in args.names:ladder(batch,args.folder,case)
