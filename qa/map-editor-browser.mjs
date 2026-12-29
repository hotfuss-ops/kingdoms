import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {mkdirSync,readFileSync} from 'node:fs';
mkdirSync('qa-screenshots',{recursive:true});
const browser=await chromium.launch(process.env.PLAYWRIGHT_CHROMIUM_PATH?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_PATH,args:['--no-sandbox']}:{});
const errors=[];
try{
 for(const [width,height,file] of [[1440,900,'desktop'],[390,844,'mobile'],[320,700,'small-mobile']]){
  const page=await browser.newPage({viewport:{width,height},acceptDownloads:true,hasTouch:width<500});
  page.on('pageerror',e=>errors.push(e.message));
  page.on('dialog',d=>d.accept());
  await page.route('**/api/**',r=>r.fulfill({status:503,contentType:'application/json',body:'{}'}));
  await page.goto(process.env.MAP_EDITOR_BASE||'http://127.0.0.1:8787',{waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:/Map Generator/}).click();
  assert.ok(await page.locator('#meLibrary').isVisible());assert.ok(!(await page.locator('#mainMenu').isVisible()));
  await page.screenshot({path:'qa-screenshots/map-library-'+file+'.png'});
  await page.locator('#meNewName').fill('QA map <&>');await page.locator('#mePlayers').selectOption('3');await page.locator('#meWidth').fill('20');await page.locator('#meHeight').fill('20');await page.locator('#meCreate button').click();
  const canvas=page.locator('#meCanvas');assert.ok(await canvas.isVisible());
  const tile=async(q,r,options={})=>{let z=Number(await page.locator('#meZoom').inputValue()),position={x:6+z+q*1.5*z,y:6+z*Math.sqrt(3)/2+(r+q/2)*Math.sqrt(3)*z};if(width<500&&!options.button)await canvas.tap({position});else await canvas.click({position,...options});};
  // Click to add, right click to cycle, palette terrain to paint.
  await tile(0,0);assert.match(await page.locator('#meLand').innerText(),/^1 \/ 912/);
  if(width>=500){await tile(0,0,{button:'right'});assert.match(await page.locator('#meInspector').innerText(),/Forest/);}
  await page.locator('[data-terrain="plains"]').click();await tile(0,0);
  await page.locator('[data-terrain="hills"]').click();await tile(1,0);assert.match(await page.locator('#meInspector').innerText(),/3h entry/);
  await page.locator('[data-terrain="river"]').click();await tile(2,0);
  await page.locator('[data-tool="measure"]').click();await tile(0,0);await tile(2,0);assert.match(await page.locator('#meStatus').innerText(),/6h.*2 hexes/);assert.match(await page.locator('#meMeasure').innerText(),/6h.*2 hexes/);
  await page.locator('[data-site="capital"]').click();await tile(0,0);assert.match(await page.locator('#meInspector').innerText(),/Capital/);
  await page.locator('#meLocationName').fill('Capital <&>');await page.locator('[data-action="rename-site"]').click();assert.equal(await page.locator('#meLocationName').inputValue(),'Capital <&>');
  await page.locator('[data-tool="center"]').click();await tile(0,0);assert.match(await page.locator('#meCenter').innerText(),/0,0/);
  await page.locator('[data-action="save"]').click();assert.match(await page.locator('#meStatus').innerText(),/Saved on this browser/);
  await page.locator('[data-action="library"]').click();await page.getByRole('button',{name:'Edit',exact:true}).click();
  assert.equal(await page.locator('#meName').inputValue(),'QA map <&>');assert.match(await page.locator('#meLand').innerText(),/^3 \/ 912/);
  await page.locator('[data-action="library"]').click();
  await page.locator('[data-template="17"]').click();assert.match(await page.locator('#meLand').innerText(),/^1,520 \/ 1,520/);
  await page.screenshot({path:'qa-screenshots/map-template-'+file+'.png'});
  const original=await page.evaluate(()=>JSON.stringify(KingdomsRealmAtlas[17]));
  await page.locator('[data-action="validate"]').click();assert.match(await page.locator('#meAnalysis').innerText(),/Capital to fixed center/);
  assert.match(await page.locator('#meAnalysis').innerText(),/Neighboring capitals/);
  await page.locator('[data-action="balance"]').click();assert.match(await page.locator('#meStatus').innerText(),/Location balancing: \d+ moved/);
  assert.equal(await page.evaluate(()=>JSON.stringify(KingdomsRealmAtlas[17])),original);
  assert.match(await page.locator('#meLand').innerText(),/^1,520 \/ 1,520/);
  await page.locator('#meRouteOverlay').selectOption('center');
  await page.evaluate(()=>{window.scrollTo(0,0);document.querySelector('.me-tools').scrollTop=0;});
  await page.screenshot({path:'qa-screenshots/map-workspace-'+file+'.png'});
  const [download]=await Promise.all([page.waitForEvent('download'),page.locator('[data-action="export"]').click()]);
  const data=JSON.parse(readFileSync(await download.path(),'utf8'));assert.equal(data.validation.land,1520);assert.equal(data.sourceVersion,17);assert.equal(data.profile,'new');assert.ok(data.validation.radial.length===5);
  await page.locator('[data-action="library"]').click();await page.locator('#meImportFile').setInputFiles(await download.path());assert.match(await page.locator('#meLand').innerText(),/^1,520 \/ 1,520/);
  assert.equal(await page.locator('#meName').inputValue(),'5-player map copy');
  // Verify body is not wider than viewport, rather than disallowing the intentional scrollable map canvas.
  const layout=await page.evaluate(()=>({w:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth}));assert.ok(layout.scroll<=layout.w+2,JSON.stringify(layout));
  await page.locator('[data-action="close"]').click();assert.ok(await page.locator('#mainMenu').isVisible());assert.ok(!(await page.locator('#mapGenerator').isVisible()));
  await page.close();
 }
 assert.deepEqual(errors,[]);
 console.log('Map editor create, paint, cycle, route, site, save/reopen, template balance, JSON round-trip and desktop/mobile verified.');
}finally{await browser.close();}
