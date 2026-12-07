import json,collections,statistics as st,sys
L=json.load(open(sys.argv[1]))
GROUPS={'techno':{'Techno'},'groove':{'Tech House','Deep House','House'},'melodic':{'Melodic House & Techno','Progressive House','Electronica'}}
EN={'intro':1.5,'altintro':1.5,'buildup':3,'drop':4.5,'breakdown':1.8,'cooldown':3,'bridge':2.5,'outro':1.8,'altoutro':1.8}
def q(a,ps=(10,25,50,75,90)):
    a=sorted(a);n=len(a)
    return {p:round(a[min(n-1,int(p/100*n))],2) for p in ps} if a else {}
def prep(x):
    bar=240/x['average_bpm']
    secs=[s for s in x['sections'] if s['name']!='end']
    if not secs: return None
    t0=secs[0]['start'];T=secs[-1]['end']-t0
    S=[(s['name'],(s['start']-t0)/bar,(s['end']-s['start'])/bar) for s in secs]
    return dict(bpm=x['average_bpm'],dur=T,bars=T/bar,S=S,pc=x['play_count'])
out={}
for g,names in GROUPS.items():
    tr=[p for x in L if x['genre'] in names for p in [prep(x)] if p]
    R=dict(n=len(tr))
    R['bpm']=q([t['bpm'] for t in tr]); R['minutes']=q([t['dur']/60 for t in tr]); R['bars']=q([t['bars'] for t in tr])
    def lead(t,names):
        s=0
        for n,a,b in t['S']:
            if n in names: s+=b
            else: break
        return s
    R['intro_bars']=q([lead(t,{'intro','altintro'}) for t in tr])
    R['outro_bars']=q([lead({'S':t['S'][::-1]},{'outro','altoutro'}) for t in tr])
    sl=collections.defaultdict(list)
    for t in tr:
        for n,a,b in t['S']: sl[n].append(b)
    R['section_bars']={n:q(v) for n,v in sl.items() if len(v)>20}
    allb=[round(b) for v in sl.values() for b in v]
    R['phrase_share']={k:round(sum(1 for b in allb if b%k==0)/len(allb)*100,1) for k in (4,8,16,32)}
    R['len_common']=collections.Counter(allb).most_common(8)
    bd=[];nb=[];fd=[];dropshare=[]
    for t in tr:
        b=[(a,l) for n,a,l in t['S'] if n=='breakdown'];nb.append(len(b))
        if b:
            a,l=max(b,key=lambda z:z[1]);bd.append((a/t['bars'],l))
        d=[a for n,a,l in t['S'] if n=='drop']
        if d: fd.append((d[0],d[0]/t['bars']))
        dropshare.append(sum(l for n,a,l in t['S'] if n=='drop')/t['bars'])
    R['breakdowns_per_track']=collections.Counter(nb).most_common()
    R['main_break_pos']=q([p for p,l in bd]); R['main_break_bars']=q([l for p,l in bd])
    R['first_drop_bar']=q([a for a,f in fd]); R['first_drop_pos']=q([f for a,f in fd])
    R['drop_share']=q(dropshare); R['n_sections']=q([len(t['S']) for t in tr])
    seq=collections.Counter()
    for t in tr:
        s=[];[s.append(n) for n,a,b in t['S'] if not s or s[-1]!=n];seq[' > '.join(s)]+=1
    R['top_sequences']=seq.most_common(6)
    # energy curve 20 bins, all and top played
    def curve(ts):
        bins=[[] for _ in range(20)]
        for t in ts:
            for n,a,l in t['S']:
                for i in range(20):
                    m=(i+.5)/20*t['bars']
                    if a<=m<a+l: bins[i].append(EN.get(n,2.5))
        return [round(st.mean(b),2) if b else None for b in bins]
    med=st.median([t['pc'] for t in tr])
    R['energy_curve']=curve(tr); R['energy_curve_top']=curve([t for t in tr if t['pc']>med]); R['playcount_median']=med
    out[g]=R
json.dump(out,open(sys.argv[2],'w'),ensure_ascii=False,indent=1)
for g,R in out.items():
    print('\n=====',g,R['n'])
    for k,v in R.items():
        if k!='n':print(k,':',v)
