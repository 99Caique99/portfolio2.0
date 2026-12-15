// Gera o GeoJSON da terra (Natural Earth 1:50m, domínio público, via world-atlas)
// para rasterizar a máscara equirretangular do globo: node tools/mascara-terra.mjs > /tmp/terra.json
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { feature } from 'topojson-client';
const require = createRequire(import.meta.url);
const topo = JSON.parse(readFileSync(require.resolve('world-atlas/land-50m.json'), 'utf8'));
process.stdout.write(JSON.stringify(feature(topo, topo.objects.land)));
