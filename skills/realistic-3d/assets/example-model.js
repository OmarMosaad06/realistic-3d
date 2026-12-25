// Example model.js: a travel mug. Units: centimetres. Shows profile, wall thickness, seam, second material and print.
import * as THREE from 'three';
import { turned, box, sweep, decal, soft } from './kit/shapes.js';
import * as M from './kit/materials.js';

// Assembly: foot plugs into the body with a narrow neck (the dark gap is the seam); collar has a tongue inside the body's rim;
// lid drops into the collar; tab is moulded on the lid; both strap ends go into the body.
export function build() {
  const g = new THREE.Group();
  const enamel = M.glazed('#23564f', { tile: 9 }), steel = M.brushed('#c9cdd0', { tile: 6, grain: 'y' }), silicone = M.rubber('#22262a', { tile: 4 });
  turned(g, silicone, [[0, 0], [3.3, 0], [3.35, .9], [3, .92], [3, 1.1], [0, 1.1]], { r: .1 });          // foot and its neck
  turned(g, enamel, [[0, 1], [3.45, 1, .3], [3.95, 13.2, .12], [3.7, 13.2, .12], [3.2, 1.3], [0, 1.3]], { r: .1, seg: 96 });  // body with a wall; .1 gap above the foot is the seam
  turned(g, steel, [[3.76, 13.05], [3.9, 13.05], [3.9, 13.28], [4.02, 13.28], [4.05, 14], [3.72, 14], [3.76, 13.05]], { r: .05, seg: 96 });  // steel collar
  turned(g, silicone, [[0, 13.9], [4.12, 13.9, .2], [3.85, 15.4, .5], [0, 15.6]], { r: .2, seg: 96 });        // lid
  box(g, silicone, 1.5, .55, 2.6, 0, 15.3, .9, .22);                                                          // sip tab
  sweep(g, M.leather('#8a5230', { tile: 2.5 }), [[3.9, 12.4, 0], [4.6, 13.6, 0], [5.5, 12.4, 0], [4.8, 10.9, 0], [3.7, 10.4, 0]], .22, { flat: .35 });  // strap
  decal(g, 3.4, 1.4, (c, w, h) => { c.fillStyle = '#efe6d2'; c.font = `600 ${h * .5}px Georgia, serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('Fieldnote', w / 2, h / 2); }, { y: 7.5, bend: 3.74 });
  return g;
}
