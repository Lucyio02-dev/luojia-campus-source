"""Author the Luoying Lake assets and pack Blender meshes for the campus renderer.

Run scripts/luoying-export.mjs first. Coordinates in this file are east, up,
south in metres, relative to the waterline. Blender stores east, north, up.
"""
import bpy
import numpy as np
import gzip
import json
import math
import random
import struct
import sys
from math import cos, sin, pi, tau, sqrt
from pathlib import Path
from mathutils import Vector as V

ROOT = Path(__file__).resolve().parents[1]
args = sys.argv[sys.argv.index('--') + 1:]
source = json.loads(Path(args[0]).read_text())
rng = random.Random(121504)
u, pick = rng.uniform, rng.choice
origin = V((445, source['level'], -545))
deck = source['deck'] - origin.y
up = V((0, 1, 0))
shore = [V((x - origin.x, 0, z - origin.z)) for x, z in source['shore']]
count = len(shore)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'
scene.world = bpy.data.worlds.new('Daylight')
scene.world.color = (.33, .42, .51)
scene['campus_origin'] = list(origin)
scene['bank_elevation'] = source['deck']
scene['water_elevation'] = source['level']
materials, palette, batches = {}, [], []


def local(v):
    return (v.x, -v.z, v.y)


def colour(code):
    if code not in materials:
        mat = bpy.data.materials.new(code)
        rgb = tuple(((v / 255 + .055) / 1.055) ** 2.4 for v in bytes.fromhex(code))
        mat.diffuse_color = (*rgb, 1)
        mat.roughness = .78
        materials[code] = mat
        palette.append(code)
    return materials[code]


def radial(a):
    return V((cos(a), 0, sin(a)))


class Batch:
    def __init__(self, key):
        self.key, self.verts, self.faces, self.swatches = key, [], [], []

    def face(self, code, *points):
        i = len(self.verts)
        self.verts.extend(local(p) for p in points)
        self.faces.append(list(range(i, i + len(points))))
        self.swatches.append(code)

    def box(self, code, center, axis, width, depth, height, taper=1):
        a, b = axis * (width / 2), axis.cross(up) * (depth / 2)
        h = up * (height / 2)
        corners = [a + b, a - b, -a - b, b - a]
        low = [center - h + d for d in corners]
        high = [center + h + d * taper for d in corners]
        self.face(code, *high)
        self.face(code, *reversed(low))
        for k in range(4):
            self.face(code, low[k - 1], low[k], high[k], high[k - 1])

    def stem(self, code, a, b, r, tip, sides=5):
        axis = (b - a).normalized()
        q = axis.orthogonal().normalized()
        t = axis.cross(q)
        offsets = [q * cos(tau * i / sides) + t * sin(tau * i / sides) for i in range(sides)]
        for i, d in enumerate(offsets):
            e = offsets[i - 1]
            self.face(code, a + e * r, a + d * r, b + d * tip, b + e * tip)

    def finish(self, instances=None, preview=False):
        mesh = bpy.data.meshes.new(self.key)
        mesh.from_pydata(self.verts, [], self.faces)
        slots = list(dict.fromkeys(self.swatches))
        for code in slots:
            mesh.materials.append(colour(code))
        for poly, code in zip(mesh.polygons, self.swatches):
            poly.material_index = slots.index(code)
        mesh.update()
        group = bpy.data.collections.new(self.key)
        scene.collection.children.link(group)
        for pos, angle, scale, _ in instances or [(V(), 0, 1, 1)]:
            obj = bpy.data.objects.new(self.key, mesh)
            group.objects.link(obj)
            obj.location = local(pos)
            obj.rotation_euler.z = angle
            obj.scale = (scale,) * 3
        if preview:
            group.hide_render = True
        else:
            batches.append((self.key, mesh, instances or []))


# The vertical ashlar face, continuous coping and wet bands follow each survey
# turn. Mitres meet even at the two very short edges at the north return.
directions = [(shore[(i + 1) % count] - p).normalized() for i, p in enumerate(shore)]
mitres = [(directions[i - 1] + d).cross(up) / (1 + directions[i - 1].dot(d))
          for i, d in enumerate(directions)]
wall, rail, lamps = Batch('revetment'), Batch('balustrade'), Batch('lanterns')
posts, run = [], 0
for i, a in enumerate(shore):
    j = (i + 1) % count
    b, d = shore[j], directions[i]
    length = (b - a).length
    posts.append((run, a, d, length))
    run += length
    def edge(f, h, offset):
        return a.lerp(b, f) + up * h + mitres[i].lerp(mitres[j], f) * offset
    wall.face('585448', edge(0, -.7, -.025), edge(1, -.7, -.025), edge(1, deck, -.025), edge(0, deck, -.025))
    for row, (low, high, codes) in enumerate([
        (-.68, .085, ['45483a', '535442', '585843']),
        (.085, .265, ['696750', '727258', '61624d']),
        (.265, .58, ['978d75', '8c8472', '928a79', 'a0967e']),
        (.58, .90, ['a19988', 'a89982', '978975', 'a89e8b']),
        (.90, deck - .14, ['a99f8c', 'b3a58d', '9b927d', 'a99a83'])]):
        n = max(1, round(length / u(.72, 1.13)))
        cuts = [0] + [(k + (.28 if row % 2 else -.15) + u(-.1, .1)) / n for k in range(1, n)] + [1]
        for left, right in zip(cuts, cuts[1:]):
            gap = min(.005 / length, .1 * (right - left))
            offset = -u(.044, .066)
            wall.face(pick(codes), edge(left + gap, low, offset), edge(right - gap, low, offset),
                      edge(right - gap, high - .012, offset), edge(left + gap, high - .012, offset))
    profile = [(-.045, deck - .17), (-.146, deck - .134), (-.146, deck - .016),
               (-.122, deck + .022), (.48, deck + .022), (.48, deck - .09)]
    for k, ((off, h), (o, y)) in enumerate(zip(profile, profile[1:])):
        wall.face(['797363', 'aca496', 'd9d2c2', 'c6bfad', '878477'][k], edge(0, h, off),
                  edge(1, h, off), edge(1, y, o), edge(0, y, o))


def point_at(s):
    dist = s % run
    for start, a, direction, length in reversed(posts):
        if dist >= start:
            return a + direction * (dist - start) + direction.cross(up) * .162 + up * deck


# Tall square stanchions with a stepped plinth, bevelled cap and pierced panels.
bays = 34 * 4
for i in range(bays):
    a, b = point_at(i * run / bays), point_at((i + 1) * run / bays)
    axis = (b - a).normalized()
    normal = axis.cross(up)
    width = (b - a).length
    stone = pick(['b9b4a7', 'b7b4aa', 'bebab0', 'c1bcaf'])
    for y, w, h, ratio, code in [(.095, .308, .15, 1, '938e80'), (.208, .30, .08, .76, stone),
                                 (.662, .222, .84, 1, stone), (1.066, .255, .068, 1, 'd0c9b9'),
                                 (1.133, .254, .078, .68, stone), (1.202, .172, .072, .53, 'd4cebd')]:
        rail.box(code, a + up * y, axis, w, w, h, ratio)
    for y, h, thick, code in [(.169, .122, .176, 'a39e92'), (.688, .241, .104, stone), (.865, .118, .168, 'c9c4b9')]:
        rail.box(code, (a + b) / 2 + up * y, axis, width - .15, thick, h)
    for f in [.235, .765]:
        rail.box(stone, a.lerp(b, f) + up * .393, axis, .1, .1, .397)
    for sign in [-1, 1]:
        rail.box('a19c90', (a + b) / 2 + up * .684 + normal * (.055 * sign), axis, width - .43, .017, .138)
        rail.box('c3bcae', (a + b) / 2 + up * .688 + normal * (.067 * sign), axis, width - .51, .014, .092)
    if i % 4 == 0:
        for y, w, h, ratio in [(1.249, .174, .068, .65), (1.48, .05, .435, 1), (1.714, .19, .053, 1), (1.95, .258, .074, .38)]:
            rail.box('3e4944', a + up * y, axis, w, w, h, ratio)
        lamps.box('f6e9bd', a + up * 1.827, axis, .143, .143, .178, 1.16)
wall.finish()
rail.finish()
lamps.finish()

# A real sloping bottom, using subdivided survey faces to retain every notch.
# These are artistic depths. No bathymetric observations are available.
segments = [(p, shore[(i + 1) % count] - p) for i, p in enumerate(shore)]


def distance(p):
    return min((p - a - d * min(1, max(0, (p - a).dot(d) / d.length_squared))).length for a, d in segments)


def inside(p):
    return sum((a.z > p.z) != (a.z + d.z > p.z) and p.x < a.x + d.x * (p.z - a.z) / d.z
               for a, d in segments) % 2


bed, surface = Batch('basin'), Batch('water reference')
vertices = [V((x - origin.x, 0, z - origin.z)) for x, z in source['vertices']]
heights = {}


def bottom(p):
    key = (round(p.x, 4), round(p.z, 4))
    if key not in heights:
        depth = .52 + 1.96 * (1 - math.exp(-distance(p) * .19)) + .075 * sin(p.x * 1.84) * sin(p.z)
        heights[key] = p - up * depth
    return heights[key]


def bottom_face(a, b, c, n=0):
    if n < 3 and max((a-b).length, (b-c).length, (a-c).length) > 3:
        d, e, f = (a+b)/2, (b+c)/2, (c+a)/2
        for face in [(a,d,f), (d,b,e), (f,e,c), (d,e,f)]:
            bottom_face(*face, n+1)
    else:
        pts = [bottom(p) for p in (a, b, c)]
        bed.face('4a4b30' if min(p.y for p in pts) < -1.25 else '79704e', *pts)


for indices in source['faces']:
    points = [vertices[k] for k in indices]
    surface.face('517866', *points)
    bottom_face(*points)
surface.finish(preview=True)
bed.finish()

# Use uneven clumps with distinct leaves, not a flat cut-out on the water.
# Gaps separate the larger western beds from the eastern bed by the courts.
clumps = [[], [], []]
flowers, submerged, swimmers = [], [], []
centres = []
for x, z, rx, rz, bearing, density in [
    (422, -545, 17, 9.5, .26, .77), (436, -536, 16, 10.8, .45, .72),
    (449, -525, 13, 8, .46, .74), (455, -543, 8.3, 14.7, -.33, .71),
    (473, -561, 13, 10.4, .88, .84), (480, -548, 8.2, 7.5, .83, .77),
    (436, -560, 7.5, 3.3, -.28, .51), (415, -557, 5, 3, -.3, .54),
    (464, -516, 6, 3, -.68, .36), (406, -549, 5, 5, -.41, .54),
    (418, -535.2, 9.2, 3.4, .55, .69), (447.2, -514.7, 7.8, 3.4, .55, .72),
    (430, -530, 6, 4.6, .45, .76), (459,-514.6, 3.2, 3.5, .52, .58),
    (446, -546, 6, 9, -.6, .54), (468.1,-570.8,4,5,-.2,.42),
]:
    for _ in range(round(rx * rz * 2.65)):
        a, b = u(-1.23, 1.23), u(-1.23, 1.23)
        p = V((x - origin.x, 0, z - origin.z)) + radial(bearing) * (a * rx) + radial(bearing + pi/2) * (b * rz)
        wave = .13 * sin(.85 * p.x) * cos(.63 * p.z) + .07 * sin(.54 * p.z + .24 * p.x)
        if a*a + b*b + wave > u(.54, 1.37) or rng.random() > density or not inside(p):
            continue
        scale = u(.69, 1.28)
        if distance(p) < scale * 1.44 or any((q - p).length_squared < (.739 * (scale + s)) ** 2 for q, s in centres):
            continue
        centres.append((p, scale))
        clumps[rng.randrange(3)].append((p, u(0, tau), scale, u(.65, 1.15)))
        if rng.random() < .54:
            flowers.append((p + up * .038 + radial(u(0, tau)) * .26, u(0, tau), u(.65, 1.26), u(.8, 1.15)))
        submerged.append((p - up * .05, u(0, tau), .95, u(.76, 1.18)))

for group, placements in enumerate(clumps):
    plant = Batch(f'leaves-{group}')
    tones = [['658042', '819942', '557837', '7e8d47', '8ba151', '476538'],
             ['738934', '748e47', '496433', '8f9c55', '617a38', '8c7338'],
             ['395931', '5f7a35', '789245', '677946', '6d894a', '929b51']][group]
    for k in range([18, 23, 14][group]):
        angle = 2.4*k + u(-.23, .23)
        r = .254 * sqrt(k) * u(.88, 1.08)
        p = radial(angle) * r + up * u(.012, .041)
        size, yaw = u(.143, .263), angle + u(2.28, 3.8)
        col, tilt = pick(tones), u(.004, .022)
        vertices = []
        folds = 19
        notch = u(.095, .225)
        for i in range(folds+1):
            theta = notch + i * (tau - 2*notch) / folds
            offset = radial(theta + yaw) * (size * (1 - .117 * cos(theta)) * u(.965, 1.018))
            vertices.append(p + offset + up * (.013 + tilt * sin(theta) + .004*sin(theta*3)))
        for i in range(folds):
            plant.face(col, p, vertices[i+1], vertices[i])
    plant.finish(placements)

lily = Batch('lilies')
for row, petals in enumerate([11, 8, 7]):
    for k in range(petals):
        d = radial(k * tau / petals + row * .53)
        edge = d.cross(up) * (.022 - .003 * row)
        tip = d * (.103 - .024 * row) + up * u(.039 + .024*row, .064 + .025*row)
        middle = tip * .58 - up * .008
        lily.face(['dc928f', 'ffd6c7', 'ffefdc'][row], V(), middle + edge, tip, middle - edge)
lily.stem('e3ac3a', V(), up * .075, .027, .017, 7)
lily.finish(flowers)

roots = Batch('submerged stems')
for i in range(9):
    p = radial(i * 2.4) * u(.08, .94)
    roots.stem(pick(['58612d', '555d2b', '41512b']), p - up * 2.7, p + up * .063, .013, .006, 3)
roots.finish(submerged)

# Near-shore ballast and strands of submerged vegetation follow the bottom.
rocks = Batch('shallows')
for i in range(1250):
    p = point_at(u(0, run))
    p.y = 0
    p += radial(u(0, tau)) * u(.43, 3.35)
    if not inside(p):
        continue
    base = bottom(p)
    r = u(.05, .24)
    rocks.box(pick(['6b674f','746442','878357','4d5739']), base + up * .01, radial(u(0, tau)), r*1.45, r, r, .58)
    if i % 3 == 0:
        for _ in range(7):
            d = radial(u(0, tau))
            tip = base + d * u(.09,.3) + up * u(.2, .62)
            mid = base.lerp(tip, .42) + up * .06
            w = d.cross(up) * .024
            rocks.face(pick(['52612e','5b7335','3d5326']), base, mid + w, tip, mid - w)
rocks.finish()

# Fish are local, fictional wildlife. Animate within surveyed safe pockets.
for x, z in [(428,-528), (449,-515), (458,-510), (475,-524), (397.9,-549), (451,-570), (485,-545), (414,-537)]:
    for i in range(8):
        p = V((x-origin.x + u(-1.8,1.8), -u(.115,.372), z-origin.z + u(-1.8,1.8)))
        if inside(p) and distance(p) > 1.65:
            swimmers.append((p, u(0,tau), u(.65,1.32), u(.6,1.17)))
fish = Batch('fish')
sections = [(-.155,.009),(-.115,.014),(-.06,.034),(.022,.046),(.072,.044),(.127,.033),(.168,.014),(.174,.005)]
for (x,r),(xx,rr) in zip(sections,sections[1:]):
    for i in range(10):
        def point(t, radius, k):
            return V((t, radius*1.14*cos(k*tau/10), radius*.88*sin(k*tau/10)))
        code = 'da8137' if i in [0,9] else 'c15b27' if i in [1,8] else 'e9b67a'
        if x == -.06 and i in [0,1,8,9] or x == .072 and i in [0,1,9]:
            code = 'f1c8a3'
        fish.face(code, point(x,r,i),point(x,r,i+1),point(xx,rr,i+1),point(xx,rr,i))
for sign in [-1, 1]:
    fish.face('b4622d',V((-.138,0,0)),V((-.225,sign*.062,sign*.028)),V((-.201,0,0)))
    fish.face('dba367',V((.076,0,.024*sign)),V((-.013,-.009,sign*.078)),V((.019,0,.032*sign)))
    eye = V((.129,.016,.024*sign))
    fish.box('221c18',eye,radial(0),.013,.012,.008,.65)
fish.face('cc7925',V((-.096,.02,0)),V((-.026,.075,0)),V((.058,.04,0)))
fish.finish(swimmers)

# Weeping willows along the banks. Long drooping sprays are joined to the
# tips of secondary branches and get a small wind displacement in the viewer.
trunk, canopy = Batch('willow trunks'), Batch('willow foliage')
base = V((0,-.46,0))
crotch = V((.21,2.58,.22))
trunk.stem('50432d', base, crotch, .332, .213, 9)
for i in range(10):
    d = radial(i * 2.4)
    j = crotch + d * u(.53,1.41) + up * u(1.22,2.68)
    a = j + d * u(.6,1.57) + up * u(.96,2.28)
    trunk.stem('594832', crotch - up*.24, j, .135, .091)
    trunk.stem('605338', j, a, .097, .052)
    for k in range(7):
        b = a + radial(i*2.4 + u(-1.64,1.64))*u(.51,2.08) + up * u(-.77,1.43)
        trunk.stem('6a633d', a, b, .046, .016, 3)
        for l in range(6):
            angle = u(0,tau)
            axis = radial(angle)
            fall = u(.94, min(b.y-2.67,5.8))
            offset = u(.32,1.14)
            col = pick(['677b31','819743','55712c','789039','8f9d3c','53732f','8fa649'])
            points = [b + axis*(offset*(1-math.exp(-6*t))) + up*(.23*sin(t*pi) - t*t*fall)
                      for t in [0,.26,.56,.81,1]]
            for m, (p, q) in enumerate(zip(points,points[1:])):
                w = axis.cross(up) * (.265 + .046*sin(k))
                w2 = w * (.32 if m==3 else 1)
                canopy.face(col,p-w,p+w,q+w2,q-w2)
trees = [(V((x,y,z))-origin, u(0,tau), u(.86,1.28), u(.79,1.13)) for x,z,y in source['trees']]
# Raised stone edging around the willow roots in paved areas.
for i in range(12):
    a = i*tau/12
    for ra, rb, h, code in [(.31,.77,.041,'594e37'),(.77,.86,.08,'938976')]:
        d, e = radial(a), radial(a+tau/12)
        trunk.face(code, d*ra+up*h, e*ra+up*h, e*rb+up*h, d*rb+up*h)
        trunk.face(code, d*rb+up*h, e*rb+up*h, e*rb-up*.1, d*rb-up*.1)
trunk.finish(trees)
canopy.finish(trees)

# Bake individual leaf silhouettes in Blender. One RGBA sprig is shared by
# all hanging branches, with continuous UVs from each branch to its tip.
width, height = 192, 768
sprig = np.zeros((height,width,2), dtype=np.uint8)
sprig[:,:,0] = 203
for strand in range(7):
    start = u(.16,.84) * width
    phase, lean = u(0,tau), u(-.07,.07)
    for i in range(93):
        y = i * 8 + u(-3,3)
        x = start + 9*sin(y*.013 + phase) + lean*(y-368)
        base = int(u(112,238))
        sign = 1 if i%2 else -1
        dx, dy = u(9,37)*sign, u(-52,-22)
        h = height - y
        x0, x1 = max(0,int(x-45)), min(width,int(x+45))
        y0, y1 = max(0,int(h-55)), min(height,int(h+1))
        yy, xx = np.mgrid[y0:y1,x0:x1]
        f = ((xx-x)*dx+(yy-h)*dy)/(dx*dx+dy*dy)
        cross = ((xx-x)*dy-(yy-h)*dx)/math.hypot(dx,dy)
        mask = (np.abs(cross - 3.8*np.sin(f*pi)) < u(2.9,5.1)*np.sin(pi*np.clip(f,0,1)))
        pixels = sprig[y0:y1,x0:x1]
        pixels[mask,0] = np.clip(base + cross[mask]*4,80,255)
        pixels[mask,1] = 255
image = bpy.data.images.new('Willow leaflets', width=width, height=height, alpha=True)
image.pixels.foreach_set((sprig[:,:,[0,0,0,1]].astype(np.float32)/255).ravel())
image.pack()
foliage = bpy.data.meshes['willow foliage']
uv = foliage.uv_layers.new(name='Leaflets')
for face in foliage.polygons:
    row = face.index % 4
    for k, loop in enumerate(face.loop_indices):
        uv.data[loop].uv = (int(k in (1,2)),1-(row+int(k>=2))*.25)
for mat in foliage.materials:
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    tex = nodes.new('ShaderNodeTexImage')
    tex.image = image
    bsdf = nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value = mat.diffuse_color
    mat.node_tree.links.new(tex.outputs['Alpha'],bsdf.inputs['Alpha'])

# Quantise the actual Blender loop triangles and shared instances. Individual
# vertices use millimetres vertically and two millimetres in plan. Colours are
# palette indices; instanced meshes and all face batches remain editable.
metadata, payload = [], bytearray()
for key, mesh, placements in batches:
    mesh.calc_loop_triangles()
    lut, triangles = {}, bytearray()
    for face in mesh.loop_triangles:
        ids = []
        for v in face.vertices:
            co = mesh.vertices[v].co
            packed = (round(co.x*500), round(co.z*1000), round(-co.y*500))
            ids.append(lut.setdefault(packed, len(lut)))
        if len(set(ids)) == 3:
            triangles += struct.pack('<HHHB', *ids, palette.index(mesh.materials[face.material_index].name))
    for xyz in lut:
        payload += struct.pack('<hhh', *xyz)
    payload += triangles
    for p, angle, scale, tint in placements:
        payload += struct.pack('<hhhHHB', round(p.x*500), round(p.y*1000), round(p.z*500),
                               round(angle / tau * 65535), round(scale*10000), round(tint*200))
    if key.startswith('leaves-'):
        assert len(mesh.loop_triangles)*7 == len(triangles)
        # Fan centre, then the two rim points in the local polar UV frame.
        for face in mesh.loop_triangles:
            k = face.polygon_index % folds
            for i in [-1, k+1, k]:
                theta = .15 + (tau-.3) * i / folds
                payload += bytes([128,128]) if i < 0 else bytes([round(128 + 126*cos(theta)), round(128 + 126*sin(theta))])
    if key == 'willow foliage':
        assert len(mesh.loop_triangles)*7 == len(triangles)
        for face in mesh.loop_triangles:
            for loop in face.loops:
                payload += bytes(round(v*255) for v in uv.data[loop].uv)
        payload += sprig.tobytes()
    metadata.append(dict(name=key, verts=len(lut), faces=len(triangles)//7, instances=len(placements)))
    print(metadata[-1])
header = json.dumps(dict(version=2, sprig=[width,height], origin=[445,source['level'],-545], palette=palette, batches=metadata),
                    separators=(',', ':')).encode('ascii')
output = ROOT / 'public/survey/luoying.bin'
output.write_bytes(gzip.compress(struct.pack('<I', len(header)) + header + payload, compresslevel=9, mtime=0))
scene['shore_length'] = run
scene['shore_count'] = count
scene['lily_clumps'] = len(centres)
scene['generator'] = 'tools/luoying.py'
# Frame the lake on opening the source, with a separate editable reference sheet.
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type == 'VIEW_3D':
            space = area.spaces.active
            space.region_3d.view_location = (0,0,0)
            space.region_3d.view_distance = 116
            space.region_3d.view_rotation = V((-1,-.24,-.96)).to_track_quat('-Z','Y')
            space.shading.color_type = 'MATERIAL'
            space.overlay.show_overlays = False
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT / 'authoring/luoying.blend'), compress=True)
print('Packed bytes:',output.stat().st_size, 'Shore:', run, 'Clumps:', len(centres))
