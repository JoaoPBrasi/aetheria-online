"""Gera o piloto 3D do Guerreiro e as folhas alinhadas usando o Blender em modo background."""

import argparse
import base64
import binascii
import json
import math
import struct
import sys
import zlib
from pathlib import Path
from zipfile import ZipFile

import bpy
from mathutils import Vector


SIZE = 96
PIVOT = (48, 72)
FPS = 30
FRAMES = 34
SPLIT = 14
DIRECTIONS = {
    "south": (0, 1),
    "east": (1, 0),
    "north": (0, -1),
    "west": (-1, 0),
}
LAYERS = ("corpo", "espada", "escudo")
PALETTE = {
    "skin": "#eead79", "skin_light": "#ffc995", "skin_dark": "#b97552",
    "hair": "#673c2a", "hair_light": "#935933", "hair_dark": "#43261f",
    "eye": "#70b7d7", "white": "#f7e4cf", "dark": "#241a25",
    "cloth": "#263c65", "cloth_light": "#3d5b83", "pants": "#333449",
    "leather": "#674131", "sole": "#34262a", "gold": "#c69651",
    "cape": "#7e303d", "cape_dark": "#542632",
    "steel": "#929eac", "steel_light": "#d7dce1", "steel_dark": "#4b596d",
    "wood": "#80553e",
}


def rgb(code):
    return tuple(int(code[i:i + 2], 16) for i in (1, 3, 5))


def material(name):
    found = bpy.data.materials.get(name)
    if found:
        return found
    created = bpy.data.materials.new(name)
    created.diffuse_color = (*[c / 255 for c in rgb(PALETTE[name])], 1)
    return created


def joint(name, parent=None, at=(0, 0, 0)):
    control = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(control)
    control.parent = parent
    control.location = at
    control.empty_display_size = 1.1
    control.empty_display_type = "SPHERE"
    return control


def mesh_object(name, parent, vertices, faces, color, layer="corpo", at=(0, 0, 0)):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    mesh.calc_loop_triangles()
    piece = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(piece)
    piece.parent = parent
    piece.location = at
    piece.data.materials.append(material(color))
    piece["camada"] = layer
    piece["paleta"] = color
    return piece


def block(name, parent, at, dims, color, radius=0.6, layer="corpo"):
    w, d, h = (value / 2 for value in dims)
    bevel = min(radius, w * 0.49, d * 0.49, h * 0.49)
    vertices = []
    for inset, z in [(bevel, -h), (0, -h + bevel), (0, h - bevel), (bevel, h)]:
        x = w - inset
        y = d - inset
        cut = min(bevel * 0.8, x * 0.7, y * 0.7)
        vertices.extend([
            (-x + cut, -y, z), (x - cut, -y, z), (x, -y + cut, z), (x, y - cut, z),
            (x - cut, y, z), (-x + cut, y, z), (-x, y - cut, z), (-x, -y + cut, z),
        ])
    faces = [tuple(reversed(range(8))), tuple(range(24, 32))]
    for ring in range(3):
        for i in range(8):
            a = ring * 8 + i
            b = ring * 8 + (i + 1) % 8
            faces.append((a, b, b + 8, a + 8))
    return mesh_object(name, parent, vertices, faces, color, layer, at)


def prism(name, parent, points, depth, center_y, color, layer="corpo"):
    vertices = [(x, y, z) for y in (center_y - depth / 2, center_y + depth / 2) for x, z in points]
    count = len(points)
    faces = [tuple(range(count)), tuple(reversed(range(count, count * 2)))]
    for index in range(count):
        next_index = (index + 1) % count
        faces.append((next_index, index, index + count, next_index + count))
    return mesh_object(name, parent, vertices, faces, color, layer)


def build_warrior():
    root = joint("Pivô entre os pés")
    torso = joint("Torso", root, (0, 0, 20))
    block("Túnica", torso, (0, 0, 7), (19, 11, 18), "cloth", 2)
    block("Peito da túnica", torso, (0, 4.8, 9), (17, 2.1, 7), "cloth_light")
    block("Barra dourada", torso, (0, 0, 0), (18, 11.2, 1.8), "gold")
    block("Cinto de couro", torso, (0, 0, 4), (19, 11.7, 3.4), "leather")
    block("Fivela", torso, (0, 6.2, 4), (3.7, 1.8, 3.1), "gold")
    block("Gola", torso, (0, 0.6, 15), (16, 11, 2.6), "cape", 1)
    block("Fecho da capa", torso, (-3, 6.1, 14.7), (2.5, 1.6, 2.4), "gold")
    cape = joint("Capa", torso, (0, -4.2, 15))
    prism("Tecido vinho", cape, [(-7, 0), (-11, -18), (9, -18), (8, 0)], 1.7, -1.5, "cape")
    prism("Dobra da capa", cape, [(-5, -2), (-9, -17), (-5, -17), (-1, -2)], 0.8, -2.7, "cape_dark")
    head = joint("Cabeça", torso, (0, 0, 16))
    block("Pescoço", head, (0, 0.8, 1.8), (7, 7, 5), "skin_dark")
    block("Rosto", head, (0, 1.5, 12), (20, 14, 19), "skin", 2.8)
    block("Queixo", head, (0, 5, 5), (13, 7, 6), "skin", 2)
    block("Nariz", head, (0, 8.8, 10), (3, 2.4, 2.5), "skin_light")
    block("Boca", head, (0, 8, 6.2), (4.1, 1.2, 1), "skin_dark", 0.2)
    for side in (-1, 1):
        x = 5.6 * side
        block("Esclera", head, (x, 8.3, 12.6), (4.2, 1.3, 3), "white", 0.3)
        block("Íris", head, (x + 0.5, 9, 12.45), (2.15, 1.05, 3.2), "eye", 0.25)
        block("Pupila", head, (x + 0.65, 9.52, 12.6), (1.15, 0.8, 2.25), "dark", 0.2)
        block("Sobrancelha", head, (x, 9, 14.9), (4, 1, 1.25), "hair_dark", 0.2)
        block("Orelha", head, (10 * side, 2.5, 10.5), (3.3, 5, 5), "skin", 1.1)
    block("Cabelo", head, (0, -1.8, 20), (23, 18, 13), "hair", 3.5)
    block("Nuca", head, (0, -6, 14), (21, 9, 13), "hair_dark", 2)
    prism("Franja principal", head, [(-11, 21), (-10, 13), (-5, 18), (0, 14), (2, 19), (7, 16), (11, 21), (9, 25)], 3, 7.3, "hair")
    prism("Reflexo da franja", head, [(-8, 22), (-3, 24), (4, 22), (-2, 20)], 1.2, 9, "hair_light")
    for i, (x, y, z, length) in enumerate([(-9, -5, 21, 6), (-5, -2, 24, 8), (1, -4, 25, 7), (7, -3, 23, 6), (11, -4, 20, 5)]):
        prism(f"Mecha {i + 1}", head, [(x - 4, z - 2), (x - 3, z + 3), (x + 2, z + length), (x + 4, z)], 6, y, "hair_light" if i == 1 else "hair")

    rig = {"torso": torso, "head": head, "cape": cape}
    for side, role in [(1, "main"), (-1, "off")]:
        hip = joint(f"Quadril {role}", root, (side * 5, 0, 21))
        block("Perna", hip, (0, 0, -4.4), (7.2, 7.2, 10), "pants", 1)
        knee = joint(f"Joelho {role}", hip, (0, 0, -9))
        block("Botina", knee, (0, 1.1, -6.6), (8, 10, 10.3), "leather", 1.5)
        block("Sola", knee, (0, 1.5, -11), (8.2, 10.2, 2), "sole", 0.7)
        if role == "main":
            rig["hip"] = hip
            rig["knee"] = knee
        shoulder = joint(f"Ombro {role}", torso, (side * 10.2, 0.5, 12.2))
        block("Manga", shoulder, (0, 0, -3.4), (6.6, 6.6, 8.5), "cloth_light", 1)
        if role == "off":
            block("Ombreira de aço", shoulder, (-0.8, 0.8, -0.9), (9, 7.8, 6.8), "steel", 1.8)
        elbow = joint(f"Cotovelo {role}", shoulder, (0, 0.3, -7.4))
        block("Braçadeira", elbow, (0, 0, -3.7), (5.9, 6, 7.8), "leather", 0.8)
        block("Orla da braçadeira", elbow, (0, 0, -1), (6.1, 6.2, 1.4), "gold", 0.4)
        hand = joint(f"Mão {role}", elbow, (0, 0, -8))
        block("Punho", hand, (0, 0, -0.8), (5.3, 5.7, 5.4), "skin", 0.9)
        rig[role] = shoulder
        rig[role + "_elbow"] = elbow
        rig[role + "_hand"] = hand

    sword = joint("Encaixe da espada", rig["main_hand"], (0.25, 0, -0.7))
    block("Empunhadura", sword, (0, 0, 0), (2.5, 2.6, 8), "wood", layer="espada")
    block("Pomo", sword, (0, 0, -4), (3.5, 3.6, 2), "gold", layer="espada")
    block("Guarda da espada", sword, (0, 0, 4.4), (9, 3, 2), "gold", layer="espada")
    prism("Lâmina", sword, [(-2.5, 5), (2.5, 5), (2.1, 20), (0, 24), (-2.1, 20)], 1.6, 0, "steel", "espada")
    prism("Fio claro", sword, [(0, 5), (2.5, 5), (2.1, 20), (0, 24)], 0.8, 0.8, "steel_light", "espada")
    shield = joint("Encaixe do escudo", rig["off_hand"], (-0.2, 2.2, -0.5))
    outline = [(-8, 9), (8, 9), (8, -4), (4, -8), (0, -10), (-4, -8), (-8, -4)]
    prism("Borda do escudo", shield, outline, 2.5, 0, "gold", "escudo")
    prism("Face azul", shield, [(x * 0.78, z * 0.78) for x, z in outline], 1.3, 1.4, "cloth_light", "escudo")
    block("Rebite central", shield, (0, 2.6, 0.7), (4, 2, 4), "steel_light", layer="escudo")
    return rig


def animate(scene, rig):
    # Ângulos locais de torso, ombros, cotovelos e punhos. Os pés ficam sob um pivô fixo.
    guard = [(1, 0, 0), (0, 0, 0), (-7, 0, 0), (22, -9, -7), (40, 0, 0),
             (-99, 0, -5), (18, 7, 6), (46, 0, 0), (-66, 0, 0), (0, 0, 0), (0, 0, 0)]
    keys = {
        1: guard,
        4: [(7, 5, 23), (-5, -3, -19), (-14, -8, 8), (-32, -24, 19), (92, 0, 0),
            (14, -42, -22), (29, 10, -11), (51, 0, 0), (-79, 0, 0), (-6, 0, 0), (7, 0, 0)],
        8: [(-13, -8, -21), (7, 6, 17), (19, -8, -17), (77, 21, -43), (16, 0, 0),
            (-151, -23, -13), (14, 13, 14), (55, 0, 0), (-71, 0, 0), (7, 0, 0), (-6, 0, 0)],
        11: [(-9, -10, -39), (5, 6, 33), (20, 8, -25), (65, 39, -75), (22, 0, 0),
             (-129, -58, -13), (26, 8, 17), (46, 0, 0), (-73, 0, 0), (5, 0, 0), (4, 0, 0)],
        15: [(-2, -4, -9), (1, 1, 8), (8, 3, -9), (42, 18, -34), (52, 0, 0),
             (-105, -12, 8), (45, 15, 14), (50, 0, 0), (-95, 0, -3), (3, 0, 0), (6, 0, 0)],
        18: [(4, -2, 9), (-4, 0, -10), (-5, -3, 7), (29, 12, -15), (66, 0, 0),
             (-111, -8, 16), (62, 14, 8), (43, 0, 0), (-105, -5, 0), (-4, 0, 0), (10, 0, 0)],
        21: [(-10, 7, 15), (5, -4, -16), (17, 7, 11), (27, 13, 1), (64, 0, 0),
             (-108, -3, -10), (86, -9, 10), (18, 0, 0), (-105, 0, 0), (7, 0, 0), (4, 0, 0)],
        25: [(-4, 2, 8), (3, -2, -8), (8, 5, 3), (21, 4, -7), (53, 0, 0),
             (-106, 0, -8), (70, 2, 8), (23, 0, 0), (-93, 0, 0), (4, 0, 0), (4, 0, 0)],
        FRAMES: guard,
    }
    for frame, angles in keys.items():
        for (name, control), xyz in zip(rig.items(), angles, strict=True):
            # Os controles são inseridos na ordem descrita abaixo.
            control = rig[name]
            control.rotation_euler = tuple(math.radians(a) for a in xyz)
            control.keyframe_insert("rotation_euler", frame=frame, group=name)
    for name, frame in [("Guarda", 1), ("Contato do corte", 8), ("Transição", SPLIT + 1),
                        ("Contato do aparo", 21), ("Volta à guarda", FRAMES)]:
        scene.timeline_markers.new(name, frame=frame)


def cameras(scene):
    outputs = {}
    for name, (x, y) in DIRECTIONS.items():
        facing = Vector((x, y, 0.57)).normalized()
        rotation = (-facing).to_track_quat("-Z", "Y")
        right = rotation @ Vector((1, 0, 0))
        up = rotation @ Vector((0, 1, 0))
        data = bpy.data.cameras.new(name)
        data.type = "ORTHO"
        data.ortho_scale = SIZE
        camera = bpy.data.objects.new(name, data)
        bpy.context.collection.objects.link(camera)
        camera.location = facing * 160 + up * (PIVOT[1] - SIZE / 2)
        camera.rotation_euler = rotation.to_euler()
        outputs[name] = (camera, right, up, facing)
    scene.camera = outputs["east"][0]
    return outputs


def project(point, right, up, facing):
    return (PIVOT[0] + point.dot(right), PIVOT[1] - point.dot(up), point.dot(facing))


def edge(a, b, x, y):
    return (x - a[0]) * (b[1] - a[1]) - (y - a[1]) * (b[0] - a[0])


def triangle(points, color, depths, image):
    a, b, c = points
    area = edge(a, b, c[0], c[1])
    if abs(area) < 0.001:
        return
    x0 = max(0, math.floor(min(a[0], b[0], c[0])))
    x1 = min(SIZE - 1, math.ceil(max(a[0], b[0], c[0])))
    y0 = max(0, math.floor(min(a[1], b[1], c[1])))
    y1 = min(SIZE - 1, math.ceil(max(a[1], b[1], c[1])))
    for row in range(y0, y1 + 1):
        for col in range(x0, x1 + 1):
            w0 = edge(b, c, col + 0.5, row + 0.5) / area
            w1 = edge(c, a, col + 0.5, row + 0.5) / area
            w2 = 1 - w0 - w1
            if min(w0, w1, w2) < -0.00001:
                continue
            index = row * SIZE + col
            z = a[2] * w0 + b[2] * w1 + c[2] * w2
            if z > depths[index]:
                depths[index] = z
                image[index] = color


def render(pieces, right, up, facing):
    pixels = SIZE * SIZE
    depths = {name: [-math.inf] * pixels for name in LAYERS}
    colors = {name: [None] * pixels for name in LAYERS}
    light = Vector((-0.55, 0.75, 1.0)).normalized()
    for piece in pieces:
        transform = piece.matrix_world
        normals = transform.to_3x3()
        projected = [project(transform @ v.co, right, up, facing) for v in piece.data.vertices]
        color = rgb(PALETTE[piece["paleta"]])
        layer = piece["camada"]
        for face in piece.data.loop_triangles:
            luminance = (normals @ face.normal).normalized().dot(light)
            level = 1.11 if luminance > 0.56 else 0.91 if luminance > 0.04 else 0.70
            rgba = tuple(min(255, round(channel * level)) for channel in color) + (255,)
            triangle([projected[index] for index in face.vertices], rgba,
                     depths[layer], colors[layer])
    for layer in ("espada", "escudo"):
        for index, depth in enumerate(depths[layer]):
            if depths["corpo"][index] >= depth:
                colors[layer][index] = None
    return {name: ink(colors[name], colors["corpo"] if name != "corpo" else None)
            for name in LAYERS}


def ink(pixels, body):
    contour = (31, 24, 32, 255)
    output = bytearray(SIZE * SIZE * 4)
    for i, color in enumerate(pixels):
        if color:
            output[i * 4:i * 4 + 4] = bytes(color)
        elif body is None or body[i] is None:
            x, y = i % SIZE, i // SIZE
            adjacent = ((x > 0 and pixels[i - 1]) or (x < SIZE - 1 and pixels[i + 1])
                        or (y > 0 and pixels[i - SIZE]) or (y < SIZE - 1 and pixels[i + SIZE]))
            if adjacent:
                output[i * 4:i * 4 + 4] = bytes(contour)
    return output


def png(path, pixels, width, height):
    def chunk(name, contents):
        return (struct.pack(">I", len(contents)) + name + contents
                + struct.pack(">I", binascii.crc32(name + contents) & 0xffffffff))
    stride = width * 4
    rows = b"".join(b"\0" + bytes(pixels[at:at + stride]) for at in range(0, len(pixels), stride))
    path.write_bytes(b"\x89PNG\r\n\x1a\n"
                     + chunk(b"IHDR", struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0))
                     + chunk(b"IDAT", zlib.compress(rows, 9))
                     + chunk(b"IEND", b""))


def export(scene, rig, views, output):
    columns = 12
    dim = (columns * SIZE, math.ceil(FRAMES * len(views) / columns) * SIZE)
    atlas = {layer: bytearray(dim[0] * dim[1] * 4) for layer in LAYERS}
    manifest = {
        "fps": FPS, "frameSize": {"width": SIZE, "height": SIZE},
        "pivot": {"x": PIVOT[0], "y": PIVOT[1], "originX": 0.5, "originY": 0.75},
        "layers": list(LAYERS), "directions": list(views), "clips": {},
    }
    pieces = [piece for piece in scene.objects if "camada" in piece]
    for row, (direction, (_, right, up, facing)) in enumerate(views.items()):
        frames = []
        for frame in range(FRAMES):
            scene.frame_set(frame + 1)
            cell = row * FRAMES + frame
            at_x, at_y = cell % columns * SIZE, cell // columns * SIZE
            layers = render(pieces, right, up, facing)
            for layer, tile in layers.items():
                for y in range(SIZE):
                    target = ((at_y + y) * dim[0] + at_x) * 4
                    atlas[layer][target:target + SIZE * 4] = tile[y * SIZE * 4:(y + 1) * SIZE * 4]
            hands = [project(rig[name].matrix_world.translation, right, up, facing) for name in ("main_hand", "off_hand")]
            frames.append({
                "x": at_x, "y": at_y, "at": round(frame * 1000 / FPS),
                "attach": {"main": [round(n) for n in hands[0][:2]], "off": [round(n) for n in hands[1][:2]]},
            })
        manifest["clips"][direction] = {
            "frames": frames, "cut": {"start": 0, "end": SPLIT, "contact": 7},
            "parry": {"start": SPLIT, "end": FRAMES - 1, "contact": 20},
        }
        print(f"Exportados {direction}: {len(frames)} quadros.", flush=True)
    for layer, pixels in atlas.items():
        png(output / f"{layer}.png", pixels, *dim)
    (output / "animacoes.json").write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    return manifest


def preview(output, manifest, reference_zip):
    def image_url(data):
        return "data:image/png;base64," + base64.b64encode(data).decode("ascii")

    references = {}
    if reference_zip:
        with ZipFile(reference_zip) as source:
            references = {direction: image_url(source.read(f"Idle/rotations/{direction}.png"))
                          for direction in DIRECTIONS}
    template = (Path(__file__).parent / "character-art" / "warrior-3d-pilot.html").read_text(encoding="utf-8")
    assets = {"manifest": manifest, "reference": references,
              "images": {name: image_url((output / f"{name}.png").read_bytes()) for name in LAYERS}}
    html = template.replace("/* DADOS DO PILOTO */ null", json.dumps(assets, separators=(",", ":")))
    (output / "teste.html").write_text(html, encoding="utf-8")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    parser.add_argument("reference_zip", type=Path, nargs="?")
    parser.add_argument("--from-open-scene", action="store_true")
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:])
    output = args.output.resolve()
    output.mkdir(parents=True, exist_ok=True)
    if args.from_open_scene:
        scene = bpy.context.scene
        rig = {role + "_hand": bpy.data.objects[f"Mão {role}"] for role in ("main", "off")}
        views = {}
        for name in DIRECTIONS:
            camera = bpy.data.objects[name]
            rotation = camera.matrix_world.to_quaternion()
            views[name] = (camera, rotation @ Vector((1, 0, 0)),
                           rotation @ Vector((0, 1, 0)), rotation @ Vector((0, 0, 1)))
        for piece in scene.objects:
            if "camada" in piece:
                piece.data.calc_loop_triangles()
        manifest = export(scene, rig, views, output)
        preview(output, manifest, args.reference_zip)
        return

    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    raw = build_warrior()
    order = ("torso", "head", "cape", "main", "main_elbow", "main_hand",
             "off", "off_elbow", "off_hand", "hip", "knee")
    rig = {key: raw[key] for key in order}
    views = cameras(scene)
    scene.frame_start, scene.frame_end = 1, FRAMES
    scene.render.fps = FPS
    scene.render.resolution_x = scene.render.resolution_y = SIZE
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = True
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.engine = "BLENDER_WORKBENCH"
    scene.display.shading.light = "STUDIO"
    scene.display.shading.color_type = "MATERIAL"
    animate(scene, rig)
    scene.frame_set(1)
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type == "VIEW_3D":
                area.spaces.active.region_3d.view_perspective = "CAMERA"
                area.spaces.active.shading.color_type = "MATERIAL"
    scene["origem_pixel"] = "48,72"
    scene["camera_inicial"] = "east"
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(output / "guerreiro-piloto.blend"))
    manifest = export(scene, rig, views, output)
    preview(output, manifest, args.reference_zip)


if __name__ == "__main__":
    main()
