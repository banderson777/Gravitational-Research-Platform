"""Fit new inner-moon blocks to the prior Rhea solution."""
from rhea_fit import baseline,solve,options,init,nb,json,subprocess

def seeds():
    return json.loads(subprocess.check_output(['node',str(nb.ROOT/'research/inner-seeds.cjs')]))

if __name__=='__main__':
    args=options()
    ref=init(args)
    base=baseline('rhea-best.csv')
    blocks=seeds()
    for name in args.names:
        section=blocks[name[0]]
        try:solve(ref,args.folder,base,section,section['paths'][int(name[1:])],name,'inner')
        except (ValueError,RuntimeError) as exc:print('Rejected',name,exc)
