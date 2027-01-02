const fs = require('node:fs');
const {chromium} = require('playwright-core');
const origin = 'https://www.marktplaats.nl';
const profile = origin + '/u/niels/26607609/';
const message = 'Hoi,\n\nDit is een automatische test van Deal Hunter. Je hoeft niet te reageren.\n\nGroet!';
const dir = '/state/';
const sleep = n => new Promise(resolve => setTimeout(resolve, n));
function parse(data) {
  const result = data.props.pageProps.searchRequestAndResponse;
  const items = new Map();
  for (const row of result.listings) {
    if (row.sellerInformation?.sellerId !== 26607609 || !/^m\d{6,}$/.test(row.itemId) ||
        !row.vipUrl?.startsWith('/v/')) throw Error('profile');
    const url = new URL(row.vipUrl, origin);
    if (url.origin !== origin ||
        !url.pathname.split('/').pop().startsWith(row.itemId + '-')) throw Error('url');
    items.set(row.itemId, url.href);
  }
  if (!items.size || items.size !== result.totalResultCount || result.maxAllowedPageNumber > 1)
    throw Error('incomplete');
  return items;
}
function submit({id, url, message, click}) {
  const ad = window.__CONFIG__?.listing;
  if (location.href !== url || ad?.itemId !== id || ad.seller?.id !== 26607609 ||
      !/^\/u\/[^/]+\/26607609\/$/.test(ad.seller.sellerProfileUrl) ||
      window.__HEADER_CONFIG__?.navBar?.userDetails?.isLoggedIn !== true) return false;
  if (!click) return true;
  const visible = el => el.getClientRects().length && getComputedStyle(el).visibility === 'visible';
  const buttons = [...document.querySelectorAll('button')].filter(visible);
  const send = buttons.filter(b => b.innerText.trim() === 'Stuur bericht');
  const fields = [...document.querySelectorAll('textarea')].filter(visible);
  if (fields.length !== 1 || fields[0].value !== message || send.length !== 1 ||
      send[0].matches(':disabled,[aria-disabled=true],[formaction],[form]')) return false;
  for (let box = fields[0].parentElement; box && box !== document.body; box = box.parentElement) {
    if (!box.contains(send[0])) continue;
    if (!buttons.some(b => box.contains(b) && b.innerText.trim() === 'Annuleren') ||
        [...box.querySelectorAll('input')].some(i => i.type !== 'hidden' && i.value)) return false;
    send[0].click();
    return true;
  }
  return false;
}
async function prepare(page, id, url) {
  await page.goto(url, {waitUntil:'domcontentloaded'});
  const args = {id, url, message};
  await page.waitForFunction(submit, args);
  await page.getByRole('button',{name:'Bericht',exact:true}).click();
  const field = page.locator('textarea:visible');
  await field.waitFor();
  const old = (await field.inputValue()).trim();
  if (old && !/^Beste [^,\n]+,\s*\n\s*Ik heb een vraag over '[^\n]+'\.\s*\n\s*Met vriendelijke groet,\s*\n[^\n]+$/.test(old)) throw Error('draft');
  await field.fill(message);
  await sleep(600);
  return () => page.evaluate(submit, {...args,click:true});
}
async function main() {
  process.umask(0o077);
  const clear = () => fs.rmSync(dir+'armed',{force:true});
  clear();
  for (const file of ["login-request","login.sock","browser/SingletonLock","browser/SingletonCookie","browser/SingletonSocket"]) fs.rmSync(dir+file,{force:true});
  const fresh = fs.existsSync(dir+"reset") || !fs.existsSync(dir+"browser");
  if(fs.existsSync(dir+"reset")) {
    fs.rmSync(dir+"browser",{recursive:true,force:true,maxRetries:4,retryDelay:150});
    fs.rmSync(dir+"reset");
  }
  const ctx = await chromium.launchPersistentContext(dir+'browser',{
    executablePath:'/usr/bin/chromium',headless:false,viewport:null,
    args:['--window-position=0,0','--window-size=540,850','--disable-dev-shm-usage','--disable-session-crashed-bubble']
  });
  const page = ctx.pages()[0] || await ctx.newPage();
  page.setDefaultTimeout(18000);
  ctx.on('close',()=>process.exit(fs.existsSync(dir+'reset') ? 42 : 1));
  // No traffic until the operator explicitly opens login or starts a test.
  const status = text => {
    fs.writeFileSync(dir+'status',new Date().toISOString()+' '+text+'\n');
    console.log(text);
  };
  status('Uit. Log in en start de test.');
  let active, seen, left;
  require("./mobile.cjs")({page,ctx,profile,clear,status,fresh,busy:()=>!!active});
  for (;;) {
    await sleep(1000);
    if (fs.existsSync(dir+'login-request')) {
      fs.rmSync(dir+'login-request',{force:true});
      await page.goto(origin,{waitUntil:'domcontentloaded'}).catch(()=>{});
    }
    if (!fs.existsSync(dir+'armed')) {
      if (active) status('Gestopt');
      active = null;
      continue;
    }
    const token = fs.readFileSync(dir+'armed','utf8');
    const on = () => fs.existsSync(dir+'armed') && fs.readFileSync(dir+'armed','utf8') === token &&
      Date.now()-Number(token) < 3600000;
    try {
      if (!on()) {clear(); status('Testtijd verstreken'); active = null; continue;}
      if (active !== token) {
        active = token;
        seen = null;
        left = 3;
        await page.goto(profile,{waitUntil:'domcontentloaded'});
        if (page.url() !== profile || !(await page.evaluate(()=>JSON.parse(document.querySelector('#__NEXT_DATA__').textContent).props.pageProps.headerProps.navBar.userDetails.isLoggedIn) === true))
          throw Error('login');
      }
      const res = await ctx.request.get(profile,{maxRedirects:0,timeout:15000,headers:{'Cache-Control':'no-cache'}});
      if (res.status() !== 200) throw Error('profile');
      const html = await res.text();
      await res.dispose();
      const data = JSON.parse(html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/)[1]);
      if(data.props.pageProps.headerProps.navBar.userDetails.isLoggedIn !== true) throw Error("login");
      const items = parse(data);
      if (!seen) {
        seen = new Set(items.keys());
        status('Nulmeting klaar. Actief, bestaande advertenties overgeslagen: '+seen.size);
      }
      for (const [id,url] of items) {
        if (!on() || !left) break;
        if (seen.has(id) || fs.existsSync(dir+id)) continue;
        seen.add(id);
        const fire = await prepare(page,id,url);
        if (!on()) break;
        fs.writeFileSync(dir+id,new Date().toISOString(),{flag:'wx'});
        if (!on() || !await fire()) throw Error('blocked');
        left--;
        status('Verzendknop aangeklikt voor '+id+'. Controleer ontvangst. Resterend: '+left);
        await sleep(5000);
        if (!left) clear();
      }
      for (let i=0;i<60 && on();i++) await sleep(1000);
    } catch {
      clear(); active = null;
      status('Veilig gestopt. Controleer login, profiel en berichtvenster. Geen automatische herhaling.');
    }
  }
}
module.exports = {parse,submit,prepare};
if (require.main === module) main().catch(e=>{console.error("Browser startup failed",e.code || e.name);process.exit(1)});
