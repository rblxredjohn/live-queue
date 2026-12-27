import json, numpy as np
from scipy.io import wavfile
from scipy.signal import butter, sosfilt
SR=48000; L=34.6; N=int(SR*L); rng=np.random.default_rng(5); music=np.zeros((N,2)); fx=np.zeros((N,2))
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
b=.5; CH=[(41,[60,64,69]),(43,[59,62,67]),(40,[59,62,67]),(45,[60,64,69])]
MEL=[[(0,81),(.75,79),(1.5,76),(2,79),(3,81)],[(0,83),(.75,79),(1.5,74),(2.5,76),(3,79)],[(0,79),(.75,76),(1.5,71),(2,74),(3,76)],[(0,76),(.5,79),(1,81),(2,84),(2.75,83),(3.25,79)]]
# build up under the messy chat
for i in range(32):
    t=i*.125; add(music,t,hat(),.05+.13*i/32,.3 if i%2 else -.3)
for i in range(8): add(music,i*.5,bass(45,.3),.20+.02*i)
for i,t in enumerate([2,2.5,3,3.25,3.5,3.625,3.75]): add(music,t,snare(),.12+.035*i)
n=T(2.2); rise=flt(rng.standard_normal(len(n)),[1200,6000],'band')*(n/2.2)**2.4; add(music,1.78,rise*env(len(n),.01,.05),.16)
# main groove, 4 to 28
for bar in range(2,15):
    t0=bar*2; root,ch=CH[(bar-2)%4]; full=bar not in(9,)
    for k in (0,1,2,3): add(music,t0+k*b,kick(),.62)
    for k in (1,3): add(music,t0+k*b,snare(),.34)
    for k in range(8): add(music,t0+k*.25,hat(k%2),.12 if k%2 else .08,.25)
    for k,m in ((0,0),(.75,0),(1.5,12),(2,0),(2.75,0),(3.5,12)): add(music,t0+k*b,bass(root+m,.3),.36)
    for k in (.5,1.5,2.5,3.5): add(music,t0+k*b,stab(ch,.22),.11,-.2)
    if bar>=4 or bar==3:
        for k,m in MEL[(bar-2)%4]: add(music,t0+k*b,mallet(m),.17,.15);add(music,t0+k*b+.25,mallet(m,.3),.045,-.5)
    if bar in(5,9,13):
        for q in range(4): add(music,t0+1.5+q*.125,snare(),.14+.05*q)
# last card: settle, then a clean ending
for bar in range(15,17):
    t0=bar*2;root,ch=CH[(bar-2)%4]
    e=4 if bar==15 else 2
    for k in (0,2): k<e and add(music,t0+k*b,kick(),.55)
    for k in range(8): k<2*e and add(music,t0+k*.25,hat(),.07,.25)
    for k in (0,.75,1.5,2,2.75): k<e and add(music,t0+k*b,bass(root,.3),.32)
    for k,m in MEL[(bar-2)%4]: k<e and add(music,t0+k*b,mallet(m),.16,.15)
for q,m in enumerate([60,64,67,72,76,79,84]): add(music,33+q*.06,mallet(m,1.5),.17,(q-3)/6)
add(music,33,kick(),.6);add(music,33,bass(36,1.2),.4)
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
