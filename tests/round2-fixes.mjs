const fixes=new Map();
export async function checkRound2Fixes(browser,url,ok,only){
  for(const [id,test] of fixes){
    if(only&&only!==id)continue;
    const ctx=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,reducedMotion:'reduce'});
    try{
      const p=await ctx.newPage();p.setDefaultTimeout(4000);
      const click=a=>p.locator('[data-a="'+a+'"]:visible').first().click();
      const open=async()=>{await p.goto(url);await click('welcome-skip')};
      await test({p,url,click,open,ok});
    }finally{await ctx.close()}
  }
}
fixes.set(1,async({p,click,open,ok})=>{
  await open();await click('lesson:1');await click('stage:apply');
  const gold=p.locator('.board .cell.key').last();
  const cell=await gold.getAttribute('data-cell');
  await gold.click();await click('pad:4');
  const hasEntry=()=>p.evaluate(cell=>document.querySelector('[data-cell="'+cell+'"][aria-current="true"] .notes')?.textContent.trim()==='4'&&document.querySelector('[data-a="pad:4"]').getAttribute('aria-pressed')==='true',cell);
  const entered=await hasEntry();
  await p.goBack();await p.goForward();
  const forward=await hasEntry();
  await p.reload();
  ok('Full notes Use it keeps a real pad entry after Back, Forward and reload',entered&&forward&&await hasEntry(),JSON.stringify({entered,forward}));
});
