# Lighter versions of the scanned furniture for the open world: fewer triangles, same shapes, texture places kept.
# /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P tools/world_furniture.py
import bpy, json, struct, os, numpy as np
HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); SRC = HERE + '/../cold-entry-test/public/data/'; OUT = HERE + '/public/data/'
KEEP = 'plaster tile_w tile_a tile_c terrazzo planks parquet laminate carpet ceiling brick_a brick_b brick_c stucco pavement asphalt roof linen plate paint smooth metal oak siding shingle zinc rust block dirt grass ply panel boards #sofa_a #sofa_c #armchair_a #coffee_a #dining_chair #dining_table #round_table #desk #sideboard #drawers #commode #cupboard #dresser #bookshelf #daybed #stove paper_a paper_b tile_b wool #frame_a #frame_b'.split()
J = json.load(open(SRC + 'props.json')); B = open(SRC + 'props.bin', 'rb').read(); name = {}
for k, v in J['layers'].items():
    if k[0] != '~': name[v] = k
WANT = dict(sofa_a=620, sofa_c=620, armchair_a=520, coffee_a=260, dining_chair=300, dining_table=300, round_table=340, desk=420, sideboard=460, drawers=520, commode=420, cupboard=420, dresser=2600, bookshelf=420, daybed=520, stove=600, counter=600, sink=640, fridge=420, washer=420, toilet=320, basin=300, bath=320, bed_double=700, bed_single=620, wardrobe=640, wardrobe_s=640, radiator=220, tv=120, lamp_table=200, lamp_floor=200, wallunit=400, frame_a=500, frame_b=900)
V = np.frombuffer(B, np.uint8, J['verts'] * 24).reshape(-1, 24); I = np.frombuffer(B, np.uint16, J['index'], J['verts'] * 24); out = bytearray(); idx = []; items = {}; nv = 0
for k, goal in WANT.items():
    v0, n, i0, ni = J['items'][k][:4]; v = V[v0:v0 + n]; f = I[i0:i0 + ni].reshape(-1, 3).astype(int); p = v[:, :6].copy().view(np.int16).astype(float) / 8000; uv = v[:, 12:16].copy().view(np.int16).astype(float) / 4096
    me = bpy.data.meshes.new(k); me.from_pydata(p.tolist(), [], f.tolist()); ul = me.uv_layers.new(name='u'); li = np.array([l.vertex_index for l in me.loops]); ul.data.foreach_set('uv', uv[li].ravel())
    for nm, c in (('mat', 16), ('tint', 20)):
        a = me.attributes.new(nm, 'FLOAT_COLOR', 'CORNER'); a.data.foreach_set('color', (v[li, c:c + 4] / 255.).ravel())
    ob = bpy.data.objects.new(k, me); bpy.context.collection.objects.link(ob); bpy.context.view_layer.objects.active = ob; ob.select_set(True)
    m = ob.modifiers.new('w', 'WELD'); m.merge_threshold = .0004
    if len(f) > goal: m = ob.modifiers.new('d', 'DECIMATE'); m.ratio = goal / len(f); m.use_collapse_triangulate = True
    m = ob.modifiers.new('t', 'TRIANGULATE'); dg = bpy.context.evaluated_depsgraph_get(); e = ob.evaluated_get(dg).to_mesh(); e.calc_loop_triangles()
    fl = [False] * len(e.polygons); e.polygons.foreach_set('use_smooth', [True] * len(e.polygons)); e.set_sharp_from_angle(angle=.7) if hasattr(e, 'set_sharp_from_angle') else None
    N = np.zeros(len(e.loops) * 3, np.float32); e.corner_normals.foreach_get('vector', N); N = N.reshape(-1, 3); P = np.zeros(len(e.vertices) * 3); e.vertices.foreach_get('co', P); P = P.reshape(-1, 3); L = np.array([l.vertex_index for l in e.loops])
    U = np.zeros(len(e.loops) * 2); e.uv_layers[0].data.foreach_get('uv', U); U = U.reshape(-1, 2); C = {}
    for nm in ('mat', 'tint'): q = np.zeros(len(e.loops) * 4); e.attributes[nm].data.foreach_get('color', q); C[nm] = np.rint(q.reshape(-1, 4) * 255).astype(int)
    have = sorted(set(v[:, 16].tolist())); seen = {}; tri = []; C = {q: C[q].clip(0, 255) for q in C}
    for t in e.loop_triangles:
        lay = C['mat'][t.loops[0]].copy(); lay[0] = min(have, key=lambda h: abs(h - lay[0])); r = []
        for l in t.loops:
            q = P[L[l]]; row = (*np.rint(q * 8000).astype(int).tolist(), *np.rint(N[l] * 127).astype(int).tolist(), *np.rint(U[l] * 4096).astype(int).tolist(), *lay.tolist(), *C['tint'][l].tolist()); r.append(seen.setdefault(row, len(seen)))
        if len(set(r)) == 3: tri.append(r)
    for x, y, z, a, b, c, u, w, l, ro, me_, gl, r, g, b2, ao in seen:
        cl = lambda s: max(-32768, min(32767, s)); out += struct.pack('<hhhxxbbbxhhBBBBBBBB', cl(x), cl(y), cl(z), a, b, c, cl(u), cl(w), KEEP.index(name[l]) if name.get(l) in KEEP else 20, ro, me_, gl, r, g, b2, ao)
    items[k] = [nv, len(seen), len(idx), len(tri) * 3]; nv += len(seen); idx += [i for t in tri for i in t]; print(k, len(f), '->', len(tri), 'tris', len(seen), 'verts', [name.get(x) for x in set(C['mat'][:, 0].tolist())])
os.makedirs(OUT, exist_ok=True); open(OUT + 'env-furniture.bin', 'wb').write(bytes(out) + np.array(idx, np.uint16).tobytes()); json.dump(dict(verts=nv, index=len(idx), items=items, layers=KEEP, tile={k: v for k, v in J['tile'].items() if k in KEEP}), open(OUT + 'env-furniture.json', 'w')); print(nv, len(idx) // 3, len(out) // 1024, 'KB')
