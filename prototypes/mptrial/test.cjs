const {chromium} = require('playwright-core');
const {prepare,parse} = require('./watch.cjs');
const assert = require('node:assert/strict');
const item = (id,sellerId=26607609)=>({itemId:id,sellerInformation:{sellerId},vipUrl:'/v/test/'+id+'-test'});
const rows = (...listings)=>({props:{pageProps:{searchRequestAndResponse:{listings,totalResultCount:listings.length}}}});
assert.throws(()=>parse(rows(item('m1234567',1))));
assert.throws(()=>parse(rows()));
(async()=>{
 const b=await chromium.launch({executablePath:'/usr/bin/chromium'});
 try{
 for(const [id,url] of parse(rows(item('m1234567'),item('m7654321')))){
  const p=await b.newPage();
  await p.route('**/*',r=>r.fulfill({contentType:'text/html',body:`<button>Bericht</button><div><textarea></textarea><button>Annuleren</button><button onclick="window.clicked=true">Stuur bericht</button></div>`}));
  await p.addInitScript(id=>{
    window.__CONFIG__={listing:{itemId:id,seller:{id:26607609,sellerProfileUrl:'/u/test/26607609/'}}};
    window.__HEADER_CONFIG__={navBar:{userDetails:{isLoggedIn:true}}};
  },id);
  const send=await prepare(p,id,url);
  await p.evaluate(()=>window.__CONFIG__.listing.seller.id=1);
  assert.equal(await send(),false);
  assert.equal(await p.evaluate(()=>!!window.clicked),false);
  await p.evaluate(()=>window.__CONFIG__.listing.seller.id=26607609);
  assert.equal(await send(),true);
  assert.equal(await p.evaluate(()=>window.clicked),true);
 }
 console.log('OK');
 }finally{await b.close()}
})();
