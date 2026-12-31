from PIL import Image
import colorsys
def L(h):
    v=[int(h[i:i+2],16)/255 for i in (1,3,5)]; v=[x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4 for x in v]; return .2126*v[0]+.7152*v[1]+.0722*v[2]
def cr(a,b):
    a,b=sorted((L(a),L(b)),reverse=True); return round((a+.05)/(b+.05),2)
light=dict(bg='#f4f1ec',panel='#fbf9f5',panel2='#efebe4',line='#d9d3c8',ink='#26221d',ink2='#6b6459',accent='#c2571a',hover='#e9e3d8',active='#f6d9c4',danger='#b3261e')
dark=dict(bg='#16140f',panel='#1f1c17',panel2='#29251e',line='#3a352c',ink='#efe9df',ink2='#a69d8f',accent='#e8813a',hover='#322d25',active='#4a3220',danger='#f2796f')
for n,t in (('light',light),('dark',dark)):
    print(n,{k:cr(t[a],t[b]) for k,(a,b) in dict(ink=('ink','panel'),ink2=('ink2','panel'),accent=('accent','panel'),accent_on_active=('accent','active'),line=('line','panel'),hover=('hover','panel'),active=('active','panel'),field=('panel2','panel'),danger=('danger','panel')).items()})
g='#dcdfd6'; s='#e8ecef'
print('axes on ground',[ (h,cr(h,g),cr(h,s)) for h in ('#d92d20','#2e9e44','#2b6fdb')], 'ground/sky',cr(g,s),'white/ground',cr('#fcfcfc',g))
def at(f,pts):
    i=Image.open(f).convert('RGB')
    for n,(x,y) in pts.items(): print(f,n,'#%02x%02x%02x'%i.getpixel((x,y)))
# coordinates measured in displayed 2408 px space for 01-light -> *1.1296
k=1.1296
at('s/01-light.png',{n:(int(x*k),int(y*k)) for n,(x,y) in dict(roof=(1000,650),porchroofside=(800,890),gable=(1500,680),frontwall_lit=(850,960),frontwall_shadow=(1180,1090),sidewall=(1450,800),ground=(400,400),gshadow=(1650,1000),deck=(900,1150),neg_x=(300,783)).items()})
at('s/31-shapes.png',{n:(int(x*2064/889),int(y*2064/889)) for n,(x,y) in dict(top=(290,240),left=(250,330),right=(370,330),cylmid=(480,360),flat=(640,490)).items()})
Image.open('s/32-cyl-close.png').crop((700,500,1650,1000)).save('c1.png')
i=Image.open('s/32-cyl-close.png').convert('RGB'); row=[i.getpixel((x,1000))[0] for x in range(760,1500)]
runs=[];
for v in row:
    if runs and runs[-1][0]==v: runs[-1][1]+=1
    else: runs.append([v,1])
print('cyl runs',runs[:60])
