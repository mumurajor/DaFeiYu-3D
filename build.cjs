const { buildSync }=require('esbuild');
const fs=require('node:fs');
const template=fs.readFileSync('template.html','utf8');
for(const [file,strength] of [['index.html',1],['face-0.html',0]]){
  const js=buildSync({
    entryPoints:['viewer.js'],minify:true,bundle:true,format:'iife',target:'es2020',
    define:{FACE_STRENGTH:String(strength)},legalComments:'inline',write:false
  }).outputFiles[0].text;
  fs.writeFileSync(file,template.replace('/*script*/',()=>js.replaceAll('</script','<\\/script')));
}
