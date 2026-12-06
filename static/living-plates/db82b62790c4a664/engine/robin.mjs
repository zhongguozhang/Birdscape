/**
 * Fitted to the left adult in Gould & Richter's “Robin, or Redbreast”.
 * Coordinates are measured on Birdscape's 1118 × 1600 uncropped source asset.
 * Near faces carry the original illustration. The inferred far surfaces use
 * flat, sampled pigment colors. They are not evidence of unseen anatomy.
 */
const SOURCE_WIDTH = 1118;
const SOURCE_HEIGHT = 1600;
const HEAD_PIVOT = [367, 753];
const TAIL_PIVOT = [203, 812];
const JAW_HINGE = [429, 706];
export const modelLandmarks = Object.freeze({
  eye: [419, 724],
  billTip: [451, 688],
  branchContact: [337, 965],
  bodyCenter: [302, 824],
  crown: [418, 696],
});

const parts = {
  body: [[158,808],[164,808],[170,808],[177,807],[183,807],[189,807],[197,804],
    [202,802],[205,802],[212,800],[217,796],[221,794],[226,792],[231,790],
    [239,789],[244,787],[250,784],[256,781],[262,778],[269,775],[274,773],
    [279,771],[284,769],[290,767],[296,765],[301,764],[307,762],[312,762],
    [318,762],[325,761],[329,761],[334,761],[342,755],[346,749],[348,746],
    [351,742],[355,737],[358,733],[361,729],[365,724],[369,720],[373,716],
    [376,713],[381,710],[388,706],[393,704],[399,702],[402,701],[408,700],
    [414,700],[422,698],[426,698],[431,699],[436,704],[437,709],[435,714],
    [437,719],[438,726],[439,732],[439,739],[439,745],[440,752],[440,758],
    [439,764],[439,768],[438,774],[436,782],[434,788],[431,795],[430,799],
    [427,805],[424,811],[422,815],[419,822],[417,827],[415,834],[413,837],
    [410,844],[408,847],[406,851],[403,855],[403,864],[400,867],[396,871],
    [392,876],[388,880],[385,883],[381,887],[376,891],[370,894],[365,898],
    [360,900],[356,903],[350,905],[346,906],[339,908],[334,909],[321,915],
    [316,917],[310,919],[305,918],[299,918],[294,917],[287,916],[282,917],
    [271,901],[264,900],[260,899],[255,899],[251,897],[247,893],[243,890],
    [239,886],[235,883],[230,879],[226,876],[223,872],[220,867],[217,863],
    [213,859],[208,854],[204,850],[199,847],[193,845],[188,842],[182,839],
    [179,837],[171,834],[166,830],[160,827],[160,821],[159,816]],
  tail: [[200,803],[195,805],[186,807],[180,807],[173,807],[170,807],[162,808],
    [156,808],[150,807],[146,806],[138,804],[133,803],[129,802],[123,801],
    [118,800],[111,799],[106,799],[99,798],[93,796],[89,795],[83,793],
    [77,792],[70,792],[64,793],[58,793],[55,795],[56,801],[55,815],
    [51,823],[55,824],[60,824],[66,824],[72,824],[77,824],[83,824],
    [88,823],[94,823],[99,823],[105,823],[111,823],[117,823],[123,823],
    [128,824],[134,824],[139,824],[144,825],[150,826],[156,827],[162,828],
    [168,830],[175,831],[181,833],[188,833],[194,834],[201,834],[206,832],
    [212,829],[217,826],[222,824],[224,818],[226,813],[221,810],[216,808],
    [210,805],[205,803]],
  farWing: [[176,846],[181,844],[187,843],[192,841],[198,842],[203,843],[208,844],
    [214,845],[218,848],[223,850],[228,853],[232,856],[227,858],[221,860],
    [216,862],[211,862],[206,862],[200,861],[195,861],[189,862],[182,863],
    [176,864],[171,866],[166,867],[160,868],[155,870],[150,870],[147,872],
    [152,867],[157,863],[164,858],[167,849],[171,848]],
  nearWing: [[210,817],[216,815],[221,812],[227,810],[232,810],[238,809],[244,808],
    [249,808],[255,809],[260,810],[266,812],[272,813],[277,815],[282,818],
    [288,820],[293,823],[298,825],[304,828],[310,830],[316,832],[322,835],
    [327,838],[331,840],[336,843],[330,846],[325,850],[320,852],[314,854],
    [309,856],[303,858],[298,860],[293,862],[287,863],[282,865],[276,866],
    [271,868],[266,870],[260,872],[255,873],[250,875],[244,877],[239,880],
    [233,882],[228,884],[224,887],[219,890],[214,892],[208,894],[202,897],
    [196,899],[191,902],[185,904],[180,907],[176,907],[172,907],[176,903],
    [176,897],[181,892],[193,889],[198,885],[202,881],[205,872],[210,866],
    [214,860],[217,854],[218,848],[219,842],[216,836],[213,829],[212,823]],
  upperBill: [[427,704],[432,700],[440,693],[445,689],[450,687],[452,688],[449,691],[442,697],
    [437,704],[433,711]],
  jaw: [[430,708],[436,701],[445,692],[448,690],[446,694],[442,700],[439,707],[437,714],
    [433,717]],
  insect: [[433,691],[434,685],[439,684],[442,688],[448,688],[451,692],[453,698],
    [459,701],[463,705],[456,705],[454,707],[456,714],[456,718],[454,723],
    [451,724],[447,718],[444,717],[443,711],[441,707],[438,704],[436,699]],
};
function smooth(a, b, n) {
  const s = Math.max(0, Math.min(1, (n-a)/(b-a)));
  return s*s*(3-2*s);
}

export function buildRobin(THREE, texture, { width = SOURCE_WIDTH, height = SOURCE_HEIGHT } = {}) {
  const group = new THREE.Group();
  group.name = 'European Robin · closed textured volumes';
  const track = [];
  const materials = [];
  const relief = new Map();
  const statistics = { closedVolumes: 0, triangles: 0 };

  // All source coordinates are converted via a single uniform world scale.
  const scaleX = width / SOURCE_WIDTH, scaleY = height / SOURCE_HEIGHT;
  const world = (x, y, z) => new THREE.Vector3(x*scaleX/width-0.5, (height/2-y*scaleY)/width, z/SOURCE_WIDTH);
  const source = (x, y) => [x/SOURCE_WIDTH, 1-y/SOURCE_HEIGHT];
  const projected = new THREE.MeshBasicMaterial({
    map: texture, side: THREE.DoubleSide, toneMapped: false,
    // Minuscule overlap between the folded wing and shoulder should stay on top.
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
  });
  materials.push(projected);
  const litProjection = new THREE.MeshLambertMaterial({ map: texture, side: THREE.DoubleSide, toneMapped: false,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  relief.set(projected, litProjection);
  materials.push(litProjection);

  function add(name, geometry, material, pose) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    mesh.frustumCulled = false;
    group.add(mesh);
    const { position } = geometry.attributes;
    track.push({ mesh, material, original: position.array.slice(), pose });
    statistics.triangles += geometry.index ? geometry.index.count/3 : position.count/3;
    return geometry;
  }

  /** A closed near/far loft with a common rim and one pole per side. */
  function volume(name, outline, [cx, cy], zAtRim, front, back, pigment, pose) {
    const position = [], uv = [], indexes = [];
    const count = outline.length;
    function append(x, y, z) {
      position.push(...world(x,y,z));
      uv.push(...source(x,y));
      return position.length/3-1;
    }
    for (const [x,y] of outline) append(x,y,zAtRim);
    function buildSide(relief, backwards) {
      let previous = 0;
      for (const radial of [0.94, 0.82, 0.64, 0.42, 0.2]) {
        const current = position.length/3;
        for (const [x,y] of outline) {
          append(cx+(x-cx)*radial,cy+(y-cy)*radial,zAtRim+relief*Math.sqrt(1-radial*radial));
        }
        for (let k=0;k<count;k++) {
          const next = (k+1)%count;
          if (backwards) indexes.push(previous+k,previous+next,current+k,
            previous+next,current+next,current+k);
          else indexes.push(previous+k,current+k,previous+next,
            previous+next,current+k,current+next);
        }
        previous = current;
      }
      const pole = append(cx,cy,zAtRim+relief);
      for (let k=0;k<count;k++) {
        const next = (k+1)%count;
        if (backwards) indexes.push(previous+k,previous+next,pole);
        else indexes.push(previous+k,pole,previous+next);
      }
    }
    buildSide(front,false);
    const faceCount = indexes.length;
    buildSide(-back,true);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(position,3));
    geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    geometry.setIndex(indexes);
    geometry.addGroup(0,faceCount,0);
    geometry.addGroup(faceCount,indexes.length-faceCount,1);
    geometry.computeVertexNormals();
    const far = new THREE.MeshBasicMaterial({color:pigment,side:THREE.DoubleSide,toneMapped:false});
    const litFar = new THREE.MeshLambertMaterial({ color: pigment, side: THREE.DoubleSide, toneMapped: false });
    relief.set(far, litFar);
    materials.push(far, litFar);
    statistics.closedVolumes++;
    add(name,geometry,[projected,far],pose);
    return {geometry,faceCount};
  }

  const rotate = (x,y,cx,cy,angle) => {
    const c = Math.cos(angle), s = Math.sin(angle);
    return [cx+(x-cx)*c-(y-cy)*s,cy+(x-cx)*s+(y-cy)*c];
  };
  function shoulder(x,y,z,state) {
    const weight = smooth(346,402,x)*(1-smooth(750,801,y));
    const [px,py] = rotate(x,y,...HEAD_PIVOT,0.30*state.head*weight);
    const swivel = .41 * state.swivel * weight;
    const neckX = HEAD_PIVOT[0], neckZ = 30;
    const turnedX = neckX + Math.cos(swivel)*(px-neckX) + Math.sin(swivel)*(z-neckZ);
    const turnedZ = neckZ - Math.sin(swivel)*(px-neckX) + Math.cos(swivel)*(z-neckZ);
    const belly = Math.exp(-(((x-310)/85)**2+((y-843)/50)**2))*(1-weight);
    return [turnedX, py - state.lift*(weight*18 + belly*6) + state.breath*belly*4.4,
      turnedZ + state.breath*belly*4.1];
  }

  volume('tail · feather silhouette',parts.tail,[121,808],6,10,6,0x5b4d37,(x,y,z,state) => {
    const [px,py] = rotate(x,y,...TAIL_PIVOT,0.145*state.tail);
    return [px,py,z+0.8*state.tail];
  });
  volume('far wing',parts.farWing,[195,854],7,9,5,0x50462f,shoulder);
  const body = volume('head, torso and breast',parts.body,[302,823],14,60,49,0x6d6146,shoulder);
  volume('folded near wing',parts.nearWing,[246,852],26,20,14,0x594b33,shoulder);
  volume('upper bill',parts.upperBill,[438,700],21,3.2,3,0x423b2e,shoulder);
  volume('lower mandible',parts.jaw,[437,706],23,3,2.7,0x473b2e,(x,y,z,state) => {
    const [px,py] = rotate(x,y,...JAW_HINGE,0.31*state.beak);
    return shoulder(px,py,z,state);
  });
  volume('illustrated prey at bill',parts.insect,[448,704],19,2.3,1.8,0x96905c,shoulder);

  function tube(name,path,radius) {
    const curve = new THREE.CatmullRomCurve3(path.map(([x,y,z])=>world(x,y,z)));
    const geometry = new THREE.TubeGeometry(curve,Math.max(6,path.length*4),radius/SOURCE_WIDTH,6,false);
    const pos = geometry.attributes.position;
    const uv = geometry.attributes.uv;
    for (let i=0;i<pos.count;i++) uv.setXY(i,pos.getX(i)+0.5,0.5+pos.getY(i)*width/height);
    add(name,geometry,projected);
  }
  // The near leg keeps its grip throughout the cycle. Toes curl around the twig.
  tube('near tarsus',[[283,913,29],[282,918,25],[293,929,21],[317,947,22],[335,960,24]],3);
  tube('near toes wrapping twig',[[333,960,24],[338,960,24],[343,964,25],[347,975,18],[349,987,11]],2);
  tube('rear toe wrapping twig',[[338,962,25],[329,964,24],[327,971,19],[330,976,13],[335,978,8]],1.4);
  tube('far leg',[[300,914,7],[304,925,9],[317,938,11],[333,951,13],[344,962,10]],2.4);

  // Interpolate the actual front mesh at the eye so the eyelid remains on the head.
  const bodyPoints = body.geometry.attributes.position, bodyFaces = body.geometry.index;
  function surfaceDepth(x,y) {
    const point = world(x,y,0);
    for (let i=0;i<body.faceCount;i+=3) {
      const a=bodyFaces.getX(i), b=bodyFaces.getX(i+1), c=bodyFaces.getX(i+2);
      const ax=bodyPoints.getX(a), ay=bodyPoints.getY(a);
      const bx=bodyPoints.getX(b), by=bodyPoints.getY(b);
      const cx=bodyPoints.getX(c), cy=bodyPoints.getY(c);
      const den=(by-cy)*(ax-cx)+(cx-bx)*(ay-cy);
      if (Math.abs(den)<1e-14) continue;
      const u=((by-cy)*(point.x-cx)+(cx-bx)*(point.y-cy))/den;
      const v=((cy-ay)*(point.x-cx)+(ax-cx)*(point.y-cy))/den;
      if (u>=0 && v>=0 && u+v<=1) {
        return (u*bodyPoints.getZ(a)+v*bodyPoints.getZ(b)+(1-u-v)*bodyPoints.getZ(c))*SOURCE_WIDTH;
      }
    }
    return 19;
  }
  const lidPoints=[], lidUV=[], lidIndex=[];
  for (let i=0;i<20;i++) {
    const angle=i*Math.PI/10;
    const x=419+6.6*Math.cos(angle), y=724+8.8*Math.sin(angle);
    lidPoints.push(...world(x,y,surfaceDepth(x,y)+1.4));
    lidUV.push(...source(x-10,y+3));
    if (i>1) lidIndex.push(0,i-1,i);
  }
  const lid = new THREE.BufferGeometry();
  lid.setAttribute('position',new THREE.Float32BufferAttribute(lidPoints,3));
  lid.setAttribute('uv',new THREE.Float32BufferAttribute(lidUV,2));
  lid.setIndex(lidIndex);
  const lidMesh = add('blink · painted eyelid',lid,projected,(x,y,z,state)=>{
    const closed = 716+(y-716)*Math.max(0.03,state.blink);
    return shoulder(x,closed,surfaceDepth(x,closed)+1.5,state);
  });

  function update({breath=0,blink=0,head=0,swivel=0,lift=0,beak=0,tail=0}={}) {
    const state={breath,blink,head,swivel,lift,beak,tail};
    for (const {mesh,original,pose} of track) {
      if (!pose) continue;
      if (mesh.geometry===lidMesh) {
        mesh.visible=blink>0.04;
        if (!mesh.visible) continue;
      }
      const position=mesh.geometry.attributes.position;
      for(let index=0;index<position.count;index++) {
        const i=index*3;
        const x=(original[i]+0.5)*SOURCE_WIDTH;
        const y=(height/2-original[i+1]*width)/scaleY;
        const z=original[i+2]*SOURCE_WIDTH;
        const [px,py,pz]=pose(x,y,z,state);
        position.setXYZ(index,px/SOURCE_WIDTH-0.5,(height/2-py*scaleY)/width,pz/SOURCE_WIDTH);
      }
      position.needsUpdate=true;
    }
  }
  function setRelief(enabled) {
    for (const { mesh, material } of track) {
      mesh.material = enabled ? (Array.isArray(material) ? material.map(base => relief.get(base)) : relief.get(material)) : material;
    }
  }
  function dispose() {
    for (const {mesh} of track) mesh.geometry.dispose();
    for (const material of materials) material.dispose();
    group.clear();
    track.length=0;
  }
  update();
  return { group, update, setRelief, dispose, statistics };
}

/**
 * An optional short perch for the isolated comparison. Hybrid mode retains
 * Gould & Richter's illustrated branch in the matching environment layer.
 */
export function buildRobinPerch(THREE, texture, {width=SOURCE_WIDTH,height=SOURCE_HEIGHT}={}) {
  const path=[[306,907,-5],[318,928,-5],[328,951,-5],[339,974,-7],
    [350,996,-8],[374,1022,-10],[403,1045,-13],[425,1065,-14]];
  const curve=new THREE.CatmullRomCurve3(path.map(([x,y,z])=>new THREE.Vector3(
    x/SOURCE_WIDTH-.5,(.5-y/SOURCE_HEIGHT)*height/width,z/SOURCE_WIDTH)));
  const geo=new THREE.TubeGeometry(curve,36,13/SOURCE_WIDTH,10,false);
  const positions=geo.attributes.position, uv=geo.attributes.uv;
  for (let i=0;i<positions.count;i++) {
    uv.setXY(i,positions.getX(i)+.5,.5+positions.getY(i)*width/height);
  }
  const material=new THREE.MeshBasicMaterial({map:texture,toneMapped:false});
  const mesh=new THREE.Mesh(geo,material);
  mesh.name='Twig beneath toe grip · isolated comparison';
  return {mesh,dispose() {geo.dispose(); material.dispose();}};
}
