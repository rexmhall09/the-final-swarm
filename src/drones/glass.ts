import * as T from 'three'
import { Batch } from '../render/paint'
import type { Draw } from '../game/rig'

// Drones that never hide what is behind them: a faint tint of their own paint inside one bright dashed outline. One that
// is at work fills in to solid (`draw`'s wake). Drawn in three passes over the finished scene: their depth alone, so a
// drone's far side and inner parts do not pile up through its near side; a thin shell a couple of pixels wider than each
// part, of which only the rim shows; and the paint itself, fainter the nearer the drone is to the eye.

// The mark in the picture's alpha that keeps the ink pass (post.ts) from drawing its dark lines over them, as on
// grass: the outline is theirs alone.
const UNLINED = '.035'
const shell = /* glsl */ `
varying vec3 vAt;
varying vec3 vOut;
varying float vWake;
varying vec3 vMid;
varying float vSize;
void main(){
  mat3 m=mat3(instanceMatrix);
  vec4 p=modelMatrix*instanceMatrix*vec4(position,1.);
  vec3 out_=m*position;
  float far=distance(cameraPosition,p.xyz);
  p.xyz+=out_/max(length(out_),1e-5)*clamp(far*.0028,.006,.05);
  vec4 at=viewMatrix*p;
  vAt=at.xyz;
  vMid=(viewMatrix*modelMatrix*vec4(instanceMatrix[3].xyz,1.)).xyz;
  vec3 s=vec3(length(m[0]),length(m[1]),length(m[2]));
  vOut=mat3(viewMatrix)*(m*(normal/max(vec3(1e-7),s*s)));
  vSize=max(s.x,max(s.y,s.z))*.5;
  vWake=floor(instanceColor.b*.25)/16.;
  gl_Position=projectionMatrix*at;
}
`
// Dashes of one length on the screen, whatever the shape: along a straight edge they are counted by how far along it
// lies, and round a curve by how far the edge has turned.
const dashes = /* glsl */ `
varying vec3 vAt;
varying vec3 vOut;
varying float vWake;
varying vec3 vMid;
varying float vSize;
void main(){
  vec2 n=vOut.xy;
  n=dot(n,n)>1e-9?normalize(n):vec2(0.,1.);
  vec2 off=vAt.xy/-vAt.z-vMid.xy/-vMid.z;
  float along=dot(off,vec2(-n.y,n.x))+vSize/-vMid.z*atan(n.y,n.x);
  if(fract(along/.021)>.62)discard;
  gl_FragColor=vec4(.68,1.,.93,.88*(1.-vWake));
}
`
export class Glass {
  private passes: Batch[]
  constructor(scene: T.Object3D, solid: T.ShaderMaterial) {
    const depth = new T.ShaderMaterial({
      vertexShader:
        'void main(){gl_Position=projectionMatrix*viewMatrix*(modelMatrix*instanceMatrix*vec4(position,1.));}',
      fragmentShader: `void main(){gl_FragColor=vec4(0.,0.,0.,${UNLINED});}`,
      transparent: true,
      // Colour as it was; only the mark is written.
      blending: T.CustomBlending,
      blendSrc: T.ZeroFactor,
      blendDst: T.OneFactor,
      blendSrcAlpha: T.OneFactor,
      blendDstAlpha: T.ZeroFactor,
    })
    const rim = new T.ShaderMaterial({
      vertexShader: shell,
      fragmentShader: dashes,
      side: T.BackSide,
      transparent: true,
      depthWrite: false,
      blending: T.CustomBlending,
      blendSrc: T.SrcAlphaFactor,
      blendDst: T.OneMinusSrcAlphaFactor,
      blendSrcAlpha: T.ZeroFactor,
      blendDstAlpha: T.OneFactor,
    })
    const paint = new T.ShaderMaterial({
      defines: { ...solid.defines, GLASS: '' },
      uniforms: solid.uniforms,
      vertexShader: solid.vertexShader.replace(
        /gl_Position=projectionMatrix\*viewMatrix\*p;/,
        // The same sum as the depth pass, so the two agree to the last bit.
        'gl_Position=projectionMatrix*viewMatrix*(modelMatrix*instanceMatrix*vec4(position,1.));',
      ),
      fragmentShader: solid.fragmentShader,
      transparent: true,
      depthWrite: false,
      depthFunc: T.LessEqualDepth,
      blending: T.CustomBlending,
      blendSrc: T.SrcAlphaFactor,
      blendDst: T.OneMinusSrcAlphaFactor,
      blendSrcAlpha: T.ZeroFactor,
      blendDstAlpha: T.OneFactor,
    })
    this.passes = [
      new Batch(scene, depth, 256, 40),
      new Batch(scene, rim, 256, 41, false),
      new Batch(scene, paint, 256, 42, false),
    ]
  }
  clear() {
    for (const p of this.passes) p.clear()
  }
  /** How solid the drones drawn next are, 0 to 1. */
  set wake(k: number) {
    for (const p of this.passes) p.wake = Math.round(k * 16)
  }
  draw: Draw = (form, matrix, color, lit) => {
    for (const p of this.passes) p.draw(form, matrix, color, lit)
  }
  flush() {
    for (const p of this.passes) p.flush()
  }
}
