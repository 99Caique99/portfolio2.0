# Rasteriza o GeoJSON da terra numa máscara equirretangular 2048x1024 (1 bit) -> assets/terra-mascara.png
# uso: python3 tools/mascara-terra.py /tmp/terra.json assets/terra-mascara.png
import json, sys
from PIL import Image, ImageDraw
W, H = 2048, 1024
src, out = sys.argv[1], sys.argv[2]
g = json.load(open(src))
im = Image.new('L', (W, H), 0)
d = ImageDraw.Draw(im)
def px(c):
    return ((c[0] + 180) / 360 * W, (90 - c[1]) / 180 * H)
geoms = g['geometry'] if g.get('type') == 'Feature' else None
feats = g['features'] if g.get('type') == 'FeatureCollection' else [g]
for f in feats:
    geo = f['geometry']
    polys = geo['coordinates'] if geo['type'] == 'MultiPolygon' else [geo['coordinates']]
    for poly in polys:
        for k, ring in enumerate(poly):
            # anéis que cruzam o antimeridiano: desenrola a longitude e desenha 3 cópias (-360, 0, +360)
            un = [list(ring[0])]
            for c in ring[1:]:
                lon = c[0]
                while lon - un[-1][0] > 180: lon -= 360
                while lon - un[-1][0] < -180: lon += 360
                un.append([lon, c[1]])
            # anel polar (Antártida): fecha pelo polo
            if abs(un[-1][0] - un[0][0]) > 180:
                lat = -90 if sum(c[1] for c in un) < 0 else 90
                un += [[un[-1][0], lat], [un[0][0], lat]]
            for off in (-360, 0, 360):
                pts = [px((c[0] + off, c[1])) for c in un]
                d.polygon(pts, fill=255 if k == 0 else 0)
im = im.convert('1')
im.save(out, optimize=True)
print(out, im.size)
