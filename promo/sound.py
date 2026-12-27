import json, numpy as np
from scipy.io import wavfile
from scipy.signal import butter, sosfilt
SR=48000; L=34.0; N=int(SR*L); rng=np.random.default_rng(5); music=np.zeros((N,2)); fx=np.zeros((N,2))
f=lambda m:440*2**((m-69)/12)
def add(buf,t,s,g=1,pan=0):
    i=int(t*SR); 
    if i>=N or i<0: return
    s=s[:N-i]; buf[i:i+len(s),0]+=s*g*np.cos((pan+1)*np.pi/4)*1.2; buf[i:i+len(s),1]+=s*g*np.sin((pan+1)*np.pi/4)*1.2
T=lambda d:np.arange(int(SR*d))/SR
flt=lambda s,c,k='low',o=2:sosfilt(butter(o,c,k,fs=SR,output='sos'),s)
def env(n,a=.003,r=.02):
    e=np.ones(n);x=min(n,int(a*SR));e[:x]=np.linspace(0,1,x);y=min(n,int(r*SR));e[-y:]*=np.linspace(1,0,y);return e
def kick():t=T(.32);return np.sin(2*np.pi*(48*t+ (150-48)/38*(1-np.exp(-38*t))))*np.exp(-9*t)*env(len(t),.001)
def snare():t=T(.2);return (flt(rng.standard_normal(len(t)),[900,7000],'band')*np.exp(-22*t)*.6+np.sin(2*np.pi*190*t)*np.exp(-28*t)*.5)*env(len(t),.001)
def hat(o=0):t=T(.16 if o else .05);return flt(rng.standard_normal(len(t)),7500,'high')*np.exp(-(22 if o else 75)*t)*env(len(t),.001)
def mallet(m,d=.5):t=T(d);w=2*np.pi*f(m);return (np.sin(w*t)*np.exp(-6*t)+.35*np.sin(w*3.93*t)*np.exp(-20*t)+.18*np.sin(w*2*t)*np.exp(-9*t))*env(len(t),.002)
def bass(m,d):t=T(d);w=2*np.pi*f(m);return flt(sum(np.sin(w*k*t)/k for k in (1,3,5,7)),700)*np.exp(-2.2*t)*env(len(t),.004,.03)
def stab(ms,d):
    t=T(d);s=sum(sum(np.sin(2*np.pi*f(m)*dt*k*t+m)/k for k in range(1,8)) for m in ms for dt in (.997,1.003));return flt(s,2400)*np.exp(-5*t)*env(len(t),.006,.03)/len(ms)
# An original winter tune: bells, a trotting beat and sleigh bells. The beat starts when everything turns to Christmas.
b=.5; START=1.34; CH=[(36,[60,64,67]),(45,[60,64,69]),(41,[60,65,69]),(43,[59,62,67])]
MEL=[[(0,76),(.5,79),(1,84),(2,83),(2.5,81),(3,79)],[(0,81),(1,76),(1.5,77),(2,76),(3,72)],[(0,77),(.5,81),(1,84),(2,86),(2.5,84),(3,81)],[(0,83),(1,79),(1.5,81),(2,83),(3,86)]]
def bell(m,d=1.4):t=T(d);w=2*np.pi*f(m);return (np.sin(w*t)*np.exp(-3.2*t)+.4*np.sin(w*2*t)*np.exp(-5*t)+.28*np.sin(w*2.76*t)*np.exp(-8*t)+.12*np.sin(w*5.4*t)*np.exp(-16*t))*env(len(t),.002,.05)
def shake(a=1):t=T(.11);return sum(np.sin(2*np.pi*q*t+q) for q in (4180,5240,6630,7710,8850))/5*np.exp(-34*t)*env(len(t),.002)*a+flt(rng.standard_normal(len(t)),8200,'high')*np.exp(-48*t)*.22*a
def clop(hi):t=T(.09);return np.sin(2*np.pi*(1150 if hi else 860)*t)*np.exp(-62*t)*env(len(t),.001)
for q in range(4): add(music,.1+q*.3,bell([72,76,79,81][q],.9),.07,(q-1.5)/3)
for bar in range(13):
    t0=START+bar*2; root,ch=CH[bar%4]; ride=6<=bar<=8
    for k in range(8): add(music,t0+k*.25,shake(1 if k%2==0 else .55),.3,.3 if k%2 else -.3)
    if ride:
        for k in range(8): add(music,t0+k*.25,clop(k%2==0),.17,-.15)
    for k in (0,2): add(music,t0+k*b,kick(),.55)
    for k in (1,3): add(music,t0+k*b,snare(),.2)
    for k,m2 in ((0,0),(1,7),(2,0),(3,7)): add(music,t0+k*b,bass(root+m2+(12 if root<41 else 0),.34),.34)
    for k in (.5,1.5,2.5,3.5): add(music,t0+k*b,stab(ch,.2),.1,-.25)
    for k,m2 in MEL[bar%4]: add(music,t0+k*b,bell(m2),.12,.15); add(music,t0+k*b+.25,bell(m2,.6),.03,-.6); ride and add(music,t0+k*b,mallet(m2-12),.09,-.2)
    if bar%4==3:
        for q in range(4): add(music,t0+1.5+q*.125,snare(),.1+.04*q)
for bar in range(13,16):
    t0=START+bar*2; e=2 if bar==15 else 4; root,ch=CH[{13:0,14:2,15:3}[bar]]
    for k in range(2*e): add(music,t0+k*.25,shake(.8 if k%2==0 else .4),.26,.3 if k%2 else -.3)
    for k in range(0,e,2): add(music,t0+k*b,bass(root+(12 if root<41 else 0),.4),.32); add(music,t0+k*b,kick(),.45)
    for k,m2 in MEL[{13:0,14:2,15:3}[bar]]: k<e and add(music,t0+k*b,bell(m2),.12,.15)
for q,m2 in enumerate([60,67,72,76,79,84,88,91]): add(music,START+31+q*.055,bell(m2,1.6),.12,(q-3.5)/6)
add(music,START+31,kick(),.55); add(music,START+31,bass(48,1.2),.36)
# sounds that match the picture
def fxs(k):
    if k in('pop','pop2'):t=T(.09);return np.sin(2*np.pi*(520*t+2600*t*t))*np.exp(-30*t)*env(len(t)),(.3 if k=='pop' else .2)
    if k=='tap':t=T(.07);return (np.sin(2*np.pi*900*t)*np.exp(-60*t)+flt(rng.standard_normal(len(t)),3000,'high')*np.exp(-120*t)*.4)*env(len(t),.001),.3
    if k=='thud':t=T(.22);return (np.sin(2*np.pi*(95*t+4*(1-np.exp(-30*t))))*np.exp(-17*t)+flt(rng.standard_normal(len(t)),[700,3500],'band')*np.exp(-70*t)*.7)*env(len(t),.001),.5
    if k=='slam':t=T(.5);return (np.sin(2*np.pi*(52*t+5*(1-np.exp(-24*t))))*np.exp(-7*t)+flt(rng.standard_normal(len(t)),[300,5000],'band')*np.exp(-24*t)*.7)*env(len(t),.001),.85
    if k=='join':s=np.zeros(int(.5*SR));[s.__setitem__(slice(int(d*SR),int(d*SR)+int(.35*SR)),s[int(d*SR):int(d*SR)+int(.35*SR)]+mallet(m,.35)) for d,m in((0,84),(.08,88))];return s,.3
    if k in('skip','front'):
        ns=[72,76,79,84,88] if k=='skip' else [72,76,79,84,88,91,96,100];s=np.zeros(int((1.3)*SR))
        for q,m in enumerate(ns):
            a=int(q*.07*SR);w=mallet(m,.6);s[a:a+len(w)]+=w
        return s,(.34 if k=='skip' else .42)
    if k=='magic':
        s=np.zeros(int(1.6*SR))
        for q,m2 in enumerate([72,76,79,84,88,91,96,100,103]):
            i=int(q*.045*SR);w=bell(m2,.9);s[i:i+len(w)]+=w
        return s,.3
    if k=='sleigh':
        s=np.zeros(int(3.3*SR))
        for q in range(20):
            i=int(q*.155*SR);w=shake(1);s[i:i+len(w)]+=w*np.sin(np.pi*(q+1)/21)
        return s,.75
    if k=='wind':t=T(2.6);return flt(rng.standard_normal(len(t)),[350,2300],'band')*np.sin(np.pi*t/2.6)**1.5*(.7+.3*np.sin(9*t)),.42
    if k=='switch':t=T(.16);return flt(rng.standard_normal(len(t)),[1500,8000],'band')*np.sin(np.pi*t/.16)**2,.35
    if k=='click':t=T(.05);return (np.sin(2*np.pi*1700*t)*np.exp(-110*t)+np.sin(2*np.pi*320*t)*np.exp(-70*t))*env(len(t),.001),.8
    if k=='fall':t=T(.7);return np.sin(2*np.pi*(520*t-300*t*t))*np.exp(-3*t)*env(len(t),.01,.1),.2
ev=json.load(open('sfx.json')); last={}
for t,k in ev:
    if t-last.get(k,-9)<.03: continue
    last[k]=t; s,g=fxs(k); add(fx,t,s,g,0 if k in('slam','click','front','skip') else rng.uniform(-.3,.3))
duck=np.ones(N)
for t,k in ev:
    if k in('slam','front'):
        i=int(t*SR);m=min(N-i,int(.45*SR))
        if m>0: duck[i:i+m]=np.minimum(duck[i:i+m],np.linspace(.45,1,m))
mix=music*duck[:,None]*.8+fx*.9; mix=np.tanh(mix*1.05); fade=np.ones(N);q=int(.5*SR);fade[-q:]=np.linspace(1,0,q);mix*=fade[:,None]
wavfile.write('mix.wav',SR,(mix/np.abs(mix).max()*.89*32767).astype(np.int16)); print(len(ev),'sounds, first',ev[:3],'last',ev[-2:])
