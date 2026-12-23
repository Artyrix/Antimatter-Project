// Compresse les modèles du jeu : géométrie quantifiée + meshopt, matériaux réduits à leur nom (le jeu a ses textures communes).
// (dedup ne touche pas aux matériaux : une fois les textures retirées, ils ne diffèrent que par leur nom et seraient fusionnés.)
import { NodeIO } from '@gltf-transform/core'; import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { weld, dedup, prune, reorder, quantize } from '@gltf-transform/functions'; import { MeshoptEncoder } from 'meshoptimizer'; import fs from 'fs'; import { Logger } from '@gltf-transform/core';
const [src, dst] = process.argv.slice(2); await MeshoptEncoder.ready; let T = 0;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
const TEX = new Set(['hull', 'dark', 'gold', 'solar', 'solarb', 'radiator', 'metal', 'copper', 'hazard', 'earth', 'rock', 'ice', 'iron', 'pad', 'white']);
for (const f of fs.readdirSync(src).filter((x) => x.endsWith('.gltf'))) {
  const d = await io.read(`${src}/${f}`);
  for (const m of d.getRoot().listMaterials()) { m.setBaseColorTexture(null).setNormalTexture(null).setMetallicRoughnessTexture(null).setOcclusionTexture(null).setEmissiveTexture(null); if (!TEX.has(m.getName())) for (const me of d.getRoot().listMeshes()) for (const p of me.listPrimitives()) if (p.getMaterial() === m) { p.setAttribute('TEXCOORD_0', null); if (m.getName().startsWith('l_')) p.setAttribute('COLOR_0', null); } }
  // Chaque maillage passe dans un noeud enfant : le pivot du noeud nommé reste celui d'origine après quantification.
  for (const n of d.getRoot().listNodes()) { const m = n.getMesh(); if (m) { n.setMesh(null); n.addChild(d.createNode('').setMesh(m)); } }
  d.setLogger(new Logger(Logger.Verbosity.ERROR)); await d.transform(prune({ keepAttributes: true, keepLeaves: true }), dedup({ propertyTypes: ['Accessor', 'Mesh'] }), weld(), reorder({ encoder: MeshoptEncoder }), quantize({ quantizePosition: 14, quantizeNormal: 8, quantizeTexcoord: 12, quantizeColor: 8 }));
  d.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
  const o = `${dst}/${f.replace('.gltf', '.glb')}`; await io.write(o, d); const s = fs.statSync(o).size; T += s; console.log(f, (s / 1024).toFixed(0), 'Ko');
}
console.log('total', (T / 1048576).toFixed(1), 'Mo');
