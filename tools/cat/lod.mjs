// A lighter set of triangles over the same points, for the cat seen from behind at a run. Writes public/cats/{name}-lod.bin
import fs from 'node:fs'; import { MeshoptSimplifier as M } from 'three/addons/libs/meshopt_simplifier.module.js'; await M.ready;
for (const n of process.argv.slice(2).length ? process.argv.slice(2) : ['bowser', 'reggie', 'freya']) {
  const d = new URL(`../../public/cats/${n}`, import.meta.url).pathname, b = fs.readFileSync(d + '.pack'), l = b.readUInt32LE(0), h = JSON.parse(b.subarray(4, 4 + l)), o = 4 + l, get = (k, T) => new T(b.buffer.slice(b.byteOffset + o + h[k][1], b.byteOffset + o + h[k][1] + h[k][2] * T.BYTES_PER_ELEMENT));
  const p = Float32Array.from(get('pos', Int16Array), (v) => v / 60000), fur = get('fur', Int8Array), si = get('si', Uint8Array), idx = Uint32Array.from(get('idx', Uint16Array)), at = new Float32Array((p.length / 3) * 1); for (let i = 0; i < at.length; i++) at[i] = fur[i * 4 + 3] / 127;
  const [r, e] = M.simplifyWithAttributes(idx, p, 3, at, 1, [0.4], null, 8000 * 3, 0.02, []); fs.writeFileSync(d + '-lod.bin', Buffer.from(Uint16Array.from(r).buffer)); console.log(n, idx.length / 3, 'to', r.length / 3, 'error', e.toFixed(4));
}
