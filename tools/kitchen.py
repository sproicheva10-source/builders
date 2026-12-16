"""Kitchen study for StroiHub. Blender 4.3: blender -b -t 12 -P tools/kitchen.py -- OUTPUT WIDTH SAMPLES both 0 1 2 3 4"""
import math
import sys
from pathlib import Path
import bpy
from mathutils import Vector

args = sys.argv[sys.argv.index('--') + 1:]
# Blender may set the working directory to the drive root on Windows.
out = Path(__file__).resolve().parents[1] / args[0]
out = out.resolve()
out.mkdir(exist_ok=True, parents=True)
width, samples = map(int, args[1:3])
views = [int(i) for i in args[4:]] or [2]
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.render.engine = 'CYCLES'
sc.cycles.samples = samples
sc.cycles.max_bounces = 7
sc.cycles.diffuse_bounces = 3
sc.cycles.glossy_bounces = 4
sc.cycles.transmission_bounces = 5
sc.cycles.use_denoising = True
sc.cycles.sample_clamp_indirect = 4
sc.cycles.caustics_reflective = sc.cycles.caustics_refractive = False
sc.render.resolution_x = width
sc.render.resolution_y = round(width*5/8)
sc.render.resolution_percentage = 100
sc.render.image_settings.file_format = 'WEBP'
sc.render.image_settings.quality = 95
sc.render.image_settings.color_mode = 'RGB'
sc.view_settings.view_transform = 'AgX'
sc.view_settings.look = 'AgX - Medium High Contrast'
sc.world = bpy.data.worlds.new("Sky")
sc.world.color = (.33,.39,.45)
pi = math.pi

def material(name, color, rough=.47, metal=0, grain=0, scale=70, glow=0, wood=False):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nodes, links = m.node_tree.nodes, m.node_tree.links
    bs = nodes.get('Principled BSDF')
    bs.inputs['Base Color'].default_value = (*color,1)
    bs.inputs['Roughness'].default_value = rough
    bs.inputs['Metallic'].default_value = metal
    if glow:
        bs.inputs['Emission Color'].default_value = (*color,1)
        bs.inputs['Emission Strength'].default_value = glow
    if grain:
        coords = nodes.new('ShaderNodeTexCoord')
        noise = nodes.new('ShaderNodeTexNoise')
        noise.inputs['Scale'].default_value = scale
        noise.inputs['Detail'].default_value = 5
        noise.inputs['Roughness'].default_value = .73
        mapping = nodes.new('ShaderNodeVectorMath')
        mapping.operation = 'MULTIPLY'
        mapping.inputs[1].default_value = (1,12,2) if wood else (1,1,1)
        links.new(coords.outputs['Object'],mapping.inputs[0])
        links.new(mapping.outputs[0],noise.inputs['Vector'])
        ramp = nodes.new('ShaderNodeValToRGB')
        for stop, level, gain in zip(ramp.color_ramp.elements,[.24,.76],[1-grain,1+grain]):
            stop.position = level
            stop.color = (*(c*gain for c in color),1)
        links.new(noise.outputs['Fac'],ramp.inputs[0])
        links.new(ramp.outputs[0],bs.inputs['Base Color'])
        bump = nodes.new('ShaderNodeBump')
        bump.inputs['Strength'].default_value = .26
        bump.inputs['Distance'].default_value = .0011
        links.new(noise.outputs['Fac'],bump.inputs['Height'])
        links.new(bump.outputs['Normal'],bs.inputs['Normal'])
    return m

plaster = material('Mineral plaster',(.63,.61,.57),grain=.19,scale=28)
concrete = material('Pearl concrete',(.316,.301,.288),.45,grain=.70,scale=102)
coal = material('Graphite quartz',(.043,.038,.036),.31,grain=.68,scale=83)
black = material('Recesses',(.009,.009,.009),.32)
lacquer = material('Black glass',(.005,.006,.007),.105,.28)
fridge = material('Black titanium',(.048,.051,.056),.21,.68)
steel = material('Brushed nickel',(.46,.45,.43),.27,.85)
chrome = material('Mirror steel',(.57,.59,.63),.115,.95)
porcelain = material('Bone china',(.89,.84,.75),.19)
oak = material('Oiled oak',(.38,.21,.096),.42,grain=.48,scale=7,wood=True)
brass = material('Champagne aluminium',(.42,.245,.097),.28,.8)
warm = material('Warm linear LED',(1,.54,.238),glow=12)
white = material('Counter LED',(1,.73,.49),glow=14)
glass = material('Tinted glass',(.87,.86,.81),.06)
glass.node_tree.nodes.get('Principled BSDF').inputs['Transmission Weight'].default_value = 1
collection = sc.collection

def obj(name, data, pos, mat=None):
    item = bpy.data.objects.new(name, data)
    collection.objects.link(item)
    item.location = pos
    if mat:
        data.materials.append(mat)
    return item

def box(mat,x,y,z,w,d,h,b=.002):
    verts = [(a*w/2,k*d/2,c*h/2) for c in (-1,1) for k in (-1,1) for a in (-1,1)]
    faces = [(0,2,3,1),(4,5,7,6),(0,1,5,4),(1,3,7,5),(3,2,6,7),(2,0,4,6)]
    data = bpy.data.meshes.new('Panel')
    data.from_pydata(verts,[],faces)
    item = obj(mat.name,data,(x,y,z),mat)
    if b:
        bevel = item.modifiers.new('Edge highlights','BEVEL')
        bevel.width = min(b,min(w,d,h)*.42)
        bevel.segments = 3
        bevel.harden_normals = True
    return item

def lathe(mat,x,y,z,profile,steps=40):
    verts,faces=[],[]
    for i,(r,h) in enumerate(profile):
        for j in range(steps):
            a = 2*pi*j/steps
            verts.append((r*math.cos(a),r*math.sin(a),h))
            if i:
                a = (i-1)*steps+j
                k = (i-1)*steps+(j+1)%steps
                faces.append((a,k,k+steps,a+steps))
    data = bpy.data.meshes.new('Turned profile')
    data.from_pydata(verts,[],faces)
    for poly in data.polygons:
        poly.use_smooth = True
    return obj(mat.name,data,(x,y,z),mat)

def cylinder(mat,x,y,z,r,h,axis='z'):
    item = lathe(mat,x,y,z,[(0,-h/2),(r*.99,-h/2),(r,-h*.49),(r,h*.49),(r*.99,h/2),(0,h/2)])
    if axis=='y': item.rotation_euler.x=pi/2
    if axis=='x': item.rotation_euler.y=pi/2
    return item

def path(mat,pts,r):
    curve=bpy.data.curves.new('Bent tube','CURVE')
    curve.dimensions='3D'
    curve.bevel_depth=r
    curve.bevel_resolution=4
    curve.use_fill_caps=True
    line=curve.splines.new('POLY')
    line.points.add(len(pts)-1)
    for p,v in zip(line.points,pts): p.co=(*v,1)
    return obj(mat.name,curve,(0,0,0),mat)

def area(pos,target,w,h,power,color=(1,.94,.86)):
    data=bpy.data.lights.new('Softbox','AREA')
    data.shape='RECTANGLE'
    data.size=w
    data.size_y=h
    data.energy=power
    data.color=color
    item=obj('Light',data,pos)
    item.rotation_euler=(Vector(target)-item.location).to_track_quat('-Z','Y').to_euler()
    return item

# Room shell, opposite windows and pale oak boards
box(plaster,0,.055,1.33,4.2,.11,2.66)
box(plaster,2.055,-3,1.33,.11,6,2.66)
box(plaster,0,-3,2.64,4.2,6,.10)
box(plaster,0,-6,1.3,4.2,.10,2.6)
box(plaster,-2.055,-.59,1.3,.11,1.18,2.6)
box(plaster,-2.055,-4.95,1.3,.11,2.1,2.6)
box(plaster,0,-3,-.05,4.1,6,.078)
for i in range(32):
    wood=material('Ash '+str(i),(.487+.035*math.cos(i),.365,.242),.43,grain=.70,scale=6+i%4,wood=True)
    split=-1.22+(i*.884)%2.55
    for a,b in [(-2,split),(split,2)]:
        box(wood,(a+b)/2,-.094-i*.188,-.009,b-a-.001,.187,.018,.0007)
for y in [-1.25,-2.13,-3.01,-3.89]:
    box(black,-2.04,y,1.3,.09,.052,2.6)
box(material('Exterior',(.81,.9,1),glow=.34),-2.9,-2.54,1.3,.01,4.9,4)
area((-2.09,-2.43,1.59),(.7,-.3,1.09),2.27,2.42,112,(.92,.963,1))
area((.46,-4.58,2.3),(.14,-.47,.98),2.72,1.35,50)
area((-.16,-2.12,2.46),(.33,-.77,1.06),1.2,.42,19)
cam = obj('Architectural camera',bpy.data.cameras.new('Lens'),(0,0,0))
sc.camera=cam

def group(name):
    c=bpy.data.collections.new(name)
    sc.collection.children.link(c)
    return c

before=collection=group('Before')
for x in [-1.58,-.35,1.26]:
    box(porcelain,x,-.016,1.17,.145,.03,.079)
    for dx in [-.034,.034]:
        cylinder(steel,x+dx,-.033,1.17,.021,.005,'y')
        for p in [-.009,.009]: cylinder(black,x+dx+p,-.037,1.17,.0028,.006,'y')
for x in [.35,.51]:
    cylinder(brass,x,-.055,.33,.013,.66)
    cylinder(chrome,x,-.081,.659,.024,.087,'y')
    box(black,x,-.131,.66,.053,.014,.017)
cylinder(black,.43,-.056,.289,.027,.577)
cylinder(black,.43,-.10,.577,.029,.13,'y')
for i in range(7):
    box(concrete,-.98,-1.23,.013+i*.025,1.42,.51,.023)
for i in range(3):
    box(concrete,1.77-i*.085,-.79,.811,.027,.65,1.64).rotation_euler.y=.15
kraft=material('Cardboard',(.42,.248,.115),grain=.15)
for x in [.12,.76]:
    box(kraft,x,-.91,.261,.61,.65,.522,.005)
    box(oak,x,-.91,.262,.064,.652,.525)
    box(porcelain,x+.163,-1.238,.333,.14,.006,.09)
    for j in range(18):
        box(black,x+.107+.006*j,-1.242,.326,.0015+.001*(j%3),.002,.035,0)

after=collection=group('After')
# L-shaped base and full-height cabinetry, 4 mm reveals
box(black,-.31,-.282,.439,3.36,.562,.875)
box(black,-1.74,-.282,.067,.5,.562,.134)
box(black,1.717,-1.21,.439,.562,2.42,.875)
box(black,-1.128,-.283,1.335,.694,.566,2.44)
box(black,.61,-.146,2.045,2.77,.29,1.055)
box(black,1.84,-1.21,2.045,.311,2.42,1.055)
box(coal,.61,-.022,1.211,2.78,.044,.632)
box(coal,1.975,-.858,1.21,.05,1.716,.632)
box(coal,.295,-.322,.906,2.18,.644,.045,.005)
box(coal,1.685,-.81,.906,.628,1.62,.045,.005)
for x,w in [(-.354,.858),(.284,.407),(.708,.431),(1.151,.438)]:
    if x<0:
        for z,h in [(.305,.362),(.682,.365)]: box(concrete,x,-.598,z,w,.049,h)
    else: box(concrete,x,-.598,.492,w,.049,.741)
for y in [-.87,-1.37]:
    for z,h in [(.305,.362),(.682,.365)]: box(concrete,1.39,y,z,.049,.494,h)
for i in range(3):
    for z,h in [(1.775,.486),(2.3,.554)]:
        box(concrete,-.376+i*.819,-.31,z,.814,.042,h)
for y in [-.65,-1.29]:
    for z,h in [(1.775,.486),(2.3,.554)]:
        box(concrete,1.662,y,z,.042,.635,h)
box(white,.42,-.282,1.514,2.457,.013,.009)
box(white,1.65,-.889,1.514,.013,1.211,.009)
area((.391,-.246,1.503),(.391,-.109,.986),2.33,.025,9,(1,.72,.47))
area((1.707,-.884,1.504),(1.846,-.884,1.01),.026,1.341,6,(1,.72,.47))

# Black titanium refrigerator on the return
box(black,1.709,-2.07,1.086,.598,.89,2.146,.016)
box(black,1.377,-2.07,.037,.141,.854,.074)
for z,h in [(.765,1.43),(1.828,.657)]:
    box(fridge,1.328,-2.07,z,.108,.881,h,.012)
    box(black,1.389,-2.07,z,.016,.885,h)
    box(steel,1.272,-1.67,z,.005,.009,h-.033)
box(concrete,1.642,-2.07,2.374,.703,.895,.401)
box(concrete,1.662,-2.541,1.296,.671,.041,2.564)
box(black,1.267,-2.373,2.044,.009,.083,.061)
box(steel,1.261,-2.374,2.062,.003,.065,.006)
# Built-in oven and microwave
for z,h in [(.341,.421),(2.145,.861)]:
    box(concrete,-1.129,-.597,z,.667,.055,h)
for z,h in [(.923,.703),(1.502,.418)]:
    box(steel,-1.129,-.603,z,.665,.069,h,.006)
    box(lacquer,-1.129,-.642,z+.016,.626,.015,h-.074,.006)
    box(fridge,-1.15,-.653,z-.006,.462,.009,h*.52,.004)
    for j in range(9): box(black,-1.15,-.66,z-h*.192+h*.045*j,.454,.004,.004,0)
box(steel,-1.129,-.705,1.091,.548,.036,.027,.005)
for x in [-1.35,-.908]: box(steel,x,-.673,1.091,.025,.064,.026)
for x in [-1.341,-.917]:
    cylinder(steel,x,-.662,1.201,.029,.036,'y')
    cylinder(black,x,-.681,1.201,.024,.005,'y')
for j in range(8):
    for x in [-.88,-.852]: box(steel,x,-.659,1.396+j*.029,.014,.005,.006,0)
for i in range(4):
    x=-1.161+.021*i
    for z in [1.185,1.193,1.201]: box(steel,x,-.659,z,.009,.002,.001,0)
    box(steel,x+.005,-.659,1.193,.001,.002,.017,0)
box(concrete,-.779,-.325,1.29,.033,.65,2.58)
box(steel,-.422,-.39,1.564,.683,.305,.06)
box(black,-.422,-.546,1.566,.684,.014,.05)
for i in range(6): cylinder(steel,-.484+i*.027,-.556,1.565,.005,.005,'y')
box(lacquer,-.384,-.338,.935,.626,.46,.014,.006)
for x in [-.516,-.259]:
    for y in [-.45,-.229]:
        cylinder(fridge,x,y,.943,.086,.002)
        cylinder(lacquer,x,y,.945,.083,.002)

# Sink, mixer and ceramics
box(steel,.487,-.353,.934,.646,.416,.012,.005)
box(black,.487,-.353,.941,.614,.381,.007,.003)
cylinder(chrome,.442,-.111,1.076,.023,.299)
path(chrome,[(.442,-.111,1.182),(.564,-.281,1.249),(.564,-.281,1.213)],.013)
cylinder(chrome,.442,-.111,1.229,.016,.033)
path(chrome,[(.442,-.111,1.207),(.402,-.071,1.307)],.006)

def cup(x,y,z,mat,side=1):
    lathe(mat,x,y,z,[(0,0),(.037,0),(.043,.011),(.048,.094),(.045,.097),(.043,.093),(.039,.015),(0,.012)])
    path(mat,[(x+side*(.04+.037*math.sin(pi*i/20)),y,z+.054+.029*math.cos(pi*i/20)) for i in range(21)],.005)

for x,side in [(1.007,-1),(1.124,1)]: cup(x,-.25,.931,porcelain,side)
for x in [1.459,1.613]:
    lathe(oak,x,-.619,.931,[(0,0),(.045,0),(.048,.042),(.019,.15),(.021,.196),(.041,.233),(.035,.255),(0,.258)])
    cylinder(steel,x,-.619,1.203,.012,.031)
for i in range(3):
    box(oak,1.867-i*.058,-1.163+i*.052,1.137,.034,.25,.414-i*.041,.015).rotation_euler.y=.18
for i in range(17): box(oak,1.609,-1.141,.938+.009*i,.322,.322,.007,.003)
for i in range(12): box(brass,1.446,-1.282+.026*i,1.011,.006,.005,.154)
for y in [-1.214,-1.13,-1.052]:
    cylinder(steel,1.562,y,1.148,.028,.164)
    cylinder(black,1.562,y,1.236,.029,.017)

# Lit smoked-glass display cabinet
box(oak,-1.739,-.328,1.345,.489,.048,2.392)
for x in [-1.985,-1.489]: box(fridge,x,-.486,1.339,.026,.354,2.435)
box(warm,-1.526,-.517,1.347,.011,.022,2.329)
area((-1.546,-.517,1.343),(-1.876,-.424,1.343),.058,2.274,10,(1,.531,.197))
for i in range(7):
    z=.158+.395*i
    box(glass,-1.737,-.493,z,.467,.289,.01)
    box(fridge,-1.737,-.64,z,.465,.009,.008)
    if i==6: break
    if i%2:
        for j in range(4): lathe(porcelain,-1.795,-.491,z+.008+j*.018,[(0,0),(.082,0),(.112,.019),(.111,.025),(0,.011)])
        cup(-1.786,-.491,z+.092,porcelain)
        cup(-1.615,-.492,z+.008,porcelain,-1)
    else:
        for x in [-1.877,-1.739,-1.607]:
            lathe(glass,x,-.498,z+.006,[(0,0),(.046,0),(.046,.005),(.004,.012),(.004,.102),(.041,.114),(.054,.153),(.044,.211),(.041,.211),(.051,.154),(.037,.116),(0,.111)])
clear=material('Low reflection glazing',(.96,.95,.93),.024)
clear.node_tree.nodes.get('Principled BSDF').inputs['Transmission Weight'].default_value=1
clear.node_tree.nodes.get('Principled BSDF').inputs['IOR'].default_value=1.16
door=box(clear,-1.739,-.646,1.34,.455,.004,2.366)
door.visible_shadow=False
box(warm,-1.542,-.608,1.347,.011,.014,2.329)

for state,c in [('after',after),('before',before)]:
    if args[3] not in [state,'both']: continue
    sc.cycles.samples = samples if state=='after' else max(6,samples//2)
    before.hide_render = c != before
    after.hide_render = c != after
    for index in views:
        x = [-1.94,-1.64,-1.31,-.92,-.53][index]
        cam.location=(x,-5.24,1.267)
        target=Vector((.039,-.96,1.267))
        cam.rotation_euler=(target-Vector(cam.location)).to_track_quat('-Z','Y').to_euler()
        cam.data.lens=36
        sc.render.filepath=str(out / f'kitchen-{state}-{index}.webp')
        bpy.ops.render.render(write_still=True)
