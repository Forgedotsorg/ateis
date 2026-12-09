/* ATEÏS 3D product studio (shared). Loaded by the shared loader in index.html (SHARED:scripts) on pages that have
   [data-model] stages, with three.js from this folder. Each stage shows one real ATEÏS product in a calm studio: soft key
   and rim light, studio reflections, a glossy floor with a faint mirror image and a soft contact shadow, all framed by
   the same long lens. The product rests and only turns gently toward the pointer; a stage is redrawn only while it moves.
   One renderer serves every stage (each frame is copied into the stage's own canvas). Front panels are the products' own
   photos: cropped when shot front-on, straightened (a perspective warp on a canvas) when shot at an angle. */
export default function start(o) {
    var T = o.T, RoomEnvironment = o.RoomEnvironment, RoundedBox = o.RoundedBox, stages = o.stages, idle = o.idle, job = o.job, reduced = o.reduced;
    var at = o.at;
    var gl;
    try { gl = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' }); } catch (e) { return; }
    gl.outputColorSpace = T.SRGBColorSpace;
    gl.toneMapping = T.ACESFilmicToneMapping;
    gl.toneMappingExposure = 1.05;
    gl.setClearColor(0x000000, 0);
    gl.setPixelRatio(1);
    var DPR = Math.min(window.devicePixelRatio || 1, matchMedia('(pointer: coarse)').matches ? 1.5 : 2);
    var ENV = null; // the studio reflections: made in the first idle step (below), before any model
    var RED = 0xff3b2f;
    var manager = new T.LoadingManager();
    var loader = new T.TextureLoader(manager);
    var aniso = gl.capabilities.getMaxAnisotropy();
    var TEX = [];

    /* ── helpers ── */
    // the panel photos: each model lists the ones it uses, and only those are fetched, all at once before any model is
    // built, so the loader knows every texture from the start
    var PHOTOS = {};
    var PH = {};
    PHOTOS.uap = function () { return tint(face('uap-face', [[21.4, 25], [1878, 25], [1878, 194.3], [21.4, 194.3]], 4.83, 4.83 * 169.3 / 1856.6), 0xd2d2d2); };
    PHOTOS.grille = function () {
        var t = loader.load(at('images/products/3d/speaker-grille.webp'));
        TEX.push(t); t.colorSpace = T.SRGBColorSpace; t.anisotropy = aniso; t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(24, 24);
        return t;
    };
    PHOTOS.vita = function () { return face('vita-face', [[74, 182.2], [737, 48.5], [737, 1008.4], [74, 866.4]], 3, 3); };
    PHOTOS.vt = function () { return face('velox-touch-face', [[391.5, 227.7], [988, 189], [988.5, 1078.5], [390.8, 964.6]], 2.1, 2.1); };
    function canvasTex(size, draw, srgb) {
        var c = document.createElement('canvas'); c.width = c.height = size;
        draw(c.getContext('2d'), size);
        var t = new T.CanvasTexture(c);
        TEX.push(t);
        if (srgb) t.colorSpace = T.SRGBColorSpace;
        t.anisotropy = aniso;
        return t;
    }
    var SOFT = canvasTex(128, function (g, s) {
        var r = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
        r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.35, 'rgba(255,255,255,.45)'); r.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = r; g.fillRect(0, 0, s, s);
    });
    var SHADOW = canvasTex(128, function (g, s) {
        var r = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
        r.addColorStop(0, 'rgba(0,0,0,.85)'); r.addColorStop(.5, 'rgba(0,0,0,.4)'); r.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = r; g.fillRect(0, 0, s, s);
    });
    // the studio floor: a glossy dark floor carrying a faint mirror image of the product, fading out at its edges
    var FADE = canvasTex(256, function (g, s) {
        var r = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
        r.addColorStop(0, '#d2d2d2'); r.addColorStop(.5, '#e8e8e8'); r.addColorStop(.82, '#ececec'); r.addColorStop(1, '#000');
        g.fillStyle = r; g.fillRect(0, 0, s, s);
    });
    function studio(scene, rig, y, size, red) {
        var mirror = rig.clone(), drop = [];
        mirror.traverse(function (o) { if (o.userData.shadow) drop.push(o); });
        drop.forEach(function (o) { o.parent.remove(o); });
        mirror.scale.y = -1;
        mirror.position.set(rig.position.x, 2 * y - rig.position.y, rig.position.z);
        scene.add(mirror);
        var f = new T.Mesh(new T.PlaneGeometry(size, size), new T.MeshBasicMaterial({ color: red ? 0x0c0a1d : 0x081129, alphaMap: FADE, transparent: true, depthWrite: false, toneMapped: false }));
        f.rotation.x = -Math.PI / 2; f.position.y = y + .001; f.renderOrder = 1; scene.add(f);
        rig.userData.mirror = mirror;
    }
    function shadow(w, d, y, o) {
        var m = new T.Mesh(new T.PlaneGeometry(w, d), new T.MeshBasicMaterial({ map: SHADOW, transparent: true, depthWrite: false, opacity: o || .9 }));
        m.rotation.x = -Math.PI / 2; m.position.y = y + .003; m.renderOrder = 2; m.userData.shadow = true; return m;
    }
    function glow(color, size, o) {
        var s = new T.Sprite(new T.SpriteMaterial({ map: SOFT, color: color, transparent: true, opacity: o === undefined ? 1 : o, depthWrite: false, blending: T.AdditiveBlending }));
        s.scale.set(size, size, 1); return s;
    }
    function std(o) { return new T.MeshStandardMaterial(o); }
    function phys(o) { return new T.MeshPhysicalMaterial(o); }
    // a calm product studio: a soft key light from above, a gentle warm rim (red-tinted for VELOX), a cool back light
    function stage(red) {
        var scene = new T.Scene();
        scene.environment = ENV;
        scene.environmentIntensity = .85;
        var key = new T.DirectionalLight(0xffffff, 1.5); key.position.set(-2.5, 7, 5); scene.add(key);
        var rim = new T.DirectionalLight(red ? 0xffa090 : 0xffdcae, 1.1); rim.position.set(5, 3, -4); scene.add(rim);
        var back = new T.DirectionalLight(0xa9c0ff, .55); back.position.set(-5, 3, -5); scene.add(back);
        return scene;
    }
    var VENTS = canvasTex(512, function (g, s) {
        g.fillStyle = 'rgba(0,0,0,.92)';
        for (var y = 10; y < s - 10; y += 22) for (var x = 14; x < s - 40; x += 60) g.fillRect(x, y, 44, 7);
    });
    // the faceplate's rounded corners (the photos show the studio background there)
    var EARS = canvasTex(512, function (g, s) {
        g.fillStyle = '#000'; g.fillRect(0, 0, s, s); g.fillStyle = '#fff';
        var rx = s * .022, ry = s * .11; g.beginPath(); g.ellipse(rx, ry, rx, ry, 0, 0, 7); g.ellipse(s - rx, ry, rx, ry, 0, 0, 7); g.ellipse(rx, s - ry, rx, ry, 0, 0, 7); g.ellipse(s - rx, s - ry, rx, ry, 0, 0, 7); g.fill();
        g.fillRect(rx, 0, s - 2 * rx, s); g.fillRect(0, ry, s, s - 2 * ry);
    });
    var metal = std({ color: 0x1a1d23, metalness: .7, roughness: .36 });
    var metalEdge = std({ color: 0x23262d, metalness: .8, roughness: .3 });
    var white = phys({ color: 0xf2f3f5, roughness: .3, clearcoat: .8, clearcoatRoughness: .16 });
    var whiteMatte = std({ color: 0xe6e8ec, roughness: .55, metalness: .05 });
    var blackPlastic = std({ color: 0x0d0e11, roughness: .45, metalness: .1 });
    var V = function (pts) { return pts.map(function (p) { return new T.Vector2(p[0], p[1]); }); };

    // a 19" rack unit: the body, and a faceplate across the full width (ears included) carrying the real panel photo
    function rackUnit(map, h, depth, alpha, tint) {
        var g = new T.Group();
        var body = new T.Mesh(new RoundedBox(4.3, h - .03, depth, 4, .03), metal);
        body.position.z = -depth / 2; g.add(body);
        var lid = new T.Mesh(new T.PlaneGeometry(3.9, depth * .7), std({ map: VENTS, transparent: true, roughness: .5, metalness: .6, depthWrite: false }));
        lid.rotation.x = -Math.PI / 2; lid.position.set(0, (h - .03) / 2 + .002, -depth * .45); g.add(lid);
        var face = std({ color: tint || 0xffffff, map: map, alphaMap: alpha || EARS, alphaTest: .5, roughness: .5, metalness: .25 });
        var plate = new T.Mesh(new T.BoxGeometry(4.83, h, .045), [metalEdge, metalEdge, metalEdge, metalEdge, face, metalEdge]);
        plate.position.z = .0225; g.add(plate);
        return g;
    }
    // every product is framed by the same long lens from the same angle, sized from its own bounds, so all five
    // sit at the same scale and height in their cards; the floor goes just under the product's lowest point
    var DIR = new T.Vector3(-.42, .3, 1);
    // frame a squat product smaller and a little higher, so it stays clear of a spotlight's figure chips
    function lift(m, k) { m.radius *= k; m.target.y -= m.radius * .12; return m; }
    // a single tall column: framed smaller and higher still, so its foot ends above the chips
    function tall(m) { m.radius *= 1.5; m.target.y -= m.radius * .2; return m; }
    function finish(scene, rig, red, base, margin) {
        var box = new T.Box3().setFromObject(rig, true), sph = box.getBoundingSphere(new T.Sphere()), y = box.min.y - .02;
        var size = box.getSize(new T.Vector3());
        rig.add(shadow(size.x * 1.3 + .6, size.z * 1.3 + .6, y, .85));
        studio(scene, rig, y, Math.max(size.x, size.z) * 2.6 + 3, red);
        return { scene: scene, rig: rig, target: new T.Vector3(sph.center.x, sph.center.y - sph.radius * .08, sph.center.z), radius: sph.radius * (margin || 1), base: base };
    }

    /* ── 01 PA/VA: the IDA8C networked voice-alarm controller, the system's heart, alone like every other card's product (the
       same model as the PA/VA page's IDA8 card, built in the PA/VA range below) ── */

    /* ── 02 VELOX: the smart detector as on velox.ae, to the catalogue's dimensions (Ø 110 mm, 54 mm high): the white body
       with its smoke-entry slits round the skirt, the recessed vent cage with eight spokes (two with test holes) over the
       chamber's labyrinth rings, the raised central dome and its triangular LED light pipe ── */
    function modelDetector() {
        var scene = stage(true), rig = new T.Group(), det = new T.Group(); scene.add(rig); rig.add(det);
        var mm = 1 / 55, P = function (pts) { return V(pts.map(function (p) { return [p[0] * mm, p[1] * mm]; })); };
        var cream = phys({ color: 0xf1f2f4, roughness: .32, clearcoat: .7, clearcoatRoughness: .2 }), inner = std({ color: 0xd3d7dc, roughness: .6 });
        // body: the flat back, the curved skirt up to the cage's rim
        det.add(new T.Mesh(new T.LatheGeometry(P([[0, 0], [54, 0], [55, 1.2], [55.3, 6], [55, 12], [53.8, 18], [51.5, 24], [48, 29.5], [43, 33.5], [39, 35.4], [37.4, 36], [36.6, 35.4]]), 160), cream));
        // the recess: the cage's inner wall down to the chamber floor, then the dome's foot
        det.add(new T.Mesh(new T.LatheGeometry(P([[36.6, 35.4], [35.8, 31], [35, 28.5], [30, 27.6], [22, 27.4], [20.6, 27.6]]), 160), inner));
        [27, 31.5].forEach(function (r) { var ring = new T.Mesh(new T.CylinderGeometry(r * mm, r * mm, 4 * mm, 128, 1, true), std({ color: 0xe4e7eb, roughness: .55, side: T.DoubleSide })); ring.position.y = 29.5 * mm; det.add(ring); });
        // the dome: its foot, then a rounded cap to 54 mm
        det.add(new T.Mesh(new T.LatheGeometry(P([[20.6, 27.6], [20.6, 37], [20.2, 41], [19, 45], [16.6, 48.6], [13, 51.3], [8.6, 53.1], [4.2, 53.8], [0, 54]]), 128), cream));
        // eight spokes from the dome to the rim; test holes at the top and the bottom
        for (var k = 0; k < 8; k++) {
            var a = Math.PI / 2 + k * Math.PI / 4, sp = new T.Mesh(new RoundedBox(15.6 * mm, 8.2 * mm, 2.6 * mm, 2, .7 * mm), cream);
            sp.position.set(Math.cos(a) * 28.4 * mm, 31.6 * mm, -Math.sin(a) * 28.4 * mm); sp.rotation.y = a; det.add(sp);
        }
        var hole = new T.CylinderGeometry(.95 * mm, .95 * mm, .6 * mm, 20), black = std({ color: 0x0c0d10, roughness: .6 });
        [[Math.PI / 2, 33.4], [-Math.PI / 2, 23.2]].forEach(function (h) { var m = new T.Mesh(hole, black); m.position.set(Math.cos(h[0]) * h[1] * mm, 35.6 * mm, -Math.sin(h[0]) * h[1] * mm); det.add(m); });
        // smoke-entry slits round the skirt
        for (var j = 0; j < 4; j++) {
            var slit = new T.Mesh(new T.TorusGeometry(55.25 * mm, .45 * mm, 6, 64, 1.0), black);
            slit.rotation.x = Math.PI / 2; slit.rotation.z = j * Math.PI / 2 + .3; slit.position.y = 9 * mm; det.add(slit);
        }
        // the LED light pipe: a small clear triangle at the top of the dome
        var pipe = new T.Mesh(new T.CylinderGeometry(2.8 * mm, 2.8 * mm, 1.4 * mm, 3), phys({ color: 0x9fb8b3, roughness: .12, metalness: .15, clearcoat: 1, clearcoatRoughness: .05 }));
        pipe.position.y = 54.2 * mm; pipe.rotation.y = Math.PI / 2; det.add(pipe);
        var rim = new T.Mesh(new T.TorusGeometry(2.6 * mm, .35 * mm, 6, 3), std({ color: 0x5e6b6a, roughness: .4, metalness: .3 }));
        rim.rotation.x = Math.PI / 2; rim.rotation.z = Math.PI / 2; rim.position.y = 54.8 * mm; det.add(rim);
        // pose: the face turned toward the viewer, as in the studio photo
        det.rotation.set(1.05, .35, 0);
        return lift(finish(scene, rig, true, -.12), 1.3);   // clear of the figure chips
    }

    /* ── 03 Audio: the UAP G3 programmable DSP (front view from its datasheet, baked): the rack ears with their four holes, 8
       knobs (their caps from the photo, silver pointers included), the power button, and every LED (8 green, 8 yellow, LINK,
       POWER, ETHERNET) ── */
    function modelDsp() {
        var scene = stage(false), rig = new T.Group(); scene.add(rig);
        var F = PH.uap, Z = .045;
        var u = rackUnit(F.tex, F.ph, 2.2, plateAlpha(F, 4, [[38, 37, 75, 63], [1835, 36, 1873, 63], [38, 157, 75, 183], [1835, 157, 1873, 183]]), F.tint);
        u.position.y = F.ph / 2; rig.add(u);
        [747, 862.5, 978, 1093.5, 1209, 1324.5, 1440, 1555.5].forEach(function (x) { knobP(F, u, x, 125, 25, .085, knobBlack, Z); });
        slab(F, u, oval(F, 1688, 133, 14), .03, blackKey, GLOSS, Z);
        var L = [[1642.3, 83.1], [1692.3, 83.5], [1641.5, 134]];
        [383, 422, 461, 499.5, 538.2, 576.7, 615.2, 654.2].forEach(function (x) { L.push([x, 83], [x, 136]); });
        leds(F, u, L, 6.5, Z);
        return finish(scene, rig, false, .32);
    }

    /* ── 04 Loudspeakers: an EN 54-24 ceiling loudspeaker as in its product photo: the white flange with its rounded rim, the
       finely perforated metal grille (a baked tile, mipmapped, so it stays calm at any size), the cone shadow behind it,
       the white back can, and the two black spring clamps on its sides, the right one on its metal bracket ── */
    function modelSpeaker() {
        var scene = stage(false), rig = new T.Group(), spk = new T.Group(); scene.add(rig); rig.add(spk);
        var flange = new T.Mesh(new T.LatheGeometry(V([[.84, .0], [.85, .045], [.88, .078], [.95, .082], [.99, .062], [1.005, .03], [1.0, .0], [.98, -.015], [.8, -.015]]), 160), white);
        var grid = PH.grille;
        var grille = new T.Mesh(new T.CircleGeometry(.85, 160), std({ color: 0xc9cdd1, map: grid, roughness: .45, metalness: .35 }));
        grille.rotation.x = -Math.PI / 2; grille.position.y = .03;
        var can = new T.Mesh(new T.CylinderGeometry(.8, .77, .62, 128, 1, true), whiteMatte); can.position.y = -.325;
        var back = new T.Mesh(new T.CircleGeometry(.77, 128), whiteMatte); back.rotation.x = Math.PI / 2; back.position.y = -.636;
        spk.add(flange, grille, can, back);
        // the two black spring clamps, opened out past the flange's rim (as photographed at 9 and 3 o'clock), one on its bracket
        [[Math.PI, false], [0, true]].forEach(function (c) {
            var g = new T.Group(); g.rotation.y = c[0]; spk.add(g);
            var clamp = new T.Mesh(new RoundedBox(.2, .16, .2, 2, .035), blackPlastic); clamp.position.set(.98, -.1, 0); g.add(clamp);
            if (c[1]) { var br = new T.Mesh(new RoundedBox(.035, .42, .3, 2, .012), std({ color: 0xc3c8cf, metalness: .85, roughness: .3 })); br.position.set(.83, -.24, 0); g.add(br); }
        });
        // pose: the face toward the viewer, turned a little, as in the studio photo
        spk.rotation.x = .58; spk.rotation.z = -.32;
        return finish(scene, rig, false, -.3);
    }

    /* ── 05 Smart City: the VELOX TOUCH panel (KB: built for smart city applications): its real glass front (velox.ae photo,
       straightened and baked), the screen's interface and blue edge light included, on its wall box ── */
    function modelPanel() {
        var scene = stage(false), rig = new T.Group(); scene.add(rig);
        var F = PH.vt, matte = std({ color: 0x101114, roughness: .5, metalness: .35 });
        var glass = phys({ map: F.tex, color: 0x6e6e6e, emissive: 0xffffff, emissiveMap: F.tex, emissiveIntensity: .5, roughness: .1, metalness: .1, clearcoat: 1, clearcoatRoughness: .04 });
        var front = new T.Mesh(frontUV(new RoundedBox(F.pw, F.ph, .07, 3, .012), F, 0, 0), [matte, matte, matte, matte, glass, matte]);
        front.position.set(0, 1.05, 0); rig.add(front);
        // the back box: 410 × 410 × 120 mm overall (datasheet), so the front and box together are .29 of the width deep
        var box = new T.Mesh(new RoundedBox(F.pw * .945, F.ph * .935, .55, 3, .02), std({ color: 0x0b0c0f, roughness: .55, metalness: .3 }));
        box.position.set(0, 1.05, -.31); rig.add(box);
        return lift(finish(scene, rig, false, .42), 1.35);   // clear of the "Shown" label and the figure chips
    }

    /* ── Smart City: the VELOX VITA 6100 4G panel, to its datasheet (300 × 300 × 100 mm, semi-flush): the black glass front
       is the product's own (velox.ae render, straightened and baked: the screen, the VELOX VITA 4G logo, the LED labels and
       the blue light bars glow softly), on its glass edge, over the 260 mm steel back box ── */
    function modelVita() {
        var scene = stage(true), rig = new T.Group(); scene.add(rig);
        var F = PH.vita, edge = phys({ color: 0x0c0d10, roughness: .18, metalness: .2, clearcoat: 1, clearcoatRoughness: .06 });
        var glass = phys({ map: F.tex, color: 0x8a8a8a, emissive: 0xffffff, emissiveMap: F.tex, emissiveIntensity: .42, roughness: .08, metalness: .1, clearcoat: 1, clearcoatRoughness: .03 });
        var front = new T.Mesh(frontUV(new RoundedBox(F.pw, F.ph, .12, 3, .012), F, 0, 0), [edge, edge, edge, edge, glass, edge]);
        // the panel turns about its own middle (front to back), so the pose keeps it centred
        var g = new T.Group(); g.position.z = .47; rig.add(g);
        front.position.set(0, F.ph / 2 + .02, 0); g.add(front);
        var box = new T.Mesh(new RoundedBox(2.6, 2.6, .88, 3, .02), std({ color: 0x15171b, roughness: .5, metalness: .45 }));
        box.position.set(0, F.ph / 2 + .02, -.5); g.add(box);
        return lift(finish(scene, rig, true, -1.0, 1.12), 1.2);   // clear of the figure chips (family page: four)
    }

    /* ══ PA/VA range (IDA8C, BOUTIQUE, DIVA-8M + DIVA-8S, CD-8): every product is built from its own front view (KB brochures
       and datasheets). Flat print (text, logos, outlines, screens) is the photo itself, straightened and sharpened once into a
       finished texture (workflow/assets/bake-3d); every part that stands out of a panel (keys, switches, LEDs, bezels,
       sockets, knobs, microphones, cords, hooks, locks) is modelled with real depth and carries its own photo pixels on its
       face, so nothing is redrawn or invented ══ */
    // the projective map between the unit square and a quad (TL, TR, BR, BL): fwd(u, v) → photo pixel, inv(x, y) → (u, v)
    function quadMap(q) {
        var x0 = q[0][0], y0 = q[0][1], x1 = q[1][0], y1 = q[1][1], x2 = q[2][0], y2 = q[2][1], x3 = q[3][0], y3 = q[3][1];
        var dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3, dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3;
        var g = 0, h = 0;
        if (dx3 || dy3) { var det = dx1 * dy2 - dx2 * dy1; g = (dx3 * dy2 - dx2 * dy3) / det; h = (dx1 * dy3 - dx3 * dy1) / det; }
        var a = x1 - x0 + g * x1, b = x3 - x0 + h * x3, c = x0, d = y1 - y0 + g * y1, e = y3 - y0 + h * y3, f = y0;
        // the inverse of [[a b c] [d e f] [g h 1]]
        var A = e - f * h, B = c * h - b, C = b * f - c * e, D = f * g - d, E = a - c * g, F = c * d - a * f, G = d * h - e * g, Hh = b * g - a * h, I = a * e - b * d;
        return {
            fwd: function (u, v) { var w = g * u + h * v + 1; return [(a * u + b * v + c) / w, (d * u + e * v + f) / w]; },
            inv: function (x, y) { var w = G * x + Hh * y + I; return [(A * x + B * y + C) / w, (D * x + E * y + F) / w]; }
        };
    }
    // a face: its finished texture (straightened, sharpened and cleaned once by workflow/assets/bake-3d, from the KB's front
    // views) on a pw × ph plate. The quad is the face's four corners in the photo it was measured on: at(x, y) gives the
    // point on the face (centred) for a measured pixel, uv(x, y) its texture position, k the size of one measured pixel.
    function face(name, quad, pw, ph) {
        var m = quadMap(quad), t = loader.load(at('images/products/3d/' + name + '.webp'));
        TEX.push(t); t.colorSpace = T.SRGBColorSpace; t.anisotropy = aniso;
        return {
            tex: t, pw: pw, ph: ph, k: pw / Math.hypot(quad[1][0] - quad[0][0], quad[1][1] - quad[0][1]), uv: m.inv,
            at: function (x, y) { var uv = m.inv(x, y); return [(uv[0] - .5) * pw, (.5 - uv[1]) * ph]; }
        };
    }
    // a faceplate's cut-outs: its rounded corners (r photo pixels) and the rack ears' slots and holes ([x0, y0, x1, y1])
    function plateAlpha(F, r, holes) {
        return canvasTex(512, function (g, s) {
            var kx = s / F.pw, ky = s / F.ph, R = r * F.k;
            g.fillStyle = '#000'; g.fillRect(0, 0, s, s); g.fillStyle = '#fff';
            g.beginPath(); g.roundRect(0, 0, s, s, [{ x: R * kx, y: R * ky }]); g.fill();
            g.fillStyle = '#000';
            holes.forEach(function (h) {
                var a = F.uv(h[0], h[1]), b = F.uv(h[2], h[3]), x = a[0] * s, y = a[1] * s, w = (b[0] - a[0]) * s, hh = (b[1] - a[1]) * s;
                g.beginPath(); g.roundRect(x, y, w, hh, [{ x: w / 2, y: hh / 2 }]); g.fill();
            });
        });
    }
    // a raised part's front shows the panel's own pixels under it: uv from its position on the face
    function frontUV(geo, F, ox, oy) {
        var p = geo.attributes.position, n = geo.attributes.normal, uv = geo.attributes.uv;
        for (var i = 0; i < p.count; i++) if (n.getZ(i) > .25) uv.setXY(i, (p.getX(i) + ox) / F.pw + .5, (p.getY(i) + oy) / F.ph + .5);
        uv.needsUpdate = true; return geo;
    }
    function tint(F, c) { F.tint = c; return F; }
    function skin(F, look) {
        var k = look ? JSON.stringify(look) : ''; F.mats = F.mats || {};
        return F.mats[k] || (F.mats[k] = phys(Object.assign({ color: F.tint || 0xffffff, map: F.tex, roughness: .5, metalness: .2 }, look || {})));
    }
    var GLOSS = { roughness: .3, metalness: 0, clearcoat: .7, clearcoatRoughness: .2 }, GLASS = { roughness: .1, metalness: 0, clearcoat: 1, clearcoatRoughness: .04 };
    var MIC = { color: 0x9c9c9c, roughness: .48, metalness: 0, clearcoat: .25, clearcoatRoughness: .35 }, CHROME = { roughness: .22, metalness: .9 };
    // a raised key, switch or block over its photo rectangle [x0, y0, x1, y1] (photo pixels): d deep, corners rounded r
    function key(F, g, x0, y0, x1, y1, d, r, side, look, z) {
        var a = F.at(x0, y0), b = F.at(x1, y1), w = Math.abs(b[0] - a[0]), h = Math.abs(a[1] - b[1]), cx = (a[0] + b[0]) / 2, cy = (a[1] + b[1]) / 2;
        var m = new T.Mesh(frontUV(new RoundedBox(w, h, d, 2, r), F, cx, cy), [side, side, side, side, skin(F, look), side]);
        m.position.set(cx, cy, (z || 0) + d / 2); g.add(m); return m;
    }
    // an extruded outline (oval keys, flanges, bezels, microphones), its front carrying its own photo
    function slab(F, g, shape, d, side, look, z, bev) {
        var b = bev === undefined ? Math.min(.01, d * .3) : bev;
        var geo = new T.ExtrudeGeometry(shape, { depth: Math.max(.0005, d - 2 * b), bevelEnabled: b > 0, bevelThickness: b, bevelSize: b * .8, bevelSegments: 3, curveSegments: 28 });
        geo.translate(0, 0, (z || 0) + b);
        var m = new T.Mesh(frontUV(geo, F, 0, 0), [skin(F, look), side]); g.add(m); return m;
    }
    function rect(F, x0, y0, x1, y1, rpx) {
        var a = F.at(x0, y0), b = F.at(x1, y1), l = Math.min(a[0], b[0]), r = Math.max(a[0], b[0]), bt = Math.min(a[1], b[1]), tp = Math.max(a[1], b[1]);
        var R = Math.min((rpx || 0) * F.k, (r - l) / 2, (tp - bt) / 2), s = new T.Shape();
        s.moveTo(l + R, bt); s.lineTo(r - R, bt); s.quadraticCurveTo(r, bt, r, bt + R); s.lineTo(r, tp - R); s.quadraticCurveTo(r, tp, r - R, tp);
        s.lineTo(l + R, tp); s.quadraticCurveTo(l, tp, l, tp - R); s.lineTo(l, bt + R); s.quadraticCurveTo(l, bt, l + R, bt);
        return s;
    }
    function oval(F, x, y, rx, ry) { var p = F.at(x, y), s = new T.Shape(); s.absellipse(p[0], p[1], rx * F.k, (ry || rx) * F.k, 0, Math.PI * 2, false, 0); return s; }
    // a frame: an outer rectangle with an inner one cut out (screen bezels, recessed panels)
    function frame(F, o, i, ro, ri) { var s = rect(F, o[0], o[1], o[2], o[3], ro); s.holes.push(rect(F, i[0], i[1], i[2], i[3], ri)); return s; }
    // a smooth outline through photo points
    function outline(F, pts) {
        var v = pts.map(function (p) { var q = F.at(p[0], p[1]); return new T.Vector2(q[0], q[1]); }), s = new T.Shape();
        s.moveTo(v[0].x, v[0].y); s.splineThru(v.slice(1).concat([v[0]])); return s;
    }
    // LEDs: small glossy domes, each wearing its own lit colour from the photo; merged into one mesh
    function leds(F, g, pts, rpx, z) {
        var pos = [], nor = [], uvs = [];
        pts.forEach(function (l) {
            var p = F.at(l[0], l[1]), r = (l[2] || rpx) * F.k;
            var geo = new T.SphereGeometry(r, 12, 5, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2).scale(1, 1, .6).translate(p[0], p[1], z).toNonIndexed();
            frontUV(geo, F, 0, 0);
            pos.push.apply(pos, geo.attributes.position.array); nor.push.apply(nor, geo.attributes.normal.array); uvs.push.apply(uvs, geo.attributes.uv.array);
        });
        var geo = new T.BufferGeometry();
        geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); geo.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
        var m = new T.Mesh(geo, skin(F, GLASS)); g.add(m); return m;
    }
    var rubber = std({ color: 0x0b0c0e, roughness: .42, metalness: .05 });
    var chrome = std({ color: 0xd5d9df, metalness: 1, roughness: .18 });
    var V3 = function (p) { return new T.Vector3(p[0], p[1], p[2]); };
    // a cable through points; a coiled cable along a path (a helix around it, easing in and out at both ends)
    function cable(pts, r) { return new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(V3)), 48, r || .018, 8, false), rubber); }
    function coil(pts, R, turns, r) {
        var cv = new T.CatmullRomCurve3(pts.map(V3)), N = Math.round(turns * 16), fr = cv.computeFrenetFrames(N, false), out = [];
        for (var i = 0; i <= N; i++) {
            var t = i / N, th = t * turns * Math.PI * 2, rr = R * Math.min(1, t * 12, (1 - t) * 12);
            out.push(cv.getPointAt(t).addScaledVector(fr.normals[i], Math.cos(th) * rr).addScaledVector(fr.binormals[i], Math.sin(th) * rr));
        }
        return new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(out), N * 3, r || .016, 6, false), rubber);
    }
    function rod(a, b, r, mat, seg) { // a cylinder from a to b
        var A = V3(a), B = V3(b), m = new T.Mesh(new T.CylinderGeometry(r, r, A.distanceTo(B), seg || 20), mat);
        m.position.copy(A).add(B).multiplyScalar(.5); m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), B.clone().sub(A).normalize()); return m;
    }
    var micRed = phys({ color: 0xa9101a, roughness: .45, clearcoat: .3, clearcoatRoughness: .35 });
    function knob(r, depth, mat, capMat, mark) {
        var g = new T.Group();
        var skirt = new T.Mesh(new T.CylinderGeometry(r * 1.08, r * 1.12, depth * .22, 32), mat); skirt.rotation.x = Math.PI / 2; skirt.position.z = depth * .11; g.add(skirt);
        var body = new T.Mesh(new T.CylinderGeometry(r * .9, r, depth, 24, 1, false), mat); body.rotation.x = Math.PI / 2; body.position.z = depth / 2; g.add(body);
        var cap = new T.Mesh(new T.CylinderGeometry(r * .8, r * .86, .014, 32), capMat); cap.rotation.x = Math.PI / 2; cap.position.z = depth + .004; g.add(cap);
        var line = new T.Mesh(new T.BoxGeometry(r * .12, r * .62, .01), std({ color: mark || 0xe8e8e8, roughness: .4 })); line.position.set(0, r * .42, depth + .012); g.add(line);
        return g;
    }
    // a knob: a knurled body and skirt, its cap wearing the photo's own top (pointer, scale and highlights)
    function knobP(F, g, x, y, rpx, depth, side, z) {
        var p = F.at(x, y), r = rpx * F.k, k = new T.Group();
        var skirt = new T.Mesh(new T.CylinderGeometry(r * 1.04, r * 1.08, depth * .2, 40), side); skirt.rotation.x = Math.PI / 2; skirt.position.z = depth * .1; k.add(skirt);
        var geo = new T.CylinderGeometry(r * .94, r, depth, 40).rotateX(Math.PI / 2).translate(0, 0, depth / 2);
        k.add(new T.Mesh(frontUV(geo, F, p[0], p[1]), [side, skin(F, { roughness: .35, metalness: .45 }), side]));
        k.position.set(p[0], p[1], z || 0); g.add(k); return k;
    }
    var knobBlack = std({ color: 0x141518, roughness: .5, metalness: .2 }), knobGrey = std({ color: 0x9a9da3, roughness: .32, metalness: .8 });
    var knobSlate = std({ color: 0x3c4651, roughness: .35, metalness: .7 }), knobSlateCap = std({ color: 0x56616d, roughness: .3, metalness: .75 });
    var blackKey = std({ color: 0x101114, roughness: .4, metalness: .1 }), amberSide = std({ color: 0xa8761e, roughness: .45 }), yellowSide = std({ color: 0xb59a2a, roughness: .45 });
    var redSide = std({ color: 0x8e0f14, roughness: .4 }), silverSide = std({ color: 0x8d9297, roughness: .35, metalness: .7 }), slate = std({ color: 0x2a3138, roughness: .4, metalness: .5 });

    /* ── IDA8C (front-on photo, ida8-2): rack ears with their four slots, the fireman's microphone in its red housing (vertical
       grille slots, gold ATEÏS plate) standing proud of the panel and below it, the chrome XLR socket, the screen in its silver
       bezel, six amber keys, the MENU key, the red rocker in its frame, and every LED ── */
    // positions measured on the ida8-2 photo (the texture comes from the IDA8 brochure's sharper front view of the same panel)
    var IDA_K = 4.83 / 431;
    PHOTOS.ida = function () { return tint(face('ida8c-face', [[41, 102], [472, 102], [472, 178], [41, 178]], 4.83, 76 * IDA_K), 0xd2d2d2); };
    PHOTOS.idaMic = function () { return face('ida8c-mic', [[108, 93], [162, 93], [162, 190], [108, 190]], 54 * IDA_K, 97 * IDA_K); };
    function ida8cUnit(rig, y) {
        var F = PH.ida, h = F.ph, Z = .045;
        var u = rackUnit(F.tex, h, 2.4, plateAlpha(F, 3, [[43.6, 104.3, 58.6, 110], [43.6, 170.5, 58.6, 175.7], [454.3, 104.3, 467.2, 109.8], [454.3, 170.5, 467.2, 175.5]]), F.tint);
        u.position.y = y + h / 2; rig.add(u);
        var M = PH.idaMic, mic = new T.Group(), c = F.at(135, 141.5);
        mic.position.set(c[0], c[1], Z); u.add(mic);
        slab(M, mic, outline(M, [[112.5, 95.2], [135, 94.7], [157.5, 95.2], [159.3, 98.6], [159.1, 120], [158.2, 150], [156.3, 183.5], [154, 187.4], [135, 187.8], [116.4, 187.4], [114.3, 183.5], [112.2, 150], [110.9, 120], [110.9, 98.6]]), .3, micRed, MIC, 0, .045);
        slab(F, u, oval(F, 85, 157, 13.6, 7.1), .03, silverSide, CHROME, Z);
        var sk = F.at(85, 157), ring = new T.Mesh(new T.TorusGeometry(5.6 * F.k, .008, 10, 36), chrome); ring.position.set(sk[0], sk[1], Z + .03); u.add(ring);
        [[308, 116, 318, 127], [329, 116, 338, 127], [349, 116, 359, 127], [308, 151, 317, 160], [329, 151, 338, 160], [350, 151, 359, 160]].forEach(function (k) {
            key(F, u, k[0] - .3, k[1] - .3, k[2] + .3, k[3] + .3, .035, .012, amberSide, GLOSS, Z);
        });
        slab(F, u, oval(F, 377, 155.6, 8.3, 4.7), .03, amberSide, GLOSS, Z);
        key(F, u, 408, 136.3, 429.7, 154.9, .02, .005, blackKey, { roughness: .45 }, Z);
        key(F, u, 410.2, 138.4, 427.6, 152.8, .045, .008, redSide, GLOSS, Z + .012).rotation.x = -.12;
        slab(F, u, frame(F, [211.4, 108, 300.7, 173.4], [223.6, 117, 287, 162], 1.5, .5), .03, silverSide, { roughness: .3, metalness: .6 }, Z);
        key(F, u, 223.6, 117, 287, 162, .005, .001, blackKey, GLASS, Z);
        var L = [[85, 142], [202, 119.3], [202, 129], [203, 138.8], [202, 148.8], [203, 158.7], [370, 120], [369.5, 126.5]];
        for (var i = 0; i < 8; i++) { L.push([308.3 + 7.24 * i, 134]); L.push([308.3 + 7.24 * i, 143.4]); }
        leds(F, u, L, 2.3, Z);
        var sp = F.at(255, 139.5), scr = glow(0x7fb6ff, .8, .16); scr.position.set(sp[0], sp[1], .08); u.add(scr);
        return { unit: u, h: h };
    }
    function modelIda8() {
        var scene = stage(false), rig = new T.Group(); scene.add(rig);
        ida8cUnit(rig, 0);
        return finish(scene, rig, false, .3);
    }

    /* ── BOUTIQUE VM8 (front view from the BOUTIQUE catalogue, 1482 px across the plate): rack ears with their holes, the
       handheld fireman's microphone (its own front view: grille, embossed ATEÏS, side press-to-talk) hung on the white hanger
       over the speaker grille, its cord down, coiled below the unit and up to the FIREMAN MICROPHONE socket, the EVAC rocker,
       the screen in its bezel, every grey key, 8 knobs (their caps and scales from the photo) and every LED ── */
    var BQ_K = 4.83 / 1482;
    PHOTOS.boutique = function () { return tint(face('boutique-face', [[248, 25], [1730, 25], [1730, 287], [248, 287]], 4.83, 262 * BQ_K), 0xcfcfcf); };
    PHOTOS.boutiqueMic = function () { return face('boutique-mic', [[10, 30], [245, 30], [245, 300], [10, 300]], 235 * BQ_K, 270 * BQ_K); };
    function boutiqueUnit(rig) {
        var F = PH.boutique, M = PH.boutiqueMic, K = BQ_K, h = F.ph, Z = .045, greyKey = std({ color: 0x5d6166, roughness: .45, metalness: .3 });
        var u = rackUnit(F.tex, h, 2.6, plateAlpha(F, 6, [[263, 33, 291, 54], [1696, 33, 1724, 54], [263, 260, 291, 280], [1696, 260, 1724, 280]]), F.tint);
        u.position.y = h / 2; rig.add(u);
        // the hanger, then the microphone hung on it (its top level with the plate's, as photographed on the unit)
        key(F, u, 364, 102, 451, 183, .05, .012, silverSide, { roughness: .35, metalness: .5 }, Z);
        var mc = F.at(127.5 + 276.5, 165 - 12), mic = new T.Group(); mic.position.set(mc[0], mc[1], Z + .07); u.add(mic);
        slab(M, mic, outline(M, [[40, 57], [80, 43], [134, 37], [188, 42], [226, 55], [233, 75], [234, 110], [230, 165], [220, 220], [200, 258], [170, 282], [134, 290], [98, 282], [68, 258], [46, 220], [34, 165], [28, 110], [30, 75]]), .2, micRed, MIC, 0, .06);
        var pt = M.at(21.5, 176), ptt = new T.Mesh(new RoundedBox(.045, 150 * K, .13, 2, .014), blackKey); ptt.position.set(pt[0], pt[1], .1); mic.add(ptt);
        // the cord: down from the microphone, coiled below the unit, up to the socket
        var tip = M.at(134, 290), tipX = mc[0] + tip[0], tipY = mc[1] + tip[1], jk = F.at(563.5, 235.5), zc = Z + .17;
        var low = tipY - .6, a = [tipX - .02, low, zc], b = [jk[0] + .03, low, zc - .03];
        u.add(rod([tipX, tipY + .03, zc], [tipX, tipY - .07, zc], 8 * K, rubber));
        u.add(cable([[tipX, tipY - .05, zc], [tipX, tipY - .25, zc], [a[0], a[1] + .14, zc], a], .02));
        u.add(coil([a, [(a[0] + b[0]) / 2, low - .015, zc - .015], b], .075, 12, .02));
        u.add(cable([b, [b[0] + .01, b[1] + .2, zc - .05], [jk[0], jk[1] - .22, Z + .1], [jk[0], jk[1] - .06, Z + .09]], .02));
        u.add(rod([jk[0], jk[1] - .12, Z + .09], [jk[0], jk[1] - .02, Z + .09], .03, rubber));
        slab(F, u, oval(F, 563.5, 235.5, 11.5), .05, blackKey, { roughness: .4 }, Z);
        // EVAC rocker, screen, keys, knobs, LEDs
        key(F, u, 525, 54, 600, 118, .02, .006, blackKey, { roughness: .45 }, Z);
        key(F, u, 534, 62, 591, 112, .045, .01, redSide, GLOSS, Z + .012).rotation.x = -.12;
        slab(F, u, frame(F, [721, 61, 892, 193], [735, 71.5, 881, 182], 3, 1), .022, slate, { roughness: .4, metalness: .4 }, Z);
        key(F, u, 735, 71.5, 881, 182, .004, .001, blackKey, GLASS, Z);
        [[657, 90, 700, 98], [915, 90, 958, 98], [657, 124, 700, 134], [915, 124, 958, 134], [657, 160, 700, 170], [915, 160, 958, 170], [540, 161, 583, 172],
         [700, 212, 743, 223], [872, 212, 915, 223], [700, 251, 743, 262], [786, 251, 828, 261], [872, 251, 915, 262]].forEach(function (k) {
            key(F, u, k[0] - .5, k[1] - .5, k[2] + .5, k[3] + .5, .025, .006, greyKey, { roughness: .4, metalness: .2 }, Z);
        });
        var COL = [1021.3, 1104.3, 1187, 1271, 1354.1, 1437, 1520, 1604], L = [];
        COL.forEach(function (x, i) {
            key(F, u, x - 21.5, 110.5, x + 21.5, 122.5, .025, .006, greyKey, { roughness: .4, metalness: .2 }, Z);
            knobP(F, u, x + 2.5, 236, 28, .1, knobBlack, Z);
            L.push([x, 97.3], [x, 137.6], [x, 156.5]);
        });
        L.push([927.3, 214.7], [927.1, 229.9], [927.3, 244.6], [927.2, 259.6], [683.5, 218.6], [683.3, 256.9], [636.1, 228.9], [626.6, 81.7], [626.3, 102.2]);
        leds(F, u, L, 4.6, Z);
        return u;
    }
    function modelBoutique() {
        var scene = stage(false), rig = new T.Group(); scene.add(rig);
        boutiqueUnit(rig);
        return finish(scene, rig, false, .3);
    }
    /* ── BOUTIQUE secondary units, 1U (437 × 44 × 260 mm): BTQ-SG8 global unit (the Boutique catalogue's SG8 page) and
       BTQ-SL8 local unit (its datasheet): their fronts with every zone LED, the ears' slots ── */
    PHOTOS.btqsg8 = function () { return tint(face('btqsg8-face', [[324, 166], [3158, 166], [3158, 423], [324, 423]], 4.83, 4.83 * 257 / 2834), 0xd2d2d2); };
    PHOTOS.btqsl8 = function () { return tint(face('btqsl8-face', [[162, 112], [3197, 112], [3197, 388], [162, 388]], 4.83, 4.83 * 276 / 3035), 0xd2d2d2); };
    /* ── BTQ-VM8W wall-mount controller (653 × 735 × 130 mm; the BTQ-VMW datasheet's front view): the steel cabinet,
       its front with the controller panel, the fireman microphone standing proud in its recess, the door lock ── */
    PHOTOS.btqvmw = function () { return tint(face('btqvmw-face', [[79, 102], [1306, 102], [1306, 1492], [79, 1492]], 6.53, 7.35), 0xd2d2d2); };
    function modelBtqVmw() {
        var scene = stage(false), rig = new T.Group(); scene.add(rig);
        var F = PH.btqvmw, steel = std({ color: 0x2b2c30, roughness: .5, metalness: .45 }), g = new T.Group(); g.position.y = F.ph / 2; rig.add(g);
        var box = new T.Mesh(frontUV(new RoundedBox(F.pw, F.ph, 1.3, 3, .03), F, 0, 0), [steel, steel, steel, steel, skin(F, { roughness: .5, metalness: .3 }), steel]);
        box.position.z = -.65; g.add(box);
        slab(F, g, outline(F, [[172, 366], [242, 353], [312, 366], [322, 420], [316, 490], [292, 538], [242, 555], [192, 538], [168, 490], [163, 420]]), .14, micRed, MIC, 0, .035);
        var p = F.at(1233, 798), lock = new T.Mesh(new T.CylinderGeometry(.07, .075, .06, 28), chrome); lock.rotation.x = Math.PI / 2; lock.position.set(p[0], p[1], .03); g.add(lock);
        return finish(scene, rig, false, .3, 1.05);
    }
    function btqSecondary(F, holes) { return rackUnit(F.tex, F.ph, 2.6, plateAlpha(F, 4, holes), F.tint); }
    function btqSg8() { return btqSecondary(PH.btqsg8, [[346, 183, 403, 223], [346, 367, 403, 408], [3080, 183, 3137, 223], [3081, 367, 3137, 408]]); }
    function btqSl8() { return btqSecondary(PH.btqsl8, [[186, 133, 246, 177], [186, 328, 246, 371], [3114, 133, 3174, 177], [3114, 328, 3174, 371]]); }
    // 1U units, framed by their bounding sphere like the VM8, so all four sit at one scale in the BOUTIQUE spotlight
    function modelBtqSg8() { var scene = stage(false), rig = new T.Group(); scene.add(rig); var u = btqSg8(); u.position.y = PH.btqsg8.ph / 2; rig.add(u); return finish(scene, rig, false, .3, 1); }
    function modelBtqSl8() { var scene = stage(false), rig = new T.Group(); scene.add(rig); var u = btqSl8(); u.position.y = PH.btqsl8.ph / 2; rig.add(u); return finish(scene, rig, false, .3, 1); }

    /* ── DIVA (front views from the DIVA brochure: DIVA-8MG2 controller and DIVA-8S slave unit, both units as the card's photo
       pairs them). Controller, behind: its red fist microphone hanging on the left (grille slots, side press-to-talk, ATEÏS
       label), the cord down and in a U to the chrome FIREMAN MIC connector, the red switch, the screen in its bezel, every
       yellow key and pill key, the LED rows, 8 knobs. Slave unit, in front: its 8 keys and LEDs. (The EN54 shields printed
       beside them are a marketing overlay, not part of the products.) ── */
    var DV_K = 4.3 / 911;
    PHOTOS.diva = function () { return tint(face('diva-face', [[54, 10], [965, 10], [965, 182], [54, 182]], 4.3, 172 * DV_K), 0xc4c4c4); };
    PHOTOS.divaMic = function () { return face('diva-mic', [[30, 38], [175, 38], [175, 252], [30, 252]], 145 * DV_K, 214 * DV_K); };
    PHOTOS.divaExt = function () { return tint(face('diva-ext', [[13, 9], [900, 9], [900, 113], [13, 113]], 887 * DV_K, 104 * DV_K), 0xc4c4c4); };
    // a desktop unit (no rack ears): the body as wide as its face
    function deskUnit(F, depth, mat) {
        var g = new T.Group(), body = new T.Mesh(new RoundedBox(F.pw, F.ph, depth, 4, .025), mat); body.position.z = -depth / 2; g.add(body);
        var lid = new T.Mesh(new T.PlaneGeometry(F.pw * .9, depth * .7), std({ map: VENTS, transparent: true, roughness: .5, metalness: .6, depthWrite: false }));
        lid.rotation.x = -Math.PI / 2; lid.position.set(0, F.ph / 2 + .002, -depth * .45); g.add(lid);
        var f = new T.Mesh(new T.PlaneGeometry(F.pw, F.ph), std({ color: F.tint || 0xffffff, map: F.tex, roughness: .5, metalness: .25 })); f.position.z = .002; g.add(f);
        return g;
    }
    function pill(F, g, k, d, side, look, z) { slab(F, g, rect(F, k[0] - .4, k[1] - .4, k[2] + .4, k[3] + .4, (k[3] - k[1]) / 2 + .4), d, side, look, z); }
    // part: undefined = both units (the PA/VA page's card), 'm' = the DIVA-8MG2 controller alone with its microphone, its
    // cord and coil hanging below it, 's' = the DIVA-8S slave unit alone (the DIVA family page's model cards)
    function modelDiva(part) {
        var scene = stage(false), rig = new T.Group(); scene.add(rig);
        var F = PH.diva, X = PH.divaExt, Mf = PH.divaMic, K = DV_K, Z = .002, body = std({ color: 0x1e252c, roughness: .42, metalness: .55 });
        if (part === 's') { var xs = deskUnit(X, 1.8, body); xs.position.set(0, X.ph / 2, 0); rig.add(xs); divaSlave(X, xs, Z); return finish(scene, rig, false, .3); }
        var cu = deskUnit(F, 2.3, body), cz = part ? 0 : -2.1, cy = 1.55 + F.ph / 2;
        cu.position.set(part ? 0 : -.72, cy, cz); rig.add(cu);
        if (!part) { var xu = deskUnit(X, 1.8, body); xu.position.set(.8, X.ph / 2, 0); rig.add(xu); divaSlave(X, xu, Z); }
        // controller
        key(F, cu, 172, 30, 224, 76, .02, .006, blackKey, { roughness: .45 }, Z);
        key(F, cu, 177.5, 37, 218.5, 71, .045, .01, redSide, GLOSS, Z + .012).rotation.x = -.12;
        slab(F, cu, frame(F, [282, 17, 437, 97], [320, 28, 402, 90], 2, 1), .022, slate, { roughness: .4, metalness: .4 }, Z);
        key(F, cu, 320, 28, 402, 90, .004, .001, blackKey, GLASS, Z);
        [[447, 34, 470, 54], [484, 34, 507, 54], [249, 35, 271, 54], [249, 67, 271, 88], [448, 67, 470, 88], [485, 66, 507, 88], [331, 111, 354, 132], [381, 112, 404, 132], [331, 150, 354, 171], [382, 150, 404, 170],
         [515, 99, 537, 120], [572, 100, 594, 120], [628, 99, 650, 120], [685, 99, 706, 120], [742, 99, 763, 120], [798, 99, 819, 120], [854, 99, 875, 120], [910, 99, 932, 120]].forEach(function (k) {
            key(F, cu, k[0] - .4, k[1] - .4, k[2] + .4, k[3] + .4, .03, .008, yellowSide, GLOSS, Z);
        });
        [[271, 111, 310, 131], [274, 150, 310, 170], [225, 98, 268, 112], [451, 96, 489, 107], [431, 115, 489, 127], [432, 136, 489, 148], [431, 157, 489, 169]].forEach(function (k) { pill(F, cu, k, .03, yellowSide, GLOSS, Z); });
        var COL = [526.4, 582.5, 638.6, 695.5, 752.4, 808.1, 864.8, 920.7], L = [[257, 148], [366, 121.7], [416, 121.7], [414, 155.5], [414, 165.5]];
        COL.forEach(function (x, i) { knobP(F, cu, x, 150, 21.5, .1, knobSlate, Z); L.push([x, 42.5], [x, 55], [x, 67.5], [x, 82]); });
        leds(F, cu, L, 3.6, Z);
        var gl = F.at(207.5, 147.5), gland = new T.Mesh(new T.CylinderGeometry(11 * K, 12 * K, .1, 28), chrome); gland.rotation.x = Math.PI / 2; gland.position.set(gl[0], gl[1], Z + .05); cu.add(gland);
        var nut = new T.Mesh(new T.CylinderGeometry(13.5 * K, 13.5 * K, .03, 6), chrome); nut.rotation.x = Math.PI / 2; nut.position.set(gl[0], gl[1], Z + .015); cu.add(nut);
        // the fist microphone hanging on the controller's left, its press-to-talk on the side
        var m0 = F.at(102.5, 145), mic = new T.Group(); mic.position.set(cu.position.x + m0[0], cy + m0[1], cz + .07); rig.add(mic);
        slab(Mf, mic, outline(Mf, [[58, 43], [110, 42], [160, 44], [167, 52], [168, 100], [166, 235], [160, 244.5], [110, 246], [60, 244.5], [50, 236], [48, 100], [49, 52]]), .3, micRed, MIC, 0, .05);
        var pt = Mf.at(42, 106), pk = new T.Mesh(new RoundedBox(.05, 88 * K, .16, 2, .015), blackKey); pk.position.set(pt[0], pt[1], .15); mic.add(pk);
        // the cord: down from the microphone, a U of coils, up to the connector
        var P = function (x, y, z) { var p = F.at(x, y); return [cu.position.x + p[0], cy + p[1], z]; }, zc = cz + .22;
        var t0 = P(105, 246, zc), ga = P(207.5, 147.5, cz + .1), mx = t0[0], ux = ga[0] + .22;
        rig.add(rod(t0, [mx, t0[1] - .16, zc], 9 * K, rubber));
        var u0 = [mx, t0[1] - .4, zc + .04], u1 = [ux, t0[1] - .36, zc + .08];
        rig.add(cable([[mx, t0[1] - .15, zc], [mx, t0[1] - .3, zc + .02], u0], .02));
        rig.add(coil([u0, [mx - .06, .95, zc + .14], [mx - .02, .3, zc + .24], [(mx + ux) / 2, .1, zc + .3], [ux + .06, .32, zc + .24], [ux + .04, .95, zc + .14], u1], .085, 26, .018));
        rig.add(cable([u1, [ux - .03, u1[1] + .3, zc + .04], [ga[0] + .02, ga[1] - .2, cz + .14], [ga[0], ga[1] - .04, cz + .1]], .02));
        return finish(scene, rig, false, .3);
    }

    // the DIVA-8S slave unit's raised parts: its 8 keys and every LED
    function divaSlave(X, xu, Z) {
        [[457, 79, 479, 105], [513, 79, 535, 105], [569, 79, 591, 105], [626, 79, 647, 105], [681, 79, 703, 105], [737, 79, 758, 105], [792, 79, 813, 105], [847, 79, 868, 105]].forEach(function (k) {
            key(X, xu, k[0] - .4, k[1] - .4, k[2] + .4, k[3] + .4, .03, .008, yellowSide, GLOSS, Z);
        });
        var LX = [];
        [467.5, 525, 580, 636, 691, 747.5, 803.5, 859].forEach(function (x) { LX.push([x, 24], [x, 38.5], [x, 52.5], [x, 66.5]); });
        [155, 172.5, 190, 205, 225, 242.5, 260, 277.5, 295, 312.5, 332.5, 352.5].forEach(function (x) { LX.push([x, 101]); });
        leds(X, xu, LX, 3, Z);
    }

    /* ── CD-8 wall console (front view from the CD8 datasheet): the grey box, its raised frame round the recessed panel and
       the ledge at its foot, the red fist microphone on its black hook, the cord down to the chrome coupling and its coil
       along the ledge, LED TEST, ALL CALL RELEASE and eight zone keys, every LED, the chrome key lock ── */
    var CD_K = 3 / 702;
    PHOTOS.cd8 = function () { return tint(face('cd8-face', [[0, 4], [702, 4], [702, 440], [0, 440]], 3, 436 * CD_K), 0xb0b0b0); };
    PHOTOS.cd8Mic = function () { return face('cd8-mic', [[60, 40], [215, 40], [215, 285], [60, 285]], 155 * CD_K, 245 * CD_K); };
    function modelCd8() {
        var scene = stage(false), rig = new T.Group(); scene.add(rig);
        var F = PH.cd8, M = PH.cd8Mic, K = CD_K, pw = F.pw, ph = F.ph, d = .62, Z = .002, grey = std({ color: 0x45494d, roughness: .5, metalness: .45 });
        var u = new T.Group(); u.position.y = ph / 2; rig.add(u);
        var box = new T.Mesh(new RoundedBox(pw, ph, d, 4, .04), grey); box.position.z = -d / 2; u.add(box);
        var front = new T.Mesh(new T.PlaneGeometry(pw, ph), std({ color: F.tint, map: F.tex, roughness: .55, metalness: .2 })); front.position.z = Z; u.add(front);
        slab(F, u, frame(F, [0, 4, 702, 440], [62, 46, 632, 407], 6, 0), .035, grey, { roughness: .45, metalness: .45 }, Z, .006);
        key(F, u, 62, 380, 632, 407, .07, .004, grey, { roughness: .45, metalness: .45 }, Z);
        [[246.9, 198.9], [247.9, 274.4], [286.8, 275], [315.6, 275.3], [344.8, 275.3], [373.3, 275.4], [402.4, 275.9], [431.7, 276.1], [460.6, 276.2], [489.4, 276.3]].forEach(function (k) {
            slab(F, u, oval(F, k[0], k[1], 11.5), .035, blackKey, GLOSS, Z);
        });
        var L = [[267.1, 174.4], [522, 254], [522, 302], [539, 302]];
        [284, 312.5, 340.6, 368.8, 396.9, 426.3, 455, 484.4].forEach(function (x) { L.push([x, 233], [x, 250.6]); });
        leds(F, u, L, 3.4, Z);
        key(F, u, 70, 55, 85.5, 160, .24, .012, blackKey, { roughness: .45 }, Z);
        var mc = F.at(137.5, 162.5), mic = new T.Group(); mic.position.set(mc[0], mc[1], Z + .06); u.add(mic);
        slab(M, mic, outline(M, [[90, 47], [145, 46.5], [200, 47], [205, 53], [205.5, 150], [204, 240], [195, 251], [145, 253], [95, 251], [86, 240], [84.5, 150], [85, 53]]), .26, micRed, MIC, 0, .05);
        var P = function (x, y, z) { var p = F.at(x, y); return [p[0], p[1], z]; }, zc = Z + .19;
        u.add(rod(P(147, 252, zc), P(147, 276, zc), 8 * K, rubber));
        u.add(cable([P(147, 274, zc), P(145, 295, zc - .01), P(146, 318, zc - .02)], .02));
        u.add(rod(P(145, 318, zc - .02), P(150, 372, zc - .03), 16 * K, chrome, 24));
        u.add(cable([P(150, 368, zc - .03), P(160, 362, zc - .02), P(172, 356, zc)], .024));
        u.add(coil([P(172, 356, zc), P(340, 355, zc + .01), P(500, 354, zc)], .125, 22, .026));
        u.add(cable([P(500, 354, zc), P(512, 348, zc - .04), P(514, 368, zc - .1), P(505, 378, Z + .08)], .024));
        var lk = F.at(650, 220);
        var ringL = new T.Mesh(new T.CylinderGeometry(40 * K, 41 * K, .02, 48), chrome); ringL.rotation.x = Math.PI / 2; ringL.position.set(lk[0], lk[1], Z + .01); u.add(ringL);
        var lock = new T.Mesh(new T.CylinderGeometry(22 * K, 23 * K, .07, 40), chrome); lock.rotation.x = Math.PI / 2; lock.position.set(lk[0], lk[1], Z + .035); u.add(lock);
        var slot = new T.Mesh(new T.BoxGeometry(.022, 26 * K, .02), blackKey); slot.position.set(lk[0], lk[1], Z + .066); slot.rotation.z = .55; u.add(slot);
        return finish(scene, rig, false, .28);
    }

    /* ══ Commercial & Pro Audio (front views from the products' datasheets and brochures, baked) ══ */
    var TX_K = 4.83 / 1904.5, XC_K = 4.83 / 2035, PS_K = 2.6 / 1411;
    PHOTOS.dpa = function () { return tint(face('dpa8060-face', [[55, 28], [2018, 28], [2018, 387], [55, 387]], 4.83, 4.83 * 359 / 1963), 0xd2d2d2); };
    PHOTOS.ps = function () { return tint(face('prostream-face', [[29, 100], [1440, 100], [1440, 395], [29, 395]], 2.6, 295 * PS_K), 0xd8d8d8); };
    PHOTOS.tx = function () { return tint(face('tunexu-face', [[27, 25], [1931.5, 25], [1931.5, 196], [27, 196]], 4.83, 171 * TX_K), 0xd2d2d2); };
    PHOTOS.xc = function () { return tint(face('xchange-face', [[32, 127], [2067, 127], [2067, 310], [32, 310]], 4.83, 183 * XC_K), 0xd2d2d2); };
    PHOTOS.pmuc = function () { return tint(face('pmuc-top', [[55, 717], [455, 596], [641, 705], [300, 858]], 1.9, 1.32), 0xb0b0b0); };
    PHOTOS.hpu = function () { return tint(face('hpu-face', [[177, 250], [465, 140], [540, 598], [270, 752]], 1.5, 1.9), 0xa8a8a8); };
    PHOTOS.agrille = function () {
        var t = loader.load(at('images/products/3d/array-grille.webp'));
        TEX.push(t); t.colorSpace = T.SRGBColorSpace; t.anisotropy = aniso; t.wrapS = t.wrapT = T.RepeatWrapping;
        return t;
    };
    // a rack handle: a black bar bowed out from the front, its two feet on the ear
    function handle(g, x, y0, y1, out) {
        var c = new T.CatmullRomCurve3([V3([x, y0, 0]), V3([x, y0 + .02, out * .8]), V3([x, (y0 + y1) / 2, out]), V3([x, y1 - .02, out * .8]), V3([x, y1, 0])]);
        g.add(new T.Mesh(new T.TubeGeometry(c, 32, .035, 12, false), std({ color: 0x141518, roughness: .35, metalness: .3 })));
    }

    /* ── DPA8060 (amplifiers section): the DPA datasheet's front view: the ears' four holes, its 27 LEDs ── */
    function modelDpa8060() {
        var scene = stage(false), rig = new T.Group(); scene.add(rig);
        var F = PH.dpa, Z = .045;
        var u = rackUnit(F.tex, F.ph, 2.8, plateAlpha(F, 5, [[71, 40, 111, 67], [1963, 41, 2003, 68], [71, 350, 111, 376], [1963, 351, 2001, 378]]), F.tint);
        u.position.y = F.ph / 2; rig.add(u);
        var L = [];
        [832.5, 919.2, 965.4, 1011.8, 1058.1, 1103.5, 1149, 1195.8, 1241.2].forEach(function (x) { L.push([x, 157.5], [x, 207.3], [x, 256.3]); });
        leds(F, u, L, 5.5, Z);
        return finish(scene, rig, false, .3, 1.1);
    }

    /* ── PRO-STREAM: the streaming box (its datasheet's front view): the rounded black body, the IR window, the four status
       LEDs (AUX IN, NET, BT, USB) ── */
    function modelProstream() {
        var scene = stage(false), rig = new T.Group(); scene.add(rig);
        var F = PH.ps, d = 1.62, u = new T.Group(); u.position.y = F.ph / 2; rig.add(u);
        var body = new T.Mesh(new RoundedBox(F.pw, F.ph, d, 5, .06), std({ color: 0x18191c, roughness: .45, metalness: .25 })); body.position.z = -d / 2; u.add(body);
        var front = new T.Mesh(new T.PlaneGeometry(F.pw - .1, F.ph - .06), std({ color: F.tint, map: F.tex, roughness: .45, metalness: .2 }));
        front.position.z = .002; u.add(front);
        front.geometry.attributes.uv.array.forEach(function (v, i, a) { a[i] = i % 2 ? .03 / F.ph + v * (1 - .06 / F.ph) : .05 / F.pw + v * (1 - .1 / F.pw); });
        slab(F, u, oval(F, 302, 272, 50), .012, blackKey, GLASS, .002, .004);
        leds(F, u, [[918, 271], [992, 271], [1067, 271], [1139, 271]], 12, .002);
        return finish(scene, rig, false, .38);
    }

    /* ── PRO-STREAM PLUS (item 15): the streaming amplifier, 120 × 37 × 113 mm (its datasheet): the black body under its
       light aluminium cover, the two green front LEDs (device status, IR remote) and the Wi-Fi and Bluetooth antennas at
       the back corners. The datasheet's front view carries callout lines, so its plain front is drawn, not photographed ── */
    function modelPsplus() {
        var scene = stage(false), rig = new T.Group(); scene.add(rig);
        var W = 1.2, H = .37, D = 1.13, g = new T.Group(); g.position.y = H / 2; rig.add(g);
        var black = std({ color: 0x151618, roughness: .45, metalness: .25 }), alu = std({ color: 0x9a9ea2, roughness: .38, metalness: .7 });
        g.add(new T.Mesh(new RoundedBox(W, H, D, 4, .03), black));
        var cover = new T.Mesh(new RoundedBox(W + .012, .035, D + .012, 2, .012), alu); cover.position.y = H / 2 - .005; g.add(cover);
        var green = std({ color: 0x2bd45a, emissive: 0x1fc04c, emissiveIntensity: 1.6, roughness: .2 });
        [-.333, .331].forEach(function (x) { var led = new T.Mesh(new T.SphereGeometry(.02, 16, 8), green); led.scale.z = .6; led.position.set(x * W, -.01, D / 2 + .003); g.add(led); });
        var rub = std({ color: 0x111214, roughness: .6, metalness: .05 });
        [-.364, .366].forEach(function (x) {
            var a = new T.Group(); a.position.set(x * W, H / 2, -D / 2 + .12); g.add(a);
            var hinge = new T.Mesh(new T.CylinderGeometry(.045, .05, .1, 20), rub); hinge.position.y = .05; a.add(hinge);
            var rod = new T.Mesh(new T.CylinderGeometry(.03, .042, 1.05, 20), rub); rod.position.y = .1 + .525; a.add(rod);
            var tip = new T.Mesh(new T.SphereGeometry(.03, 16, 8), rub); tip.position.y = .1 + 1.05; a.add(tip);
        });
        // the antennas make it tall: aim lower, so the low box sits clear of the stage's figure chips
        var m = finish(scene, rig, false, .38, 1.15); m.target.y -= .3; return m;
    }

    /* ── Messenger Pro: the SMARTVOX-II-30 and II-60 steerable columns side by side, as in the brochure, to their real sizes
       (847 and 1416 mm high, 100 × 152 mm): white RAL 9016 aluminium bodies (the datasheet's colour), the fine perforated
       front, the end caps, the iron wall bracket. part: undefined = both (Audio), 30 / 60 = one column ── */
    function modelMessenger(part) {
        var scene = stage(false), rig = new T.Group(); scene.add(rig);
        var mm = .003, alu = phys({ color: 0xeceef0, roughness: .36, metalness: .25, clearcoat: .3, clearcoatRoughness: .35 }), cap = std({ color: 0xdfe2e5, roughness: .32, metalness: .4 });
        var cols = part ? [[part === 30 ? 847 : 1416, 0, 0]] : [[847, -.4, .32], [1416, .4, -.32]];
        cols.forEach(function (c) {
            var h = c[0] * mm, w = 100 * mm, d = 152 * mm, g = new T.Group(); g.position.set(c[1], h / 2, c[2]); rig.add(g);
            var body = new T.Mesh(new RoundedBox(w, h, d, 3, .012), alu); g.add(body);
            var geo = new T.PlaneGeometry(w * .86, h - .05), uv = geo.attributes.uv;
            for (var i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2, uv.getY(i) * 2 * (h - .05) / (w * .86));
            var grille = new T.Mesh(geo, std({ color: 0xd6d9dc, map: PH.agrille, roughness: .45, metalness: .3 })); grille.position.z = d / 2 + .001; g.add(grille);
            [1, -1].forEach(function (s) { var e = new T.Mesh(new RoundedBox(w * 1.02, .012, d * 1.02, 2, .004), cap); e.position.y = s * (h / 2 - .006); g.add(e); });
            var br = new T.Mesh(new RoundedBox(.022, .14, .1, 2, .006), std({ color: 0x2a2d32, roughness: .5, metalness: .4 })); br.position.set(-w / 2 - .011, h * .2, -d * .15); g.add(br);
        });
        return part ? tall(finish(scene, rig, false, -.5, 1.3)) : finish(scene, rig, false, -.5, 1.3);
    }

    /* ── TuneXu (AM/FM tuner) and Xchange-300 (CD/USB/SD player and RDS receiver): both 1U units, as the card pairs them,
       from their datasheets' front views: rack handles, ear slots, every key, the knobs (photo caps), the displays, LEDs ── */
    function rack1U(F, depth, holes) {
        var u = rackUnit(F.tex, F.ph, depth, plateAlpha(F, 4, holes), F.tint); return u;
    }
    // part: undefined = both units (the Audio page's card), 't' = the TuneXu alone, 'x' = the Xchange-300 alone (Music players)
    function modelTunexu(part) {
        var scene = stage(false), rig = new T.Group(); scene.add(rig);
        var X = PH.xc, Tx = PH.tx, Z = .045;
        // the Xchange-300 behind, the TuneXu in front, both standing on the floor
        if (part !== 't') {
        var xu = rack1U(X, 2.5, [[49, 142, 91, 167.5], [2010, 138, 2051, 163], [50.5, 275, 88, 300], [2012, 270.5, 2049, 295.5]]);
        xu.position.set(part ? 0 : -.6, X.ph / 2, part ? 0 : -1.85); rig.add(xu);
        [[1212.8, 196], [1288.7, 196], [1364.2, 196], [1667.2, 196], [1128.5, 228.4], [1213, 259], [1263.7, 259], [1314, 259], [1364.7, 259], [1414.8, 259], [1465.4, 259], [1515.8, 259], [1565.7, 259], [1616.7, 259], [1666.4, 259], [1741.8, 257.6]].forEach(function (k) {
            slab(X, xu, oval(X, k[0], k[1], 15.5), .03, blackKey, GLOSS, Z);
        });
        pill(X, xu, [1488.5, 218.5, 1545, 241], .03, blackKey, GLOSS, Z);
        knobP(X, xu, 1821, 226, 23, .07, knobGrey, Z);
        key(X, xu, 720.5, 221, 1006.5, 273, .006, .002, blackKey, GLASS, Z);
        var hx0 = X.at(118, 0)[0], hx1 = X.at(1982, 0)[0];
        [hx0, hx1].forEach(function (x) { handle(xu, x, -X.ph / 2 + .05, X.ph / 2 - .05, .16); });
        }
        if (part === 'x') return finish(scene, rig, false, .3, .9);
        var tu = rack1U(Tx, 1.2, [[41.5, 32.5, 78.5, 56.5], [1876, 39, 1917.5, 64], [42, 157.5, 78, 181.5], [1876, 164.5, 1915.5, 188.5]]);
        tu.position.set(part ? 0 : .6, Tx.ph / 2, 0); rig.add(tu);
        [1039.9, 1118.7, 1197.8, 1277.1, 1356.8, 1435.7].forEach(function (x) { [100, 159].forEach(function (y) { slab(Tx, tu, oval(Tx, x, y, 15.5), .03, silverSide, { roughness: .35, metalness: .3 }, Z); }); });
        knobP(Tx, tu, 1685, 113, 24, .07, knobGrey, Z);
        key(Tx, tu, 657, 75, 940, 135, .006, .002, blackKey, GLASS, Z);
        key(Tx, tu, 472, 122, 508, 143, .02, .003, blackKey, { roughness: .4 }, Z);
        leds(Tx, tu, [[1593.5, 83.3], [1594, 99.5], [1593.5, 119.5], [1593.5, 140.5], [1593.3, 157]], 5, Z);
        var tx0 = Tx.at(107, 0)[0], tx1 = Tx.at(1848, 0)[0];
        [tx0, tx1].forEach(function (x) { handle(tu, x, -Tx.ph / 2 + .05, Tx.ph / 2 - .05, .16); });
        return finish(scene, rig, false, .3, .9);
    }

    /* ── MAGELLAN COMPACT (intercom section; from its brochure): the PMUC desk unit (sloped metal body, its top with the
       speaker slots, keys, LEDs and print, the black gooseneck microphone) and the HPU wedge loudspeaker (perforated front,
       ATEÏS badge) ── */
    // part: undefined = both (Audio, finder), 'p' = the PMUC desk unit, 'h' = the HPU loudspeaker (MAGELLAN page)
    function modelMagellan(part) {
        var scene = stage(false), rig = new T.Group(); scene.add(rig);
        var P = PH.pmuc, Hf = PH.hpu, steel = std({ color: 0x7b8086, roughness: .38, metalness: .6 }), dark = std({ color: 0x4f5359, roughness: .42, metalness: .55 });
        // PMUC: a desk unit with a sloped top (front .3, back .55 high, 1.32 deep, 1.9 wide)
        var pm = new T.Group(); pm.position.set(part ? 0 : -.85, 0, part ? 0 : .35); pm.rotation.y = .35; if (part !== 'h') rig.add(pm);
        var sh = new T.Shape(); sh.moveTo(0, 0); sh.lineTo(0, .3); sh.lineTo(-1.3, .55); sh.lineTo(-1.3, 0); sh.closePath();
        var body = new T.Mesh(new T.ExtrudeGeometry(sh, { depth: P.pw, bevelEnabled: true, bevelThickness: .015, bevelSize: .015, bevelSegments: 2 }), steel);
        body.rotation.y = -Math.PI / 2; body.position.x = P.pw / 2; pm.add(body);
        var slope = Math.atan2(.25, 1.3), top = new T.Group(); top.position.set(0, .425 + .017, -.65); top.rotation.x = -Math.PI / 2 + slope; pm.add(top);
        top.add(new T.Mesh(new T.PlaneGeometry(P.pw, P.ph), std({ color: P.tint, map: P.tex, roughness: .4, metalness: .45 })));
        [[505, 726], [548, 706]].forEach(function (k) { slab(P, top, oval(P, k[0], k[1], 13), .025, std({ color: 0xe8e9eb, roughness: .35 }), { roughness: .35, metalness: .1 }, .001); });
        leds(P, top, [[470, 712], [506, 690]], 5, .001);
        // the gooseneck: a black collar on the top, the flexible neck curving up and forward, the foam windscreen
        var b = P.at(170, 712), base = new T.Vector3(b[0], b[1], 0).applyMatrix4(new T.Matrix4().makeRotationX(-Math.PI / 2 + slope)).add(top.position);
        var collar = new T.Mesh(new T.CylinderGeometry(.075, .09, .07, 28), blackPlastic); collar.position.copy(base).add(new T.Vector3(0, .035, 0)); pm.add(collar);
        var neck = new T.CatmullRomCurve3([base.clone().add(new T.Vector3(0, .05, 0)), base.clone().add(new T.Vector3(.02, .5, .05)), base.clone().add(new T.Vector3(.18, .95, .3)), base.clone().add(new T.Vector3(.5, 1.3, .62)), base.clone().add(new T.Vector3(.72, 1.48, .82))]);
        pm.add(new T.Mesh(new T.TubeGeometry(neck, 64, .022, 10, false), std({ color: 0x17181b, roughness: .4, metalness: .3 })));
        var tip = neck.getPoint(1), dir = neck.getTangent(1);
        var ring = new T.Mesh(new T.CylinderGeometry(.032, .032, .05, 20), chrome); ring.position.copy(tip); ring.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), dir); pm.add(ring);
        var foam = new T.Mesh(new T.SphereGeometry(.1, 28, 18), std({ color: 0x0e0f11, roughness: .9 })); foam.scale.set(1, 1.35, 1); foam.position.copy(tip).addScaledVector(dir, .13); foam.quaternion.copy(ring.quaternion); pm.add(foam);
        // HPU: a wedge loudspeaker, its perforated front leaning back
        var hp = new T.Group(); hp.position.set(part ? 0 : 1.05, 0, part ? 0 : -.45); hp.rotation.y = -.25; if (part !== 'p') rig.add(hp);
        var wsh = new T.Shape(); wsh.moveTo(0, 0); wsh.lineTo(-.42, 1.85); wsh.lineTo(-.86, 1.85); wsh.lineTo(-.86, 0); wsh.closePath();
        var wedge = new T.Mesh(new T.ExtrudeGeometry(wsh, { depth: Hf.pw, bevelEnabled: true, bevelThickness: .012, bevelSize: .012, bevelSegments: 2 }), dark);
        wedge.rotation.y = -Math.PI / 2; wedge.position.x = Hf.pw / 2; hp.add(wedge);
        var lean = Math.atan2(.42, 1.85), fr = new T.Mesh(new T.PlaneGeometry(Hf.pw, Hf.ph), std({ color: Hf.tint, map: Hf.tex, roughness: .4, metalness: .5 }));
        fr.position.set(0, .925, -.21 + .014); fr.rotation.x = -lean; hp.add(fr);
        return part ? lift(finish(scene, rig, false, .2, 1.08), 1.35) : finish(scene, rig, false, .2, 1.08);
    }

    /* ══ MAGELLAN (item 29): the UC-AEC system's parts from its brochure (page 2 at 600 dpi) ══ */
    PHOTOS.ucFace = function () { return face('ucaec-face', [[68, 60], [1590, 60], [1590, 320], [68, 320]], 1.6, .273); };
    PHOTOS.ucBack = function () { return face('ucaec-back', [[68, 326], [1590, 326], [1590, 578], [68, 578]], 1.6, .265); };
    var magSteel = std({ color: 0xa7acb2, roughness: .35, metalness: .7 }), magFoam = std({ color: 0x0e0f11, roughness: .9 }), magKey = std({ color: 0x1b1c1f, roughness: .5 });
    /* ── UC-AEC central unit: the slate-blue box, its front (ATEÏS, power and fault LEDs, LAN, loop current) and back
       (DC power, vents, loop output, speaker and mic/logic connectors) as photographed, so the back is turned toward the
       camera beside the front ── */
    function modelUcaec() {
        var scene = stage(false), rig = new T.Group(), g = new T.Group(); scene.add(rig); rig.add(g);
        var F = PH.ucFace, B = PH.ucBack, W = 1.6, H = .273, D = 1.1; g.position.y = H / 2;
        g.add(new T.Mesh(new RoundedBox(W, H, D, 3, .012), std({ color: 0x323d50, roughness: .45, metalness: .45 })));
        var fr = new T.Mesh(new T.PlaneGeometry(W - .01, H - .006), std({ map: F.tex, roughness: .45, metalness: .3 })); fr.position.z = D / 2 + .001; g.add(fr);
        var bk = new T.Mesh(new T.PlaneGeometry(W - .01, H - .006), std({ map: B.tex, roughness: .45, metalness: .3 })); bk.rotation.y = Math.PI; bk.position.z = -D / 2 - .001; g.add(bk);
        var lan = new T.Mesh(new RoundedBox(.1, .08, .03, 2, .006), std({ color: 0x3a3a38, roughness: .5, metalness: .4 })); lan.position.set(F.at(927, 170)[0], F.at(927, 170)[1], D / 2 + .012); g.add(lan);
        g.rotation.y = -.35;
        return finish(scene, rig, false, -.62);
    }
    /* ── MASv2 desktop agent microphone and MAPv2 built-in agent microphone: the steel base or plate with its two control
       keys and LEDs, the black gooseneck and foam windscreen ── */
    function modelMasMap() {
        var scene = stage(false), rig = new T.Group(); scene.add(rig);
        var led = std({ color: 0x55d16a, emissive: 0x1f7a33, roughness: .3 });
        function keys(g, y, z) { [-.12, .12].forEach(function (x) { var k = new T.Mesh(new T.CylinderGeometry(.045, .045, .025, 24), magKey); k.position.set(x, y, z); g.add(k); var l = new T.Mesh(new T.SphereGeometry(.014, 12, 8), led); l.position.set(x, y, z - .1); g.add(l); }); }
        function head() { var h = new T.Mesh(new T.SphereGeometry(.09, 24, 16), magFoam); h.scale.set(1, 1.4, 1); return h; }
        var neckMat = std({ color: 0x17181b, roughness: .4, metalness: .3 });
        // MASv2: a sloped desk base
        var ms = new T.Group(); ms.position.set(-.62, 0, .2); ms.rotation.y = .3; rig.add(ms);
        var sh = new T.Shape(); sh.moveTo(0, 0); sh.lineTo(0, .12); sh.lineTo(-.62, .2); sh.lineTo(-.62, 0); sh.closePath();
        var base = new T.Mesh(new T.ExtrudeGeometry(sh, { depth: .78, bevelEnabled: true, bevelThickness: .012, bevelSize: .012, bevelSegments: 2 }), magSteel); base.rotation.y = -Math.PI / 2; base.position.set(.39, 0, .31); ms.add(base);
        keys(ms, .17, .24);
        gooseneck(ms, new T.Vector3(0, .2, -.15), [[0, .02, 0], [0, .5, 0], [.05, 1.05, .12], [.18, 1.45, .32], [.28, 1.62, .46]], .018, neckMat, head());
        // MAPv2: a flat plate fitted into the counter
        var mp = new T.Group(); mp.position.set(.72, 0, -.15); mp.rotation.y = -.2; rig.add(mp);
        var plate = new T.Mesh(new RoundedBox(.72, .04, .5, 2, .01), magSteel); plate.position.y = .02; mp.add(plate);
        keys(mp, .045, .12);
        gooseneck(mp, new T.Vector3(0, .04, -.1), [[0, .02, 0], [0, .45, 0], [.04, .9, .1], [.14, 1.2, .28], [.22, 1.33, .4]], .018, neckMat, head());
        return lift(finish(scene, rig, false, .1), 1.35);
    }
    /* ── MC and MCU vandal-proof client microphones: the wall plate (MC) and the round base (MCU), each with its short
       steel stem and microphone capsule; ATEÏS badge on the plate ── */
    function modelMcMcu() {
        var scene = stage(false), rig = new T.Group(); scene.add(rig);
        var capsule = std({ color: 0x2b2d31, roughness: .6, metalness: .3 });
        function mic(g, base, dir, len) {
            var d = dir.clone().normalize(), stem = new T.Mesh(new T.CylinderGeometry(.035, .045, len, 24), magSteel); stem.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), d); stem.position.copy(base).addScaledVector(d, len / 2); g.add(stem);
            var cap = new T.Mesh(new T.CylinderGeometry(.075, .07, .11, 28), capsule); cap.quaternion.copy(stem.quaternion); cap.position.copy(base).addScaledVector(d, len + .05); g.add(cap);
            var ring = new T.Mesh(new T.TorusGeometry(.075, .012, 10, 32), magSteel); ring.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), d); ring.position.copy(base).addScaledVector(d, len + .1); g.add(ring);
        }
        // MC: the tall wall plate, the microphone leaning out from its upper part
        var mc = new T.Group(); mc.position.set(-.45, 0, 0); mc.rotation.y = .25; rig.add(mc);
        var pl = new T.Mesh(new RoundedBox(.32, 1.45, .05, 2, .02), magSteel); pl.position.y = .725; mc.add(pl);
        var badge = new T.Mesh(new RoundedBox(.1, .1, .012, 1, .006), std({ color: 0x2a3550, roughness: .4 })); badge.position.set(0, .16, .03); mc.add(badge);
        var lg = new T.Mesh(new T.ConeGeometry(.03, .04, 3), std({ color: 0xc9a23a, roughness: .35, metalness: .7 })); lg.position.set(0, .16, .04); lg.rotation.x = Math.PI / 2; mc.add(lg);
        mic(mc, new T.Vector3(0, 1.15, .03), new T.Vector3(.35, .55, 1), .32);
        // MCU: a round base on the counter, the microphone angled up toward the client
        var mu = new T.Group(); mu.position.set(.5, 0, .15); rig.add(mu);
        mu.add(new T.Mesh(new T.CylinderGeometry(.22, .25, .07, 48), magSteel).translateY(.035));
        mic(mu, new T.Vector3(0, .07, 0), new T.Vector3(.15, 1, .5), .28);
        return lift(finish(scene, rig, false, .1), 1.35);
    }
    /* ── BME induction loop: the square stainless frame (EN 60118-4), standing, with its loop cable inside ── */
    function modelBme() {
        var scene = stage(false), rig = new T.Group(), g = new T.Group(); scene.add(rig); rig.add(g);
        var sh = new T.Shape(); sh.moveTo(-1, -1); sh.lineTo(1, -1); sh.lineTo(1, 1); sh.lineTo(-1, 1); sh.closePath();
        var hole = new T.Path(); hole.moveTo(-.82, -.82); hole.lineTo(-.82, .82); hole.lineTo(.82, .82); hole.lineTo(.82, -.82); hole.closePath(); sh.holes.push(hole);
        g.add(new T.Mesh(new T.ExtrudeGeometry(sh, { depth: .02, bevelEnabled: true, bevelThickness: .006, bevelSize: .006, bevelSegments: 2 }), std({ color: 0xc3c7cc, roughness: .3, metalness: .85 })));
        var cable = new T.CatmullRomCurve3([[-.05, .82], [-.08, .55], [-.02, .3], [.06, .05], [0, -.2], [-.08, -.4], [-.02, -.52], [.05, -.42], [.02, -.25]].map(function (p) { return new T.Vector3(p[0], p[1], .03); }));
        g.add(new T.Mesh(new T.TubeGeometry(cable, 80, .014, 8, false), std({ color: 0xd9dcdf, roughness: .5 })));
        g.position.y = 1.02; g.rotation.y = -.35;
        return lift(finish(scene, rig, false, .1), 1.35);
    }

    /* ══ Remote controllers & microphones (item 30): from the KB product photos (ateis.ae 2020 ATEIS-Accessoris-16 / 15 /
       18 / 19 / 08 / 10 / 11) and the products' datasheets for their sizes ══ */
    PHOTOS.rac = function () { return face('rac-face', [[164, 35], [339, 35], [339, 206], [164, 206]], .84, .84); };
    PHOTOS.urc200 = function () { return face('urc200-face', [[122, 29], [364, 29], [364, 210], [122, 210]], 1.4, 1.07); };
    PHOTOS.dlbox = function () { return face('dlbox-face', [[103, 94], [394, 94], [394, 172], [103, 172]], 1.0, .3); };
    PHOTOS.ppmit5 = function () { return face('ppmit5-screen', [[253.8, 182.5], [316.3, 200], [300.6, 234.4], [234.4, 216.9]], 1.08, .64); };
    /* ── RAC 5 / RAC 8 source and volume controller (84 × 84 mm plate, 52 mm deep): the white plate as photographed, the
       black source selector and the white volume knob standing proud ── */
    function modelRac() {
        var scene = stage(false), rig = new T.Group(); scene.add(rig);
        var F = PH.rac, g = new T.Group(), Z = .05; g.position.y = F.ph / 2; rig.add(g);
        g.add(new T.Mesh(frontUV(new RoundedBox(F.pw, F.ph, .1, 4, .04), F, 0, 0), [plasticW, plasticW, plasticW, plasticW, skin(F, { roughness: .4 }), plasticW]));
        var back = new T.Mesh(new RoundedBox(.6, .6, .42, 3, .02), whiteMatte); back.position.z = -.26; g.add(back);
        knobP(F, g, 250.5, 99, 13, .14, blackKey, Z);
        knobP(F, g, 250, 150, 23, .18, plasticW, Z);
        g.rotation.y = -.3;
        return lift(finish(scene, rig, false, .35), 1.25);
    }
    /* ── URC-200 IP remote controller (140 × 107 × 34 mm, brushed plate): the plate and its 2" colour screen as photographed,
       the rotary knob and the two function keys ── */
    function modelUrc200() {
        var scene = stage(false), rig = new T.Group(); scene.add(rig);
        var F = PH.urc200, g = new T.Group(), Z = .04, steel = std({ color: 0xa9adb2, roughness: .35, metalness: .75 });
        g.position.y = F.ph / 2; rig.add(g);
        g.add(new T.Mesh(frontUV(new RoundedBox(F.pw, F.ph, .08, 3, .015), F, 0, 0), [steel, steel, steel, steel, skin(F, { roughness: .35, metalness: .45 }), steel]));
        var back = new T.Mesh(new RoundedBox(1.0, .8, .26, 3, .02), whiteMatte); back.position.z = -.17; g.add(back);
        knobP(F, g, 242, 150, 23, .16, plasticW, Z);
        slab(F, g, oval(F, 182, 164, 10), .04, plasticW, { roughness: .35 }, Z);
        slab(F, g, oval(F, 303, 164, 10), .04, plasticW, { roughness: .35 }, Z);
        g.rotation.y = -.3;
        return lift(finish(scene, rig, false, .35), 1.25);
    }
    /* ── DIALER-DP tabletop dialpad (255 × 66 × 108 mm, black) and the DIALER-DPWL wireless transceiver box (100 × 67 ×
       30 mm): the sloped keypad with its 12 telephone keys, 12 function keys and the LCD; the box's front as photographed ── */
    function modelDialpad() {
        var scene = stage(false), rig = new T.Group(); scene.add(rig);
        var body = std({ color: 0x1c1d21, roughness: .45, metalness: .15 }), keyMat = std({ color: 0x2c2e33, roughness: .35, metalness: .2 }), lcd = std({ color: 0x8fa59a, emissive: 0x23302a, roughness: .3 });
        var pad = new T.Group(); pad.position.set(-.55, 0, .2); pad.rotation.y = .25; rig.add(pad);
        // top view: a wide rounded outline, the front edge drawn in slightly as photographed
        var sh = new T.Shape(); sh.moveTo(-1.0, -.54); sh.quadraticCurveTo(0, -.4, 1.0, -.54); sh.quadraticCurveTo(1.28, -.5, 1.27, -.1); sh.quadraticCurveTo(1.25, .54, .9, .54);
        sh.lineTo(-.9, .54); sh.quadraticCurveTo(-1.25, .54, -1.27, -.1); sh.quadraticCurveTo(-1.28, -.5, -1.0, -.54);
        var w = new T.Mesh(new T.ExtrudeGeometry(sh, { depth: .26, bevelEnabled: true, bevelThickness: .06, bevelSize: .06, bevelSegments: 5, curveSegments: 24 }), body);
        w.rotation.x = -Math.PI / 2; w.position.y = .06; pad.add(w);
        var top = new T.Group(); top.position.set(0, .385, 0); top.rotation.x = -Math.PI / 2; pad.add(top); pad.rotation.x = .55; pad.position.y = .3;
        for (var r = 0; r < 4; r++) for (var c = 0; c < 3; c++) { var k = new T.Mesh(new RoundedBox(.2, .14, .04, 2, .02), keyMat); k.position.set((c - 1) * .26, .2 - r * .19, .02); top.add(k); }
        [-1, 1].forEach(function (sd) { for (var r2 = 0; r2 < 4; r2++) for (var c2 = 0; c2 < 2; c2++) { var f = new T.Mesh(new T.CylinderGeometry(.06, .06, .035, 20), keyMat); f.rotation.x = Math.PI / 2; f.position.set(sd * (.62 + c2 * .17), .2 - r2 * .19, .02); top.add(f); } });
        var screen = new T.Mesh(new T.PlaneGeometry(.62, .1), lcd); screen.position.set(0, .38, .006); top.add(screen);
        // the wireless transceiver box, its front as photographed
        var B = PH.dlbox, bx = new T.Group(); bx.position.set(1.35, B.ph / 2, -.35); bx.rotation.y = -.35; rig.add(bx);
        bx.add(new T.Mesh(new RoundedBox(B.pw, B.ph, .67, 3, .015), body));
        var fr = new T.Mesh(new T.PlaneGeometry(B.pw - .01, B.ph - .01), std({ map: B.tex, roughness: .45, metalness: .2 })); fr.position.z = .336; bx.add(fr);
        return lift(finish(scene, rig, false, .1), 1.2);
    }
    /* ── PPM-IT5 IP touch-screen paging console (250 × 80 × 140 mm, black): the sloped body, its 5" touch screen as
       photographed, the speaker grille, the gooseneck microphone and windscreen ── */
    function modelPpmit5() {
        var scene = stage(false), rig = new T.Group(); scene.add(rig);
        var F = PH.ppmit5, body = std({ color: 0x232428, roughness: .45, metalness: .2 });
        var g = new T.Group(); g.rotation.y = .3; rig.add(g);
        var sh = new T.Shape(); sh.moveTo(0, 0); sh.lineTo(0, .32); sh.lineTo(-1.4, .8); sh.lineTo(-1.4, 0); sh.closePath();
        var w = new T.Mesh(new T.ExtrudeGeometry(sh, { depth: 2.5, bevelEnabled: true, bevelThickness: .03, bevelSize: .03, bevelSegments: 3 }), body);
        w.rotation.y = -Math.PI / 2; w.position.x = 1.25; g.add(w);
        var slope = Math.atan2(.48, 1.4), top = new T.Group(); top.position.set(0, .56 + .035, -.7); top.rotation.x = -Math.PI / 2 + slope; g.add(top);
        var scr = new T.Mesh(new T.PlaneGeometry(F.pw, F.ph), std({ map: F.tex, roughness: .25, metalness: .1, emissive: 0x111111 })); scr.position.set(.48, 0, .014); top.add(scr);
        var bezel = new T.Mesh(new RoundedBox(F.pw + .1, F.ph + .1, .01, 2, .01), std({ color: 0x0c0d0f, roughness: .3 })); bezel.position.set(.48, 0, .001); top.add(bezel);
        var gr = new T.Mesh(pitch(new T.PlaneGeometry(.5, .4), 50, 40), grilleMat(0x6a6e75)); gr.position.set(-.62, .05, .008); top.add(gr);
        function head() { var h = new T.Mesh(new T.SphereGeometry(.1, 24, 16), std({ color: 0x0e0f11, roughness: .9 })); h.scale.set(1, 1.5, 1); return h; }
        gooseneck(g, new T.Vector3(-.75, .74, -.95), [[0, .02, 0], [0, .5, 0], [.05, 1.1, .1], [.2, 1.6, .3], [.32, 1.85, .45]], .02, std({ color: 0x17181b, roughness: .4, metalness: .3 }), head());
        return lift(finish(scene, rig, false, .1), 1.1);
    }
    /* ── PM1 pre-amplified single-zone paging microphone (130 × 90 × 45 mm, grey RAL 7016 / 7035; 250 mm gooseneck): the
       textured grey base, its push-to-talk key and two-colour LED, the black gooseneck and windscreen ── */
    function modelPm1() {
        var scene = stage(false), rig = new T.Group(); scene.add(rig);
        var g = new T.Group(); g.rotation.y = .35; rig.add(g);
        var base = new T.Mesh(new RoundedBox(1.3, .45, .9, 3, .04), std({ color: 0x7d8187, roughness: .6, metalness: .4 })); base.position.y = .225; g.add(base);
        var face = new T.Mesh(new RoundedBox(1.18, .02, .78, 2, .01), std({ color: 0x55595f, roughness: .65, metalness: .25 })); face.position.y = .455; g.add(face);
        var ptt = new T.Mesh(new T.CylinderGeometry(.07, .07, .04, 24), blackKey); ptt.position.set(.05, .48, .22); g.add(ptt);
        var led = new T.Mesh(new T.SphereGeometry(.022, 12, 8), std({ color: 0x55d16a, emissive: 0x1f7a33, roughness: .3 })); led.position.set(.3, .47, .22); g.add(led);
        function head() { var h = new T.Mesh(new T.SphereGeometry(.09, 24, 16), std({ color: 0x0e0f11, roughness: .9 })); h.scale.set(1, 1.5, 1); return h; }
        gooseneck(g, new T.Vector3(0, .46, -.2), [[0, .02, 0], [0, .9, 0], [.02, 1.8, .06], [.08, 2.3, .18], [.12, 2.45, .26]], .018, std({ color: 0x17181b, roughness: .4, metalness: .3 }), head());
        return lift(finish(scene, rig, false, .1), 1.35);
    }
    /* ── SHM1 fireman microphone: the red handheld body with its black speaker grille at the top, the side push-to-talk
       key, the coiled cord down to its DIN plug ── */
    function modelShm1() {
        var scene = stage(false), rig = new T.Group(); scene.add(rig);
        var mic = new T.Group(); mic.position.y = 1.3; mic.rotation.z = -.12; rig.add(mic);
        mic.add(new T.Mesh(new RoundedBox(.62, 1.05, .3, 4, .12), micRed));
        var gr = new T.Mesh(pitch(new T.PlaneGeometry(.5, .42), 50, 42), grilleMat(0x2a2c30)); gr.position.set(0, .27, .151); mic.add(gr);
        var ptt = new T.Mesh(new RoundedBox(.05, .3, .14, 2, .02), rubber); ptt.position.set(-.32, .05, 0); mic.add(ptt);
        var tx = .02, ty = .78, zc = 0, low = .1;
        rig.add(rod([tx, ty + .03, zc], [tx, ty - .08, zc], .03, rubber));
        rig.add(cable([[tx, ty - .06, zc], [tx, ty - .2, zc], [tx + .02, low + .3, zc]], .02));
        rig.add(coil([[tx + .02, low + .3, zc], [tx + .35, low + .02, zc + .1], [tx + .85, low + .04, zc + .05]], .07, 10, .02));
        var plug = new T.Mesh(new T.CylinderGeometry(.06, .06, .18, 24), std({ color: 0x9a9ea3, roughness: .3, metalness: .8 })); plug.rotation.z = Math.PI / 2; plug.position.set(tx + .97, low + .04, zc + .05); rig.add(plug);
        return finish(scene, rig, false, .3, 1.15);
    }

    /* ══ Noise sensing, line supervision (item 31): from the products' datasheets (photos and sizes) ══ */
    PHOTOS.vat = function () { return face('vat-face', [[72, 72], [347, 72], [347, 515], [72, 515]], .7, 1.15); };
    var pcbRed = std({ color: 0xb0121c, roughness: .55, metalness: .1 }), pcbGreen = std({ color: 0x1f6b3a, roughness: .55, metalness: .1 }), termGreen = std({ color: 0x2f9a52, roughness: .5 }), chipBlk = std({ color: 0x141518, roughness: .5 }), tin = std({ color: 0xc9ccd0, roughness: .3, metalness: .85 });
    function board(g, w, d, mat) { var b = new T.Mesh(new RoundedBox(w, .016, d, 1, .004), mat); b.position.y = .008; g.add(b); return b; }
    function block(g, w, h, d, mat, x, z, y) { var m = new T.Mesh(new RoundedBox(w, h, d, 1, Math.min(w, h, d) * .12), mat); m.position.set(x, (y || .016) + h / 2, z); g.add(m); return m; }
    function terms(g, n, x, z, along) { for (var i = 0; i < n; i++) { var t = block(g, .075, .085, .09, termGreen, along ? x + i * .08 : x, along ? z : z + i * .08); var s2 = new T.Mesh(new T.CylinderGeometry(.018, .018, .01, 12), tin); s2.position.set(t.position.x, t.position.y + .046, t.position.z); g.add(s2); } }
    /* ── VAT volume attenuators: the US type (115 × 70 mm) as photographed, its brushed plate, the white insert with the
       ATEÏS mark, speaker sign and dial, the knob standing proud; beside it the EU type (87 × 86 mm), white, with its knob ── */
    function modelVat() {
        var scene = stage(false), rig = new T.Group(); scene.add(rig);
        var F = PH.vat, us = new T.Group(), Z = .03, steel = std({ color: 0xa9adb2, roughness: .35, metalness: .75 });
        us.position.set(-.48, F.ph / 2, 0); us.rotation.y = .2; rig.add(us);
        us.add(new T.Mesh(frontUV(new RoundedBox(F.pw, F.ph, .06, 2, .012), F, 0, 0), [steel, steel, steel, steel, skin(F, { roughness: .35, metalness: .4 }), steel]));
        knobP(F, us, 210, 372, 46, .12, plasticW, Z);
        var eu = new T.Group(); eu.position.set(.55, .43, .1); eu.rotation.y = -.25; rig.add(eu);
        eu.add(new T.Mesh(new RoundedBox(.87, .86, .08, 3, .04), plasticW));
        var ring = new T.Mesh(new RoundedBox(.62, .62, .02, 2, .02), whiteMatte); ring.position.z = .045; eu.add(ring);
        var k = new T.Mesh(new T.CylinderGeometry(.13, .14, .12, 40), plasticW); k.rotation.x = Math.PI / 2; k.position.set(0, .02, .1); eu.add(k);
        var mark = new T.Mesh(new T.BoxGeometry(.012, .07, .005), std({ color: 0x333333 })); mark.position.set(0, .1, .162); eu.add(mark);
        return lift(finish(scene, rig, false, .2), 1.2);
    }
    /* ── DNM2-ETH digital noise-sensing microphone (Ø 105 × 130 mm, white, PoE): the faceted pendant body, its cap and the
       Ethernet cable it hangs from ── */
    function modelDnm2() {
        var scene = stage(false), rig = new T.Group(), g = new T.Group(); scene.add(rig); rig.add(g);
        var white = phys({ color: 0xeceef0, roughness: .4, clearcoat: .3 });
        var top = new T.Mesh(new T.CylinderGeometry(.42, .52, .25, 6), white); top.position.y = .95; g.add(top);
        var mid = new T.Mesh(new T.CylinderGeometry(.52, .52, .38, 6), white); mid.position.y = .635; g.add(mid);
        var cone = new T.Mesh(new T.CylinderGeometry(.52, .16, .4, 6), white); cone.position.y = .245; g.add(cone);
        var cap = new T.Mesh(new T.CylinderGeometry(.16, .16, .05, 24), std({ color: 0x9da2a7, roughness: .5 })); cap.position.y = .02; g.add(cap);
        var collar = new T.Mesh(new T.CylinderGeometry(.14, .14, .14, 24), white); collar.position.y = 1.14; g.add(collar);
        var cord = new T.Mesh(new T.CylinderGeometry(.03, .03, .9, 12), std({ color: 0x6aa1d8, roughness: .5 })); cord.position.y = 1.65; g.add(cord);
        g.rotation.y = .3; g.position.y = .25;
        return lift(finish(scene, rig, false, .2), 1.25);
    }
    /* ── NSM analogue noise-sensing microphone (Ø 62.5 × 92 mm, grey): the cylinder, its groove, the chamfered base with
       the capsule holes, the cable gland on top ── */
    function modelNsm() {
        var scene = stage(false), rig = new T.Group(), g = new T.Group(); scene.add(rig); rig.add(g);
        var grey = std({ color: 0x5c6166, roughness: .5, metalness: .3 });
        g.add(lathe([[0, 0], [18, 0], [31.25, 14], [31.25, 50], [30, 52], [31.25, 54], [31.25, 92], [10, 92], [0, 92]], 96, grey));
        var gl = new T.Mesh(new T.CylinderGeometry(7 * MM, 8 * MM, 14 * MM, 24), std({ color: 0x2b2d31, roughness: .5 })); gl.position.y = 99 * MM; g.add(gl);
        var cord = new T.Mesh(new T.CylinderGeometry(3 * MM, 3 * MM, 120 * MM, 12), rubber); cord.position.y = 166 * MM; g.add(cord);
        [[-9, 0], [9, 0]].forEach(function (h) { var c = new T.Mesh(new T.CircleGeometry(3 * MM, 16), chipBlk); c.position.set(h[0] * MM, 6 * MM, 26 * MM); c.rotation.x = -.6; g.add(c); });
        g.position.y = 20 * MM;
        return lift(finish(scene, rig, false, .2), 1.25);
    }
    /* ── VA-EOL end-of-line module (80 × 60 mm, green), SL-SENSOR4 3-wire short sensor (84 × 50 mm, green) and BLK-60
       20 kHz tone blocker (50 × 40 mm, red), as their datasheet photographs them: the boards, terminal blocks, parts ── */
    function modelVaEol() {
        var scene = stage(false), rig = new T.Group(); scene.add(rig);
        var e = new T.Group(); e.position.set(-.95, 0, .1); e.rotation.y = .3; rig.add(e);
        board(e, .8, .6, pcbRed); terms(e, 2, -.25, -.18, true); terms(e, 2, .17, -.18, true); block(e, .2, .1, .14, chipBlk, 0, .12); block(e, .1, .14, .1, std({ color: 0x2d4f8a, roughness: .5 }), -.25, .15);
        var sn = new T.Group(); sn.position.set(.15, 0, -.25); rig.add(sn);
        board(sn, .84, .5, pcbGreen); terms(sn, 4, -.3, -.14, true); terms(sn, 4, -.3, .14, true); block(sn, .12, .06, .1, chipBlk, .3, 0);
        var bk = new T.Group(); bk.position.set(1.05, 0, .25); bk.rotation.y = -.35; rig.add(bk);
        board(bk, .5, .4, pcbRed); terms(bk, 2, -.12, -.12, true); var coilC = new T.Mesh(new T.CylinderGeometry(.09, .09, .14, 24), std({ color: 0x2b2b2b, roughness: .5 })); coilC.position.set(.1, .09, .08); bk.add(coilC);
        [e, sn, bk].forEach(function (b) { b.rotation.x = .75; b.position.y += .3; });
        return finish(scene, rig, false, .2);
    }
    /* ── VA-DLC dummy load capacitor module (80 × 60 mm): the red board, its blue 4-step DIP switch, the two large red
       capacitors and the green terminal block ── */
    function modelVaDlc() {
        var scene = stage(false), rig = new T.Group(), g = new T.Group(); scene.add(rig); rig.add(g);
        board(g, .8, .6, pcbRed);
        block(g, .1, .05, .24, std({ color: 0x2f7fd0, roughness: .4 }), -.3, -.05);
        for (var i = 0; i < 4; i++) block(g, .04, .02, .03, plasticW, -.3, -.14 + i * .06, .066);
        [[.05, .05], [.25, .05]].forEach(function (c) { var cap = new T.Mesh(new T.CapsuleGeometry(.06, .2, 8, 24), phys({ color: 0x8e2a22, roughness: .35, clearcoat: .4 })); cap.rotation.z = Math.PI / 2; cap.rotation.y = Math.PI / 2; cap.position.set(c[0], .08, c[1]); g.add(cap); });
        terms(g, 2, -.06, -.22, true);
        g.rotation.y = .4; g.rotation.x = .7; g.position.y = .3;
        return finish(scene, rig, false, .2);
    }
    /* ── NET2 BOUTIQUE network card (63 × 15 × 82 mm): the red board with its two RJ45 sockets (NET2-RR), the chips, the
       blue capacitors and the pin header ── */
    function modelNet2() {
        var scene = stage(false), rig = new T.Group(), g = new T.Group(); scene.add(rig); rig.add(g);
        board(g, .63, .82, pcbRed);
        [-.14, .14].forEach(function (x) { var j = block(g, .17, .14, .2, tin, x, .3); var hole = new T.Mesh(new T.PlaneGeometry(.11, .07), chipBlk); hole.position.set(x, .016 + .07, .401); g.add(hole); });
        block(g, .2, .03, .2, chipBlk, .05, -.05); block(g, .12, .025, .12, chipBlk, -.18, -.2);
        [[.2, -.2], [.25, -.05]].forEach(function (c) { var cp = new T.Mesh(new T.CylinderGeometry(.05, .05, .1, 20), std({ color: 0x24479a, roughness: .4 })); cp.position.set(c[0], .066, c[1]); g.add(cp); });
        for (var i = 0; i < 6; i++) block(g, .015, .08, .015, tin, -.25 + i * .025, -.36);
        g.rotation.y = .5; g.rotation.x = .25;
        return lift(finish(scene, rig, false, .2), 1.2);
    }

    /* ══ Loudspeakers (true-size models from the products' datasheets: these speakers carry no print, so their shape and
       their perforated grilles are the product; the grilles reuse the baked tiles) ══ */
    var MM = .01, plasticW = phys({ color: 0xedeff1, roughness: .34, clearcoat: .35, clearcoatRoughness: .3 }), plasticG = phys({ color: 0xd3d6d8, roughness: .4, clearcoat: .25, clearcoatRoughness: .35 });
    function lathe(pts, seg, mat) { return new T.Mesh(new T.LatheGeometry(V(pts.map(function (p) { return [p[0] * MM, p[1] * MM]; })), seg || 128), mat); }
    function grilleDisc(r, y, color) { var m = new T.Mesh(pitch(new T.CircleGeometry(r * MM, 128), r * 2, r * 2), grilleMat(color)); m.rotation.x = -Math.PI / 2; m.position.y = y * MM; return m; }
    // the shared grille tile (repeat 24) at its real hole pitch: one 64 px tile = 12 mm, set by scaling the UVs, so every
    // model shares the one texture
    function grilleMat(color) { return std({ color: color || 0xffffff, map: PH.grille, roughness: .45, metalness: .35 }); }
    function pitch(geo, wmm, hmm) { var uv = geo.attributes.uv; for (var i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * wmm / 288, uv.getY(i) * hmm / 288); return geo; }
    function scaleUV(geo, k) { var uv = geo.attributes.uv; for (var i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * k, uv.getY(i) * k); return geo; }

    /* ── PWC 6T/EN moulded wall cabinet (209 × 147 × 75 mm): the white cabinet, its grey perforated front in a white frame ── */
    function modelPwc() {
        var scene = stage(false), rig = new T.Group(); scene.add(rig);
        var w = 209 * MM, h = 147 * MM, d = 75 * MM, g = new T.Group(); g.position.y = h / 2; rig.add(g);
        var body = new T.Mesh(new RoundedBox(w, h, d, 5, 10 * MM), plasticW); body.position.z = -d / 2; g.add(body);
        var fr = new T.Mesh(new RoundedBox(w - 16 * MM, h - 16 * MM, 4 * MM, 3, 4 * MM), plasticG); fr.position.z = 1 * MM; g.add(fr);
        var gr = new T.Mesh(pitch(new T.PlaneGeometry(w - 22 * MM, h - 22 * MM), 187, 125), grilleMat(0x9fa3a7)); gr.position.z = 3.2 * MM; g.add(gr);
        return finish(scene, rig, false, -.62);
    }

    /* ── SENTRY 6RT/EN vandal-proof round speaker (Ø194 mm front, Ø164 mm body, 75 mm deep): the wide white rim and the
       perforated metal front ── */
    function modelSentry() {
        var scene = stage(false), rig = new T.Group(), s = new T.Group(); scene.add(rig); rig.add(s);
        s.add(lathe([[0, -75], [82, -75], [82, -38], [95, -36], [97, -28], [96, -12], [92, -3], [84, 2.5], [74, 4.5], [71, 4]], 160, plasticW));
        s.add(grilleDisc(71, 3.2, 0xaeb2b6));
        s.rotation.x = 1.36; s.position.z = 35 * MM;
        return lift(finish(scene, rig, false, -.62), 1.25);
    }

    /* ── APH 20T/EN weatherproof horn (259 mm long, 216 × 157 mm mouth): the rounded-rectangle flare, the white phase plug in
       its throat, the driver body and its rear cap, the U-bracket with its pivot knobs ── */
    function modelAph() {
        var scene = stage(false), rig = new T.Group(), hr = new T.Group(); scene.add(rig); rig.add(hr);
        var SEG = 72, rings = [], N = 14;
        for (var i = 0; i <= N; i++) {
            var t = i / N, k = Math.pow(t, .55), z = -t * 120, ring = [];
            for (var j = 0; j < SEG; j++) {
                var th = j / SEG * Math.PI * 2, c = Math.cos(th), sn = Math.sin(th);
                var ex = Math.sign(c) * Math.pow(Math.abs(c), .5) * 108, ey = Math.sign(sn) * Math.pow(Math.abs(sn), .5) * 78.5;
                var cx = c * 42, cy = sn * 42;
                ring.push(new T.Vector3((ex + (cx - ex) * k) * MM, (ey + (cy - ey) * k) * MM, z * MM));
            }
            rings.push(ring);
        }
        var pos = [], idx = [];
        rings.forEach(function (r) { r.forEach(function (p) { pos.push(p.x, p.y, p.z); }); });
        for (i = 0; i < N; i++) for (j = 0; j < SEG; j++) { var a = i * SEG + j, b = i * SEG + (j + 1) % SEG, c2 = a + SEG, d2 = b + SEG; idx.push(a, c2, b, b, c2, d2); }
        var fg = new T.BufferGeometry(); fg.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); fg.setIndex(idx); fg.computeVertexNormals();
        var grey = phys({ color: 0xd9dbdc, roughness: .42, clearcoat: .25, side: T.DoubleSide });
        hr.add(new T.Mesh(fg, grey));
        hr.add(new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(rings[0], true), 144, 3.5 * MM, 8, true), grey));
        var plug = new T.Mesh(new T.CylinderGeometry(30 * MM, 34 * MM, 46 * MM, 40), plasticW); plug.rotation.x = Math.PI / 2; plug.position.z = -92 * MM; hr.add(plug);
        var dot = new T.Mesh(new T.CircleGeometry(9 * MM, 24), std({ color: 0x9aa0a6, roughness: .5 })); dot.position.z = -68.8 * MM; hr.add(dot);
        var drv = new T.Mesh(new T.CylinderGeometry(52 * MM, 52 * MM, 130 * MM, 64), grey); drv.rotation.x = Math.PI / 2; drv.position.z = -175 * MM; hr.add(drv);
        var cap = new T.Mesh(new T.SphereGeometry(52 * MM, 48, 16, 0, Math.PI * 2, 0, Math.PI / 2), grey); cap.rotation.x = -Math.PI / 2; cap.scale.set(1, 1, .45); cap.position.z = -240 * MM; hr.add(cap);
        var strap = std({ color: 0xc9cccf, roughness: .38, metalness: .55 });
        [-1, 1].forEach(function (sd) {
            var arm = new T.Mesh(new RoundedBox(6 * MM, 120 * MM, 24 * MM, 2, 2 * MM), strap); arm.position.set(sd * 60 * MM, -58 * MM, -170 * MM); hr.add(arm);
            var knob = new T.Mesh(new T.CylinderGeometry(9 * MM, 9 * MM, 12 * MM, 24), strap); knob.rotation.z = Math.PI / 2; knob.position.set(sd * 67 * MM, 0, -170 * MM); hr.add(knob);
        });
        var foot = new T.Mesh(new RoundedBox(126 * MM, 6 * MM, 24 * MM, 2, 2 * MM), strap); foot.position.set(0, -118 * MM, -170 * MM); hr.add(foot);
        hr.position.z = 130 * MM;
        return finish(scene, rig, false, -1.12);
    }

    /* ── MCS 20T / 40T / 80T/EN column speakers (98 × 90 mm section; 368, 615 and 970 mm high, white RAL 9016 aluminium):
       the datasheet drawing's section, a flat back and sides closing to a rounded front, all perforated; the die-cast end
       caps. part: undefined = the three side by side as in the family photo (finder, Related), 20 / 40 / 80 = one column ── */
    function modelMcs(part) {
        var scene = stage(false), rig = new T.Group(); scene.add(rig);
        var sh = new T.Shape(); sh.moveTo(-49 * MM, 0); sh.lineTo(-49 * MM, 28 * MM); sh.quadraticCurveTo(-44 * MM, 78 * MM, 0, 90 * MM); sh.quadraticCurveTo(44 * MM, 78 * MM, 49 * MM, 28 * MM); sh.lineTo(49 * MM, 0); sh.lineTo(-49 * MM, 0);
        var cols = part ? [[{ 20: 368, 40: 615, 80: 970 }[part], 0, 0]] : [[368, -1.2, .45], [615, 0, .2], [970, 1.2, 0]];
        cols.forEach(function (c) {
            var h = c[0], g = new T.Group(); g.position.set(c[1], 0, c[2]); rig.add(g);
            var geo = scaleUV(new T.ExtrudeGeometry(sh, { depth: (h - 16) * MM, bevelEnabled: false, curveSegments: 24 }), 100 / 288);
            var body = new T.Mesh(geo, [plasticW, grilleMat(0xbec2c6)]); body.rotation.x = -Math.PI / 2; body.position.set(0, 8 * MM, 45 * MM); g.add(body);
            [4, h - 4].forEach(function (y) {
                var cap = new T.Mesh(new T.ExtrudeGeometry(sh, { depth: 8 * MM, bevelEnabled: true, bevelThickness: 1 * MM, bevelSize: 1 * MM, bevelSegments: 2, curveSegments: 24 }), plasticW);
                cap.rotation.x = -Math.PI / 2; cap.position.set(0, (y - 4) * MM, 45 * MM); g.add(cap);
            });
        });
        return part ? tall(finish(scene, rig, false, .12, 1.28)) : finish(scene, rig, false, .12, 1.28);
    }

    /* ── GB 20T suspended spherical speaker (Ø254 mm): the white sphere, the louvred sound band round its lower half, the
       pendant cable ── */
    function modelGb() {
        var scene = stage(false), rig = new T.Group(), g = new T.Group(); scene.add(rig); rig.add(g);
        var R = 127 * MM, t1 = .57 * Math.PI, t2 = .8 * Math.PI;
        g.add(new T.Mesh(new T.SphereGeometry(R, 96, 48, 0, Math.PI * 2, 0, t1), plasticW));
        g.add(new T.Mesh(new T.SphereGeometry(R, 96, 24, 0, Math.PI * 2, t2, Math.PI - t2), plasticW));
        g.add(new T.Mesh(new T.SphereGeometry(R * .9, 64, 24, 0, Math.PI * 2, t1, t2 - t1), std({ color: 0x2b2e33, roughness: .7 })));
        var yTop = R * Math.cos(t1), yBot = R * Math.cos(t2), rMid = R * Math.sin((t1 + t2) / 2);
        for (var k = 0; k < 18; k++) {
            var a = k / 18 * Math.PI * 2, fin = new T.Mesh(new T.BoxGeometry(5 * MM, yTop - yBot, 27 * MM), plasticW);
            fin.position.set(Math.cos(a) * (rMid - 6 * MM), (yTop + yBot) / 2, Math.sin(a) * (rMid - 6 * MM)); fin.rotation.y = -a; g.add(fin);
        }
        [yTop, yBot].forEach(function (y) { var rr = Math.sqrt(R * R - y * y), ring = new T.Mesh(new T.TorusGeometry(rr, 2.2 * MM, 8, 96), plasticW); ring.rotation.x = Math.PI / 2; ring.position.y = y; g.add(ring); });
        var top = new T.Mesh(new T.CylinderGeometry(14 * MM, 18 * MM, 12 * MM, 32), plasticW); top.position.y = R + 4 * MM; g.add(top);
        var cord = new T.Mesh(new T.CylinderGeometry(2.6 * MM, 2.6 * MM, 140 * MM, 12), std({ color: 0xdfe2e5, roughness: .5 })); cord.position.y = R + 80 * MM; g.add(cord);
        g.position.y = R;
        return lift(finish(scene, rig, false, .2, 1.02), 1.3);
    }

    /* ── GB 10/T suspended spherical speaker (Ø 181 mm, white powder-coated steel): the sphere cut flat underneath into a
       Ø 138 mm perforated grille, hanging on its cable; tipped a little toward the camera, as in its datasheet photo,
       so the grille shows ── */
    function modelGb10() {
        var scene = stage(false), rig = new T.Group(), g = new T.Group(); scene.add(rig); rig.add(g);
        var R = 90.5, yc = -Math.sqrt(R * R - 69 * 69), tEnd = Math.acos(yc / R);
        var steel = phys({ color: 0xeef0f1, roughness: .3, metalness: .15, clearcoat: .45, clearcoatRoughness: .25 });
        g.add(new T.Mesh(new T.SphereGeometry(R * MM, 96, 48, 0, Math.PI * 2, 0, tEnd), steel));
        var gr = new T.Mesh(pitch(new T.CircleGeometry(67 * MM, 96), 134, 134), grilleMat(0xc9cdd1)); gr.rotation.x = Math.PI / 2; gr.position.y = (yc + 1.5) * MM; g.add(gr);
        var ring = new T.Mesh(new T.TorusGeometry(68 * MM, 1.6 * MM, 10, 96), steel); ring.rotation.x = Math.PI / 2; ring.position.y = yc * MM; g.add(ring);
        var top = new T.Mesh(new T.CylinderGeometry(9 * MM, 12 * MM, 10 * MM, 32), steel); top.position.y = (R + 3) * MM; g.add(top);
        var cord = new T.Mesh(new T.CylinderGeometry(2.2 * MM, 2.2 * MM, 120 * MM, 12), std({ color: 0xdfe2e5, roughness: .5 })); cord.position.y = (R + 68) * MM; g.add(cord);
        g.rotation.x = -.3; g.position.y = R * MM;
        return lift(finish(scene, rig, false, .2, 1.05), 1.3);
    }

    /* ── AQUA · BCL 3/T bathroom ceiling speaker (Ø139 mm flange, 117.5 mm deep): the white flange and its perforated front,
       the back can that keeps out damp, the spring clamps and the cable gland ── */
    function modelBcl3() {
        var scene = stage(false), rig = new T.Group(), s = new T.Group(); scene.add(rig); rig.add(s);
        s.add(lathe([[52, 9.5], [58, 11.5], [64, 11], [68.5, 8], [69.5, 4], [68, .5], [57.5, 0], [57.5, -100], [52, -106], [0, -106]], 160, plasticW));
        s.add(grilleDisc(52, 9.4, 0xa6aaae));
        [-1, 1].forEach(function (sd) { var tab = new T.Mesh(new RoundedBox(10 * MM, 34 * MM, 22 * MM, 2, 3 * MM), plasticW); tab.position.set(sd * 62 * MM, -22 * MM, 0); s.add(tab); });
        var gland = new T.Mesh(new T.CylinderGeometry(8 * MM, 9 * MM, 16 * MM, 24), blackPlastic); gland.rotation.z = Math.PI / 2; gland.position.set(-62 * MM, -70 * MM, 20 * MM); s.add(gland);
        s.rotation.x = 1.36; s.position.z = 47 * MM;
        return lift(finish(scene, rig, false, -.95, 1.3), 1.3);   // clear of the figure chips
    }

    /* ══ IDA8 range (item 9): the IDA8C-SW controller and the four slave units, each from its page in the PA/VA catalogue
       (pp. 9–18, 600 dpi PDFKit renders, shown large and without the EN54 shields the datasheet photos carry); sizes from
       the IDA8 model table. The IDA8C keeps its own model (ida8). ══ */
    PHOTOS.ida8s = function () { return tint(face('ida8s-face', [[196, 443], [2490, 443], [2490, 629], [196, 629]], 4.83, 4.83 * 186 / 2294), 0xd2d2d2); };
    PHOTOS.ida8sab = function () { return tint(face('ida8sab-face', [[135, 274], [2429, 274], [2429, 671], [135, 671]], 4.83, 4.83 * 397 / 2294), 0xd2d2d2); };
    PHOTOS.ida8sl = function () { return tint(face('ida8sl-face', [[142, 262], [2433, 262], [2433, 659], [142, 659]], 4.83, 4.83 * 397 / 2291), 0xd2d2d2); };
    PHOTOS.ida8sabsw = function () { return tint(face('ida8sabsw-face', [[137, 284], [2431, 284], [2431, 682], [137, 682]], 4.83, 4.83 * 398 / 2294), 0xd2d2d2); };
    /* ── IDA8S slave unit, 1U (486 × 44 × 285 mm); catalogue p9 ── */
    function modelIda8s() { return idaSlave(PH.ida8s, 2.85, [[215,  454,  287,  483],  [215,  591,  286,  618],  [2399,  454,  2471,  482],  [2399,  591,  2471,  618]], [[1469.8,  490],  [1813.5,  512.1],  [1624.3,  512.4],  [1850.9,  512.5],  [1660.8,  512.7],  [1736.9,  512.7],  [1775.1,  512.9],  [1699.3,  513.2],  [1890.1,  513.4],  [1279.5,  490.2],  [1736.8,  563.6],  [1698.8,  563.8],  [1851,  563.8],  [1623.2,  563.9],  [1661.2,  563.9],  [1812.9,  563.9],  [1888.8,  563.9],  [1774.9,  564.1],  [1279.6,  585.3],  [1545.9,  539.2],  [1991.8,  555.4],  [1470.4,  586],  [1991.5,  522.4]]); }
    /* ── IDA8SAB A/B slave unit, 2U (486 × 88 × 289 mm); catalogue p11 ── */
    function modelIda8sab() { return idaSlave(PH.ida8sab, 2.89, [[153,  285,  226,  311],  [153,  633,  226,  660],  [2338,  285,  2410,  311],  [2337,  633,  2410,  660]], [[1407.7,  419.4],  [1599.7,  441.1],  [1675.8,  441.1],  [1637.7,  441.2],  [1714,  441.2],  [1790.1,  441.2],  [1561.8,  441.3],  [1752.1,  441.3],  [1827.9,  441.3],  [1217.1,  418.9],  [1675.6,  493],  [1713.5,  493],  [1789.4,  493],  [1599,  493.1],  [1751.5,  493.1],  [1827.6,  493.1],  [1561.3,  493.3],  [1637.1,  493.3],  [1217.4,  514.5],  [1484.8,  466.4],  [1931.6,  486.2],  [1407.3,  514.8],  [1931.1,  450.8]]); }
    /* ── IDA8SL low-impedance slave unit, 2U (486 × 88 × 300 mm); catalogue p14 ── */
    function modelIda8sl() { return idaSlave(PH.ida8sl, 3, [[160,  272,  233,  300],  [160,  621,  231,  648],  [2343,  272,  2414,  300],  [2343,  621,  2414,  648]], [[1414,  407],  [1567.9,  428.9],  [1606.1,  428.9],  [1644,  428.9],  [1682.1,  428.9],  [1223.6,  407],  [1681.7,  480.5],  [1567.7,  480.6],  [1644.1,  480.6],  [1606.1,  480.7],  [1223.6,  502.2],  [1492.1,  454.9],  [1939,  473.9],  [1414.8,  502.9],  [1937.1,  438.3]]); }
    /* ── IDA8SAB-SW Switch Mode slave unit, 2U (483 × 88 × 305 mm); catalogue p18 ── */
    function modelIda8sabsw() { return idaSlave(PH.ida8sabsw, 3.05, [[156,  295,  228,  321],  [156,  643,  227,  670],  [2340,  295,  2412,  321],  [2340,  643,  2412,  671]], [[1409.9,  429.6],  [1639.9,  451.1],  [1716,  451.1],  [1601.8,  451.2],  [1677.9,  451.2],  [1754.1,  451.2],  [1792.1,  451.2],  [1830.1,  451.3],  [1563.8,  451.4],  [1219.4,  429.3],  [1563.4,  503.2],  [1715.6,  503.2],  [1791.5,  503.2],  [1829.7,  503.2],  [1601.4,  503.3],  [1639.4,  503.3],  [1677.6,  503.3],  [1753.6,  503.3],  [1219.4,  524.8],  [1486.7,  477.9],  [1932.6,  494.6],  [1410,  525.6],  [1933.2,  461]]); }
    // a slave unit: the rack unit with its ear slots cut, every indicator LED a small glossy dome over its own lit colour
    function idaSlave(F, depth, holes, L) {
        var scene = stage(false), rig = new T.Group(); scene.add(rig);
        var u = rackUnit(F.tex, F.ph, depth, plateAlpha(F, 18, holes), F.tint); u.position.y = F.ph / 2; rig.add(u);
        leds(F, u, L, 11, .045);
        return finish(scene, rig, false, .3);
    }
    /* ── IDA8C-SW controller, Switch Mode (2U, 483 × 88 × 305 mm; catalogue p16): rack ears with their slots, the fireman's
       microphone hung in front of the panel (its top above the plate's, as photographed), its cord down from the microphone
       and from the socket's printed lead to a coil below the unit, the chrome socket, the screen in its silver bezel, six
       amber keys, the RESET key, the EVAC key in its frame, and every LED ── */
    var CSW_K = 4.83 / 2009;
    PHOTOS.ida8csw = function () { return tint(face('ida8csw-face', [[282, 153], [2291, 153], [2291, 504], [282, 504]], 4.83, 351 * CSW_K), 0xd2d2d2); };
    PHOTOS.ida8cswMic = function () { return face('ida8csw-mic', [[600, 105], [852, 105], [852, 525], [600, 525]], 252 * CSW_K, 420 * CSW_K); };
    function modelIda8csw() {
        var scene = stage(false), rig = new T.Group(); scene.add(rig);
        var F = PH.ida8csw, M = PH.ida8cswMic, h = F.ph, Z = .045;
        var u = rackUnit(F.tex, h, 3.05, plateAlpha(F, 18, [[300, 165, 361, 184], [301, 471, 362, 491], [2211, 165, 2271, 185], [2211, 471, 2271, 491]]), F.tint);
        u.position.y = h / 2; rig.add(u);
        var mc = F.at(726, 315), mic = new T.Group(); mic.position.set(mc[0], mc[1], Z + .08); u.add(mic);
        slab(M, mic, outline(M, [[626, 110], [727, 108], [829, 110], [845, 126], [849, 200], [846, 330], [840, 470], [830, 512], [727, 520], [624, 512], [614, 470], [608, 330], [605, 200], [609, 126]]), .26, micRed, MIC, 0, .05);
        // the cord: down from the microphone, coiled below the unit, up to where the socket's lead leaves the plate
        var tip = M.at(727, 520), tx = mc[0] + tip[0], ty = mc[1] + tip[1], zc = Z + .2, jk = F.at(440, 504), low = -h / 2 - .55;
        var a = [tx - .05, low, zc], b = [jk[0] + .12, low + .02, zc - .04];
        u.add(rod([tx, ty + .02, zc], [tx, ty - .08, zc], .028, rubber));
        u.add(cable([[tx, ty - .06, zc], [tx, ty - .25, zc], [a[0], a[1] + .12, zc], a], .02));
        u.add(coil([a, [(a[0] + b[0]) / 2, low - .03, zc - .02], b], .07, 11, .02));
        u.add(cable([b, [b[0] - .04, b[1] + .16, zc - .06], [jk[0], jk[1] - .12, Z + .04], [jk[0], jk[1] + .02, Z + .01]], .02));
        // the socket, the screen, the keys, the LEDs
        slab(F, u, oval(F, 487, 406, 62, 34), .03, silverSide, CHROME, Z);
        var sk = F.at(487, 406), ring = new T.Mesh(new T.TorusGeometry(26 * F.k, .008, 10, 36), chrome); ring.position.set(sk[0], sk[1], Z + .03); u.add(ring);
        slab(F, u, frame(F, [1079, 178, 1494, 479], [1138, 219, 1430, 435], 6, 2), .03, silverSide, { roughness: .3, metalness: .6 }, Z);
        key(F, u, 1138, 219, 1430, 435, .005, .001, blackKey, GLASS, Z);
        var sp = F.at(1284, 327), scr = glow(0x7fb6ff, .8, .16); scr.position.set(sp[0], sp[1], .08); u.add(scr);
        [[1530, 219, 1574, 263], [1625, 219, 1669, 263], [1720, 219, 1764, 263], [1531, 380, 1574, 423], [1626, 380, 1669, 423], [1721, 380, 1764, 423]].forEach(function (k) {
            key(F, u, k[0] - 1, k[1] - 1, k[2] + 1, k[3] + 1, .035, .012, amberSide, GLOSS, Z);
        });
        slab(F, u, oval(F, 1851.5, 402, 38.5, 22), .03, amberSide, GLOSS, Z);
        key(F, u, 1994, 312, 2098, 398, .02, .005, blackKey, { roughness: .45 }, Z);
        key(F, u, 2008, 334, 2084, 386, .045, .008, redSide, GLOSS, Z + .012).rotation.x = -.12;
        var L = [[1034.5, 230], [1034.6, 275.4], [1033.6, 321.3], [1034.5, 367], [1034.4, 412.9], [491.6, 338.5], [1815.3, 227], [1815.1, 256.3]];
        [1530.9, 1564.5, 1597.6, 1630.7, 1664, 1697.4, 1730.4, 1763.6].forEach(function (x) { L.push([x, 298.5], [x, 344]); });
        leds(F, u, L, 10, Z);
        return finish(scene, rig, false, .3);
    }

    /* ══ PRIMA VA family (item 11): its accessories, each alone. PSS-G2 touch-screen paging console (80 × 250 × 146 mm, 350 mm
       gooseneck; the PRIMA VA brochure's view, clean of the datasheet's EN54 shield): the sloped top with the touch screen,
       keys, LEDs and speaker slots, the gooseneck and its foam. SON 24V 6A MS40 charger (2U, 483 × 88 × 399 mm; the PA/VA
       catalogue's SONAES front, its "SONAES 12/150A" print painted out, as the MS40 in the PRIMA brochure carries none).
       PRIMAVA/FM fireman microphone (the PRIMA mic's own front, its coiled cord below) ══ */
    PHOTOS.pssg2 = function () { return tint(face('pssg2-top', [[292.5, 153], [753, 255], [617.5, 482.5], [172, 332.5]], 2.5, 1.6), 0xe0e0e0); };
    PHOTOS.son = function () { return tint(face('son-face', [[373, 431], [2388, 431], [2388, 793], [373, 793]], 4.83, 4.83 * 362 / 2015), 0xd2d2d2); };
    function modelPssg2() {
        var scene = stage(false), rig = new T.Group(); scene.add(rig);
        var F = PH.pssg2, body = std({ color: 0x1c1d21, roughness: .45, metalness: .35 });
        var D = 1.46, hf = .15, hb = .8, sh = new T.Shape(); sh.moveTo(0, 0); sh.lineTo(0, hf); sh.lineTo(-D, hb); sh.lineTo(-D, 0); sh.closePath();
        var c = new T.Group(); c.position.z = D / 2; rig.add(c);
        var w = new T.Mesh(new T.ExtrudeGeometry(sh, { depth: F.pw, bevelEnabled: true, bevelThickness: .015, bevelSize: .015, bevelSegments: 2 }), body);
        w.rotation.y = -Math.PI / 2; w.position.x = F.pw / 2; c.add(w);
        var slope = Math.atan2(hb - hf, D), top = new T.Group(); top.position.set(0, (hf + hb) / 2 + .017, -D / 2); top.rotation.x = -Math.PI / 2 + slope; c.add(top);
        top.add(new T.Mesh(new T.PlaneGeometry(F.pw, Math.hypot(D, hb - hf)), std({ color: F.tint, map: F.tex, roughness: .35, metalness: .3 })));
        var b = F.at(318.8, 162.5), base = new T.Vector3(b[0], b[1], 0).applyMatrix4(new T.Matrix4().makeRotationX(-Math.PI / 2 + slope)).add(top.position);
        var collar = new T.Mesh(new T.CylinderGeometry(.075, .09, .08, 28), blackPlastic); collar.position.copy(base).add(new T.Vector3(0, .04, 0)); c.add(collar);
        var neck = new T.CatmullRomCurve3([base.clone().add(new T.Vector3(0, .06, 0)), base.clone().add(new T.Vector3(.05, 1, .04)), base.clone().add(new T.Vector3(-.12, 2.05, .3)), base.clone().add(new T.Vector3(-.6, 2.75, .6)), base.clone().add(new T.Vector3(-1.05, 2.95, .78))]);
        var dark = std({ color: 0x151619, roughness: .4, metalness: .3 });
        c.add(new T.Mesh(new T.TubeGeometry(neck, 64, .026, 10, false), dark));
        var tip = neck.getPoint(1), dir = neck.getTangent(1);
        var foam = new T.Mesh(new T.SphereGeometry(.11, 28, 18), std({ color: 0x0e0f11, roughness: .9 })); foam.scale.set(1, 2.1, 1);
        foam.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), dir); foam.position.copy(tip).addScaledVector(dir, .2); c.add(foam);
        // the gooseneck makes it tall: aim a little lower, so the low console sits clear of the stage's figure chips
        var m = finish(scene, rig, false, .25, 1.15); m.target.y -= .42; return m;
    }
    function modelSon(F) {
        F = F || PH.son;
        var scene = stage(false), rig = new T.Group(); scene.add(rig);
        var u = rackUnit(F.tex, F.ph, 3.99, plateAlpha(F, 10, [[393, 442, 431, 469], [393, 755, 431, 782], [2330, 442, 2368, 469], [2330, 756, 2368, 780]]), F.tint);
        u.position.y = F.ph / 2; rig.add(u);
        leds(F, u, [[742, 574], [742, 616], [742, 658]], 14, .045);
        return finish(scene, rig, false, .3);
    }
    function modelPrimaFm() {
        var scene = stage(false), rig = new T.Group(); scene.add(rig);
        var M = PH.primaMic, mic = new T.Group(); mic.position.y = 1.15; rig.add(mic);
        slab(M, mic, outline(M, [[150, 200], [270, 172], [400, 164], [540, 172], [640, 205], [666, 320], [655, 470], [620, 640], [560, 770], [430, 835], [300, 790], [205, 660], [160, 500], [140, 330]]), .2, micRed, MIC, 0, .06);
        var t = M.at(430, 835), tx = t[0], ty = 1.15 + t[1], zc = .1, low = .1;
        rig.add(rod([tx, ty + .03, zc], [tx, ty - .08, zc], .018, rubber));
        rig.add(cable([[tx, ty - .06, zc], [tx, ty - .2, zc], [tx + .02, low + .25, zc]], .02));
        rig.add(coil([[tx + .02, low + .25, zc], [tx + .3, low, zc + .1], [tx + .75, low + .02, zc + .05]], .07, 9, .02));
        return finish(scene, rig, false, .3, 1.2);
    }

    /* ══ Paging consoles family (item 12): one card per kind of hardware, each from its own datasheet (600 dpi PDFKit
       renders). Wall boxes: CD-8DF (329 × 187 × 101 mm) and CD-T5DF (339 × 208 × 101 mm), front views: the box, its front
       with the panel's print, the red fireman microphone standing proud, the EVAC key, the door lock; CD-TOUCH (397 × 206
       × 127 mm), its angled view straightened: the box, the front behind its smoked window, the lock. Desk sets, white:
       PPM-AS (105 × 50 × 190 mm, 350 mm with its gooseneck) with two PPM-KP keypads, and the DPM set (DPM-MAIN 108 × 46
       × 200 mm, 319 mm with its gooseneck; DPM-EVA and DPM-KPD 96 mm wide), each top from its datasheet's angled view ══ */
    PHOTOS.cd8df = function () { return tint(face('cd8df-face', [[115, 104], [1609, 104], [1609, 953], [115, 953]], 3.29, 1.87), 0xd8d8d8); };
    PHOTOS.cdt5df = function () { return tint(face('cdt5df-face', [[194, 123], [1869, 123], [1869, 1141], [194, 1141]], 3.39, 2.08), 0xd8d8d8); };
    PHOTOS.cdtouch = function () { return tint(face('cdtouch-face', [[350, 450], [2080, 290], [2080, 1440], [350, 1414]], 3.97, 2.06), 0xd8d8d8); };
    PHOTOS.ppm = function () { return face('ppm-top', [[582, 695], [1064, 746], [909, 1359], [424, 1232]], 1.05, 1.93); };
    PHOTOS.ppmkp = function () { return face('ppmkp-top', [[1209, 705], [1682, 759], [1555, 1350], [1000, 1250]], 1.05, 1.93); };
    PHOTOS.dpmmain = function () { return face('dpmmain-top', [[915, 1198], [1255, 1148], [1600, 1415], [1305, 1535]], 1.08, 2.02); };
    PHOTOS.dpmeva = function () { return face('dpmeva-top', [[1255, 1148], [1580, 1098], [1890, 1365], [1600, 1420]], .96, 2.02); };
    PHOTOS.dpmkpd = function () { return face('dpmkpd-top', [[1580, 1098], [1880, 1088], [2120, 1292], [1895, 1368]], .96, 2.02); };
    // a wall-mount box: the steel box, its front carrying the photo, a hand microphone outline over its photo rectangle,
    // the EVAC key in its frame, the door lock
    function micOutline(F, b) {
        var x0 = b[0], y0 = b[1], x1 = b[2], y1 = b[3], w = x1 - x0, h = y1 - y0, cx = (x0 + x1) / 2;
        return outline(F, [[x0 + .14 * w, y0 + .01 * h], [cx, y0], [x1 - .14 * w, y0 + .01 * h], [x1, y0 + .14 * h], [x1 - .01 * w, y0 + .5 * h], [x1 - .09 * w, y0 + .82 * h], [cx + .26 * w, y1 - .02 * h], [cx, y1], [cx - .26 * w, y1 - .02 * h], [x0 + .09 * w, y0 + .82 * h], [x0 + .01 * w, y0 + .5 * h], [x0, y0 + .14 * h]]);
    }
    function wallBox(F, depth, o) {
        var scene = stage(false), rig = new T.Group(); scene.add(rig);
        var g = new T.Group(); g.position.y = F.ph / 2; rig.add(g);
        var steel = std({ color: 0x1d1f23, roughness: .5, metalness: .45 }), zf = .002;
        var box = new T.Mesh(new RoundedBox(F.pw, F.ph, depth, 4, .03), steel); box.position.z = -depth / 2; g.add(box);
        var f = new T.Mesh(new T.PlaneGeometry(F.pw - .01, F.ph - .01), std({ color: F.tint, map: F.tex, roughness: .5, metalness: .25 })); f.position.z = zf; g.add(f);
        if (o.mic) slab(F, g, micOutline(F, o.mic), .24, micRed, MIC, zf, .05);
        if (o.evac) { var e = o.evac; key(F, g, e[0] - 14, e[1] - 18, e[2] + 14, e[3] + 14, .02, .005, blackKey, { roughness: .45 }, zf); key(F, g, e[0], e[1], e[2], e[3], .045, .008, redSide, GLOSS, zf + .012).rotation.x = -.12; }
        if (o.glass) key(F, g, o.glass[0], o.glass[1], o.glass[2], o.glass[3], .005, .001, blackKey, GLASS, zf);
        var l = F.at(o.lock[0], o.lock[1]), lock = new T.Mesh(new T.CylinderGeometry(o.lock[2] * F.k, o.lock[2] * F.k * 1.05, .06, 32), chrome); lock.rotation.x = Math.PI / 2; lock.position.set(l[0], l[1], zf + .03); g.add(lock);
        var bar = new T.Mesh(new RoundedBox(o.lock[2] * F.k * 2.6, o.lock[2] * F.k * .45, .04, 2, .01), chrome); bar.position.set(l[0], l[1], zf + .08); g.add(bar);
        return finish(scene, rig, false, .25);
    }
    function modelCd8df() { return wallBox(PH.cd8df, 1.01, { mic: [303, 209, 557, 567], evac: [1254, 278, 1343, 344], lock: [1505, 533, 52] }); }
    function modelCdt5df() { return wallBox(PH.cdt5df, 1.01, { mic: [391, 263, 668, 656], evac: [1167, 395, 1271, 468], glass: [975, 543, 1466, 835], lock: [1746, 631, 52] }); }
    function modelCdtouch() { return wallBox(PH.cdtouch, 1.27, { lock: [1920, 860, 48] }); }
    // a white desk unit: a wedge (front hf, back hb, depth D) whose sloped top carries the photo; returns the unit and a
    // function giving the 3D point over a photo pixel of its top (for the gooseneck's foot)
    function deskWedge(F, D, hf, hb, mat) {
        var c = new T.Group(), sh = new T.Shape(); sh.moveTo(0, 0); sh.lineTo(0, hf); sh.lineTo(-D, hb); sh.lineTo(-D, 0); sh.closePath();
        var w = new T.Mesh(new T.ExtrudeGeometry(sh, { depth: F.pw, bevelEnabled: true, bevelThickness: .012, bevelSize: .012, bevelSegments: 2 }), mat);
        w.rotation.y = -Math.PI / 2; w.position.x = F.pw / 2; c.add(w);
        var slope = Math.atan2(hb - hf, D), top = new T.Group(); top.position.set(0, (hf + hb) / 2 + .014, -D / 2); top.rotation.x = -Math.PI / 2 + slope; c.add(top);
        top.add(new T.Mesh(new T.PlaneGeometry(F.pw, Math.hypot(D, hb - hf)), std({ map: F.tex, roughness: .45, metalness: .05 })));
        return { g: c, at: function (x, y) { var b = F.at(x, y); return new T.Vector3(b[0], b[1], 0).applyMatrix4(new T.Matrix4().makeRotationX(-Math.PI / 2 + slope)).add(top.position); } };
    }
    function gooseneck(g, base, pts, r, mat, head) {
        var collar = new T.Mesh(new T.CylinderGeometry(r * 2.6, r * 3.2, .07, 28), mat); collar.position.copy(base).add(new T.Vector3(0, .035, 0)); g.add(collar);
        var neck = new T.CatmullRomCurve3(pts.map(function (p) { return base.clone().add(new T.Vector3(p[0], p[1], p[2])); }));
        g.add(new T.Mesh(new T.TubeGeometry(neck, 64, r, 12, false), mat));
        var tip = neck.getPoint(1), dir = neck.getTangent(1); head.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), dir); head.position.copy(tip).addScaledVector(dir, .12); g.add(head);
    }
    var whiteDesk = std({ color: 0xdfe1e3, roughness: .55, metalness: .05 });
    function modelPpm() {
        var scene = stage(false), rig = new T.Group(); scene.add(rig);
        var units = [[PH.ppm, -1.35], [PH.ppmkp, 0], [PH.ppmkp, 1.35]], main;
        units.forEach(function (u, i) { var d = deskWedge(u[0], 1.9, .16, .5, whiteDesk); d.g.position.set(u[1], 0, .95); rig.add(d.g); if (!i) main = d; });
        var head = new T.Mesh(new T.CylinderGeometry(.075, .07, .3, 28), std({ color: 0xd9dbde, roughness: .4, metalness: .2 }));
        var base = main.at(673, 750).add(main.g.position);
        gooseneck(rig, base, [[0, .05, 0], [0, .7, .05], [.15, 1.45, .25], [.5, 2.1, .45], [.85, 2.45, .6]], .028, std({ color: 0xcfd2d5, roughness: .35, metalness: .4 }), head);
        // the gooseneck makes it tall: aim lower, so the low set sits clear of the stage's figure chips
        var m = finish(scene, rig, false, .35, 1.15); m.target.y -= .6; return m;
    }
    function modelDpmSet() {
        var scene = stage(false), rig = new T.Group(); scene.add(rig);
        var main = deskWedge(PH.dpmmain, 2, .16, .46, whiteDesk); main.g.position.set(-1.04, 0, 1); rig.add(main.g);
        var eva = deskWedge(PH.dpmeva, 2, .16, .46, whiteDesk); eva.g.position.set(0, 0, 1); rig.add(eva.g);
        var kpd = deskWedge(PH.dpmkpd, 2, .16, .46, whiteDesk); kpd.g.position.set(.98, 0, 1); rig.add(kpd.g);
        var foam = new T.Mesh(new T.SphereGeometry(.11, 28, 18), std({ color: 0x141518, roughness: .95 })); foam.scale.set(1, 1.9, 1);
        var base = main.at(985, 1190).add(main.g.position);
        gooseneck(rig, base, [[0, .05, 0], [0, 1.2, 0], [.01, 2.45, .02]], .03, std({ color: 0xd3d6d9, roughness: .4, metalness: .25 }), foam);
        // the gooseneck makes it tall: aim lower, so the low set sits clear of the stage's figure chips
        var m = finish(scene, rig, false, .35, 1.15); m.target.y -= .6; return m;
    }

    /* ══ Battery chargers & loop repeater (item 13): PS-RACK 12/150A (the SON body; its front as photographed, "SONAES
       12/150A" print kept, as this is that model) and the DLR01 digital loop repeater (56 × 27 × 102 mm; its datasheet's
       angled view: the top with its LEDs and arrows, the long side with the EXT PWR terminal, the end with the green
       terminals, each straightened onto its face) ══ */
    PHOTOS.psrack = function () { return tint(face('psrack-face', [[373, 431], [2388, 431], [2388, 793], [373, 793]], 4.83, 4.83 * 362 / 2015), 0xd2d2d2); };
    PHOTOS.dlrTop = function () { return face('dlr01-top', [[221.8, 481.8], [1100, 60], [1563.6, 269.1], [687.3, 772.7]], 1.02, .56); };
    PHOTOS.dlrSide = function () { return face('dlr01-side', [[687.3, 772.7], [1563.6, 269.1], [1545.5, 518.2], [700, 1063.6]], 1.02, .27); };
    PHOTOS.dlrEnd = function () { return face('dlr01-end', [[221.8, 481.8], [687.3, 772.7], [700, 1063.6], [254.5, 745.5]], .56, .27); };
    function modelPsrack() { return modelSon(PH.psrack); }
    function modelDlr01() {
        var scene = stage(false), rig = new T.Group(); scene.add(rig);
        var L = 1.02, W = .56, H = .27, g = new T.Group(); g.position.y = H / 2; rig.add(g);
        var grey = std({ color: 0x9fa2a5, roughness: .6, metalness: .1 });
        g.add(new T.Mesh(new RoundedBox(L, H, W, 3, .02), grey));
        var mat = function (F) { return std({ color: 0xb4b6b8, map: F.tex, roughness: .6, metalness: .05 }); };
        var top = new T.Mesh(new T.PlaneGeometry(L - .02, W - .02), mat(PH.dlrTop)); top.rotation.x = -Math.PI / 2; top.position.y = H / 2 + .001; g.add(top);
        var side = new T.Mesh(new T.PlaneGeometry(L - .02, H - .02), mat(PH.dlrSide)); side.position.z = W / 2 + .001; g.add(side);
        var end = new T.Mesh(new T.PlaneGeometry(W - .02, H - .02), mat(PH.dlrEnd)); end.rotation.y = -Math.PI / 2; end.position.x = -L / 2 - .001; g.add(end);
        return finish(scene, rig, false, .2, 1.05);
    }

    /* ══ Ceiling speakers (item 21): the RGS and CCS ranges beside the RCS (the Solutions `speaker`), each to its datasheet's
       photo: RGS, a slim flat white rim, the white steel mesh, the clip-on black steel fire dome, a stainless spring clamp;
       CCS pro-sound, a thin white rim, a grey grille, the deep black sealed back-box ══ */
    function ceilingSpeaker(o) {
        var scene = stage(false), rig = new T.Group(), spk = new T.Group(); scene.add(rig); rig.add(spk);
        spk.add(new T.Mesh(new T.LatheGeometry(V(o.rim), 160), white));
        var grille = new T.Mesh(new T.CircleGeometry(.85, 160), std({ color: o.grille, map: PH.grille, roughness: .45, metalness: .35 }));
        grille.rotation.x = -Math.PI / 2; grille.position.y = o.gy; spk.add(grille);
        var canMat = std({ color: o.can, roughness: o.canMetal ? .38 : .5, metalness: o.canMetal || .35 });
        var can = new T.Mesh(new T.CylinderGeometry(o.r0, o.r1, o.d, 96, 1, true), canMat); can.position.y = -o.d / 2 - .01; spk.add(can);
        var back = new T.Mesh(new T.CircleGeometry(o.r1, 96), canMat); back.rotation.x = Math.PI / 2; back.position.y = -o.d - .01; spk.add(back);
        if (o.box) { var bx = new T.Mesh(new RoundedBox(.32, .2, .22, 2, .02), canMat); bx.position.set(.55, -o.d * .55, 0); spk.add(bx); }
        if (o.clamp) { var cl = new T.Mesh(new RoundedBox(.05, .36, .22, 2, .015), std({ color: 0xc3c8cf, metalness: .85, roughness: .3 })); cl.position.set(.86, -.22, 0); spk.add(cl); }
        spk.rotation.x = .58; spk.rotation.z = -.32;
        return finish(scene, rig, false, -.3);
    }
    function modelRgs() { return ceilingSpeaker({ rim: [[.84, 0], [.85, .02], [.9, .034], [.97, .034], [1.0, .02], [1.0, 0], [.98, -.012], [.8, -.012]], gy: .018, grille: 0xdde0e3, can: 0x1d1f23, r0: .78, r1: .58, d: .72, clamp: true }); }
    function modelCcs() { return ceilingSpeaker({ rim: [[.84, 0], [.85, .025], [.89, .04], [.97, .04], [1.0, .024], [1.0, 0], [.98, -.012], [.8, -.012]], gy: .022, grille: 0x9ca1a6, can: 0x16171a, r0: .82, r1: .82, d: 1.05, box: true }); }

    /* ══ AQUA (item 22): its components from the AQUA brochure (p3, 600 dpi). SPA101 amplifier and VAI voice-alarm interface:
       black boxes (103 × 45 × 83 mm, the SPA101's size; the VAI is photographed alike) whose top and front are their own,
       straightened from the angled views, the green terminal blocks on the side, the mounting flange; MVC10-8 volume
       control: four of its nine finishes as photographed (brushed, polished, gold, chrome), each plate with its knob ══ */
    PHOTOS.spaTop = function () { return face('spa101-top', [[495, 832], [1132, 906], [1064, 1252], [353, 1200]], 1.03, .83); };
    PHOTOS.spaFront = function () { return face('spa101-front', [[353, 1200], [1064, 1252], [1018, 1545], [356, 1468]], 1.03, .45); };
    PHOTOS.vaiTop = function () { return face('vai-top', [[2625, 1607], [3182, 1673], [3117, 1967], [2500, 1946]], 1.03, .83); };
    PHOTOS.vaiFront = function () { return face('vai-front', [[2500, 1946], [3117, 1967], [3104, 2250], [2504, 2171]], 1.03, .45); };
    [[491, 1919, 1066, 2488], [1115, 1966, 1689, 2534], [375, 2503, 974, 3087], [1029, 2549, 1619, 3139]].forEach(function (q, i) {
        PHOTOS['mvc' + i] = function () { return face('mvc10-' + i, [[q[0], q[1]], [q[2], q[1]], [q[2], q[3]], [q[0], q[3]]], .86, .86); };
    });
    function aquaBox(T0, F0) {
        var scene = stage(false), rig = new T.Group(); scene.add(rig);
        var W = 1.03, H = .45, D = .83, g = new T.Group(); g.position.y = H / 2 + .02; rig.add(g);
        var black = std({ color: 0x141518, roughness: .45, metalness: .3 });
        g.add(new T.Mesh(new RoundedBox(W, H, D, 3, .02), black));
        var m = function (F) { return std({ map: F.tex, roughness: .45, metalness: .2 }); };
        var top = new T.Mesh(new T.PlaneGeometry(W - .02, D - .02), m(T0)); top.rotation.x = -Math.PI / 2; top.position.y = H / 2 + .001; g.add(top);
        var front = new T.Mesh(new T.PlaneGeometry(W - .02, H - .02), m(F0)); front.position.z = D / 2 + .001; g.add(front);
        var flange = new T.Mesh(new RoundedBox(W + .16, .02, D, 2, .008), black); flange.position.y = -H / 2 - .01; g.add(flange);
        var green = std({ color: 0x2f9a52, roughness: .5 });
        [-.18, .18].forEach(function (z) { var t = new T.Mesh(new RoundedBox(.1, .16, .22, 2, .01), green); t.position.set(W / 2 + .05, .02, z); g.add(t); });
        return finish(scene, rig, false, .3);
    }
    function modelSpa101() { return aquaBox(PH.spaTop, PH.spaFront); }
    function modelVai() { return aquaBox(PH.vaiTop, PH.vaiFront); }
    function modelMvc() {
        var scene = stage(false), rig = new T.Group(); scene.add(rig);
        var knob = [0x8d8f92, 0xbfc1c4, 0xc9a23a, 0xd3d6d9];
        [0, 1, 2, 3].forEach(function (i) {
            var F = PH['mvc' + i], g = new T.Group(); g.position.set((i % 2 ? .48 : -.48), (i < 2 ? 1.42 : .5), 0); rig.add(g);
            var plate = new T.Mesh(frontUV(new RoundedBox(.86, .86, .06, 2, .012), F, 0, 0), [std({ color: knob[i], roughness: .35, metalness: .7 }), std({ color: knob[i], roughness: .35, metalness: .7 }), std({ color: knob[i], roughness: .35, metalness: .7 }), std({ color: knob[i], roughness: .35, metalness: .7 }), std({ map: F.tex, roughness: .35, metalness: .45 }), std({ color: 0x333333 })]);
            g.add(plate);
            var k = new T.Mesh(new T.CylinderGeometry(.11, .115, .12, 40), std({ color: knob[i], roughness: .25, metalness: .85 })); k.rotation.x = Math.PI / 2; k.position.set(-.03, .05, .09); g.add(k);
        });
        return finish(scene, rig, false, .25);
    }

    /* ══ Cabinet speakers (item 23) and SENTRY (item 24): true-size geometry from each range's datasheet (no print, so the
       shape and the perforated grille are the product; the grilles reuse the baked tile at its real pitch) ══ */
    /* ── PBC 6T/EN moulded cabinet (240 × 330 × 90 mm): the flat white back plate, the curved steel-mesh front and its white
       top and bottom caps ── */
    // land: the PBC6-IP / PBC10CX-IP, the same cabinet turned landscape (330 × 243.5 × 90 mm, KB photo): the mesh curves top
    // to bottom, the caps at the sides, the IP module's round opening in the right cap
    function modelPbc(land) {
        var scene = stage(false), rig = new T.Group(), g = new T.Group(); scene.add(rig); rig.add(g);
        var W = 240, H = 330, z0 = 14, zf = 90, half = 112, sag = zf - z0, R = (half * half + sag * sag) / (2 * sag), cy = zf - R, a0 = Math.atan2(z0 - cy, half);
        g.position.y = H / 2 * MM;
        var plate = new T.Mesh(new RoundedBox(W * MM, H * MM, 12 * MM, 4, 5 * MM), plasticW); plate.position.z = 6 * MM; g.add(plate);
        var sh = new T.Shape(); sh.moveTo(-half * MM, 10 * MM); sh.lineTo(half * MM, 10 * MM); sh.lineTo(half * MM, z0 * MM);
        sh.absarc(0, cy * MM, R * MM, a0, Math.PI - a0, false); sh.lineTo(-half * MM, 10 * MM);
        [-1, 1].forEach(function (sd) {
            var cap = new T.Mesh(new T.ExtrudeGeometry(sh, { depth: 13 * MM, bevelEnabled: true, bevelThickness: 1.5 * MM, bevelSize: 1.5 * MM, bevelSegments: 2, curveSegments: 48 }), plasticW);
            cap.rotation.x = Math.PI / 2; cap.position.y = sd > 0 ? (H / 2 - 1.5) * MM : (-H / 2 + 14.5) * MM; g.add(cap);
        });
        var th = Math.PI / 2 - a0, gh = H - 28, geo = new T.CylinderGeometry((R - 2) * MM, (R - 2) * MM, gh * MM, 96, 1, true, -th, 2 * th);
        g.add(new T.Mesh(pitch(geo, 2 * th * R, gh), grilleMat(0xc3c7cb)).translateZ(cy * MM));
        if (land) {
            var hole = new T.Mesh(new T.CircleGeometry(11 * MM, 32), std({ color: 0x3a3d42, roughness: .7 })); hole.rotation.x = -Math.PI / 2; hole.position.set(0, (H / 2 + .4) * MM, 40 * MM); g.add(hole);
            var o = new T.Group(); rig.remove(g); rig.add(o); o.add(g);
            g.rotation.z = -Math.PI / 2; g.position.y = 0; o.position.y = W / 2 * MM; o.rotation.y = -.42;
            return lift(finish(scene, rig, false, -.62), 1.2);
        }
        g.rotation.y = .42;
        var m = finish(scene, rig, false, -.62, 1.6); m.target.y -= .3; return m;
    }

    /* ── MWC 6T/EN round metal cabinet (Ø 170 × 75 mm): the powder-coated steel can, its rolled front lip and the recessed
       ball-proof grille ── */
    function modelMwc() {
        var scene = stage(false), rig = new T.Group(), s = new T.Group(); scene.add(rig); rig.add(s);
        var steel = phys({ color: 0xeceef0, roughness: .38, metalness: .15, clearcoat: .3, clearcoatRoughness: .35 });
        s.add(lathe([[0, -75], [83, -75], [85, -73], [85, -3], [84, -.6], [82, 0], [79.5, -.8], [78.5, -4]], 160, steel));
        s.add(grilleDisc(79, -4.5, 0x9a9ea3));
        s.rotation.x = 1.36; s.position.z = 30 * MM;
        var o = new T.Group(); rig.remove(s); rig.add(o); o.add(s); o.rotation.y = .6;
        return finish(scene, rig, false, -.62);
    }

    /* ── WWC wooden cabinet (254 × 195 × 82 mm): the white MDF housing and its flat ball-protected steel grille ── */
    function modelWwc() {
        var scene = stage(false), rig = new T.Group(), g = new T.Group(); scene.add(rig); rig.add(g);
        var w = 254 * MM, h = 195 * MM, d = 82 * MM; g.position.y = h / 2;
        var body = new T.Mesh(new RoundedBox(w, h, d, 3, 4 * MM), phys({ color: 0xf0f1f2, roughness: .5, clearcoat: .15 })); body.position.z = -d / 2; g.add(body);
        var gr = new T.Mesh(pitch(new T.PlaneGeometry(w - 14 * MM, h - 14 * MM), 240, 181), grilleMat(0xb7bbbf)); gr.position.z = .6 * MM; g.add(gr);
        var lip = std({ color: 0xdfe1e3, roughness: .45, metalness: .4 });
        [[0, (h - 14 * MM) / 2, w - 12 * MM, 2.4 * MM], [0, -(h - 14 * MM) / 2, w - 12 * MM, 2.4 * MM], [(w - 14 * MM) / 2, 0, 2.4 * MM, h - 12 * MM], [-(w - 14 * MM) / 2, 0, 2.4 * MM, h - 12 * MM]].forEach(function (e) {
            var b = new T.Mesh(new T.BoxGeometry(e[2], e[3], 2 * MM), lip); b.position.set(e[0], e[1], 1 * MM); g.add(b);
        });
        return finish(scene, rig, false, -.62);
    }

    /* ── SENTRY 6ST/EN vandal-proof square speaker (190 × 190 mm front, 164 mm back box, 75 mm deep): the white steel plate,
       its Ø 140 mm perforated front ── */
    function modelSentrySt() {
        var scene = stage(false), rig = new T.Group(), g = new T.Group(), s = new T.Group(); scene.add(rig); rig.add(g); g.add(s);
        g.position.y = 95 * MM; g.rotation.x = -.18;
        var plate = new T.Mesh(new RoundedBox(190 * MM, 190 * MM, 12 * MM, 4, 6 * MM), plasticW); plate.position.z = -6 * MM; s.add(plate);
        var box = new T.Mesh(new RoundedBox(164 * MM, 164 * MM, 63 * MM, 3, 5 * MM), plasticG); box.position.z = -43.5 * MM; s.add(box);
        var ring = new T.Mesh(new T.TorusGeometry(70.5 * MM, 1.6 * MM, 12, 128), plasticW); ring.position.z = .2 * MM; s.add(ring);
        var gr = new T.Mesh(pitch(new T.CircleGeometry(70 * MM, 128), 140, 140), grilleMat(0xaeb2b6)); gr.position.z = .3 * MM; s.add(gr);
        return lift(finish(scene, rig, false, -.62), 1.25);
    }

    /* ── SENTRY 4/STC vandal-proof metal cabinet (130 × 130 × 88 mm): the steel box with its chamfered front (19 mm top and
       bottom), the Ø 77.5 mm grille on the upright face, two Ø 20 mm cable entries on top, the side screws ── */
    function modelSentry4() {
        var scene = stage(false), rig = new T.Group(), g = new T.Group(); scene.add(rig); rig.add(g);
        var steel = phys({ color: 0xeef0f1, roughness: .4, metalness: .15, clearcoat: .3, clearcoatRoughness: .35 });
        var sh = new T.Shape(); [[0, 0], [69, 0], [88, 19], [88, 111], [69, 130], [0, 130]].forEach(function (p, i) { sh[i ? 'lineTo' : 'moveTo'](p[0] * MM, p[1] * MM); });
        var body = new T.Mesh(new T.ExtrudeGeometry(sh, { depth: 126 * MM, bevelEnabled: true, bevelThickness: 2 * MM, bevelSize: 2 * MM, bevelSegments: 2 }), steel);
        body.rotation.y = -Math.PI / 2; body.position.set(63 * MM, 2 * MM, -44 * MM); g.add(body);
        var gr = new T.Mesh(pitch(new T.CircleGeometry(38.75 * MM, 96), 77.5, 77.5), grilleMat(0xb4b8bc)); gr.position.set(0, 67 * MM, 46.2 * MM); g.add(gr);
        var hole = std({ color: 0x6d7276, roughness: .6 });
        [-22, 22].forEach(function (x) { var c = new T.Mesh(new T.CircleGeometry(10 * MM, 40), hole); c.rotation.x = -Math.PI / 2; c.position.set(x * MM, 134.2 * MM, -14 * MM); g.add(c); });
        var screw = std({ color: 0xc8ccd0, roughness: .3, metalness: .8 });
        [-1, 1].forEach(function (sd) { [30, 104].forEach(function (y) { var c = new T.Mesh(new T.CylinderGeometry(3.5 * MM, 3.5 * MM, 2 * MM, 24), screw); c.rotation.z = Math.PI / 2; c.position.set(sd * 66 * MM, y * MM, 20 * MM); g.add(c); }); });
        return lift(finish(scene, rig, false, -.62), 1.25);
    }

    /* ── CELL metal sound projectors (Ø 140 mm extruded aluminium, ribbed along its length, white RAL 9016): CELL 20/T
       (193 mm long) on its U-bracket with pivot knobs, and the bidirectional CELL 10/20 BDT (196 mm) with a grille at each
       end on its slide-on wall bracket ── */
    function cellBody(len, ends) {
        var g = new T.Group(), white = phys({ color: 0xeef0f1, roughness: .36, metalness: .2, clearcoat: .35, clearcoatRoughness: .3 });
        var sh = new T.Shape(), N = 56;
        for (var i = 0; i <= N * 2; i++) { var a = i / (N * 2) * Math.PI * 2, r = (i % 2 ? 67.6 : 70) * MM; sh[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
        var tube = new T.Mesh(new T.ExtrudeGeometry(sh, { depth: (len - 8) * MM, bevelEnabled: false, curveSegments: 4 }), white); tube.position.z = -(len - 8) / 2 * MM; g.add(tube);
        [1, -1].forEach(function (sd) {
            var rim = new T.Mesh(new T.TorusGeometry(66 * MM, 4 * MM, 16, 128), white); rim.position.z = sd * (len / 2 - 4) * MM; g.add(rim);
            var face = ends > 1 || sd > 0
                ? new T.Mesh(pitch(new T.CircleGeometry(63 * MM, 128), 126, 126), grilleMat(0xc4c8cc))
                : new T.Mesh(new T.CircleGeometry(66 * MM, 96), white);
            face.position.z = sd * (len / 2 - 3) * MM; if (sd < 0) face.rotation.y = Math.PI; g.add(face);
        });
        return { g: g, white: white };
    }
    function modelCell() {
        var scene = stage(false), rig = new T.Group(), o = new T.Group(); scene.add(rig); rig.add(o);
        var c = cellBody(193, 1); c.g.position.y = 105 * MM; o.add(c.g);
        var al = std({ color: 0xe6e8ea, roughness: .35, metalness: .45 });
        [-1, 1].forEach(function (sd) {
            var arm = new T.Mesh(new RoundedBox(5 * MM, 105 * MM, 30 * MM, 2, 1.5 * MM), al); arm.position.set(sd * 76 * MM, 55 * MM, 0); o.add(arm);
            var k = new T.Mesh(new T.CylinderGeometry(9 * MM, 9 * MM, 8 * MM, 32), std({ color: 0x2a2c30, roughness: .5 })); k.rotation.z = Math.PI / 2; k.position.set(sd * 82 * MM, 105 * MM, 0); o.add(k);
        });
        var base = new T.Mesh(new RoundedBox(157 * MM, 5 * MM, 30 * MM, 2, 1.5 * MM), al); base.position.y = 2.5 * MM; o.add(base);
        o.rotation.y = -.55; c.g.rotation.x = -.12;
        return lift(finish(scene, rig, false, -.62), 1.25);
    }
    function modelCellBd() {
        var scene = stage(false), rig = new T.Group(), o = new T.Group(); scene.add(rig); rig.add(o);
        var c = cellBody(196, 2); c.g.rotation.y = Math.PI / 2; c.g.position.y = 70 * MM; o.add(c.g);
        var al = std({ color: 0xe6e8ea, roughness: .35, metalness: .45 });
        var rail = new T.Mesh(new RoundedBox(110 * MM, 34 * MM, 22 * MM, 2, 3 * MM), c.white); rail.position.set(0, 70 * MM, -78 * MM); o.add(rail);
        var plate = new T.Mesh(new RoundedBox(130 * MM, 60 * MM, 5 * MM, 2, 2 * MM), al); plate.position.set(0, 70 * MM, -91 * MM); o.add(plate);
        o.rotation.y = -1.05;
        return lift(finish(scene, rig, false, -.62), 1.25);
    }

    /* ══ Horn & projector speakers (item 25): true-size geometry from each range's datasheet beside the APH horn ══ */
    var greyRal = phys({ color: 0xd2d5d3, roughness: .42, clearcoat: .25, clearcoatRoughness: .35 }), greyRalIn = phys({ color: 0xc6c9c7, roughness: .45, clearcoat: .2, side: T.DoubleSide });
    // a lathe whose axis points forward (+z): the profile is [radius, z] in mm, z from the back (negative) to the front (0)
    function latheZ(pts, mat, seg) { var m = new T.Mesh(new T.LatheGeometry(V(pts.map(function (p) { return [p[0] * MM, -p[1] * MM]; })), seg || 128), mat); m.rotation.x = -Math.PI / 2; return m; }
    // the U-bracket under a round body: two straps from the pivots at its sides to a foot plate on the floor
    function uBracket(g, half, pivotY, z, mat) {
        [-1, 1].forEach(function (sd) {
            var arm = new T.Mesh(new RoundedBox(5 * MM, pivotY * MM, 26 * MM, 2, 1.5 * MM), mat); arm.position.set(sd * half * MM, pivotY / 2 * MM, z * MM); g.add(arm);
            var k = new T.Mesh(new T.CylinderGeometry(9 * MM, 9 * MM, 8 * MM, 32), mat); k.rotation.z = Math.PI / 2; k.position.set(sd * (half + 5) * MM, pivotY * MM, z * MM); g.add(k);
        });
        var foot = new T.Mesh(new RoundedBox((half * 2 + 5) * MM, 5 * MM, 26 * MM, 2, 1.5 * MM), mat); foot.position.set(0, 2.5 * MM, z * MM); g.add(foot);
    }
    // a rectangular flare (superellipse mouth to a round throat), its rolled lip; mouth half-sizes and depth in mm
    function rectFlare(ex, ey, tr, depth, mat) {
        var SEG = 72, N = 14, rings = [], pos = [], idx = [];
        for (var i = 0; i <= N; i++) {
            var t = i / N, k = Math.pow(t, .55), z = -t * depth, ring = [];
            for (var j = 0; j < SEG; j++) {
                var th = j / SEG * Math.PI * 2, c = Math.cos(th), sn = Math.sin(th);
                var mx = Math.sign(c) * Math.pow(Math.abs(c), .45) * ex, my = Math.sign(sn) * Math.pow(Math.abs(sn), .45) * ey;
                ring.push(new T.Vector3((mx + (c * tr - mx) * k) * MM, (my + (sn * tr - my) * k) * MM, z * MM));
            }
            rings.push(ring);
        }
        rings.forEach(function (r) { r.forEach(function (q) { pos.push(q.x, q.y, q.z); }); });
        for (i = 0; i < N; i++) for (j = 0; j < SEG; j++) { var a = i * SEG + j, b = i * SEG + (j + 1) % SEG; idx.push(a, a + SEG, b, b, a + SEG, b + SEG); }
        var geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
        var g = new T.Group(); g.add(new T.Mesh(geo, mat));
        g.add(new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(rings[0], true), 160, 5 * MM, 10, true), mat));
        return g;
    }

    /* ── CAD 10T/EN moulded sound projector (Ø 138 × 204 mm, white ABS): the smooth round body with its domed back, the
       steel-mesh front in a rim, the aluminium U-bracket ── */
    function modelCad() {
        var scene = stage(false), rig = new T.Group(), o = new T.Group(), b = new T.Group(); scene.add(rig); rig.add(o); o.add(b);
        b.add(latheZ([[0, -204], [36, -203], [56, -198], [66, -188], [69, -172], [69, -10], [68, -3], [65, 0], [62, -1]], plasticW));
        var gr = new T.Mesh(pitch(new T.CircleGeometry(62 * MM, 128), 124, 124), grilleMat(0xc9cdd1)); gr.position.z = -2 * MM; b.add(gr);
        b.position.set(0, 100 * MM, 102 * MM); b.rotation.x = -.1;
        uBracket(o, 72, 100, 0, std({ color: 0xe4e6e8, roughness: .35, metalness: .45 }));
        o.rotation.y = -.55;
        return lift(finish(scene, rig, false, -.62), 1.25);
    }

    /* ── round horns: PH 20/T pressure-chamber horn (Ø 203 × 254 mm, grey ABS RAL 7035) and the MHS20T/EN heavy-duty
       aluminium horn (Ø 217 × 297 mm, part spun, part cast): the flare, the phase plug in its throat, the driver body and
       its rear cap, the U-bracket on pivots ── */
    function roundHorn(o) {
        var scene = stage(false), rig = new T.Group(), g = new T.Group(), h = new T.Group(); scene.add(rig); rig.add(g); g.add(h);
        var R = o.d / 2, flare = [], n = 16;
        for (var i = 0; i <= n; i++) { var t = i / n; flare.push([R - (R - o.throat) * Math.pow(t, .5), -t * o.flare]); }
        h.add(latheZ(flare.reverse().concat([[R, 0]]), o.inner, 128));
        h.add(new T.Mesh(new T.TorusGeometry(R * MM, 3.5 * MM, 12, 128), o.mat));
        h.add(latheZ([[o.throat, -o.flare], [o.body, -o.flare - 8], [o.body, -o.len + 14], [o.body - 6, -o.len + 4], [o.body - 20, -o.len], [0, -o.len]], o.mat));
        if (o.rings) o.rings.forEach(function (z) { h.add(new T.Mesh(new T.TorusGeometry((o.body + 1) * MM, 2.5 * MM, 10, 96), o.mat).translateZ(-z * MM)); });
        h.add(latheZ([[0, -o.flare + 6], [o.throat * .55, -o.flare + 4], [o.throat * .5, -o.flare * .62], [o.throat * .32, -o.flare * .5], [0, -o.flare * .48]], plasticW, 64));
        h.position.set(0, (R + 8) * MM, (o.len / 2) * MM);
        uBracket(g, o.body + 4, R + 8, -o.len / 2 + o.pivot, o.strap);
        if (o.gland) { var gl = new T.Mesh(new T.CylinderGeometry(9 * MM, 9 * MM, 22 * MM, 24), std({ color: 0x222428, roughness: .5 })); gl.position.set(0, (R + 8 - o.body - 10) * MM, (-o.len / 2 + 40) * MM); g.add(gl); }
        g.rotation.y = -.6;
        return lift(finish(scene, rig, false, -.62), 1.2);
    }
    function modelPh() { return roundHorn({ d: 203, len: 254, flare: 120, throat: 46, body: 62, pivot: 70, mat: greyRal, inner: greyRalIn, strap: std({ color: 0xc8cbce, roughness: .35, metalness: .55 }) }); }
    function modelMhs() {
        var al = phys({ color: 0xe9ebec, roughness: .32, metalness: .35, clearcoat: .3, side: T.DoubleSide });
        return roundHorn({ d: 217, len: 297, flare: 125, throat: 44, body: 76, pivot: 115, rings: [150, 240], gland: true, mat: al, inner: al, strap: std({ color: 0xd9dcde, roughness: .35, metalness: .5 }) });
    }

    /* ── MSH30T/EN two-way music horn (442 × 260 × 287.5 mm, grey ABS RAL 7035): the wide rectangular flare, the
       re-entrant driver's round body with the slotted HF unit in front of it, the back housing, the U-bracket ── */
    function modelMsh() {
        var scene = stage(false), rig = new T.Group(), g = new T.Group(), h = new T.Group(); scene.add(rig); rig.add(g); g.add(h);
        h.add(rectFlare(221, 130, 70, 150, greyRalIn));
        h.add(latheZ([[0, -150], [58, -150], [60, -140], [60, -55], [52, -40], [0, -40]], plasticW, 64));
        var slot = new T.Group(); slot.position.z = -32 * MM; h.add(slot);
        slot.add(new T.Mesh(new RoundedBox(96 * MM, 44 * MM, 26 * MM, 3, 6 * MM), plasticW));
        for (var i = -2; i <= 2; i++) { var s = new T.Mesh(new T.BoxGeometry(70 * MM, 2.2 * MM, 1 * MM), std({ color: 0x9da2a6, roughness: .6 })); s.position.set(0, i * 7 * MM, 13.2 * MM); slot.add(s); }
        var box = new T.Mesh(new RoundedBox(250 * MM, 200 * MM, 130 * MM, 4, 18 * MM), greyRal); box.position.z = -215 * MM; h.add(box);
        h.position.set(0, 140 * MM, 140 * MM);
        uBracket(g, 128, 140, -75, std({ color: 0xc8cbce, roughness: .35, metalness: .55 }));
        g.rotation.y = -.5;
        return lift(finish(scene, rig, false, -.62), 1.15);
    }

    /* ── MPS 15/T two-way music projector (329 × 181 × 297 mm, grey ABS RAL 7035): the rectangular horn front with its
       round HF plug, the box behind it with the woofer's perforated side, the stainless bar on its sides ── */
    function modelMps() {
        var scene = stage(false), rig = new T.Group(), g = new T.Group(), h = new T.Group(); scene.add(rig); rig.add(g); g.add(h);
        h.add(rectFlare(158, 84, 48, 105, greyRalIn));
        h.add(latheZ([[0, -105], [44, -105], [46, -96], [40, -70], [0, -66]], plasticW, 64));
        var box = new T.Mesh(new RoundedBox(300 * MM, 176 * MM, 192 * MM, 4, 16 * MM), greyRal); box.position.z = -196 * MM; h.add(box);
        var side = new T.Mesh(pitch(new T.PlaneGeometry(120 * MM, 120 * MM), 120, 120), grilleMat(0xb8bcbf)); side.rotation.y = Math.PI / 2; side.position.set(150.5 * MM, 0, -190 * MM); h.add(side);
        h.position.set(0, 110 * MM, 148 * MM);
        var bar = std({ color: 0xd6d9db, roughness: .3, metalness: .8 });
        [-1, 1].forEach(function (sd) { var a = new T.Mesh(new RoundedBox(4 * MM, 110 * MM, 30 * MM, 2, 1.5 * MM), bar); a.position.set(sd * 154 * MM, 55 * MM, -48 * MM); g.add(a); });
        var foot = new T.Mesh(new RoundedBox(312 * MM, 4 * MM, 30 * MM, 2, 1.5 * MM), bar); foot.position.set(0, 2 * MM, -48 * MM); g.add(foot);
        g.rotation.y = -.55;
        return lift(finish(scene, rig, false, -.62), 1.15);
    }

    /* ── PMC 4/T marine cabinet (119 × 119 × 67.5 mm, white UV-proofed ABS): the square box, the round field of
       horizontal slots in its front, the corner screws, a cable gland on the side ── */
    function modelPmc() {
        var scene = stage(false), rig = new T.Group(), g = new T.Group(); scene.add(rig); rig.add(g);
        var w = 119, d = 67.5; g.position.y = w / 2 * MM;
        var box = new T.Mesh(new RoundedBox(w * MM, w * MM, d * MM, 4, 6 * MM), plasticW); box.position.z = -d / 2 * MM; g.add(box);
        var dark = std({ color: 0x3a3e42, roughness: .7 });
        for (var y = -36; y <= 36; y += 6) { var hw = Math.sqrt(Math.max(0, 40 * 40 - y * y)); if (hw < 8) continue; var sl = new T.Mesh(new RoundedBox(hw * 2 * MM, 2.6 * MM, 1 * MM, 1, 1 * MM), dark); sl.position.set(0, y * MM, .3 * MM); g.add(sl); }
        var screw = std({ color: 0xbfc3c7, roughness: .3, metalness: .8 });
        [[-1, 1], [1, 1], [-1, -1], [1, -1]].forEach(function (c) { var sc = new T.Mesh(new T.CylinderGeometry(3.5 * MM, 3.5 * MM, 1.5 * MM, 24), screw); sc.rotation.x = Math.PI / 2; sc.position.set(c[0] * 49 * MM, c[1] * 49 * MM, .6 * MM); g.add(sc); });
        var gl = new T.Mesh(new T.CylinderGeometry(7 * MM, 7 * MM, 10 * MM, 24), std({ color: 0xe2e4e6, roughness: .4 })); gl.rotation.z = Math.PI / 2; gl.position.set((w / 2 + 4) * MM, -20 * MM, -30 * MM); g.add(gl);
        g.rotation.y = -.45;
        return lift(finish(scene, rig, false, -.62), 1.25);
    }

    /* ══ Product finder: the families that had no model yet, each from its own datasheet or brochure (600 dpi PDFKit
       renders, straightened and baked by workflow/assets/bake-3d); sizes from the datasheets ══ */
    PHOTOS.bpa = function () { return tint(face('bpa-face', [[175, 116], [2485, 116], [2485, 539], [175, 539]], 4.83, 4.83 * 423 / 2310), 0xd2d2d2); };
    PHOTOS.bcu = function () { return tint(face('bcu-face', [[151, 64], [2508, 64], [2508, 498], [151, 498]], 4.83, 4.83 * 434 / 2357), 0xd2d2d2); };
    PHOTOS.dpafour = function () { return tint(face('dpafour-face', [[292, 432], [2630, 432], [2630, 856], [292, 856]], 4.83, 4.83 * 424 / 2338), 0xd2d2d2); };
    PHOTOS.spa = function () { return tint(face('spa-face', [[228, 605], [2158, 605], [2158, 997], [230, 997]], 4.4, .92), 0xd2d2d2); };
    PHOTOS.prima = function () { return tint(face('prima-face', [[254, 200], [2636, 200], [2636, 634], [254, 634]], 4.83, 4.83 * 434 / 2382), 0xd2d2d2); };
    PHOTOS.primaMic = function () { return face('prima-mic', [[131, 160], [666, 160], [666, 835], [131, 835]], .55, .69); };
    PHOTOS.urc = function () { return face('urc-face', [[345, 205], [1215, 205], [1215, 1065], [345, 1065]], .84, .84); };
    PHOTOS.dgl = function () { return face('dglmic-face', [[205, 85], [1955, 85], [1955, 1168], [205, 1168]], 1.1, .7); };
    PHOTOS.v4010 = function () { return tint(face('v4010-face', [[189, 111], [2105, 111], [2105, 1493], [189, 1493]], 3, 2.18), 0xdadada); };
    PHOTOS.v4400 = function () { return tint(face('v4400-face', [[198, 112], [1899, 112], [1899, 1813], [198, 1813]], 4.5, 4.75), 0xdadada); };
    PHOTOS.v4int = function () { return tint(face('v4int-face', [[292, 457], [1616, 457], [1616, 3272], [292, 3272]], 2.25, 4.75), 0xdadada); };
    PHOTOS.v4090 = function () { return face('v4090-label', [[908, 412], [1114, 404], [1111, 729], [902, 722]], .54, .83); };
    PHOTOS.vsmoke = function () { return face('vsmoke-face', [[395, 725], [1820, 725], [1820, 1780], [395, 1780]], 1, 1); };
    PHOTOS.vwlsPanel = function () { return face('vwls-panel', [[350, 160], [668, 160], [668, 505], [350, 505]], 1, 1.08); };
    PHOTOS.vmini = function () { return face('vmini-top', [[370, 525], [1900, 228], [1950, 1080], [395, 1440]], .75, .52); };
    PHOTOS.vmulti = function () { return face('vmulti-pcb', [[783, 933], [1283, 640], [1617, 873], [1117, 1240]], 1.3, .9); };
    PHOTOS.vhhp = function () { return face('vhhp-face', [[273, 880], [817, 867], [817, 1723], [273, 1733]], .6, .95); };
    PHOTOS.vbmsLid = function () { return face('vbms-lid', [[10, 273], [1243, 273], [1243, 1280], [10, 1280]], 3, 2.18); };
    PHOTOS.vbmsPcb = function () { return face('vbms-pcb', [[10, 1336], [1003, 1336], [1003, 1700], [10, 1700]], 2.42, .88); };
    PHOTOS.vipgwLid = function () { return face('vipgw-lid', [[112, 18], [632, 18], [632, 373], [112, 373]], 3, 2.18); };
    PHOTOS.vipgwPcb = function () { return face('vipgw-pcb', [[182, 382], [553, 384], [590, 512], [176, 512]], 2.42, 1); };
    PHOTOS.vldr = function () { return face('vldr-face', [[141, 227], [650, 165], [648, 367], [160, 453]], 2.4, 1); };
    PHOTOS.vifu = function () { return face('vifu-inside', [[273, 147], [673, 141], [673, 443], [273, 438]], 3, 2.25); };
    PHOTOS.vcm = function () { return face('vcm-face', [[368, 568], [1880, 568], [1880, 1972], [368, 1972]], 3, 3); };
    PHOTOS.vcshf = function () { return face('vcshf-face', [[272, 680], [1408, 700], [1420, 2012], [272, 2012]], 1.35, 1.35); };
    PHOTOS.vcx8 = function () { return face('vcx8-face', [[637, 100], [1753, 100], [1753, 1640], [637, 1640]], 2.1, 2.96); };
    PHOTOS.vccs10 = function () { return face('vccs10-face', [[212, 388], [1120, 328], [1120, 1700], [212, 1720]], 2.21, 3.3); };
    PHOTOS.vccm9 = function () { return face('vccm9-face', [[1380, 320], [2768, 280], [2768, 1728], [1380, 1792]], 3.5, 3.3); };
    PHOTOS.vcrjp = function () { return face('vcrjp-face', [[1466, 804], [2216, 570], [2190, 1336], [1466, 1590]], .86, .86); };
    PHOTOS.mcp = function () { return face('mcp-face', [[238, 167], [1511, 96], [1511, 1600], [238, 1544]], .87, .87); };
    PHOTOS.v4600 = function () { return face('v4600-screen', [[221, 170], [741, 110], [739.5, 516], [220.5, 527.5]], 1.6, .9); };
    PHOTOS.m40110 = function () { return face('m40110-face', [[420, 240], [1562, 298], [1572, 1548], [432, 1598]], 1.2, 1.2); };
    PHOTOS.vcshp = function () { return tint(face('vcshp-face', [[1500, 782], [2126, 742], [2105, 2268], [1495, 2376]], 1.52, 3.2), 0xcfcfcf); };
    PHOTOS.vcshpFlush = function () { return tint(face('vcshp-flush-face', [[416, 716], [1205, 671], [1189, 2316], [416, 2376]], 1.91, 3.34), 0xcfcfcf); };
    PHOTOS.dpm = function () { return tint(face('dpm-top', [[1155.6, 935.6], [1972.2, 1097.8], [1627.8, 1500], [900, 1211]], 2.84, 1.87), 0xe0e0e0); };
    // a 19" unit from its datasheet front view: depth in metres × 10, ear slots and holes cut from the plate
    function rackModel(F, depth, holes, base) {
        var scene = stage(false), rig = new T.Group(); scene.add(rig);
        var u = rackUnit(F.tex, F.ph, depth, plateAlpha(F, 5, holes), F.tint); u.position.y = F.ph / 2; rig.add(u);
        return finish(scene, rig, false, base === undefined ? .3 : base, 1.1);
    }
    /* ── BPA-2240 bridging amplifier (426 × 88 × 376 mm; the BPA datasheet's front view) ── */
    function modelBpa() {
        return rackModel(PH.bpa, 3.76, [[197, 131, 247, 164], [2414, 131, 2464, 164], [197, 494, 247, 527], [2414, 494, 2464, 527], [273, 138, 295, 157], [2368, 138, 2389, 158], [274, 500, 295, 521], [2368, 500, 2389, 520]]);
    }
    /* ── BCU-4830A monitored battery charger (437 × 88 × 270 mm; the BCU datasheet's front view) ── */
    function modelBcu() {
        return rackModel(PH.bcu, 2.7, [[171, 81, 219, 113], [171, 453, 219, 484], [2441, 82, 2489, 114], [2441, 453, 2487, 486]]);
    }
    /* ── DPAfour 250 four-channel amplifier (483 × 88.5 × 370 mm; its datasheet's front view) ── */
    function modelDpafour() {
        return rackModel(PH.dpafour, 3.7, [[309, 448, 356, 480], [310, 812, 358, 844], [2564, 445, 2612, 477], [2563, 811, 2612, 844]]);
    }
    /* ── SPA-2240 security amplifier (440 × 92 × 305 mm without its rack brackets; its datasheet's view, straightened) ── */
    function modelSpa() {
        var scene = stage(false), rig = new T.Group(); scene.add(rig);
        var F = PH.spa, d = 3.05, u = new T.Group(); u.position.y = F.ph / 2; rig.add(u);
        var body = new T.Mesh(new RoundedBox(F.pw, F.ph, d, 4, .03), metal); body.position.z = -d / 2; u.add(body);
        var lid = new T.Mesh(new T.PlaneGeometry(F.pw - .3, d * .7), std({ map: VENTS, transparent: true, roughness: .5, metalness: .6, depthWrite: false }));
        lid.rotation.x = -Math.PI / 2; lid.position.set(0, F.ph / 2 + .002, -d * .45); u.add(lid);
        var front = new T.Mesh(new T.PlaneGeometry(F.pw - .02, F.ph - .02), std({ color: F.tint, map: F.tex, roughness: .5, metalness: .25 })); front.position.z = .002; u.add(front);
        return finish(scene, rig, false, .3, 1.1);
    }
    /* ── PRIMA VA/R standalone voice alarm (2U; the PRIMA VA brochure's front view): EVACUATION and RESET keys, six zone
       knobs (their caps and scales from the photo), the XLR socket, and the PRIMA-VA/FM fireman microphone on its hanger,
       its coiled cord down below the unit and up to the socket (as on the brochure's cover) ── */
    function modelPrima() {
        var scene = stage(false), rig = new T.Group(); scene.add(rig);
        var F = PH.prima, M = PH.primaMic, K = F.k, Z = .045, greenSide = std({ color: 0x0f7a3a, roughness: .4 });
        var u = rackUnit(F.tex, F.ph, 3, plateAlpha(F, 6, [[288, 233, 329, 269], [288, 569, 327, 606], [2562, 230, 2604, 269], [2564, 572, 2606, 610]]), F.tint);
        u.position.y = F.ph / 2; rig.add(u);
        key(F, u, 658, 255, 764, 345, .055, .012, redSide, GLOSS, Z);
        key(F, u, 831, 255, 936, 345, .055, .012, greenSide, GLOSS, Z);
        [1055, 1229, 1409, 1578, 1755, 1927].forEach(function (x) { knobP(F, u, x, 494, 40, .12, knobBlack, Z); });
        slab(F, u, oval(F, 491, 545, 52), .05, blackKey, { roughness: .4 }, Z);
        // the hanger, then the microphone hung on it
        slab(F, u, oval(F, 809, 545, 34, 44), .06, silverSide, { roughness: .35, metalness: .5 }, Z);
        var hc = F.at(809, 520), mic = new T.Group(); mic.position.set(hc[0], hc[1] - .3, Z + .08); u.add(mic);
        slab(M, mic, outline(M, [[150, 200], [270, 172], [400, 164], [540, 172], [640, 205], [666, 320], [655, 470], [620, 640], [560, 770], [430, 835], [300, 790], [205, 660], [160, 500], [140, 330]]), .2, micRed, MIC, 0, .06);
        var tip = M.at(430, 835), tx = hc[0] + tip[0], ty = hc[1] - .3 + tip[1], jk = F.at(491, 545), zc = Z + .18, low = ty - .55;
        var a = [tx - .03, low, zc], b = [jk[0] + .04, low, zc - .03];
        u.add(rod([tx, ty + .03, zc], [tx, ty - .08, zc], .018, rubber));
        u.add(cable([[tx, ty - .06, zc], [tx, ty - .22, zc], [a[0], a[1] + .13, zc], a], .02));
        u.add(coil([a, [(a[0] + b[0]) / 2, low - .015, zc - .015], b], .075, 10, .02));
        u.add(cable([b, [b[0] + .01, b[1] + .2, zc - .05], [jk[0], jk[1] - .2, Z + .1], [jk[0], jk[1] - .05, Z + .09]], .02));
        return finish(scene, rig, false, .3);
    }
    /* ── URC-150 universal remote controller (84 × 84 × 25.6 mm, RAL 9010; its datasheet's front view): the OLED screen
       under glass, the rotary knob, EXIT and BACK keys ── */
    function modelUrc() {
        var scene = stage(false), rig = new T.Group(); scene.add(rig);
        var F = PH.urc, g = new T.Group(), Z = .06; g.position.y = F.ph / 2; rig.add(g);
        var plate = new T.Mesh(frontUV(new RoundedBox(F.pw, F.ph, .12, 4, .05), F, 0, 0), [plasticW, plasticW, plasticW, plasticW, skin(F, { roughness: .38 }), plasticW]);
        plate.position.z = 0; g.add(plate);
        var back = new T.Mesh(new RoundedBox(.66, .66, .14, 3, .02), whiteMatte); back.position.z = -.12; g.add(back);
        key(F, g, 570, 375, 990, 555, .006, .002, blackKey, GLASS, Z);
        knobP(F, g, 780, 775, 105, .16, plasticW, Z);
        slab(F, g, oval(F, 578, 840, 56), .035, plasticG, { roughness: .35 }, Z);
        slab(F, g, oval(F, 985, 840, 56), .035, plasticG, { roughness: .35 }, Z);
        return lift(finish(scene, rig, false, .35), 1.25);
    }
    /* ── DGL-MIC flush-mount noise-sensing microphone (110 × 70 × 52 mm, RAL 9016): the white plate with its recessed
       horn and microphone capsule, the status LED, the body behind ── */
    function modelDgl() {
        var scene = stage(false), rig = new T.Group(); scene.add(rig);
        var F = PH.dgl, g = new T.Group(); g.position.y = F.ph / 2; rig.add(g);
        var plate = new T.Mesh(frontUV(new RoundedBox(F.pw, F.ph, .06, 4, .025), F, 0, 0), [plasticW, plasticW, plasticW, plasticW, skin(F, { roughness: .36 }), plasticW]);
        g.add(plate);
        var box = new T.Mesh(new RoundedBox(.86, .52, .46, 3, .02), blackPlastic); box.position.z = -.26; g.add(box);
        leds(F, g, [[870, 624, 13], [1080, 624, 22]], 13, .03);
        g.position.z = .15;
        return lift(finish(scene, rig, false, .55), 1.25);
    }
    /* ── VELOX 4000 range: a 4400 panel (450 × 475 × 115 mm) and the 4010 remote display terminal (300 × 218 × 44 mm), as
       the family's photo pairs them; their fronts from the 4200-4400-4800 and 4010-4020 datasheets ── */
    function veloxBox(F, d, mat) {
        var m = new T.Mesh(frontUV(new RoundedBox(F.pw, F.ph, d, 3, .03), F, 0, 0), [mat, mat, mat, mat, skin(F, { roughness: .5, metalness: .3 }), mat]);
        m.position.set(0, F.ph / 2, -d / 2); return m;
    }
    function modelV4000() {
        var scene = stage(true), rig = new T.Group(); scene.add(rig);
        var steel = std({ color: 0x26272b, roughness: .5, metalness: .45 });
        var p = new T.Group(); p.position.set(1.2, 0, -.6); rig.add(p); p.add(veloxBox(PH.v4400, 1.15, steel));
        var t = new T.Group(); t.position.set(-2.75, 0, .5); rig.add(t); t.add(veloxBox(PH.v4010, .44, steel));
        return finish(scene, rig, true, .35, 1.05);
    }
    // the family page's cards: the 4200 / 4400 / 4800 panel and the 4010 / 4020 terminal, each alone
    function modelV4400() {
        var scene = stage(true), rig = new T.Group(); scene.add(rig);
        rig.add(veloxBox(PH.v4400, 1.15, std({ color: 0x26272b, roughness: .5, metalness: .45 })));
        return lift(finish(scene, rig, true, .35), 1.5);
    }
    function modelV4010() {
        var scene = stage(true), rig = new T.Group(); scene.add(rig);
        rig.add(veloxBox(PH.v4010, .44, std({ color: 0x26272b, roughness: .5, metalness: .45 })));
        return lift(finish(scene, rig, true, .35), 1.45);
    }
    /* ── VELOX 4200 / 4400 INT integrated cabinet (950 × 450 × 188 mm, RAL 7016; INT datasheet): its front from the
       datasheet's cover, the PSS-AS paging console and the fire-telephone panel standing out of the bay, the red handset
       and the red paging microphone with their coiled cords, the two door locks ── */
    function modelV4int() {
        var scene = stage(true), rig = new T.Group(); scene.add(rig);
        var F = PH.v4int, steel = std({ color: 0x2a2c30, roughness: .5, metalness: .45 }), grey = std({ color: 0x4a4d52, roughness: .5, metalness: .3 });
        rig.add(veloxBox(F, .94, steel));
        var g = new T.Group(); g.position.y = F.ph / 2; rig.add(g);
        key(F, g, 640, 1943, 1335, 2322, .1, .015, grey);                       // the PSS-AS paging console
        key(F, g, 628, 2352, 1326, 3080, .04, .01, steel);                      // the fire-telephone panel
        var hs = outline(F, [[700, 2372], [790, 2380], [812, 2420], [808, 2480], [795, 2560], [792, 2800], [805, 2880], [812, 2950], [790, 2995], [700, 3000],
            [640, 2990], [627, 2950], [633, 2880], [648, 2800], [650, 2560], [635, 2480], [628, 2420], [645, 2380]]);
        slab(F, g, hs, .16, micRed, GLOSS, .04, .03);                            // the red handset on its cradle
        slab(F, g, rect(F, 1340, 1942, 1487, 2090, 24), .18, micRed, GLOSS, 0, .03);   // the red paging microphone on its hook
        var P = function (x, y, z) { var q = F.at(x, y); return [q[0], q[1], z]; };
        g.add(coil([P(1405, 2090, .08), P(1400, 2250, .1), P(1415, 2470, .06)], .03, 14, .008));
        g.add(coil([P(615, 2600, .06), P(598, 2800, .08), P(588, 3060, .05)], .03, 13, .008));
        [[1530, 1303], [1527, 2493]].forEach(function (l) { slab(F, g, oval(F, l[0], l[1], 24), .05, std({ color: 0xc9ccd0, roughness: .25, metalness: .9 }), CHROME, 0, .01); });
        return lift(finish(scene, rig, true, .35), 2);   // a tall cabinet: framed small enough to clear the chips (desktop) and the label (phones)
    }
    /* ── VELOX 4090 power supply unit (its datasheet's cover photo; the datasheet gives no size, so the shape follows the
       photo): the painted steel box with its chamfered edges, the label panel with the Supply and Fault LEDs raised ── */
    function modelV4090() {
        var scene = stage(true), rig = new T.Group(); scene.add(rig);
        // the front lid in blue-grey paint, the sides and the back black, as photographed
        var W = 2.7, H = 3.3, D = .75, paint = std({ color: 0x4a5059, roughness: .55, metalness: .25 }), dark = std({ color: 0x17181b, roughness: .55, metalness: .3 });
        var box = new T.Mesh(new RoundedBox(W, H, D, 4, .05), [dark, dark, dark, dark, paint, dark]); box.position.set(0, H / 2, -D / 2); rig.add(box);
        var F = PH.v4090, g = new T.Group(); g.position.set(.86, H / 2 + .87, 0); rig.add(g);
        var lab = new T.Mesh(frontUV(new RoundedBox(F.pw, F.ph, .02, 2, .02), F, 0, 0), [paint, paint, paint, paint, skin(F, { color: 0x8c8c8c, roughness: .6, metalness: .05 }), paint]);
        lab.position.z = .01; g.add(lab);
        leds(F, g, [[950, 465], [950, 540]], 13, .02);
        [[-W / 2 + .08, .05 + H / 2], [W / 2 - .1, -.1 + H / 2]].forEach(function (d) { var m = new T.Mesh(new T.CylinderGeometry(.025, .025, .02, 16), std({ color: 0xdcdfe3, roughness: .3, metalness: .8 })); m.rotation.x = Math.PI / 2; m.position.set(d[0], d[1], .01); rig.add(m); });
        return lift(finish(scene, rig, true, .35), 1.6);
    }
    /* ── VELOX 4600 3D Touch Mimic (21.5" wide-format touch screen, UL 864; velox.ae photos): the dark bezel, thicker at the
       bottom, the screen showing the mimic's own zone view (velox.ae mimic-pics-02, straightened), the small sensor below ── */
    function modelV4600() {
        var scene = stage(true), rig = new T.Group(); scene.add(rig);
        var F = PH.v4600, bezel = std({ color: 0x2b2725, roughness: .55, metalness: .25 }), D = .22, L = .08, T0 = .08, B = .16;
        var W = F.pw + 2 * L, H = F.ph + T0 + B, y0 = H / 2 + .02;
        var body = new T.Mesh(new RoundedBox(W, H, D, 4, .03), bezel); body.position.set(0, y0, -D / 2); rig.add(body);
        var glass = phys({ map: F.tex, color: 0x8a8a8a, emissive: 0xffffff, emissiveMap: F.tex, emissiveIntensity: .5, roughness: .08, metalness: .1, clearcoat: 1, clearcoatRoughness: .03 });
        var scr = new T.Mesh(new T.PlaneGeometry(F.pw, F.ph), glass); scr.position.set(0, y0 + (B - T0) / 2, .002); rig.add(scr);
        var dot = new T.Mesh(new T.SphereGeometry(.018, 16, 8), std({ color: 0xbfc3c8, roughness: .3, metalness: .8 })); dot.position.set(0, y0 - H / 2 + .02, .005); rig.add(dot);
        return lift(finish(scene, rig, true, .35), 1.15);
    }
    /* ── VELOX 40950 intelligent addressable duct detector (180 × 183 × 235 mm; its datasheet and the velox.ae photo): the
       round grey ABS housing with its clear front lid and hinge tab, the detector inside behind two clear baffles, the
       black airflow indicator, the flared mount with its fixing ears, and the aluminium sampling tube into the duct ── */
    function modelDuct() {
        var scene = stage(true), rig = new T.Group(), g = new T.Group(); scene.add(rig); rig.add(g);
        var abs = std({ color: 0x84888d, roughness: .45, metalness: .05 }), clear = phys({ color: 0xffffff, roughness: .05, metalness: 0, transparent: true, opacity: .12, clearcoat: 1, clearcoatRoughness: .03, depthWrite: false });
        var alu = std({ color: 0xc4c8cc, roughness: .3, metalness: .85 }), black = std({ color: 0x15161a, roughness: .4 });
        var h = new T.Group(); h.position.y = 145 * MM; g.add(h);
        h.add(latheZ([[0, -75], [40, -70], [62, -58], [78, -38], [88, -12], [90, 10], [90, 32], [87, 38], [76, 38], [74, 34], [74, -20], [0, -20]], abs, 96));
        h.add(latheZ([[0, -20], [50, -20], [52, -5], [48, 8], [30, 16], [0, 18]], std({ color: 0xc9ccd0, roughness: .5 }), 64));          // the detector, facing the lid
        var lid = new T.Mesh(new T.CircleGeometry(76 * MM, 96), clear); lid.position.z = 39 * MM; h.add(lid);
        [-52, 52].forEach(function (y) { var b = new T.Mesh(new T.BoxGeometry(128 * MM, 2 * MM, 52 * MM), clear); b.position.set(0, y * MM, 12 * MM); h.add(b); });
        var tab = new T.Mesh(new RoundedBox(30 * MM, 14 * MM, 12 * MM, 2, 2 * MM), abs); tab.position.set(0, 92 * MM, 33 * MM); h.add(tab);
        var lever = new T.Mesh(new T.CylinderGeometry(2.2 * MM, 2.2 * MM, 36 * MM, 12), black); lever.rotation.z = Math.PI / 2; lever.position.set(22 * MM, -32 * MM, 21 * MM); h.add(lever);
        var knob = new T.Mesh(new T.SphereGeometry(5 * MM, 16, 10), black); knob.position.set(40 * MM, -32 * MM, 21 * MM); h.add(knob);
        // the flared mount: wide fixing ears at the duct, narrowing up to the housing
        var sh = new T.Shape(); [[-90, 0], [90, 0], [90, 7], [68, 18], [44, 62], [-44, 62], [-68, 18], [-90, 7]].forEach(function (q, i) { i ? sh.lineTo(q[0] * MM, q[1] * MM) : sh.moveTo(q[0] * MM, q[1] * MM); });
        var mount = new T.Mesh(new T.ExtrudeGeometry(sh, { depth: 100 * MM, bevelEnabled: true, bevelThickness: 2 * MM, bevelSize: 2 * MM, bevelSegments: 2 }), abs); mount.position.z = -70 * MM; g.add(mount);
        [-78, 78].forEach(function (x) { var s2 = new T.Mesh(new T.CylinderGeometry(3 * MM, 3 * MM, 2 * MM, 12), black); s2.position.set(x * MM, 8 * MM, 15 * MM); g.add(s2); });
        var tube = new T.Mesh(new T.CylinderGeometry(12 * MM, 12 * MM, 100 * MM, 32), alu); tube.position.set(0, -50 * MM, -20 * MM); g.add(tube);
        g.position.y = 100 * MM; g.rotation.y = .3;   // turned as photographed, the sphere's side in view
        return lift(finish(scene, rig, true, .2), 1.5);
    }
    /* ── VELOX 40960 intelligent beam detector, as its velox.ae photo shows it (no size in the KB, so the parts follow the
       photo): the head with its two lenses (transmitter and receiver), the controller with its display, and the prism
       reflector ── */
    function modelBeam() {
        var scene = stage(true), rig = new T.Group(); scene.add(rig);
        var abs = phys({ color: 0xd9dbdc, roughness: .38, clearcoat: .3, clearcoatRoughness: .3 }), dark = phys({ color: 0x0b0c0f, roughness: .12, clearcoat: 1, clearcoatRoughness: .04 });
        var steel = std({ color: 0x8e9297, roughness: .3, metalness: .8 });
        var screws = function (g, w, h, z) { [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (c) { var m = new T.Mesh(new T.CylinderGeometry(.03, .03, .02, 16), steel); m.rotation.x = Math.PI / 2; m.position.set(c[0] * (w / 2 - .07), c[1] * (h / 2 - .07), z); g.add(m); }); };
        var head = new T.Group(); head.position.set(-.25, .7, -.45); rig.add(head);
        head.add(new T.Mesh(new RoundedBox(1.25, 1.4, 1.05, 3, .07), abs)); screws(head, 1.25, 1.4, .53);
        [-.27, .27].forEach(function (x) {
            var rim = new T.Mesh(new T.CylinderGeometry(.24, .24, .03, 48), std({ color: 0x9a9ea3, roughness: .35, metalness: .6 })); rim.rotation.x = Math.PI / 2; rim.position.set(x, .05, .535); head.add(rim);
            var lens = new T.Mesh(new T.CylinderGeometry(.215, .215, .03, 48), dark); lens.rotation.x = Math.PI / 2; lens.position.set(x, .05, .55); head.add(lens);
        });
        var ctl = new T.Group(); ctl.position.set(.95, .5, .45); rig.add(ctl);
        ctl.add(new T.Mesh(new RoundedBox(.8, 1.0, .55, 3, .05), abs)); screws(ctl, .8, 1.0, .28);
        var lcd = new T.Mesh(new RoundedBox(.46, .13, .02, 2, .01), std({ color: 0x46564f, roughness: .3, emissive: 0x1d2a24, emissiveIntensity: .6 })); lcd.position.set(0, .2, .28); ctl.add(lcd);
        // the prism reflector: a fine square grid in a thin frame, tilted up
        var grid = canvasTex(256, function (c, n) { c.fillStyle = '#b9bdc2'; c.fillRect(0, 0, n, n); c.strokeStyle = '#7d8288'; c.lineWidth = 2; for (var i = 0; i <= n; i += 16) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i, n); c.stroke(); c.beginPath(); c.moveTo(0, i); c.lineTo(n, i); c.stroke(); } }, true);
        grid.wrapS = grid.wrapT = T.RepeatWrapping; grid.repeat.set(2, 1.6);
        var ref = new T.Group(); ref.position.set(-.75, .05, .75); ref.rotation.x = -1.05; rig.add(ref);
        ref.add(new T.Mesh(new RoundedBox(1.0, .8, .04, 2, .01), std({ color: 0xa8acb1, roughness: .35, metalness: .6 })));
        var face2 = new T.Mesh(new T.PlaneGeometry(.94, .74), std({ map: grid, roughness: .25, metalness: .7 })); face2.position.z = .021; ref.add(face2);
        return lift(finish(scene, rig, true, .35), 1.15);
    }
    /* ── VELOX 30000 / 41000 wall sounders, sounder-beacons and beacons (their datasheets' drawings: the Ø 93.6 mm deep base,
       115.5, 134 and 103 mm from the wall); the external-powered 30000 and loop-powered 41000 share the housing ── */
    var vRed = phys({ color: 0xa8141b, roughness: .45, clearcoat: .35, clearcoatRoughness: .35 }), vWhite = phys({ color: 0xeef0f2, roughness: .4, clearcoat: .3, clearcoatRoughness: .3 });
    var vLens = phys({ color: 0x8e0b12, roughness: .12, metalness: 0, clearcoat: 1, clearcoatRoughness: .04, transparent: true, opacity: .88 });
    var vClear = phys({ color: 0xffffff, roughness: .05, clearcoat: 1, transparent: true, opacity: .35, depthWrite: false });
    var vStrobe = std({ color: 0xffffff, emissive: 0xfff4e6, emissiveIntensity: .45, roughness: .3 });
    // the deep base and body: the base's two seams at 30 and 38 mm, the shoulder rounding to a Ø 78 mm top at `top`
    function vBody(top, mat) {
        return latheZ([[0, 0], [46.8, 0], [46.8, 29.6], [46.2, 30], [46.8, 30.4], [46.8, 37.6], [46.2, 38], [46.8, 38.4], [46.8, top - 22], [45.5, top - 12], [42.5, top - 5], [39.5, top - 1], [38, top], [0, top]], mat, 96);
    }
    // the clip on the base's rim, as on every photo
    function vClip(g, mat) { var c = new T.Mesh(new RoundedBox(10 * MM, 4 * MM, 16 * MM, 2, 1 * MM), mat); c.position.set(0, 47.5 * MM, 46 * MM); g.add(c); }
    // the ribbed lens (Ø 62–64 mm) from z0, its clear dome and the white strobe inside
    function vLensOn(g, z0, r, h) {
        var pts = [[0, z0], [r, z0]]; for (var i = 0; i < 5; i++) { var z = z0 + 2 + i * (h - 6) / 5; pts.push([r, z], [r - 1.2, z + 1], [r, z + 2]); }
        pts.push([r - 1.5, z0 + h - 1], [r - 4, z0 + h], [0, z0 + h]);
        g.add(latheZ(pts, vLens, 72));
        var st = new T.Mesh(new T.CylinderGeometry(7 * MM, 7 * MM, 8 * MM, 24), vStrobe); st.rotation.x = Math.PI / 2; st.position.z = (z0 + h + 2) * MM; g.add(st);
        g.add(latheZ([[0, z0 + h], [13, z0 + h], [12.5, z0 + h + 5], [9, z0 + h + 9.5], [0, z0 + h + 11]], vClear, 48));
    }
    function wallUnit(scene, rig, x, build) { var g = new T.Group(); g.position.set(x, 46.8 * MM, 0); rig.add(g); build(g); return g; }
    function modelSnd3() {   // 30300 / 41300 wall sounder: the horn and its pod (115.5 mm)
        var scene = stage(true), rig = new T.Group(); scene.add(rig);
        wallUnit(scene, rig, 0, function (g) {
            g.add(latheZ([[0, 0], [46.8, 0], [46.8, 29.6], [46.2, 30], [46.8, 30.4], [46.8, 37.6], [46.2, 38], [46.8, 38.4], [46.8, 85], [45.5, 95], [42.5, 102], [39.5, 106], [38, 107], [36.5, 105.5]], vRed, 96));
            // the horn's throat in shadow, the pod standing out of it
            g.add(latheZ([[36.5, 105.5], [24, 82], [19.5, 74], [17.5, 74]], phys({ color: 0x5e0a0e, roughness: .55, clearcoat: .2 }), 96));
            g.add(latheZ([[17.5, 74], [17.5, 108], [16, 113], [11, 115.5], [0, 115.5]], vRed, 64));
            vClip(g, vRed); g.rotation.y = -.9;
        });
        return lift(finish(scene, rig, true, .2), 1.35);
    }
    function modelSbcn3() {   // 30320 / 41320 sounder-beacon: the body with the ribbed red lens and strobe (134 mm)
        var scene = stage(true), rig = new T.Group(); scene.add(rig);
        wallUnit(scene, rig, 0, function (g) { g.add(vBody(107, vRed)); vLensOn(g, 107, 32, 16); vClip(g, vRed); g.rotation.y = -.9; });
        return lift(finish(scene, rig, true, .2), 1.35);
    }
    function modelBcn3() {   // 30340 / 41340 beacons: the red wall beacon and the white ceiling one, as photographed together (103 mm)
        var scene = stage(true), rig = new T.Group(); scene.add(rig);
        wallUnit(scene, rig, -.62, function (g) { g.add(vBody(77, vWhite)); vLensOn(g, 77, 31.3, 18); vClip(g, vWhite); g.rotation.y = -.75; });
        wallUnit(scene, rig, .62, function (g) { g.add(vBody(77, vRed)); vLensOn(g, 77, 31.3, 18); vClip(g, vRed); g.rotation.y = -.75; });
        return lift(finish(scene, rig, true, .2), 1.3);
    }
    /* ── VELOX 40340 403xx flasher (its datasheet's photo; no size given): the red dome with the frosted lens at its
       centre in a slotted ring ── */
    function modelFlash340() {
        var scene = stage(true), rig = new T.Group(); scene.add(rig);
        wallUnit(scene, rig, 0, function (g) {
            g.position.y = 50 * MM;
            g.add(latheZ([[0, 0], [50, 0], [50, 7], [49, 16], [45.5, 27], [39, 36], [30, 42.5], [19, 46], [14, 46.5], [13, 44], [0, 44]], vRed, 96));
            g.add(latheZ([[0, 44], [11, 44], [11, 46.5], [9, 49], [0, 50]], phys({ color: 0xf4f1ec, roughness: .35, clearcoat: .6, transmission: 0, emissive: 0xfff2e0, emissiveIntensity: .25 }), 48));
            var rg = new T.Mesh(new T.TorusGeometry(15.5 * MM, 1.6 * MM, 10, 64), vRed); rg.position.z = 46 * MM; g.add(rg);   // the slotted ring round the lens
            g.rotation.y = -.6;
        });
        return lift(finish(scene, rig, true, .2), 1.3);
    }
    /* ── VELOX 40800 addressable manual call point (H87 × W87 × D35 mm, red RAL 3001; its datasheet): the front from the
       datasheet's cover photo (the fire-house mark, the white window with the push point and the LED) ── */
    function modelMcp() {
        var scene = stage(true), rig = new T.Group(); scene.add(rig);
        var F = PH.mcp, red = phys({ color: 0xc61d22, roughness: .4, clearcoat: .35, clearcoatRoughness: .3 });
        var m = new T.Mesh(frontUV(new RoundedBox(F.pw, F.ph, .35, 3, .03), F, 0, 0), [red, red, red, red, skin(F, { roughness: .4, clearcoat: .35 }), red]);
        m.position.set(0, F.ph / 2, 0); m.rotation.y = -.3; rig.add(m);
        return lift(finish(scene, rig, true, .2), 1.45);
    }
    /* ── VELOX 40200 low-profile loop-powered sounder base (Ø 111 × 31.5 mm; KB): the white base, its sound slots round
       the skirt, the detector's mounting ring and the terminal block ── */
    function modelSbase() {
        var scene = stage(true), rig = new T.Group(), g = new T.Group(); scene.add(rig); rig.add(g);
        g.add(lathe([[0, 0], [55.5, 0], [55.5, 21], [54.2, 27.5], [51, 31.5], [40, 31.5], [39, 29], [0, 29]], 128, vWhite));
        var slot = std({ color: 0x5a5e63, roughness: .6 });
        for (var i = 0; i < 28; i++) { var a = i / 28 * Math.PI * 2, s2 = new T.Mesh(new T.BoxGeometry(4 * MM, 10 * MM, 1.5 * MM), slot); s2.position.set(Math.sin(a) * 55.6 * MM, 9 * MM, Math.cos(a) * 55.6 * MM); s2.rotation.y = a; g.add(s2); }
        var ring = new T.Mesh(new T.TorusGeometry(36 * MM, 1.2 * MM, 8, 96), vWhite); ring.rotation.x = Math.PI / 2; ring.position.y = 30 * MM; g.add(ring);
        var tb = new T.Mesh(new RoundedBox(22 * MM, 7 * MM, 10 * MM, 2, 1 * MM), std({ color: 0xd7dadd, roughness: .5 })); tb.position.y = 32 * MM; g.add(tb);
        [-7, 0, 7].forEach(function (x) { var c = new T.Mesh(new T.BoxGeometry(4 * MM, 2 * MM, 6 * MM), std({ color: 0xc9ccd0, roughness: .3, metalness: .85 })); c.position.set(x * MM, 36 * MM, 0); g.add(c); });
        g.rotation.x = .25;
        return lift(finish(scene, rig, true, .2), 1.3);
    }
    /* ── VELOX 3330 remote indicator (75 × 75 × 30 mm; its datasheet): the white dome and the red LED at its centre ── */
    function modelRind() {
        var scene = stage(true), rig = new T.Group(); scene.add(rig);
        wallUnit(scene, rig, 0, function (g) {
            g.position.y = 37.5 * MM;
            g.add(latheZ([[0, 0], [37.5, 0], [37.5, 5], [35.5, 13], [29, 22], [19, 27.5], [8, 29.6], [0, 30]], vWhite, 96));
            var led = new T.Mesh(new T.SphereGeometry(5 * MM, 24, 12), phys({ color: 0xff2a2a, emissive: 0xff1a1a, emissiveIntensity: .9, roughness: .1, clearcoat: 1 })); led.scale.z = .6; led.position.z = 29.5 * MM; g.add(led);
            g.rotation.y = -.15;
        });
        return lift(finish(scene, rig, true, .2), 1.3);
    }
    /* ── VELOX 403xx loop-powered sounder beacon (126 × 126 × 90 mm, red; its datasheet's views and dimensions): the
       rounded-square body, the deep flared front, the frosted strobe lens, the green status LED ── */
    function modelSounder() {
        var scene = stage(true), rig = new T.Group(); scene.add(rig);
        var red = phys({ color: 0xb8141c, roughness: .42, clearcoat: .45, clearcoatRoughness: .3 }), deep = phys({ color: 0x7e0d12, roughness: .5, clearcoat: .2 });
        var g = new T.Group(); g.position.y = .63; rig.add(g);
        var back = new T.Mesh(new RoundedBox(1.22, 1.22, .45, 5, .16), red); back.position.z = -.62; g.add(back);
        var rr = function (w, r) { var s = new T.Shape(), h = w / 2; s.moveTo(-h + r, -h); s.lineTo(h - r, -h); s.quadraticCurveTo(h, -h, h, -h + r); s.lineTo(h, h - r); s.quadraticCurveTo(h, h, h - r, h); s.lineTo(-h + r, h); s.quadraticCurveTo(-h, h, -h, h - r); s.lineTo(-h, -h + r); s.quadraticCurveTo(-h, -h, -h + r, -h); return s; };
        var ring = rr(1.26, .24); ring.holes.push(rr(.98, .16));
        var shroud = new T.Mesh(new T.ExtrudeGeometry(ring, { depth: .42, bevelEnabled: true, bevelThickness: .02, bevelSize: .02, bevelSegments: 3, curveSegments: 16 }), red);
        shroud.position.z = -.44; g.add(shroud);
        var cav = new T.Mesh(new RoundedBox(1.0, 1.0, .3, 4, .14), deep); cav.position.z = -.45; g.add(cav);
        var lens = new T.Mesh(new T.SphereGeometry(.15, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2), phys({ color: 0xf3c9c5, roughness: .15, clearcoat: 1, clearcoatRoughness: .05, emissive: 0xff7d70, emissiveIntensity: .25 }));
        lens.scale.z = .6; lens.position.z = -.3; g.add(lens);
        var led = new T.Mesh(new T.SphereGeometry(.035, 16, 10), std({ color: 0x9dff9d, emissive: 0x39d353, emissiveIntensity: 1.2 })); led.position.set(0, .51, -.02); g.add(led);
        return lift(finish(scene, rig, true, .55), 1.5);   // clear of the figure chips
    }
    /* ── VELOX VCS500EN EN 54-24 ceiling speaker (Ø 181.5 × 91.5 mm, metal, RAL 9016): the white flange and perforated
       grille, the back can with its two cable glands ── */
    function modelVcs500() {
        var scene = stage(true), rig = new T.Group(), s = new T.Group(); scene.add(rig); rig.add(s);
        s.add(lathe([[82, 9], [86, 10.5], [89.5, 8.5], [90.75, 4.5], [89.5, .5], [74, 0], [74, -80], [69, -88], [0, -88]], 160, plasticW));
        s.add(grilleDisc(82, 8.9, 0x9ba0a6));
        [-.5, .5].forEach(function (a) {
            var gl = new T.Mesh(new T.CylinderGeometry(9 * MM, 10 * MM, 14 * MM, 24), blackPlastic);
            gl.rotation.z = Math.PI / 2; gl.position.set(Math.cos(a) * 76 * MM, -62 * MM, Math.sin(a) * 76 * MM); gl.rotation.y = -a; s.add(gl);
        });
        s.rotation.x = 1.2; s.position.z = 45 * MM;
        return finish(scene, rig, true, -.95, 1.3);
    }
    /* ══ VELOX fire telephone system (item 38): each unit to its datasheet's size, its front from the datasheet's cover
       photo (600 dpi, straightened and baked); 1 unit = 100 mm ══ */
    function ftBox(g, F, d, side, r, look) {
        var m = new T.Mesh(frontUV(new RoundedBox(F.pw, F.ph, d, 3, r || .03), F, 0, 0), [side, side, side, side, skin(F, look || { roughness: .45, metalness: .25 }), side]);
        m.position.set(0, F.ph / 2, -d / 2); g.add(m); return m;
    }
    var ftBlack = std({ color: 0x15161a, roughness: .45, metalness: .35 }), ftGrey = std({ color: 0x55585e, roughness: .4, metalness: .55 });
    // VCM network master handset (300 × 300 mm front on a 65 mm backbox): the black front, the red handset standing off it, its coiled cord
    function modelVcm() {
        var scene = stage(true), rig = new T.Group(), g = new T.Group(); scene.add(rig); rig.add(g);
        var F = PH.vcm; g.position.y = .35;
        ftBox(g, F, .25, ftBlack, .02);
        var bb = new T.Mesh(new RoundedBox(2.8, 2.8, .65, 2, .02), ftBlack); bb.position.set(0, F.ph / 2, -.25 - .325); g.add(bb);
        var h = new T.Group(); h.position.y = F.ph / 2; g.add(h);
        slab(F, h, rect(F, 412, 620, 828, 1848, 90), .42, micRed, GLOSS, 0, .05);
        var P = function (x, y, z) { var q = F.at(x, y); return [q[0], q[1] + F.ph / 2, z]; };
        g.add(coil([P(640, 1850, .2), P(600, 2050, .35), P(900, 2140, .4), P(1250, 2060, .3), P(1500, 1990, .05)], .06, 22, .012));
        g.rotation.y = -.25;
        return lift(finish(scene, rig, true, .2), 1.35);
    }
    // VCSHF Type B hands-free outstation (135 × 135 × 45 mm, red powder-coated Zintec): its printed front (Refuge Intercom, CALL / Cancel)
    function modelVcshf() {
        var scene = stage(true), rig = new T.Group(), g = new T.Group(); scene.add(rig); rig.add(g);
        var red = phys({ color: 0xd3121c, roughness: .4, clearcoat: .35 });
        ftBox(g, PH.vcshf, .45, std({ color: 0x6d7076, roughness: .4, metalness: .5 }), .1, { roughness: .4, clearcoat: .35 });
        g.rotation.y = -.35;
        return lift(finish(scene, rig, true, .2), 1.5);
    }
    // VCX8 8-line exchange (296 × 210 × 82 mm): the black case and its front label (VELOX, status and line LEDs)
    function modelVcx8() {
        var scene = stage(true), rig = new T.Group(), g = new T.Group(); scene.add(rig); rig.add(g);
        ftBox(g, PH.vcx8, .82, ftBlack, .03);
        g.rotation.y = -.35;
        return lift(finish(scene, rig, true, .2), 1.65);
    }
    // VoCALL Compact, as photographed together: the VCCS10 slave (221 × 330 × 102 mm) and the VCCM9 master (350 × 330 mm
    // front, 78 mm backbox) with its red panel, display and keys
    function modelVccm9() {
        var scene = stage(true), rig = new T.Group(); scene.add(rig);
        var sl = new T.Group(); sl.position.set(-2.2, 0, 0); rig.add(sl); ftBox(sl, PH.vccs10, 1.02, ftGrey, .03);
        var ms = new T.Group(); ms.position.set(.85, 0, 0); rig.add(ms); ftBox(ms, PH.vccm9, .25, ftGrey, .02);
        var bb = new T.Mesh(new RoundedBox(3.0, 3.3, .78, 2, .02), ftGrey); bb.position.set(0, 1.65, -.25 - .39); ms.add(bb);
        rig.rotation.y = -.3;
        return lift(finish(scene, rig, true, .2), 1.35);
    }
    // VCRHS roaming handset (red ABS) on its coiled cord and ¼" jack, beside the VCRJP jack plate (86 × 86 mm, brushed stainless
    // steel; its print from the datasheet's cover)
    function modelVcrhs() {
        var scene = stage(true), rig = new T.Group(); scene.add(rig);
        var red = phys({ color: 0xc4121c, roughness: .38, clearcoat: .45, clearcoatRoughness: .3 }), dark = std({ color: 0x3a0a0c, roughness: .6 });
        // standing diagonally, its earpiece toward the viewer, as photographed
        var hs = new T.Group(); hs.position.set(-.35, 1.12, 0); hs.rotation.order = 'ZYX'; hs.rotation.set(-Math.PI / 2, -.35, .6); rig.add(hs);
        var handle = new T.Mesh(new T.CapsuleGeometry(.21, 1.15, 8, 24), red); handle.rotation.z = Math.PI / 2; handle.position.y = .14; handle.scale.z = .8; hs.add(handle);
        [-1, 1].forEach(function (sd) {
            var cup = new T.Mesh(new T.CylinderGeometry(.36, .3, .3, 48), red); cup.position.set(sd * .82, -.02, 0); hs.add(cup);
            var holes = new T.Group(); holes.position.set(sd * .82, -.155, 0); hs.add(holes);
            for (var i = 0; i < 19; i++) { var a = i < 1 ? 0 : (i < 7 ? (i - 1) / 6 : (i - 7) / 12) * Math.PI * 2, rr = i < 1 ? 0 : (i < 7 ? .09 : .18), d = new T.Mesh(new T.CircleGeometry(.022, 10), dark); d.rotation.x = Math.PI / 2; d.position.set(Math.cos(a) * rr, 0, Math.sin(a) * rr); holes.add(d); }
        });
        var plug = new T.Group(); plug.position.set(.35, .06, .75); plug.rotation.y = -.9; rig.add(plug);
        plug.add(rod([0, 0, 0], [.55, 0, 0], .07, std({ color: 0x15161a, roughness: .5 })));
        plug.add(rod([.55, 0, 0], [.95, 0, 0], .06, std({ color: 0xcfd3d7, roughness: .2, metalness: .95 })));
        plug.add(rod([.95, 0, 0], [1.35, 0, 0], .025, std({ color: 0xdfe2e5, roughness: .15, metalness: .95 })));
        var cord = coil([[-1.0, .55, .05], [-.85, .18, .45], [-.2, .12, .85], [.35, .06, .75]], .07, 18, .018); cord.material = red; rig.add(cord);   // the red coiled cord
        var F = PH.vcrjp, plate = new T.Group(); plate.position.set(1.15, .3, -.3); plate.rotation.y = -.35; rig.add(plate);
        ftBox(plate, F, .03, std({ color: 0xbfc3c7, roughness: .3, metalness: .85 }), .01, { roughness: .3, metalness: .6 });
        var jk = new T.Mesh(new T.CylinderGeometry(.09, .1, .1, 32), std({ color: 0x111214, roughness: .5 })); jk.rotation.x = Math.PI / 2; var q = F.at(1830, 1070); jk.position.set(q[0], q[1] + F.ph / 2, .05); plate.add(jk);
        return lift(finish(scene, rig, true, .2), 1.3);
    }

    /* ══ VELOX modules, interfaces & tools (item 39): each to its datasheet's size where one is given, its print, board or
       front from the datasheet's cover (600 dpi) or the velox.ae photo; 1 unit = 100 mm ══ */
    var tGreen = std({ color: 0x3fa35f, roughness: .5 });
    // 40010-M mini module (75 × 52 × 28 mm): the white case lying flat, its printed top, the green terminal strip, the fixing tabs
    function modelVmini() {
        var scene = stage(true), rig = new T.Group(), g = new T.Group(); scene.add(rig); rig.add(g);
        var F = PH.vmini, W = .75, D = .52, H = .28;
        var box = new T.Mesh(new RoundedBox(W, H, D, 3, .02), plasticW); box.position.y = H / 2; g.add(box);
        var top = new T.Mesh(new T.PlaneGeometry(W - .02, D - .02), std({ map: F.tex, roughness: .4 })); top.rotation.x = -Math.PI / 2; top.position.y = H + .001; g.add(top);
        var ts = new T.Mesh(new RoundedBox(.62, .1, .09, 2, .01), tGreen); ts.position.set(0, .07, D / 2 + .03); g.add(ts);
        [-1, 1].forEach(function (sd) { var tb = new T.Mesh(new RoundedBox(.1, .02, .12, 2, .008), plasticW); tb.position.set(sd * (W / 2 + .045), .02, -.1 * sd); g.add(tb); });
        g.rotation.order = 'YXZ'; g.rotation.set(1.0, -.3, 0); g.position.y = .35;   // tipped toward the viewer, the printed top in view, as photographed
        return lift(finish(scene, rig, true, .2), 1.3);
    }
    // 40404 / 40422 / 40602 multi-channel modules (210 × 170 × 65 mm, IP65): the open white box and its board with the blue terminals
    function modelVmulti() {
        var scene = stage(true), rig = new T.Group(), g = new T.Group(); scene.add(rig); rig.add(g);
        var wh = std({ color: 0xe9ebee, roughness: .45 }), W = 2.1, D = 1.7, H = .65, t = .04;
        var base = new T.Mesh(new RoundedBox(W, t, D, 2, .01), wh); base.position.y = t / 2; g.add(base);
        [[0, D / 2 - t / 2, W, t], [0, -D / 2 + t / 2, W, t], [W / 2 - t / 2, 0, t, D], [-W / 2 + t / 2, 0, t, D]].forEach(function (w) { var m = new T.Mesh(new RoundedBox(w[2], H, w[3], 2, .012), wh); m.position.set(w[0], H / 2, w[1]); g.add(m); });
        var F = PH.vmulti, pcb = new T.Mesh(new T.PlaneGeometry(F.pw, F.ph), std({ map: F.tex, roughness: .5 })); pcb.rotation.x = -Math.PI / 2; pcb.position.y = .12; g.add(pcb);
        var under = new T.Mesh(new T.BoxGeometry(F.pw, .016, F.ph), std({ color: 0x2e7d3a, roughness: .5 })); under.position.y = .11; g.add(under);
        g.rotation.order = 'YXZ'; g.rotation.set(.85, -.3, 0); g.position.y = .75;   // tipped toward the viewer, the board in view
        return lift(finish(scene, rig, true, .2), 1.3);
    }
    // the 4120 / 4121 BMS and 4124 / 4125 IP enclosures (218 × 300 × 45 mm, the KB's for the 4120), each with its board in front
    function vEnclosure(lid, pcb) {
        var scene = stage(true), rig = new T.Group(); scene.add(rig);
        var e = new T.Group(); e.position.z = -.4; rig.add(e);
        var box = new T.Mesh(frontUV(new RoundedBox(lid.pw, lid.ph, .45, 2, .02), lid, 0, 0), [ftBlack, ftBlack, ftBlack, ftBlack, skin(lid, { roughness: .55, metalness: .3 }), ftBlack]);
        box.position.set(0, lid.ph / 2, -.225); e.add(box);
        var b = new T.Group(); b.position.set(.1, .03, .55); b.rotation.order = 'YXZ'; b.rotation.set(1.15, -.08, 0); rig.add(b);   // the board leaning up in front
        var board = new T.Mesh(new T.BoxGeometry(pcb.pw, .016, pcb.ph), [ftBlack, ftBlack, std({ map: pcb.tex, roughness: .5 }), ftBlack, ftBlack, ftBlack]); board.position.set(0, .008, -pcb.ph / 2); b.add(board);
        return lift(finish(scene, rig, true, .25), 1.3);
    }
    function modelVbms() { return vEnclosure(PH.vbmsLid, PH.vbmsPcb); }
    function modelVipgw() { return vEnclosure(PH.vipgwLid, PH.vipgwPcb); }
    // 40700 handheld programmer (its datasheet's photo; no size given): the white body with its round head, the grey key panel, the two test sockets
    function modelVhhp() {
        var scene = stage(true), rig = new T.Group(), g = new T.Group(); scene.add(rig); rig.add(g);
        var sh = new T.Shape(); sh.moveTo(-.44, 0); sh.lineTo(.44, 0); sh.lineTo(.44, 1.2); sh.absarc(0, 1.55, .56, -.67, Math.PI + .67, false); sh.lineTo(-.44, 1.2); sh.lineTo(-.44, 0);
        var body = new T.Mesh(new T.ExtrudeGeometry(sh, { depth: .26, bevelEnabled: true, bevelThickness: .05, bevelSize: .05, bevelSegments: 4, curveSegments: 48 }), plasticW); body.position.z = -.18; g.add(body);
        var F = PH.vhhp, pan = new T.Group(); pan.position.set(0, .9, .13); g.add(pan);
        pan.add(new T.Mesh(frontUV(new RoundedBox(F.pw, F.ph, .02, 2, .03), F, 0, 0), [plasticW, plasticW, plasticW, plasticW, skin(F, { roughness: .45 }), plasticW]));
        [[.06, 0x15161a], [-.12, 0xb3141b]].forEach(function (j) { var c = new T.Mesh(new T.CylinderGeometry(.045, .045, .12, 24), std({ color: j[1], roughness: .4 })); c.rotation.z = Math.PI / 2; c.position.set(.5, 1.3 + j[0], 0); g.add(c); });
        g.position.y = .05; g.rotation.y = -.25;
        return lift(finish(scene, rig, true, .2), 1.75);
    }
    // 40710 loop driver and analyzer (its velox.ae photo; no size given): the black hood, the brushed front with its green terminals raised
    function modelVldr() {
        var scene = stage(true), rig = new T.Group(), g = new T.Group(); scene.add(rig); rig.add(g);
        var F = PH.vldr, D = 2.0;
        g.add(new T.Mesh(frontUV(new RoundedBox(F.pw, F.ph, D, 3, .06), F, 0, 0), [ftBlack, ftBlack, ftBlack, ftBlack, skin(F, { roughness: .35, metalness: .5 }), ftBlack]));
        var h = new T.Group(); h.position.z = D / 2; g.add(h);
        key(F, h, 243, 327, 305, 415, .1, .01, tGreen); key(F, h, 553, 296, 605, 350, .1, .01, tGreen);
        g.position.set(0, F.ph / 2, 0); g.rotation.y = -.45;
        return lift(finish(scene, rig, true, .2), 1.3);
    }
    // IFU100 shop interface (its velox.ae photo; IP30 steel; no size given): the black cabinet open, the door swung out, its fitted interior
    function modelVifu() {
        var scene = stage(true), rig = new T.Group(), g = new T.Group(); scene.add(rig); rig.add(g);
        var F = PH.vifu, W = F.pw, H = F.ph, D = .8, t = .04;
        var back = new T.Mesh(new T.PlaneGeometry(W, H), std({ map: F.tex, roughness: .5, metalness: .2 })); back.position.set(0, H / 2, -D + t); g.add(back);
        var bk = new T.Mesh(new T.BoxGeometry(W, H, t), ftBlack); bk.position.set(0, H / 2, -D + t / 2); g.add(bk);
        [[0, H - t / 2, W, t, D], [0, t / 2, W, t, D], [W / 2 - t / 2, H / 2, t, H, D], [-W / 2 + t / 2, H / 2, t, H, D]].forEach(function (w) { var m = new T.Mesh(new T.BoxGeometry(w[2], w[3], w[4]), ftBlack); m.position.set(w[0], w[1], -D / 2); g.add(m); });
        var hinge = new T.Group(); hinge.position.set(-W / 2, 0, 0); hinge.rotation.y = -1.85; g.add(hinge);
        var door = new T.Mesh(new RoundedBox(W, H, .05, 2, .01), ftBlack); door.position.set(W / 2, H / 2, 0); hinge.add(door);
        var lock = new T.Mesh(new T.CylinderGeometry(.05, .05, .04, 20), std({ color: 0xc9ccd0, roughness: .3, metalness: .85 })); lock.rotation.x = Math.PI / 2; lock.position.set(W - .2, H / 2 + .25, .045); hinge.add(lock);
        g.rotation.y = -.45;   // turned so the open door stands aside and the interior shows
        return lift(finish(scene, rig, true, .2), 1.3);
    }

    /* ── VELOX wireless villa system (KB: 868 MHz mesh, 10-year battery, a 10 × 10 cm touch panel with Auto-Locate), as
       velox.ae photographs the range: the smoke detector (its face from the 2160 px photo: sound slots, VELOX, LED,
       TEST/SILENCE) with its ring of smoke vents, beside the villa panel (Civil Defence mark, Fire · CO · Fault, TEST and
       LOCATE); no size is given for the detector, so it follows the photo (about 0.9 of the panel's width) ── */
    function modelVwls() {
        var scene = stage(true), rig = new T.Group(); scene.add(rig);
        var white = phys({ color: 0xf3f4f5, roughness: .38, clearcoat: .35, clearcoatRoughness: .3 });
        var d = new T.Group(); d.position.set(-.66, .5, .1); d.scale.setScalar(1.12); rig.add(d);   // about the panel's width, as photographed
        d.add(latheZ([[0, -28], [42, -28], [44, -24], [44, -8], [43, -6], [44, -4], [44, 0], [42, 2], [0, 2]].map(function (q) { return [q[0], q[1]]; }), white, 96));
        var slotM = std({ color: 0x8c9096, roughness: .6 });
        for (var i = 0; i < 36; i++) { var a = i / 36 * Math.PI * 2, sl = new T.Mesh(new T.BoxGeometry(2.4 * MM, 1.6 * MM, 9 * MM), slotM); sl.position.set(Math.cos(a) * 44.1 * MM, Math.sin(a) * 44.1 * MM, -16 * MM); sl.rotation.z = a; d.add(sl); }
        var F = PH.vsmoke, fm = std({ map: F.tex, color: 0xdce6ff, roughness: .4, emissive: 0xdce6ff, emissiveMap: F.tex, emissiveIntensity: .4 });   // the photo's warm light taken out, so the white reads as white
        var faceD = new T.Mesh(new T.CircleGeometry(42 * MM, 96), fm); faceD.position.z = 2.2 * MM; d.add(faceD);
        d.rotation.y = .2;
        var P = PH.vwlsPanel, pn = new T.Group(); pn.position.set(.5, 0, -.15); pn.rotation.y = -.3; rig.add(pn);
        var box = new T.Mesh(frontUV(new RoundedBox(P.pw, P.ph, .32, 4, .08), P, 0, 0), [white, white, white, white, skin(P, { roughness: .4, clearcoat: .3 }), white]);
        box.position.set(0, P.ph / 2, -.16); pn.add(box);
        return lift(finish(scene, rig, true, .2), 1.3);
    }

    /* ══ VELOX EN 54-24 speaker range (item 37): one product per kind, each to its KB size and velox.ae photo ══ */
    var vSteel = std({ color: 0xc3c8cf, roughness: .3, metalness: .85 }), vBlackSteel = std({ color: 0x1d1f23, roughness: .42, metalness: .5 });
    // a ceiling speaker in mm: the rim (outer radius R, t high), the grille (radius g), the back can (radius c, d deep),
    // two spring clamps; `more` adds the model's own parts; posed as the VCS500, the grille toward the viewer
    function vCeil(o, more) {
        var scene = stage(true), rig = new T.Group(), s = new T.Group(); scene.add(rig); rig.add(s);
        s.add(lathe([[o.g, o.t - .5], [o.R - 2.5, o.t], [o.R, o.t - 2.5], [o.R, 0], [o.c + 2, 0]], 160, o.rimMat || plasticW));
        s.add(grilleDisc(o.g, o.t - .6, o.gc));
        s.add(lathe([[o.c, 0], [o.c, -o.d + 8], [o.c - 8, -o.d], [0, -o.d]], 128, o.can));
        [-1, 1].forEach(function (sd) { var cl = new T.Mesh(new RoundedBox(5 * MM, 34 * MM, 22 * MM, 2, 1.5 * MM), o.clampMat || vSteel); cl.position.set(sd * (o.c + 5) * MM, -o.d * .32 * MM, 0); s.add(cl); });
        if (more) more(s);
        s.rotation.x = 2.05; s.position.y = o.d * .5 * MM;   // as photographed: the grille facing down toward the viewer, the can above
        return lift(finish(scene, rig, true, -.95, 1.3), o.k || 1.35);
    }
    // VCS650-FL-EN frameless (Ø 220 × 107 mm): the flat grille flush in a 3 mm rim, the white can, the blue WAGO 221 connector
    function modelVfl() {
        return vCeil({ R: 110, t: 3, g: 107, gc: 0xe4e6e9, c: 92, d: 104, can: plasticW, clampMat: plasticW }, function (s) {
            var w = new T.Mesh(new RoundedBox(20 * MM, 16 * MM, 14 * MM, 2, 2 * MM), std({ color: 0x2f62c8, roughness: .45 })); w.position.set(0, -60 * MM, 94 * MM); s.add(w);
        });
    }
    // VCS650-30-EN high-power 2-way (Ø 239.5 × 176.5 mm): the rim and grille, the deep white can with its stepped back cap
    function modelVhp() {
        return vCeil({ R: 119.75, t: 10, g: 104, gc: 0xdfe2e5, c: 100, d: 150, can: plasticW, k: 1.5 }, function (s) {
            s.add(lathe([[70, -150], [70, -170], [62, -176.5], [0, -176.5]], 96, plasticW));
        });
    }
    // VCS500-FD-EN metal fire dome (Ø 180 × 110 mm): the white rim and grille, the black steel dome and its cable gland
    function modelVfdm() {
        return vCeil({ R: 90, t: 9, g: 80, gc: 0xe2e4e7, c: 68, d: 110, can: vBlackSteel }, function (s) {
            var gl = new T.Mesh(new T.CylinderGeometry(8 * MM, 9 * MM, 14 * MM, 24), std({ color: 0x2b2d31, roughness: .5 })); gl.rotation.z = Math.PI / 2; gl.position.set(72 * MM, -70 * MM, 0); s.add(gl);
        });
    }
    // VCS500-2W-10-EN 2-way BGM (Ø 216.5 × 141 mm): the black rim, the white magnetic grille, the white can and its green terminal block
    function modelV2w() {
        var black = std({ color: 0x17181b, roughness: .5 });
        return vCeil({ R: 108.25, t: 9, g: 92, gc: 0xe9ebed, c: 92, d: 141, can: plasticW, rimMat: black, clampMat: black, k: 1.45 }, function (s) {
            var tb = new T.Mesh(new RoundedBox(34 * MM, 14 * MM, 16 * MM, 2, 2 * MM), std({ color: 0x2f9a52, roughness: .5 })); tb.position.set(0, -110 * MM, 92 * MM); s.add(tb);
        });
    }
    // VMS-30 monitor (260 × 160 × 152 mm, black UV-resistant ABS, IP65): the cabinet tapering to the back, the black mesh, the swivel bracket
    function modelVms() {
        var scene = stage(true), rig = new T.Group(), g = new T.Group(); scene.add(rig); rig.add(g);
        var abs = phys({ color: 0x1b1c1f, roughness: .5, clearcoat: .2 }), W = 160, H = 260, D = 152;
        var fr = new T.Mesh(new RoundedBox(W * MM, H * MM, 70 * MM, 5, 18 * MM), abs); fr.position.z = -35 * MM; g.add(fr);
        var bk = new T.Mesh(new RoundedBox((W - 30) * MM, (H - 34) * MM, 90 * MM, 5, 16 * MM), abs); bk.position.z = -(D - 45) * MM; g.add(bk);
        var gr = new T.Mesh(pitch(new T.PlaneGeometry((W - 18) * MM, (H - 18) * MM), W - 18, H - 18), grilleMat(0x3a3c40)); gr.position.z = .6 * MM; g.add(gr);
        var br = new T.Mesh(new RoundedBox(44 * MM, 120 * MM, 10 * MM, 2, 3 * MM), vSteel); br.position.z = -(D + 4) * MM; g.add(br);
        var piv = new T.Mesh(new T.CylinderGeometry(9 * MM, 9 * MM, 30 * MM, 24), vBlackSteel); piv.rotation.x = Math.PI / 2; piv.position.z = -(D - 6) * MM; g.add(piv);
        g.position.y = H / 2 * MM; g.rotation.y = -.35;
        return lift(finish(scene, rig, true, .2), 1.55);
    }
    // VPS20-EN sound projector (Ø 137 × 222 mm, IP66): the white cylinder and its front grille, the U-bracket, the junction box
    function modelVps20() {
        var scene = stage(true), rig = new T.Group(), g = new T.Group(); scene.add(rig); rig.add(g);
        var h = new T.Group(); h.position.set(0, 125 * MM, 0); g.add(h);
        h.add(latheZ([[0, -222], [52, -222], [64, -205], [68.5, -180], [68.5, -6], [66, 0], [60, 0]], plasticW, 96));
        var gd = grilleDisc(60, 0, 0xd5d8db); gd.rotation.x = 0; gd.position.set(0, 0, -.2 * MM); h.add(gd);
        uBracket(g, 74, 125, -110, plasticW);
        var jb = new T.Mesh(new RoundedBox(70 * MM, 34 * MM, 50 * MM, 2, 4 * MM), std({ color: 0xd2d5d8, roughness: .5 })); jb.position.set(-150 * MM, 17 * MM, 40 * MM); g.add(jb);
        g.add(cable([[-150, 34, 40], [-120, 60, 0], [-70, 90, -150]].map(function (q) { return q.map(function (v) { return v * MM; }); }), 3.5 * MM));
        g.rotation.y = .55;
        return lift(finish(scene, rig, true, .2), 1.5);
    }
    // VMHS-30-2W-EN two-way music horn (370 × 255 × 291 mm, IP66): the white rectangular flare, its driver housing, the U-bracket
    function modelVmhs() {
        var scene = stage(true), rig = new T.Group(), g = new T.Group(), h = new T.Group(); scene.add(rig); rig.add(g); g.add(h);
        var wht = phys({ color: 0xeceeef, roughness: .38, clearcoat: .3, side: T.DoubleSide });
        h.add(rectFlare(185, 127, 60, 170, wht));
        var box = new T.Mesh(new RoundedBox(190 * MM, 150 * MM, 120 * MM, 4, 14 * MM), wht); box.position.z = -225 * MM; h.add(box);
        h.position.set(0, 150 * MM, 120 * MM);
        uBracket(g, 120, 150, -90, vSteel);
        g.rotation.y = -.35;
        return lift(finish(scene, rig, true, .2), 1.65);
    }
    // VWS-6-M-EN all-metal vandal-proof wall speaker (252 × 192 × 81 mm): the white steel box, its perforated front in a plain border
    function modelVws6m() {
        var scene = stage(true), rig = new T.Group(), g = new T.Group(); scene.add(rig); rig.add(g);
        var steelW = std({ color: 0xeceef0, roughness: .42, metalness: .3 }), W = 252, H = 192, D = 81;
        var body = new T.Mesh(new RoundedBox(W * MM, H * MM, D * MM, 3, 4 * MM), steelW); body.position.z = -D / 2 * MM; g.add(body);
        var gr = new T.Mesh(pitch(new T.PlaneGeometry((W - 44) * MM, (H - 44) * MM), W - 44, H - 44), grilleMat(0xd9dcdf)); gr.position.z = .5 * MM; g.add(gr);
        g.position.y = H / 2 * MM; g.rotation.y = -.45;
        return lift(finish(scene, rig, true, .2), 1.75);
    }

    /* ── VELOX fire telephone outstations, as the family's photo pairs them: the flush-mount VCSHP (its bezel, 334 × 191
       mm) and the surface-mount unit (320 × 152 × 85 mm), red powder-coated, their doors' own print (from the VCSHP
       datasheet's photo, straightened and baked) ── */
    function modelPhone() {
        var scene = stage(true), rig = new T.Group(); scene.add(rig);
        var red = phys({ color: 0xc9141d, roughness: .42, clearcoat: .5, clearcoatRoughness: .25 }), S = PH.vcshp, Fl = PH.vcshpFlush;
        var sf = new T.Mesh(frontUV(new RoundedBox(S.pw, S.ph, .85, 3, .02), S, 0, 0), [red, red, red, red, skin(S, { roughness: .4, clearcoat: .4 }), red]);
        sf.position.set(1.1, S.ph / 2, -.2); rig.add(sf);
        var fl = new T.Group(); fl.position.set(-1.15, Fl.ph / 2, .25); rig.add(fl);
        fl.add(new T.Mesh(frontUV(new RoundedBox(Fl.pw, Fl.ph, .05, 3, .02), Fl, 0, 0), [red, red, red, red, skin(Fl, { roughness: .4, clearcoat: .4 }), red]));
        var bb = new T.Mesh(new RoundedBox(1.52, 3.2, .85, 2, .02), red); bb.position.z = -.45; fl.add(bb);
        return lift(finish(scene, rig, true, .35, 1.05), 1.3);   // clear of the figure chips
    }
    /* ── VELOX 40110 supervised input/output module (120 × 120 × 57.5 mm, white ABS; the 40000-series datasheet's photo,
       its front straightened and baked) ── */
    function modelModule() {
        var scene = stage(true), rig = new T.Group(); scene.add(rig);
        var F = PH.m40110, w = phys({ color: 0xf1f2f4, roughness: .3, clearcoat: .6, clearcoatRoughness: .2 });
        var m = new T.Mesh(frontUV(new RoundedBox(F.pw, F.ph, .575, 5, .09), F, 0, 0), [w, w, w, w, skin(F, { roughness: .32, clearcoat: .5 }), w]);
        m.position.set(0, F.ph / 2, .1); rig.add(m);
        return lift(finish(scene, rig, true, .45), 1.5);   // clear of the label and the figure chips
    }
    /* ── DPM-T5 5" touch-panel paging console (284 × 80 × 174 mm, 332 mm with its microphone; the DPM-T5 datasheet's
       photo, its sloped top straightened and baked: speaker grille, touch screen, status LEDs): the wedge body and the
       gooseneck microphone with its foam windscreen ── */
    function modelDpm() {
        var scene = stage(false), rig = new T.Group(); scene.add(rig);
        var F = PH.dpm, body = std({ color: 0x1c1d21, roughness: .45, metalness: .35 });
        var D = 1.74, hf = .12, hb = .8, sh = new T.Shape(); sh.moveTo(0, 0); sh.lineTo(0, hf); sh.lineTo(-D, hb); sh.lineTo(-D, 0); sh.closePath();
        var c = new T.Group(); c.position.z = D / 2; rig.add(c);
        var w = new T.Mesh(new T.ExtrudeGeometry(sh, { depth: F.pw, bevelEnabled: true, bevelThickness: .015, bevelSize: .015, bevelSegments: 2 }), body);
        w.rotation.y = -Math.PI / 2; w.position.x = F.pw / 2; c.add(w);
        var slope = Math.atan2(hb - hf, D), top = new T.Group(); top.position.set(0, (hf + hb) / 2 + .017, -D / 2); top.rotation.x = -Math.PI / 2 + slope; c.add(top);
        top.add(new T.Mesh(new T.PlaneGeometry(F.pw, Math.hypot(D, hb - hf)), std({ color: F.tint, map: F.tex, roughness: .35, metalness: .3 })));
        var b = F.at(1272, 975), base = new T.Vector3(b[0], b[1], 0).applyMatrix4(new T.Matrix4().makeRotationX(-Math.PI / 2 + slope)).add(top.position);
        var collar = new T.Mesh(new T.CylinderGeometry(.075, .09, .08, 28), blackPlastic); collar.position.copy(base).add(new T.Vector3(0, .04, 0)); c.add(collar);
        var neck = new T.CatmullRomCurve3([base.clone().add(new T.Vector3(0, .06, 0)), base.clone().add(new T.Vector3(.02, .8, .04)), base.clone().add(new T.Vector3(-.22, 1.65, .28)), base.clone().add(new T.Vector3(-.7, 2.2, .55)), base.clone().add(new T.Vector3(-1.1, 2.38, .72))]);
        var dark = std({ color: 0x151619, roughness: .4, metalness: .3 });
        c.add(new T.Mesh(new T.TubeGeometry(neck, 64, .026, 10, false), dark));
        var sleeve = new T.CatmullRomCurve3([base.clone().add(new T.Vector3(0, .06, 0)), base.clone().add(new T.Vector3(.01, .45, .02))]);
        c.add(new T.Mesh(new T.TubeGeometry(sleeve, 8, .05, 16, false), dark));
        var tip = neck.getPoint(1), dir = neck.getTangent(1);
        var foam = new T.Mesh(new T.SphereGeometry(.11, 28, 18), std({ color: 0x0e0f11, roughness: .9 })); foam.scale.set(1, 2.1, 1);
        foam.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), dir); foam.position.copy(tip).addScaledVector(dir, .2); c.add(foam);
        return finish(scene, rig, false, .25, 1.05);
    }

    /* ── JD music cabinets, white and black as their photos pair them: the analog JD 20/TB · TW (146 × 229 × 150 mm,
       Cabinet speakers) and its PoE network version JD20-IP/M (IP speakers) share the one enclosure, so `jd` and
       `jd20ip` are the same model under each product's name. The rounded body tapers toward the back; the front is a
       raised rim round a bulged perforated grille (the shared tile at its real pitch), with the round emblem at the
       grille's lower corner ── */
    function modelJd20() {
        var scene = stage(false), rig = new T.Group(); scene.add(rig);
        var w = 146, h = 229, d = 150, W = w * MM, H = h * MM, D = d * MM;
        function taper(geo) { var p = geo.attributes.position; for (var i = 0; i < p.count; i++) { var t = Math.min(1, Math.max(0, -p.getZ(i) / D)), k = 1 - .14 * t; p.setXY(i, p.getX(i) * k, p.getY(i) * (1 - .06 * t)); } geo.computeVertexNormals(); return geo; }
        function rr(sh, x, y, rx, ry, r, hole) { sh.moveTo(x - rx + r, y - ry); sh.lineTo(x + rx - r, y - ry); sh.quadraticCurveTo(x + rx, y - ry, x + rx, y - ry + r); sh.lineTo(x + rx, y + ry - r); sh.quadraticCurveTo(x + rx, y + ry, x + rx - r, y + ry); sh.lineTo(x - rx + r, y + ry); sh.quadraticCurveTo(x - rx, y + ry, x - rx, y + ry - r); sh.lineTo(x - rx, y - ry + r); sh.quadraticCurveTo(x - rx, y - ry, x - rx + r, y - ry); return sh; }
        var gw = w - 26, gh = h - 26, bulge = 6;
        function cab(body, grille, x, z) {
            var g = new T.Group(); g.position.set(x, H / 2, z); rig.add(g);
            g.add(new T.Mesh(taper(new RoundedBox(W, H, D, 8, 16 * MM).translate(0, 0, -D / 2)), body));
            // the rim: a rounded frame standing 3 mm proud of the face, round the grille
            var outer = rr(new T.Shape(), 0, 0, (w - 10) / 2 * MM, (h - 10) / 2 * MM, 16 * MM), inner = rr(new T.Path(), 0, 0, gw / 2 * MM, gh / 2 * MM, 9 * MM);
            outer.holes.push(inner);
            var rim = new T.Mesh(new T.ExtrudeGeometry(outer, { depth: 2 * MM, bevelEnabled: true, bevelThickness: 1.5 * MM, bevelSize: 1.5 * MM, bevelSegments: 3, curveSegments: 12 }), body); rim.position.z = -1 * MM; g.add(rim);
            var geo = new T.PlaneGeometry(gw * MM, gh * MM, 24, 32), p = geo.attributes.position;
            for (var i = 0; i < p.count; i++) { var u = p.getX(i) / (gw / 2 * MM), v = p.getY(i) / (gh / 2 * MM); p.setZ(i, bulge * MM * (1 - u * u) * (1 - v * v * .5)); }
            geo.computeVertexNormals();
            var gr = new T.Mesh(pitch(geo, gw, gh), grilleMat(grille)); gr.position.z = 1.2 * MM; g.add(gr);
            var ex = gw / 2 - 15, ey = -gh / 2 + 15, eu = ex / (gw / 2), ev = ey / (gh / 2);
            var em = new T.Mesh(new T.CylinderGeometry(7 * MM, 7 * MM, 1.6 * MM, 32), std({ color: 0xb9bdc2, roughness: .3, metalness: .7 })); em.rotation.x = Math.PI / 2;
            em.position.set(ex * MM, ey * MM, (1.2 + bulge * (1 - eu * eu) * (1 - ev * ev * .5) + .9) * MM); g.add(em);
        }
        cab(plasticW, 0xa9adb2, -.92, 0);
        cab(phys({ color: 0x1c1d21, roughness: .4, clearcoat: .3, clearcoatRoughness: .35 }), 0x3c4046, .92, -.05);
        return lift(finish(scene, rig, false, .05), 1.2);
    }

    /* ══ IP speakers (item 28): the IP versions share their analog twins' housings (KB photos), so APH30-IP and CCS-IP
       reuse those shapes under their own names; FORMAT is its own cabinet ══ */
    /* ── FORMAT 20 music cabinet co-speaker (265 × 175 × 160 mm, ABS757, white or black as its photo pairs them): the
       body narrows toward the back, the curved perforated front wraps round the sides (datasheet top and side views) ── */
    function modelFormat() {
        var scene = stage(false), rig = new T.Group(); scene.add(rig);
        var sh = new T.Shape(); sh.moveTo(-96 * MM, 0); sh.lineTo(96 * MM, 0); sh.lineTo(128 * MM, 92 * MM); sh.quadraticCurveTo(122 * MM, 152 * MM, 0, 160 * MM); sh.quadraticCurveTo(-122 * MM, 152 * MM, -128 * MM, 92 * MM); sh.lineTo(-96 * MM, 0);
        function cab(body, mesh, x, z) {
            var g = new T.Group(); g.position.set(x, 0, z); rig.add(g);
            // the perforated wrap between the smooth top and bottom shells
            var geo = scaleUV(new T.ExtrudeGeometry(sh, { depth: 139 * MM, bevelEnabled: false, curveSegments: 32 }), 100 / 288);
            var m = new T.Mesh(geo, [body, grilleMat(mesh)]); m.rotation.x = Math.PI / 2; m.position.set(0, 157 * MM, -80 * MM); g.add(m);
            [[157, 18], [18, 18]].forEach(function (c) {
                var shell = new T.Mesh(new T.ExtrudeGeometry(sh, { depth: (c[1] - 6) * MM, bevelEnabled: true, bevelThickness: 3 * MM, bevelSize: 4 * MM, bevelSegments: 4, curveSegments: 32 }), body);
                shell.rotation.x = Math.PI / 2; shell.position.set(0, (c[0] + c[1] - 3) * MM, -80 * MM); g.add(shell);
            });
            var badge = new T.Mesh(new RoundedBox(14 * MM, 6 * MM, 1.5 * MM, 1, .6 * MM), std({ color: 0xc9a23a, roughness: .35, metalness: .7 })); badge.position.set(88 * MM, 30 * MM, 72 * MM); badge.rotation.y = .45; g.add(badge);
        }
        cab(phys({ color: 0x1c1d21, roughness: .4, clearcoat: .3, clearcoatRoughness: .35 }), 0x50555b, -1.45, -.2);
        cab(plasticW, 0xc4c8cc, 1.45, .2);
        return finish(scene, rig, false, .05);
    }
    function modelCcsIp() { return ceilingSpeaker({ rim: [[.84, 0], [.85, .025], [.89, .04], [.97, .04], [1.0, .024], [1.0, 0], [.98, -.012], [.8, -.012]], gy: .022, grille: 0xc4c8cc, can: 0x6c7177, canMetal: .8, r0: .82, r1: .82, d: 1.05, box: true }); }

    /* ── one renderer, every stage ── */
    var MODELS = {
        pava: [modelIda8, ['ida', 'idaMic']],
        detector: [modelDetector, []],
        dsp: [modelDsp, ['uap']],
        speaker: [modelSpeaker, ['grille']],
        panel: [modelPanel, ['vt']],
        boutique: [modelBoutique, ['boutique', 'boutiqueMic']],
        btqsg8: [modelBtqSg8, ['btqsg8']],
        btqsl8: [modelBtqSl8, ['btqsl8']],
        btqvmw: [modelBtqVmw, ['btqvmw']],
        ida8s: [modelIda8s, ['ida8s']],
        ida8sab: [modelIda8sab, ['ida8sab']],
        ida8sl: [modelIda8sl, ['ida8sl']],
        ida8sabsw: [modelIda8sabsw, ['ida8sabsw']],
        ida8csw: [modelIda8csw, ['ida8csw', 'ida8cswMic']],
        ida8: [modelIda8, ['ida', 'idaMic']],
        diva: [modelDiva, ['diva', 'divaMic', 'divaExt']],
        diva8m: [function () { return modelDiva('m'); }, ['diva', 'divaMic']],
        diva8s: [function () { return modelDiva('s'); }, ['divaExt']],
        pssg2: [modelPssg2, ['pssg2']],
        son: [modelSon, ['son']],
        primafm: [modelPrimaFm, ['primaMic']],
        cd8df: [modelCd8df, ['cd8df']],
        cdt5df: [modelCdt5df, ['cdt5df']],
        cdtouch: [modelCdtouch, ['cdtouch']],
        ppm: [modelPpm, ['ppm', 'ppmkp']],
        dpmset: [modelDpmSet, ['dpmmain', 'dpmeva', 'dpmkpd']],
        psrack: [modelPsrack, ['psrack']],
        dlr01: [modelDlr01, ['dlrTop', 'dlrSide', 'dlrEnd']],
        psplus: [modelPsplus, []],
        tunexu1: [function () { return modelTunexu('t'); }, ['tx']],
        xchange: [function () { return modelTunexu('x'); }, ['xc']],
        rgs: [modelRgs, ['grille']],
        ccs: [modelCcs, ['grille']],
        spa101: [modelSpa101, ['spaTop', 'spaFront']],
        vai: [modelVai, ['vaiTop', 'vaiFront']],
        mvc: [modelMvc, ['mvc0', 'mvc1', 'mvc2', 'mvc3']],
        pbc: [modelPbc, ['grille']],
        mwc: [modelMwc, ['grille']],
        wwc: [modelWwc, ['grille']],
        sentryst: [modelSentrySt, ['grille']],
        sentry4: [modelSentry4, ['grille']],
        cell: [modelCell, ['grille']],
        cellbd: [modelCellBd, ['grille']],
        cad: [modelCad, ['grille']],
        ph: [modelPh, []],
        mhs: [modelMhs, []],
        msh: [modelMsh, []],
        mps: [modelMps, ['grille']],
        pmc: [modelPmc, []],
        cd8: [modelCd8, ['cd8', 'cd8Mic']],
        dpa8060: [modelDpa8060, ['dpa']],
        prostream: [modelProstream, ['ps']],
        messenger: [modelMessenger, ['agrille']],
        pmuc: [function () { return modelMagellan('p'); }, ['pmuc', 'hpu']],
        hpu: [function () { return modelMagellan('h'); }, ['pmuc', 'hpu']],
        ucaec: [modelUcaec, ['ucFace', 'ucBack']],
        masmap: [modelMasMap, []],
        mcmcu: [modelMcMcu, []],
        bme: [modelBme, []],
        rac: [modelRac, ['rac']],
        urc200: [modelUrc200, ['urc200']],
        dialpad: [modelDialpad, ['dlbox']],
        ppmit5: [modelPpmit5, ['ppmit5', 'grille']],
        pm1: [modelPm1, []],
        shm1: [modelShm1, ['grille']],
        vat: [modelVat, ['vat']],
        dnm2: [modelDnm2, []],
        nsm: [modelNsm, []],
        vaeol: [modelVaEol, []],
        vadlc: [modelVaDlc, []],
        net2: [modelNet2, []],
        sv30: [function () { return modelMessenger(30); }, ['agrille']],
        sv60: [function () { return modelMessenger(60); }, ['agrille']],
        tunexu: [modelTunexu, ['tx', 'xc']],
        magellan: [modelMagellan, ['pmuc', 'hpu']],
        vita: [modelVita, ['vita']],
        pwc: [modelPwc, ['grille']],
        sentry: [modelSentry, ['grille']],
        aph: [modelAph, []],
        mcs: [modelMcs, ['grille']],
        gb10: [modelGb10, ['grille']],
        mcs20: [function () { return modelMcs(20); }, ['grille']],
        mcs40: [function () { return modelMcs(40); }, ['grille']],
        mcs80: [function () { return modelMcs(80); }, ['grille']],
        gb: [modelGb, []],
        bcl3: [modelBcl3, ['grille']],
        bpa: [modelBpa, ['bpa']],
        bcu: [modelBcu, ['bcu']],
        dpafour: [modelDpafour, ['dpafour']],
        spa: [modelSpa, ['spa']],
        prima: [modelPrima, ['prima', 'primaMic']],
        urc: [modelUrc, ['urc']],
        dgl: [modelDgl, ['dgl']],
        velox4000: [modelV4000, ['v4010', 'v4400']],
        v4400: [modelV4400, ['v4400']],
        v4010: [modelV4010, ['v4010']],
        v4int: [modelV4int, ['v4int']],
        v4090: [modelV4090, ['v4090']],
        v4600: [modelV4600, ['v4600']],
        duct: [modelDuct, []],
        beam: [modelBeam, []],
        snd3: [modelSnd3, []],
        sbcn3: [modelSbcn3, []],
        bcn3: [modelBcn3, []],
        flash340: [modelFlash340, []],
        mcp: [modelMcp, ['mcp']],
        sbase: [modelSbase, []],
        rind: [modelRind, []],
        vfl: [modelVfl, ['grille']],
        vhp: [modelVhp, ['grille']],
        vfdm: [modelVfdm, ['grille']],
        v2w: [modelV2w, ['grille']],
        vms: [modelVms, ['grille']],
        vps20: [modelVps20, ['grille']],
        vmhs: [modelVmhs, []],
        vws6m: [modelVws6m, ['grille']],
        vcm: [modelVcm, ['vcm']],
        vcshf: [modelVcshf, ['vcshf']],
        vcx8: [modelVcx8, ['vcx8']],
        vccm9: [modelVccm9, ['vccs10', 'vccm9']],
        vcrhs: [modelVcrhs, ['vcrjp']],
        vmini: [modelVmini, ['vmini']],
        vmulti: [modelVmulti, ['vmulti']],
        vbms: [modelVbms, ['vbmsLid', 'vbmsPcb']],
        vipgw: [modelVipgw, ['vipgwLid', 'vipgwPcb']],
        vhhp: [modelVhhp, ['vhhp']],
        vldr: [modelVldr, ['vldr']],
        vwls: [modelVwls, ['vsmoke', 'vwlsPanel']],
        vifu: [modelVifu, ['vifu']],
        sounder: [modelSounder, []],
        vcs500: [modelVcs500, ['grille']],
        phone: [modelPhone, ['vcshp', 'vcshpFlush']],
        module: [modelModule, ['m40110']],
        dpm: [modelDpm, ['dpm']],
        jd: [modelJd20, ['grille']],
        jd20ip: [modelJd20, ['grille']],
        format: [modelFormat, ['grille']],
        ccsip: [modelCcsIp, ['grille']],
        aph30ip: [modelAph, ['grille']],
        pbcip: [function () { return modelPbc(true); }, ['grille']]
    };
    // one built scene per model: stages showing the same product (a family page's spotlight and its model cards) share it.
    // draw() sets the pose just before each render, so sharing is safe; a stage with its own data-base gets its own build.
    var items = [], ready = false, W = 0, H = 0, builtModels = {};
    function build(el) {
        var md = MODELS[el.dataset.model]; if (!md) return;
        var make = md[0];
        var canvas = document.createElement('canvas'); canvas.className = 'stage3d-canvas';
        el.appendChild(canvas);
        var m = el.dataset.base ? make() : (builtModels[el.dataset.model] = builtModels[el.dataset.model] || make()), cam = new T.PerspectiveCamera(22, 1.5, .1, 100);
        if (el.dataset.base) m.base = +el.dataset.base;
        var it = { dir: el.dataset.dir ? new T.Vector3().fromArray(el.dataset.dir.split(',').map(Number)) : DIR, el: el, canvas: canvas, ctx: canvas.getContext('2d'), m: m, cam: cam, w: 0, h: 0, px: 0, py: 0, tx: 0, ty: 0, shown: false, dirty: true };
        var card = el.closest('.panel') || el;
        card.addEventListener('pointermove', function (e) {
            if (reduced) return;
            var r = el.getBoundingClientRect();
            it.tx = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width - .5) * 2));
            it.ty = Math.max(-1, Math.min(1, ((e.clientY - r.top) / r.height - .5) * 2));
        });
        card.addEventListener('pointerleave', function () { it.tx = it.ty = 0; });
        items.push(it);
        return it;
    }
    function fit(it) {
        var w = Math.max(1, Math.round(it.el.clientWidth * DPR)), h = Math.max(1, Math.round(it.el.clientHeight * DPR));
        if (w === it.w && h === it.h) return;
        it.w = it.canvas.width = w; it.h = it.canvas.height = h; it.dirty = true;
        var cam = it.cam, a = w / h;
        cam.aspect = a;
        var vf = cam.fov * Math.PI / 180, hf = 2 * Math.atan(Math.tan(vf / 2) * a);
        var d = it.m.radius / Math.sin(Math.min(vf, hf) / 2);
        cam.position.copy(it.dir).normalize().multiplyScalar(d).add(it.m.target);
        cam.lookAt(it.m.target);
        cam.updateProjectionMatrix();
    }
    function size() {
        var mw = 1, mh = 1;
        items.forEach(function (it) { fit(it); mw = Math.max(mw, it.w); mh = Math.max(mh, it.h); });
        if (mw !== W || mh !== H) { W = mw; H = mh; gl.setSize(W, H, false); }
    }
    function draw(it, t) {
        if (!ready) return;
        if (!it.w) size();
        var m = it.m, mir = m.rig.userData.mirror;
        // the product rests; it only turns gently toward the pointer, and the card is redrawn only while it moves
        if (it.shown && !it.dirty && Math.abs(it.tx - it.px) < .0005 && Math.abs(it.ty - it.py) < .0005) return;
        it.dirty = false;
        it.px += (it.tx - it.px) * .07; it.py += (it.ty - it.py) * .07;
        m.rig.rotation.y = m.base + it.px * .3;
        m.rig.rotation.x = it.py * .07;
        mir.rotation.y = m.rig.rotation.y; mir.rotation.x = -m.rig.rotation.x;
        gl.setViewport(0, 0, it.w, it.h);
        gl.render(m.scene, it.cam);
        it.ctx.clearRect(0, 0, it.w, it.h);
        it.ctx.drawImage(gl.domElement, 0, H - it.h, it.w, it.h, 0, 0, it.w, it.h);
        if (!it.shown) { it.shown = true; it.el.classList.add('is-3d'); }
    }
    // Textures are fetched and uploaded once, all before the first frame. Each stage is then built, its shaders compiled
    // off the scroll and its first frame drawn only when it comes near the viewport (600 px ahead), one stage at a time
    // in idle steps, so a page with many stages (the product finder) does no 3D work for the cards far below. A stage
    // that a filter hides and shows again is refitted by its own ResizeObserver.
    var loaded = false, envd = false, ready = false, queue = [], busy = false;
    function go() {
        if (!loaded || !envd || ready) return;
        ready = true; size();
        items.forEach(function (it) { if (it.compiled) draw(it, 0); });
        pump();
    }
    function upload() { var q = TEX.slice(); (function next() { idle(function () { if (q.length) { gl.initTexture(q.shift()); return next(); } loaded = true; go(); }); })(); }
    manager.onLoad = upload;
    var used = {};
    Array.prototype.forEach.call(stages, function (el) { var md = MODELS[el.dataset.model]; if (md) md[1].forEach(function (k) { used[k] = 1; }); });
    Object.keys(used).forEach(function (k) { PH[k] = PHOTOS[k](); });
    if (!Object.keys(used).length) upload();
    function pump() {
        if (busy || !ready) return;
        // nothing near the viewport left to build: build the next stage further down in idle time, so it is ready
        // before it is scrolled to
        if (!queue.length) { var nx = Array.prototype.find.call(stages, function (el) { return MODELS[el.dataset.model] && !el.dataset.q3d; }); if (!nx) return; nx.dataset.q3d = '1'; if (near) near.unobserve(nx); queue.push(nx); }
        busy = true;
        var el = queue.shift();
        idle(function () {
            var it = build(el);
            if (!it) { busy = false; return pump(); }
            idle(function () {
                function done() {
                    it.compiled = true; busy = false;
                    size(); draw(it, 0);
                    if (!reduced) job(it.el, function (now) { draw(it, now / 1000); });
                    if (ro) ro.observe(it.el);
                    pump();
                }
                gl.compileAsync(it.m.scene, it.cam).then(done, done);
            });
        });
    }
    function want(el) { if (el.dataset.q3d) return; el.dataset.q3d = '1'; queue.push(el); pump(); }
    var ro = window.ResizeObserver ? new ResizeObserver(function (es) {
        size();
        es.forEach(function (e) { items.forEach(function (it) { if (it.el === e.target && it.compiled) { it.dirty = true; if (reduced) draw(it, 0); } }); });
    }) : null;
    if (window.ResizeObserver) new ResizeObserver(function () { size(); if (reduced) items.forEach(function (it) { if (it.compiled) draw(it, 0); }); }).observe(document.documentElement);
    idle(function () {
        var pmrem = new T.PMREMGenerator(gl);
        ENV = pmrem.fromScene(new RoomEnvironment(), .04).texture;
        pmrem.dispose();
        envd = true; go();
    });
    var near = 'IntersectionObserver' in window ? new IntersectionObserver(function (es) {
        es.forEach(function (e) { if (e.isIntersecting) { near.unobserve(e.target); want(e.target); } });
    }, { rootMargin: '600px 0px' }) : null;
    Array.prototype.forEach.call(stages, function (el) { if (!MODELS[el.dataset.model]) return; if (near) near.observe(el); else want(el); });
    gl.domElement.addEventListener('webglcontextlost', function () { items.forEach(function (it) { it.el.classList.remove('is-3d'); }); ready = false; });
}
