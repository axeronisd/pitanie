# Рисует шапку: слои вырезанной бумаги, зелень и морковь. Печатает готовый SVG.
from math import cos, sin, radians, pi
f=lambda *a:' '.join(f'{x:.0f}' for x in a)
def blade(x,y,ang,l,w):            # листок-линза от точки под углом
    a=radians(ang); ex,ey=x+l*cos(a),y+l*sin(a); nx,ny=-sin(a)*w,cos(a)*w; mx,my=x+l*.45*cos(a),y+l*.45*sin(a)
    return f'M{f(x,y)}Q{f(mx+nx,my+ny,ex,ey)}Q{f(mx-nx,my-ny,x,y)}Z'
def frond(L,n,w,spread=62):        # пальмовая ветка вдоль оси x с лёгким изгибом
    d=''
    for i in range(n):
        t=(i+1)/(n+.6); x=L*t; y=-26*sin(t*pi)*L/260; l=L*.42*(sin(t*pi*.86+.32))*.95+8
        for s in(-1,1): d+=blade(x,y,s*(spread-t*34),l,w)
    return d+blade(L*.93,-5*L/260,2,L*.2,w)+f'M0 0Q{f(L*.5,-34*L/260,L,-4)}Q{f(L*.5,-28*L/260,0,4)}Z'
def leaf(L,W):                     # широкий лист с прорезями
    d=f'M0 0C{f(L*.12,-W,L*.62,-W*1.05,L,0)}C{f(L*.62,W*1.05,L*.12,W,0,0)}Z'; v=''
    for i in range(1,6):
        t=.14+i*.14; r=W*.74*sin(min(1,t*1.1)*pi)**.7
        for s in(-1,1): v+=f'M{f(L*t,0)}L{f(L*t+r*.62,s*r)}'
    return d,f'M0 0L{f(L*.97,0)}'+v
def at(x,y,a,body,s=1): return f'<g transform="translate({x} {y}) rotate({a}){"" if s==1 else f" scale({s})"}">{body}</g>'
P=lambda d,c:f'<path d="{d}" fill="{c}"/>'
def L2(L,W,c,v):
    a,b=leaf(L,W); return P(a,c)+f'<path d="{b}" fill="none" stroke="{v}" stroke-width="2.4" stroke-linecap="round"/>'
def carrot(L,w):
    top=''.join(P(blade(-2,0,180+k,62-abs(k)*.5,9),c) for k,c in((-38,'#2f8a63'),(34,'#2f8a63'),(-17,'#4aa57a'),(16,'#3c9a6e'),(0,'#63bb8f')))
    body=f'M0 {-w}C{f(-14,-w,-14,w,0,w)}C{f(L*.35,w*.95,L*.75,w*.45,L,0)}C{f(L*.75,-w*.45,L*.35,-w*.95,0,-w)}Z'
    sh=f'M-9 {w*.5:.0f}C{f(-6,w,-4,w,0,w)}C{f(L*.35,w*.95,L*.75,w*.45,L,0)}C{f(L*.7,w*.1,L*.3,w*.35,-9,w*.5)}Z'
    cuts=''.join(f'M{f(L*t,s*w*(1-t)*.95)}q{f(3,-s*w*.3,1,-s*w*(.55-t*.3))}' for t,s in((.12,-1),(.24,1),(.38,-1),(.52,1),(.66,-1)))
    return top+P(body,'url(#or)')+P(sh,'#d9631c')+f'<path d="{cuts}" fill="none" stroke="#c4530f" stroke-width="3" stroke-linecap="round"/>'
def wave(dx,k=0): return f'M-20 -20L{330+dx} -20C{f(372+dx,48+k,238+dx,66+k,258+dx,128+k)}C{f(274+dx,178+k,356+dx,164-k,338+dx,222-k)}C{f(326+dx,262,262+dx,268,232+dx,330)}L-20 330Z'
fr1,fr2=frond(250,11,7),frond(190,9,6)
g='<svg viewBox="0 0 760 310" preserveAspectRatio="xMaxYMid slice" aria-hidden="true"><defs><linearGradient id="gr" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#175844"/><stop offset="1" stop-color="#0a2c25"/></linearGradient><linearGradient id="or" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#ffb068"/><stop offset="1" stop-color="#ee7f2d"/></linearGradient><filter id="sh" x="-20%" y="-20%" width="150%" height="150%"><feDropShadow dx="7" dy="9" stdDeviation="8" flood-color="#04150f" flood-opacity=".5"/></filter></defs><path fill="url(#gr)" d="M0 0h760v310H0z"/>'
g+=at(770,-10,158,P(fr1,'#114a3a'))+at(560,330,-72,P(fr1,'#114a3a'))+at(700,320,-118,P(fr2,'#14523f'),1.2)
g+='<g filter="url(#sh)">'+at(790,120,186,L2(210,62,'#1b6a50','#124c3a'))+at(480,-24,62,L2(170,50,'#1d7055','#124c3a'))+'</g>'
g+='<g filter="url(#sh)">'+at(520,122,24,carrot(176,27))+at(636,70,42,carrot(150,23))+'</g>'
g+='<g filter="url(#sh)">'+at(780,300,206,P(fr2,'#2f8a63'),1.1)+at(640,-30,104,P(fr2,'#267a59'),.8)+'</g>'
for dx,k,c in((84,10,'#2c6b55'),(56,-8,'#a9bcb1'),(28,6,'#dfe6e0'),(0,0,'#ffffff')): g+=f'<path filter="url(#sh)" d="{wave(dx,k)}" fill="{c}"/>'
g+='<g filter="url(#sh)">'+at(372,330,-62,P(fr2,'#14523f'),.86)+at(418,336,-98,L2(120,36,'#2f8a63','#1b6a50'))+'</g></svg>'

# Экран входа: та же аппликация, но высокая. Имена градиентов свои, чтобы не спорить с шапкой
def tall():
    h=g[:g.index('<path fill="url(#gr)"')].replace('0 0 760 310','0 0 640 760').replace('xMaxYMid','xMidYMid')+'<path fill="url(#gr)" d="M0 0h640v760H0z"/>'
    h+=at(660,60,160,P(fr1,'#114a3a'),1.3)+at(300,800,-70,P(fr1,'#114a3a'),1.4)+at(560,790,-112,P(fr2,'#14523f'),1.7)+at(330,-30,70,P(fr2,'#114a3a'),1.3)
    h+='<g filter="url(#sh)">'+at(690,250,190,L2(270,78,'#1b6a50','#124c3a'))+at(430,-40,74,L2(220,64,'#1d7055','#124c3a'))+at(660,640,212,L2(250,72,'#1d7055','#124c3a'))+'</g>'
    h+='<g filter="url(#sh)">'+at(350,330,28,carrot(230,35))+at(470,236,46,carrot(200,30))+'</g>'
    h+='<g filter="url(#sh)">'+at(680,520,200,P(fr2,'#2f8a63'),1.5)+at(560,-40,112,P(fr2,'#267a59'),1.2)+at(600,800,-122,P(fr1,'#2f8a63'),1.2)+'</g>'
    def w(d): x=lambda v:v+d; return f'M-20 -20L{x(230)} -20C{f(x(300),110,x(60),190,x(96),330)}C{f(x(126),450,x(262),450,x(232),590)}C{f(x(214),670,x(96),700,x(70),790)}L-20 790Z'
    for d,c in((104,'#2c6b55'),(70,'#a9bcb1'),(35,'#dfe6e0'),(0,'#ffffff')): h+=f'<path filter="url(#sh)" d="{w(d)}" fill="{c}"/>'
    h+='<g filter="url(#sh)">'+at(216,800,-66,P(fr2,'#14523f'),1.4)+at(290,800,-100,L2(190,54,'#2f8a63','#1b6a50'))+'</g></svg>'
    for i in('gr','or','sh'): h=h.replace(f'id="{i}"',f'id="{i}2"').replace(f'url(#{i})',f'url(#{i}2)')
    return h
import sys
print(tall() if 'tall' in sys.argv else g)
