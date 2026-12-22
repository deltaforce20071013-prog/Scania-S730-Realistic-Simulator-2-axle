import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const MODEL_URL='https://github.com/deltaforce20071013-prog/Scania-S730-Realistic-Simulator-2-axle/releases/download/v1.0.0/scania_s730_2-axle_2016.glb';
const host=document.querySelector('#game');
const scene=new THREE.Scene(); scene.background=new THREE.Color(0x9bb5c8); scene.fog=new THREE.Fog(0x9bb5c8,90,420);
const camera=new THREE.PerspectiveCamera(70,innerWidth/innerHeight,.1,1000);
const renderer=new THREE.WebGLRenderer({antialias:true,powerPreference:'high-performance'});
renderer.setPixelRatio(Math.min(devicePixelRatio,1.5)); renderer.setSize(innerWidth,innerHeight); renderer.shadowMap.enabled=true; renderer.shadowMap.type=THREE.PCFSoftShadowMap; host.appendChild(renderer.domElement);
scene.add(new THREE.HemisphereLight(0xffffff,0x53606a,2));
const sun=new THREE.DirectionalLight(0xffffff,2.2); sun.position.set(-40,80,30); sun.castShadow=true; scene.add(sun);
// 500 x 500 metre terrain with rolling hills and three connected road surfaces.
function terrainHeight(x,z){
 return 1.8*Math.sin(x*.018)*Math.cos(z*.016)
      +1.1*Math.sin((x+z)*.027)
      +0.65*Math.cos(x*.043-z*.031);
}
const terrainGeo=new THREE.PlaneGeometry(500,500,160,160);
terrainGeo.rotateX(-Math.PI/2);
const tp=terrainGeo.attributes.position;
for(let i=0;i<tp.count;i++){const x=tp.getX(i),z=tp.getZ(i);tp.setY(i,terrainHeight(x,z));}
terrainGeo.computeVertexNormals();
const ground=new THREE.Mesh(terrainGeo,new THREE.MeshStandardMaterial({color:0x596b50,roughness:1}));
ground.receiveShadow=true;scene.add(ground);
const roadMats={
 asphalt:new THREE.MeshStandardMaterial({color:0x303438,roughness:.94}),
 gravel:new THREE.MeshStandardMaterial({color:0x77766b,roughness:1}),
 dirt:new THREE.MeshStandardMaterial({color:0x806044,roughness:1})
};
function buildRoad(points,width,kind){
 const curve=new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(p[0],terrainHeight(p[0],p[1])+.16,p[1])));
 const divisions= Math.max(100,points.length*45), verts=[],uv=[],indices=[];
 for(let i=0;i<=divisions;i++){
  const t=i/divisions, p=curve.getPoint(t), tangent=curve.getTangent(t).normalize();
  const side=new THREE.Vector3(-tangent.z,0,tangent.x).normalize();
  const left=p.clone().addScaledVector(side,width/2),right=p.clone().addScaledVector(side,-width/2);
  left.y=terrainHeight(left.x,left.z)+.18;right.y=terrainHeight(right.x,right.z)+.18;
  verts.push(left.x,left.y,left.z,right.x,right.y,right.z);uv.push(0,t*12,1,t*12);
  if(i<divisions){const a=i*2;indices.push(a,a+2,a+1,a+1,a+2,a+3);}
 }
 const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(verts,3));geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));geo.setIndex(indices);geo.computeVertexNormals();
 const mesh=new THREE.Mesh(geo,roadMats[kind]);mesh.receiveShadow=true;mesh.castShadow=false;scene.add(mesh);
 if(kind==='asphalt'){
  const marks=[];
  for(let i=0;i<divisions;i+=18){const p=curve.getPoint(i/divisions),q=curve.getPoint(Math.min(1,(i+8)/divisions));marks.push(p,q);}
  const lineGeo=new THREE.BufferGeometry().setFromPoints(marks);
  const line=new THREE.LineSegments(lineGeo,new THREE.LineBasicMaterial({color:0xe9e3c9}));line.position.y=.08;scene.add(line);
 }
}
// Main winding asphalt circuit, a narrower gravel mountain route, and a dirt connector.
buildRoad([[0,18],[0,-35],[24,-70],[72,-95],[118,-135],[130,-185],[92,-224],[30,-230],[-35,-205],[-92,-165],[-118,-112],[-92,-65],[-42,-32],[0,18]],12,'asphalt');
buildRoad([[24,-70],[-28,-105],[-88,-105],[-145,-72],[-198,-28],[-218,28],[-190,72]],8,'gravel');
buildRoad([[72,-95],[112,-48],[164,-12],[194,42],[176,104],[126,150],[62,180],[8,154],[-24,112]],7,'dirt');
buildRoad([[-92,-65],[-142,-28],[-154,32],[-120,82],[-70,108],[-24,112]],7,'gravel');
const truck=new THREE.Group();scene.add(truck);
let model=null, wheels=[], speed=0, steer=0, throttle=0, braking=0, gear='N', yaw=0;
let fppEnabled=false, fppEye=new THREE.Vector3(0,2.2,-2.2), fppLookYaw=0, fppPitch=0, dragPointer=null;
const loader=new GLTFLoader();
loader.load(MODEL_URL,g=>{
 model=g.scene; model.scale.setScalar(1); model.position.set(0,0,0); model.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;if(/wheel|tire|shina/i.test(o.name))wheels.push(o);}});
 truck.add(model);
 const originalBox=new THREE.Box3().setFromObject(model); const originalSize=originalBox.getSize(new THREE.Vector3()); const center=originalBox.getCenter(new THREE.Vector3());
 model.position.x-=center.x; model.position.z-=center.z; model.position.y-=originalBox.min.y;
 // Keep model dimensions intact; adjust only if source export is unusually large/small.
 const maxDim=Math.max(originalSize.x,originalSize.y,originalSize.z); if(maxDim>18||maxDim<2)model.scale.setScalar(8/maxDim);
 // Estimate the driver's eye point from the finished model bounds.
 const cabinBox=new THREE.Box3().setFromObject(model); const cabinSize=cabinBox.getSize(new THREE.Vector3());
 fppEye.set(cabinBox.min.x+cabinSize.x*0.29, cabinBox.min.y+cabinSize.y*0.70, cabinBox.min.z+cabinSize.z*0.24);
 // Set each live mirror camera relative to the loaded truck's measured dimensions.
 const mw=cabinSize.x, mh=cabinSize.y, ml=cabinSize.z;
 for(const mc of mirrorCameras){
  const id=mc.userData.id;
  if(id==='mirrorFront'){mc.userData.pos.set(0,mh*.62,-ml*.43);mc.userData.dir.set(0,-.72,-1.35);}
  if(id==='mirrorRight'){mc.userData.pos.set(mw*.52,mh*.59,-ml*.20);mc.userData.dir.set(1.15,-.62,-1.05);}
  if(id==='mirrorLeftMain'){mc.userData.pos.set(-mw*.53,mh*.68,-ml*.18);mc.userData.dir.set(-1.45,-.04,1.55);}
  if(id==='mirrorRightMain'){mc.userData.pos.set(mw*.53,mh*.68,-ml*.18);mc.userData.dir.set(1.45,-.04,1.55);}
  if(id==='mirrorBlind'){mc.userData.pos.set(mw*.53,mh*.54,ml*.06);mc.userData.dir.set(1.1,-.42,1.65);}
 }
 document.querySelector('#loadText').textContent='Scania yuklandi';
 finishLoading();
},xhr=>{if(xhr.total){const p=Math.min(99,Math.round(xhr.loaded/xhr.total*100));document.querySelector('#barFill').style.width=p+'%';document.querySelector('#percent').textContent=p+'%';}},err=>{const detail=(err&&err.message)?err.message:(err&&err.type)?err.type:String(err||'Noma’lum xato');document.querySelector('#loadText').textContent='GLB xatosi: '+detail;document.querySelector('#percent').textContent='XATO';console.error('GLTFLoader xatosi:',err);});
function finishLoading(){document.querySelector('#barFill').style.width='100%';document.querySelector('#percent').textContent='100%';setTimeout(()=>document.querySelector('#loading').style.display='none',500);}
const chase=new THREE.Vector3(0,5,11), look=new THREE.Vector3(0,1.8,0);
const mirrorDefs=[
 ['mirrorFront',new THREE.Vector3(0,2.7,-3),new THREE.Vector3(0,-.8,-12),58],
 ['mirrorRight',new THREE.Vector3(1.4,2.5,0),new THREE.Vector3(7,-1,-5),58],
 ['mirrorLeftMain',new THREE.Vector3(-1.4,2.8,0),new THREE.Vector3(-12,1,8),65],
 ['mirrorRightMain',new THREE.Vector3(1.4,2.8,0),new THREE.Vector3(12,1,8),65],
 ['mirrorBlind',new THREE.Vector3(1.5,2.2,1),new THREE.Vector3(8,-.5,1),65]
];
const mirrorCameras=mirrorDefs.map(([id,pos,dir,fov])=>{const c=new THREE.PerspectiveCamera(fov,1.65,.1,250);c.userData={id,pos,dir};return c;});
document.querySelectorAll('.mirror').forEach(el=>el.addEventListener('click',()=>{
 const wasOpen=el.classList.contains('expanded');
 document.querySelectorAll('.mirror.expanded').forEach(m=>m.classList.remove('expanded'));
 if(!wasOpen)el.classList.add('expanded');
}));
addEventListener('keydown',e=>{if(e.key==='Escape')document.querySelectorAll('.mirror.expanded').forEach(m=>m.classList.remove('expanded'));});
function updateMirrorCameras(){
 for(const c of mirrorCameras){
  const p=c.userData.pos.clone().applyAxisAngle(new THREE.Vector3(0,1,0),yaw).add(truck.position);
  const d=c.userData.dir.clone().applyAxisAngle(new THREE.Vector3(0,1,0),yaw);
  c.position.copy(p);c.lookAt(p.clone().add(d));
  const el=document.getElementById(c.userData.id),r=el.getBoundingClientRect();
  c.aspect=Math.max(.5,r.width/Math.max(1,r.height));c.updateProjectionMatrix();
 }
}
function bindHold(id,fn){const el=document.getElementById(id);const on=e=>{e.preventDefault();fn(true)};const off=e=>{e.preventDefault();fn(false)};el.addEventListener('pointerdown',on);['pointerup','pointercancel','pointerleave'].forEach(t=>el.addEventListener(t,off));}
bindHold('gas',v=>throttle=v?1:0);bindHold('brake',v=>braking=v?1:0);bindHold('left',v=>steer=v?-1:(steer<0?0:steer));bindHold('right',v=>steer=v?1:(steer>0?0:steer));
document.querySelectorAll('[data-gear]').forEach(b=>b.addEventListener('click',()=>gear=b.dataset.gear));
const viewButton=document.getElementById('viewToggle');
viewButton.addEventListener('click',()=>{fppEnabled=!fppEnabled;fppLookYaw=0;fppPitch=0;viewButton.textContent=fppEnabled?'TPP':'FPP';});
// Drag on the game view to look around while in FPP.
renderer.domElement.addEventListener('pointerdown',e=>{if(!fppEnabled)return;dragPointer={id:e.pointerId,x:e.clientX,y:e.clientY};renderer.domElement.setPointerCapture(e.pointerId);});
renderer.domElement.addEventListener('pointermove',e=>{if(!fppEnabled||!dragPointer||dragPointer.id!==e.pointerId)return;const dx=e.clientX-dragPointer.x,dy=e.clientY-dragPointer.y;dragPointer.x=e.clientX;dragPointer.y=e.clientY;fppLookYaw-=dx*0.004;fppPitch=THREE.MathUtils.clamp(fppPitch-dy*0.003,-0.55,0.45);});
for(const ev of ['pointerup','pointercancel'])renderer.domElement.addEventListener(ev,e=>{if(dragPointer&&dragPointer.id===e.pointerId)dragPointer=null;});
let last=performance.now();
function animate(now){requestAnimationFrame(animate);const dt=Math.min((now-last)/1000,.04);last=now;
 const ratio=gear==='R'?-1:gear==='N'?0:1;const gearMax=gear==='1'?7:gear==='2'?14:gear==='3'?23:gear==='4'?32:gear==='5'?42:gear==='6'?55:gear==='R'?8:0;
 if(throttle&&ratio)speed+=throttle*10*ratio*dt;else speed*=Math.max(0,1-(braking?4:0.45)*dt);
 if(braking)speed*=Math.max(0,1-3.5*dt);
 speed=THREE.MathUtils.clamp(speed,-8,gearMax||55);
 if(Math.abs(speed)>.15){yaw+=steer*dt*speed*.018;truck.position.x+=Math.sin(yaw)*speed*dt;truck.position.z-=Math.cos(yaw)*speed*dt;truck.rotation.y=yaw;}
 wheels.forEach(w=>{w.rotation.x+=speed*dt*1.8;});
 if(fppEnabled){
  const eye=fppEye.clone().applyAxisAngle(new THREE.Vector3(0,1,0),yaw).add(truck.position);
  camera.position.copy(eye);
  const forward=new THREE.Vector3(Math.sin(yaw+fppLookYaw),Math.sin(fppPitch),-Math.cos(yaw+fppLookYaw));
  camera.lookAt(eye.clone().add(forward));
 }else{const target=truck.position.clone().add(new THREE.Vector3(0,1.6,0));const offset=chase.clone().applyAxisAngle(new THREE.Vector3(0,1,0),yaw);camera.position.copy(truck.position).add(offset);camera.lookAt(target);}
 document.querySelector('#speed').textContent=Math.round(Math.abs(speed)*3.6)+' km/h';document.querySelector('#gear').textContent=gear;
 renderer.setScissorTest(false);renderer.setViewport(0,0,innerWidth,innerHeight);renderer.clear();renderer.render(scene,camera);
 updateMirrorCameras();renderer.setScissorTest(true);
 for(const c of mirrorCameras){
  const el=document.getElementById(c.userData.id),r=el.getBoundingClientRect();
  if(r.width<2||r.height<2)continue;
  const x=r.left,y=innerHeight-r.bottom,w=r.width,h=r.height;
  renderer.setViewport(x,y,w,h);renderer.setScissor(x,y,w,h);renderer.clearDepth();renderer.render(scene,c);
 }
 renderer.setScissorTest(false);
}
requestAnimationFrame(animate);
addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);});
