import sys,zipfile,json,re,xml.etree.ElementTree as E
n='{http://schemas.openxmlformats.org/spreadsheetml/2006/main}'
r=E.fromstring(zipfile.ZipFile(sys.argv[1]).read('xl/worksheets/sheet1.xml'));o=[];d=0
for l in r.iter(n+'row'):
    while len(o)<int(l.get('r'))-1:o.append([])
    c=[]
    for x in l:
        v=x.find(n+'v');s=x.get('s') in('3','4','5')
        if v is not None:c.append([f"{float(v.text):,.2f}".replace(',',' ').replace('.',','),1,s])
        else:c.append([''.join(t.text or '' for t in x.iter(n+'t')),0,s])
    o.append(c)
print(json.dumps(o[:40]))
