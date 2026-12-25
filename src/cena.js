// Aparência comum aos dois desenhos (WebGPU e WebGL): escrita uma vez em GLSL e convertida para WGSL por `wgsl()`.
// O conversor só entende o que é usado aqui: funções, declarações com tipo, if e return. Parâmetros não mudam de valor.
export const COMUM = /* glsl */ `
float acaso(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}
vec3 vira(vec3 p, float a) {
  float c = cos(a);
  float s = sin(a);
  return vec3(p.x, p.y * c - p.z * s, p.y * s + p.z * c);
}
float ritmo(float fase, float id, vec4 anim) {
  return anim.y * (0.4 + 0.6 * smoothstep(-0.7, 0.1, sin(fase + id * 6.28)));
}
vec3 deforma(vec3 p, float asa, float fase, float id, vec4 anim) {
  float t = fase * anim.z + id * 6.28;
  float r = 0.5 - p.x;
  float z = p.z + anim.x * sin(t + p.x * anim.w) * (0.08 + r * r);
  float amp = ritmo(fase, id, anim);
  float lado = sign(p.z);
  float raio = abs(p.z) * asa;
  float a = amp * sin(t) + 0.12 - 0.45 * amp * cos(t) * raio;
  vec3 dobrada = vec3(p.x, p.y + raio * sin(a), lado * raio * cos(a));
  return mix(vec3(p.x, p.y - 0.05 * amp * sin(t), z), dobrada, asa);
}
vec3 normalDe(vec3 n, vec3 p, float asa, float fase, float id, vec4 anim) {
  float t = fase * anim.z + id * 6.28;
  float a = ritmo(fase, id, anim) * sin(t) * asa * sign(p.z);
  return vira(n, a);
}
vec3 paraCima(vec3 f, float rolo, float lateral, float tres) {
  vec3 plano = vec3(0.0, 0.0, 1.0);
  if (lateral > 0.5) {
    plano = normalize(vec3(-f.y * f.x, f.x * f.x, 0.42));
  }
  vec3 alto = vec3(0.0001, 1.0, 0.0) - f * f.y;
  vec3 u = mix(plano, alto / max(length(alto), 0.001), tres);
  float a = rolo * 0.95;
  return normalize(u * cos(a) + cross(f, u) * sin(a));
}
vec3 matiz(float h) {
  vec3 k = abs(fract(vec3(h, h + 0.6667, h + 0.3333)) * 6.0 - 3.0) - 1.0;
  return mix(vec3(1.0, 1.0, 1.0), clamp(k, vec3(0.0, 0.0, 0.0), vec3(1.0, 1.0, 1.0)), 0.68);
}
vec3 rumo(vec3 f, float tres, float daltonico) {
  float ang = mix(atan(f.y, f.x), atan(f.z, f.x), tres) / 6.2831853 + 0.5;
  vec3 comum = matiz(ang);
  float s = 0.5 + 0.5 * cos(ang * 6.2831853);
  vec3 dalt = mix(vec3(0.10, 0.35, 0.95), vec3(1.0, 0.88, 0.25), s);
  return mix(comum, dalt, daltonico);
}
float morros(float a, float k) {
  return 0.035 + 0.030 * sin(a * 3.0 + k) + 0.018 * sin(a * 7.0 + k * 2.3) + 0.007 * sin(a * 19.0 + k);
}
vec3 ceu(vec3 d, float amb, float t) {
  float y = d.y;
  float az = atan(d.x, -d.z);
  if (amb < 0.5) {
    vec3 c = mix(vec3(0.004, 0.045, 0.10), vec3(0.015, 0.24, 0.36), smoothstep(-0.75, 0.45, y));
    c = mix(c, vec3(0.24, 0.66, 0.70), pow(clamp(y, 0.0, 1.0), 1.8));
    float raios = pow(0.5 + 0.5 * sin(az * 11.0 + sin(t * 0.11) * 2.0), 3.0) * (0.5 + 0.5 * sin(az * 23.0 - t * 0.17));
    return c + vec3(0.10, 0.22, 0.20) * raios * smoothstep(-0.25, 0.7, y);
  }
  if (amb < 1.5) {
    float m = abs(y);
    vec3 c = mix(vec3(1.0, 0.60, 0.30), vec3(0.80, 0.38, 0.40), smoothstep(0.0, 0.22, m));
    c = mix(c, vec3(0.24, 0.22, 0.44), smoothstep(0.16, 0.62, m));
    c = mix(c, vec3(0.08, 0.12, 0.30), smoothstep(0.55, 1.0, m));
    float sol = dot(normalize(vec3(d.x, m, d.z)), normalize(vec3(-0.55, 0.10, -0.83)));
    c = c + vec3(1.0, 0.62, 0.30) * (pow(max(sol, 0.0), 14.0) * 0.40 + smoothstep(0.9975, 0.9985, sol) * 0.9);
    c = mix(vec3(0.17, 0.10, 0.20), c, smoothstep(-0.004, 0.004, m - morros(az, 1.0) - 0.02));
    c = mix(vec3(0.08, 0.06, 0.13), c, smoothstep(-0.004, 0.004, m - morros(az * 1.4, 4.0)));
    c = mix(c, vec3(0.62, 0.36, 0.36), exp(-m * 34.0) * 0.85);
    float agua = 0.64 + 0.022 * sin(y * 160.0 + sin(az * 40.0 + t * 0.6) * 1.5);
    return mix(c * mix(vec3(1.0, 1.0, 1.0), agua * vec3(0.72, 0.74, 0.95), smoothstep(0.0, 0.10, m)), c, step(0.0, y));
  }
  if (amb < 2.5) {
    float m = abs(y);
    vec3 c = mix(vec3(0.42, 0.33, 0.55), vec3(0.13, 0.15, 0.36), smoothstep(0.0, 0.35, m));
    c = mix(c, vec3(0.025, 0.035, 0.11), smoothstep(0.25, 0.95, m));
    float lua = dot(normalize(d), normalize(vec3(-0.42, 0.36, -0.83)));
    c = c + vec3(0.62, 0.66, 0.80) * (pow(max(lua, 0.0), 30.0) * 0.35 + smoothstep(0.9968, 0.9974, lua) * 0.8);
    vec2 g = vec2(az * 60.0, y * 60.0);
    float astro = step(0.985, acaso(floor(g))) * (1.0 - smoothstep(0.0, 0.32, length(fract(g) - vec2(0.5, 0.5))));
    c = c + vec3(0.8, 0.85, 1.0) * astro * smoothstep(0.12, 0.4, y);
    c = mix(vec3(0.03, 0.03, 0.08), c, smoothstep(-0.004, 0.004, y - morros(az, 2.0) * 1.5));
    return mix(vec3(0.03, 0.03, 0.08), c, smoothstep(-0.02, 0.0, y));
  }
  if (amb < 3.5) {
    vec3 c = mix(vec3(0.93, 0.86, 0.60), vec3(0.40, 0.64, 0.72), smoothstep(0.0, 0.5, y));
    c = mix(c, vec3(0.16, 0.42, 0.60), smoothstep(0.35, 1.0, y));
    c = mix(vec3(0.42, 0.55, 0.36), c, smoothstep(-0.004, 0.004, y - morros(az, 3.0) * 1.6));
    vec3 chao = mix(vec3(0.36, 0.50, 0.20), vec3(0.09, 0.20, 0.08), (1.0 - smoothstep(-0.7, 0.0, y)));
    vec2 g = vec2(az * 9.0, y * 14.0);
    float r = acaso(floor(g));
    float flor = step(0.72, r) * (1.0 - smoothstep(0.30, 0.42, length(fract(g) - vec2(0.5, 0.5)))) * 0.28;
    chao = mix(chao, mix(vec3(0.98, 0.80, 0.30), vec3(0.90, 0.52, 0.66), step(0.86, r)), flor);
    return mix(chao, c, smoothstep(-0.004, 0.004, y));
  }
  return mix(vec3(0.028, 0.048, 0.085), vec3(0.075, 0.125, 0.20), smoothstep(-0.9, 0.9, y));
}
vec3 pintar(vec3 cor, vec3 n, vec3 olho, float amb, float id) {
  vec3 sol = vec3(0.30, 0.80, 0.52);
  vec3 quente = vec3(1.0, 1.0, 0.97);
  vec3 sombra = vec3(0.34, 0.42, 0.52);
  float brilho = 0.10;
  if (amb < 0.5) {
    sombra = vec3(0.16, 0.38, 0.48);
    brilho = 0.75;
  } else {
    if (amb < 1.5) {
      sol = vec3(-0.62, 0.38, 0.68);
      quente = vec3(1.0, 0.72, 0.50);
      sombra = vec3(0.34, 0.26, 0.42);
    } else {
      if (amb < 2.5) {
        quente = vec3(0.86, 0.90, 1.0);
        sombra = vec3(0.34, 0.34, 0.56);
      }
    }
  }
  sol = normalize(sol);
  float l = 0.5 + 0.5 * dot(n, sol);
  float e = pow(max(dot(n, normalize(sol + olho)), 0.0), 26.0) * brilho;
  float borda = pow(1.0 - abs(dot(n, olho)), 3.0) * 0.22;
  return cor * (0.90 + 0.22 * id) * mix(sombra, quente, l * l) * 1.18 + quente * e + sombra * borda;
}
`;

export function wgsl(fonte) {
  const T = { float: 'f32', vec2: 'vec2f', vec3: 'vec3f', vec4: 'vec4f' };
  return fonte
    .replace(/^(float|vec[234]) (\w+)\(([^)]*)\) \{/gm, (_, r, nome, args) => `fn ${nome}(${args.split(',').map((a) => { const [t, n] = a.trim().split(' '); return `${n}: ${T[t]}`; }).join(', ')}) -> ${T[r]} {`)
    .replace(/\b(float|vec[234]) (\w+) =/g, (_, t, n) => `var ${n}: ${T[t]} =`)
    .replace(/\b(vec[234])\(/g, '$1f(')
    .replace(/\batan\(/g, 'atan2(');
}
