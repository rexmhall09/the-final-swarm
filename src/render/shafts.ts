import { Area } from '../game/ids'
import * as T from 'three'
import { skylight } from '../world/cave'
import { min } from '../game/math'
import { rgb } from './paint'
import { lampsIn } from '../world/garden'
import { type Landscape } from '../ui/map'
import { FIXTURE_TINT, fixtures, gantryLamps } from './pools'

// The air under the lamps indoors: a soft shaft of light from each one down to the floor, with dust turning in it.
// They are drawn after everything else, only ever add light, and take no part in the shadows or the bloom.
const shape = new T.CylinderGeometry(1, 1, 1, 14, 1, true).translate(0, 0.5, 0)
const flat = new T.Object3D()

export class Shafts {
  private mesh?: T.InstancedMesh
  constructor(
    private scene: T.Scene,
    clock: T.IUniform<number>,
  ) {
    this.material.uniforms.clock = clock
  }
  private material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.BackSide,
    blending: T.CustomBlending,
    blendSrc: T.OneFactor,
    blendDst: T.OneFactor,
    blendSrcAlpha: T.ZeroFactor,
    blendDstAlpha: T.OneFactor,
    uniforms: { clock: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec3 vP,vA,vX,vZ,vC;
      varying float up,tall;
      void main(){
        // Narrow at the lamp, wide at the floor.
        up=position.y;
        vec3 p=position;
        p.xz*=mix(1.,.3,up);
        vec4 w=modelMatrix*instanceMatrix*vec4(p,1.);
        vP=w.xyz;
        vA=(modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.)).xyz;
        vX=instanceMatrix[0].xyz;
        vZ=instanceMatrix[2].xyz;
        tall=length(instanceMatrix[1].xyz);
        vC=instanceColor;
        gl_Position=projectionMatrix*viewMatrix*w;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vP,vA,vX,vZ,vC;
      varying float up,tall;
      uniform float clock;
      float h(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
      float grain(vec3 p){
        vec3 i=floor(p),f=fract(p);
        f=f*f*(3.-2.*f);
        return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),
          mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z);
      }
      void main(){
        // How deep the sight passes through the shaft here, from how near it goes to the middle.
        vec3 ray=vP-cameraPosition;
        float far=length(ray);
        ray/=far;
        vec2 ax=vec2(dot(vP-vA,vX)/dot(vX,vX),dot(vP-vA,vZ)/dot(vZ,vZ));
        vec2 dir=vec2(dot(ray,vX)/dot(vX,vX),dot(ray,vZ)/dot(vZ,vZ));
        float l=max(length(dir),1e-5),r=mix(1.,.3,up);
        float off=abs(ax.x*dir.y-ax.y*dir.x)/l/r;
        float body=1.-min(off,1.);
        body*=body*(3.-2.*body);
        float dust=.72+.56*grain(vP*vec3(.55,.3,.55)+vec3(clock*.05,-clock*.09,clock*.03));
        float s=body*dust*mix(.12,1.,up*up)*smoothstep(0.,.12,up)*smoothstep(1.,.97,up);
        s*=smoothstep(2.,8.,far)*(1.-smoothstep(38.,78.,far))*min(1.,l*2.);
        gl_FragColor=vec4(vC*s,1.);
      }`,
  })
  room(m: Landscape) {
    if (this.mesh) {
      this.scene.remove(this.mesh)
      this.mesh.dispose()
      this.mesh = undefined
    }
    const sky = skylight(m)
    if (m.area < Area.Halls && !sky) return
    const all: { x: number; y: number; z: number; yaw: number; w: number; d: number; c: T.Color; k: number }[] = []
    if (sky) all.push({ ...sky, c: rgb(0xc4d6dc), k: 1.15 })
    else
      for (const list of fixtures(m).values())
        for (const l of list)
          if (l.state !== 3) all.push({ ...l, yaw: 0, w: 3.6, d: 2.5, c: rgb(FIXTURE_TINT[l.state]), k: 0.62 })
    if (!sky)
      for (const l of gantryLamps(m))
        all.push({ ...l, c: new T.Color(...l.c), w: 3.4, d: 2.8, k: 0.54 * min(1, 14 / l.y) })
    // Afternoon light under each lamp of the glass garden.
    for (const p of m.props)
      if (p.kind === 'garden')
        for (const { x, y, z } of lampsIn())
          all.push({
            x: p.p.x + x * Math.cos(p.yaw) - z * Math.sin(p.yaw),
            y,
            z: p.p.z + x * Math.sin(p.yaw) + z * Math.cos(p.yaw),
            yaw: 0,
            w: 2.7,
            d: 2.7,
            c: rgb(0xffe2a0),
            k: 0.5,
          })
    if (!all.length) return
    const mesh = new T.InstancedMesh(shape, this.material, all.length)
    all.forEach((l, i) => {
      const y = m.ground(l.x, l.z)
      flat.position.set(l.x, y, l.z)
      flat.rotation.y = -l.yaw
      flat.scale.set(l.w, l.y - y - 0.1, l.d)
      flat.updateMatrix()
      mesh.setMatrixAt(i, flat.matrix)
      mesh.setColorAt(i, l.c.clone().multiplyScalar(l.k))
    })
    mesh.frustumCulled = false
    mesh.renderOrder = 200
    this.scene.add((this.mesh = mesh))
  }
}
