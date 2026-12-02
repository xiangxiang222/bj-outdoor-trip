const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function freeWish(patch={}) {
  return {token:'wish-token',kind:'drink',title:'请你喝杯喜欢的',recipientName:'小林',note:'周末见面吧',ownerName:'发起人',isOwner:false,isClaimant:false,claimedByName:'',claimStatus:null,status:'open',revision:1,createdAt:'2026-10-30T09:00:00.000Z',canClaim:true,canRelease:false,canComplete:false,canClose:false,canPay:false,canBless:true,order:null,blessings:[],paymentMode:'claim',...patch};
}
function tripWish(patch={}) {
  return freeWish({kind:'trip',paymentMode:'enrollment',canClaim:false,canPay:true,order:{title:'周末山野一日',startDate:'2026-11-01',payAmount:100,paidAmount:20,remainAmount:80,payStatus:'unpaid',enrollmentStatus:'joined',cancelled:false,canPay:true},...patch});
}
function teamWish(patch={}) {
  const tasks=[
    {id:9,title:'选地点',status:'open',canClaim:true},
    {id:10,title:'准备餐食',status:'claimed',claimedByName:'朋友',canClaim:false},
    {id:11,title:'拍照记录',status:'completed',claimedByName:'朋友',canClaim:false},
  ];
  return freeWish({paymentMode:'team',canClaim:false,tasks,...patch});
}
function harness(options={}) {
  const app={globalData:{token:options.anonymous?'':'account-a',user:{id:1}}};
  const calls={requests:[],navigation:[],modals:[],stopped:0};
  let definition;
  const filename=path.resolve(__dirname,'../../miniprogram/pages/wishes/wishes.js');
  vm.runInNewContext(fs.readFileSync(filename,'utf8'),{
    getApp:()=>app,Page(value){definition=value;},
    require(id){
      if(id.endsWith('/locale')) return {translate:(str,lang)=>lang==='en'?'EN '+str:str};
      if(id.endsWith('/appearance')) return {isDark:()=>false};
      if(id.endsWith('/request')) return {request(...args){calls.requests.push(args);return options.request?options.request(...args):Promise.resolve({data:args[0]==='/wishes/meta'?{}:args[0].startsWith('/me/')?{items:[]}:freeWish()});}};
      throw new Error('Unexpected dependency '+id);
    },
    wx:{navigateTo(value){calls.navigation.push(value);},redirectTo(value){calls.navigation.push(value);if(options.redirectFails&&value.fail)value.fail();},showModal(value){calls.modals.push(value);if(options.confirm!==false)value.success({confirm:true});},stopPullDownRefresh(){calls.stopped++;}},
  },{filename});
  const page={...definition,data:structuredClone(definition.data)};
  page.setData=function(patch){Object.assign(this.data,patch);};
  page.onLoad(options.query||{token:'wish-token'});
  return {page,app,calls};
}
const tick=()=>new Promise(resolve=>setImmediate(resolve));
function deferred(){let resolve,reject;const promise=new Promise((done,fail)=>{resolve=done;reject=fail;});return {promise,resolve,reject};}
function event(dataset={},value){return {currentTarget:{dataset},detail:{value}};}
const posts=(calls,tail)=>calls.requests.filter(([url,method])=>method==='POST'&&(!tail||url.endsWith(tail)));
function bookingEntry(order) {
  let definition;const navigation=[];
  const filename=path.resolve(__dirname,'../../miniprogram/pages/enroll-order/enroll-order.js');
  vm.runInNewContext(fs.readFileSync(filename,'utf8'),{
    getApp:()=>({globalData:{token:'account-a'}}),Page(value){definition=value;},require:()=>({}),
    wx:{navigateTo(value){navigation.push(value.url);}},
  },{filename});
  const page={...definition,data:{...structuredClone(definition.data),id:12,order}};
  return {page,navigation};
}


describe('native wishes',()=>{
  it('keeps anonymous templates available and preserves category or share token through login',async()=>{
    const {page,calls}=harness({anonymous:true,query:{}});
    await page.onShow();
    assert.equal(page.data.categories.length,7);
    assert.equal(calls.requests.some(([url])=>url.startsWith('/me/')),false);
    page.goNew(event({kind:'show'}));
    assert.equal(new URL(calls.navigation.at(-1).url,'https://test.invalid').searchParams.get('redirect'),'/pages/wishes/wishes?view=new&kind=show');
    const detail=harness({anonymous:true});
    detail.page.login();
    assert.equal(new URL(detail.calls.navigation[0].url,'https://test.invalid').searchParams.get('redirect'),'/pages/wishes/wishes?token=wish-token');
    assert.equal(detail.page.onShareAppMessage().path,'/pages/wishes/wishes');
  });

  it('preserves the selected team template through login and keeps a custom starter blank',()=>{
    const {page,calls}=harness({anonymous:true,query:{}});
    page.goNew(event({template:'graduation'}));
    const url=new URL(calls.navigation[0].url,'https://test.invalid').searchParams.get('redirect');
    assert.equal(url,'/pages/wishes/wishes?view=new&kind=other&mode=team&template=graduation');
    const custom=harness({query:{view:'new',mode:'team',template:'custom'}});
    assert.equal(custom.page.data.title,'');
    assert.deepEqual(Array.from(custom.page.data.taskDrafts,row=>row.title),['','']);
  });

  it('supports editing templates and restores each template draft when switching back',async()=>{
    const {page,calls}=harness({query:{view:'new',mode:'team',template:'picnic'}});
    page.editTasks(event({action:'edit',key:1},'挑公园'));
    page.editTasks(event({action:'remove',key:3}));
    page.onField(event({field:'title'},'河边野餐'));
    page.selectTemplate(event({key:'dinner'}));
    assert.equal(page.data.kind,'meal');
    page.selectTemplate(event({key:'picnic'}));
    assert.equal(page.data.title,'河边野餐');
    for(let n=0;n<5;n++)page.editTasks(event({action:'add'}));
    assert.equal(page.data.taskDrafts.length,5);
    for(const row of page.data.taskDrafts.slice(2))page.editTasks(event({action:'remove',key:row.key}));
    page.editTasks(event({action:'remove',key:1}));
    await page.submitWish();
    const body=posts(calls)[0][2];
    assert.deepEqual(Array.from(body.tasks),['挑公园','准备餐食']);
    assert.equal(body.kind,'outing');
    assert.equal(Object.hasOwn(body,'enrollmentId'),false);
  });

  it('rejects blank, long and duplicate task names before sending a checklist',async()=>{
    const {page,calls}=harness({query:{view:'new',mode:'team',template:'custom'}});
    page.onField(event({field:'title'},'自习搭子'));
    page.editTasks(event({action:'edit',key:1},' 找教室 '));
    await page.submitWish();assert.ok(page.data.errors.tasks);
    page.editTasks(event({action:'edit',key:2},'长'.repeat(25)));
    await page.submitWish();assert.ok(page.data.errors.tasks);
    page.editTasks(event({action:'edit',key:2},'找教室'));
    await page.submitWish();assert.match(page.data.errors.tasks,/不同/);
    assert.equal(posts(calls).length,0);
  });

  it('refreshes a task conflict and never claims it on behalf of another account',async()=>{
    let reads=0;
    const first=teamWish({isOwner:true});
    const latest=teamWish({revision:2,tasks:first.tasks.map(row=>({...row,canClaim:false,status:'claimed',claimedByName:'另一位朋友'}))});
    const {page,calls}=harness({request:async(url,method)=>{
      if(method)throw Object.assign(new Error('conflict'),{status:409});
      return {data:++reads===1?first:latest};
    }});
    await page.onShow();
    assert.equal(page.data.wish.doneCount,1);
    assert.equal(page.data.wish.stateLabel,'张罗中');
    const claim=event({id:'9',action:'claim'});
    await page.taskAction(claim);
    await page.taskAction(claim);
    assert.equal(page.data.wish.revision,2);
    assert.equal(posts(calls).length,1);
    assert.equal(posts(calls)[0][0],'/wishes/wish-token/tasks/9/claim');
    assert.equal(posts(calls)[0][2].revision,1);
    assert.match(page.data.actionError,/新进展/);
    const guest=harness({anonymous:true,request:async()=>({data:teamWish()})});
    await guest.page.loadWish();await guest.page.taskAction(claim);
    assert.equal(posts(guest.calls).length,0);
    assert.match(guest.calls.navigation[0].url,/redirect=/);
  });

  it('freezes task actions during a mutation and checks revision again after confirmations',async()=>{
    const mine={id:9,title:'带野餐垫',isClaimant:true,status:'claimed',canComplete:true,canRelease:true};
    const wait=deferred();
    const {page,calls}=harness({confirm:false,request:(url,method)=> method?wait.promise:Promise.resolve({data:teamWish({tasks:[mine]})})});
    await page.onShow();
    page.taskAction(event({id:9,action:'complete'}));
    const previous=calls.modals[0];
    page.setData({wish:{...page.data.wish,revision:5}});
    previous.success({confirm:true});await tick();assert.equal(posts(calls).length,0);
    page.taskAction(event({id:9,action:'release'}));calls.modals[1].success({confirm:true});
    page.taskAction(event({id:9,action:'complete'}));
    assert.equal(calls.modals.length,2);assert.equal(posts(calls).length,1);
    assert.equal(posts(calls)[0][0],'/wishes/wish-token/tasks/9/release');
    assert.equal(posts(calls)[0][2].revision,5);
    wait.resolve({data:teamWish({revision:6})});await tick();
    assert.equal(page.data.busy,false);assert.equal(page.data.wish.revision,6);
  });

  it('validates title, recipient and note before creating a free wish, without any collection amount',async()=>{
    const {page,calls}=harness({query:{view:'new'}});
    page.setData({title:' ',recipientName:'长'.repeat(21),note:'长'.repeat(241)});
    await page.submitWish();
    assert.ok(page.data.errors.title&&page.data.errors.recipientName&&page.data.errors.note);
    assert.equal(posts(calls).length,0);
    page.setData({title:'一起喝一杯',recipientName:'小林',note:'周末见'});
    await page.submitWish();
    const body=posts(calls)[0][2];
    assert.equal(body.title,'一起喝一杯');
    assert.equal(body.kind,'drink');
    assert.deepEqual(Object.keys(body).sort(),['idempotencyKey','kind','note','recipientName','title']);
    assert.match(body.idempotencyKey,/^[A-Za-z0-9_-]{12,80}$/);
    assert.match(calls.navigation[0].url,/\?token=wish-token$/);
  });

  it('reuses a creation intent after uncertain network results and freezes that intent while retrying',async()=>{
    let attempts=0;
    const {page,calls}=harness({query:{view:'new'},request:async()=>{if(++attempts===1)throw Object.assign(new Error('timeout'),{networkError:true});return {data:freeWish()};}});
    page.setData({recipientName:'小林'});
    await page.submitWish();
    assert.equal(page.data.createUncertain,true);
    page.onField(event({field:'title'},'不能偷换新心愿'));
    const first=posts(calls)[0][2];
    await page.submitWish();
    assert.equal(posts(calls)[1][2].idempotencyKey,first.idempotencyKey);
    assert.equal(posts(calls)[1][2].title,first.title);
    assert.equal(page.data.createUncertain,false);
  });

  it('blocks rapid repeat submission while the first creation is in flight',async()=>{
    const wait=deferred();
    const {page,calls}=harness({query:{view:'new'},request:()=>wait.promise});
    page.setData({recipientName:'小林'});
    const first=page.submitWish();
    await page.submitWish();
    assert.equal(posts(calls).length,1);
    wait.resolve({data:freeWish()});await first;
    assert.equal(page.data.busy,false);
  });

  it('shows the created detail even when native redirect fails, rather than inviting a duplicate creation',async()=>{
    const {page}=harness({query:{view:'new'},redirectFails:true});
    page.setData({recipientName:'小林'});
    await page.submitWish();
    assert.equal(page.data.view,'detail');
    assert.equal(page.data.wish.token,'wish-token');
    assert.equal(page.data.busy,false);
  });

  it('opens an old linked-order creation URL as a clearly labelled free invitation',async()=>{
    const {page,calls}=harness({query:{view:'new',kind:'trip',enrollmentId:'12'}});
    await page.onShow();
    assert.equal(page.data.legacyEntry,true);
    assert.equal(calls.requests.length,0);
    await page.submitWish();
    const body=posts(calls)[0][2];
    assert.equal(body.kind,'trip');
    assert.equal(Object.hasOwn(body,'enrollmentId'),false);
  });

  it('permits a trip category as a free wish when no actual order is linked',async()=>{
    const {page,calls}=harness({query:{view:'new',kind:'trip'}});
    page.setData({recipientName:'小林'});await page.submitWish();
    assert.equal(posts(calls)[0][2].kind,'trip');
    assert.equal(Object.hasOwn(posts(calls)[0][2],'enrollmentId'),false);
  });

  it('allows a free wish for oneself without collecting another name',async()=>{
    const {page,calls}=harness({query:{view:'new'}});
    await page.submitWish();
    assert.equal(posts(calls).length,1);
    assert.equal(posts(calls)[0][2].recipientName,'');
    assert.equal(page.data.errors.recipientName,undefined);
  });

  it('claims once with the displayed revision and refuses owner or already claimed actions',async()=>{
    const wait=deferred();
    const {page,calls}=harness({request:(url,method)=>method==='POST'?wait.promise:Promise.resolve({data:freeWish()})});
    await page.loadWish();
    const claim=page.claimWish();await page.claimWish();
    assert.equal(posts(calls,'/claim').length,1);
    assert.equal(posts(calls,'/claim')[0][2].revision,1);
    wait.resolve({data:freeWish({revision:2,canClaim:false,canRelease:true,isClaimant:true,claimedByName:'我',claimStatus:'claimed'})});await claim;
    assert.equal(page.data.wish.claimStatus,'claimed');
    await page.claimWish();
    assert.equal(posts(calls,'/claim').length,1);
    page.setData({wish:freeWish({isOwner:true,canClaim:false})});await page.claimWish();
    assert.equal(posts(calls,'/claim').length,1);
  });

  it('refreshes a revision conflict without automatically repeating the claim',async()=>{
    let reads=0;
    const {page,calls}=harness({request:async(url,method)=>{if(method==='POST')throw Object.assign(new Error('conflict'),{status:409});return {data:freeWish(++reads>1?{revision:2,canClaim:false,claimStatus:'claimed',claimedByName:'另一位朋友'}:{})};}});
    await page.loadWish();await page.claimWish();
    assert.equal(posts(calls,'/claim').length,1);
    assert.equal(page.data.wish.revision,2);
    assert.match(page.data.actionError,/新进展/);
    assert.equal(page.data.busy,false);
  });

  it('requires confirmation for returning and completing an arrangement, and uses the current revision',async()=>{
    const {page,calls}=harness({request:async(url,method)=>({data:freeWish({revision:method?3:2,isClaimant:true,canClaim:false,canRelease:true,canComplete:true,claimStatus:'claimed'})})});
    await page.loadWish();page.releaseClaim();await tick();
    assert.match(calls.modals[0].content,/其他朋友/);
    const release=calls.requests.find(([url,method])=>url.endsWith('/claim')&&method==='DELETE');
    assert.equal(release[2].revision,2);
    page.completeWish();await tick();
    assert.match(calls.modals[1].content,/不会下单或付款/);
    assert.equal(posts(calls,'/complete')[0][2].revision,3);
  });

  it('does not mutate when confirmation is cancelled, and treats a legacy booking as read only',async()=>{
    const {page,calls}=harness({confirm:false,request:async()=>({data:tripWish({canBless:true,isOwner:true,canClose:true})})});
    page.setData({wish:freeWish({isOwner:true,canClose:true})});page.closeWish();await tick();
    assert.equal(posts(calls).length,0);
    await page.loadWish();page.closeWish();await page.sendBlessing();
    assert.equal(page.data.wish.legacy,true);
    assert.equal(page.data.wish.canBless,false);
    assert.equal(page.data.wish.canClose,false);
    assert.equal(page.data.wish.order.remaining,'80');
    assert.equal(page.goPayment,undefined);
    assert.equal(calls.modals.length,1);
    assert.equal(posts(calls).length,0);
  });

  it('distinguishes paid booking from wish completion and preserves share identity',async()=>{
    const paid=tripWish({canPay:false,order:{title:'周末山野',payAmount:100,paidAmount:100,remainAmount:0,payStatus:'paid'}});
    const {page}=harness({request:async()=>({data:paid})});
    await page.loadWish();
    assert.equal(page.data.wish.stateLabel,'团费已付清');
    assert.equal(page.data.wish.status,'open');
    assert.equal(page.onShareAppMessage().path,'/pages/wishes/wishes?token=wish-token');
  });

  it('retries an uncertain blessing with the same intent and does not allow another blessing after success',async()=>{
    let attempts=0;
    const {page,calls}=harness({request:async(url,method)=>{
      if(!method)return {data:freeWish()};
      if(++attempts===1)throw Object.assign(new Error('timeout'),{networkError:true});
      return {data:freeWish({canBless:false,hasBlessed:true,blessings:[{id:1,self:true,nickname:'我',message:'愿你开心',createdAt:'2026-10-30'}]})};
    }});
    await page.loadWish();page.onBlessing(event({},'愿你开心'));await page.sendBlessing();
    assert.equal(page.data.blessUncertain,true);page.onBlessing(event({},'偷换祝福'));
    await page.sendBlessing();
    assert.equal(posts(calls,'/bless')[0][2].idempotencyKey,posts(calls,'/bless')[1][2].idempotencyKey);
    assert.equal(posts(calls,'/bless')[1][2].message,'愿你开心');
    assert.equal(page.data.wish.alreadyBlessed,true);assert.equal(page.data.blessing,'');
    await page.sendBlessing();assert.equal(posts(calls,'/bless').length,2);
  });

  it('retains a retryable error after detail failure and stops pull-down refresh',async()=>{
    const {page,calls}=harness({request:async()=>{throw new Error('网络失败');}});
    await page.onPullDownRefresh();
    assert.equal(page.data.ready,true);assert.equal(page.data.refreshing,false);
    assert.match(page.data.error,/网络失败/);assert.equal(calls.stopped,1);
  });

  it('ignores an unloaded response and a response for a changed share token',async()=>{
    const old=deferred();
    const {page}=harness({request:()=>old.promise});
    const pending=page.loadWish();page.onUnload();old.resolve({data:freeWish()});await pending;
    assert.equal(page.data.wish,null);
    const changed=deferred();
    const b=harness({request:()=>changed.promise});
    const result=b.page.loadWish();b.page.setData({token:'different'});changed.resolve({data:freeWish()});await result;
    assert.equal(b.page.data.wish,null);
  });

  it('does not expose another account’s records when a pending hub request completes after account switching',async()=>{
    const wait=deferred();let first=true;
    const {page,app}=harness({query:{},request:(url)=>{
      if(url==='/wishes/meta')return Promise.resolve({data:{}});
      if(first){first=false;return wait.promise;}
      return Promise.resolve({data:{items:[]}});
    }});
    const old=page.onShow();app.globalData.token='account-b';await page.onShow();
    wait.resolve({data:{items:[freeWish({title:'A的私密记录'})]}});await old;
    assert.equal(page.data.items.length,0);assert.equal(page.data.refreshing,false);
  });

  it('clears form and rejects a pending mutation response after account switching',async()=>{
    const wait=deferred();
    const {page,app,calls}=harness({query:{view:'new'},request:()=>wait.promise});
    page.setData({title:'A的私密心愿',recipientName:'A的朋友',note:'私密留言'});
    const pending=page.submitWish();app.globalData.token='account-b';await page.onShow();
    wait.resolve({data:freeWish()});await pending;
    assert.notEqual(page.data.title,'A的私密心愿');assert.equal(page.data.recipientName,'');assert.equal(page.data.note,'');
    assert.equal(calls.navigation.length,0);assert.equal(page.data.busy,false);
  });

  it('invalidates a previously opened confirmation across an A to B to A account round trip',async()=>{
    const {page,app,calls}=harness({confirm:false});
    page.setData({wish:freeWish({isOwner:true,canClose:true})});page.closeWish();
    const oldConfirm=calls.modals[0];
    app.globalData.token='account-b';await page.onShow();app.globalData.token='account-a';await page.onShow();
    oldConfirm.success({confirm:true});await tick();
    assert.equal(posts(calls).length,0);
  });

  it('does not discard existing rows on pagination failure and deduplicates successful continuation',async()=>{
    let moreFails=true;
    const {page}=harness({query:{},request:async(url)=>{
      if(url==='/wishes/meta')return {data:{}};
      if(url.includes('cursor=')){if(moreFails)throw new Error('下一页失败');return {data:{items:[freeWish(),freeWish({token:'second'})],hasMore:false}};}
      return {data:{items:[freeWish()],hasMore:true,nextCursor:'10'}};
    }});
    await page.onShow();await page.loadMore();assert.equal(page.data.items.length,1);assert.match(page.data.listError,/下一页失败/);
    moreFails=false;await page.loadMore();assert.equal(page.data.items.length,2);assert.equal(page.data.hasMore,false);
  });

  it('opens an existing travel wish even after it is paid or closed, instead of trying to create a duplicate',()=>{
    for(const canPay of [true,false]){
      const {page,navigation}=bookingEntry({canPay,wishToken:'original-wish-token'});
      page.goWish();
      assert.equal(navigation[0],'/pages/wishes/wishes?token=original-wish-token');
    }
  });

  it('does not open a wish from a booking without a historical wish token',()=>{
    for(const canPay of [true,false]) {
      const {page,navigation}=bookingEntry({canPay,canLinkWish:true});
      page.goWish();
      assert.equal(navigation.length,0);
    }
  });
  it('shows wish and blessing dates in Beijing time without shifting calendar trip dates',async()=>{
    const createdAt='2026-10-30T16:30:00.000Z';
    const {page}=harness({request:async()=>({data:tripWish({createdAt,blessings:[{id:3,nickname:'甲',self:false,message:'早',createdAt}]})})});
    await page.onShow();
    assert.equal(page.data.wish.dateLabel,'2026.10.31');
    assert.equal(page.data.wish.blessings[0].dateLabel,'2026.10.31');
    assert.equal(page.data.wish.order.dateLabel,'2026.11.01');
  });
});
