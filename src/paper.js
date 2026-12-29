import {
  BackSide, BufferGeometry, Color, DirectionalLight, DoubleSide, FrontSide, GridHelper, Group,
  HemisphereLight, Line, LineBasicMaterial, Mesh, MeshStandardMaterial, PerspectiveCamera,
  PlaneGeometry, Scene, Vector3, WebGLRenderer,
} from 'three'

const HALF = 1 // half the sheet's width
const TALL = Math.SQRT2 // half the sheet's height, A4 proportions
const FRONT = '#e8502f'
const REVERSE = '#fbf3e2'

// An upright sheet on a cutting mat. The left half turns about the vertical centre crease.
export function createPaper(canvas) {
  const renderer = new WebGLRenderer({ canvas, antialias: true })
  renderer.shadowMap.enabled = true
  const scene = new Scene()
  scene.background = new Color('#1c4b47')
  const camera = new PerspectiveCamera(28, 1, 0.1, 100)

  const mat = new Mesh(new PlaneGeometry(60, 60), new MeshStandardMaterial({ color: '#1f5752', roughness: 1 }))
  mat.position.z = -0.03
  mat.receiveShadow = true
  const grid = new GridHelper(60, 120, '#397a72', '#2c6a63')
  grid.rotation.x = Math.PI / 2
  grid.position.z = -0.025
  scene.add(mat, grid, new HemisphereLight('#ffffff', '#b9cfc9', 2.1))

  const sun = new DirectionalLight('#fff4e0', 2)
  sun.position.set(-3, 4, 7)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  sun.shadow.radius = 5
  sun.shadow.bias = -0.002
  Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4 })
  scene.add(sun)

  function half(side) {
    const group = new Group()
    const geometry = new PlaneGeometry(HALF, TALL * 2)
    for (const [color, face] of [[FRONT, FrontSide], [REVERSE, BackSide]]) {
      const mesh = new Mesh(geometry, new MeshStandardMaterial({ color, side: face, shadowSide: DoubleSide, roughness: 0.9 }))
      mesh.castShadow = mesh.receiveShadow = true
      mesh.position.x = (side * HALF) / 2
      group.add(mesh)
    }
    const outline = [[0, -TALL], [side * HALF, -TALL], [side * HALF, TALL], [0, TALL]].map(([x, y]) => new Vector3(x, y, 0))
    group.add(new Line(new BufferGeometry().setFromPoints(outline), new LineBasicMaterial({ color: '#8d3a26' })))
    scene.add(group)
    return group
  }
  half(1)
  const flap = half(-1)

  let width = 1
  let height = 1
  const v = new Vector3()
  const project = (x, y, z = 0) => {
    v.set(x, y, z).project(camera)
    return { x: ((v.x + 1) / 2) * width, y: ((1 - v.y) / 2) * height }
  }
  // A point on the left half, `out` from the crease, at fold progress p.
  const onFlap = (p, out, y) => project(-out * Math.cos(p * Math.PI), y, out * Math.sin(p * Math.PI))

  return {
    resize() {
      width = innerWidth
      height = innerHeight
      renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
      renderer.setSize(width, height, false)
      camera.aspect = width / height
      // Sheet fills about 60% of the height, and always leaves side room.
      const distance = Math.max(9, 8.5 / camera.aspect)
      camera.position.set(0, -distance * 0.42, distance * 0.91)
      camera.lookAt(0, 0.22, 0)
      camera.updateProjectionMatrix()
      camera.updateMatrixWorld()
    },
    setProgress(p) {
      flap.rotation.y = p * Math.PI
      flap.position.z = 0.012 * p // rest on top of the right half
    },
    render: () => renderer.render(scene, camera),
    // Screen-space points, in CSS pixels.
    handle: (p) => onFlap(p, HALF, -TALL),
    movingEdge: (p) => [onFlap(p, HALF, -TALL), onFlap(p, HALF, TALL)],
    targetEdge: () => [project(HALF, -TALL), project(HALF, TALL)],
    crease: () => [project(0, -TALL), project(0, TALL)],
    arrow: () => Array.from({ length: 25 }, (_, i) => onFlap(0.04 + (i / 24) * 0.88, HALF * 0.8, 0)),
  }
}
