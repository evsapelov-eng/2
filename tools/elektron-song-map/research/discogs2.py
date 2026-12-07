import sys,re,json,collections
WANT={'Minimal','Dub Techno','Techno','Deep House','Tech House','Deep Techno','Downtempo','Ambient','Experimental','IDM','Progressive House','House','Microhouse','Organic House','Afro House'}
rs=re.compile(r'<style>([^<]*)</style>');rg=re.compile(r'<genre>([^<]*)</genre>')
rd=re.compile(r'<duration>(\d+):(\d\d)</duration>');ry=re.compile(r'<released>(\d{4})')
rf=re.compile(r'<format name="([^"]*)"')
rel=[]
n=0;buf=''
for chunk in iter(lambda: sys.stdin.read(1<<24),''):
    buf+=chunk;parts=buf.split('</release>');buf=parts.pop()
    for r in parts:
        n+=1
        if '<style>' not in r: continue
        st=set(rs.findall(r))
        if not st&WANT or 'Electronic' not in rg.findall(r): continue
        if 'is_main_release="false"' in r: continue
        y=ry.search(r);y=int(y.group(1)) if y else 0
        f=rf.search(r);f=f.group(1) if f else ''
        ds=[int(a)*60+int(b) for a,b in rd.findall(r)]
        ds=[d for d in ds if 120<=d<=1200]
        if not ds: continue
        rel.append((sorted(st),y,f,ds))
    if n%500000<5: print(n,file=sys.stderr,flush=True)
json.dump({'releases_scanned':n,'rel':rel},open(sys.argv[1],'w'))
print('done',n,len(rel),file=sys.stderr)
