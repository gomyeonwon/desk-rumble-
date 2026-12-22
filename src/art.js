import * as T from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
export const colors=['#ff5416','#268dff','#c4ec38','#b17aff','#ffbd08','#ff3d69']
const ink='#19212c',steel='#546074',white='#f6eee0',black='#090e17'
const cache=new Map()
function cached(id,make){if(!cache.has(id))cache.set(id,make());return cache.get(id)}
function material(c){return c.isMaterial?c:cached(c,()=>new T.MeshStandardMaterial({color:c,roughness:c===steel?.3:.46,metalness:c===steel?.52:.08}))}
export function group(parent,x=0,y=0,z=0){
 const a=new T.Group();parent?.add(a);a.position.set(x,y,z);return a
}
function mesh(p,g,c,x,y,z){
 const a=new T.Mesh(g,material(c));a.position.set(x,y,z);a.castShadow=a.receiveShadow=true;p.add(a);return a
}
const box=(p,c,x,y,z,w,h,d,r=.02)=>mesh(p,cached('b'+[w,h,d,r],()=>r?new RoundedBoxGeometry(w,h,d,1,r):new T.BoxGeometry(w,h,d)),c,x,y,z)
const ball=(p,c,x,y,z,w,h=w,d=w)=>{const a=mesh(p,cached('s',()=>new T.SphereGeometry(1,14,9)),c,x,y,z);a.scale.set(w,h,d);return a}
function cyl(p,c,x,y,z,r,h,axis='y',top=r){
 const a=mesh(p,cached('c'+[r,h,top],()=>new T.CylinderGeometry(top,r,h,16)),c,x,y,z)
 if(axis==='x')a.rotation.z=-Math.PI/2
 if(axis==='z')a.rotation.x=Math.PI/2
 return a
}
function texture(w,h,paint){
 const c=document.createElement('canvas');c.width=w;c.height=h;paint(c.getContext('2d'),w,h)
 const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;return t
}
function decal(p,label,x,y,z,w,h,c=white){
 const m=cached(label+c,()=>new T.MeshStandardMaterial({transparent:true,map:texture(256,128,g=>{
 g.fillStyle=c;g.font='italic 1000 116px Arial';g.textAlign='center';g.fillText(label,128,105,245)
 })}))
 return mesh(p,cached('l'+[w,h],()=>new T.PlaneGeometry(w,h)),m,x,y,z)
}
// Batch rigid pieces, keeping articulated joints independent.
export function batch(root){
 const sets=new Map()
 root.updateWorldMatrix(true,true)
 const inv=root.matrixWorld.clone().invert()
 root.traverse(o=>{
 if(!o.isMesh)return
 const paint=o.material, combine=paint.isMeshStandardMaterial&&!paint.map&&paint.metalness<.3
 const m=combine?cached('vertices',()=>new T.MeshStandardMaterial({vertexColors:true,roughness:.46})):paint
 let a=sets.get(m)||[];sets.set(m,a)
 let g=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone()
 if(combine){
 const count=g.attributes.position.count, rgb=new Float32Array(count*3)
 for(let i=0;i<count;i++)paint.color.toArray(rgb,3*i)
 g.setAttribute('color',new T.BufferAttribute(rgb,3))
 }
 a.push(g.applyMatrix4(inv.clone().multiply(o.matrixWorld)))
 })
 root.clear()
 for(let [m,a] of sets){const g=mergeGeometries(a);g.userData.owned=true;mesh(root,g,m,0,0,0)}
}
export function toy(parent,id,skin=0){
 const c=colors[skin],root=group(parent),torso=group(root),head=group(root,0,.85,0),arms=[],legs=[]
 const glow=cached('glow',()=>new T.MeshBasicMaterial({color:'#a1ffff'}))
 box(torso,ink,0,.235,0,.51,.55,.37,.11)
 box(torso,c,0,.32,.02,.59,.38,.42,.09)
 box(torso,black,0,.05,0,.53,.105,.39)
 box(torso,steel,0,.056,.206,.18,.09,.045)
 decal(torso,'0'+(id+1),0,.32,.235,.37,.21)
 cyl(torso,steel,0,.54,0,.16,.16)
 box(torso,steel,0,.34,-.23,.38,.35,.15)
 box(head,c,0,0,0,.85,.638,.66,.16)
 box(head,ink,0,-.024,.187,.814,.46,.39,.145)
 box(head,black,0,-.027,.243,.77,.386,.32,.135)
 for(let s of [-1,1]){
 const eye=box(head,glow,s*.157,-.02,.404,.089,.159,.018,.009);eye.rotation.z=s*-.13
 cyl(head,ink,s*.416,0,0,.201,.077,'x')
 cyl(head,steel,s*.46,0,0,.166,.041,'x')
 cyl(head,c,s*.493,0,0,.135,.051,'x')
 cyl(head,ink,s*.52,0,0,.061,.009,'x')
 box(head,steel,s*.526,0,0,.008,.022,.081).rotation.x=.6
 box(head,white,s*.22,.318,0,.054,.008,.38)
 const arm=group(root,s*.345,.377,0);arms.push(arm)
 ball(arm,steel,0,0,0,.108)
 box(arm,c,s*.049,-.066,0,.21,.245,.29,.073)
 cyl(arm,ink,s*.062,-.2,0,.081,.16)
 ball(arm,steel,s*.062,-.232,0,.094)
 box(arm,c,s*.06,-.34,.032,.235,.218,.256,.052)
 box(arm,ink,s*.06,-.459,.062,.243,.185,.265,.067)
 box(arm,ink,-s*.042,-.431,.17,.115,.127,.111,.04)
 const leg=group(root,s*.154,0,0);legs.push(leg)
 cyl(leg,steel,0,-.127,0,.085,.24)
 ball(leg,ink,0,-.164,0,.114)
 box(leg,c,0,-.247,.04,.242,.193,.321,.052)
 box(leg,black,0,-.338,.042,.264,.082,.354,.03)
 box(leg,steel,0,-.236,.204,.131,.046,.011)
 }
 if(id===0||id===3){
 cyl(head,ink,.272,.394,-.104,.026,.29)
 ball(head,id===0?white:c,.272,.544,-.104,.059)
 }else if(id===1||id===5){
 for(let i=-1;i<=1;i++)box(head,c,i*.13,.365,0,.08,.157,.34)
 }else box(head,ink,0,.256,.177,.94,.099,.53,.044)
 for(let i=0;i<3;i++)box(head,ink,-.064+i*.064,-.278,.314,.033,.04,.018)
 for(let a of [torso,head,...arms,...legs])batch(a)
 return {root,arms,legs,head}
}
export function prop(parent,k){
 const a=group(parent)
 if(k==='ball')ball(a,white,0,0,0,.33)
 if(k==='orange'){ball(a,'#ff8700',0,0,0,.65);ball(a,'#417b31',.11,.63,0,.19,.048,.1)}
 if(k==='pencil'){
 cyl(a,'#ffb208',0,0,0,.096,1.58,'x');cyl(a,'#e6bf90',.89,0,0,.096,.22,'x',.018);cyl(a,ink,1.017,0,0,.028,.07,'x',0)
 cyl(a,steel,-.84,0,0,.099,.14,'x');cyl(a,'#ff7171',-.97,0,0,.095,.125,'x')
 }
 if(k==='eraser'){box(a,'#ff7867',0,0,0,.84,.34,.48,.055);box(a,'#265399',-.065,0,0,.445,.35,.49);decal(a,'DR',-.07,0,.249,.356,.21)}
 if(k==='phone'){box(a,steel,0,0,0,.92,.18,1.72,.08);box(a,black,0,.081,0,.89,.046,1.68);box(a,'#41819c',0,.105,0,.8,.008,1.51);box(a,black,0,.115,-.69,.26,.016,.07)}
 if(k==='book'){box(a,white,0,0,0,2.27,.38,1.65);for(let y of [-.21,.21])box(a,'#ac3024',0,y,0,2.36,.061,1.72);box(a,'#ac3024',0,0,.82,2.36,.48,.09);decal(a,'MECHANICS',0,0,.87,1.92,.31)}
 if(k==='mug'){
 cyl(a,white,0,0,0,.447,1.1,'y',.48);cyl(a,'#351d16',0,.551,0,.428,.008)
 mesh(a,cached('handle',()=>new T.TorusGeometry(.298,.073,10,24)),white,.467,0,0);decal(a,'DR',0,0,.47,.46,.28,ink)
 }
 if(k==='duck'){
 ball(a,'#ffcb00',0,-.21,0,1,.75,1);ball(a,'#ffcb00',0,.46,.27,.665)
 for(let s of [-1,1]){ball(a,black,.317*s,.59,.827,.077);ball(a,'#ffb200',s*.84,-.155,0,.231,.354,.629)}
 ball(a,'#ff5b00',0,.367,.935,.36,.146,.304)
 }
 batch(a);return a
}
export function desk(scene){
 const a=group(scene)
 const grain=texture(2048,1024,(g,w,h)=>{
 g.fillStyle='#ae7450';g.fillRect(0,0,w,h)
 for(let i=0;i<32000;i++){
 g.strokeStyle=Math.random()<.5?'#39170a14':'#ffde9918';g.beginPath()
 let x=Math.random()*w,y=Math.random()*h
 g.moveTo(x,y);g.quadraticCurveTo(x-100,y+Math.sin(y/30)*6,x-Math.random()*440,y+Math.random()*4);g.stroke()
 }
 for(let i=0;i<9;i++){g.fillStyle='#38211924';g.fillRect(0,i*128,w,2)}
 })
 box(a,new T.MeshStandardMaterial({map:grain,roughness:.66}),0,-.35,0,14,.7,8.5,.085)
 box(a,ink,0,-.691,0,13.88,.16,8.37)
 for(let s of [-1,1])for(let t of [-1,1]){
 box(a,'#ffc047',s*6.53,.006,t*3.98,.51,.009,.052)
 box(a,'#ffc047',s*6.76,.005,t*3.74,.052,.009,.52)
 cyl(a,steel,s*6.63,.002,t*3.815,.062,.01)
 box(a,ink,s*6,-3,t*3,.62,5,.62)
 }
 box(a,'#24303b',0,-5.5,0,70,1,50)
 box(a,'#253744',0,3,-9,50,18,1)
 box(a,'#354959',0,-.5,-6,30,.7,3)
 box(a,ink,0,2.8,-6.5,8.4,4.8,.38,.14)
 box(a,'#356277',0,2.8,-6.29,8,4.31,.08)
 for(let i=0;i<9;i++)box(a,i%3?'#53839a':'#ebb660',-2.4+i%3*.28,1.1+i*.25,-6.23,1+Math.random(),.087,.02)
 box(a,ink,0,.08,-5.31,6,.29,1.32)
 for(let j=0;j<3;j++)for(let i=0;i<15;i++)box(a,i===0?'#e24c17':j%2?steel:'#768594',i*.382-2.67,.258,-5.7+j*.375,.344,.15,.335)
 for(let s of [-1,1]){
 cyl(a,ink,s*5,.64,-5.51,.61,1.61)
 for(let i=0;i<6;i++)cyl(a,[white,'#df4833',steel,'#fdba29'][i%4],s*5+i*.115-.3,1.53,-5.45,.083,2+Math.random()).rotation.z=(3-i)*.139
 for(let j=0;j<4;j++)box(a,[ink,white,steel,'#b9502f'][j],s*9,-1.7+j*.52,0,3,.506,6).rotation.y=.04*j
 }
 batch(a)
}
