import * as THREE from './vendor/three/three.module.min.js';
import { buildRobin, buildRobinPerch } from './robin.mjs';
import { PerchedBird, robinPose } from './bird-motion.mjs';
import { buildRelief, scenicDepth } from './relief.mjs';

const radians = Math.PI / 180;
const tours = {
  layers: { yaw: 15, pitch: 3.5, period: 8.5, depth: 1.35 },
  mesh: { yaw: 33, pitch: 9, period: 7.8, depth: 1 },
  hybrid: { yaw: 12, pitch: 3, period: 9.5, depth: 1.25 }
};
const blend = (a, b, weight) => a + (b - a) * weight;
const idle = { breath: 0, head: 0, swivel: 0, lift: 0, tail: 0, blink: 0, beak: 0 };
const rect = ({ bounds }, width, height) => bounds ?? [0, 0, width, height];

export async function createGallery({ stage, meta, audio, motion, angle, fps, orbit, view, production = false, assetBase = './assets/', failed = () => {} }) {
  const { width, height, layers, landmarks } = meta;
  const aspect = height / width;
  const fit = new THREE.OrthographicCamera(-.5, .5, aspect / 2, -aspect / 2, .025, 12);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(meta.paper ?? '#f8f4e7');
  const layersGroup = new THREE.Group();
  const modelOnly = new THREE.Group();
  scene.add(layersGroup, modelOnly);
  const ambient = new THREE.HemisphereLight('#fff6e2', '#aa937a', 2.25);
  const key = new THREE.DirectionalLight('#fff4df', 1.25);
  key.position.set(-.6, 1.15, 1.2);
  scene.add(ambient, key);
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'low-power' });
  renderer.setClearColor('#f8f4e7', 1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const media = new Map();
  const loadedTextures = new Set();
  const loader = new THREE.TextureLoader();
  async function texture(file) {
    if (!file) throw new Error('缺少画层文件。');
    if (!media.has(file)) media.set(file, loader.loadAsync(assetBase + file).then(map => {
      map.colorSpace = THREE.SRGBColorSpace;
      map.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
      loadedTextures.add(map);
      return map;
    }));
    return media.get(file);
  }

  function position(x, y) {
    return new THREE.Vector2(x / width - .5, (height / 2 - y) / width);
  }

  const torso = position(...(landmarks.torso ?? [302, 824]));
  const productionHero = new PerchedBird(meta.profile);
  const productionCompanion = new PerchedBird(meta.profile, true);
  const useVolume = !production || meta.robinMesh;
  const rig = meta.rig;
  const relief = meta.relief;
  const terrain = relief?.terrain ?? [];
  const groundDepth = rig ? scenicDepth(terrain, rig.perch[0] / width, rig.perch[1] / height) : 0;
  const offsets = (key, defaults) => new THREE.Vector2(...(rig?.[key] ?? defaults).map(x => x / width));
  function organic(material, item) {
    const main = item.id === 'hero';
    const plant = item.id === 'foliage';
    const animate = { value: new THREE.Vector4() };
    const expression = { value: new THREE.Vector3() };
    const center = { value: item.position };
    const neck = { value: position(...(rig?.neck ?? (main ? [366, 758] : [644, 1009]))) };
    const perch = { value: position(...(rig?.perch ?? (main ? landmarks.feet : [610, 1251]))) };
    const breast = { value: position(...(rig?.breast ?? (main ? [320, 862] : [634, 1103]))) };
    const beak = { value: position(...(rig?.jaw ?? landmarks.jaw ?? [445,690])) };
    const eye = { value: position(...(rig?.eye ?? (main ? landmarks.eye : landmarks.otherEye ?? [0,0]))) };
    const eye2 = { value: main || rig ? new THREE.Vector2(4, 4) : position(601, 974) };
    const tail = { value: position(...(rig?.tail ?? (main ? [201, 815] : [562, 1102]))) };
    const headSpan = { value: offsets('headRange', [120,160]) };
    const billSpan = { value: offsets('billRange', [40,39]) };

    const tailDirection = rig && rig.tail[0] > rig.breast[0] ? 1 : -1;
    const volume = item.volume;
    material.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, { animate, expression, center, neck, perch, breast, beak, eye, eye2, tail, headSpan, billSpan });
      shader.vertexShader = `
        uniform vec4 animate;
        uniform vec3 expression, center;
        uniform vec2 neck, perch, breast, beak, tail, headSpan, billSpan;
        varying vec2 art;
        float area(vec2 p, vec2 origin, vec2 range) {
          vec2 d = (p-origin)/range;
          return exp(-dot(d,d)*2.7);
        }
        vec2 spin(vec2 p, float angle) {
          return mat2(cos(angle),sin(angle),-sin(angle),cos(angle))*p;
        }
      ` + shader.vertexShader.replace('#include <begin_vertex>', `
        #include <begin_vertex>
        art = position.xy + center.xy;
        ${plant ? `
          transformed.x += animate.w * .006 * sin(art.y*10.0) * (.4+.6*smoothstep(-.25,.4,art.x));
        ` : `
          float grip = 1.0 - area(art,perch,vec2(.14,.09));
          float headMask = smoothstep(neck.y-.063,neck.y+.035,art.y)
            * ${rig ? 'area(art,neck,headSpan)' : main ? 'smoothstep(neck.x-.045,neck.x+.035,art.x)' : 'area(art,neck,vec2(.125,.18))'};
          vec2 headOffset = art-neck;
          transformed.xy += grip * headMask * (spin(headOffset, animate.y*.30)-headOffset
            + vec2(expression.x*.016,expression.y*.021));
          float body = area(art,breast,vec2(.17,.21))*grip;
          transformed.y += (animate.x*.006 + expression.y*.007)*body;
          transformed.x += animate.x*.016*(art.x-breast.x)*body;
          float tailMask = smoothstep(-.014,.052,${tailDirection}.0*(art.x-tail.x))
            * area(art,tail+vec2(${tailDirection}.0*.08,0),vec2(.27,.14));
          transformed.xy += grip * tailMask * (spin(art-tail,animate.w*.19)-(art-tail));
          ${volume ? `
            vec2 offset = vec2(transformed.x + center.x - neck.x, transformed.z);
            vec2 turn = spin(offset, expression.x * .42 * grip * headMask);
            transformed.x += turn.x - offset.x;
            transformed.z = turn.y + animate.x*.008*body;
          ` : ''}
          ${main ? 'transformed.y -= animate.z*.008*area(art,beak,billSpan)*(1.0-smoothstep(beak.y-.014,beak.y+.003,art.y));' : ''}
        `}
      `);
      if (!plant) {
        shader.fragmentShader = `
          uniform vec2 eye, eye2;
          uniform vec3 expression;
          varying vec2 art;
        ` + shader.fragmentShader.replace('#include <map_fragment>', `
          #include <map_fragment>
          vec2 shape = vec2(.008,.005);
          vec2 a = (art-eye)/shape, b = (art-eye2)/shape;
          float lid = (1.0 - smoothstep(.52,1.1,min(length(a),length(b)))) * expression.z;
          vec3 feather = texture2D(map,vMapUv + vec2(0,.040)).rgb;
          diffuseColor.rgb = mix(diffuseColor.rgb,feather,lid);
        `);
      }
    };
    // Each actor's shader follows its own illustrated joints.
    material.customProgramCacheKey = () => item.id;
    return { animate, expression };
  }

  const surfaces = [];
  let robin, twig;
  try {
    for (const layer of layers) {
      const bounds = rect(layer, width, height);
      const [x, y, w, h] = bounds;
      const volume = layer.id === 'hero' && relief;
      const softEdge = Boolean(volume?.softEdge);
      const backdrop = layer.id === 'backdrop';
      const material = new THREE.MeshBasicMaterial({ map: await texture(layer.file), transparent: !backdrop && (!volume || softEdge),
        depthWrite: backdrop || Boolean(volume), alphaTest: volume ? (softEdge ? .015 : .08) : 0,
        alphaToCoverage: Boolean(volume) && !softEdge, side: volume && !softEdge ? THREE.DoubleSide : THREE.FrontSide,
        polygonOffset: true, polygonOffsetFactor: 1, toneMapped: false });
      const resolution = layer.id === 'hero' || layer.id === 'other-adult' ? 40 : layer.id === 'foliage' ? 20 : 1;
      const backdropRelief = backdrop && terrain.length > 0;
      const geometry = volume ? buildRelief(THREE, relief, bounds, width,
        (x, y) => scenicDepth(terrain, x / width, y / height) - groundDepth)
        : new THREE.PlaneGeometry(w / width, h / width, backdropRelief ? 56 : resolution, backdropRelief ? 56 : resolution);
      if (backdropRelief) {
        const positions = geometry.attributes.position;
        const uv = geometry.attributes.uv;
        for (let i = 0; i < positions.count; i++) positions.setZ(i, scenicDepth(terrain, uv.getX(i), 1 - uv.getY(i)));
      }
      const object = new THREE.Mesh(geometry, material);
      const center = position(x + w / 2, y + h / 2);
      object.position.set(center.x, center.y, layer.z ?? 0);
      object.renderOrder = surfaces.length;
      const animation = resolution > 1
        ? organic(material, { id: layer.id, position: object.position, volume })
        : undefined;
      layersGroup.add(object);
      surfaces.push({ id: layer.id, depth: layer.z ?? 0, anchored: Boolean(volume), object, animation });
    }
    if (useVolume) {
      const painting = await texture(meta.original ?? 'original.webp');
      robin = buildRobin(THREE, painting, { width, height, landmarks });
      if (!production) {
        twig = buildRobinPerch(THREE, painting, { width, height });
        modelOnly.add(twig.mesh);
      }
      modelOnly.add(robin.group);
    }
  } catch (error) {
    releaseAssets();
    renderer.dispose();
    renderer.forceContextLoss();
    throw error;
  }

  function releaseAssets() {
    robin?.dispose();
    twig?.dispose();
    for (const {object} of surfaces) {
      object.geometry.dispose();
      object.material.dispose();
    }
    for (const map of loadedTextures) map.dispose();
    loadedTextures.clear();
    media.clear();
  }

  renderer.domElement.setAttribute('aria-label', meta.provenance?.species ?? '欧亚鸲动态图谱');
  stage.append(renderer.domElement);
  renderer.domElement.addEventListener('webglcontextlost', failed);
  const gl = renderer.getContext();
  const timer = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  const adapter = gl.getExtension('WEBGL_debug_renderer_info');
  const gpu = adapter && gl.getParameter(adapter.UNMASKED_RENDERER_WEBGL);
  let query = null;
  let mode = 'static', frame = 0, dirty = true, last = -Infinity, dead = false;
  let fpsFrames = 0, wall = 0, generationFrames = 0, gpuSamples = 0, gpuTotal = 0;
  let lastCalls = 0, lastTriangles = 0, lastZoom = -1;
  let tourStart, poseStart;
  let life = { hero: idle, companion: idle };
  let cameraView = { yaw: 0, pitch: 0, parallaxPx: 0 };
  const sizes = new ResizeObserver(() => redraw());
  sizes.observe(stage);

  function redraw() {
    dirty = true;
    if (!frame && mode !== 'static' && !dead && !document.hidden) frame = requestAnimationFrame(draw);
  }

  const center = new THREE.Vector2();
  const point = new THREE.Vector3();
  let mouth = 0;
  function draw(now) {
    frame = 0;
    if (mode === 'static' || dead || document.hidden) return;
    const moving = motion.checked;
    const automatic = orbit.checked;
    const continuous = moving || automatic || audio.running;
    if (continuous && !frame) frame = requestAnimationFrame(draw);
    if (!dirty && !continuous) return;
    if (now - last < 1000 / Number(fps.value) - 1.2) {
      if (!frame) frame = requestAnimationFrame(draw);
      return;
    }
    wall ||= now;
    last = now;
    dirty = false;
    const dpr = Math.min(production ? 1.35 : 1.5, window.devicePixelRatio || 1);
    const w = Math.round(stage.clientWidth * dpr), h = Math.round(stage.clientHeight * dpr);
    if (!w || !h) return;
    if (renderer.domElement.width !== w || renderer.domElement.height !== h) renderer.setSize(w, h, false);
    const time = now / 1000;
    if (!production) mouth = blend(mouth, audio.mouth(), .75);
    if (moving) poseStart ??= time;
    else poseStart = undefined;
    const elapsed = time - (poseStart ?? time);
    const voice = production ? audio.frame?.() : undefined;
    const hero = production && meta.robinMesh && moving
      ? { ...robinPose(elapsed, 'hero'), beak: voice?.mouth ?? 0, state: voice?.mouth > .04 ? 'Calling' : 'Resting' }
      : production && moving ? productionHero.sample(elapsed, voice)
      : { ...(moving ? robinPose(elapsed, 'hero') : idle), beak: moving || !production ? mouth : 0 };
    const companion = moving ? production && !meta.robinMesh ? productionCompanion.sample(elapsed)
      : { ...robinPose(elapsed, 'companion'), beak: 0 } : idle;
    life = { hero, companion };
    const solo = mode === 'mesh';
    const tour = tours[mode];
    if (automatic) tourStart ??= time;
    else tourStart = undefined;
    const swing = 2 * Math.PI * ((time - (tourStart ?? time)) / tour.period) + .30;
    const yawDegrees = automatic ? Math.sin(swing) * tour.yaw : Number(angle.value);
    const pitchDegrees = automatic ? Math.sin(swing * .5) * tour.pitch : view.pitch;
    const yaw = yawDegrees * radians;
    const pitch = pitchDegrees * radians;
    const target = solo ? torso : center;
    const distance = 2.4;
    fit.position.set(target.x + Math.sin(yaw) * Math.cos(pitch) * distance,
      target.y + Math.sin(pitch) * distance, Math.cos(yaw) * Math.cos(pitch) * distance);
    fit.lookAt(target.x, target.y, 0);
    const zoom = solo ? 1.66 : 1 / (Math.cos(yaw) * Math.cos(pitch));
    if (zoom !== lastZoom) { fit.zoom = zoom; fit.updateProjectionMatrix(); lastZoom = zoom; }
    fit.updateMatrixWorld();
    const near = point.set(0, 0, .12 * tour.depth).project(fit).x;
    const far = point.set(0, 0, 0).project(fit).x;
    cameraView = { yaw: yawDegrees, pitch: pitchDegrees, parallaxPx: (near - far) * stage.clientWidth / 2 };
    for (const { id, depth, anchored, object, animation } of surfaces) {
      object.position.z = anchored ? groundDepth : depth * tour.depth;
      if (!animation) continue;
      const pose = id === 'hero' ? hero : companion;
      const tail = id === 'foliage' ? (moving ? Math.sin(time * .55) : 0) : pose.tail;
      animation.animate.value.set(pose.breath, pose.head, pose.beak ?? 0, tail);
      animation.expression.value.set(pose.swivel, pose.lift, pose.blink);
    }
    if (modelOnly.visible) robin?.update(hero);
    if (query && gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)) {
      if (!gl.getParameter(timer.GPU_DISJOINT_EXT)) {
        gpuTotal += gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6;
        gpuSamples++;
      }
      gl.deleteQuery(query);
      query = null;
    }
    const startQuery = timer && !query;
    if (startQuery) {
      query = gl.createQuery();
      if (query) gl.beginQuery(timer.TIME_ELAPSED_EXT, query);
    }
    renderer.render(scene, fit);
    if (startQuery && query) gl.endQuery(timer.TIME_ELAPSED_EXT);
    fpsFrames++;
    generationFrames++;
    lastCalls = renderer.info.render.calls;
    lastTriangles = renderer.info.render.triangles;
  }

  return {
    redraw,
    restartPose() { poseStart = undefined; redraw(); },
    setMode(next) {
      mode = next;
      tourStart = poseStart = undefined;
      renderer.domElement.hidden = mode === 'static';
      layersGroup.visible = mode === 'layers' || mode === 'hybrid';
      modelOnly.visible = useVolume && (mode === 'mesh' || mode === 'hybrid');
      const hero = surfaces.find(item => item.id === 'hero');
      if (hero) hero.object.visible = !useVolume || mode !== 'hybrid';
      if (twig) twig.mesh.visible = mode === 'mesh';
      robin?.setRelief(mode === 'mesh');
      modelOnly.position.z = mode === 'hybrid' ? .074 : 0;
      fpsFrames = 0;
      wall = 0;
      last = -Infinity;
      gpuSamples = 0;
      gpuTotal = 0;
      if (mode === 'static' && frame) { cancelAnimationFrame(frame); frame = 0; }
      redraw();
    },
    metrics: () => ({ frames: generationFrames, fps: wall && last > wall ? (fpsFrames - 1) * 1000 / (last - wall) : 0, browserGpu: gpu,
      gpuMs: gpuSamples ? gpuTotal / gpuSamples : null, gpuSamples, textures: renderer.info.memory.textures,
      geometries: renderer.info.memory.geometries, calls: lastCalls, triangles: lastTriangles,
      pixels: renderer.domElement.width * renderer.domElement.height, view: cameraView, life }),
    dispose() {
      if (dead) return;
      dead = true;
      if (frame) cancelAnimationFrame(frame);
      sizes.disconnect();
      renderer.domElement.removeEventListener('webglcontextlost', failed);
      if (query) gl.deleteQuery(query);
      releaseAssets();
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    }
  };
}
