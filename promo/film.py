# Films stage.html one frame at a time. Run make.sh, or: python3 film.py 0,5.2,30 for a few still frames to look at first.
import asyncio, json, os, shutil, subprocess, sys, time
from pathlib import Path
from playwright.async_api import async_playwright
HERE=Path(__file__).resolve().parent; REPO=HERE.parent; D=str(REPO/'out'/'promo')+'/'; Path(D).mkdir(parents=True,exist_ok=True)
B='http://localhost:3131'; LEN=34.0 # seconds, keep it the same as L in sound.py
SEED="(()=>{let a=1234567;Math.random=()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}})()"
async def main(times):
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path=os.environ.get('CHROME') or shutil.which('google-chrome') or shutil.which('chromium')); pg=await b.new_page(viewport={'width':1080,'height':1920}); await pg.add_init_script(SEED)
        pg.on('pageerror',lambda e:print('ERR',e)); pg.on('console',lambda m:print('CONSOLE',m.text) if m.type=='error' else None)
        await pg.route('**/promo?film',lambda r:r.fulfill(body=open(HERE/'stage.html').read(),content_type='text/html')); await pg.goto(B+'/promo?film'); await pg.wait_for_timeout(900)
        import urllib.request
        texts=json.loads(subprocess.run(['node','--input-type=module','-e',"import('./src/queue.mjs').then(m=>console.log(JSON.stringify(m.DEFAULT_SETTINGS.texts)))"],capture_output=True,text=True,cwd=REPO).stdout)
        await pg.evaluate("t=>ready(t)",texts)
        n=int(LEN*30); want=None if times is None else sorted(round(t*30) for t in times); t0=time.time()
        ff=None if want is not None else subprocess.Popen(['ffmpeg','-y','-loglevel','error','-f','image2pipe','-c:v','mjpeg','-r','30','-i','-','-c:v','libx264','-preset','veryfast','-crf','18','-pix_fmt','yuv420p',D+'part.mp4'],stdin=subprocess.PIPE)
        for i in range(n):
            await pg.evaluate("go(1000/30)" if i else "go(1)")
            if ff: ff.stdin.write(await pg.screenshot(type='jpeg',quality=92))
            elif i in want: await pg.screenshot(path=f'{D}f_{i:04d}.jpg',type='jpeg',quality=80)
            if want is not None and i>max(want): break
        json.dump(await pg.evaluate("getSfx()"),open(D+'sfx.json','w'))
        if ff:
            ff.stdin.close()
            if ff.wait()==0: subprocess.run(['mv',D+'part.mp4',D+'silent.mp4'])
        print('done in',round(time.time()-t0),'s'); await b.close()
asyncio.run(main(None if sys.argv[1]=='full' else [float(x) for x in sys.argv[1].split(',')]))
