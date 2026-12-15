"""
Régie de scène : console lumière avec faders colorés, câbles et salle.
Script Blender headless : blender -b -P blender/regie.py
Sort : blender/regie.blend, public/assets/regie/regie.glb, blender/renders/*.png
"""

import math
import os
import sys

import bpy
from mathutils import Vector

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BLEND_PATH = os.path.join(ROOT, "blender", "regie.blend")
GLB_PATH = os.path.join(ROOT, "public", "assets", "regie", "regie.glb")
RENDER_DIR = os.path.join(ROOT, "blender", "renders")

os.makedirs(os.path.dirname(GLB_PATH), exist_ok=True)
os.makedirs(RENDER_DIR, exist_ok=True)

# Scène neuve
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = "METRIC"


# Collections
def collection(name):
    col = bpy.data.collections.new(name)
    scene.collection.children.link(col)
    return col


col_regie = collection("Regie")
col_salle = collection("Salle")
col_lumieres = collection("Lumieres")
col_cameras = collection("Cameras")


# Matériaux
def material(
    name, color, metallic=0.0, roughness=0.5, emission=None, emission_strength=0.0
):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if emission is not None:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


MAT_BODY = material("Corps", (0.009, 0.009, 0.01), metallic=0.35, roughness=0.45)
MAT_METAL = material("Metal", (0.02, 0.021, 0.023), metallic=0.7, roughness=0.32)
MAT_CHROME = material("Chrome", (0.5, 0.52, 0.55), metallic=1.0, roughness=0.22)
MAT_RUBBER = material("Caoutchouc", (0.009, 0.009, 0.01), metallic=0.0, roughness=0.82)
MAT_FLOOR = material("Sol", (0.006, 0.006, 0.007), metallic=0.1, roughness=0.7)
MAT_SCREEN = material(
    "Ecran",
    (0.01, 0.014, 0.022),
    metallic=0.0,
    roughness=0.25,
    emission=(0.02, 0.05, 0.11),
    emission_strength=0.12,
)

PALETTE = {
    "Rouge": ((0.9, 0.21, 0.17), (0.9, 0.15, 0.1)),
    "Ambre": ((1.0, 0.7, 0.28), (1.0, 0.55, 0.12)),
    "Vert": ((0.72, 0.89, 0.63), (0.45, 0.9, 0.35)),
    "Cyan": ((0.48, 0.84, 1.0), (0.25, 0.75, 1.0)),
    "Violet": ((0.72, 0.61, 1.0), (0.5, 0.35, 1.0)),
    "Rose": ((1.0, 0.44, 0.65), (1.0, 0.25, 0.55)),
}
MAT_CAPS = {}
for name, (base, glow) in PALETTE.items():
    MAT_CAPS[name] = material(
        f"Cap_{name}",
        tuple(c * 0.18 for c in base),
        metallic=0.15,
        roughness=0.32,
        emission=glow,
        emission_strength=0.35,
    )

MAT_LED_BLANC = material(
    "Led_Blanc",
    (0.9, 0.9, 0.85),
    roughness=0.3,
    emission=(1.0, 0.95, 0.85),
    emission_strength=0.8,
)


def link(obj, col):
    for c in list(obj.users_collection):
        c.objects.unlink(obj)
    col.objects.link(obj)
    return obj


def add_cube(name, size, location, mat, col=col_regie, bevel=0.0, rotation=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=location, rotation=rotation)
    obj = bpy.context.object
    obj.name = name
    obj.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.data.materials.append(mat)
    if bevel > 0:
        mod = obj.modifiers.new("Biseau", "BEVEL")
        mod.width = bevel
        mod.segments = 3
        mod.limit_method = "ANGLE"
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
        mod = obj.modifiers.new("Biseau", "BEVEL")
        mod.width = bevel
        mod.segments = 2
        mod.limit_method = "ANGLE"
    link(obj, col)
    return obj


def add_curve(name, points, depth, mat, col=col_regie, tilt=None, resolution=12):
    curve = bpy.data.curves.new(name, "CURVE")
    curve.dimensions = "3D"
    curve.bevel_depth = depth
    curve.bevel_resolution = 4
    curve.resolution_u = resolution
    curve.use_fill_caps = True
    spline = curve.splines.new("BEZIER")
    spline.bezier_points.add(len(points) - 1)
    for i, co in enumerate(points):
        point = spline.bezier_points[i]
        point.co = co
        point.handle_left_type = "AUTO"
        point.handle_right_type = "AUTO"
        if tilt is not None:
            point.tilt = tilt
    obj = bpy.data.objects.new(name, curve)
    obj.data.materials.append(mat)
    col.objects.link(obj)
    return obj


# ── La console ─────────────────────────────────────────────
# Flight case
add_cube("Case", (1.34, 0.78, 0.74), (0, 0.02, 0.37), MAT_BODY, bevel=0.03)
add_cube(
    "Case_Bord_Haut", (1.37, 0.81, 0.035), (0, 0.02, 0.735), MAT_METAL, bevel=0.012
)
add_cube("Case_Bord_Bas", (1.37, 0.81, 0.035), (0, 0.02, 0.03), MAT_METAL, bevel=0.012)
for sx in (-1, 1):
    for sy in (-1, 1):
        add_cube(
            f"Case_Coin_{sx}_{sy}",
            (0.09, 0.09, 0.09),
            (sx * 0.64, 0.02 + sy * 0.36, 0.7),
            MAT_CHROME,
            bevel=0.018,
        )

# Corps de la console posé sur le case
add_cube("Console_Corps", (1.22, 0.62, 0.085), (0, 0.0, 0.8), MAT_BODY, bevel=0.022)
add_cube("Console_Dessus", (1.18, 0.58, 0.012), (0, 0.0, 0.848), MAT_METAL, bevel=0.005)
TOP = 0.854

# Écran incliné à l'arrière droit
screen_rot = (math.radians(-24), 0, 0)
add_cube(
    "Ecran_Cadre",
    (0.42, 0.03, 0.2),
    (0.36, 0.235, 0.945),
    MAT_BODY,
    bevel=0.012,
    rotation=screen_rot,
)
add_cube(
    "Ecran_Dalle",
    (0.375, 0.008, 0.155),
    (0.36, 0.221, 0.95),
    MAT_SCREEN,
    bevel=0.004,
    rotation=screen_rot,
)
# Barres lumineuses sur l'écran (niveaux des canaux)
for row in range(3):
    for col_i in range(7):
        level = 0.3 + 0.1 * ((row * 3 + col_i) % 5)
        mat = material(
            f"Ecran_Barre_{row}_{col_i}",
            (0.02, 0.02, 0.03),
            emission=(0.4, 0.75, 1.0) if (row + col_i) % 3 else (1.0, 0.6, 0.25),
            emission_strength=0.55,
        )
        add_cube(
            f"Ecran_Barre_{row}_{col_i}",
            (0.036 * level, 0.004, 0.016),
            (
                0.205 + col_i * 0.05,
                0.216 - row * 0.004,
                0.985 - row * 0.045 - (col_i * 0.0),
            ),
            mat,
            bevel=0.002,
            rotation=screen_rot,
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
    bank_x = -0.5 + bank * 0.31
    for i in range(5):
        fader_index += 1
        x = bank_x + i * 0.062
        # Fente
        add_cube(
            f"Fader_{fader_index:02d}_Fente",
            (0.01, 0.27, 0.004),
            (x, -0.02, TOP + 0.001),
            MAT_RUBBER,
            bevel=0.0015,
        )
        # Graduations
        for tick in range(6):
            add_cube(
                f"Fader_{fader_index:02d}_Grad_{tick}",
                (0.012, 0.003, 0.002),
                (x - 0.028, -0.13 + tick * 0.044, TOP + 0.0015),
                MAT_CHROME,
            )
        # Capuchon, nommé pour être animé plus tard
        y = -0.02 - 0.115 + cap_positions[fader_index - 1] * 0.23
        cap = add_cube(
            f"Fader_{fader_index:02d}_Cap",
            (0.038, 0.018, 0.024),
            (x, y, TOP + 0.013),
            MAT_CAPS[palette_cycle[fader_index - 1]],
            bevel=0.004,
        )
        add_cube(
            f"Fader_{fader_index:02d}_Repere",
            (0.006, 0.004, 0.002),
            (x, y, TOP + 0.026),
            MAT_LED_BLANC,
            bevel=0.0008,
        )

# Potentiomètres rotatifs à droite des faders
for i in range(6):
    x = -0.02 + i * 0.052
    y = -0.14
    add_cylinder(
        f"Potar_{i + 1:02d}",
        0.014,
        0.018,
        (x, y, TOP + 0.009),
        MAT_METAL,
        vertices=24,
        bevel=0.003,
    )
    add_cylinder(
        f"Potar_{i + 1:02d}_Bague",
        0.016,
        0.004,
        (x, y, TOP + 0.002),
        MAT_CHROME,
        vertices=24,
    )
    add_cube(
        f"Potar_{i + 1:02d}_Index",
        (0.003, 0.013, 0.002),
        (x, y - 0.004, TOP + 0.019),
        MAT_LED_BLANC,
    )

# Rangée de boutons rétroéclairés devant les faders
bouton_palette = ["Rouge", "Ambre", "Vert", "Cyan", "Violet", "Rose"]
for i in range(10):
    x = -0.5 + i * 0.088
    mat = MAT_CAPS[bouton_palette[i % len(bouton_palette)]]
    add_cube(
        f"Bouton_{i + 1:02d}",
        (0.028, 0.02, 0.01),
        (x, -0.225, TOP + 0.005),
        mat,
        bevel=0.004,
    )

# Afficheur de gauche
add_cube(
    "Afficheur_Cadre",
    (0.24, 0.016, 0.09),
    (-0.44, 0.24, 0.9),
    MAT_BODY,
    bevel=0.008,
    rotation=screen_rot,
)
add_cube(
    "Afficheur_Dalle",
    (0.21, 0.005, 0.062),
    (-0.44, 0.228, 0.902),
    MAT_SCREEN,
    bevel=0.003,
    rotation=screen_rot,
)

# ── Les câbles ────────────────────────────────────────────
cables = [
    [
        (-0.5, 0.26, 0.84),
        (-0.56, 0.42, 0.8),
        (-0.72, 0.5, 0.08),
        (-0.86, 0.82, 0.014),
        (-1.15, 1.05, 0.014),
        (-1.45, 1.0, 0.014),
    ],
    [
        (-0.28, 0.26, 0.84),
        (-0.3, 0.44, 0.74),
        (-0.18, 0.55, 0.07),
        (-0.12, 0.86, 0.014),
        (-0.3, 1.2, 0.014),
        (-0.62, 1.35, 0.014),
    ],
    [
        (-0.02, 0.26, 0.84),
        (-0.02, 0.5, 0.6),
        (0.1, 0.6, 0.06),
        (0.22, 0.9, 0.014),
        (0.5, 1.15, 0.014),
        (0.95, 1.1, 0.014),
    ],
    [
        (0.36, 0.26, 0.84),
        (0.42, 0.46, 0.7),
        (0.52, 0.58, 0.07),
        (0.72, 0.78, 0.014),
        (0.95, 0.72, 0.014),
        (1.25, 0.95, 0.014),
    ],
    [
        (0.5, 0.25, 0.83),
        (0.6, 0.4, 0.78),
        (0.74, 0.48, 0.09),
        (0.9, 0.55, 0.014),
        (1.15, 0.42, 0.014),
        (1.4, 0.5, 0.014),
    ],
    [
        (-0.62, 0.25, 0.83),
        (-0.72, 0.36, 0.7),
        (-0.88, 0.36, 0.1),
        (-1.02, 0.5, 0.014),
        (-1.3, 0.45, 0.014),
        (-1.55, 0.62, 0.014),
    ],
]
for idx, pts in enumerate(cables, start=1):
    add_curve(f"Cable_{idx:02d}", pts, 0.013, MAT_RUBBER)

# Connecteurs au bout de deux câbles
for idx, (x, y, z) in enumerate([(-1.45, 1.0, 0.03), (0.95, 1.1, 0.03)]):
    add_cylinder(
        f"Connecteur_{idx + 1}",
        0.021,
        0.11,
        (x, y, z),
        MAT_METAL,
        rotation=(math.radians(90), 0, 0),
        bevel=0.005,
    )
    add_cylinder(
        f"Connecteur_{idx + 1}_Bague",
        0.023,
        0.025,
        (x, y - 0.045, z),
        MAT_CHROME,
        rotation=(math.radians(90), 0, 0),
    )

# Bobine de câble au sol
coil_pts = []
turns = 3.4
segments = 130
cx, cy, r = 0.62, 0.62, 0.155
for i in range(segments + 1):
    t = i / segments
    angle = t * turns * 2 * math.pi
    coil_pts.append(
        (cx + math.cos(angle) * r, cy + math.sin(angle) * r, 0.018 + t * 0.07)
    )
coil = add_curve("Cable_Bobine", coil_pts, 0.013, MAT_RUBBER, resolution=2)
coil.data.splines[0].type = "POLY"

# ── La salle ──────────────────────────────────────────────
add_cube("Sol", (14, 14, 0.02), (0, 0, -0.01), MAT_FLOOR, col=col_salle)

# Structure alu au fond
for i, x in enumerate((-2.2, 2.2)):
    add_cylinder(
        f"Truss_Pied_{i + 1}",
        0.035,
        3.0,
        (x, 2.2, 1.5),
        MAT_CHROME,
        col=col_salle,
        vertices=12,
    )
add_cylinder(
    "Truss_Barre",
    0.035,
    4.8,
    (0, 2.2, 2.9),
    MAT_CHROME,
    col=col_salle,
    rotation=(0, math.radians(90), 0),
    vertices=12,
)

# Deux projecteurs suspendus, lentille allumée
MAT_LENTILLE = material(
    "Lentille",
    (1.0, 0.9, 0.8),
    roughness=0.15,
    emission=(1.0, 0.82, 0.6),
    emission_strength=3.0,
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
    )
    add_cylinder(
        f"Projecteur_{i + 1}_Lentille",
        0.095,
        0.012,
        (x, 2.09 if i == 0 else 2.09, 2.585),
        MAT_LENTILLE,
        col=col_salle,
        rotation=rot,
    )


# ── Lumières de la scène (rendu seulement, non exportées) ─
def add_light(
    name, kind, location, energy, color=(1, 1, 1), size=0.5, rotation=(0, 0, 0)
):
    data = bpy.data.lights.new(name, kind)
    data.energy = energy
    data.color = color
    if kind == "AREA":
        data.size = size
    obj = bpy.data.objects.new(name, data)
    obj.location = location
    obj.rotation_euler = rotation
    col_lumieres.objects.link(obj)
    return obj


add_light(
    "Cle_Chaude",
    "AREA",
    (-0.6, -1.0, 2.2),
    4.5,
    (1.0, 0.74, 0.55),
    size=0.8,
    rotation=(math.radians(38), 0, math.radians(-22)),
)
add_light(
    "Contre_Rouge",
    "AREA",
    (-1.8, 1.4, 1.6),
    20,
    (1.0, 0.12, 0.08),
    size=0.8,
    rotation=(math.radians(70), 0, math.radians(-130)),
)
add_light(
    "Contre_Bleu",
    "AREA",
    (1.7, 1.5, 1.7),
    20,
    (0.1, 0.3, 1.0),
    size=0.8,
    rotation=(math.radians(70), 0, math.radians(130)),
)
add_light(
    "Remplissage",
    "AREA",
    (0.2, -1.8, 1.4),
    1.2,
    (0.55, 0.65, 1.0),
    size=1.4,
    rotation=(math.radians(75), 0, 0),
)

world = bpy.data.worlds.new("Monde")
world.use_nodes = True
world.node_tree.nodes["Background"].inputs["Color"].default_value = (
    0.004,
    0.004,
    0.006,
    1,
)
world.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.04
scene.world = world


# ── Caméras ───────────────────────────────────────────────
def look_at(obj, target):
    direction = Vector(target) - obj.location
    obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()


def add_camera(name, location, target, focal):
    data = bpy.data.cameras.new(name)
    data.lens = focal
    obj = bpy.data.objects.new(name, data)
    obj.location = location
    look_at(obj, target)
    col_cameras.objects.link(obj)
    return obj


cam_main = add_camera("Camera_Regie", (1.05, -1.42, 1.72), (0.02, 0.1, 0.9), 42)
add_camera("Camera_Plongee", (0.05, -0.25, 2.35), (0.02, 0.08, 0.93), 38)
add_camera("Camera_Salle", (0.0, -2.6, 1.05), (0, 0.8, 1.35), 30)
scene.camera = cam_main

# ── Rendu de contrôle ─────────────────────────────────────
scene.render.engine = "CYCLES"
scene.cycles.device = "CPU"
scene.cycles.samples = 24
scene.cycles.use_denoising = True
scene.render.resolution_x = 1280
scene.render.resolution_y = 720
scene.render.image_settings.file_format = "PNG"
scene.view_settings.view_transform = "Standard"
scene.view_settings.exposure = -0.3

# Sauvegarde du .blend avant de lancer les rendus
bpy.ops.wm.save_as_mainfile(filepath=BLEND_PATH)

# Export GLB pour le web (sans lumières ni caméras)
for obj in col_lumieres.objects:
    obj.hide_render = True
bpy.ops.export_scene.gltf(
    filepath=GLB_PATH,
    export_format="GLB",
    export_apply=True,
    export_lights=False,
    export_cameras=False,
    export_yup=True,
)
for obj in col_lumieres.objects:
    obj.hide_render = False

# Renders
views = [
    ("regie-1", cam_main, (0, 0, 0)),
    ("regie-2", bpy.data.objects["Camera_Plongee"], (0, 0, 0)),
]
for name, cam, loc in views:
    scene.camera = cam
    scene.render.filepath = os.path.join(RENDER_DIR, f"{name}.png")
    bpy.ops.render.render(write_still=True)

print("TERMINE", BLEND_PATH, GLB_PATH)
