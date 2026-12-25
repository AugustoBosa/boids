"""Gera src/modelos/animais.json: os animais do simulador, modelados na Sculta (https://github.com/wrong-nebula/sculta),
como os cães do Rodante (dog_chair/app/scripts/racas.py).

Uso: python scripts/animais.py            (precisa de numpy, scipy e do comando `sculta`)

Cada animal mede 1 do focinho à cauda e tem 3 níveis de detalhe: 0 (perto), 1 (médio), 2 (longe, ~10 triângulos, feito aqui).
Eixos do modelo: x = frente, y = cima, z = lado direito. Na Sculta: (z, -x, y), para o modelo ficar de pé.
Peso por vértice (4º valor): 0 = corpo, 1 = asa que bate. A nadadeira ondula pelo x, no shader.
"""
import json, struct, subprocess, sys, tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import numpy as np
from scipy.interpolate import PchipInterpolator

SAIDA = Path(__file__).parent.parent / 'src' / 'modelos' / 'animais.json'


# ---------- formas (texto na linguagem da Sculta) ----------
def pontos(ps):
    return '[' + ','.join(f'({z:.4f},{-x:.4f},{y:.4f})' for x, y, z in ps) + ']'


def corpo(chaves, aneis, lados):
    """chaves: (x, topo, fundo, meia largura), da cauda ao focinho."""
    c = np.array(sorted(chaves), float)
    # mais anéis perto das pontas, onde a curva fecha
    t = c[0, 0] + (c[-1, 0] - c[0, 0]) * (1 - np.cos(np.linspace(0, np.pi, aneis))) / 2
    linhas = []
    for x, topo, fundo, w in ((x, *PchipInterpolator(c[:, 0], c[:, 1:])(x)) for x in t):
        a = np.arange(lados) * 2 * np.pi / lados + np.pi / lados * (lados % 4 == 0)
        linhas.append(f'({x:.4f},[' + ','.join(f'({w * np.cos(k):.4f},{(topo + fundo) / 2 + (topo - fundo) / 2 * np.sin(k):.4f})' for k in a) + '])')
    return f'loft([{",".join(linhas)}]) | rot(90,0,0)'


def folha(linhas, esp=.012):
    """Superfície fina: linhas de pontos (x, y, z)."""
    return f'sheet([{",".join(pontos(l) for l in linhas)}],t={esp})'


def esfera(x, y, z, r, segs=8):
    return f'sphere({r},segs={segs},at=({z},{-x},{y}))'


def asa(perfil, lado, n=None):
    """perfil: (z, x da frente, x de trás, y). Devolve as linhas da folha, da raiz à ponta."""
    p = np.array(perfil, float)
    if n:
        p = np.column_stack([t := np.linspace(p[0, 0], p[-1, 0], n), PchipInterpolator(p[:, 0], p[:, 1:])(t)])
    return [[(fr, y, lado * z), ((fr + tr) / 2, y + .012, lado * z), (tr, y, lado * z)] for z, fr, tr, y in p]


# ---------- animais: detalhe d = 0 (perto) ou 1 (médio) ----------
# Cada parte: (texto da Sculta, cor(p, n) -> rgb 0..1, peso de asa)
liso = lambda *c: lambda p, n: np.tile(c, (len(p), 1))


def dorso_ventre(dorso, ventre, meio=0., faixa=.35):
    """Contrassombreamento: dorso escuro, ventre claro, conforme a normal."""
    def cor(p, n):
        t = np.clip((n[:, 1] - meio) / faixa * .5 + .5, 0, 1)[:, None]
        return np.array(ventre) * (1 - t) + np.array(dorso) * t
    return cor


def peixe(d):
    pele = dorso_ventre((.10, .30, .42), (.86, .93, .96), .25, .5)
    def cor(p, n):
        c = pele(p, n)
        faixa = np.exp(-((p[:, 1] - .035) / .012) ** 2)[:, None] * .5  # linha lateral dourada
        return c * (1 - faixa) + np.array((.95, .80, .42)) * faixa
    nad = liso(.42, .58, .66)
    partes = [
        (corpo([(-.36, .022, -.022, .012), (-.2, .06, -.062, .032), (0, .098, -.108, .052), (.18, .102, -.108, .058), (.34, .075, -.075, .046), (.45, .035, -.042, .026), (.5, .006, -.012, .006)],
               *((13, 10) if d == 0 else (6, 5))), cor, 0),
        (folha([[(-.34, .018, 0), (-.34, 0, 0), (-.34, -.018, 0)], [(-.41, .07, 0), (-.39, 0, 0), (-.41, -.07, 0)], [(-.5, .15, 0), (-.42, 0, 0), (-.5, -.15, 0)]]), nad, 0),
        (folha([[(.06, .095, 0), (-.08, .088, 0)], [(-.02, .165, 0), (-.10, .125, 0)]]), nad, 0),
    ]
    if d == 0:
        partes += [(folha([[(.20, -.05, s * .05), (.13, -.06, s * .048)], [(.10, -.10, s * .12), (.06, -.10, s * .10)]]), nad, 0) for s in (1, -1)]
        partes += [(folha([[(-.10, -.085, 0), (-.20, -.062, 0)], [(-.18, -.125, 0), (-.22, -.10, 0)]]), nad, 0)]
        partes += [(esfera(.385, .018, s * .036, .016), liso(.02, .03, .05), 0) for s in (1, -1)]
    return partes


def tubarao(d):
    pele = dorso_ventre((.25, .33, .40), (.90, .93, .94), -.25, .25)
    nad = liso(.24, .31, .38)
    partes = [
        (corpo([(-.38, .022, -.016, .014), (-.25, .042, -.036, .032), (-.05, .082, -.078, .07), (.15, .098, -.092, .086), (.32, .078, -.07, .072), (.44, .038, -.03, .044), (.5, .010, -.004, .012)],
               *((14, 12) if d == 0 else (7, 6))), pele, 0),
        (folha([[(-.35, .02, 0), (-.37, -.015, 0)], [(-.44, .12, 0), (-.42, .0, 0)], [(-.52, .22, 0), (-.485, .16, 0)]]), nad, 0),
        (folha([[(-.36, .005, 0), (-.39, .0, 0)], [(-.44, -.10, 0), (-.45, -.075, 0)]]), nad, 0),
        (folha([[(.12, .085, 0), (-.04, .072, 0)], [(.03, .16, 0), (-.05, .13, 0)], [(-.05, .225, 0), (-.075, .215, 0)]], .014), nad, 0),
    ] + [(folha([[(.22, -.04, s * .06), (.07, -.045, s * .06)], [(.10, -.07, s * .18), (.0, -.07, s * .16)], [(-.04, -.10, s * .30), (-.07, -.10, s * .285)]], .014), nad, 0) for s in (1, -1)]
    if d == 0:
        partes += [(folha([[(-.16, -.045, s * .03), (-.23, -.035, s * .025)], [(-.24, -.075, s * .09), (-.26, -.07, s * .08)]]), nad, 0) for s in (1, -1)]
        partes += [(folha([[(-.22, .04, 0), (-.27, .036, 0)], [(-.28, .07, 0), (-.29, .06, 0)]]), nad, 0)]
        partes += [(esfera(.385, .016, s * .056, .011), liso(.01, .01, .02), 0) for s in (1, -1)]
        # guelras: três riscos finos
        partes += [(folha([[(.225 - k * .025, .03, s * (.083 + k * .002)), (.219 - k * .025, .03, s * (.083 + k * .002))], [(.22 - k * .025, -.03, s * (.085 + k * .002)), (.214 - k * .025, -.03, s * (.085 + k * .002))]], .004),
                    liso(.10, .13, .17), 0) for s in (1, -1) for k in range(3)]
    return partes


def penas(base, ponta, raiz):
    """Asa mais escura na ponta e na borda de trás."""
    def cor(p, n):
        t = np.clip((np.abs(p[:, 2]) - raiz) / (.8 - raiz), 0, 1)[:, None] ** 1.5
        return np.array(base) * (1 - t) + np.array(ponta) * t
    return cor


def estorninho(d):
    def brilho(p, n):  # preto com reflexo verde e roxo, como a plumagem do estorninho
        t = (np.sin(p[:, 0] * 14 + n[:, 1] * 2) * .5 + .5)[:, None]
        return np.array((.10, .16, .20)) * (1 - t) + np.array((.20, .12, .28)) * t
    a = [(.03, .17, -.08, .035), (.22, .23, -.09, .045), (.42, .17, -.09, .05), (.62, .04, -.12, .045), (.82, -.14, -.19, .035)]
    cauda = folha([[(-.24, .015, -.035), (-.24, .02, 0), (-.24, .015, .035)], [(-.38, .01, -.075), (-.38, .015, 0), (-.38, .01, .075)], [(-.5, .0, -.10), (-.475, .005, 0), (-.5, .0, .10)]])
    partes = [
        (corpo([(-.30, .035, -.01, .02), (-.15, .075, -.065, .065), (.05, .095, -.095, .095), (.2, .095, -.07, .085), (.28, .09, -.03, .066), (.36, .09, -.015, .06), (.42, .062, .008, .034), (.44, .046, .02, .015)],
               *((14, 10) if d == 0 else (7, 5))), brilho, 0),
        (cauda, liso(.13, .12, .16), 0),
        (f'cone(0.017,0.002,0.09,segs={6 if d == 0 else 4}) | rot(90,0,0) | move(0,-0.465,0.034)', liso(.95, .72, .20), 0),
    ] + [(folha(asa(a, s, 9 if d == 0 else 3)), penas((.20, .17, .20), (.10, .09, .12), .1), 1) for s in (1, -1)]
    if d == 0:
        partes += [(esfera(.372, .052, s * .048, .012), liso(.0, .0, .0), 0) for s in (1, -1)]
    return partes


def falcao(d):
    def peito(p, n):  # dorso ardósia; ventre creme com barras
        c = dorso_ventre((.27, .32, .40), (.93, .86, .74), 0, .3)(p, n)
        barra = ((np.sin(p[:, 0] * 75) > .35) & (n[:, 1] < -.1) & (p[:, 0] < .2))[:, None]
        return np.where(barra, c * .45, c)
    a = [(.04, .17, -.07, .03), (.25, .25, -.09, .05), (.48, .21, -.08, .06), (.75, .03, -.10, .05), (1.02, -.24, -.29, .03)]
    partes = [
        (corpo([(-.28, .03, -.02, .025), (-.12, .07, -.06, .065), (.08, .095, -.095, .10), (.24, .09, -.075, .09), (.33, .085, -.03, .07), (.41, .078, -.018, .058), (.47, .045, .0, .03), (.49, .03, .01, .012)],
               *((18, 10) if d == 0 else (7, 6))), peito, 0),
        (folha([[(-.22, .01, -.04), (-.22, .015, 0), (-.22, .01, .04)], [(-.36, .005, -.075), (-.36, .01, 0), (-.36, .005, .075)], [(-.50, .0, -.085), (-.52, .005, 0), (-.50, .0, .085)]]), liso(.24, .28, .35), 0),
        (f'cone(0.02,0.002,0.05,segs={6 if d == 0 else 4}) | rot(120,0,0) | move(0,-0.485,0.014)', liso(.98, .78, .20), 0),
    ] + [(folha(asa(a, s, 10 if d == 0 else 3)), penas((.32, .37, .45), (.12, .14, .18), .15), 1) for s in (1, -1)]
    if d == 0:
        partes += [(esfera(.405, .045, s * .05, .013), liso(.0, .0, .0), 0) for s in (1, -1)]
    return partes


def morcego(d):
    pelo = dorso_ventre((.42, .27, .19), (.66, .48, .36), 0, .6)
    # membrana: borda de trás recortada entre os dedos; o y dos dedos sobe um pouco
    dedos = [(.04, .22, -.20, .02), (.20, .30, -.12, .05), (.33, .33, -.26, .055), (.50, .30, -.10, .05), (.64, .22, -.22, .045), (.80, .10, -.06, .035), (.95, -.10, -.17, .02)]
    def membrana(p, n):
        d_ = np.min([np.abs(np.abs(p[:, 2]) - z) for z in (.33, .64, .95)], axis=0)
        osso = np.exp(-(d_ / .035) ** 2)[:, None]
        return np.array((.50, .28, .24)) * (1 - osso) + np.array((.30, .17, .14)) * osso
    partes = [
        (corpo([(-.34, .02, -.02, .015), (-.2, .07, -.06, .06), (.0, .10, -.09, .095), (.16, .10, -.075, .09), (.25, .085, -.04, .065), (.33, .095, -.035, .07), (.41, .065, -.02, .042), (.45, .03, .0, .015)],
               *((13, 10) if d == 0 else (7, 5))), pelo, 0),
    ] + [(folha(asa(dedos, s, None if d == 0 else 4)), membrana, 1) for s in (1, -1)]
    # uropatágio: a pele entre as pernas e a cauda
    partes += [(folha([[(-.15, 0, -.06), (-.18, .005, 0), (-.15, 0, .06)], [(-.40, -.01, -.12), (-.5, 0, 0), (-.40, -.01, .12)]]), liso(.44, .25, .21), 0)]
    partes += [(folha([[(.335, .07, s * .055), (.31, .075, s * .015)], [(.345, .15, s * .085), (.325, .15, s * .05)], [(.35, .20, s * .08), (.345, .20, s * .072)]], .014), liso(.52, .32, .26), 0) for s in (1, -1)]
    if d == 0:
        partes += [(esfera(.41, .035, s * .032, .011), liso(.0, .0, .0), 0) for s in (1, -1)]
    return partes


def abelha(d):
    def listras(p, n):
        preta = (np.sin((p[:, 0] + .47) * 50) > .1)[:, None]
        return np.where(preta, np.array((.16, .10, .05)), np.array((.98, .72, .16)))
    pelo = liso(.80, .56, .18)
    a1 = [(.06, .16, .06, .15), (.30, .17, -.02, .19), (.52, .10, -.06, .20), (.62, -.0, -.06, .20)]
    a2 = [(.06, .04, -.03, .14), (.25, -.02, -.14, .17), (.40, -.09, -.17, .17)]
    transp = liso(.86, .92, .98)
    partes = [
        (corpo([(-.5, .0, -.03, .008), (-.44, .06, -.09, .06), (-.3, .13, -.13, .125), (-.15, .14, -.12, .13), (-.06, .08, -.07, .08), (-.02, .04, -.03, .03)], *((22, 10) if d == 0 else (9, 6))), listras, 0),
        (esfera(.10, .03, 0, .15, 12 if d == 0 else 6), pelo, 0),
        (f'{esfera(0, 0, 0, .1, 10 if d == 0 else 6)} | scale(1.1,0.75,1) | move(0,-0.31,0)', liso(.20, .13, .07), 0),
    ] + [(folha(asa(a, s, None if d == 0 else 3)), transp, 1) for a in ((a1, a2) if d == 0 else (a1,)) for s in (1, -1)]
    if d == 0:
        partes += [(esfera(.345, .02, s * .085, .042), liso(.05, .03, .03), 0) for s in (1, -1)]
        partes += [(folha([[(.37, .05, s * .03), (.37, .035, s * .03)], [(.46, .10, s * .06), (.46, .085, s * .06)], [(.5, .07, s * .09), (.5, .055, s * .09)]], .012), liso(.12, .08, .05), 0) for s in (1, -1)]
        partes += [(folha([[(x, -.07, s * .08), (x - .03, -.07, s * .08)], [(x - .03, -.14, s * .20), (x - .055, -.14, s * .20)], [(x - .10, -.25, s * .18), (x - .115, -.25, s * .18)]], .012), liso(.16, .10, .05), 0)
                   for s in (1, -1) for x in (.18, .09, 0)]
    return partes


def dardo(d, cor=(.92, .95, 1.)):
    """O boid clássico de Reynolds: uma seta."""
    s = f'loft([(-0.5,[(-0.22,-0.03),(0.22,-0.03),(0,0.12)]),(0.5,[(-0.004,-0.004),(0.004,-0.004),(0,0.004)])]) | rot(90,0,0)'
    return [(s, liso(*cor), 0)]


# nível 2: triângulos soltos (x, y, z); o shader ilumina os dois lados
def longe(comp, alt, larg, extras):
    """Bipirâmide de 4 lados e mais triângulos: (3 pontos, peso)."""
    f, t, m = (comp[1], 0, 0), (comp[0], 0, 0), comp[2]
    anel = [(m, alt, 0), (m, 0, larg), (m, -alt, 0), (m, 0, -larg)]
    tri = [((f, anel[k], anel[(k + 1) % 4]), 0) for k in range(4)] + [((t, anel[(k + 1) % 4], anel[k]), 0) for k in range(4)]
    return tri + extras


par = lambda *ps: [([(x, y, s * z) for x, y, z in ps], 1) for s in (1, -1)]
ANIMAIS = {
    'peixe': (peixe, longe((-.36, .5, .15), .105, .055, [([(-.33, 0, 0), (-.5, .15, 0), (-.5, -.15, 0)], 0)]), (.42, .60, .70), (.86, .93, .96)),
    'tubarao': (tubarao, longe((-.4, .5, .15), .09, .085, [([(-.36, 0, 0), (-.52, .2, 0), (-.45, -.09, 0)], 0), ([(.1, .08, 0), (-.07, .22, 0), (-.05, .07, 0)], 0)]), (.25, .33, .40), (.90, .93, .94)),
    'estorninho': (estorninho, longe((-.5, .5, .1), .09, .09, par((.2, .03, .04), (-.08, .03, .04), (-.16, .035, .82))), (.14, .14, .22), (.14, .14, .22)),
    'falcao': (falcao, longe((-.5, .5, .1), .09, .09, par((.22, .03, .04), (-.08, .03, .04), (-.26, .03, 1.02))), (.30, .35, .43), (.80, .74, .64)),
    'morcego': (morcego, longe((-.4, .45, .1), .1, .09, par((.28, .03, .04), (-.2, .03, .04), (.05, .03, .95))), (.45, .28, .22), (.6, .43, .33)),
    'abelha': (abelha, longe((-.5, .4, -.1), .14, .14, par((.14, .15, .05), (-.04, .15, .05), (.02, .2, .6))), (.90, .64, .15), (.6, .4, .1)),
    'dardo': (dardo, longe((-.5, .5, -.4), .1, .2, []), (.92, .95, 1.), (.92, .95, 1.)),
}


# ---------- Sculta → malha ----------
TIPO = {5126: 'f4', 5123: 'u2', 5121: 'u1', 5125: 'u4'}
COMP = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}


def ler(arq):
    b = Path(arq).read_bytes()
    n = struct.unpack('<I', b[12:16])[0]
    return json.loads(b[20:20 + n]), b[28 + n:]


def acessor(j, bin_, i):
    a = j['accessors'][i]
    v = j['bufferViews'][a['bufferView']]
    c = COMP[a['type']]
    return np.frombuffer(bin_, TIPO[a['componentType']], a['count'] * c, v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, c)


def soldar(v, f):
    _, i, inv = np.unique(np.round(v, 5), axis=0, return_index=True, return_inverse=True)
    f = inv.ravel()[f]
    return v[i], f[(f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])]


def normais(v, f):
    n = np.zeros_like(v)
    fn = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
    for k in range(3):
        np.add.at(n, f[:, k], fn)
    return n / np.maximum(np.linalg.norm(n, axis=1), 1e-12)[:, None]


def esculpir(partes, pasta, nome):
    (pasta / f'{nome}.sculta').write_text('\n'.join(f'p{k:02d} = {s}' for k, (s, *_) in enumerate(partes)))
    saida = pasta / f'{nome}.glb'
    r = subprocess.run(['sculta', 'eval', '--strict', '--scene', '--out', str(saida), str(pasta / f'{nome}.sculta')], capture_output=True, text=True)
    if r.returncode:
        sys.exit(f'{nome}: {r.stdout}{r.stderr}')
    j, bin_ = ler(saida)
    por_nome = {no['name']: no for no in j['nodes'] if 'mesh' in no}
    V, N, C, F, base = [], [], [], [], 0
    for k, (_, cor, peso) in enumerate(partes):
        no = por_nome[f'p{k:02d}']
        assert 'matrix' not in no, no
        eixo, w = np.array(no.get('rotation', [0, 0, 0, 1])[:3]), no.get('rotation', [0, 0, 0, 1])[3]
        for p in j['meshes'][no['mesh']]['primitives']:
            v = acessor(j, bin_, p['attributes']['POSITION']).astype(float) * no.get('scale', [1, 1, 1])
            v = v + 2 * np.cross(eixo, np.cross(eixo, v) + w * v) + no.get('translation', [0, 0, 0])
            v, f = soldar(v, acessor(j, bin_, p['indices']).reshape(-1, 3).astype(int))
            # o glTF é Y para cima: (X, Z, -Y) da Sculta = (z, y, x) do modelo; trocar dois eixos inverte as faces
            v, f = v[:, [2, 1, 0]], f[:, ::-1]
            n = normais(v, f)
            V.append(np.column_stack([v, np.full(len(v), peso)])); N.append(n); C.append(np.clip(cor(v, n), 0, 1)); F.append(f + base)
            base += len(v)
    return map(np.vstack, (V, N, C, F))


def nivel2(nome, tris, cor, ventre):
    V, N, C = [], [], []
    for t, peso in tris:
        t = np.array(t, float)
        n = np.cross(t[1] - t[0], t[2] - t[0]); n /= np.linalg.norm(n)
        if n @ (t.mean(0) - (.05, 0, 0)) < 0: n = -n
        for p in t:
            V.append([*p, peso]); N.append(n); C.append((.86, .92, .98) if peso and nome == 'abelha' else ventre if n[1] < -.2 and not peso else cor)
    return np.array(V), np.array(N), np.array(C), np.arange(len(V)).reshape(-1, 3)


def compacto(v, n, c, f):
    return dict(p=np.round(v * 1000).astype(int).ravel().tolist(), n=np.round(n * 100).astype(int).ravel().tolist(),
                c=np.round(c * 255).astype(int).ravel().tolist(), i=f.astype(int).ravel().tolist())


if __name__ == '__main__':
    saida = {}
    with tempfile.TemporaryDirectory() as t, ThreadPoolExecutor(6) as fila:
        malhas = {(nome, d): fila.submit(lambda nome=nome, faz=faz, d=d: tuple(esculpir(faz(d), Path(t), f'{nome}{d}'))) for nome, (faz, *_) in ANIMAIS.items() for d in (0, 1)}
        for nome, (_, l2, cor, ventre) in ANIMAIS.items():
            niveis = [malhas[nome, d].result() for d in (0, 1)] + [nivel2(nome, l2, cor, ventre)]
            v = niveis[0][0]
            assert .9 < np.ptp(v[:, 0]) < 1.15, (nome, np.ptp(v[:, 0]))
            assert np.allclose(v[:, 2].min(), -v[:, 2].max(), atol=.01), nome  # simétrico
            print(f'{nome:11s} triângulos:', *(len(x[3]) for x in niveis), ' x', v[:, 0].min().round(2), v[:, 0].max().round(2), ' envergadura', np.ptp(v[:, 2]).round(2))
            saida[nome] = [compacto(*x) for x in niveis]
    SAIDA.write_text(json.dumps(saida, separators=(',', ':')))
    print(f'{SAIDA} {SAIDA.stat().st_size // 1024} KB')
