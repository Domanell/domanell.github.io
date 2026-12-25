/* The first channel: a camera that pulls back from the blue screen to a wall of works,
   and a line raster that draws those works behind the name. */

function setupIntro(intro, scroller) {
  const wall = intro.querySelector('.wall');
  const tiles = [...wall.querySelectorAll('.tile')];
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const native = CSS.supports('animation-timeline: view()');
  const travel = () => intro.offsetHeight - scroller().clientHeight;
  const progress = () => Math.min(1, Math.max(0, -intro.getBoundingClientRect().top / travel()));
  const pull = (z) => scroller().scrollTo({ top: intro.offsetTop + travel() * z, behavior: calm ? 'instant' : 'smooth' });
  let open = null;

  // Tiles outside the view at the start must not take keyboard focus until the wall is visible.
  function update() {
    const z = progress();
    if (calm) wall.classList.toggle('far', z > .5);
    else if (!native) wall.style.setProperty('--z', z);
    if (open !== z > .5) {
      open = z > .5;
      document.documentElement.classList.toggle('wall-open', open);
      tiles.forEach((tile) => { tile.inert = !open; });
    }
  }

  addEventListener('scroll', update, { passive: true, capture: true });
  addEventListener('resize', update);
  update();
  intro.querySelector('.more a').addEventListener('click', (event) => {
    event.preventDefault();
    pull(1);
  });

  // Number, title, picture, and contrast gain: mostly white pictures need more to show up on the blue
  const works = [
    ['07', 'Mount Bromo', 'bromo-home', 1],
    ['05', 'ARC Volume', 'arc-home', 1],
    ['04', 'Booking Engine', 'engine-calendar', 1.1],
    ['02', 'MyFinder', 'finder-sites', 2.6],
    ['06', 'nucon Hamburg', 'nucon-home', 1.7],
    ['03', 'Booking Grid', 'grid-move', 4],
  ];
  const HOLD = 3400, CHANGE = 1300;
  const canvas = intro.querySelector('canvas');
  const now = intro.querySelector('.now');
  const gl = canvas.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power' });

  const vertex = 'attribute vec2 p; void main() { gl_Position = vec4(p, 0., 1.); }';
  // Each row of the raster is a line whose thickness follows the darkness of the picture.
  // Only shades darker than the page blue are used, so white text stays readable on any picture.
  const fragment = `
precision highp float;
uniform sampler2D a, b;
uniform vec2 size;
uniform float pitch, t, zoom, ratioA, ratioB, gainA, gainB;
float hash(float n) { return fract(sin(n * 91.345) * 47453.5453); }
// The picture fills the width from the top edge, so the whole of it stays recognisable.
float dark(sampler2D s, vec2 uv, float ratio, float gain) {
  uv = vec2((uv.x - .5) / zoom + .5, uv.y * size.y / size.x * ratio / zoom);
  vec3 c = texture2D(s, uv).rgb;
  return min(1., (1. - dot(c, vec3(.3, .59, .11))) * gain) * (1. - smoothstep(.85, 1., uv.y));
}
void main() {
  vec2 px = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y);
  float row = floor(px.y / pitch);
  float y = (row + .5) * pitch / size.y;
  float local = clamp(t * 1.9 - y * .7 - hash(row) * .2, 0., 1.);
  float ease = local * local * (3. - 2. * local);
  float slip = sin(ease * 3.14159) * (hash(row + 7.) - .5) * .5;
  vec2 uv = vec2(px.x / size.x + slip, y);
  float d = mix(dark(a, uv, ratioA, gainA), dark(b, uv, ratioB, gainB), ease);
  d = smoothstep(.03, .9, d) * .9;
  d *= 1. - .55 * smoothstep(.55, .8, y);
  float edge = abs(fract(px.y / pitch) - .5) * 2.;
  float soft = 2. / pitch;
  float line = 1. - smoothstep(d - soft, d + soft, edge);
  line *= smoothstep(0., .08, d);
  gl_FragColor = vec4(mix(vec3(.1216, .1686, 1.), vec3(.04, .055, .62), line), 1.);
}`;

  let index = 0, start = 0, from = null, to = null, frame = 0, timer = 0, visible = true, program, u = {};
  const textures = [];

  function build() {
    const shader = (type, source) => { const s = gl.createShader(type); gl.shaderSource(s, source); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
    program = gl.createProgram();
    gl.attachShader(program, shader(gl.VERTEX_SHADER, vertex));
    gl.attachShader(program, shader(gl.FRAGMENT_SHADER, fragment));
    gl.linkProgram(program);
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    for (const n of ['a', 'b', 'size', 'ratioA', 'ratioB', 'pitch', 't', 'zoom', 'gainA', 'gainB']) u[n] = gl.getUniformLocation(program, n);
    gl.uniform1i(u.a, 0);
    gl.uniform1i(u.b, 1);
  }

  // Pictures are resized to 2048x1024 before upload: WebGL 1 needs power-of-two sizes for mipmaps.
  async function texture(i) {
    if (textures[i]) return textures[i];
    const image = new Image();
    image.src = `media/wall-${works[i][2]}.webp`;
    await image.decode();
    const small = document.createElement('canvas');
    small.width = 2048; small.height = 1024;
    small.getContext('2d').drawImage(image, 0, 0, 2048, 1024);
    const id = gl.createTexture();
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, id);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, small);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.MIRRORED_REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return textures[i] = { id, ratio: image.naturalWidth / image.naturalHeight, gain: works[i][3] };
  }

  function draw(t) {
    if (!from) return;
    const scale = Math.min(devicePixelRatio, 2);
    const w = Math.round(canvas.clientWidth * scale), h = Math.round(canvas.clientHeight * scale);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; gl.viewport(0, 0, w, h); }
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, from.id);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, (to || from).id);
    gl.uniform2f(u.size, w, h);
    gl.uniform1f(u.ratioA, from.ratio);
    gl.uniform1f(u.ratioB, (to || from).ratio);
    gl.uniform1f(u.gainA, from.gain);
    gl.uniform1f(u.gainB, (to || from).gain);
    gl.uniform1f(u.zoom, w < h ? 1.7 : 1);
    gl.uniform1f(u.pitch, Math.round((innerWidth < 820 ? 3 : 4) * scale));
    gl.uniform1f(u.t, t);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function caption() {
    now.querySelector('span').textContent = works[index][0];
    now.querySelector('b').textContent = works[index][1];
  }

  // Nothing is drawn between changes, so the page is idle most of the time.
  function step(time) {
    start ||= time;
    const t = Math.min(1, (time - start) / CHANGE);
    draw(t);
    if (t < 1) { frame = requestAnimationFrame(step); return; }
    from = to; to = null; frame = 0; plan(); texture((index + 1) % works.length);
  }

  function plan() {
    clearTimeout(timer);
    if (!calm && visible && !document.hidden && !frame) timer = setTimeout(change, HOLD);
  }

  async function change() {
    const next = (index + 1) % works.length;
    const picture = await texture(next);
    if (!visible || document.hidden || frame) return;
    index = next; to = picture; start = 0; caption();
    frame = requestAnimationFrame(step);
  }

  document.addEventListener('visibilitychange', plan);
  addEventListener('scroll', () => { const near = progress() < .5; if (near !== visible) { visible = near; plan(); } }, { passive: true, capture: true });
  addEventListener('resize', () => { if (!frame) draw(0); });

  if (gl) { build(); texture(0).then((first) => { from = first; caption(); draw(0); plan(); texture(1); }); }

  return { progress, pull };
}
