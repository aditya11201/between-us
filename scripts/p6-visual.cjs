const {chromium, webkit} = require("playwright");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const url = new URL(process.argv[2]);
assert.ok(["localhost","127.0.0.1"].includes(url.hostname));
const dir = process.argv[3];
fs.mkdirSync(dir,{recursive:true});

async function capture(browser,theme) {
 const page=await browser.newPage({viewport:{width:1440,height:900},deviceScaleFactor:1,colorScheme:theme,reducedMotion:"reduce"});
 const errors=[];
 page.on("pageerror",e=>errors.push(e.message));
 await page.addInitScript(value=>localStorage.setItem("theme",value),theme);
 await require("./drive-fixture.cjs")(page);
 await page.goto(url.href,{waitUntil:"domcontentloaded"});
 await require("./enter-desktop.cjs")(page);
 page.setDefaultTimeout(10000);
 const find=s=>page.locator(s).first();
 const shot=async(name,selector,pad=0)=>{
  const node=find(selector);
  await node.waitFor();
  const r=await node.boundingBox();
  const x=Math.max(0,r.x-pad), y=Math.max(0,r.y-pad);
  await page.screenshot({path:dir+"/"+theme+"-"+name+".png",clip:{x,y,width:Math.min(1440-x,r.width+2*pad),height:Math.min(900-y,r.height+2*pad)}});
  const info=await node.evaluate(el=>{
   const s=getComputedStyle(el);
   return {background:s.backgroundColor,filter:s.backdropFilter||s.webkitBackdropFilter,shadow:s.boxShadow,font:s.fontFamily,size:s.fontSize,width:el.offsetWidth,height:el.offsetHeight};
  });
  fs.writeFileSync(dir+"/"+theme+"-"+name+".json",JSON.stringify(info));
  return info;
 };
 const launch=name=>find('[aria-label="Launch '+name+' app"]').click();
 const esc=()=>page.keyboard.press("Escape");
 assert.equal(await find("html").evaluate(el=>el.classList.contains("light-theme")),theme==="light");
 await find(".menuBar__controlCenterBtn").click();
 await find('.cc-panel [aria-label="Display brightness"]').press("End");
 await page.mouse.move(860,510);
 await shot("control",".cc-panel",12);
 await esc();
 await shot("dock",".dock-container",10);
 await shot("menubar",".menuBar");
 await find(".spotlight-trigger").click();
 await shot("spotlight",".spotlight",18);
 await esc();
 await page.mouse.click(80,180,{button:"right"});
 await shot("context",".context-menu",12);
 await esc();
 await launch("Finder");
 await find(".finder-toolbar").waitFor();
 await page.mouse.move(80,700);
 const active=await shot("finder",".app-window--active",36);
 await find('.menuBar [aria-label="Go"]').click();
 await shot("menu",".menuBar__dropdown",14);
 await esc();
 await page.mouse.click(55,400);
 const inactive=await shot("background",".app-window--inactive",36);
 assert.notEqual(active.shadow,inactive.shadow);
 await launch("Settings");
 await find(".settings-sidebar").waitFor();
 await shot("settings",".app-window--active",18);
 assert.deepEqual(errors,[]);
 console.log("PASS",theme);
 await page.close();
}
(async()=>{
 const engine=process.argv[4]==="webkit"?webkit:chromium;
 const browser=await engine.launch({args:["--mute-audio"]});
 try{for(const theme of ["dark","light"])await capture(browser,theme);}
 finally{await browser.close()}
})();
