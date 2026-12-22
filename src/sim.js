import {PointToPointConstraint,World,Body,Vec3,Box,Sphere,Material,ContactMaterial} from 'cannon-es'
export const dt=1/60, X=7,Z=4.25
export const names=['YOU','BOLT','DASH','HEX','TANK','GLITCH']
// half extents, mass, friction, bounce
export const specs={pencil:[1.04,.096,.096,.36,.26,.2],eraser:[.42,.17,.24,.63,.8,.15],ball:[.33,.33,.33,.18,.15,.89],phone:[.46,.09,.86,1.45,.17,.1],mug:[.48,.56,.48,1.7,.45,.19],book:[1.18,.24,.86,3,.55,.12],duck:[1,1,1,2.6,.18,.7],orange:[.65,.65,.65,1.2,.35,.48]}
const rand=(a,b)=>a+Math.random()*(b-a),pick=a=>a[Math.floor(Math.random()*a.length)]
const dist=(p,q)=>Math.hypot(q.x-p.x,q.z-p.z)
const nearest=(p,a)=>a.sort((u,v)=>dist(p,u)-dist(p,v))[0]
export class Match{
 constructor(bot=false){
 this.bot=bot;this.world=new World({gravity:new Vec3(0,-21,0),allowSleep:true})
 this.time=0;this.next=4;this.events=[];this.all=[];this.players=[]
 this.floor=new Body({material:new Material(),shape:new Box(new Vec3(X,.35,Z)),position:new Vec3(0,-.35,0)})
 this.floor.collisionFilterGroup=2;this.world.addBody(this.floor)
 for(let i=0;i<6;i++){
 let a=i*Math.PI/3
 this.players.push(this.add('toy',5*Math.sin(a),.55,2.65*Math.cos(a),i))
 }
 ;['ball','eraser','pencil','phone','mug','pencil','ball'].forEach((k,i)=>this.add(k,[-3,2,-1,5.18,-5.2,3.3,1][i]+rand(-.2,.2),.8,[0,1.9,1.5,0,0,-.2,-1.6][i]))
 }
 add(kind,x,y,z,id){
 const toy=kind==='toy',[w,h,d,m,f,b]=specs[kind]||[.37,.37,.37,1,.02,.03]
 const body=new Body({mass:m,material:new Material({friction:f,restitution:b}),position:new Vec3(x,y,z),fixedRotation:toy,allowSleep:!toy,angularDamping:.35})
 if(toy){for(let height of [0,.49])body.addShape(new Sphere(w),new Vec3(0,height,0))}
 else{
 body.addShape(w===h?new Sphere(w):new Box(new Vec3(w,h,d)))
 body.quaternion.setFromEuler(0,rand(-3,3),0)
 }
 this.world.addContactMaterial(new ContactMaterial(body.material,this.floor.material,{friction:f,restitution:b}))
 this.world.addBody(body)
 const p={body,kind,id,toy,h,at:body.position,v:body.velocity,get x(){return this.at.x},get z(){return this.at.z},dx:0,dz:id===0?-1:1,hp:100,stun:0,cd:0,immune:0,swing:0,stride:0,think:0,ax:0,az:0}
 body.entity=p;this.all.push(p)
 if(toy)body.addEventListener('collide',({body:other,contact})=>{
 if(p.dead||p.owner||p.immune>0||!other.entity||other.entity.owner)return
 const speed=Math.abs(contact.getImpactVelocityAlongNormal())
 if(speed>6.8&&other.entity.source!==p){
 const k=Math.min(16,speed*Math.sqrt(other.mass))
 this.hit(p,p.x-other.position.x,p.z-other.position.z,k*.62,k*1.7)
 }
 })
 return p
 }
 release(p,power=0){
 const q=p.hold;if(!q)return
 p.hold=q.owner=null;q.body.collisionResponse=true;q.body.wakeUp()
 q.v.set(p.dx*power, power?(q.toy?2.6:-1.2):0,p.dz*power)
 q.body.angularVelocity.set(p.dz*7,3,-p.dx*7)
 q.source=p;q.safe=.38
 if(q.toy)this.hit(q,p.dx,p.dz,power,power?14:0)
 if(power)this.events.push(['throw',p])
 }
 // Add lightweight pendulums only during knockdowns. They collide with the
 // table, while the torso resolves fighter and projectile impacts.
 ragdoll(p,on){
 if(on===!!p.joints)return
 if(!on){
 for(let joint of p.joints){
 this.world.removeConstraint(joint)
 this.world.removeBody(joint.bodyB)
 }
 p.joints=null;return
 }
 p.joints=[]
 for(const arms of [true,false])for(const side of [-1,1]){
 let pivot=new Vec3(side*(arms?.345:.154),arms?.377:0,0)
 let end=new Vec3(0,arms?.39:.244,0)
 const limb=new Body({mass:.045,shape:new Sphere(.104),collisionFilterMask:2,angularDamping:.74})
 p.body.pointToWorldFrame(pivot.vsub(end),limb.position)
 limb.velocity.copy(p.v);limb.velocity.y+=side*2
 limb.quaternion.copy(p.body.quaternion)
 this.world.addBody(limb)
 const joint=new PointToPointConstraint(p.body,pivot,limb,end,14)
 p.joints.push(joint);this.world.addConstraint(joint)
 }
 }
 hit(q,x,z,k,damage){
 if(q.dead||q.owner)return
 this.release(q)
 let l=Math.hypot(x,z)||1
 k*=Math.min(1.15,.66+this.time*.017)
 q.hp-=damage;q.stun=.22+k*.028;q.immune=.32
 q.body.fixedRotation=false;q.body.updateMassProperties()
 q.v.set(x/l*k,Math.min(4,k*.38),z/l*k)
 q.body.angularVelocity.set(z/l*10,4,-x/l*10)
 this.events.push(['hit',q])
 }
 grab(p,target){
 if(p.dead){
 if(p.cd<=0&&!p.link){p.link=nearest(p,this.live.filter(q=>dist(p,q)<1.9));if(p.link){p.cd=6;p.hang=1.5}}
 return
 }
 if(p.stun>0||p.owner||p.cd>0)return
 if(p.hold){
 if(!p.hold.toy){
 const aim=nearest(p,this.live.filter(q=>q!==p&&!q.owner&&dist(p,q)<6&&
 ((q.x-p.x)*p.dx+(q.z-p.z)*p.dz)>.68*dist(p,q)))
 if(aim)this.face(p,aim.x-p.x,aim.z-p.z)
 }
 return this.release(p,10/Math.sqrt(p.hold.body.mass+.25))
 }
 const q=target||nearest(p,this.all.filter(q=>q!==p&&!q.dead&&!q.owner&&!q.hold&&q.body.mass<=2&&Math.abs(q.at.y-p.at.y)<1.3))
 if(!q||q===p||q.dead||q.owner||q.hold||dist(p,q)>1.54||q.body.mass>2||Math.abs(q.at.y-p.at.y)>1.3)return
 if(q.toy)this.ragdoll(q,false);p.hold=q;q.owner=p;p.grip=q.toy?1.35:7;q.body.collisionResponse=false;q.body.wakeUp()
 this.events.push(['grab',p])
 }
 strike(p){
 if(p.dead||p.owner||p.stun>0||p.cd>0)return
 if(p.hold?.toy)return this.release(p,7.3)
 p.cd=.58;p.swing=.24
 let range=p.hold?2.3:1.57
 let targets=this.all.filter(q=>!q.dead&&!q.owner&&q!==p&&dist(p,q)<range&&Math.abs(p.at.y-q.at.y)<1.5)
 const aim=nearest(p,targets.filter(q=>q.toy))
 if(aim)this.face(p,aim.x-p.x,aim.z-p.z)
 for(let q of targets){
 let x=q.x-p.x,z=q.z-p.z
 if(x*p.dx+z*p.dz<-.1)continue
 if(q.toy)this.hit(q,x,z,p.hold?7:4.45,p.hold?29:17)
 else{q.body.wakeUp();q.v.set(p.dx*8,3,p.dz*8);q.source=p;q.safe=.3}
 }
 this.events.push(['swing',p])
 }
 face(p,x,z){const l=Math.hypot(x,z);if(l>.05){p.dx=x/l;p.dz=z/l}}
 get live(){return this.players.filter(q=>!q.dead)}
 ai(p){
 p.think=rand(.13,.3)
 let q=nearest(p,this.live.filter(q=>q!==p&&q!==p.hold&&!q.owner))
 if(!q)q=p.hold||this.live.find(q=>q!==p)
 if(!q)return
 let d=dist(p,q),x=q.x-p.x,z=q.z-p.z
 if(p.id===2&&d<2.6&&d>1.4&&this.time<40){x=-x;z=-z}
 if(p.id===5&&d>1.8){x+=rand(-1.4,1.4);z+=rand(-1.4,1.4)}
 if(!p.hold&&d>1.65&&(p.id===3||Math.random()<.16)){
 let t=nearest(p,this.all.filter(t=>!t.toy&&!t.dead&&!t.owner&&t.body.mass<=2&&t.at.y<1.4&&dist(p,t)<4))
 if(t){x=t.x-p.x;z=t.z-p.z;if(dist(p,t)<1.4)this.grab(p,t)}
 }
 if(p.hold?.toy){
 let t=p.hold; x=Math.abs(p.x)>4?Math.sign(p.x):0;z=Math.sign(p.z)||1
 this.face(p,x,z)
 if(p.grip<.88)this.strike(p)
 }else if(p.hold&&d>2&&d<5&&Math.random()<.42){this.face(p,x,z);this.grab(p)}
 else if(d<(p.hold?2.1:1.46)&&Math.random()<(p.id===1?.76:.61)){
 if(!p.hold&&Math.random()<(p.id===4?.53:.18))this.grab(p,q)
 else this.strike(p)
 }
 if(Math.abs(p.x)>X-1||Math.abs(p.z)>Z-.85||this.time>50&&Math.hypot(p.x,p.z)>this.radius-.7){x=-p.x;z=-p.z}
 let l=Math.hypot(x,z)||1;p.ax=x/l;p.az=z/l
 }
 get radius(){return Math.max(.2,8-(this.time-45)*.32)}
 step(input={x:0,z:0}){
 if(this.done)return;this.events.length=0
 this.time+=dt;
 if(this.time>this.next){
 this.next+=this.time<16?4:2.35
 const t=pick(this.live),q=this.add(this.time>=12&&this.time<14?'duck':pick(this.time<12?['eraser','pencil','ball','phone']:['duck','book','orange','duck','mug']),t.x+rand(-1,1),7,t.z+rand(-1,1))
 q.v.set(-q.x*.38,-1,-q.z*.38);q.body.angularVelocity.set(2,3,1)
 }
 for(let p of this.all){
 if(p.safe>0&&(p.safe-=dt)<=0)p.source=null
 if(!p.toy){
 if(!p.owner&&(p.at.y<-3||this.time>45&&Math.hypot(p.x,p.z)>this.radius+1)){p.dead=true;this.world.removeBody(p.body)}
 continue
 }
 p.cd-=dt;p.swing-=dt;p.immune-=dt
 if(p.dead){
 if(p.link&&(p.link.dead||(p.hang-=dt)<0))p.link=null
 if(p.link){p.at.copy(p.link.at);p.at.y+=1.14}
 else if(!p.id){p.at.x=Math.max(-X,Math.min(X,p.x+input.x*dt*5));p.at.z=Math.max(-Z,Math.min(Z,p.z+input.z*dt*5));p.at.y=1}
 continue
 }
 if(p.owner)continue
 if(this.time>45&&Math.hypot(p.x,p.z)>this.radius)p.hp-=dt*32
 if(p.at.y<-.6||p.hp<=0){
 this.ragdoll(p,false);this.release(p);p.dead=true;p.link=null;p.rank=this.live.length+1;this.world.removeBody(p.body);this.events.push(['out',p]);continue
 }
 p.stun-=dt;this.ragdoll(p,p.stun>0);if(p.stun>0)continue
 if(!p.body.fixedRotation){
 p.body.fixedRotation=true;p.body.updateMassProperties();p.body.angularVelocity.setZero();p.body.quaternion.set(0,0,0,1)
 }
 if(p.id||this.bot){if((p.think-=dt)<=0)this.ai(p)}
 else {p.ax=input.x;p.az=input.z}
 if(p.swing<=0)this.face(p,p.ax,p.az)
 const speed=(p.id||this.bot?3.05:4.35)*(p.hold?.toy ? .72 : 1)*(this.players[0].link===p?.78:1)
 const drag=p.at.y<.54?.24:.035
 p.v.x+=(p.ax*speed-p.v.x)*drag;p.v.z+=(p.az*speed-p.v.z)*drag
 p.stride+=Math.hypot(p.v.x,p.v.z)*dt*4
 if(p.hold){
 let q=p.hold
 const reach=p.swing>0?1.14:.52
 q.at.set(p.x+p.dx*reach,p.at.y+(p.swing>0?.36:1.18)+q.h,p.z+p.dz*reach);q.v.setZero()
 if(!q.toy){q.body.angularVelocity.setZero();q.body.quaternion.setFromEuler(.1,Math.atan2(p.dx,p.dz)+p.swing*9,.18)}
 else q.body.angularVelocity.set(1,3,1)
 if((p.grip-=dt)<0)this.release(p,4)
 }
 }
 this.all=this.all.filter(p=>p.toy||!p.dead)
 this.world.step(dt)
 if(this.live.length<=1||this.time>=75){
 this.done=true
 const finalists=this.live.sort((a,b)=>b.hp-a.hp)
 finalists.forEach((p,i)=>p.rank=i+1);this.winner=finalists[0]
 }
 }
}
