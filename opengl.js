let wasmCompatible = false;

let wasmGLLost = false;
let wasmGL = null;
let wasmGLTex = null;

const wasmVsSrc = `#version 300 es
out vec2 uv;
void main() {
    vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
    uv = vec2(p.x, 1.0 - p.y);
    gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;
const wasmFsSrc = `#version 300 es
precision highp float;
uniform sampler2D tex;
in vec2 uv;
out vec4 color;
void main() { color = texture(tex, uv); }`;

// Called ONCE
function wasmInitGL(canvas) {
  wasmCompatible = false;
  wasmGL = canvas.getContext('webgl2', { alpha: false, antialias: false });
  if (wasmGL == null)
  {
    wasmCompatible = true;
    wasmGL = canvas.getContext('2d');
    return;
  }

  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    wasmGLLost = true;
  });

  canvas.addEventListener('webglcontextrestored', () => {
    wasmCreateGLResources();
    wasmAllocTexture(wasmTickWidth, wasmTickHeight);
    wasmGLLost = false;
    wasmModule._repaint(wasmScreenPtr);
    wasmPresent();
  });

  wasmCreateGLResources();
}

// Program and texture: created at start and after each context restoration
function wasmCreateGLResources() {
  const gl = wasmGL;
  const prog = wasmMakeProgram(gl, wasmVsSrc, wasmFsSrc);
  gl.useProgram(prog);

  wasmGLTex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, wasmGLTex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
}

// Texture memory of given size: also called from wasmResize
function wasmAllocTexture(width, height) {
  const gl = wasmGL;
  gl.viewport(0, 0, width, height);
  gl.bindTexture(gl.TEXTURE_2D, wasmGLTex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0,
                gl.RGBA, gl.UNSIGNED_BYTE, null);
}


let wasmGLInit = false;

function wasmPresentResize()
{
  if (!wasmCompatible)
  {
      const gl = wasmGL;
      gl.canvas.width = wasmTickWidth;
      gl.canvas.height = wasmTickHeight;
      gl.viewport(0, 0, wasmTickWidth, wasmTickHeight);
      gl.bindTexture(gl.TEXTURE_2D, wasmGLTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, wasmTickWidth, wasmTickHeight, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      wasmGLInit = true;
  }
}


function wasmPresent() {
  if (wasmGLInit)
  {
    if (wasmCompatible)
    {
        wasmGL.putImageData(wasmScreenImageData, 0, 0);
        return;
    }
    else
    {
      if (wasmGLLost) return;
      const gl = wasmGL;
      gl.bindTexture(gl.TEXTURE_2D, wasmGLTex);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, wasmTickWidth, wasmTickHeight,
                       gl.RGBA, gl.UNSIGNED_BYTE, wasmModule.HEAPU8, wasmScreenPtr);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
  }
}




function wasmCompileShader(gl, type, src) {
  const sh = gl.createShader(type);
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    console.error('WebGL shader error:', gl.getShaderInfoLog(sh));
  }
  return sh;
}

function wasmMakeProgram(gl, vsSrc, fsSrc) {
  const p = gl.createProgram();
  gl.attachShader(p, wasmCompileShader(gl, gl.VERTEX_SHADER, vsSrc));
  gl.attachShader(p, wasmCompileShader(gl, gl.FRAGMENT_SHADER, fsSrc));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
    console.error('WebGL program error:', gl.getProgramInfoLog(p));
  }
  return p;
}


