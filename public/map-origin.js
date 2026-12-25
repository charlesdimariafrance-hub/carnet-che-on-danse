import { t } from './i18n.js?v=rythme';
// Points représentatifs des régions métropolitaines, calculés à l’intérieur
// des contours IGN Admin Express simplifiés :
// https://github.com/gregoiredavid/france-geojson/blob/master/regions-version-simplifiee.geojson
// Le Berry est repéré à Bourges, et la vallée d’Ossau à Laruns.
const regionPoints = [
  ["Île-de-France", [48.675, 2.5311]],
  ["Centre-Val de Loire", [47.6428, 1.7165]],
  ["Bourgogne-Franche-Comté", [47.2737, 4.9537]],
  ["Normandie", [49.1222, 0.0226]],
  ["Hauts-de-France", [49.9627, 2.8898]],
  ["Grand Est", [48.7996, 5.7575]],
  ["Pays de la Loire", [47.4186, -1.1442]],
  ["Bretagne", [48.1578, -2.6746]],
  ["Nouvelle-Aquitaine", [44.9775, 0.1068]],
  ["Occitanie", [43.689, 2.119]],
  ["Auvergne-Rhône-Alpes", [45.4491, 4.8041]],
  ["Provence-Alpes-Côte d'Azur", [44.0781, 6.2296]],
  ["Corse", [42.1762, 9.0711]],
  ["Berry", [47.078, 2.3983]],
  ["Vallée d'Ossau", [42.987644, -0.426274]]
];
const plain = value => String(value || '').normalize('NFD').replace(/\p{Diacritic}/gu,'')
  .toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const regions=new Map(regionPoints.map(([name,point])=>[plain(name),point]));
/* Communes déjà relevées : la carte les place même sans le service de géocodage. */
const towns=new Map([['paris',[48.8566,2.3522]],['chapelle des bois',[46.5992,6.1153]]]);
const cache=new Map([...towns].map(([name,latLng])=>[name,{latLng,regional:false}]));

export async function mapOrigin(value,signal) {
  const origin=value.trim().replace(/(?:,\s*|\s+)(?:France|Francia)\s*$/i,'').trim();
  const key=plain(origin);
  if(!key)return null;
  const regional=regions.get(key.replace(/^(?:region|province) (?:de |du |d )?/,''));
  if(regional)return {latLng:regional,regional:true};
  if(cache.has(key))return cache.get(key);
  const name=plain(origin.split(',')[0].replace(/\b\d{5}\b/g,'').trim());
  const postal=origin.match(/\b\d{5}\b/)?.[0];
  const endpoint=new URL('https://data.geopf.fr/geocodage/search');
  endpoint.searchParams.set('q',origin.replaceAll(',',' '));
  endpoint.searchParams.set('limit','8');
  const response=await fetch(endpoint.href,{signal});
  if(!response.ok)throw new Error(t('Géocodage indisponible.'));
  const payload=await response.json();
  const features=Array.isArray(payload.features)?payload.features:[];
  const match=features.find(feature=>{
    const p=feature.properties || {};
    return name && p.type==='municipality' &&
      (plain(p.name)===name || plain(p.label)===name || plain(p.city)===name) &&
      (!postal || !p.postcode || String(p.postcode).split(/[,;\s]+/).includes(postal));
  });
  const [longitude,latitude]=match?.geometry?.coordinates || [];
  if(!Number.isFinite(latitude)||!Number.isFinite(longitude)||Math.abs(latitude)>90||Math.abs(longitude)>180)return null;
  const result={latLng:[latitude,longitude],regional:false};
  cache.set(key,result);
  return result;
}
