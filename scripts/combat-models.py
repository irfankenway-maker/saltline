"""Saltline's own machine gun, two sniper rifles (with their scopes) and rocket launcher, built with the modelling helpers of the Cold Entry project (only read, never written).
/Applications/Blender.app/Contents/MacOS/Blender -b -noaudio --python scripts/combat-models.py -- OUT_DIR bulwark|fathom|maul|curlew [size] [shape]     (shape: no baking, only the mesh)
Barrel along +y, up is z, right is +x, the bore on x = z = 0."""
import sys, os, math
sys.dont_write_bytecode = True
args = sys.argv[sys.argv.index('--')+1:]; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.join(HERE, '..', '..', 'cold-entry-test', 'tools')); sys.argv = ['x', args[0], args[1]]
import types, zlib, struct
import numpy as np, carbine as C
# Blender's Python has no picture library: the one call the helpers make (Image.fromarray(...).save) is answered here
class Pic:
    def __init__(self, a, mode=None): self.a = a
    def save(self, f, **k):
        a = np.ascontiguousarray(self.a); h, w, c = a.shape; raw = np.empty((h, 1+w*c), np.uint8); raw[:, 0] = 0; raw[:, 1:] = a.reshape(h, -1); chunk = lambda t, d: struct.pack('>I', len(d))+t+d+struct.pack('>I', zlib.crc32(t+d))
        open(f, 'wb').write(b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, {3: 2, 4: 6}[c], 0, 0, 0))+chunk(b'IDAT', zlib.compress(raw.tobytes(), 1))+chunk(b'IEND', b''))
try: import PIL.Image
except ImportError: m = types.ModuleType('PIL'); m.Image = types.ModuleType('PIL.Image'); m.Image.fromarray = Pic; sys.modules['PIL'] = m; sys.modules['PIL.Image'] = m.Image
from carbine import ey, side, cyl, lathe, P, box, tube, cut, move, pin, rail, oct_, BLACK, POLY, STEEL, RUBBER, BRASS, DARK, GLASS
from guns import both, lr, grip, trigger
from armoury import butt, guard, selector, heel, rounds, barrel
pi = math.pi
C.MATS.update({'od': ((.058, .066, .038), .56, .5, (.26, .25, .22), .06), 'cloth': ((.105, .088, .055), .93, .1, (.2, .18, .13), .3), 'bright': ((.32, .32, .33), .3, .5, (.6, .6, .6), .02), 'lacq': ((.052, .062, .036), .5, .75, (.3, .29, .26), .05), 'red': ((.33, .035, .02), .5, .2, (.4, .1, .08), .05), 'band': ((.52, .4, .06), .5, .2, (.6, .5, .2), .04)}); C.METAL.update({'bright': 1})
def flip(q): return [move(o, ry=pi) for o in q]
def path(O, pts, r, mat, n=10, piece='body'): O.append(P(tube(pts, r, n, mat), piece))
def ring(O, y, r, w=.004, d=.0016, mat=STEEL, x=0, z=0, n=28, piece='body'): O.append(P(lathe([(r-.003, y), (r+d-.0006, y), (r+d, y+.0006), (r+d, y+w-.0006), (r+d-.0006, y+w), (r-.003, y+w)], n, mat, (x, 0, z)), piece))
def bolts(O, x, pts, r=.0034):
    for s in (-1, 1):
        for y, z in pts: O += pin(s*x, y, z, r, .0012)

def bulwark():
    O = []; A = O.append
    # Receiver: a deep pressed-steel box with folded edges and long ribs, open on the left for the belt and on the right for the brass
    rc = ey([(-.0205, -.0425), (.0205, -.0425), (.0238, -.0375), (.0238, .0082), (.0205, .0128), (-.0205, .0128), (-.0238, .0082), (-.0238, -.0375)], -.018, .262, BLACK, .0014, 3)
    cut(rc, box(.0118, .128, -.0215, .04, .186, .0015), box(-.04, .13, .0012, -.004, .186, .02), box(-.0105, .02, -.06, .0105, .1, -.03)); A(rc)
    A(P(box(.0095, .128, -.0205, .0142, .188, .0006, 'bright', bevel=.0006), 'bolt')); [A(P(box(.0138, .134+i*.0052, -.016, .0148, .1368+i*.0052, -.0035, DARK), 'bolt')) for i in range(5)]
    both(lambda s: [A(side([(.006, z-.0019), (.121, z-.0019), (.1235, z), (.121, z+.0019), (.006, z+.0019), (.0035, z)], *lr(s, .0232, .0252), BLACK, .0007, 1)) for z in (-.0062, -.0296)])
    both(lambda s: [A(side([(.196, -.0372), (.256, -.0372), (.256, .0058), (.196, .0058)], *lr(s, .0232, .0248), BLACK, .0009, 1)), A(side([(-.016, -.0405), (.262, -.0405), (.262, -.0368), (-.016, -.0368)], *lr(s, .0228, .0246), STEEL, .0006, 1))])
    bolts(O, .0238, [(.012, -.018), (.062, -.018), (.112, -.018)], .0038); bolts(O, .0248, [(.204, -.03), (.248, -.03), (.204, -.002), (.248, -.002)], .0032); selector(O, .0242, .038, -.0338)
    A(P(side([(.1925, -.0165), (.206, -.0165), (.206, -.0045), (.1925, -.0045)], .0235, .0415, BLACK, .0022, 3), 'bolt')); A(P(lathe([(0, .041), (.0062, .041), (.0072, .043), (.0072, .057), (.006, .0595), (0, .0595)], 18, STEEL, (0, .1992, -.0105), 'X'), 'bolt'))   # the charging handle
    # Top cover on its hinge, stamped ribs, a latch at the back, the rail on it
    A(ey([(-.0198, .0118), (.0198, .0118), (.0208, .0165), (.0155, .0232), (-.0155, .0232), (-.0208, .0165)], .022, .25, 'lacq', .0016, 3)); both(lambda s: [A(move(box(-.0008, .034, -.0021, .0011, .118, .0021, 'lacq', bevel=.0007), s*.0186, 0, .0196, ry=s*.66)), A(move(box(-.0008, .188, -.0021, .0011, .24, .0021, 'lacq', bevel=.0007), s*.0186, 0, .0196, ry=s*.66))]); O += rail(.03, .242, .0245)
    A(move(cyl(.0062, -.0225, .0225, STEEL, n=18), rz=pi/2, y=.2545, z=.0135)); A(side([(.004, .0125), (.0225, .0125), (.0225, .0215), (.0125, .0232), (.004, .018)], -.0112, .0112, STEEL, .0016)); A(side([(.0, .0145), (.006, .0145), (.006, .0205), (.001, .0215)], -.0072, .0072, STEEL, .0011))
    # Feed tray lip and the belt coming up over it
    A(side([(.127, -.0012), (.189, -.0012), (.189, .0018), (.127, .0018)], -.0345, -.0195, STEEL, .0008)); belt = [(-.0165, .0062), (-.0272, .0055), (-.0368, .0012), (-.0432, -.0072), (-.0452, -.0178), (-.0448, -.0288), (-.0425, -.0392), (-.0395, -.049)]
    for i, (x, z) in enumerate(belt):
        rounds(O, .0049, .1302, z, .0555, x); q = belt[min(i+1, len(belt)-1)]; p = belt[max(i-1, 0)]; a = math.atan2(q[1]-p[1], q[0]-p[0]); A(P(move(box(-.0058, .1385, -.0056, .0058, .1455, .0056, STEEL, bevel=.0014), x, 0, z, ry=-a), 'mag'))
    # The soft box under it: stitched canvas over a stiff frame
    bx = box(-.056, .1235, -.168, .034, .2255, -.0535, 'cloth', bevel=.0125, seg=5); A(P(bx, 'mag')); A(P(box(-.053, .1275, -.0575, .031, .2215, -.0468, POLY, bevel=.0035, seg=3), 'mag')); A(P(box(-.0585, .165, -.1705, .0365, .184, -.0525, 'cloth', bevel=.004, seg=2), 'mag')); A(P(box(-.0595, .1675, -.0985, -.0565, .1815, -.0845, POLY, bevel=.0012), 'mag')); [A(P(box(-.0572, .1232+i*.0985, -.158, .0352, .1272+i*.0985, -.0625, 'cloth', bevel=.0016), 'mag')) for i in range(2)]; A(P(box(-.0145, .1295, -.0475, .0145, .2195, -.0405, STEEL, bevel=.0012), 'mag'))
    # Lower: trigger group and grip hang from the box
    A(side([(-.012, -.0405), (.1215, -.0405), (.1205, -.0485), (.012, -.0485), (-.012, -.0455)], -.0148, .0148, POLY, .0022, 3)); guard(O, -.0035, POLY); trigger(O, 0, -.0035); grip(O, 0, -.0035); heel(O, -.041, POLY)
    # Solid stock with a rubber pad, a hinged shoulder rest and a cut-out
    A(box(-.0182, -.034, -.0385, .0182, -.0165, .0112, STEEL, bevel=.0024)); st = side([(-.03, .0105), (-.03, -.0365), (-.062, -.0385), (-.098, -.052), (-.176, -.0935), (-.232, -.1055), (-.2415, -.0985), (-.2415, .0125), (-.232, .0185), (-.085, .0185)], -.0185, .0185, POLY, .0068, 4); cut(st, side([(-.088, -.0105), (-.088, -.0305), (-.108, -.0405), (-.1865, -.0785), (-.2035, -.0785), (-.2085, -.0725), (-.2085, -.0165), (-.2015, -.0105)], -.03, .03, DARK, .004, 3)); A(st); butt(O, -.2405, -.1045, .0172, .0192); A(side([(-.2445, .0168), (-.176, .0168), (-.176, .0205), (-.2445, .0205)], -.0125, .0125, STEEL, .0012)); A(move(cyl(.0042, -.0145, .0145, STEEL, n=14), rz=pi/2, y=-.2455, z=.0188)); [A(box(-.0192, -.0415-i*.0095, -.0305, .0192, -.0375-i*.0095, .0045, POLY, bevel=.0012)) for i in range(3)]
    # Barrel, its perforated heat guard, gas tube, handguard, block and flash hider
    A(cyl(.0118, .25, .6, STEEL, n=28))
    arc = [(math.cos(t)*.0232, math.sin(t)*.0232) for t in np.linspace(.12, pi-.12, 15)]; inn = [(x*.89, z*.89) for x, z in arc]; hs = ey(arc+inn[::-1], .272, .497, BLACK, .0005, 1); cut(hs, *[move(ey([(-.0036, .0), (.0036, .0), (.0036, .05), (-.0036, .05)], -.0125, .0125, DARK, .0026, 3), y=.295+i*.036, ry=a) for i in range(6) for a in (0, .62, -.62, 1.2, -1.2)]); A(hs)
    hg = ey([(-.0205, -.0425), (.0205, -.0425), (.0262, -.0355), (.0275, -.0125), (.0238, .0042), (-.0238, .0042), (-.0275, -.0125), (-.0262, -.0355)], .262, .492, POLY, .0022, 3); cut(hg, cyl(.0185, .25, .5, DARK, n=22), *[box(*(lambda x: (x[0], .2815+i*.0345, -.0295, x[1], .3035+i*.0345, -.0105))(lr(s, .0252, .04)), DARK, bevel=.003, seg=2) for s in (-1, 1) for i in range(6)]); A(hg); O.extend(flip(rail(.288, .462, .0425, BLACK)))
    A(cyl(.0082, .488, .562, STEEL, z=-.0215, n=20)); ring(O, .496, .0082, .006, .0018, z=-.0215); gb = side([(.5285, -.0322), (.5665, -.0322), (.5705, -.0125), (.5655, .0142), (.5385, .0162), (.5285, .0115)], -.0142, .0142, STEEL, .0026, 3); A(gb); A(lathe([(0, .5655), (.0068, .5655), (.0068, .5775), (.0055, .579), (0, .579)], 18, STEEL, (0, 0, -.0215))); bolts(O, .0142, [(.5365, -.002), (.5575, -.0215)], .0028)
    fh = lathe([(.0052, .595), (.0142, .595), (.0148, .597), (.0148, .6055), (.0128, .609), (.0138, .648), (.0132, .651), (.0052, .651)], 30, STEEL); cut(fh, *[move(box(-.0017, .614, .0, .0017, .656, .03, DARK), ry=i*pi/3) for i in range(6)]); A(fh)
    # Carrying handle folded down on the left, two-legged stand folded back under the barrel
    A(box(-.0282, .2765, .0072, -.0165, .2935, .0215, STEEL, bevel=.0018)); path(O, [(-.024, .285, .0155), (-.0362, .2895, .0205), (-.0425, .302, .0225), (-.0425, .3935, .0225), (-.0402, .402, .0215)], .0042, STEEL, 12); A(lathe([(0, .309), (.0088, .309), (.0098, .311), (.0098, .3865), (.0088, .3885), (0, .3885)], 20, POLY, (-.0425, 0, .0225))); [ring(O, .318+i*.0118, .0098, .0052, .0012, POLY, -.0425, .0225, 20) for i in range(6)]
    A(box(-.0205, .512, -.0415, .0205, .5265, -.0265, STEEL, bevel=.0022)); both(lambda s: [path(O, [(s*.0172, .519, -.0385), (s*.0198, .44, -.0475), (s*.0212, .3525, -.0512)], .0056, STEEL, 12), path(O, [(s*.0204, .402, -.0496), (s*.0215, .335, -.0522)], .0072, BLACK, 12), A(box(*(lambda x: (x[0], .3155, -.0628, x[1], .3385, -.0455))(lr(s, .0125, .0305)), RUBBER, bevel=.0032, seg=3)), O.extend(pin(s*.0208, .5195, -.034, .0048, .0016))]); return O

def scope(O):
    """Thirty-millimetre tube on two rings, a bell at each end, three turrets."""
    n = len(O); A = O.append; z = .0665
    A(lathe([(.0112, .02), (.0152, .02), (.0152, .238), (.0112, .238)], 36, BLACK, (0, 0, z))); ob = lathe([(.0125, .222), (.0156, .224), (.0165, .236), (.0268, .2785), (.0278, .283), (.0278, .335), (.0268, .3365), (.0246, .3365), (.0246, .325), (.0125, .28)], 44, BLACK, (0, 0, z)); A(ob); [ring(O, .3055+i*.0062, .0278, .0034, .0009, BLACK, 0, z, 44) for i in range(3)]
    A(lathe([(.0165, -.0452), (.0202, -.0452), (.0212, -.0438), (.0212, -.0165), (.0205, -.0152), (.0205, .0065), (.0156, .0225), (.0125, .0235), (.0125, .0), (.0165, -.03)], 44, BLACK, (0, 0, z))); A(lathe([(.0165, -.0462), (.0204, -.0462), (.0212, -.0448), (.0212, -.0445), (.0165, -.0445)], 44, RUBBER, (0, 0, z)))
    for i in range(30): a = i/30*2*pi; A(move(box(-.0009, -.0138, .0208, .0009, .0045, .0217, BLACK, bevel=.0004, seg=1), ry=a, z=z))   # the grip of the power ring
    A(lathe([(.012, .098), (.0192, .1), (.0205, .1025), (.0205, .1335), (.0192, .136), (.012, .138)], 36, BLACK, (0, 0, z)))
    for r, y, axis, d in ((.0128, .118, 'up', .0205), (.0118, .118, 'right', .019), (.0118, .118, 'left', .016)):
        prof = [(0, .0), (r*.86, .0), (r*.86, .0032), (r, .0045), (r, d-.0014), (r-.0012, d), (0, d)]; k = lathe(prof, 30, BLACK, (0, 0, 0), 'Z' if axis == 'up' else 'X'); q = [k]+[(lambda a: box(-.0005, -.0005, .0052, .0005, .0005, d-.0018, DARK))(0) for _ in range(0)]
        if axis == 'up': move(k, 0, y, z+.0192)
        elif axis == 'right': move(k, .0192, y, z)
        else: move(k, rz=pi); move(k, -.0192, y, z)
        A(k)
        for i in range(24):
            a = i/24*2*pi; b = box(-.0006, r-.0002, .0056, .0006, r+.0008, d-.002, BLACK, bevel=.0002, seg=1); move(b, rz=a)
            if axis == 'up': move(b, 0, y, z+.0192)
            elif axis == 'right': move(b, ry=pi/2); move(b, .0192, y, z)
            else: move(b, ry=-pi/2); move(b, -.0192, y, z)
            A(b)
    for y in (.052, .172): 
        A(box(-.0145, y-.009, .0258, .0145, y+.009, .0375, BLACK, bevel=.0018)); m = lathe([(.0148, y-.0082), (.0192, y-.0082), (.02, y-.0072), (.02, y+.0072), (.0192, y+.0082), (.0148, y+.0082)], 36, BLACK, (0, 0, z)); A(m); A(side([(y-.0075, .036), (y+.0075, .036), (y+.0075, .056), (y-.0075, .056)], -.0112, .0112, BLACK, .0016))
        both(lambda s: [A(box(*(lambda x: (x[0], y-.0078, z-.0042, x[1], y+.0078, z+.0042))(lr(s, .0185, .0248)), BLACK, bevel=.0012)), O.extend(q for dy in (-.0042, .0042) for q in [lathe([(0, z+.0036), (.0022, z+.0036), (.0022, z+.0056), (0, z+.0056)], 12, STEEL, (s*.0217, y+dy, 0), 'Z')])]); A(move(cyl(.0052, -.021, .0175, STEEL, n=16), rz=pi/2, y=y, z=.0305))
    for o in O[n:]: P(o, 'scope')

def fathom():
    O = []; A = O.append
    # Round action with a long loading port, the bolt inside it with its flutes, the handle turned down on the right
    ac = lathe([(.0102, -.034), (.0168, -.034), (.0176, -.0325), (.0176, .222), (.0102, .222)], 40, STEEL); cut(ac, box(.002, .078, -.0072, .03, .168, .0145), box(.004, -.04, -.0042, .03, .004, .0042)); A(ac); A(ey([(-.0088, .012), (.0088, .012), (.0078, .0192), (-.0078, .0192)], -.028, .218, STEEL, .0006)); O += rail(-.026, .216, .0245)
    b = cyl(.0099, -.072, .172, 'bright', n=30); cut(b, *[move(box(-.0016, -.01, .0084, .0016, .15, .02, DARK, bevel=.0008), ry=i*pi/3+.5) for i in range(6)]); A(P(b, 'bolt')); A(P(lathe([(0, -.0935), (.0092, -.0935), (.0122, -.0915), (.0122, -.0745), (.0112, -.0725), (0, -.0725)], 28, STEEL), 'bolt')); A(P(box(-.0012, -.0945, .006, .0012, -.084, .0132, 'red', bevel=.0006), 'bolt'))
    path(O, [(.0075, -.0165, -.0005), (.0195, -.0172, -.0045), (.0332, -.0195, -.0145), (.0442, -.0225, -.0262)], .0044, STEEL, 14, 'handle'); kn = lathe([(0, -.0155), (.0052, -.0155), (.0088, -.0125), (.0105, -.0065), (.0105, .0035), (.0092, .0085), (.006, .0115), (0, .0122)], 24, BLACK, (0, 0, 0), 'Z'); A(P(move(kn, .0525, -.0252, -.0345, ry=pi*.72), 'handle')); A(P(cyl(.0112, -.0262, -.0082, STEEL, n=24), 'handle'))
    # Heavy fluted barrel with a three-chamber brake
    br = lathe([(0, .215), (.0162, .215), (.0162, .262), (.0142, .33), (.0128, .42), (.0118, .74), (0, .74)], 40, STEEL); cut(br, *[move(box(-.0021, .345, .0102, .0021, .695, .02, DARK, bevel=.0014), ry=i*pi/3) for i in range(6)]); A(br); mb = ey(oct_(.0168, .0158, .0055), .728, .805, STEEL, .0014, 3); cut(mb, *[side([(.742+i*.0205, -.0085), (.7535+i*.0205, -.0085), (.7575+i*.0205, .0085), (.746+i*.0205, .0085)], -.03, .03, DARK, .0012) for i in range(3)], cyl(.0058, .72, .82, DARK, n=16)); A(mb); ring(O, .722, .0122, .007, .0032)
    # Aluminium chassis: square forearm with slots, the well for a short magazine, an open stock with an adjustable cheek
    fe = ey([(-.0165, -.0415), (.0165, -.0415), (.0232, -.0345), (.0242, -.0065), (.0198, .0045), (-.0198, .0045), (-.0242, -.0065), (-.0232, -.0345)], .206, .505, 'od', .0022, 3); T = [cyl(.0186, .19, .52, DARK, n=30), side([(.498, .0), (.52, .0), (.52, -.05), (.478, -.05)], -.04, .04, DARK)]
    for i in range(6): T += [box(-.04, .2355+i*.0412, -.0245, .04, .2635+i*.0412, -.0155, DARK, bevel=.0032, seg=3)]
    cut(fe, *T); A(fe); O.extend(flip(rail(.225, .478, .0415))); both(lambda s: [A(side([(.214, -.0062), (.492, -.0062), (.486, -.0022), (.214, -.0022)], *lr(s, .0228, .0246), 'od', .0007, 1))])
    lo = side([(-.036, .0015), (.212, .0015), (.212, -.0415), (.2015, -.0495), (.1975, -.0615), (.1205, -.0615), (.114, -.0545), (.1105, -.0455), (.012, -.0455), (-.006, -.0415), (-.036, -.0305)], -.0186, .0186, 'od', .0028, 3); cut(lo, box(-.0124, .1262, -.09, .0124, .1935, .02), box(.0035, .078, -.0075, .03, .168, .02), box(-.0045, .05, -.09, .0045, .1, -.03), cyl(.0171, -.05, .23, DARK, n=30), box(.004, -.04, -.0062, .03, .0032, .02)); A(lo)
    both(lambda s: [A(side([(.022, -.0125), (.098, -.0125), (.106, -.0265), (.098, -.0365), (.03, -.0365), (.016, -.0265)], *lr(s, .0178, .0196), 'od', .0009, 1)), O.extend(q for y, z in ((.0105, -.0125), (.112, -.0175), (.2035, -.0125), (.2035, -.0355)) for q in pin(s*.0186, y, z, .0042, .0014))]); guard(O, 0, BLACK); trigger(O, 0, 0); grip(O, mat=RUBBER); heel(O, -.0385, 'od')
    A(side([(.1995, -.0505), (.2062, -.0505), (.2075, -.0745), (.2015, -.0775)], -.0062, .0062, STEEL, .0012)); A(P(side([(.1285, -.018), (.1912, -.018), (.1905, -.1015), (.1295, -.0955)], -.0112, .0112, STEEL, .0022, 3), 'mag')); A(P(side([(.1245, -.0935), (.1935, -.0995), (.1935, -.1085), (.1245, -.1025)], -.0136, .0136, POLY, .0026, 3), 'mag')); both(lambda s: [A(P(side([(.1385+i*.0165, -.066), (.1455+i*.0165, -.066), (.1455+i*.0165, -.0905), (.1385+i*.0165, -.0905)], *lr(s, .0108, .0122), STEEL, .0009, 1), 'mag')) for i in range(3)]); rounds(O, .0056, .1295, -.0145, .0605, x=.0018)
    st = side([(-.034, .0005), (-.034, -.0325), (-.0955, -.0365), (-.1285, -.0475), (-.158, -.0985), (-.172, -.1115), (-.2495, -.1115), (-.2585, -.1015), (-.2585, .0085), (-.2505, .0145), (-.0555, .0145)], -.0172, .0172, 'od', .0052, 4); cut(st, side([(-.1005, -.0055), (-.1005, -.0225), (-.1355, -.0315), (-.1685, -.0885), (-.1825, -.0965), (-.2285, -.0965), (-.2345, -.0885), (-.2345, -.0145), (-.2255, -.0055)], -.04, .04, DARK, .005, 4)); cut(st, cyl(.0145, -.12, .02, DARK, n=26)); A(st)
    A(box(-.0158, -.2205, .0215, .0158, -.1125, .0405, RUBBER, bevel=.0082, seg=5)); both(lambda s: [A(move(cyl(.0044, .0, .024, 'bright', n=16), rx=pi/2, x=s*.0085, y=-.1395, z=.0025)), A(move(cyl(.0044, .0, .024, 'bright', n=16), rx=pi/2, x=s*.0085, y=-.1935, z=.0025))]); A(lathe([(0, .0165), (.0088, .0165), (.0098, .018), (.0098, .0255), (.0088, .027), (0, .027)], 24, BLACK, (0, -.1665, .0035), 'X')); [A(box(-.0155, -.2645-i*.0052, -.107, .0155, -.2622-i*.0052, .0105, BLACK, bevel=.0008)) for i in range(3)]; butt(O, -.2775, -.1185, .0155, .0188)
    A(side([(-.2025, -.1105), (-.2325, -.1105), (-.2305, -.1235), (-.2045, -.1235)], -.0102, .0102, BLACK, .0022)); A(lathe([(0, -.0165), (.0075, -.0165), (.0075, .0), (0, .0)], 20, STEEL, (0, -.2175, -.1235), 'Z'))
    # Stand folded forward along the barrel
    A(box(-.0185, .4655, -.0585, .0185, .4925, -.0455, BLACK, bevel=.0028)); both(lambda s: [path(O, [(s*.0185, .478, -.0532), (s*.0212, .56, -.0402), (s*.0222, .6215, -.0312)], .0052, 'bright', 14), path(O, [(s*.0188, .482, -.0525), (s*.0208, .5475, -.0422)], .0071, BLACK, 14), A(lathe([(0, .616), (.0072, .616), (.0088, .619), (.0088, .632), (.007, .636), (0, .636)], 18, RUBBER, (s*.0222, 0, -.0302))), O.extend(pin(s*.0188, .4785, -.0525, .0052, .0018))])
    scope(O); return O

def maul():
    O = []; A = O.append
    # A smooth-bore tube with flared ends, bands, and a heat blanket where the cheek lies
    t = lathe([(.0335, -.298), (.0372, -.298), (.0372, .355), (.0378, .3565), (.0418, .3665), (.0428, .369), (.0428, .3765), (.0415, .378), (.0335, .378)], 48, 'lacq'); A(t); A(lathe([(.0338, .02), (.0338, .024), (0, .024), (0, .02)], 32, DARK)); A(lathe([(.0335, .378), (.0335, .05), (.0328, .05), (.0328, .378)][::-1], 40, DARK))
    A(lathe([(.0335, -.298), (.0372, -.298), (.0372, -.318), (.0292, -.3425), (.0292, -.3525), (.0465, -.4185), (.0485, -.4215), (.0485, -.4265), (.0452, -.4275), (.0262, -.352), (.0262, -.342), (.0335, -.318)], 48, STEEL)); A(lathe([(.0268, -.345), (.0268, -.343), (0, -.343), (0, -.345)], 32, DARK))
    for y, m in ((-.292, STEEL), (-.125, STEEL), (.128, STEEL), (.318, STEEL)): ring(O, y, .0372, .0125, .0028, m, n=48)
    ring(O, .275, .0372, .009, .0009, 'band', n=48)
    hb = lathe([(.0365, -.112), (.0405, -.112), (.0432, -.1085), (.0432, .1135), (.0405, .117), (.0365, .117)], 48, 'cloth'); cut(hb, box(-.02, -.02, -.06, .02, .13, -.03)); A(hb); [ring(O, -.0985+i*.0265, .0432, .0036, .0009, 'cloth', n=48) for i in range(8)]
    # Firing group and its bracket, a second grip further forward
    A(side([(-.022, -.0335), (.134, -.0335), (.134, -.0445), (.118, -.0475), (.006, -.0475), (-.022, -.0425)], -.0132, .0132, BLACK, .0022, 3)); guard(O, 0, BLACK); trigger(O, 0, 0); grip(O, mat=POLY); heel(O, -.0395); selector(O, .0138, .0445, -.0405); A(move(box(-.0042, -.016, -.0465, .0042, -.0065, -.0305, STEEL, bevel=.0018), rx=.4, y=-.002, z=-.0062)); both(lambda s: O.extend(pin(s*.0132, .1215, -.0395, .0036, .0012)+pin(s*.0132, .0055, -.0395, .0036, .0012)))
    A(side([(.196, -.0355), (.272, -.0355), (.272, -.0445), (.262, -.0485), (.206, -.0485), (.196, -.0445)], -.0142, .0142, BLACK, .0022, 3)); A(lathe([(0, -.141), (.0118, -.141), (.0142, -.138), (.0148, -.112), (.0132, -.092), (.0146, -.068), (.0152, -.0485), (0, -.0485)], 28, POLY, (0, .2335, 0), 'Z')); [A(lathe([(.0128, z), (.0154, z+.0008), (.0154, z+.0034), (.0128, z+.0042)], 28, POLY, (0, .2335, 0), 'Z')) for z in (-.1295, -.1185, -.1075, -.0965, -.0855, -.0745)]
    # Sight rail on top, a folded iron sight, a sling
    A(side([(-.006, .0355), (.122, .0355), (.116, .0465), (.0, .0465)], -.0092, .0092, BLACK, .0016)); O += rail(.004, .114, .0505); A(side([(.334, .0365), (.352, .0365), (.3505, .0455), (.3385, .0455)], -.0085, .0085, STEEL, .0014)); A(side([(.29, .0415), (.3465, .0425), (.3465, .0465), (.29, .0455)], -.0058, .0058, STEEL, .001))
    path(O, [(-.0385, .3235, -.012), (-.0462, .31, -.034), (-.0432, .24, -.0885), (-.0402, .12, -.104), (-.0412, -.02, -.0935), (-.0445, -.1, -.058), (-.0392, -.1185, -.016)], .0036, 'cloth', 8); [A(box(-.0428, y-.004, -.0165, -.0365, y+.004, -.0065, STEEL, bevel=.0012)) for y in (.3245, -.1185)]
    # The rocket in front: a fat warhead with a brass fuse. Its body slides into the tube.
    A(P(lathe([(0, .208), (.0318, .208), (.0318, .388), (.0332, .3915), (.0402, .4085), (.0412, .4125), (.0412, .4445), (.0402, .4485), (.0345, .4915), (.0225, .5345), (.0125, .5555), (.0118, .558), (0, .558)], 44, 'od'), 'mag')); A(P(lathe([(0, .5575), (.0112, .5575), (.0112, .564), (.0082, .572), (.0062, .5795), (.0032, .582), (0, .582)], 26, BRASS), 'mag')); ring(O, .4185, .0412, .0075, .0004, 'band', n=44, piece='mag'); ring(O, .4545, .0394, .0032, .0006, STEEL, n=44, piece='mag'); return O

# Walnut with a grain that runs along the gun: the helpers' plain material with two browns drawn out into streaks.
C.MATS.update({'walnut': ((.12, .052, .021), .47, .1, (.15, .085, .045), .1), 'leather': ((.085, .036, .016), .66, .3, (.17, .1, .06), .3)})
plain = C.shader
def shader(name, mode):
    m = plain(name, mode)
    if name == 'walnut' and mode == 'c':
        t = m.node_tree; new = t.nodes.new; mix = next(n for n in t.nodes if n.type == 'MIX' and not n.inputs[6].is_linked and abs(n.inputs[6].default_value[0]-.12) < 1e-4); co = new('ShaderNodeTexCoord'); mp = new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (120, 7, 120); mp.inputs['Rotation'].default_value = (.06, 0, .05); t.links.new(co.outputs['Object'], mp.inputs['Vector'])
        n = new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = 1; n.inputs['Detail'].default_value = 5; n.inputs['Distortion'].default_value = 1.1; t.links.new(mp.outputs[0], n.inputs['Vector']); r = new('ShaderNodeValToRGB'); e = r.color_ramp.elements; e[0].position = .28; e[0].color = (.024, .0105, .0055, 1); e[1].position = .74; e[1].color = (.098, .046, .021, 1); q = e.new(.5); q.color = (.06, .027, .0125, 1); t.links.new(n.outputs[0], r.inputs[0]); t.links.new(r.outputs[0], mix.inputs[6])
    return m
C.shader = shader
def curlew():
    """A hunting rifle: one piece of walnut with a thumbhole, blued steel, a slim barrel, a small fixed scope, a leather cuff with spare rounds on the stock."""
    O = []; A = O.append
    # Action with flat sides, a port on the right, the bolt with its long handle and a round knob
    ac = ey(oct_(.0158, .0162, .0062), -.036, .22, 'blued', .0011, 3); cut(ac, cyl(.0101, -.05, .23, DARK, n=30), box(.002, .078, -.0068, .03, .162, .0135), box(.004, -.05, -.0042, .03, .002, .0042)); A(ac); O += rail(-.026, .062, .0245, 'blued'); O += rail(.152, .214, .0245, 'blued'); [A(box(-.0085, y0, .0148, .0085, y1, .0212, 'blued', bevel=.0008)) for y0, y1 in ((-.027, .063), (.151, .215))]
    b = cyl(.0098, -.07, .17, 'bright', n=30); cut(b, *[move(ey([(-.0011, .0085), (.0011, .0085), (.0011, .02), (-.0011, .02)], .0, .15, DARK, .0004, 1), ry=i*pi/2+.4) for i in range(4)]); A(P(b, 'bolt')); A(P(lathe([(0, -.0885), (.0065, -.0885), (.0108, -.085), (.0118, -.0772), (.0118, -.0725), (.0108, -.0705), (0, -.0705)], 28, 'blued'), 'bolt')); A(P(cyl(.0024, -.0925, -.086, 'red', n=12), 'bolt'))
    path(O, [(.0075, -.0155, -.0005), (.0185, -.016, -.0052), (.0322, -.0185, -.0165), (.0448, -.0225, -.0275)], .0036, 'bright', 16, 'handle'); kn = lathe([(0, -.0102), (.0042, -.0094), (.0078, -.0066), (.0098, -.0018), (.0098, .0022), (.0078, .0068), (.0042, .0094), (0, .0102)], 26, 'blued', (0, 0, 0), 'Z'); A(P(move(kn, .0515, -.0248, -.0338, ry=pi*.72), 'handle')); A(P(cyl(.0109, -.0258, -.0078, 'bright', n=24), 'handle'))
    # Slim barrel, a low front sight on a ramp, a plain collar over the thread
    A(lathe([(0, .214), (.0148, .214), (.0146, .24), (.0118, .305), (.0104, .4), (.0091, .69), (0, .69)], 40, 'blued')); A(lathe([(.0045, .688), (.0106, .688), (.0112, .69), (.0112, .7085), (.0102, .7115), (.0062, .7115), (.0045, .7095)], 32, 'blued')); [ring(O, .6935+i*.0042, .0111, .0016, .0005, 'blued', n=32) for i in range(4)]
    A(side([(.622, .0078), (.676, .0078), (.676, .0142), (.664, .0158), (.655, .0158)], -.0042, .0042, 'blued', .0009)); A(side([(.6605, .015), (.6665, .015), (.6652, .0212), (.6628, .0212)], -.0009, .0009, 'blued', .0003, 1)); A(lathe([(0, .6622), (.0011, .6622), (.0011, .665), (0, .665)], 12, BRASS, (0, 0, .0212)))
    # One piece of walnut: fore-end, belly, wrist, thumbhole, comb
    fe = side([(-.052, -.0012), (.448, -.0012), (.4585, -.0062), (.4585, -.0135), (.446, -.0238), (.36, -.0312), (.262, -.0392), (.2, -.0432), (.118, -.0432), (.04, -.0432), (-.012, -.0425), (-.052, -.0325)], -.0198, .0198, 'walnut', .0092, 6); cut(fe, cyl(.0152, .2, .5, DARK, n=30), ey(oct_(.0162, .0166, .0062), -.0605, .226, DARK), box(-.0118, .1262, -.09, .0118, .1935, .02), box(.0035, .078, -.0072, .03, .162, .02), box(.004, -.07, -.0062, .03, .0032, .02), box(-.0048, .052, -.09, .0048, .1, -.03)); A(fe)
    A(side([(.047, -.0405), (.0522, -.052), (.0445, -.075), (.0465, -.09), (.037, -.111), (.031, -.132), (.0265, -.1405), (.018, -.1445), (-.006, -.1395), (-.0225, -.134), (-.018, -.1215), (-.0015, -.092), (.0015, -.066), (-.012, -.046), (-.0125, -.032), (.03, -.032)], -.0142, .0142, 'walnut', .0068, 5))
    st = side([(-.03, -.0035), (-.03, -.0405), (-.0105, -.0415), (.004, -.052), (.0035, -.1), (-.002, -.1375), (-.012, -.1408), (-.03, -.1395), (-.11, -.1245), (-.18, -.1225), (-.2545, -.1295), (-.2625, -.122), (-.2625, .0085), (-.2545, .0158), (-.135, .0178), (-.108, .0125), (-.07, -.0015)], -.0182, .0182, 'walnut', .0086, 6)
    cut(st, side([(-.0225, -.0375), (-.0055, -.0565), (-.0018, -.0665), (-.0052, -.0935), (-.0185, -.1165), (-.0305, -.1215), (-.0705, -.1125), (-.0935, -.0955), (-.1005, -.0715), (-.0905, -.0445), (-.0655, -.0305), (-.0385, -.0305)], -.04, .04, DARK, .0062, 5), box(-.03, -.04, -.16, -.0142, .02, -.044, DARK), box(.0142, -.04, -.16, .03, .02, -.044, DARK), cyl(.0128, -.1, .02, DARK, n=26)); A(st)
    # Cut chequering on the fore-end and the grip
    both(lambda s: [A(move(box(-.0006, -.0031, -.0031, .0006, .0031, .0031, 'walnut', bevel=.0011, seg=1), s*(.0193-.0009*abs(j-1.2)), .262+i*.0092+(j % 2)*.0046, -.0112-j*.0046, rx=.785)) for i in range(13) for j in range(4)]); both(lambda s: [A(move(box(-.0006, -.0026, -.0026, .0006, .0026, .0026, 'walnut', bevel=.0009, seg=1), s*.0141, .0135+j*.0074+(i % 2)*.0037-i*.0006, -.0625-i*.0037, rx=.785)) for i in range(13) for j in range(4)])
    # Blued bottom metal, short magazine, swivels, pad, the cuff with four rounds
    guard(O, .0015, 'blued'); trigger(O, 0, .0015); A(side([(.118, -.0415), (.2015, -.0415), (.2015, -.0462), (.118, -.0462)], -.0132, .0132, 'blued', .0014)); O += pin(.0132, .0585, -.0445, .003, .001)+pin(-.0132, .0585, -.0445, .003, .001)
    A(P(side([(.1285, -.018), (.1912, -.018), (.1912, -.056), (.1285, -.056)], -.0106, .0106, 'blued', .0018, 3), 'mag')); A(P(side([(.1255, -.0475), (.1938, -.0475), (.1938, -.0572), (.1885, -.0612), (.1305, -.0612), (.1255, -.0572)], -.0128, .0128, 'walnut', .0034, 4), 'mag')); rounds(O, .0052, .1295, -.0145, .0605, x=.0018)
    for y, z in ((.405, -.0285), (-.205, -.1245)): A(lathe([(0, z-.0105), (.0036, z-.0105), (.0042, z-.0085), (.0042, z), (0, z)], 16, 'blued', (0, y, 0), 'Z')); path(O, [(-.0095, y, z-.0075), (-.0105, y, z-.0185), (0, y, z-.0225), (.0105, y, z-.0185), (.0095, y, z-.0075), (0, y, z-.0062), (-.0095, y, z-.0075)], .0013, 'blued', 8)
    butt(O, -.2648, -.1275, .0135, .0172); A(box(-.0178, -.2655, -.1285, .0178, -.2615, .0142, BLACK, bevel=.0012)); cf = side([(-.232, .0192), (-.152, .0205), (-.152, -.1265), (-.232, -.13)], -.0206, .0206, 'leather', .0095, 6); A(cf); both(lambda s: [A(side([(-.233, .0085), (-.151, .0085), (-.151, .0055), (-.233, .0055)], *lr(s, .0198, .0212), 'leather', .0008, 1))]); A(side([(-.2285, -.0215), (-.1555, -.0215), (-.1555, -.0455), (-.2285, -.0455)], -.0262, -.0195, 'leather', .0034, 3))
    for i in range(4): y = -.2175+i*.0172; A(lathe([(0, -.0585), (.0058, -.0585), (.0058, -.0572), (.005, -.0565), (.0056, -.0552), (.0056, -.0175), (.0041, -.0118), (.0041, -.0082), (0, -.0082)], 14, BRASS, (-.0258, y, 0), 'Z')); A(lathe([(.0038, -.0084), (.0032, -.0008), (.0014, .0062), (0, .0072)], 14, 'copper', (-.0258, y, 0), 'Z'))
    # The scope: a slim tube, a small front bell, two capped turrets, on two plain rings
    n = len(O); z = .0605
    A(lathe([(.0102, .018), (.0127, .018), (.0127, .222), (.0102, .222)], 34, 'blued', (0, 0, z))); A(lathe([(.0102, .208), (.0131, .21), (.0141, .222), (.0198, .2525), (.0205, .257), (.0205, .291), (.0196, .2925), (.0178, .2925), (.0178, .28), (.0102, .245)], 40, 'blued', (0, 0, z))); [ring(O, .2655+i*.006, .0205, .003, .0007, 'blued', 0, z, 40) for i in range(3)]
    A(lathe([(.0165, -.0452), (.0196, -.0452), (.0205, -.0438), (.0205, -.0195), (.0196, -.0178), (.0196, -.002), (.0131, .0198), (.0105, .0208), (.0105, .0), (.0165, -.03)], 44, 'blued', (0, 0, z))); A(lathe([(.0165, -.0462), (.0198, -.0462), (.0206, -.0448), (.0206, -.0372), (.0198, -.036), (.0165, -.036)], 44, RUBBER, (0, 0, z))); [ring(O, -.0165+i*.0046, .0196, .0022, .0006, 'blued', 0, z, 40) for i in range(3)]
    A(lathe([(.0105, .098), (.0162, .1), (.0171, .1022), (.0171, .1258), (.0162, .128), (.0105, .13)], 34, 'blued', (0, 0, z))); cap = [(0, 0), (.0092, 0), (.0092, .0026), (.0102, .0036), (.0102, .0112), (.0088, .0128), (0, .0128)]; A(move(lathe(cap, 28, 'blued', (0, 0, 0), 'Z'), 0, .114, z+.0158)); A(move(lathe(cap, 28, 'blued', (0, 0, 0), 'X'), .0158, .114, z))
    for i in range(20): a = i/20*2*pi; A(move(move(box(-.0006, .01, .0042, .0006, .0108, .0108, 'blued', bevel=.0002, seg=1), rz=a), 0, .114, z+.0158)); A(move(move(move(box(-.0006, .01, .0042, .0006, .0108, .0108, 'blued', bevel=.0002, seg=1), rz=a), ry=pi/2), .0158, .114, z))
    for y in (.045, .183):
        A(box(-.0122, y-.0085, .0262, .0122, y+.0085, .0372, 'blued', bevel=.0015)); A(side([(y-.0072, .035), (y+.0072, .035), (y+.0072, .052), (y-.0072, .052)], -.0092, .0092, 'blued', .0014)); A(lathe([(.0123, y-.0078), (.0158, y-.0078), (.0166, y-.0068), (.0166, y+.0068), (.0158, y+.0078), (.0123, y+.0078)], 34, 'blued', (0, 0, z))); both(lambda s: [A(box(*(lambda x: (x[0], y-.0072, z-.0032, x[1], y+.0072, z+.0032))(lr(s, .0152, .0202)), 'blued', bevel=.001)), O.extend(q for dy in (-.0038, .0038) for q in [lathe([(0, z+.0028), (.0018, z+.0028), (.0018, z+.0045), (0, z+.0045)], 12, STEEL, (s*.0178, y+dy, 0), 'Z')])])
    for o in O[n:]: P(o, 'scope')
    return O

MAKE = {'bulwark': bulwark, 'fathom': fathom, 'maul': maul, 'curlew': curlew}
TEXT = {'bulwark': [('BULWARK', -.0238, .034, -.0218, .0098, -1), ('BELT  7.62   SAFE  FIRE', -.0238, .112, -.0236, .0036, -1), ('HOLLOWAY ARMS', .0238, .008, -.0225, .0052, 1)], 'fathom': [('FATHOM', -.0186, .184, -.0215, .0088, -1), ('8.6   SN 2207-31', -.0186, .186, -.0335, .0036, -1), ('TIDEWATER', .0186, .03, -.0278, .0056, 1)], 'curlew': [('CURLEW', -.0158, .2, -.0035, .0072, -1), ('6.5  No. 0419', -.0158, .118, -.0025, .0036, -1)], 'maul': [('MAUL 70', -.0372, .262, .004, .0125, -1), ('KEEP CLEAR BEHIND', -.0372, -.135, .004, .0082, -1)]}
if __name__ == '__main__':
    k = args[1]; N = int(args[2]) if len(args) > 2 else 2048; os.makedirs(args[0], exist_ok=True)
    if 'shape' in args:   # quick look at the shape alone: no baking
        import bpy, bl; bl.reset(); O = MAKE[k](); n = sum(len(p.vertices)-2 for o in O for p in o.data.polygons); print('PARTS', len(O), 'TRIANGLES', n, 'PIECES', sorted({o.get('piece', 'body') for o in O}))
        sc = bpy.context.scene; sc.render.engine = 'BLENDER_WORKBENCH'; sc.display.shading.light = 'STUDIO'; sc.display.shading.show_cavity = True; sc.display.shading.color_type = 'OBJECT'; sc.render.resolution_x = 1600; sc.render.resolution_y = 1500; sc.render.film_transparent = False
        for o in O: c = C.MATS[o['mat']][0]; o.color = (*[min(1, x*3.2+.03) for x in c], 1)
        from mathutils import Vector; cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; ob = bpy.data.objects.new('c', cam); sc.collection.objects.link(ob); sc.camera = ob
        for nm, d, w in (('left', (-1, 0, .0), 1.25), ('top', (-.55, -.75, .5), 1.05), ('right', (.8, .62, .35), 1.05)):
            v = Vector(d).normalized(); ob.location = Vector((0, .17, 0))+v*3; ob.rotation_euler = (-v).to_track_quat('-Z', 'Y').to_euler(); cam.ortho_scale = w; sc.render.resolution_y = 700; sc.render.filepath = f'{args[0]}/{k}-{nm}.png'; bpy.ops.render.render(write_still=True)
    else: C.main(args[0], N, k, MAKE[k], TEXT[k], {'scope': 1.3})
