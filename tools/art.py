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
        t=.14+i*.14; r=W*.66*sin(min(1,t*1.1)*pi)**.7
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
# Еда из той же бумаги: у каждой вещи основной тон, тень снизу и блик
C=lambda x,y,r,c,o='':f'<circle cx="{x}" cy="{y}" r="{r}" fill="{c}"{o}/>'
def plate(r):
    return C(0,0,r,'#fffdf8')+C(0,0,r*.975,'none',' stroke="#e7ece5" stroke-width="3"')+C(0,0,round(r*.74),'#eef2ea')+C(0,3,round(r*.715),'#fbfcf8')
def egg(r):
    d=f'M0 {-r*1.22:.0f}C{f(r*.72,-r*1.22,r*1.02,-r*.1,r*.98,r*.28)}C{f(r*.94,r*.86,r*.5,r*1.08,0,r*1.08)}C{f(-r*.5,r*1.08,-r*.94,r*.86,-r*.98,r*.28)}C{f(-r*1.02,-r*.1,-r*.72,-r*1.22,0,-r*1.22)}Z'
    return P(d,'#ffffff')+f'<path d="{d}" fill="none" stroke="#dfe5dc" stroke-width="2"/>'+C(0,round(r*.2),round(r*.52),'#f7a23b')+C(round(-r*.14),round(r*.06),round(r*.17),'#ffc981')
def broccoli(r):
    st=P(f'M{f(-r*.3,0)}C{f(-r*.2,r*.5,-r*.28,r*.9,-r*.34,r*1.2)}L{f(r*.34,r*1.2)}C{f(r*.28,r*.9,r*.2,r*.5,r*.3,0)}Z','#8fcf9f')+P(f'M{f(r*.02,r*.2)}C{f(r*.06,r*.6,r*.02,r*.9,0,r*1.2)}L{f(r*.34,r*1.2)}C{f(r*.28,r*.9,r*.2,r*.5,r*.3,0)}Z','#6cba85')
    low=''.join(C(round(x*r),round(y*r),round(q*r),'#1f7a52') for x,y,q in((-.62,.02,.42),(.64,.04,.4),(0,.12,.44),(-.3,-.5,.44),(.36,-.48,.44)))
    top=''.join(C(round(x*r),round(y*r),round(q*r),c) for x,y,q,c in((-.66,-.1,.34,'#2f9a68'),(.66,-.08,.32,'#2f9a68'),(-.3,-.6,.36,'#39a874'),(.34,-.58,.36,'#39a874'),(0,-.14,.38,'#39a874')))
    dot=''.join(C(round(x*r),round(y*r),3,'#8fdcae') for x,y in((-.72,-.2),(-.4,-.72),(-.18,-.6),(.24,-.72),(.5,-.6),(.7,-.16),(-.08,-.26),(.12,-.14)))
    return st+low+top+dot
def peas(L,w):
    d=f'M0 0C{f(L*.2,-w*1.3,L*.8,-w*1.3,L,0)}C{f(L*.8,w*1.3,L*.2,w*1.3,0,0)}Z'; n=5
    return P(d,'#2f8a63')+P(f'M{f(L*.05,0)}C{f(L*.24,-w*.8,L*.76,-w*.8,L*.95,0)}C{f(L*.76,w*.8,L*.24,w*.8,L*.05,0)}Z','#1b6a50')+''.join(C(round(L*(.2+.15*i)),0,round(w*(.5+.16*sin(pi*i/(n-1)))),'#8fd694')+C(round(L*(.2+.15*i)-w*.18),round(-w*.2),round(w*.14),'#d9f5d4') for i in range(n))+f'<path d="M{f(L,0)}q{f(10,-2,16,-12)}" fill="none" stroke="#63bb8f" stroke-width="4" stroke-linecap="round"/>'
def tomato(r):
    return C(0,0,r,'#e4512f')+P(f'M{f(-r,0)}A{r} {r} 0 0 0 {f(r,0)}C{f(r*.6,r*.5,-r*.6,r*.5,-r,0)}Z','#c93f20')+''.join(P(blade(0,-r*.62,k,r*.62,r*.16),'#2f8a63') for k in(-160,-20,25,90,155))+C(round(-r*.45),round(-r*.25),round(r*.13),'#ff9a7a')
def wave(dx,k=0): return f'M-20 -20L{330+dx} -20C{f(372+dx,48+k,238+dx,66+k,258+dx,128+k)}C{f(274+dx,178+k,356+dx,164-k,338+dx,222-k)}C{f(326+dx,262,262+dx,268,232+dx,330)}L-20 330Z'
fr1,fr2=frond(250,11,7),frond(190,9,6)
g='<svg viewBox="0 0 760 310" preserveAspectRatio="xMaxYMid slice" aria-hidden="true"><defs><linearGradient id="gr" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#175844"/><stop offset="1" stop-color="#0a2c25"/></linearGradient><linearGradient id="or" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#ffb068"/><stop offset="1" stop-color="#ee7f2d"/></linearGradient><filter id="sh" x="-25%" y="-45%" width="160%" height="230%"><feDropShadow dx="7" dy="9" stdDeviation="8" flood-color="#04150f" flood-opacity=".5"/></filter></defs><path fill="url(#gr)" d="M0 0h760v310H0z"/>'
g+=at(770,-10,158,P(fr1,'#114a3a'))+at(560,330,-72,P(fr1,'#114a3a'))+at(700,320,-118,P(fr2,'#14523f'),1.2)
g+='<g filter="url(#sh)">'+at(790,120,186,L2(210,62,'#1b6a50','#124c3a'))+at(480,-24,62,L2(170,50,'#1d7055','#124c3a'))+'</g>'
S=lambda *a:'<g filter="url(#sh)">'+''.join(a)+'</g>'
def meal():                        # тарелка с едой, центр в нуле
    return S(plate(140))+S(at(-40,-48,-12,broccoli(45)))+S(at(52,-36,12,egg(36)))+S(at(78,36,0,tomato(23)),at(44,62,0,tomato(17)))+S(at(-84,52,4,peas(98,17)))
g+=S(at(786,70,150,P(fr2,'#267a59'),1.05),at(560,330,-64,P(fr2,'#267a59'),.9))
g+=at(622,156,0,meal())+S(at(446,92,38,carrot(150,23)))
g+=S(at(812,336,214,P(fr2,'#2f8a63'),.9))
for dx,k,c in((84,10,'#2c6b55'),(56,-8,'#a9bcb1'),(28,6,'#dfe6e0'),(0,0,'#ffffff')): g+=f'<path filter="url(#sh)" d="{wave(dx,k)}" fill="{c}"/>'
g+='<g filter="url(#sh)">'+at(372,330,-62,P(fr2,'#14523f'),.86)+at(418,336,-98,L2(120,36,'#2f8a63','#1b6a50'))+'</g></svg>'

# Экран входа: та же аппликация, но высокая. Имена градиентов свои, чтобы не спорить с шапкой
def tall():
    h=g[:g.index('<path fill="url(#gr)"')].replace('0 0 760 310','0 0 640 760').replace('xMaxYMid','xMidYMid')+'<path fill="url(#gr)" d="M0 0h640v760H0z"/>'
    h+=at(660,60,160,P(fr1,'#114a3a'),1.3)+at(300,800,-70,P(fr1,'#114a3a'),1.4)+at(560,790,-112,P(fr2,'#14523f'),1.7)+at(330,-30,70,P(fr2,'#114a3a'),1.3)
    h+='<g filter="url(#sh)">'+at(690,250,190,L2(270,78,'#1b6a50','#124c3a'))+at(430,-40,74,L2(220,64,'#1d7055','#124c3a'))+at(660,640,212,L2(250,72,'#1d7055','#124c3a'))+'</g>'
    h+=at(474,352,0,meal(),1.08)+S(at(300,236,42,carrot(196,30)))
    h+='<g filter="url(#sh)">'+at(700,610,204,P(fr2,'#2f8a63'),1.35)+at(560,-40,112,P(fr2,'#267a59'),1.2)+at(600,800,-122,P(fr1,'#2f8a63'),1.2)+'</g>'
    def w(d): x=lambda v:v+d; return f'M-20 -20L{x(230)} -20C{f(x(300),110,x(60),190,x(96),330)}C{f(x(126),450,x(262),450,x(232),590)}C{f(x(214),670,x(96),700,x(70),790)}L-20 790Z'
    for d,c in((104,'#2c6b55'),(70,'#a9bcb1'),(35,'#dfe6e0'),(0,'#ffffff')): h+=f'<path filter="url(#sh)" d="{w(d)}" fill="{c}"/>'
    h+='<g filter="url(#sh)">'+at(216,800,-66,P(fr2,'#14523f'),1.4)+at(290,800,-100,L2(190,54,'#2f8a63','#1b6a50'))+'</g></svg>'
    for i in('gr','or','sh'): h=h.replace(f'id="{i}"',f'id="{i}2"').replace(f'url(#{i})',f'url(#{i}2)')
    return h
DEFS=g[g.index('<defs>'):g.index('<path fill="url(#gr)"')]
# Значок сайта: морковь на тарелке. bleed — без скругления, его добавляет сам телефон
def icon(bleed=False):
    d=DEFS.replace('dx="7" dy="9" stdDeviation="8"','dx="6" dy="12" stdDeviation="12"')
    h='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">'+d+f'<clipPath id="cl"><rect width="512" height="512" rx="{0 if bleed else 116}"/></clipPath><g clip-path="url(#cl)"><path fill="url(#gr)" d="M0 0h512v512H0z"/>'
    h+=S(at(40,560,-52,L2(250,74,'#1d7055','#14523f')),at(470,-40,128,L2(240,70,'#1d7055','#14523f')))
    h+=S(C(256,262,178,'#fffdf8'),C(256,262,132,'#eaf0e6'),C(256,265,127,'#fbfcf8'))+S(at(160,160,46,carrot(292,58).replace('stroke-width="3"','stroke-width="7"').replace(CTOP,CBIG)))
    return h+'</g></svg>'
CTOP=carrot(292,58); CTOP=CTOP[:CTOP.index('<path d="M0 -58')]
CBIG=''.join(P(blade(-4,0,180+k,132-abs(k)*.7,22),c) for k,c in((-40,'#2f8a63'),(36,'#2f8a63'),(-19,'#4aa57a'),(17,'#3c9a6e'),(0,'#63bb8f')))
import sys
print({'tall':tall,'icon':icon,'bleed':lambda:icon(True)}.get((sys.argv+[''])[1],lambda:g)())
