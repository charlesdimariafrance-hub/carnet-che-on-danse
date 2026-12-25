/* Fabrique public/hors-ligne/clase.html : le Carnet « sans internet » en un seul fichier, ouvrable par double-clic.
   La page du professeur y ajoute son cours et ses musiques à la place de <!--COURS-->.
   Usage : node scripts/build-offline.mjs <dossier atelier-choregraphie> [chemin d'esbuild] */
import {mkdir,readFile,rm,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
const [atelier,tool]=process.argv.slice(2);
const {build}=await import(tool?pathToFileURL(tool).href:'esbuild');
const out='public/hors-ligne/';
await rm(out,{recursive:true,force:true});
await mkdir(out,{recursive:true});
const bundle=await build({entryPoints:['public/app.js'],bundle:true,format:'iife',minify:true,write:false,charset:'utf8',
  define:{'import.meta.url':'document.baseURI'},logLevel:'error',
  plugins:[{name:'versions',setup(b){b.onResolve({filter:/^\.\/.*\?v=/},a=>({path:new URL(a.path.split('?')[0],pathToFileURL(a.resolveDir+'/')).pathname}));}}]});
const replaced=(text,from,to)=>{if(!text.includes(from))throw new Error('Introuvable : '+from);return text.replace(from,()=>to);};
const read=name=>readFile(name,'utf8');
const base64=async name=>(await readFile(name)).toString('base64');
const inline=code=>'<script>'+code.replace(/<(?=\/script|script|!--)/gi,'\\x3c')+'</script>';
const store=(id,text)=>'<script type="text/plain" id="che-'+id+'">'+text+'</script>\n';
const photo='data:image/webp;base64,'+await base64('public/accueil/danse.webp');
let css=await read('public/leaflet.css')+await read('public/styles.css');
for(const font of ['inter','cormorant','cormorant-italic'])
  css=replaced(css,'url("'+font+'.woff2")','url("data:font/woff2;base64,'+await base64('public/'+font+'.woff2')+'")');
/* Le plateau de l'Atelier, avec ses scripts ; la danse à montrer est posée par kinetic.js à la place de <!--DANSE-->. */
let editor=(await read(atelier+'/editeur-choregraphie.html')).replace(/<link[^>]*fonts\.(?:googleapis|gstatic)\.com[^>]*>\n?/g,'');
editor=replaced(editor,"new URLSearchParams(location.search).get('lecteur')",'window.CHE_LECTEUR');
editor=replaced(editor,"await fetch('modeles/' + modele[1] + '.json')",'{ ok: true, json: async () => window.CHE_MODELE }');
for(const name of ['langue.js','atelier-langues.js','nuage.js'])
  editor=replaced(editor,'<script src="'+name+'"></script>',(name==='langue.js'?'<!--DANSE-->':'')+inline(await read(atelier+'/'+name)));
const stores=[store('atelier',Buffer.from(editor).toString('base64'))];
for(const name of ['contredanse-les-sauvages','bourree-du-berry'])stores.push(store('m:'+name,await base64(atelier+'/modeles/'+name+'.json')));
for(const name of ['arbeau/arbeau-official-caracteres-anciens.pdf','arbeau/arbeau-official-francais.pdf',
  'rameau/sauvages-caracteres-anciens.pdf','rameau/sauvages-francais.pdf','laban/branles-renaissance-appuis-laban.pdf'])
  stores.push(store(name,await base64('public/'+name)));
let page=(await read('public/index.html')).replace(/<link rel="preload"[^>]*>\n/g,'').replace('<link rel="stylesheet" href="leaflet.css">\n','')
  .replace(/<script type="module" src="app\.js[^"]*"><\/script>\n/,'').replace(/<link rel="stylesheet" href="styles\.css[^"]*">/,()=>'<style>'+css+'</style>');
page=replaced(page,'<script src="config.js"></script>\n','');
page=replaced(page,'<script src="leaflet.js"></script>',inline(await read('public/leaflet.js')));
page=replaced(page,'</body>',stores.join('')+'<!--COURS-->\n'+inline(bundle.outputFiles[0].text)+'\n</body>');
await writeFile(out+'clase.html',page.replaceAll('accueil/danse.webp',()=>photo));
