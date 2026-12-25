/* Fabrique public/hors-ligne : le Carnet en version « sans internet » (ouvrable par double-clic, sans modules).
   Usage : node scripts/build-offline.mjs <dossier atelier-choregraphie> [chemin d'esbuild] */
import {mkdir,readFile,rm,writeFile,copyFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
const [atelier,tool]=process.argv.slice(2);
const {build}=await import(tool?pathToFileURL(tool).href:'esbuild');
const out='public/hors-ligne/';
await rm(out,{recursive:true,force:true});
await mkdir(out+'atelier/modeles',{recursive:true});
await build({entryPoints:['public/app.js'],bundle:true,format:'iife',minify:true,outfile:out+'app.js',charset:'utf8',
  define:{'import.meta.url':'document.baseURI'},logLevel:'error',
  plugins:[{name:'versions',setup(b){b.onResolve({filter:/^\.\/.*\?v=/},a=>({path:new URL(a.path.split('?')[0],pathToFileURL(a.resolveDir+'/')).pathname}));}}]});
const replaced=(text,from,to)=>{if(!text.includes(from))throw new Error('Introuvable : '+from);return text.replace(from,to);};
let page=await readFile('public/index.html','utf8');
page=page.replace(/<link rel="preload"[^>]*>\n/g,'').replace(/styles\.css\?v=\w+/,'styles.css');
page=replaced(page,'<script src="config.js"></script>','<script src="cours.js"></script>');
page=page.replace(/<script type="module" src="app\.js[^"]*"><\/script>/,'<script defer src="app.js"></script>');
await writeFile(out+'page.html',page);
for(const name of ['danse.html','editeur-choregraphie.html'])
  await writeFile(out+'atelier/'+name,(await readFile(atelier+'/'+name,'utf8')).replace(/<link[^>]*fonts\.(?:googleapis|gstatic)\.com[^>]*>\n?/g,''));
let editor=await readFile(out+'atelier/editeur-choregraphie.html','utf8');
editor=replaced(editor,"await fetch('modeles/' + modele[1] + '.json')",
  "await new Promise((ok, ko) => { const s = document.createElement('script'); s.src = 'modeles/' + modele[1] + '.js'; s.onload = () => ok({ ok: true, json: async () => window.CHE_MODELE }); s.onerror = ko; document.head.append(s); })");
await writeFile(out+'atelier/editeur-choregraphie.html',editor);
const scripts=['langue.js','atelier-langues.js','nuage.js'],models=['contredanse-les-sauvages','bourree-du-berry'];
for(const name of scripts)await copyFile(atelier+'/'+name,out+'atelier/'+name);
for(const name of models)await writeFile(out+'atelier/modeles/'+name+'.js','window.CHE_MODELE='+(await readFile(atelier+'/modeles/'+name+'.json','utf8'))+';');
/* [fichier du site, nom dans le dossier] */
const own=['leaflet.css','leaflet.js','styles.css','inter.woff2','cormorant.woff2','cormorant-italic.woff2','accueil/danse.webp',
  'arbeau/arbeau-official-caracteres-anciens.pdf','arbeau/arbeau-official-francais.pdf',
  'rameau/sauvages-caracteres-anciens.pdf','rameau/sauvages-francais.pdf','laban/branles-renaissance-appuis-laban.pdf'];
await writeFile(out+'liste.json',JSON.stringify([
  ['hors-ligne/page.html','Abrir la clase.html'],['hors-ligne/app.js','app.js'],...own.map(name=>[name,name]),
  ...['danse.html','editeur-choregraphie.html',...scripts,...models.map(name=>'modeles/'+name+'.js')].map(name=>['hors-ligne/atelier/'+name,'atelier/'+name])]));
