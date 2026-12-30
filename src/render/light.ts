import { Area } from '../game/ids'
import * as T from 'three'
import { V, smooth } from '../game/math'
import { rgb, type Scenery } from './paint'
import type { Landscape } from '../ui/map'
import { bake, type Pools } from './pools'
import { RIGS } from '../game/blight'
import { Footfalls, type Weather } from '../world/weather'

// One swell for the sea, its foam, its spray and the wet line on the shore, so they all
// rise and fall together. It rolls in from the open water to the east.
const waves = /* glsl */ `
vec3 crest(vec2 p,vec2 d,float len,float a,float t,float ph){
  float k=6.2832/len,f=k*dot(d,p)-sqrt(9.8*k)*t+ph;
  return a*vec3(sin(f),k*d*cos(f));
}
vec3 swell(vec2 p,float t){
  return crest(p,vec2(-.8,-.6),27.,.3,t,0.)+crest(p,vec2(-.96,-.28),15.,.16,t,1.7)
    +crest(p,vec2(-.6,-.8),8.7,.09,t,4.1)+crest(p,vec2(-.99,.14),5.3,.045,t,2.3);
}
`
// One rain intensity for the pond, the bog and shallow puddles. Each cycle moves the
// impact to a different point, with the whole wave inside its cell, even at full size.
const raindrops = /* glsl */ `
uniform float rain;
vec2 rings(vec2 p){
  vec2 cell=floor(p);
  float cycle=clock*1.26+hash12(cell+2.8);
  vec2 id=cell+floor(cycle)*vec2(7.,13.);
  float age=fract(cycle);
  vec2 at=fract(p)-.5-(vec2(hash12(id+17.),hash12(id+3.3))-.5)*.32;
  float d=length(at);
  float k=(d-.275*age)/.029;
  float hit=smoothstep(0.,.18,rain-hash12(id+21.)*.82);
  float wave=-k*exp(-k*k)*smoothstep(0.,.09,age)*(1.-age)*hit;
  return at/max(d,.001)*wave;
}
`
const mist = /* glsl */ `
uniform vec3 fogColor;
uniform vec3 sun;
uniform float density;
uniform float clock;
uniform float interior;
uniform float well;
uniform float groundY;
float hash12(vec2 p){
  vec3 p3=fract(vec3(p.xyx)*.1031);
  p3+=dot(p3,p3.yzx+33.33);
  return fract((p3.x+p3.y)*p3.z);
}
float vnoise(vec2 p){
  vec2 a=floor(p),b=fract(p);
  b=b*b*(3.-2.*b);
  return mix(mix(hash12(a),hash12(a+vec2(1,0)),b.x),mix(hash12(a+vec2(0,1)),hash12(a+vec2(1,1)),b.x),b.y);
}
float haze(vec3 pos){
  float d=length(pos-cameraPosition);
  float band=sin(pos.x*.059+clock*.26+pos.z*.038)+sin(pos.z*.14-clock*.17);
  float low=1.-smoothstep(-4.,6.,pos.y-groundY+band);
  float f=d*density*(.87+low*.32+band*.034);
  return min(1.,1.-exp2(-f*f*1.37)+smoothstep(.86,1.,d/136.)*.09);
}
vec3 veil(vec3 albedo,vec3 pos,float amount){
  vec3 viewDir=normalize(pos-cameraPosition);
  float warm=pow(max(0.,dot(viewDir,sun)),5.)*(1.-interior);
  vec3 air=fogColor+vec3(.15,.083,.035)*warm+viewDir.y*vec3(.05,.08,.09)*(1.-interior);
  return mix(albedo,air,amount);
}
`
const vertex = /* glsl */ `
varying vec3 vN;
#ifdef GLASS
  varying float vWake;
#endif
varying vec3 vC;
varying vec3 vP;
varying vec3 vL;
varying vec3 vS;
varying vec3 vNl;
varying vec3 vAx;
varying vec3 vAy;
varying vec3 vAz;
varying float vShape;
varying vec3 vShore;
varying vec3 vO;
uniform float clock;
#ifdef USE_INSTANCING
  attribute float shape;
  #ifndef STAGE
    attribute vec4 dye;
  #endif
#else
  attribute vec3 color;
#endif
#ifdef FIELD
  attribute float flutter;
  attribute float mark;
  attribute vec3 shore;
#endif
uniform vec4 body;
#ifdef FIELD
  uniform vec4 rigs[RIGS];
#endif
void main(){
  vec3 norm=normal;
  vec4 p=vec4(position,1.);
  vL=position;
  vNl=normal;
  vS=vec3(1.);
  vAx=vec3(1.,0.,0.);
  vAy=vec3(0.,1.,0.);
  vAz=vec3(0.,0.,1.);
  vShape=3.;
  vShore=vec3(99.,0.,0.);
  #ifdef USE_INSTANCING
    mat3 m=mat3(instanceMatrix);
    vS=vec3(length(m[0]),length(m[1]),length(m[2]));
    vAx=m[0]/max(vS.x,.000001);
    vAy=m[1]/max(vS.y,.000001);
    vAz=m[2]/max(vS.z,.000001);
    vShape=shape;
    vO=(modelMatrix*vec4(instanceMatrix[3].xyz,1.)).xyz;
    norm=m*(norm/max(vec3(.0000001),vS*vS));
    #ifdef STAGE
    // A cable or a rail between the lens and the scavenger thins away, so it never bars the picture.
    if(body.w>.5 && shape>.5 && shape<1.5 && max(vS.x,vS.z)<.3 && vS.y>.35 && distance(vO,body.xyz)>1.4){
      vec3 sight=(body.xyz-cameraPosition)*.8,to=cameraPosition-vO;
      // Point by point along the short lengths a hanging cable is made of, so it tapers without a step.
      vec3 at=vO+vAy*(vS.y<3.?position.y*vS.y:clamp(dot(to,vAy),-.5*vS.y,.5*vS.y))-cameraPosition;
      float gap=length(at-sight*clamp(dot(at,sight)/dot(sight,sight),0.,1.));
      p.xz*=smoothstep(1.1,2.3,gap)*smoothstep(1.5,3.4,length(at));
    }
    #endif
    vC=instanceColor;
    #ifndef STAGE
      // Seams and embroidery move with the vertices of the cloth. Keep
      // the smooth shading of the other sculpted forms.
      if(shape>7.5){
        vC=mix(vC,dye.rgb,dye.a);
        vShape=1.;
      }
    #endif
    #ifdef STAGE
      // The growth's roots (marked in green, view.ts) lean out past what the lens is kept clear of. One that comes
      // between the lens and the scavenger, or the sight, thins away the same.
      if(vC.g>3.5){
        vC.g-=4.;
        if(body.w>.5){
          vec3 sight=body.xyz-cameraPosition,to=cameraPosition-vO;
          vec3 ahead=vec3(viewMatrix[0].z,viewMatrix[1].z,viewMatrix[2].z)*-length(sight);
          sight*=.85;
          vec3 at=vO+vAy*(vS.y<4.?position.y*vS.y:clamp(dot(to,vAy),-.5*vS.y,.5*vS.y))-cameraPosition;
          float gap=min(length(at-sight*clamp(dot(at,sight)/dot(sight,sight),0.,1.)),length(at-ahead*clamp(dot(at,ahead)/dot(ahead,ahead),0.,1.)));
          p.xz*=smoothstep(1.1,2.4,gap)*smoothstep(1.5,3.2,length(at));
        }
      }
    #endif
    p=instanceMatrix*p;
    #ifdef GLASS
      vWake=floor(vC.b*.25)/16.;
      vC.b=mod(vC.b,4.);
    #endif
  #else
    vC=color;
    vO=(modelMatrix*vec4(0.,0.,0.,1.)).xyz;
    #ifdef FIELD
      vShape=mark;
      vShore=shore;
      // The wind moves in broad fronts from the south-west, the way the thorns lean.
      // Only blade tips and the outside of a canopy carry a flutter weight.
      float gust=sin(p.x*.11+p.z*.07+clock*1.3)*.5+.5;
      float push=flutter*(.1+.26*gust+.09*sin(p.x*.9+p.z*.6+clock*3.1));
      float sway=flutter*(.06*gust+.05*sin(clock*2.3+p.x*.7));
      p.xz+=vec2(.8,-.6)*push+vec2(.6,.8)*sway;
      float risen=0.;
      if(mark>1.5 && mark<3.5)for(int i=0;i<RIGS;i++){
        // On drained land the blades lie flat and colourless; where the life has come back they stand taller than before.
        vec4 b=rigs[i];
        if(b.z<=0.)break;
        float d=distance(p.xz,b.xy);
        if(d>b.z)continue;
        float in1=smoothstep(b.z,b.z*.75,d),back=1.-smoothstep(b.w-3.,b.w,d);
        float grey=in1*(1.-back),lush=in1*back;
        risen=max(risen,lush);
        if(mark<2.5 && shore.y<1.5){
          p.y+=flutter*(.7*lush-1.15*grey);
          p.xz+=vec2(.8,-.6)*flutter*.7*grey;
        }
        vC=mix(vC,vec3(dot(vC,vec3(.3,.5,.2)))*vec3(1.02,.98,.95)*.9,grey*.92);
        vC=mix(vC,vC*vec3(1.05,1.3,.85)+vec3(.01,.03,0.),lush*.7);
      }
      // What waits folded in the ground (meadow.ts) stands up as the life reaches it.
      if(shore.y>1.5)p.y-=(shore.x+.06)*(1.-risen);
      if(mark>2.5)p.y+=flutter*.18*sin(clock*2.7+p.x*1.3+p.z*.9)*gust;
    #endif
  #endif
  p=modelMatrix*p;
  vP=p.xyz;
  vN=normalize(mat3(modelMatrix)*norm);
  gl_Position=projectionMatrix*viewMatrix*p;
}
`
const fragment =
  /* glsl */ `
varying vec3 vN;
#ifdef GLASS
  varying float vWake;
#endif
varying vec3 vC;
varying vec3 vP;
varying vec3 vL;
varying vec3 vS;
varying vec3 vNl;
varying vec3 vAx;
varying vec3 vAy;
varying vec3 vAz;
varying float vShape;
varying vec3 vShore;
varying vec3 vO;
uniform mat4 shadowSpace;
uniform sampler2DShadow depthField;
uniform float texel;
uniform vec3 ambient;
uniform vec3 key;
uniform vec3 trail;
uniform vec4 lampAt[LAMPS];
uniform vec3 lampTint[LAMPS];
// Indoors: the floor plan of the fixtures' light (rgb at half scale) and of wet floor (a),
// where it lies, and the room's polish, blinking, lamp height for reflections and lit air.
uniform sampler2D pools;
uniform vec4 poolSpace;
uniform vec4 room;
vec4 poolAt(vec2 p){
  return texture2D(pools,(p-poolSpace.xy)*poolSpace.zw);
}
` +
  mist +
  waves +
  raindrops +
  /* glsl */ `
float h13(vec3 p){
  p=fract(p*.1031);
  p+=dot(p,p.zyx+31.32);
  return fract((p.x+p.y)*p.z);
}
float grain(vec3 p){
  vec3 i=floor(p),f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(mix(h13(i),h13(i+vec3(1,0,0)),f.x),mix(h13(i+vec3(0,1,0)),h13(i+vec3(1,1,0)),f.x),f.y),
    mix(mix(h13(i+vec3(0,0,1)),h13(i+vec3(1,0,1)),f.x),mix(h13(i+vec3(0,1,1)),h13(i+vec3(1,1,1)),f.x),f.y),f.z);
}
// A rotated disc of taps gives a soft, slightly grainy edge instead of texel steps.
float cover(vec3 n) {
  vec4 p=shadowSpace*vec4(vP+n*.07,1.);
  p.xyz=p.xyz*.5+.5;
  vec2 edge=abs(p.xy-.5);
  float weight=1.-smoothstep(.4,.49,max(edge.x,edge.y));
  if(weight==0. || p.z>1. || p.z<0.)return 1.;
  float z=p.z-.0008;
  float turn=hash12(gl_FragCoord.xy)*6.2832;
  float s=0.;
  for(int i=0;i<8;i++){
    float a=turn+float(i)*2.39996;
    float r=sqrt((float(i)+.5)/8.)*SOFT*texel;
    // Each tap is compared and filtered in hardware, so the penumbra is a smooth ramp, not a dither.
    s+=texture(depthField,vec3(p.xy+vec2(cos(a),sin(a))*r,z));
  }
  return mix(1.,s*.125,weight);
}
// Painted turf. One layer of grass blades, each alone in its cell of the ground: a tapered stroke combed
// downwind, dark at the root and light at the tip, with bare cells between. Returns the blade's light (0 off it).
float blades(vec2 w,float size,float seed){
  vec2 q=vec2(dot(w,vec2(.6,.8)),dot(w,vec2(.8,-.6)))/size;
  q.x+=h13(vec3(floor(q.y),seed,3.))*.7;
  vec2 i=floor(q),f=fract(q);
  float r=h13(vec3(i,seed));
  if(r<.22)return 0.;
  float cx=.28+.44*h13(vec3(i,seed+1.));
  float len=.6+.4*h13(vec3(i,seed+2.));
  float t=f.y/len;
  float wide=.17*(1.-t*.92);
  float d=abs(f.x-cx-(t*t)*.3*(r-.6));
  return step(t,1.)*(1.-smoothstep(wide*.55,wide,d))*(.35+.65*t);
}
// Pebbles trodden into the trail: one flat stone in some cells, lit on one side.
float pebbles(vec2 w,float size){
  vec2 q=w/size,i=floor(q),f=fract(q);
  float r=h13(vec3(i,8.));
  if(r<.6)return 0.;
  vec2 c=vec2(.3+.4*h13(vec3(i,1.)),.3+.4*h13(vec3(i,2.)));
  vec2 d=(f-c)*vec2(1.,1.+r);
  float rad=.1+.16*h13(vec3(i,5.));
  return (1.-smoothstep(rad*.8,rad,length(d)))*(.55+.45*smoothstep(-rad,rad,d.x-d.y));
}
// Worked surfaces: a rendered wall that has lost its skin in patches to the coursed stone under it, with
// damp at the foot and rain running down it; and a slate roof, slate by slate, each its own tone and set a
// little differently to the light, a few gone, with lichen on the weather side. The wall is painted in world
// space and the roof in the slab's own, so one primitive carries a whole weathered face.
vec3 worked(vec3 c,inout vec3 n){
  #ifndef FIELD
  float seed=hash12(vO.xz*.713+vO.y*.37);
  vec3 q=vL*vS;
  if(vShape<5.5){
    if(abs(n.y)>.5)return c;
    // Laid in world space, along the wall, so butted pieces read as one wall.
    vec2 tn=normalize(vec2(-n.z,n.x));
    vec2 P=vec2(dot(vP.xz,tn),vP.y);
    float up=vShape<4.5?(vL.y+.5)*vS.y:9.;
    float broad=grain(vec3(P*.31,3.7));
    float mid=grain(vec3(P*1.25,7.2));
    float fine=grain(vec3(P*6.5,2.7));
    float loss=.5+(broad*.5+mid*.35+grain(vec3(P*3.1,6.6))*.15-.5)*1.35+.3*smoothstep(1.6,0.,up);
    float bare=smoothstep(.64,.7,loss);
    float edge=smoothstep(.57,.64,loss)*(1.-smoothstep(.66,.74,loss));
    // The stone beneath, laid in rough courses.
    float ry=P.y*3.9,row=floor(ry),fy=fract(ry);
    float bx=P.x*1.9+h13(vec3(row,4.,2.))*13.,bi=floor(bx),fx=fract(bx);
    float gap=min(min(fx/1.9,(1.-fx)/1.9),min(fy,1.-fy)/3.9);
    float joint=1.-smoothstep(.006,.034,gap);
    float tone=h13(vec3(bi,row,3.));
    vec3 stone=mix(vec3(.3,.31,.33),vec3(.58,.55,.5),tone);
    stone*=.84+.3*fine;
    stone=mix(stone,vec3(.4,.46,.32),smoothstep(.55,.8,grain(vec3(P*.9,3.)))*.4*smoothstep(1.8,0.,up));
    stone*=(1.-.55*joint)*(.9+.2*smoothstep(.55,.95,fy));
    // The render: stained, damp and green at the foot, streaked where the rain runs.
    vec3 skin=c*(.95+.08*mid)*(.98+.04*fine);
    // Old limewash goes patchy: a warmer coat here, grey and mildewed there.
    float wash=grain(vec3(P*.5,9.1));
    skin=mix(skin,skin*vec3(1.08,1.03,.9),smoothstep(.5,.75,wash)*.22);
    skin=mix(skin,vec3(.42,.46,.4)*(skin.g+.2),smoothstep(.6,.85,grain(vec3(P*.8,1.3)))*.1);
    float damp=smoothstep(1.3,0.,up)*(.35+.65*broad);
    skin*=1.-.14*damp;
    skin=mix(skin,vec3(.34,.4,.28)*(skin.g+.25),damp*.16*smoothstep(.3,.75,mid));
    float streak=grain(vec3(P.x*3.3+grain(vec3(P*.7,2.))*2.,P.y*.2,4.))*.65+grain(vec3(P.x*9.,P.y*.5,8.))*.35;
    skin*=1.-.1*smoothstep(.52,.8,streak);
    vec3 o=mix(skin,stone,bare);
    o*=1.-.3*smoothstep(.77,.9,loss)*bare;
    o+=edge*.06;
    return o;
  }
  if(vShape>6.5){
    // A spire: slates in courses up the slope, round the whole of it.
    float rows=(.5-vL.y)*vS.y/.32,row=floor(rows),fr=fract(rows);
    float cols=(atan(vL.z,vL.x)/6.2832+.5)*36.+row*.5,col=floor(cols),fc=fract(cols);
    float t=h13(vec3(col,row,seed*11.)),t2=h13(vec3(col,row,seed*3.+7.));
    vec3 s=c*(.7+.55*t);
    float lichen=smoothstep(.6,.82,grain(vec3(vL.x*9.+vL.z*5.,rows*.4,4.)));
    s=mix(s,vec3(.5,.55,.38)*(.35+.6*c.g),.4*lichen);
    s*=.84+.2*smoothstep(0.,.3,fr)*(1.-.5*smoothstep(.85,1.,fr));
    s*=1.-.22*(1.-smoothstep(.0,.06,fc))-.16*(1.-smoothstep(.0,.05,fr));
    s=mix(s,vec3(.075,.06,.065)*(.8+.4*t),step(.975,t2)*smoothstep(.04,.14,fc)*(1.-smoothstep(.86,.96,fc)));
    return s;
  }
  if(vNl.y<.5)return c;
  vec2 g=vec2(q.x,q.z)+seed*23.;
  float rows=g.x/.3,row=floor(rows),fr=fract(rows);
  float cols=(g.y+h13(vec3(row,seed*5.,2.))*.5)/.27,col=floor(cols),fc=fract(cols);
  float t=h13(vec3(col,row,seed*11.)),t2=h13(vec3(col,row,seed*3.+7.));
  vec3 s=c*(.7+.55*t);
  float lichen=smoothstep(.6,.82,grain(vec3(g*.55,4.)));
  s=mix(s,vec3(.5,.55,.38)*(.35+.6*c.g),.4*lichen*(.4+.6*smoothstep(.15,.5,abs(vL.x))));
  s*=.84+.2*smoothstep(0.,.3,fr)*(1.-.5*smoothstep(.85,1.,fr));
  s*=1.-.22*(1.-smoothstep(.0,.06,fc))-.16*(1.-smoothstep(.0,.05,fr));
  float gone=step(.972,t2)*smoothstep(.04,.14,fc)*(1.-smoothstep(.86,.96,fc));
  s=mix(s,vec3(.075,.06,.065)*(.8+.4*t),gone);
  n=normalize(n+vAx*(fr-.5)*.45+vAz*(t-.5)*.3+vAx*(t2-.5)*.25);
  return s;
  #else
  return c;
  #endif
}
#ifdef STAGE
// The rooms' own surfaces, painted on every broad face so no wall is one flat tone: plates of slightly different
// tone with a dark joint and a lit lower lip, bolts at their corners close by, grime run down from the joints, and one
// worn band of the room's own colour. It is laid along the wall in world space, so butted pieces read as one wall.
vec3 plated(vec3 c,float away,out float lift){
  lift=0.;
  vec3 f=abs(vNl);
  vec2 size=f.y>.5?vS.xz:f.x>.5?vS.zy:vS.xy;
  if(f.y>.5 || min(size.x,size.y)<1.6)return c;
  vec2 tn=normalize(vec2(-vN.z,vN.x)+vec2(1e-5));
  vec2 P=vec2(dot(vP.xz,tn),vP.y);
  bool ship=room.z>14. && room.z<16.,works=room.z>16.;
  vec2 lay=ship?vec2(5.2,3.4):works?vec2(3.4,2.6):vec2(4.2,2.2);
  vec2 q=P/lay;
  float row=floor(q.y);
  q.x+=h13(vec3(row,3.,1.))*.8;
  vec2 cell=floor(q),e=fract(q);
  float t=h13(vec3(cell,5.)),t2=h13(vec3(cell,9.));
  float broad=grain(vec3(P*.16,2.2)),mid=grain(vec3(P*vec2(1.1,.5),6.4));
  vec3 plate=ship?vec3(.2,.23,.42):works?vec3(.34,.25,.24):vec3(.18,.29,.34);
  // The walls were painted nearly black. The plates bring them up to where the light can shape them.
  c=mix(c,plate,.34+.22*t)*(.84+.34*broad);
  vec2 d=min(e,1.-e)*lay,px=max(fwidth(P),vec2(.002));
  float fade=1.-smoothstep(26.,60.,away);
  float joint=1.-min(smoothstep(.02,.035+px.x,d.x),smoothstep(.02,.035+px.y,d.y));
  float lip=(1.-smoothstep(.05,.09+px.y,e.y*lay.y))*(1.-joint);
  float grime=smoothstep(.5,.78,grain(vec3(P.x*2.6,P.y*.16,row)))*smoothstep(.1,.95,e.y);
  c*=1.-.24*grime-.12*smoothstep(.5,.75,mid);
  // A few plates have been replaced: paler, and newer.
  c=mix(c,c*1.32+.012,step(.88,t2));
  c*=1.-.55*joint*fade;
  c+=c*lip*.45*fade;
  vec2 b=d-vec2(.2);
  c*=1.-.4*(1.-smoothstep(.035,.055,length(b)))*(1.-smoothstep(9.,17.,away));
  // The band.
  float band=smoothstep(3.32,3.3-px.y,P.y)*smoothstep(3.0,3.02+px.y,P.y)*step(3.4,size.y);
  float worn=smoothstep(.36,.46,grain(vec3(P*vec2(1.7,4.),1.4))*.7+grain(vec3(P*7.,3.4))*.3);
  vec3 tint=ship?vec3(.78,.62,.3):works?vec3(.72,.3,.16):vec3(.3,.62,.6);
  c=mix(c,tint*.62,band*worn*.7);
  // Light washes up a wall from its foot.
  lift=smoothstep(9.,0.,P.y);
  return c;
}
// The floor's plates: each its own tone, some lifted out for a grating, some laid in quarters, all scuffed.
vec3 paved(vec3 c,vec2 w,float away){
  bool ship=room.z>14. && room.z<16.,works=room.z>16.;
  vec2 q=w/3.,cell=floor(q),e=fract(q);
  float t=h13(vec3(cell,4.)),t2=h13(vec3(cell,8.));
  float close=1.-smoothstep(18.,46.,away);
  float broad=grain(vec3(w*.09,5.1));
  c*=.86+.2*t+.18*(broad-.5);
  vec2 d=min(e,1.-e)*3.;
  // The lit lip on the near side of each joint.
  float lip=max(smoothstep(.09,.05,abs(e.x*3.-.075)),smoothstep(.09,.05,abs(e.y*3.-.075)));
  c+=c*lip*.13*close;
  if(ship){
    // Laid in darker and paler squares, with a thin gilt line set into some.
    c*=mix(.86,1.08,mod(cell.x+cell.y,2.));
    float ring=abs(max(abs(e.x-.5),abs(e.y-.5))-.36)*3.;
    float gilt=(1.-smoothstep(.02,.04+fwidth(w.x),ring))*step(.88,t2);
    c=mix(c,vec3(.72,.57,.28),gilt*.26*close);
  }else if(t2>.9){
    // A grating over the dark.
    float inside=smoothstep(.16,.2,min(d.x,d.y));
    float bar=works?e.x:e.y;
    float bars=abs(fract(bar*16.)-.5),wide=fwidth(bar*16.);
    float slot=mix(smoothstep(.2-wide,.2+wide,bars),.6,smoothstep(.3,1.,wide));
    c*=1.-inside*slot*.62;
  }else if(t2>.68){
    vec2 h=abs(e-.5)*3.;
    float cut=1.-smoothstep(.012,.03+fwidth(w.x),min(h.x,h.y));
    c*=1.-.3*cut*close;
    c*=.94+.12*h13(vec3(floor(q*2.),2.));
  }
  // Scuffs and, on the assembly floor, rust and old oil.
  float scuff=grain(vec3(w*vec2(2.3,.8),3.3))*.6+grain(vec3(w*6.,7.))*.4;
  c*=1.-.14*smoothstep(.52,.7,scuff)*close;
  if(works)c=mix(c,c*vec3(1.22,.84,.68),smoothstep(.55,.75,grain(vec3(w*.33,8.8)))*.6);
  return c;
}
#endif
#ifdef FIELD
uniform vec4 rigs[RIGS];
uniform vec3 high;
uniform vec4 footfall[2];
// The wet lane reflects the sky. Low hills cut into the horizon, and the sun
// breaks up where the wind and drops disturb the surface.
vec3 puddleLight(vec3 view,vec3 n,float shadow,float cloud){
  vec2 p=vP.xz;
  float near=1.-smoothstep(7.,17.,length(cameraPosition-vP));
  vec2 tip=vec2(0.);
  if(near>0.){
    tip=rings(p*1.46)*near;
    for(int i=0;i<2;i++){
      vec4 hit=footfall[i];
      float age=(clock-hit.z)*1.4;
      if(hit.w>0. && age>=0. && age<1.){
        vec2 delta=p-hit.xy;
        float d=length(delta);
        float k=(d-.06-.92*age)/.053;
        tip-=delta/max(.01,d)*k*exp(-k*k)*(1.-age)*hit.w;
      }
    }
  }
  vec3 water=normalize(vec3(n.x*.17+tip.x,1.,n.z*.17+tip.y));
  vec3 r=reflect(-view,water);
  float hill=.112+.04*sin(r.x*8.+r.z*5.);
  float hazePatch=vnoise(r.xz*5.3+clock*.035);
  vec3 sky=mix(fogColor*1.23,high*1.18,smoothstep(.25,.94,r.y));
  sky+=smoothstep(.43,.66,hazePatch)*vec3(.17,.16,.14);
  sky*=mix(.5,1.,smoothstep(hill-.055,hill+.05,r.y));
  float sunward=max(0.,dot(r,sun));
  float crest=dot(tip,sun.xz);
  return sky*(.78+.22*shadow)+key*shadow*cloud*pow(sunward,36.)*.55
    +vec3(1.04,1.18,1.24)*(max(crest,0.)*2.4+min(crest,0.)*.82);
}
// Land a harvester drains, and land that has come back: grey, cracked earth, then turf greener than it was, with
// flowers through it, and a bright edge between the two while it spreads.
vec3 stripped(vec3 c,vec2 w,float up,float away,float path,out float spill){
  spill=0.;
  for(int i=0;i<RIGS;i++){
    vec4 b=rigs[i];
    if(b.z<=0.)break;
    float d=distance(w,b.xy);
    if(d>b.z+4.)continue;
    float rag=(grain(vec3(w*.33,2.9))-.5)*7.+(grain(vec3(w*1.7,6.1))-.5)*1.6;
    float in1=smoothstep(b.z,b.z*.8,d+rag);
    float back=1.-smoothstep(b.w-1.6,b.w,d+rag*.3);
    float grey=in1*(1.-back),lush=in1*back;
    if(grey>.001){
      vec2 q=w*.66+vec2(grain(vec3(w*.7,3.)),grain(vec3(w*.7,8.)))*.45;
      vec2 cell=floor(q),f=fract(q);
      float d1=9.,d2=9.;
      for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){
        vec2 o=vec2(float(x),float(y));
        float e=length(o+vec2(h13(vec3(cell+o,1.)),h13(vec3(cell+o,2.)))-f);
        if(e<d1){d2=d1;d1=e;}else d2=min(d2,e);
      }
      float crack=.75*(1.-smoothstep(.015,.055,d2-d1))*(1.-smoothstep(18.,48.,away))*smoothstep(.7,.95,in1);
      vec3 ash=mix(vec3(.4,.385,.4),vec3(.52,.5,.49),grain(vec3(w*.5,4.4)))*(.9+.2*grain(vec3(w*5.,1.)));
      ash*=1.-.55*crack;
      c=mix(c,ash,grey*.93);
    }
    if(lush>.001){
      lush*=1.-path;
      c=mix(c,mix(c*vec3(1.02,1.2,.82),vec3(.36,.56,.22)*(.86+.28*grain(vec3(w*.9,3.1))),.5),lush*.8);
      // Flowers: one in some cells, each a pale head or a gold or pink one.
      vec2 q=w/.52,cell=floor(q);
      float r=h13(vec3(cell,21.));
      vec2 at=vec2(.25+.5*h13(vec3(cell,22.)),.25+.5*h13(vec3(cell,23.)));
      float drift=smoothstep(.42,.6,grain(vec3(w*.24,13.)));
      float head=(1.-smoothstep(.1,.15,length(fract(q)-at)))*step(.62,r)*drift*smoothstep(9.,17.,away)*(1.-smoothstep(24.,46.,away));
      vec3 bloom=r>.92?vec3(.93,.55,.68):r>.8?vec3(.98,.82,.35):vec3(.96,.95,.88);
      c=mix(c,bloom,head*lush*step(.7,up));
    }
    if(b.w>0. && b.w<b.z+6.)spill+=in1*exp(-pow((d+rag*.3-b.w)/.75,2.));
  }
  return c;
}
// Turf by itself, before any trodden earth is laid over it.
vec3 sward(vec3 c,float up,vec2 w,float away,out float stroke,out float fine,out float blade){
  // Painted ground: grass in separate blades close by, in tufts farther off and in broad flat patches of
  // light and dark turf beyond that, every edge crisp, as a brush lays it.
  float broad=grain(vec3(w*.06,1.7));
  stroke=grain(vec3(w.x*.42+w.y*.19,w.y*1.25-w.x*.27,3.1));
  fine=grain(vec3(w*2.6,5.3));
  // The blades do not stand in rows: the ground they are drawn on is pulled about, and they thin out in places.
  vec2 wb=w+vec2(grain(vec3(w*.31,4.)),grain(vec3(w*.31,9.)))*1.5;
  float thick=smoothstep(.5,.68,grain(vec3(w*.21,6.3)));
  float nearBlade=max(blades(wb,.26,1.),blades(wb*1.13+3.7,.21,5.)*.8)*(1.-smoothstep(14.,30.,away))*thick;
  float tuftBlade=max(blades(wb,.85,9.),blades(wb*1.21+11.3,.7,13.)*.85)*smoothstep(8.,20.,away)*(1.-smoothstep(55.,110.,away))*thick;
  blade=max(nearBlade,tuftBlade);
  float sunny=smoothstep(.5,.62,broad+(stroke-.5)*.3+(fine-.5)*.12+(blade-.3)*.1);
  float deep=smoothstep(.54,.68,grain(vec3(w*.33,7.7))+(stroke-.5)*.25+(fine-.5)*.2+(blade-.3)*.12);
  c=mix(c,c*vec3(1.19,1.09,.76),sunny*.58);
  c*=1.-.17*deep;
  c*=.94+.26*blade;
  // Where the hill steepens towards rock (bluffs.ts) the turf wears thin over the earth.
  c=mix(c,vec3(.33,.29,.23)*(.85+.3*fine),smoothstep(.86,.74,up+(stroke-.5)*.12)*.6);
  return c;
}
// The roll of the light over it, where t is how trodden it is.
vec3 hummocks(vec3 c,inout vec3 n,vec2 w,float t){
  float up=n.y;
  // The turf is not flat: soft hummocks that the light rolls across, lit on the crown, dark in the hollow.
  vec2 hw=w*.5;
  float hu=grain(vec3(hw+vec2(.08,0.),12.3))-grain(vec3(hw-vec2(.08,0.),12.3));
  float hv=grain(vec3(hw+vec2(0.,.08),12.3))-grain(vec3(hw-vec2(0.,.08),12.3));
  n=normalize(n+vec3(hu,0.,hv)*1.1*(1.-t*.8)*smoothstep(.55,.9,up));
  c*=1.+.07*(hu*.8+hv*-.6)*(1.-t*.8);
  return c;
}
#endif
void main(){
  vec3 n=normalize(vN);
  vec3 c=vC;
  float glow=0.,front=0.,flood=0.,edgeLight=0.;
  float mistiness=haze(vP);
  vec3 pool=vec3(0.);
  if(c.r>1.5){
    c.r-=2.;
    glow=1.-mistiness;
    #ifdef STAGE
      if(interior>.5){
        // Small status lights: most hold steady, some blink slowly, a few flicker with traffic.
        float id=hash12(vO.xz*.731+vO.y*1.37);
        float k=1.;
        if(max(vS.x,max(vS.y,vS.z))<2.){
          float slow=step(.3,fract(clock*(.3+id*.9)+id*13.));
          float quick=step(.5,hash12(vec2(floor(clock*(5.+id*4.)),id*91.)));
          k=mix(1.,id<.22?mix(.4,1.,slow):id<.3?mix(.5,1.,quick):1.,room.y);
        }
        // Light runs up the living growth like blood.
        if(c.r>.8 && c.r>c.g*1.75)k*=.72+.28*sin(vP.y*.9-clock*2.2+id*6.);
        c*=k;
        glow*=k;
      }
    #endif
  }else{
    #ifndef FIELD
      // Painted wear on every part: a mottled coat, lighter towards the top, and
      // a rounded, slightly worn edge on boxes that picks up the light.
      vec3 q=vL*vS;
      float worn=0.;
      if(vShape<.5 || (vShape>5.5 && vShape<6.5)){
        vec3 d=(.5-abs(vL))*vS;
        float r=clamp(.22*min(vS.x,min(vS.y,vS.z)),.012,.085);
        vec3 w=(1.-smoothstep(vec3(0.),vec3(r),d))*(1.-abs(vNl));
        vec3 side=sign(vL);
        n=normalize(n+.95*(vAx*w.x*side.x+vAy*w.y*side.y+vAz*w.z*side.z));
        worn=max(w.x,max(w.y,w.z));
      }
      if(vShape<3.5 || (vShape>5.5 && vShape<6.5)){
        float coat=grain(q*1.9+vS.yzx*2.7)*.62+grain(q*6.1)*.38;
        c*=.9+.19*coat;
        c*=mix(.88,1.07,clamp(vL.y+.5,0.,1.));
      }
      c+=worn*.04;
      if(vShape>3.5)c=worked(c,n);
    #else
      if(vShape<1.5){
        vec2 w=vP.xz;
        float away=length(vP-cameraPosition),stroke,fine,blade;
        c=sward(c,n.y,w,away,stroke,fine,blade);
        float t=smoothstep(.47,.53,vShape+(stroke-.5)*.44+(fine-.5)*.26+(blade-.25)*.16);
        c=hummocks(c,n,w,t);
        float stone2=pebbles(w,.42)*step(.6,grain(vec3(w*.4,3.3)))*(1.-smoothstep(16.,38.,away));
        // Trodden earth: mottled at every size with no one patch standing out, scuffed and gritty close by.
        float grit=grain(vec3(w*15.,2.2)),scuff=grain(vec3(w.x*1.7+w.y*.9,w.y*1.4-w.x*.8,8.4));
        vec3 earth2=trail*(.89+.09*stroke+.1*scuff+.04*fine);
        earth2*=1.-(.06*smoothstep(.5,.8,grit)-.04*smoothstep(.45,.2,grit))*(1.-smoothstep(6.,18.,away));
        // Tufts of turf stand in it here and there, more towards its edges.
        t*=1.-smoothstep(.62,.7,scuff+(fine-.5)*.3)*(1.-smoothstep(.75,1.,vShape))*.8;
        earth2=mix(earth2,mix(vec3(.3,.3,.31),vec3(.62,.6,.55),stone2),step(.01,stone2)*.8);
        c=mix(c,earth2,t);
        c=stripped(c,w,n.y,away,t,front);
        // Rain darkens bare soil first. Only the flatter patches hold water.
        // Reuse the scuffs and grit of the trail so the edge follows its texture.
        if(rain>0. && t>0. && away<42.){
          float damp=rain*t*(1.-smoothstep(.1,.65,vShore.z))*smoothstep(.1,.55,vShore.x)
            *(1.-smoothstep(27.,42.,away));
          float dip=vnoise(w*.66+6.1)+.33*(stroke-.5)+.2*(scuff-.5)+.18*(fine-.5);
          float level=dip+.29*rain+.075*(grit-.5);
          float shallow=smoothstep(.975,.997,n.y);
          float water=smoothstep(.817,.851,level)*shallow;
          float soaked=smoothstep(.5,.77,level);
          c*=1.-damp*(.1+.24*soaked+.12*water);
          flood=sqrt(damp)*(.085*soaked+water*.91);
          edgeLight=water*(1.-smoothstep(.85,.885,level))*damp;
        }
        // The waterline: shingle and a wet swash line on the coast, and dark damp ground round the pools.
        float above=vShore.x;
        if(above<2.5){
          if(vShore.y>.5){
            float h=swell(w,clock).x;
            float sand=smoothstep(1.7,.7,above)*(1.-t);
            c=mix(c,mix(vec3(.5,.48,.43),vec3(.33,.34,.37),smoothstep(.3,.7,fine)),sand*.75);
            float dry=above-h-.12;
            c*=1.-.42*smoothstep(.55,0.,dry);
            float lap=smoothstep(.12,.0,abs(dry-.04))*smoothstep(.3,.6,stroke);
            c=mix(c,vec3(.84,.88,.86),lap*.8);
          }else{
            c*=1.-.45*smoothstep(0.,-.25,above);
          }
        }
      }else if(vShape>5.5){
        // Hawthorn bark, worn along the grain with pale lichen on the windward side.
        float near=1.-smoothstep(8.,29.,length(vP-cameraPosition));
        float knot=grain(vP*4.);
        float groove=grain(vP*vec3(24.,2.8,24.)+knot*.8);
        float fleck=grain(vP*23.);
        float cleft=smoothstep(.22,.42,groove+.14*(fleck-.5));
        c*=1.+near*((groove-.5)*.56-.28*(1.-cleft)+.22*(fleck-.5));
        float moss=smoothstep(.62,.75,knot*.47+fleck*.39+groove*.14);
        c=mix(c,vec3(.6,.62,.47),near*moss*(.32+.46*max(0.,dot(n,vec3(-.8,.0,.6)))));
      }else if(vShape>4.5){
        // The hills' own rock: broad planes of tone laid with a flat brush, upright runnels, and the beds as thin
        // dark seams, all soft enough that the hill reads as one mass.
        float away=length(vP-cameraPosition);
        // The mark runs from 4.6, where the ground is still all turf, to 5.4 on bare rock (field.ts).
        float s1,s2,s3,bare=(vShape-4.6)/.8;
        vec3 lawn=n,sod=c;
        if(bare<.92){
          sod=sward(c,n.y,vP.xz,away,s1,s2,s3);
          sod=hummocks(sod,lawn,vP.xz,0.);
        }
        vec3 q=vP*vec3(.42,.1,.42);
        float broad=grain(vP*.055+2.),run=grain(q),fine=grain(vP*vec3(1.6,.8,1.6)+7.);
        float near=1.-smoothstep(40.,130.,away);
        // The runnels turn the light a little, worked out from how they change across the picture.
        vec3 sx=dFdx(vP),sy=dFdy(vP),r1=cross(sy,n),r2=cross(n,sx);
        float det=dot(sx,r1);
        vec3 bump=sign(det)*(dFdx(run)*r1+dFdy(run)*r2);
        n=normalize(max(abs(det),1e-6)*n-bump*.8*near);
        float green=smoothstep(.0,.06,max(c.g-c.r,0.)*.6+max(c.g-c.b,0.)*.4-.02);
        vec3 stone=mix(vec3(dot(c,vec3(.34))),c,.7);
        stone*=.9+.2*smoothstep(.4,.6,broad)-.1*smoothstep(.52,.6,run+(fine-.5)*.25);
        float bed=vP.y+.09*vP.x-.05*vP.z+2.4*grain(vP*.12)+.35*fine;
        float seam=abs(fract(bed*.37)-.5);
        float px=fwidth(bed*.37);
        stone*=1.-.2*smoothstep(.035+px,.0,seam)*(1.-smoothstep(.1,.35,px))*smoothstep(.35,.6,grain(vP*.3+5.));
        stone*=.95+.1*fine;
        float turfy=smoothstep(.5,.6,n.y+(fine-.5)*.3+(broad-.5)*.5);
        c=mix(stone,mix(stone,c*1.12,.8),green*turfy);
        float rocky=smoothstep(.08,.5,bare*(.55+.9*fine));
        c=mix(sod,c,rocky);
        n=normalize(mix(lawn,n,rocky));
      }else if(vShape>3.5){
        // Loose rock: every face flat and of its own tone, moss only on what faces up.
        vec3 face=normalize(cross(dFdx(vP),dFdy(vP)));
        if(dot(face,n)<0.)face=-face;
        float tone=h13(floor(face*3.5+.5)+floor(vO));
        float moss=max(max(c.g-c.r,c.g-c.b),0.)*8.;
        vec3 stone=mix(vec3(dot(c,vec3(.34))),c,.4)*(.93+.12*tone);
        stone*=.92+.16*grain(vP*7.);
        c=mix(stone,c*1.05,step(.62,face.y+(grain(vP*2.1)-.5)*.5)*clamp(moss,0.,1.));
        n=normalize(mix(n,face,.92)+vec3(0.,.35,0.));
      }else if(vShape>2.5){
        // Leaf: clumps within the mass, darker deep inside.
        float leaf=grain(vP*2.3),clump=grain(vP*.8+3.);
        c*=.9+.16*smoothstep(.28,.78,leaf*.55+clump*.45);
      }
    #endif
    #ifdef STAGE
      float wash=0.;
      if(interior>.5){
        float from=length(vP-cameraPosition);
        if(abs(vP.y)<.005 && n.y>.96)c=paved(c,vP.xz,from);
        else if(vShape<.5)c=plated(c,from,wash);
      }
    #endif
    vec3 base=c;
    vec3 view=normalize(cameraPosition-vP);
    float raw=dot(n,sun);
    float shadow=cover(n);
    // A wide, soft turn from light into shade, as a brush would lay it.
    float lit=smoothstep(-.2,.45,raw)*shadow;
    float crest=smoothstep(.5,1.,raw)*shadow;
    float rim=pow(1.-abs(dot(n,view)),3.);
    vec3 bounce=ambient*(.8+.24*n.y)+vec3(.075,.03,.012)*max(0.,-n.y);
    float bands=sin(vP.z*.098+vP.x*.083+clock*.135)+sin(vP.x*.046-clock*.22);
    float cloud=mix(1.,.78,smoothstep(.32,1.78,bands)*(1.-interior));
    c*=bounce+key*(.72*lit+.32*crest)*cloud;
    c+=vec3(.022,.016,.028)+rim*(key*.15*smoothstep(-.42,.5,raw)+fogColor*.09);
    #if !defined(FIELD) && !defined(STAGE)
      // The sky catches the unlit side of nearby moving figures. Let a
      // little light through the cloth so the folds stay legible at dawn.
      float closeUp=(1.-smoothstep(6.,20.,length(cameraPosition-vP)))*(1.-interior);
      c+=closeUp*(base*vec3(.14,.18,.14)*(1.-lit)+rim*key*.16);
    #endif
    #ifdef FIELD
      if(flood>.001){
        float fres=pow(1.-clamp(view.y,0.,1.),3.);
        c=mix(c,puddleLight(view,n,shadow,cloud),flood*(.33+.55*fres));
        c+=fogColor*edgeLight*.33;
      }
    #endif
    // Shots, blasts, crates and lamps throw their own colour on whatever is near.
    vec3 spill=vec3(0.);
    for(int i=0;i<LAMPS;i++){
      vec4 lamp=lampAt[i];
      if(lamp.w<=0.)break;
      vec3 to=lamp.xyz-vP;
      float d=length(to);
      float reach=max(0.,1.-d/lamp.w);
      spill+=lampTint[i]*reach*reach*(.3+.7*max(0.,dot(n,to/max(d,.001))));
    }
    // However many burn at once, and however hard, pale ground keeps its colour and its marks.
    float most=max(spill.r,max(spill.g,spill.b)),keep=mix(.32,.6,interior);
    c+=base*spill*(most>keep?(keep+.24*(1.-exp((keep-most)/.24)))/most:1.);
    if(interior>.5){
      // The fixtures' pools: full on the floor, a wash at the foot of walls that fades upwards,
      // a little bounced up under things, and blocked by whatever stands between.
      vec4 under=poolAt(vP.xz+n.xz*1.2);
      float fall=smoothstep(-2.5,-.2,vP.y)*(1.-.72*smoothstep(.6,12.,vP.y));
      pool=under.rgb*2.6*fall*(1.+well*.6);
      float face=.42+.58*max(n.y,0.)-.22*max(-n.y,0.);
      c+=base*pool*face*mix(.45,1.,shadow);
      #ifdef STAGE
        c+=base*(pool*.9+ambient*.16)*wash;
      #endif
      #ifndef STAGE
        // Bodies catch the colour of the nearest lamps along their edges.
        c+=rim*pool*.3;
      #endif
      // The assembly wells sink into the dark: the deeper a wall, the less of the room's light reaches it.
      c*=1.-well*.6*smoothstep(-1.5,-34.,vP.y);
    }
    if(interior>.5){
      if(abs(vP.y)<.005 && n.y>.96){
        vec2 cell=abs(fract(vP.xz/3.)-.5);
        vec2 size=max(fwidth(vP.xz/3.),vec2(.0003));
        vec2 seams=smoothstep(vec2(.492)-size*.5,vec2(.498)+size*.5,cell);
        float atten=1.-smoothstep(14.,52.,length(cameraPosition-vP));
        float slot=(1.-smoothstep(.01,.023,abs(cell.x-.37)))*step(.21,cell.y)*step(.48,fract(vP.z*5.))*step(.8,h13(vec3(floor(vP.xz/3.),14.)));
        c*=1.-atten*(.38*max(seams.x,seams.y)+slot*.28);
        c+=.056*key*pow(1.-abs(dot(n,view)),3.);
        #ifdef STAGE
          // Wet patches and brushed or polished plate mirror the lamps overhead. The reflection
          // of a lamp at height room.z is found where the mirrored ray reaches it, in the plan.
          vec2 at=vP.xz;
          float wet=poolAt(at).a;
          float shape=wet+.5*(grain(vec3(at*.21,9.1))-.5)+.22*(grain(vec3(at*.83,2.3))-.5);
          float puddle=smoothstep(.56,.6,shape);
          float brushed=grain(vec3(at.x*.35,at.y*9.,4.7))*.7+grain(vec3(at.x*9.,at.y*.35,6.1))*.3;
          c*=1.-.16*puddle;
          vec3 ray=normalize(vP-cameraPosition);
          vec2 off=ray.xz/max(-ray.y,.1)*room.z;
          off*=min(1.,36./max(length(off),.001));
          vec3 mirror=poolAt(at+off).rgb;
          #ifndef TOUCH
            mirror=mirror*.6+poolAt(at+off*1.3).rgb*.4;
          #endif
          float fres=.05+.95*pow(1.-max(dot(n,view),0.),5.);
          float gloss=mix(room.x*(.5+.9*brushed),1.,puddle);
          c+=mirror*2.*gloss*(.16+.84*fres)*(1.-atten*.3);
          // Standing water also mirrors the haze under the roof, and its lip catches the light.
          float lip=smoothstep(.5,.56,shape)*(1.-puddle);
          c+=(fogColor*.5+ambient*.06)*puddle*(.35+.65*fres)+(fogColor+mirror)*lip*.22;
        #endif
      }
    }
  }
  // Alpha carries how much a pixel glows, for the bloom pass. A faint value
  // marks grass, which the ink outline skips.
  #ifdef FIELD
    if(vShape>1.5 && vShape<2.5)glow=.035;
    c+=vec3(.5,.72,.16)*front;
    glow=max(glow,front*.22*(1.-mistiness));
  #endif
  // Indoors the haze takes up the colour of the lamps it hangs under.
  vec3 air=pool*room.w*mistiness;
  gl_FragColor=vec4(veil(c,vP,mistiness)+air+(hash12(gl_FragCoord.xy)-.5)*.011,glow);
  #ifdef GLASS
    // See-through (glass.ts): a pale, even tint, fainter close to the eye, with its lamps a little stronger.
    // One that is shooting, or carrying the scavenger, fills in to its own solid paint.
    gl_FragColor.rgb=mix(gl_FragColor.rgb,vec3(.55,.85,.8),.3*(1.-glow)*(1.-vWake));
    gl_FragColor.a=mix(max(glow*.42,mix(.07,.22,smoothstep(1.5,7.,length(vP-cameraPosition)))),1.,vWake);
  #endif
}
`
const skyVertex = /* glsl */ `
varying vec3 ray;
void main(){
  ray=position;
  vec4 p=projectionMatrix*viewMatrix*vec4(cameraPosition+position,1.);
  gl_Position=p.xyww;
}
`
const skyFragment =
  mist +
  /* glsl */ `
varying vec3 ray;
uniform vec3 high;
float cloud(vec2 p){
  vec2 a=floor(p),b=fract(p);
  b=b*b*(3.-2.*b);
  return mix(mix(hash12(a),hash12(a+vec2(1,0)),b.x),
    mix(hash12(a+vec2(0,1)),hash12(a+vec2(1,1)),b.x),b.y);
}
void main(){
  vec3 r=normalize(ray);
  float d=max(0.,dot(r,sun));
  vec3 c=mix(fogColor,high,smoothstep(.01,.61,r.y));
  if(interior<.5){
    vec2 uv=r.xz/max(r.y+.13,.055);
    uv.x+=clock*.012;
    float b=cloud(uv*.72)*.52+cloud(uv*2.2)*.33+cloud(uv*6.)*.15;
    float clouds=smoothstep(.435,.6,b)*smoothstep(.02,.3,r.y);
    vec3 silver=mix(fogColor*1.14,mix(high,fogColor,.68),smoothstep(.49,.78,b));
    c=mix(c,silver,clouds*.88);
    c+=vec3(.15,.085,.04)*pow(d,5.)+vec3(.25,.19,.12)*pow(d,42.);
    c=mix(c,vec3(1.,.986,.852),smoothstep(.9971,.99755,d)*(.96-.55*smoothstep(.49,.68,b)));
    float a=atan(r.x,-r.z);
    float h=.045+.027*sin(a*11.)+.037*sin(a*6.)+.009*sin(a*42.);
    // The far hills stand up out of the mist: their feet dissolve into it over a few degrees, not at a flat line.
    c=mix(c,fogColor*.92,(1.-smoothstep(h,h+.008,r.y))*.69*smoothstep(-.03,.05,r.y));
    // Ridge behind ridge: nearer ones stand taller and darker, each lifting out of the mist a little differently.
    float foot=smoothstep(-.03,.05,r.y);
    float h2=.085+.04*sin(a*7.+1.3)+.022*sin(a*17.+.4)+.01*sin(a*31.);
    vec3 rock=mix(fogColor,high,.48);
    c=mix(c,rock*.87,(1.-smoothstep(h2,h2+.009,r.y))*.46*foot*(.7+.3*sin(a*3.+.7)));
    float h3=.12+.05*sin(a*4.+4.)+.03*sin(a*9.+2.2)+.012*sin(a*23.);
    c=mix(c,rock*.88,(1.-smoothstep(h3,h3+.01,r.y))*.3*foot*smoothstep(-.2,.8,sin(a*2.+1.)));
  }
  gl_FragColor=vec4(c+(hash12(gl_FragCoord.xy)-.5)*.012,smoothstep(.9971,.99755,d)*(1.-interior)*.55);
}
`
const seaVertex =
  waves +
  /* glsl */ `
uniform float clock;
uniform float sea;
varying vec3 vP;
varying float vH;
void main(){
  vec4 p=modelMatrix*vec4(position,1.);
  vH=swell(p.xz,clock).x*sea;
  // Far off, the swell is only shading: raised waves there would only stack up into ink lines.
  p.y+=vH*(1.-smoothstep(28.,70.,length(p.xz-cameraPosition.xz)));
  vP=p.xyz;
  gl_Position=projectionMatrix*viewMatrix*p;
}
`
// The sea is wind-driven green-grey with a sun path, a lit back to each swell and
// broken whitecaps. A bog pool is still and black, a mirror for the sky, ringed by rain.
const seaFragment =
  mist +
  waves +
  raindrops +
  /* glsl */ `
varying vec3 vP;
varying float vH;
uniform float sea;
uniform vec3 high;
uniform vec3 key;
uniform vec3 ambient;
void main(){
  vec3 view=normalize(cameraPosition-vP);
  vec2 p=vP.xz;
  float t=clock;
  vec3 c;
  float spark=0.;
  float bands=sin(vP.z*.098+vP.x*.083+t*.135)+sin(vP.x*.046-t*.22);
  float cloud=mix(1.,.8,smoothstep(.32,1.78,bands));
  if(sea>.5){
    vec3 s=swell(p,t);
    vec2 q=p*1.7;
    vec2 chop=.07*vec2(cos(q.x*1.3+q.y*.4-t*2.6),cos(q.y*1.1-q.x*.5+t*2.1))
      +.045*vec2(cos(q.x*2.9-q.y*1.7+t*3.3),cos(q.y*3.1+q.x*.9-t*2.9));
    vec3 n=normalize(vec3(-s.y-chop.x,1.,-s.z-chop.y));
    float fres=.03+.97*pow(1.-max(dot(n,view),0.),5.);
    vec3 r=reflect(-view,n);
    r.y=abs(r.y);
    vec3 sky=mix(fogColor*1.04,high,smoothstep(.02,.55,r.y))+vec3(.15,.085,.04)*pow(max(0.,dot(r,sun)),5.);
    float lift=smoothstep(-.35,.5,vH);
    vec3 body=mix(vec3(.06,.15,.17),vec3(.13,.3,.29),lift);
    body*=ambient*.9+key*.42*max(0.,dot(n,sun))*cloud;
    // The back of a swell, lit through from behind, goes green.
    body+=vec3(.04,.12,.09)*pow(max(0.,dot(-view,sun)),2.)*lift;
    c=mix(body,sky,clamp(fres*.9,0.,1.));
    float g=dot(r,sun);
    // The sun path breaks into soft-edged glints that melt into a broad sheen, not hard white blots.
    float glint=smoothstep(.972,.998,g);
    spark=glint*glint*cloud;
    c+=key*(spark*.8+pow(max(g,0.),16.)*.28*cloud);
    // Whitecaps break on the crests and stream downwind.
    float streak=vnoise(vec2(p.x*.42+p.y*.31,p.y*.9-p.x*.55)+vec2(t*.4,-t*.25))*.65
      +vnoise(p*2.1+vec2(-t*.8,t*.5))*.35;
    float cap=smoothstep(.24,.5,vH)*smoothstep(.58,.76,streak);
    c=mix(c,vec3(.86,.9,.88)*(ambient+key*.55*cloud),cap*.85);
  }else{
    // Cat's-paws: patches the wind roughens and dulls.
    float paw=smoothstep(.55,.8,vnoise(p*.22+vec2(t*.35,-t*.25)));
    vec2 tilt=rings(p*.84)*.65+.05*paw*vec2(sin(p.y*3.+t*4.),cos(p.x*3.3-t*3.6));
    vec3 n=normalize(vec3(tilt.x,1.,tilt.y));
    float fres=.04+.96*pow(1.-max(dot(n,view),0.),5.);
    vec3 r=reflect(-view,n);
    vec3 sky=mix(fogColor,high,smoothstep(.0,.6,r.y))+vec3(.15,.085,.04)*pow(max(0.,dot(r,sun)),5.);
    vec3 peat=vec3(.05,.043,.035)*(ambient+key*.2);
    c=mix(peat,sky*(.62-paw*.1),clamp(fres*1.1+.05,0.,1.));
    c+=key*smoothstep(.996,.999,dot(r,sun))*.3*(1.-paw);
  }
  // The sheet of water ends somewhere; it is gone into the mist before that.
  c=mix(veil(c,vP,haze(vP)),fogColor,smoothstep(95.,168.,length(vP.xz-cameraPosition.xz)));
  gl_FragColor=vec4(c,spark*.16);
}
`
// A pool: dark green water that clears to its bed at the bank, with the sky, the hills and the low sun lying on it
// in soft moving shapes. Rain and the scavenger's legs bend that light; no line is ever drawn on the water.
const lakeVertex = /* glsl */ `
attribute float deep;
varying vec3 vP;
varying float vD;
void main(){
  vec4 p=modelMatrix*vec4(position,1.);
  vP=p.xyz;
  vD=deep;
  gl_Position=projectionMatrix*viewMatrix*p;
}
`
const lakeFragment =
  mist +
  waves +
  raindrops +
  /* glsl */ `
varying vec3 vP;
varying float vD;
uniform vec3 high;
uniform vec3 key;
uniform vec3 ambient;
uniform vec4 wader;
// How far a ring opening from a point tips the surface, d away from it.
float ripple(float d,float r,float w){float k=(d-r)/w;return -k*exp(-k*k);}
void main(){
  vec3 view=normalize(cameraPosition-vP);
  vec2 p=vP.xz;
  float t=clock;
  // Slow, broad wavelets run with the wind across a finer chop, and lie down in the lee of the bank.
  float open=smoothstep(0.,.35,vD);
  vec2 q=vec2(p.x*.55+p.y*.2,p.y*1.15-p.x*.12);
  float e=.09;
  float h0=vnoise(q+vec2(t*.22,t*.16))+.5*vnoise(q*2.3-vec2(t*.3,-t*.34));
  float hx=vnoise(q+vec2(e+t*.22,t*.16))+.5*vnoise((q+vec2(e,0.))*2.3-vec2(t*.3,-t*.34));
  float hz=vnoise(q+vec2(t*.22,e+t*.16))+.5*vnoise((q+vec2(0.,e))*2.3-vec2(t*.3,-t*.34));
  vec2 tip=vec2(h0-hx,h0-hz)*(.5+.6*open);
  // Rain: each drop dimples the surface and is gone.
  if(rain>0.)tip+=rings(p*.8)*.62;
  // The scavenger wading: soft swells going out from the legs.
  vec2 to=p-wader.xy;
  float far=length(to);
  for(int i=0;i<2;i++){
    float a=fract(t*.55+float(i)*.5);
    tip+=to/max(far,.01)*ripple(far,.35+a*2.4,.3)*(1.-a)*(1.-a)*wader.z*.55;
  }
  vec3 n=normalize(vec3(tip.x,1.,tip.y));
  vec3 light=ambient+key*.5;
  vec3 c=mix(vec3(.2,.27,.2),vec3(.06,.15,.16),smoothstep(.05,.7,vD+(h0-.7)*.12))*light;
  // What lies on the water: haze low down, the dark hills over it, then the sky, each with a soft edge.
  vec3 r=reflect(-view,n);
  r.y=abs(r.y);
  float hill=.2+.07*sin(atan(r.x,-r.z)*5.+1.);
  vec3 sky=mix(fogColor*1.02,high*1.1,smoothstep(.25,.9,r.y));
  vec3 land=mix(fogColor*.62,vec3(.12,.2,.2)*light,.45);
  sky=mix(sky,land,smoothstep(hill+.05,hill-.03,r.y)*.75);
  float fres=.1+.9*pow(1.-max(dot(n,view),0.),3.);
  c=mix(c,sky,clamp(fres,0.,.86));
  // The sun breaks up on the wavelets.
  float g=max(dot(r,sun),0.);
  c+=key*(smoothstep(.965,.985,g)*.35+pow(g,10.)*.16);
  float a=mix(.35,.97,smoothstep(0.,.22,vD));
  gl_FragColor=vec4(veil(c,vP,haze(vP)),max(a,fres));
}
`
// Water pouring from a pipe's mouth: a falling sheet, streaked and quick, clear at its edges, whiter as it
// falls and breaks, and a churn of white where it lands. uv: x across the sheet, y down it from the mouth
// (past 1 is the churn round its foot).
const pourVertex = /* glsl */ `
varying vec3 vP;
varying vec2 vU;
void main(){
  vec4 p=modelMatrix*vec4(position,1.);
  vP=p.xyz;
  vU=uv;
  gl_Position=projectionMatrix*viewMatrix*p;
}
`
const pourFragment =
  mist +
  /* glsl */ `
varying vec3 vP;
varying vec2 vU;
uniform vec3 key;
uniform vec3 ambient;
void main(){
  float t=clock;
  vec3 light=ambient+key*.6;
  vec3 c;
  float a;
  if(vU.y<=1.){
    float across=abs(vU.x-.5)*2.;
    // Streaks running down, faster as it falls.
    float run=vU.y*3.-t*(1.4+vU.y*1.8);
    float streak=vnoise(vec2(vU.x*9.,run*2.5))*.65+vnoise(vec2(vU.x*23.,run*5.))*.35;
    c=mix(vec3(.3,.46,.46),vec3(.86,.93,.92),smoothstep(.35,.8,streak)*(.45+.55*vU.y));
    a=(1.-smoothstep(.55,1.,across))*(.55+.4*smoothstep(.4,.75,streak));
    a*=smoothstep(0.,.04,vU.y);
  }else{
    // The churn: rings of white spreading from the foot and breaking up.
    float r=vU.y-1.;
    float ring=vnoise(vec2(vU.x*14.,r*6.-t*2.));
    c=vec3(.88,.94,.93);
    a=(1.-smoothstep(.2,1.,r))*smoothstep(.45,.7,ring)*.85;
  }
  c*=light;
  gl_FragColor=vec4(veil(c,vP,haze(vP)),a);
}
`

// Shore ribbons lie on the water along every waterline. On the sea they carry the
// darker water in the lee of the land, foam surging and fanning with each swell, and
// sheets of spray where it breaks on rock.
const foamVertex =
  waves +
  /* glsl */ `
uniform float clock;
attribute vec3 foam;
varying vec3 vP;
varying vec3 vF;
varying float vH;
void main(){
  vec4 p=modelMatrix*vec4(position,1.);
  vH=foam.y>.5?swell(p.xz,clock).x:0.;
  p.y+=vH*(1.-smoothstep(28.,70.,length(p.xz-cameraPosition.xz)))+(foam.y>1.5?foam.x*(1.3+1.7*smoothstep(-.1,.5,vH)):0.);
  vP=p.xyz;
  vF=foam;
  gl_Position=projectionMatrix*viewMatrix*p;
}
`
const foamFragment =
  mist +
  waves +
  /* glsl */ `
varying vec3 vP;
varying vec3 vF;
varying float vH;
uniform vec3 key;
uniform vec3 ambient;
void main(){
  float u=vF.x,t=clock;
  vec2 p=vP.xz;
  vec3 light=ambient+key*.6;
  vec3 c;
  float a;
  if(vF.y<1.5){
    // Rising water pushes the foam out; the backwash leaves a lace behind.
    float surge=smoothstep(-.35,.45,vH);
    float lace=vnoise(p*1.3+vec2(t*.25,-t*.2))*.6+vnoise(p*3.7-vec2(t*.4,t*.1))*.4;
    float band=1.-smoothstep(.06+.16*surge,.12+.24*surge,u);
    float trail=smoothstep(.52,.7,lace)*(1.-smoothstep(.15,.55+.2*surge,u));
    float f=clamp(band*(.55+.45*lace)+trail*.7,0.,1.);
    c=mix(vec3(.05,.1,.09)*(ambient+key*.3),vec3(.88,.92,.9)*light,f);
    a=max(.42*(1.-smoothstep(.05,1.,u)),f*.92);
  }else{
    // Spray: lifted by each swell that reaches the rock, torn by the wind.
    float lift=smoothstep(.0,.45,vH);
    float plume=vnoise(vec2(p.x*.9+p.y*.6,u*2.4-t*1.6))*.6+vnoise(vec2(p.y*2.3-p.x,u*5.-t*2.6))*.4;
    a=lift*smoothstep(.3,.65,plume)*pow(1.-u,1.3);
    c=vec3(.9,.93,.93)*light;
  }
  gl_FragColor=vec4(veil(c,vP,haze(vP)),a*(1.-haze(vP)*.6));
}
`
// Haze, zenith, sky fill, grazing key, extinction. Indoor light changes with each room.
const grades = [
  [0xa9c4c6, 0x5f86a8, 0x8590b8, 0xffd690, 0.017],
  [0x93b4b8, 0x3f6a8a, 0x7f8ab4, 0xffd596, 0.019],
  [0x8cbdc6, 0x4a7da0, 0x7688b2, 0xffdca0, 0.016],
  [0x183640, 0x06111c, 0x7289ac, 0x93f7ed, 0.026],
  [0x2f3243, 0x141628, 0x7a8499, 0xf5c9a0, 0.018],
  [0x1b2845, 0x080c1c, 0x797fa9, 0xf3e1ab, 0.021],
]
const trails = [0x9a8c70, 0x93866c, 0xa79d83, 0, 0, 0]
// Indoors: floor polish, how much the small lights blink, the height of the lamps a wet floor
// mirrors, and how much the haze is lit by them. The halls sweat coolant and blink with traffic;
// the assembly floor is dull brushed plate under high gantries; the ship's decks are polished.
const rooms = [
  [0, 0, 0, 0],
  [0, 0, 0, 0],
  [0, 0, 0, 0],
  [0.3, 1, 12, 0.17],
  [0.22, 0.45, 22, 0.15],
  [0.6, 0, 15, 0.12],
]
// Outdoors, and until a room is baked, the plan is one dark texel.
const blank = new T.DataTexture(new Uint8Array(4), 1, 1)
blank.needsUpdate = true
export class Lighting {
  shadowCam = new T.OrthographicCamera(-29, 29, 29, -29, 1, 158)
  shadowTex: T.WebGLRenderTarget
  depth = new T.MeshDepthMaterial({ side: T.DoubleSide })
  // Indoors only what stands on the floor throws shade. The gantries and chiller runs overhead
  // carry their own lamps, so they would otherwise lay long dark bands across a lit floor.
  private overhead = new T.Plane(new V(0, -1, 0), 0)
  private target = new V()
  steps = new Footfalls()
  /** The plan of the room's lit and wet floor, for whatever walks on it (underfoot.ts). */
  floor?: Pools
  params = {
    fogColor: { value: new T.Color() },
    high: { value: new T.Color() },
    sun: { value: new V(-0.52, 0.56, -0.67).normalize() },
    density: { value: 0.019 },
    clock: { value: 0 },
    rain: { value: 0 },
    footfall: { value: this.steps.rings },
    interior: { value: 0 },
    well: { value: 0 },
    groundY: { value: 0 },
    ambient: { value: new T.Color() },
    key: { value: new T.Color() },
    trail: { value: new T.Color() },
    // The scavenger's chest, and 1 while the lens follows from behind.
    body: { value: new T.Vector4() },
    lampAt: { value: Array.from({ length: 8 }, () => new T.Vector4()) },
    lampTint: { value: Array.from({ length: 8 }, () => new T.Color()) },
    // Where harvesters drain the land (x, z, how far) and how far the life has come back (blight.ts).
    rigs: { value: Array.from({ length: RIGS }, () => new T.Vector4()) },
    shadowSpace: { value: new T.Matrix4() },
    depthField: { value: null as T.DepthTexture | null },
    texel: { value: 0 },
    pools: { value: blank as T.Texture },
    poolSpace: { value: new T.Vector4() },
    room: { value: new T.Vector4() },
  }
  solid: T.ShaderMaterial
  // The fixed scenery and the ceiling: the same light, plus wet floors and blinking status lights.
  stage: T.ShaderMaterial
  field = new T.ShaderMaterial({
    defines: { FIELD: 1, SOFT: '2.6', LAMPS: 8, RIGS },
    side: T.DoubleSide,
    uniforms: this.params,
    vertexShader: vertex,
    fragmentShader: fragment,
  })
  // Where the scavenger stands (x, z) and how much the water round them is stirred (0 on dry ground).
  wader = { value: new T.Vector4() }
  lake = new T.ShaderMaterial({
    uniforms: { ...this.params, wader: this.wader },
    vertexShader: lakeVertex,
    fragmentShader: lakeFragment,
    transparent: true,
    // It writes its depth, so the ink stops at the surface and nothing under the water is outlined through it.
    depthWrite: true,
    blending: T.CustomBlending,
    blendSrc: T.SrcAlphaFactor,
    blendDst: T.OneMinusSrcAlphaFactor,
    blendSrcAlpha: T.ZeroFactor,
    blendDstAlpha: T.OneFactor,
  })
  pour = new T.ShaderMaterial({
    uniforms: { ...this.params },
    vertexShader: pourVertex,
    fragmentShader: pourFragment,
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    blending: T.CustomBlending,
    blendSrc: T.SrcAlphaFactor,
    blendDst: T.OneMinusSrcAlphaFactor,
    blendSrcAlpha: T.ZeroFactor,
    blendDstAlpha: T.OneFactor,
  })
  sea = new T.ShaderMaterial({
    uniforms: { ...this.params, sea: { value: 1 } },
    vertexShader: seaVertex,
    fragmentShader: seaFragment,
  })
  // Foam blends over the water but leaves the scene's alpha, which marks glow and grass, alone.
  foam = new T.ShaderMaterial({
    uniforms: this.params,
    vertexShader: foamVertex,
    fragmentShader: foamFragment,
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    blending: T.CustomBlending,
    blendSrc: T.SrcAlphaFactor,
    blendDst: T.OneMinusSrcAlphaFactor,
    blendSrcAlpha: T.ZeroFactor,
    blendDstAlpha: T.OneFactor,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  })
  private plan?: T.DataTexture
  constructor(
    public scene: T.Scene,
    touch: boolean,
  ) {
    const lite = touch ? { TOUCH: 1 } : {}
    this.solid = new T.ShaderMaterial({
      defines: { SOFT: '2.6', LAMPS: 8, RIGS, ...lite },
      uniforms: this.params,
      vertexShader: vertex,
      fragmentShader: fragment,
    })
    this.stage = new T.ShaderMaterial({
      defines: { SOFT: '2.6', LAMPS: 8, RIGS, STAGE: 1, ...lite },
      uniforms: this.params,
      vertexShader: vertex,
      fragmentShader: fragment,
    })
    const size = touch ? 1024 : 2048
    const depth = new T.DepthTexture(size, size)
    depth.compareFunction = T.LessEqualCompare
    depth.minFilter = depth.magFilter = T.LinearFilter
    this.shadowTex = new T.WebGLRenderTarget(size, size, { depthTexture: depth })
    this.params.depthField.value = this.shadowTex.depthTexture
    this.params.texel.value = 1 / size
    this.shadowCam.layers.set(1)
    const sky = new T.Mesh(
      new T.SphereGeometry(4, 24, 16),
      new T.ShaderMaterial({
        uniforms: this.params,
        vertexShader: skyVertex,
        fragmentShader: skyFragment,
        depthWrite: false,
        side: T.BackSide,
      }),
    )
    sky.frustumCulled = false
    sky.renderOrder = 100
    scene.add(sky)
  }
  private lamps: { p: V; c: number; r: number; power: number; score: number }[] = []
  // Offer a light for this frame. The eight that matter most near the eye are kept.
  lamp(p: V, c: number, radius: number, power = 1) {
    if (power > 0.02 && radius > 0.1) this.lamps.push({ p, c, r: radius, power, score: 0 })
  }
  settle(eye: V) {
    const { lampAt, lampTint } = this.params
    for (const l of this.lamps) l.score = (l.r * l.r * l.power) / (l.p.distanceToSquared(eye) + 30)
    this.lamps.sort((a, b) => b.score - a.score)
    // Lights that stand together count as the brightest of them. A shot landing offers one for its beam, its ring and its
    // sparks, and added up they turned the ground white round the very thing it had hit.
    let kept = 0
    for (const l of this.lamps) {
      if (kept === 8) break
      for (let i = 0; i < kept; i++) l.power *= smooth(0.5, 2.4, l.p.distanceTo(this.lamps[i].p))
      if (l.power > 0.02) this.lamps[kept++] = l
    }
    this.lamps.length = kept
    for (let i = 0; i < 8; i++) {
      const l = this.lamps[i]
      if (l) {
        lampAt.value[i].set(l.p.x, l.p.y, l.p.z, l.r)
        rgb(l.c, lampTint.value[i]).multiplyScalar(l.power)
      } else lampAt.value[i].set(0, 0, 0, 0)
    }
    this.lamps.length = 0
  }
  grade(area: number) {
    const u = this.params,
      [air, high, fill, key, density] = grades[area]
    rgb(air, u.fogColor.value)
    rgb(high, u.high.value)
    rgb(fill, u.ambient.value)
    rgb(key, u.key.value)
    rgb(trails[area], u.trail.value)
    // Indoors the key is only the general light from the ceiling. The fixtures' own pools,
    // baked by rooms(), carry the rest, so the floor falls dark between them.
    // The assembly floor is darker between its lamps, so the warm pools stand out of it.
    u.key.value.multiplyScalar(area === Area.Chamber ? 0.4 : area >= Area.Halls ? 0.44 : 0.74)
    if (area >= Area.Halls) u.ambient.value.multiplyScalar(area === Area.Chamber ? 0.68 : 0.72)
    u.well.value = Number(area === Area.Chamber)
    u.room.value.fromArray(rooms[area])
    // Indoors the general light falls from the ceiling almost straight down, so a column or a
    // rack throws a short pool of shade at its foot rather than a long band across the floor.
    if (area >= Area.Halls) u.sun.value.set(-0.2, 0.97, -0.08).normalize()
    else u.sun.value.set(area === Area.Island ? 0.52 : -0.52, area === Area.Village ? 0.225 : 0.49, -0.72).normalize()
    u.interior.value = Number(area >= Area.Halls)
    u.density.value = density
    u.rain.value = 0
  }
  /** The sky outdoors as it is now (weather.ts), and how bright lightning makes it. */
  sky(w: Weather, bolt: number) {
    const u = this.params
    u.fogColor.value.fromArray(w.air).multiplyScalar(1 + 0.3 * bolt)
    u.high.value.fromArray(w.high).multiplyScalar(1 + 1.5 * bolt)
    u.ambient.value.fromArray(w.fill).multiplyScalar(1 + 0.45 * bolt)
    u.key.value.fromArray(w.key).multiplyScalar(w.power)
    u.density.value = w.density
    u.rain.value = w.rain
  }
  // Bake the light of a room's fixtures into its floor plan. Outdoors there is none.
  rooms(m: Landscape) {
    const u = this.params,
      p = bake(m)
    this.floor = p
    this.plan?.dispose()
    this.plan = undefined
    u.pools.value = blank
    u.poolSpace.value.set(0, 0, 0, 0)
    if (!p) return
    const tex = new T.DataTexture(p.data, p.w, p.h, T.RGBAFormat, T.UnsignedByteType)
    tex.minFilter = tex.magFilter = T.LinearFilter
    tex.generateMipmaps = false
    tex.needsUpdate = true
    this.plan = tex
    u.pools.value = tex
    u.poolSpace.value.set(p.x, p.z, 1 / (p.w * p.cell), 1 / (p.h * p.cell))
  }
  paint(renderer: T.WebGLRenderer, pos: V, t: number, floor: number, casters?: Scenery) {
    const u = this.params,
      cam = this.shadowCam
    u.clock.value = t
    u.groundY.value = floor
    this.target.copy(pos)
    cam.position.copy(this.target).addScaledVector(u.sun.value, 75)
    cam.lookAt(this.target)
    cam.updateMatrixWorld()
    // Snap the light frustum to a whole texel so shadows stay still during strafing.
    const m = cam.matrixWorldInverse.elements,
      step = 58 * u.texel.value
    for (const i of [12, 13]) m[i] = Math.round(m[i] / step) * step
    u.shadowSpace.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)
    casters?.show(u.shadowSpace.value)
    cam.matrixWorldAutoUpdate = false
    this.scene.overrideMaterial = this.depth
    const indoors = u.interior.value > 0.5
    renderer.localClippingEnabled = indoors
    this.depth.clippingPlanes = indoors ? [this.overhead] : null
    this.overhead.constant = floor + 7.5
    renderer.setRenderTarget(this.shadowTex)
    renderer.render(this.scene, cam)
    renderer.setRenderTarget(null)
    renderer.localClippingEnabled = false
    this.scene.overrideMaterial = null
    cam.matrixWorldAutoUpdate = true
  }
}
