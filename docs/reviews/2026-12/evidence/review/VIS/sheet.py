import sys
from PIL import Image
out,cols,w=sys.argv[1],int(sys.argv[2]),int(sys.argv[3]); ims=[Image.open(f).convert('RGB') for f in sys.argv[4:]]
ims=[i.resize((w,int(i.height*w/i.width)),Image.LANCZOS) for i in ims]
rows=[ims[i:i+cols] for i in range(0,len(ims),cols)]
H=sum(max(i.height for i in r)+8 for r in rows); s=Image.new('RGB',(cols*(w+8),H),'magenta'); y=0
for r in rows:
    for k,i in enumerate(r): s.paste(i,(k*(w+8),y))
    y+=max(i.height for i in r)+8
s.save(out)
