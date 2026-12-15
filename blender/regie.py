"""
Régie de scène : console lumière réaliste, faders colorés, câbles et salle presque noire.
Script Blender headless : blender -b -P blender/regie.py
Sort : blender/regie.blend, public/assets/regie/regie.glb, blender/renders/*.png
"""

import math
import os

import bpy
from mathutils import Vector

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BLEND_PATH = os.path.join(ROOT, "blender", "regie.blend")
GLB_PATH = os.path.join(ROOT, "public", "assets", "regie", "regie.glb")
RENDER_DIR = os.path.join(ROOT, "blender", "renders")

os.makedirs(os.path.dirname(GLB_PATH), exist_ok=True)
os.makedirs(RENDER_DIR, exist_ok=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = "METRIC"


def collection(name):
    col = bpy.data.collections.new(name)
    scene.collection.children.link(col)
    return col


col_regie = collection("Regie")
col_salle = collection("Salle")
col_lumieres = collection("Lumieres")
col_cameras = collection("Cameras")


# ── Matériaux ─────────────────────────────────────────────
def material(
    name,
    color,
    metallic=0.0,
    roughness=0.5,
    emission=None,
    emission_strength=0.0,
    bump_scale=0.0,
    bump_strength=0.0,
    coat=0.0,
):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    tree = mat.node_tree
    bsdf = tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if emission is not None:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    if coat > 0:
        coat_input = bsdf.inputs.get("Coat Weight")
        if coat_input is not None:
            coat_input.default_value = coat
    if bump_strength > 0:
        noise = tree.nodes.new("ShaderNodeTexNoise")
        noise.inputs["Scale"].default_value = bump_scale
        noise.inputs["Detail"].default_value = 4.0
        noise.inputs["Roughness"].default_value = 0.6
        bump = tree.nodes.new("ShaderNodeBump")
        bump.inputs["Strength"].default_value = bump_strength
        bump.inputs["Distance"].default_value = 0.01
        tree.links.new(noise.outputs["Fac"], bump.inputs["Height"])
        tree.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


MAT_BODY = material(
    "Corps",
    (0.006, 0.006, 0.007),
    metallic=0.35,
    roughness=0.42,
    bump_scale=180,
    bump_strength=0.12,
)
MAT_CASE = material(
    "Case",
    (0.012, 0.012, 0.014),
    metallic=0.1,
    roughness=0.55,
    bump_scale=90,
    bump_strength=0.3,
)
MAT_METAL = material(
    "Metal",
    (0.016, 0.017, 0.02),
    metallic=0.7,
    roughness=0.3,
    bump_scale=220,
    bump_strength=0.08,
)
MAT_PLATE = material(
    "Plaque",
    (0.03, 0.031, 0.035),
    metallic=0.85,
    roughness=0.24,
    bump_scale=420,
    bump_strength=0.14,
)
MAT_CHROME = material(
    "Chrome",
    (0.42, 0.44, 0.47),
    metallic=1.0,
    roughness=0.18,
    bump_scale=300,
    bump_strength=0.05,
)
MAT_RUBBER = material(
    "Caoutchouc",
    (0.007, 0.007, 0.008),
    metallic=0.0,
    roughness=0.78,
    bump_scale=140,
    bump_strength=0.18,
)
MAT_FLOOR = material(
    "Sol",
    (0.004, 0.004, 0.005),
    metallic=0.05,
    roughness=0.62,
    bump_scale=25,
    bump_strength=0.35,
)
MAT_TAPE = material(
    "Gaffer",
    (0.008, 0.008, 0.009),
    metallic=0.0,
    roughness=0.9,
    bump_scale=60,
    bump_strength=0.25,
)
MAT_SCREEN = material(
    "Ecran",
    (0.008, 0.012, 0.018),
    metallic=0.0,
    roughness=0.12,
    emission=(0.015, 0.04, 0.085),
    emission_strength=0.1,
    coat=1.0,
)
MAT_LED_BLANC = material(
    "Led_Blanc",
    (0.8, 0.8, 0.75),
    roughness=0.3,
    emission=(1.0, 0.93, 0.8),
    emission_strength=0.55,
)
MAT_LABEL = material("Etiquette", (0.32, 0.32, 0.3), roughness=0.6)

PALETTE = {
    "Rouge": ((0.9, 0.16, 0.12), (0.9, 0.1, 0.06)),
    "Ambre": ((1.0, 0.62, 0.2), (1.0, 0.45, 0.08)),
    "Vert": ((0.16, 0.19, 0.17), (0.02, 0.03, 0.025)),
    "Cyan": ((0.15, 0.18, 0.2), (0.02, 0.03, 0.04)),
    "Violet": ((0.18, 0.16, 0.22), (0.02, 0.02, 0.03)),
    "Rose": ((0.2, 0.15, 0.16), (0.03, 0.02, 0.02)),
    "Gris": ((0.09, 0.09, 0.1), (0.01, 0.01, 0.01)),
}
MAT_CAPS = {}
for cap_name, (base, glow) in PALETTE.items():
    MAT_CAPS[cap_name] = material(
        f"Cap_{cap_name}",
        tuple(c * 0.08 for c in base),
        metallic=0.2,
        roughness=0.24,
        emission=glow,
        emission_strength=0.28,
        bump_scale=260,
        bump_strength=0.05,
    )


# ── Usure procédurale : arêtes frottées, poussière, micro-rayures ──
def add_wear(
    mat,
    wear_color,
    wear_rough=0.4,
    edge_range=(0.5, 0.58),
    dust_color=(0.045, 0.042, 0.038),
    dust_amount=0.45,
    dust_rough=0.88,
    edge_gain=2.4,
    scratch_strength=0.35,
    scratch_scale=70.0,
    dust_up=0.35,
):
    tree = mat.node_tree
    nodes = tree.nodes
    links = tree.links
    bsdf = nodes.get("Principled BSDF")
    base_color = bsdf.inputs["Base Color"].default_value[:]
    rough_value = bsdf.inputs["Roughness"].default_value

    geo = nodes.new("ShaderNodeNewGeometry")

    # Arêtes : pointiness + bruit pour casser la régularité
    ramp = nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = edge_range[0]
    ramp.color_ramp.elements[0].color = (0, 0, 0, 1)
    ramp.color_ramp.elements[1].position = edge_range[1]
    ramp.color_ramp.elements[1].color = (1, 1, 1, 1)
    links.new(geo.outputs["Pointiness"], ramp.inputs[0])

    edge_noise = nodes.new("ShaderNodeTexNoise")
    edge_noise.inputs["Scale"].default_value = 22.0
    edge_noise.inputs["Detail"].default_value = 6.0
    edge_mul = nodes.new("ShaderNodeMath")
    edge_mul.operation = "MULTIPLY"
    links.new(ramp.outputs["Color"], edge_mul.inputs[0])
    links.new(edge_noise.outputs["Fac"], edge_mul.inputs[1])
    edge_boost = nodes.new("ShaderNodeMath")
    edge_boost.operation = "MULTIPLY"
    edge_boost.use_clamp = True
    edge_boost.inputs[1].default_value = edge_gain
    links.new(edge_mul.outputs[0], edge_boost.inputs[0])

    mix_wear = nodes.new("ShaderNodeMixRGB")
    mix_wear.inputs[1].default_value = base_color
    mix_wear.inputs[2].default_value = (*wear_color, 1.0)
    links.new(edge_boost.outputs[0], mix_wear.inputs[0])

    # Poussière sur les faces tournées vers le haut
    sep = nodes.new("ShaderNodeSeparateXYZ")
    links.new(geo.outputs["Normal"], sep.inputs[0])
    up = nodes.new("ShaderNodeMapRange")
    up.inputs["From Min"].default_value = dust_up
    up.inputs["From Max"].default_value = 0.95
    up.inputs["To Min"].default_value = 0.0
    up.inputs["To Max"].default_value = 1.0
    links.new(sep.outputs["Z"], up.inputs["Value"])
    dust_noise = nodes.new("ShaderNodeTexNoise")
    dust_noise.inputs["Scale"].default_value = 6.0
    dust_noise.inputs["Detail"].default_value = 5.0
    dust_mul = nodes.new("ShaderNodeMath")
    dust_mul.operation = "MULTIPLY"
    links.new(up.outputs[0], dust_mul.inputs[0])
    links.new(dust_noise.outputs["Fac"], dust_mul.inputs[1])
    dust_gain = nodes.new("ShaderNodeMath")
    dust_gain.operation = "MULTIPLY"
    dust_gain.use_clamp = True
    dust_gain.inputs[1].default_value = dust_amount
    links.new(dust_mul.outputs[0], dust_gain.inputs[0])

    mix_dust = nodes.new("ShaderNodeMixRGB")
    mix_dust.inputs[2].default_value = (*dust_color, 1.0)
    links.new(mix_wear.outputs[0], mix_dust.inputs[1])
    links.new(dust_gain.outputs[0], mix_dust.inputs[0])
    links.new(mix_dust.outputs[0], bsdf.inputs["Base Color"])

    # Rugosité : l'usure brille, la poussière matifie
    mix_r1 = nodes.new("ShaderNodeMixRGB")
    mix_r1.inputs[1].default_value = (rough_value, rough_value, rough_value, 1.0)
    mix_r1.inputs[2].default_value = (wear_rough, wear_rough, wear_rough, 1.0)
    links.new(edge_boost.outputs[0], mix_r1.inputs[0])
    mix_r2 = nodes.new("ShaderNodeMixRGB")
    mix_r2.inputs[2].default_value = (dust_rough, dust_rough, dust_rough, 1.0)
    links.new(mix_r1.outputs[0], mix_r2.inputs[1])
    links.new(dust_gain.outputs[0], mix_r2.inputs[0])
    links.new(mix_r2.outputs[0], bsdf.inputs["Roughness"])

    # Micro-rayures dans la normale
    scratches = nodes.new("ShaderNodeTexNoise")
    scratches.inputs["Scale"].default_value = scratch_scale
    scratches.inputs["Detail"].default_value = 8.0
    scratches.inputs["Roughness"].default_value = 0.75
    scratch_ramp = nodes.new("ShaderNodeValToRGB")
    scratch_ramp.color_ramp.elements[0].position = 0.46
    scratch_ramp.color_ramp.elements[0].color = (0, 0, 0, 1)
    scratch_ramp.color_ramp.elements[1].position = 0.56
    scratch_ramp.color_ramp.elements[1].color = (1, 1, 1, 1)
    links.new(scratches.outputs["Fac"], scratch_ramp.inputs[0])
    bump = nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = scratch_strength
    bump.inputs["Distance"].default_value = 0.004
    links.new(scratch_ramp.outputs["Color"], bump.inputs["Height"])
    normal_input = bsdf.inputs["Normal"]
    if normal_input.is_linked:
        links.new(normal_input.links[0].from_socket, bump.inputs["Normal"])
    links.new(bump.outputs["Normal"], normal_input)


add_wear(
    MAT_CASE,
    (0.085, 0.08, 0.075),
    wear_rough=0.5,
    edge_range=(0.48, 0.56),
    dust_amount=0.7,
    scratch_strength=0.5,
)
add_wear(
    MAT_BODY,
    (0.055, 0.055, 0.058),
    wear_rough=0.38,
    edge_range=(0.49, 0.56),
    dust_amount=0.5,
    scratch_strength=0.35,
)
add_wear(
    MAT_PLATE,
    (0.11, 0.11, 0.12),
    wear_rough=0.32,
    edge_range=(0.5, 0.56),
    dust_amount=0.4,
    scratch_strength=0.45,
    scratch_scale=110.0,
)
add_wear(
    MAT_METAL,
    (0.12, 0.12, 0.13),
    wear_rough=0.42,
    edge_range=(0.5, 0.57),
    dust_amount=0.35,
    scratch_strength=0.3,
)
add_wear(
    MAT_CHROME,
    (0.16, 0.16, 0.17),
    wear_rough=0.48,
    edge_range=(0.5, 0.58),
    dust_amount=0.4,
    scratch_strength=0.3,
    scratch_scale=90.0,
)
add_wear(
    MAT_RUBBER,
    (0.02, 0.019, 0.018),
    wear_rough=0.65,
    edge_range=(0.5, 0.58),
    dust_amount=0.4,
    scratch_strength=0.25,
)
add_wear(
    MAT_FLOOR,
    (0.02, 0.019, 0.018),
    wear_rough=0.5,
    edge_range=(0.0, 0.001),
    dust_color=(0.018, 0.016, 0.015),
    dust_amount=0.55,
    scratch_strength=0.5,
    scratch_scale=35.0,
    dust_up=0.2,
)
for _cap_mat in MAT_CAPS.values():
    add_wear(
        _cap_mat,
        (0.075, 0.075, 0.078),
        wear_rough=0.5,
        edge_range=(0.5, 0.58),
        dust_amount=0.22,
        dust_rough=0.7,
        scratch_strength=0.28,
        scratch_scale=150.0,
    )


def link(obj, col):
    for c in list(obj.users_collection):
        c.objects.unlink(obj)
    col.objects.link(obj)
    return obj


def apply_bevel(obj, width, segments=3, angle=0.5):
    mod = obj.modifiers.new("Biseau", "BEVEL")
    mod.width = width
    mod.segments = segments
    mod.limit_method = "ANGLE"
    mod.angle_limit = angle
    return obj


def shade_smooth(obj):
    for poly in obj.data.polygons:
        poly.use_smooth = True


def add_cube(
    name, size, location, mat, col=col_regie, bevel=0.0, rotation=(0, 0, 0), segments=3
):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=location, rotation=rotation)
    obj = bpy.context.object
    obj.name = name
    obj.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.data.materials.append(mat)
    if bevel > 0:
        apply_bevel(obj, bevel, segments)
    link(obj, col)
    return obj


def add_cylinder(
    name,
    radius,
    depth,
    location,
    mat,
    col=col_regie,
    rotation=(0, 0, 0),
    vertices=32,
    bevel=0.0,
):
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=vertices,
        radius=radius,
        depth=depth,
        location=location,
        rotation=rotation,
    )
    obj = bpy.context.object
    obj.name = name
    obj.data.materials.append(mat)
    if bevel > 0:
        apply_bevel(obj, bevel, 2)
    shade_smooth(obj)
    link(obj, col)
    return obj


def add_sphere(name, radius, location, mat, col=col_regie, segments=16):
    bpy.ops.mesh.primitive_uv_sphere_add(
        segments=segments,
        ring_count=max(8, segments // 2),
        radius=radius,
        location=location,
    )
    obj = bpy.context.object
    obj.name = name
    obj.data.materials.append(mat)
    shade_smooth(obj)
    link(obj, col)
    return obj


def add_curve(name, points, depth, mat, col=col_regie, resolution=16, poly=False):
    curve = bpy.data.curves.new(name, "CURVE")
    curve.dimensions = "3D"
    curve.bevel_depth = depth
    curve.bevel_resolution = 5
    curve.resolution_u = resolution
    curve.use_fill_caps = True
    spline = curve.splines.new("POLY" if poly else "BEZIER")
    if poly:
        spline.points.add(len(points) - 1)
        for i, co in enumerate(points):
            spline.points[i].co = (*co, 1.0)
    else:
        spline.bezier_points.add(len(points) - 1)
        for i, co in enumerate(points):
            point = spline.bezier_points[i]
            point.co = co
            point.handle_left_type = "AUTO"
            point.handle_right_type = "AUTO"
    obj = bpy.data.objects.new(name, curve)
    obj.data.materials.append(mat)
    col.objects.link(obj)
    return obj


def add_text(
    name,
    body,
    size,
    location,
    mat=MAT_LABEL,
    rotation=(0, 0, 0),
    extrude=0.0004,
    align="CENTER",
):
    curve = bpy.data.curves.new(name, "FONT")
    curve.body = body
    curve.size = size
    curve.extrude = extrude
    curve.align_x = align
    curve.align_y = "CENTER"
    obj = bpy.data.objects.new(name, curve)
    obj.location = location
    obj.rotation_euler = rotation
    obj.data.materials.append(mat)
    col_regie.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.convert(target="MESH")
    obj = bpy.context.object
    obj.select_set(False)
    return obj


# ── Le flight case ────────────────────────────────────────
add_cube("Case", (1.34, 0.78, 0.72), (0, 0.02, 0.36), MAT_CASE, bevel=0.02, segments=2)
# Cornières alu haut et bas
for z in (0.01, 0.72):
    add_cube(
        f"Case_Corniere_Avant_{z}",
        (1.37, 0.028, 0.032),
        (0, -0.375, z),
        MAT_METAL,
        bevel=0.006,
        segments=2,
    )
    add_cube(
        f"Case_Corniere_Arriere_{z}",
        (1.37, 0.028, 0.032),
        (0, 0.415, z),
        MAT_METAL,
        bevel=0.006,
        segments=2,
    )
    for sx in (-1, 1):
        add_cube(
            f"Case_Corniere_Cote_{sx}_{z}",
            (0.028, 0.81, 0.032),
            (sx * 0.68, 0.02, z),
            MAT_METAL,
            bevel=0.006,
            segments=2,
        )
# Rivets sur les cornières
for i in range(11):
    x = -0.62 + i * 0.124
    for z in (0.01, 0.72):
        add_sphere(f"Rivet_Av_{i}_{z}", 0.0045, (x, -0.391, z), MAT_CHROME, segments=8)
        add_sphere(f"Rivet_Ar_{i}_{z}", 0.0045, (x, 0.431, z), MAT_CHROME, segments=8)
# Coins boule
for sx in (-1, 1):
    for sy in (-1, 1):
        for z in (0.01, 0.72):
            add_cube(
                f"Coin_{sx}_{sy}_{z}",
                (0.085, 0.085, 0.085),
                (sx * 0.646, 0.02 + sy * 0.372, z),
                MAT_CHROME,
                bevel=0.024,
                segments=4,
            )
# Fermoirs papillon
for sx in (-0.35, 0.35):
    add_cube(
        f"Fermoir_{sx}_Plaque",
        (0.12, 0.012, 0.09),
        (sx, -0.398, 0.63),
        MAT_METAL,
        bevel=0.004,
        segments=2,
    )
    add_cube(
        f"Fermoir_{sx}_Boucle",
        (0.07, 0.02, 0.045),
        (sx, -0.405, 0.635),
        MAT_CHROME,
        bevel=0.006,
        segments=3,
    )
    add_sphere(f"Fermoir_{sx}_Axe", 0.012, (sx, -0.412, 0.665), MAT_CHROME, segments=12)
# Traces de gaffer usé sur le flight case
for i, (x, z, rot, w) in enumerate(
    [
        (-0.14, 0.55, 0.12, 0.16),
        (0.08, 0.47, -0.07, 0.12),
        (-0.56, 0.5, 0.04, 0.1),
        (0.55, 0.58, -0.1, 0.14),
    ]
):
    add_cube(
        f"Gaffer_Case_{i + 1}",
        (w, 0.002, 0.032),
        (x, -0.3915, z),
        MAT_TAPE,
        bevel=0.001,
        rotation=(0, 0, rot),
    )
# Etiquette arrachée sur le dessus du case
add_cube(
    "Etiquette_Case_Reste",
    (0.13, 0.002, 0.05),
    (0.5, -0.2, 0.735),
    MAT_LABEL,
    bevel=0.0008,
    rotation=(0, 0, 0.16),
)

# Poignées latérales
for sx in (-1, 1):
    for sy in (-0.16, 0.16):
        add_cylinder(
            f"Poignee_{sx}_{sy}_Plot",
            0.022,
            0.02,
            (sx * 0.678, 0.02 + sy, 0.4),
            MAT_METAL,
            rotation=(0, math.radians(90), 0),
            bevel=0.004,
        )
    add_curve(
        f"Poignee_{sx}",
        [
            (sx * 0.695, -0.04, 0.4),
            (sx * 0.74, 0.02 + -0.04, 0.4),
            (sx * 0.74, 0.02 + 0.04, 0.4),
            (sx * 0.695, 0.08, 0.4),
        ],
        0.011,
        MAT_RUBBER,
    )

# ── La console ────────────────────────────────────────────
add_cube(
    "Console_Corps",
    (1.22, 0.62, 0.09),
    (0, 0.0, 0.825),
    MAT_BODY,
    bevel=0.026,
    segments=4,
)
add_cube(
    "Console_Plaque",
    (1.16, 0.56, 0.012),
    (0, 0.0, 0.872),
    MAT_PLATE,
    bevel=0.006,
    segments=3,
)
TOP = 0.878

# Rebord avant et vis de plaque
add_cube(
    "Console_Rebord",
    (1.1, 0.04, 0.022),
    (0, -0.285, 0.86),
    MAT_BODY,
    bevel=0.009,
    segments=3,
)
for sx in (-1, 1):
    for sy in (-1, 1):
        head = add_cylinder(
            f"Vis_Plaque_{sx}_{sy}",
            0.012,
            0.005,
            (sx * 0.55, sy * 0.255, TOP + 0.0025),
            MAT_CHROME,
            vertices=24,
            bevel=0.002,
        )
        add_cube(
            f"Vis_Plaque_{sx}_{sy}_Fente",
            (0.016, 0.0025, 0.0015),
            (sx * 0.55, sy * 0.255, TOP + 0.0055),
            MAT_RUBBER,
            rotation=(0, 0, 0.6),
        )

# Cadres de bancs de faders (plaque rapportée)
for bank in range(2):
    cx = -0.41 + bank * 0.27
    add_cube(
        f"Banc_{bank + 1}_Cadre",
        (0.3, 0.34, 0.004),
        (cx, 0.0, TOP + 0.001),
        MAT_METAL,
        bevel=0.006,
        segments=2,
    )
    for sx in (-1, 1):
        for sy in (-1, 1):
            add_sphere(
                f"Banc_{bank + 1}_Vis_{sx}_{sy}",
                0.006,
                (cx + sx * 0.136, sy * 0.156, TOP + 0.0035),
                MAT_CHROME,
                segments=10,
            )

# Faders : deux bancs de 5, capuchons colorés
palette_cycle = [
    "Rouge",
    "Ambre",
    "Vert",
    "Cyan",
    "Violet",
    "Rose",
    "Rouge",
    "Ambre",
    "Vert",
    "Cyan",
]
cap_positions = [0.42, 0.72, 0.3, 0.58, 0.8, 0.25, 0.65, 0.48, 0.75, 0.36]
fader_index = 0
for bank in range(2):
    bank_x = -0.49 + bank * 0.25
    for i in range(5):
        fader_index += 1
        x = bank_x + i * 0.055
        # Fente et rails
        add_cube(
            f"Fader_{fader_index:02d}_Fente",
            (0.007, 0.25, 0.003),
            (x, 0.01, TOP + 0.003),
            MAT_RUBBER,
            bevel=0.001,
        )
        for sx in (-1, 1):
            add_cube(
                f"Fader_{fader_index:02d}_Rail_{sx}",
                (0.0025, 0.25, 0.005),
                (x + sx * 0.0055, 0.01, TOP + 0.003),
                MAT_CHROME,
            )
        # Graduations de part et d'autre
        for tick in range(11):
            y_tick = -0.115 + tick * 0.025
            long = tick in (0, 5, 10)
            for sx in (-1, 1):
                add_cube(
                    f"Fader_{fader_index:02d}_Grad_{tick}_{sx}",
                    (0.009 if long else 0.005, 0.0016, 0.0016),
                    (x + sx * 0.024, y_tick, TOP + 0.0025),
                    MAT_CHROME if long else MAT_LABEL,
                )
        # Etiquette de canal
        add_text(
            f"Fader_{fader_index:02d}_Label",
            f"{fader_index:02d}",
            0.016,
            (x, -0.155, TOP + 0.0025),
            MAT_LABEL,
        )
        # Capuchon : embase sombre, corps coloré, face supérieure
        y = 0.01 - 0.11 + cap_positions[fader_index - 1] * 0.22
        add_cube(
            f"Fader_{fader_index:02d}_Base",
            (0.034, 0.014, 0.008),
            (x, y, TOP + 0.007),
            MAT_BODY,
            bevel=0.002,
            segments=2,
        )
        add_cube(
            f"Fader_{fader_index:02d}_Cap",
            (0.04, 0.019, 0.02),
            (x, y, TOP + 0.019),
            MAT_CAPS[palette_cycle[fader_index - 1]],
            bevel=0.005,
            segments=4,
        )
        add_cube(
            f"Fader_{fader_index:02d}_Repere",
            (0.024, 0.0035, 0.0016),
            (x, y, TOP + 0.0305),
            MAT_LED_BLANC,
            bevel=0.0008,
        )

# Potentiomètres rotatifs : à droite des faders, deux rangées de 4
for row in range(2):
    for i in range(4):
        idx = row * 4 + i + 1
        x = 0.3 + i * 0.066
        y = -0.17 + row * 0.1
        add_cylinder(
            f"Potar_{idx:02d}_Bague",
            0.019,
            0.004,
            (x, y, TOP + 0.002),
            MAT_CHROME,
            vertices=32,
            bevel=0.001,
        )
        add_cylinder(
            f"Potar_{idx:02d}_Corps",
            0.015,
            0.02,
            (x, y, TOP + 0.012),
            MAT_BODY,
            vertices=32,
            bevel=0.003,
        )
        add_cylinder(
            f"Potar_{idx:02d}_Chapeau",
            0.013,
            0.006,
            (x, y, TOP + 0.024),
            MAT_METAL,
            vertices=32,
            bevel=0.003,
        )
        add_cube(
            f"Potar_{idx:02d}_Index",
            (0.0025, 0.011, 0.002),
            (x, y - 0.004, TOP + 0.0275),
            MAT_LED_BLANC,
            rotation=(0, 0, 0.4),
        )
add_text("Potar_Label", "ENCODEURS", 0.012, (0.399, -0.225, TOP + 0.0025), MAT_LABEL)

# Touches de page entre l'afficheur et l'écran
for i in range(8):
    kx = -0.2 + i * 0.042
    mat = MAT_CAPS["Rouge" if i in (0, 7) else "Ambre" if i in (2, 5) else "Gris"]
    add_cube(f"Touche_Page_{i + 1:02d}_Cadre", (0.032, 0.02, 0.004), (kx, 0.228, TOP + 0.002), MAT_BODY, bevel=0.0015, segments=2)
    add_cube(f"Touche_Page_{i + 1:02d}", (0.024, 0.013, 0.007), (kx, 0.228, TOP + 0.006), mat, bevel=0.002, segments=3)
add_text("Touche_Page_Label", "PAGES", 0.011, (-0.06, 0.27, TOP + 0.0025), MAT_LABEL)

# Gaffer écrit à la main sur le flight case
add_cube("Gaffer_Label_Fond", (0.17, 0.04, 0.002), (0.36, -0.346, 0.7372), MAT_TAPE, bevel=0.001)
add_text("Gaffer_Label", "CH 1-10", 0.02, (0.36, -0.346, 0.7388), MAT_LABEL)

# Rangée de boutons rétroéclairés devant les faders
bouton_palette = ["Rouge", "Ambre", "Gris", "Ambre", "Gris", "Gris", "Rouge", "Ambre", "Gris", "Ambre"]
for i in range(10):
    x = -0.49 + i * 0.084
    mat = MAT_CAPS[bouton_palette[i % len(bouton_palette)]]
    add_cube(
        f"Bouton_{i + 1:02d}_Cadre",
        (0.036, 0.028, 0.005),
        (x, -0.235, TOP + 0.002),
        MAT_BODY,
        bevel=0.002,
        segments=2,
    )
    add_cube(
        f"Bouton_{i + 1:02d}",
        (0.026, 0.018, 0.009),
        (x, -0.235, TOP + 0.0075),
        mat,
        bevel=0.003,
        segments=3,
    )

# Marque et mention discrètes
add_text(
    "Marque",
    "REGIE",
    0.022,
    (0.36, 0.285, TOP + 0.0),
    MAT_LABEL,
    rotation=(math.radians(-24), 0, 0),
)
add_text(
    "Sous_Marque",
    "LUMIERES  /  10 CANAUX",
    0.011,
    (0.36, 0.278, 0.887),
    MAT_LABEL,
    rotation=(math.radians(-24), 0, 0),
)

# Écran principal incliné à l'arrière droit
screen_rot = (math.radians(-24), 0, 0)
add_cube(
    "Ecran_Cadre",
    (0.44, 0.034, 0.21),
    (0.36, 0.238, 0.945),
    MAT_BODY,
    bevel=0.014,
    segments=3,
    rotation=screen_rot,
)
add_cube(
    "Ecran_Dalle",
    (0.4, 0.008, 0.17),
    (0.36, 0.222, 0.947),
    MAT_SCREEN,
    bevel=0.004,
    segments=2,
    rotation=screen_rot,
)
for row in range(3):
    for col_i in range(7):
        level = 0.3 + 0.1 * ((row * 3 + col_i) % 5)
        mat = material(
            f"Ecran_Barre_{row}_{col_i}",
            (0.02, 0.02, 0.03),
            emission=(0.4, 0.75, 1.0) if (row + col_i) % 3 else (1.0, 0.6, 0.25),
            emission_strength=0.7,
        )
        add_cube(
            f"Ecran_Barre_{row}_{col_i}",
            (0.04 * level, 0.004, 0.014),
            (0.205 + col_i * 0.052, 0.217 - row * 0.004, 0.992 - row * 0.047),
            mat,
            bevel=0.0015,
            segments=2,
            rotation=screen_rot,
        )
        # Fine ligne de niveau sous chaque barre
        add_cube(
            f"Ecran_Ligne_{row}_{col_i}",
            (0.036, 0.003, 0.002),
            (0.205 + col_i * 0.052, 0.2175 - row * 0.004, 0.978 - row * 0.047),
            mat,
            rotation=screen_rot,
        )

# Petit afficheur à gauche
add_cube(
    "Afficheur_Cadre",
    (0.26, 0.018, 0.1),
    (-0.42, 0.245, 0.905),
    MAT_BODY,
    bevel=0.009,
    segments=3,
    rotation=screen_rot,
)
add_cube(
    "Afficheur_Dalle",
    (0.225, 0.005, 0.068),
    (-0.42, 0.233, 0.907),
    MAT_SCREEN,
    bevel=0.003,
    segments=2,
    rotation=screen_rot,
)
for i in range(3):
    add_cube(
        f"Afficheur_Trait_{i}",
        (0.06 - i * 0.012, 0.003, 0.005),
        (-0.5 + (0.06 - i * 0.012) / 2, 0.229, 0.922 - i * 0.016),
        MAT_LED_BLANC,
        rotation=screen_rot,
    )

# Plaque de connecteurs à l'arrière
add_cube(
    "Connecteurs_Plaque",
    (1.0, 0.014, 0.07),
    (0, 0.312, 0.79),
    MAT_METAL,
    bevel=0.004,
    segments=2,
)
for i in range(6):
    x = -0.375 + i * 0.15
    add_cylinder(
        f"Connecteur_Prise_{i + 1:02d}",
        0.024,
        0.03,
        (x, 0.325, 0.79),
        MAT_CHROME,
        rotation=(math.radians(90), 0, 0),
        vertices=24,
        bevel=0.004,
    )
    add_cylinder(
        f"Connecteur_Prise_{i + 1:02d}_Centre",
        0.015,
        0.032,
        (x, 0.329, 0.79),
        MAT_RUBBER,
        rotation=(math.radians(90), 0, 0),
        vertices=20,
    )

# Lampe col-de-cygne posée à gauche
LAMP_X, LAMP_Y = -0.63, 0.34
add_cylinder("Lampe_Base", 0.045, 0.05, (LAMP_X, LAMP_Y, 0.775), MAT_BODY, bevel=0.006)
add_cylinder(
    "Lampe_Base_Bague", 0.032, 0.02, (LAMP_X, LAMP_Y, 0.808), MAT_CHROME, bevel=0.004
)
add_curve(
    "Lampe_Bras",
    [
        (LAMP_X, LAMP_Y, 0.81),
        (LAMP_X - 0.02, LAMP_Y - 0.04, 1.05),
        (LAMP_X - 0.06, LAMP_Y - 0.12, 1.28),
        (LAMP_X + 0.02, LAMP_Y - 0.24, 1.36),
        (LAMP_X + 0.14, LAMP_Y - 0.32, 1.3),
    ],
    0.008,
    MAT_METAL,
)
lamp_head_rot = (math.radians(70), 0, math.radians(35))
add_cylinder(
    "Lampe_Tete",
    0.036,
    0.11,
    (LAMP_X + 0.2, LAMP_Y - 0.375, 1.24),
    MAT_BODY,
    rotation=lamp_head_rot,
    bevel=0.008,
)
add_cylinder(
    "Lampe_Lentille",
    0.034,
    0.006,
    (LAMP_X + 0.235, LAMP_Y - 0.398, 1.2),
    MAT_LED_BLANC,
    rotation=lamp_head_rot,
    bevel=0.004,
)

# ── Les câbles ────────────────────────────────────────────
cables = [
    [
        (-0.375, 0.33, 0.79),
        (-0.39, 0.45, 0.76),
        (-0.52, 0.55, 0.2),
        (-0.7, 0.62, 0.02),
        (-0.95, 0.82, 0.016),
        (-1.2, 1.02, 0.016),
        (-1.5, 0.98, 0.016),
    ],
    [
        (-0.225, 0.33, 0.79),
        (-0.24, 0.46, 0.73),
        (-0.2, 0.6, 0.14),
        (-0.14, 0.83, 0.017),
        (-0.32, 1.14, 0.017),
        (-0.62, 1.28, 0.017),
        (-0.9, 1.5, 0.017),
    ],
    [
        (-0.075, 0.33, 0.79),
        (-0.06, 0.5, 0.65),
        (0.05, 0.62, 0.1),
        (0.18, 0.9, 0.016),
        (0.45, 1.18, 0.016),
        (0.8, 1.24, 0.016),
        (1.05, 1.5, 0.016),
    ],
    [
        (0.075, 0.33, 0.79),
        (0.1, 0.47, 0.7),
        (0.24, 0.58, 0.09),
        (0.48, 0.78, 0.016),
        (0.62, 0.96, 0.016),
        (0.42, 1.2, 0.016),
        (0.5, 1.55, 0.016),
    ],
    [
        (0.225, 0.33, 0.79),
        (0.26, 0.46, 0.68),
        (0.42, 0.56, 0.1),
        (0.64, 0.72, 0.017),
        (0.86, 0.86, 0.017),
        (1.12, 0.88, 0.017),
        (1.36, 1.04, 0.017),
    ],
    [
        (0.375, 0.33, 0.79),
        (0.44, 0.44, 0.7),
        (0.62, 0.45, 0.12),
        (0.82, 0.5, 0.016),
        (1.06, 0.4, 0.016),
        (1.32, 0.48, 0.016),
        (1.6, 0.7, 0.016),
    ],
    [
        (-0.5, 0.3, 0.78),
        (-0.62, 0.42, 0.66),
        (-0.78, 0.34, 0.12),
        (-0.95, 0.42, 0.016),
        (-1.24, 0.36, 0.016),
        (-1.52, 0.5, 0.016),
    ],
    [
        (0.5, 0.3, 0.78),
        (0.58, 0.38, 0.64),
        (0.72, 0.32, 0.14),
        (0.9, 0.28, 0.016),
        (1.15, 0.14, 0.016),
        (1.45, 0.18, 0.016),
    ],
]
for idx, pts in enumerate(cables, start=1):
    add_curve(f"Cable_{idx:02d}", pts, 0.0115, MAT_RUBBER)
# Serre-câbles en gaffer au sol
for i, (x, y, rot) in enumerate(
    [(-0.62, 0.57, 0.5), (0.2, 0.84, 0.9), (0.68, 0.73, 0.4), (0.96, 0.45, 1.1)]
):
    add_cube(
        f"Gaffer_{i + 1}",
        (0.11, 0.035, 0.003),
        (x, y, 0.015),
        MAT_TAPE,
        bevel=0.001,
        rotation=(0, 0, rot),
    )

# Connecteurs XLR au bout de deux câbles
for idx, (x, y) in enumerate([(-1.5, 0.98), (1.05, 1.5)]):
    add_cylinder(
        f"Connecteur_{idx + 1}_Corps",
        0.019,
        0.1,
        (x, y, 0.03),
        MAT_METAL,
        rotation=(math.radians(90), 0, 0),
        bevel=0.004,
    )
    add_cylinder(
        f"Connecteur_{idx + 1}_Bague",
        0.021,
        0.02,
        (x, y - 0.04, 0.03),
        MAT_CHROME,
        rotation=(math.radians(90), 0, 0),
        bevel=0.003,
    )
    add_cylinder(
        f"Connecteur_{idx + 1}_Broches",
        0.011,
        0.014,
        (x, y + 0.055, 0.03),
        MAT_CHROME,
        rotation=(math.radians(90), 0, 0),
    )

# Bobine de câble au sol
coil_pts = []
turns = 3.6
segments = 180
cx, cy, r = 0.78, 0.78, 0.15
for i in range(segments + 1):
    t = i / segments
    angle = t * turns * 2 * math.pi
    coil_pts.append(
        (cx + math.cos(angle) * r, cy + math.sin(angle) * r, 0.017 + t * 0.088)
    )
add_curve("Cable_Bobine", coil_pts, 0.0115, MAT_RUBBER, poly=True)
# Queue de la bobine
add_curve(
    "Cable_Bobine_Queue",
    [
        (cx + r, cy, 0.018),
        (cx + 0.18, cy - 0.02, 0.016),
        (cx + 0.3, cy - 0.12, 0.016),
        (cx + 0.46, cy - 0.14, 0.016),
    ],
    0.0115,
    MAT_RUBBER,
)

# ── La salle ──────────────────────────────────────────────
bpy.ops.mesh.primitive_plane_add(size=16, location=(0, 0, 0))
floor = bpy.context.object
floor.name = "Sol"
floor.data.materials.append(MAT_FLOOR)
link(floor, col_salle)

# Structure alu au fond
for i, x in enumerate((-2.2, 2.2)):
    add_cylinder(
        f"Truss_Pied_{i + 1}",
        0.035,
        3.0,
        (x, 2.2, 1.5),
        MAT_BODY,
        col=col_salle,
        vertices=12,
    )
add_cylinder(
    "Truss_Barre",
    0.035,
    4.8,
    (0, 2.2, 2.9),
    MAT_BODY,
    col=col_salle,
    rotation=(0, math.radians(90), 0),
    vertices=12,
)

# Deux projecteurs suspendus, lentille allumée
MAT_LENTILLE = material(
    "Lentille",
    (0.9, 0.82, 0.7),
    roughness=0.15,
    emission=(1.0, 0.78, 0.55),
    emission_strength=2.2,
)
for i, x in enumerate((-0.9, 0.9)):
    rot = (math.radians(28), 0, 0)
    add_cylinder(
        f"Projecteur_{i + 1}_Corps",
        0.11,
        0.3,
        (x, 2.16, 2.72),
        MAT_BODY,
        col=col_salle,
        rotation=rot,
        bevel=0.02,
    )
    add_cylinder(
        f"Projecteur_{i + 1}_Lentille",
        0.095,
        0.012,
        (x, 2.095, 2.575),
        MAT_LENTILLE,
        col=col_salle,
        rotation=rot,
    )


# ── Lumières (rendu seulement, non exportées) ─────────────
def add_light(
    name,
    kind,
    location,
    energy,
    color=(1, 1, 1),
    size=0.5,
    rotation=(0, 0, 0),
    radius=0.05,
):
    data = bpy.data.lights.new(name, kind)
    data.energy = energy
    data.color = color
    if kind == "AREA":
        data.size = size
    if kind == "SPOT":
        data.spot_size = size
        data.spot_blend = 0.4
        data.shadow_soft_size = radius
    if kind == "POINT":
        data.shadow_soft_size = radius
    obj = bpy.data.objects.new(name, data)
    obj.location = location
    obj.rotation_euler = rotation
    col_lumieres.objects.link(obj)
    return obj


# Lampe col-de-cygne : le seul vrai éclairage sur la console, chaud et serré
lamp_target = Vector((0.05, 0.02, 0.9))
lamp_pos = Vector((LAMP_X + 0.235, LAMP_Y - 0.398, 1.2))
lamp_rot = (lamp_target - lamp_pos).to_track_quat("-Z", "Y").to_euler()
add_light(
    "Lampe_Spot",
    "SPOT",
    lamp_pos,
    7.0,
    (1.0, 0.72, 0.48),
    size=math.radians(78),
    rotation=lamp_rot,
    radius=0.04,
)

# Contres très bas : liserés rouge et bleu pour deviner les volumes
add_light(
    "Contre_Rouge",
    "AREA",
    (-1.8, 1.4, 1.6),
    14,
    (1.0, 0.12, 0.08),
    size=0.7,
    rotation=(math.radians(70), 0, math.radians(-130)),
)
add_light(
    "Contre_Bleu",
    "AREA",
    (1.7, 1.5, 1.7),
    14,
    (0.1, 0.3, 1.0),
    size=0.7,
    rotation=(math.radians(70), 0, math.radians(130)),
)
add_light(
    "Remplissage",
    "AREA",
    (0.2, -1.8, 1.4),
    1.0,
    (0.5, 0.62, 1.0),
    size=1.4,
    rotation=(math.radians(75), 0, 0),
)

# Faisceaux des projecteurs du fond, très discrets
for i, x in enumerate((-0.9, 0.9)):
    add_light(
        f"Projecteur_{i + 1}_Faisceau",
        "SPOT",
        (x, 2.0, 2.5),
        4.0,
        (1.0, 0.8, 0.6),
        size=math.radians(34),
        rotation=(math.radians(-115), 0, 0),
        radius=0.08,
    )

world = bpy.data.worlds.new("Monde")
world.use_nodes = True
world.node_tree.nodes["Background"].inputs["Color"].default_value = (
    0.004,
    0.004,
    0.006,
    1,
)
world.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.03
scene.world = world

# Haze léger pour les faisceaux
haze_mat = bpy.data.materials.new("Haze")
haze_mat.use_nodes = True
haze_nodes = haze_mat.node_tree.nodes
haze_nodes.remove(haze_nodes.get("Principled BSDF"))
haze_scatter = haze_nodes.new("ShaderNodeVolumeScatter")
haze_scatter.inputs["Color"].default_value = (1, 1, 1, 1)
haze_scatter.inputs["Density"].default_value = 0.012
haze_scatter.inputs["Anisotropy"].default_value = 0.35
haze_mat.node_tree.links.new(
    haze_scatter.outputs["Volume"], haze_nodes.get("Material Output").inputs["Volume"]
)
bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 1.5, 1.6))
haze = bpy.context.object
haze.name = "Haze"
haze.scale = (7, 5, 3.2)
haze.data.materials.append(haze_mat)
haze.visible_shadow = False
haze.visible_diffuse = False
haze.visible_glossy = False
link(haze, col_lumieres)


# ── Caméras ───────────────────────────────────────────────
def look_at(obj, target):
    direction = Vector(target) - obj.location
    obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()


def add_camera(name, location, target, focal, fstop=2.4):
    data = bpy.data.cameras.new(name)
    data.lens = focal
    data.dof.use_dof = True
    data.dof.focus_distance = (Vector(target) - Vector(location)).length
    data.dof.aperture_fstop = fstop
    obj = bpy.data.objects.new(name, data)
    obj.location = location
    look_at(obj, target)
    col_cameras.objects.link(obj)
    return obj


cam_main = add_camera(
    "Camera_Regie", (1.08, -1.62, 1.78), (0.02, 0.06, 0.9), 46, fstop=2.8
)
cam_top = add_camera(
    "Camera_Plongee", (0.1, -0.28, 2.35), (0.0, 0.04, 0.92), 42, fstop=4.0
)
cam_salle = add_camera("Camera_Salle", (0.0, -2.6, 1.05), (0, 0.8, 1.35), 30, fstop=4.0)
scene.camera = cam_main

# ── Rendu ─────────────────────────────────────────────────
scene.render.engine = "CYCLES"
scene.cycles.device = "CPU"
scene.cycles.samples = 40
scene.cycles.use_denoising = True
scene.render.resolution_x = 1280
scene.render.resolution_y = 720
scene.render.image_settings.file_format = "PNG"
scene.view_settings.view_transform = "Standard"
scene.view_settings.exposure = -0.2

scene.render.film_transparent = False

# Sauvegarde du .blend
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=BLEND_PATH)

# Export GLB pour le web (sans lumières, caméras ni volume).
# Les nœuds d'usure ne sont pas compris par glTF : on débranche Base Color et
# Rugosité le temps de l'export pour que les couleurs de base partent bien.
col_lumieres.objects.unlink(haze)
for obj in col_lumieres.objects:
    obj.hide_set(True)
saved_links = []
for mat in bpy.data.materials:
    if mat.node_tree is None:
        continue
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf is None:
        continue
    for socket_name in ("Base Color", "Roughness"):
        socket = bsdf.inputs.get(socket_name)
        if socket is not None and socket.is_linked:
            source = socket.links[0].from_socket
            mat.node_tree.links.remove(socket.links[0])
            saved_links.append((mat.node_tree, source, socket))
bpy.ops.export_scene.gltf(
    filepath=GLB_PATH,
    export_format="GLB",
    export_apply=True,
    export_lights=False,
    export_cameras=False,
    export_yup=True,
)
for tree, source, socket in saved_links:
    tree.links.new(source, socket)
for obj in col_lumieres.objects:
    obj.hide_set(False)
col_lumieres.objects.link(haze)

if os.environ.get("REGIE_SKIP_RENDERS") != "1":
    for name, cam in [("regie-1", cam_main), ("regie-2", cam_top)]:
        scene.camera = cam
        scene.render.filepath = os.path.join(RENDER_DIR, f"{name}.png")
        bpy.ops.render.render(write_still=True)

print("TERMINE", BLEND_PATH, GLB_PATH)
