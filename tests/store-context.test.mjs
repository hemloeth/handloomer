import test from 'node:test';
import assert from 'node:assert/strict';
process.env.NEXT_PUBLIC_API_BASE_URL='http://127.0.0.1:5101';
const { STORE_ID, apiGet } = await import('../lib/api.ts');
test('store header is fixed and conflicting response fails',async t=>{
  assert.equal(STORE_ID,'handloomer');
  let wrong=false;
  t.mock.method(globalThis,'fetch',async (url,options)=>{
    const headers=new Headers(options.headers);
    assert.equal(headers.get('x-store-id'),STORE_ID);
    return Response.json({id:STORE_ID},{headers:{'X-Store-Id':wrong?'other':STORE_ID}});
  });
  const request=()=>apiGet('/api/store-config',{headers:{'x-store-id':'other','X-STORE-ID':'override'}});
  assert.equal((await request()).id,STORE_ID);
  wrong=true;
  await assert.rejects(request,/Unexpected storefront/);
});
test("customer credentials and account switches stay isolated",async t=>{
  const hl=STORE_ID==='handloomer';
  const client=await import(hl?'../lib/api.ts':'../lib/api/client.js');
  const bind=id=>hl?client.setApiDedupeScope(id):client.bindCustomer(id?{_id:id,storeId:STORE_ID,role:"user"}:null);
  const original=globalThis.window;
  globalThis.window={localStorage:{getItem:()=> 'stale-user-token'}};
  try {
    bind('alpha');
    let finish;
    t.mock.method(globalThis,'fetch',async (url,options)=>{
      assert.equal(url,hl?'/customer-session/api/cart':'/api/cart');
      const headers=new Headers(options.headers);
      assert.equal(headers.get("x-customer-id"),'alpha');
      assert.equal(headers.get("authorization"),null);
      assert.equal(options.credentials,'include');
      return new Promise(resolve=>{finish=()=>resolve(Response.json({cart:[]}))});
    });
    const request=(hl?client.apiGet:client.apiRequest)('/api/cart',{headers:{Authorization:'Bearer obsolete'},cache:'no-store'});
    bind('beta');
    finish();
    await assert.rejects(request,/changed/);
  } finally {
    bind(null);
    if(original===undefined) delete globalThis.window;
    else globalThis.window=original;
  }
});
