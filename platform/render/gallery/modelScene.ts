import * as T from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { fetchModel } from '../../core/glb';

type Shape='lampe'|'sculpture'|'glb';
const metal=(color:string,roughness=.29,metalness=.48)=>new T.MeshStandardMaterial({color,roughness,metalness});

function lamp(paint:T.Material){
  const root=new T.Group();
  const brass=metal('#e6c690',.24,.87), rubber=metal('#211f27',.55,.18);
  const warm=new T.MeshStandardMaterial({color:'#fff1d0',emissive:'#ffbd64',emissiveIntensity:1.55});
  function add(shape:T.BufferGeometry,material:T.Material,y:number,z=0){
    const part=new T.Mesh(shape,material);
    part.position.set(0,y,z);root.add(part);return part;
  }
  function turned(profile:number[][],material:T.Material){
    add(new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),96),material,0);
  }
  turned([[0,-1.1],[.62,-1.1],[.645,-1.08],[.645,-.94],[.62,-.91],[.3,-.89],[.17,-.87],[.11,-.81],[.09,-.72],[.09,.61],[0,.61]],paint);
  add(new T.CylinderGeometry(.61,.6,.04,80),rubber,-1.115);
  add(new T.CylinderGeometry(.65,.65,.025,96),brass,-.96);
  add(new T.CylinderGeometry(.102,.102,.056,48),brass,-.66);
  add(new T.CylinderGeometry(.16,.11,.14,48),brass,.395);
  turned([[0,.44],[.89,.44],[.96,.452],[.98,.49],[.963,.56],[.91,.67],[.81,.8],[.67,.915],[.5,1.005],[.26,1.07],[0,1.09]],paint);
  turned([[0,.27],[.32,.28],[.61,.326],[.84,.39],[.92,.454],[0,.454]],warm);
  add(new T.TorusGeometry(.95,.018,10,96),brass,.454).rotation.x=Math.PI/2;
  add(new T.CylinderGeometry(.073,.073,.02,36),brass,-.89,.44);
  // Recessed charging socket on the rear edge.
  add(new T.BoxGeometry(.265,.093,.025),brass,-1.023,-.637);
  add(new T.BoxGeometry(.218,.061,.03),rubber,-1.023,-.64);
  add(new T.BoxGeometry(.145,.013,.032),brass,-1.023,-.641);
  return root;
}

function release(root:T.Object3D) {
  root.traverse(node=>{
    if(!(node instanceof T.Mesh || node instanceof T.Line || node instanceof T.Points))return;
    node.geometry.dispose();
    for(const m of Array.isArray(node.material)?node.material:[node.material]){
      for(const value of Object.values(m))if(value instanceof T.Texture)value.dispose();
      m.dispose();
    }
  });
}

export async function mountObject(canvas:HTMLCanvasElement, shape:Shape, src:string, signal:AbortSignal) {
  const scene=new T.Scene(),group=new T.Group();
  const paint=metal('#ad72ff',.23,.54);
  scene.add(group);
  if(shape==='glb'){
    const [{GLTFLoader},bytes]=await Promise.all([import('three/examples/jsm/loaders/GLTFLoader.js'),fetchModel(src,signal)]);
    const manager=new T.LoadingManager();
    manager.setURLModifier(url=>{if(!url.startsWith('blob:'))throw Error('Ressource externe');return url});
    const result=await new GLTFLoader(manager).parseAsync(bytes,'');
    group.add(result.scene);
  }else if(shape==='lampe')group.add(lamp(paint));
  else group.add(new T.Mesh(new T.TorusKnotGeometry(.78,.255,220,36,2,3),paint));
  const bounds=new T.Box3().setFromObject(group);
  const radius=bounds.getBoundingSphere(new T.Sphere()).radius;
  if(signal.aborted || !Number.isFinite(radius) || radius<=0){release(group); throw Error('Objet vide')}
  group.children[0].position.sub(bounds.getCenter(new T.Vector3()));
  group.scale.setScalar((shape==='lampe'?1.61:1.29)/radius);
  const camera=new T.PerspectiveCamera(33,1,.05,60);
  camera.position.set(0,.84,5.25);
  camera.lookAt(0,0,0);
  const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'low-power'});
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1,1.75));
  renderer.toneMapping=T.ACESFilmicToneMapping;
  const pmrem=new T.PMREMGenerator(renderer),room=new RoomEnvironment();
  const env=pmrem.fromScene(room,.05);
  scene.environment=env.texture;room.dispose();pmrem.dispose();
  const key=new T.DirectionalLight('#fff4e8',2.4),edge=new T.DirectionalLight('#c4ddff',2.9);
  key.position.set(-4,6,3);edge.position.set(3,3,-4);scene.add(key,edge);
  const draw=(angle:number,color:string)=>{
    paint.color.set(color);group.rotation.y=angle;
    renderer.render(scene,camera);
  };
  return {
    draw,
    resize(){
      const w=canvas.clientWidth,h=canvas.clientHeight;
      if(!w||!h)return;
      renderer.setSize(w,h,false);camera.aspect=w/h;
      camera.zoom=Math.min(1,camera.aspect);camera.updateProjectionMatrix();
    },
    dispose(){release(scene);paint.dispose();env.dispose();renderer.dispose()},
  };
}
