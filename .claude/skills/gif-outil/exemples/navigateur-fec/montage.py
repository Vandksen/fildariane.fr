import json,sys,subprocess
from PIL import Image,ImageDraw,ImageFont
import os;S,G=os.path.abspath(sys.argv[1]),sys.argv[2];F=json.load(open(S+'/frames.json'));c={}
def im(n):
    if n not in c:
        i=Image.open(f'{S}/{n}').convert('RGB');c[n]=i if i.width==1000 else i.resize((1000,round(i.height*1000/i.width)))
    return c[n]
k=4;cur=Image.new('RGBA',(26*k,34*k));d=ImageDraw.Draw(cur);p=[(2,2),(2,25),(8,20),(12,30),(17,28),(13,18),(21,18)];q=[(a*k,b*k) for a,b in p]
d.polygon(q,fill=(16,26,68,255));d.line(q+[q[0]],fill='white',width=7,joint='curve');cur=cur.resize((26,34),Image.LANCZOS)
L=[]
for n,f in enumerate(F):
    i=Image.new('RGB',(1000,620),'#101A44');i.paste(im(f['img']).crop((0,0,1000,560)),(0,0));i.paste(im(f['bande']).crop((0,0,1000,60)),(0,560))
    if not f.get('sans'):
        x,y=round(f['x']),round(f['y'])
        if f.get('clic'):
            r=[0,8,14,20][f['clic']]*3;h=Image.new('RGBA',(130,130));ImageDraw.Draw(h).ellipse((65-r,65-r,65+r,65+r),outline=(255,192,0,255),width=9);h=h.resize((44,44),Image.LANCZOS);i.paste(h,(x-22,y-22),h)
        if f.get('fichier'):
            for o in(8,0):ImageDraw.Draw(i).rounded_rectangle((x+14+o,y+14+o,x+92+o,y+44+o),6,fill='white',outline='#1136DB',width=2)
            ImageDraw.Draw(i).text((x+53,y+29),'2 FEC',fill='#1136DB',anchor='mm',font=ImageFont.truetype(subprocess.check_output(['fc-match','-f','%{file}','DejaVu Sans:bold']).decode(),15))
        i.paste(cur,(x-1,y-1),cur)
    o=f'{S}/m{n:04d}.png';i.save(o,compress_level=1);L.append(f"file '{o}'\nduration {f['ms']/1000}\n")
L.append(f"file '{o}'\n");open(S+'/l.txt','w').write(''.join(L))
subprocess.check_call(['ffmpeg','-v','error','-y','-f','concat','-safe','0','-i',S+'/l.txt','-fps_mode','vfr','-vf','split[a][b];[a]palettegen=max_colors=96:stats_mode=full[p];[b][p]paletteuse=dither=none:diff_mode=rectangle','-loop','0',G])
