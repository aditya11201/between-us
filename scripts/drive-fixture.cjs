module.exports=async page=>{
  const files=Array.from({length:36},(_,i)=>({
    id:'qa-'+i,name:String(i%28+1).padStart(2,'0')+'-'+(i<28?'05':'06')+'-26.'+(i===35?'png':'webp'),
    mimeType:i===35?'image/png':'image/webp'
  }))
  await page.route('https://www.googleapis.com/drive/v3/files?*',route=>route.fulfill({
    headers:{'Access-Control-Allow-Origin':'*'},
    json:{files:route.request().url().includes('favorites.json')?[]:files}
  }))
  await page.route('https://lh3.googleusercontent.com/d/qa-*',route=>route.fulfill({
    contentType:'image/svg+xml',
    body:'<svg xmlns="http://www.w3.org/2000/svg" width="1300" height="900"><rect width="100%" height="100%" fill="#36a"/></svg>'
  }))
}
