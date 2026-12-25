import { useState, type CSSProperties, type ReactNode } from 'react'
import { ArrowRight, Eye, Gauge, Keyboard, Link2, Search, Video } from 'lucide-react'
import { num, tr } from '../i18n'
import { acesso } from '../acesso'
import { BotaoPausa } from '../components/BotaoPausa'
import { Chave } from '../components/Chave'
import { FUNDOS, MiniSim } from '../components/MiniSim'
import { Modelo } from '../components/Modelo'
import { estadoDoBando } from '../components/Placar'
import { ANIMAIS } from '../animais.js'
import { MAX_GPU } from '../params.js'
import { ANIMAL, CACA, REGRA } from '../textos'
import type { NomeAnimal } from '../useSimulador'
import './Guia.css'

function Bloco({ titulo, children, vista, inverso }: { titulo: string; children: ReactNode; vista: ReactNode; inverso?: boolean }) {
  return (
    <article className={`guia-bloco${inverso ? ' inverso' : ''}`}>
      <div className="guia-txt"><h2>{titulo}</h2>{children}</div>
      <div className="guia-quadro">{vista}</div>
    </article>
  )
}
function Faixa({ nome, valor, min, max, passo, texto, aoMudar }: { nome: string; valor: number; min: number; max: number; passo: number; texto: string; aoMudar: (v: number) => void }) {
  return (
    <label className="guia-faixa">
      <span>{nome}<strong className="num" aria-hidden="true">{texto}</strong></span>
      <input type="range" min={min} max={max} step={passo} value={valor} aria-valuetext={texto} style={{ '--p': `${((valor - min) / (max - min)) * 100}%` } as CSSProperties} onChange={(e) => aoMudar(e.currentTarget.valueAsNumber)} />
    </label>
  )
}

const REGRAS = [['separacao', 'sep', 1], ['alinhamento', 'ali', 1.8], ['coesao', 'coe', 1]] as const

export function Guia() {
  const [parado, setParado] = useState(acesso.movimento)
  const [ligadas, setLigadas] = useState({ separacao: true, alinhamento: true, coesao: true })
  const [angulo, setAngulo] = useState(270)
  const [raio, setRaio] = useState(0.2)
  const [acaso, setAcaso] = useState(0.05)
  const [medida, setMedida] = useState({ ordem: 0, giro: 0 })
  const [rapidez, setRapidez] = useState(2)
  const [confusao, setConfusao] = useState(0.2)
  const [capturas, setCapturas] = useState(0)
  const regras = Object.fromEntries(REGRAS.map(([k, , v]) => [k, ligadas[k] ? v : 0]))
  const sem = REGRAS.filter(([k]) => !ligadas[k])
  const efeito = sem.length === 0 ? tr('As três juntas: um bando que anda unido sem ninguém bater.', 'All three together: a group that moves as one without anyone colliding.')
    : sem.length > 1 ? tr('Com uma regra só, ou nenhuma, não se forma um bando de verdade.', 'With only one rule, or none, no real group forms.')
    : { separacao: tr('Sem separação, eles se amontoam uns sobre os outros.', 'Without separation, they pile up on top of each other.'), alinhamento: tr('Sem alinhamento, ficam juntos, mas cada um aponta para um lado.', 'Without alignment, they stay together but each one points its own way.'), coesao: tr('Sem coesão, vão na mesma direção, mas o bando se espalha.', 'Without cohesion, they go the same way but the group spreads out.') }[sem[0][0]]

  const natureza: [NomeAnimal, string][] = [
    ['peixe', tr('Num cardume, cada sardinha sente o movimento das vizinhas pelos olhos e pela linha lateral, um sensor ao longo do corpo. Assim o cardume inteiro desvia de um tubarão em um instante.', 'In a school, each sardine senses its neighbors with its eyes and its lateral line, a sensor along the body. That way the whole school dodges a shark in an instant.')],
    ['estorninho', tr('No fim da tarde, milhares de estorninhos dançam no céu antes de dormir. Pesquisadores filmaram as revoadas em Roma e viram que cada ave acompanha só umas sete vizinhas.', 'At dusk, thousands of starlings dance in the sky before roosting. Researchers filmed the flocks in Rome and saw that each bird keeps track of only about seven neighbors.')],
    ['morcego', tr('Colônias enormes saem das cavernas ao anoitecer em colunas que serpenteiam. Os morcegos evitam bater usando o eco dos próprios gritos.', 'Huge colonies leave their caves at nightfall in winding columns. Bats avoid collisions using the echo of their own calls.')],
    ['abelha', tr('Um enxame em busca de casa nova voa junto, mas cada abelha faz seu próprio caminho dentro da nuvem. É coesão com pouco alinhamento.', 'A swarm looking for a new home flies together, but each bee takes its own path inside the cloud. It is cohesion with little alignment.')],
  ]
  const tutoriais: [string, string, string][] = [
    [tr('Assuste um cardume', 'Scare a school'), tr('Use o botão direito, ou Shift + botão direito em 3D, no meio dos peixes. Veja o vazio se abrir e o cardume se fechar atrás.', 'Use the right button, or Shift + right button in 3D, in the middle of the fish. Watch the gap open and the school close behind it.'), '#/sim?d=2&f=bando&e=peixe'],
    [tr('Quebre o alinhamento', 'Break the alignment'), tr('Baixe o Alinhamento até zero e acompanhe a Ordem do bando cair. Suba de novo e veja quanto tempo ela leva para voltar.', 'Lower Alignment to zero and watch the Group order fall. Raise it again and see how long it takes to come back.'), '#/sim?d=2&f=migracao&e=estorninho'],
    [tr('Entre na roda', 'Join the mill'), tr('Ligue a Lupa, clique num peixe e aperte Seguir. A câmera vai junto com ele em volta do vazio.', 'Turn on the Magnifier, click a fish and press Follow. The camera goes along with it around the empty center.'), '#/sim?d=3&f=roda&e=peixe'],
    [tr('Solte os falcões', 'Release the falcons'), tr('Em Predadores, dê regras diferentes a cada falcão e veja quem captura mais. O número na cena é o mesmo do painel.', 'In Predators, give each falcon different rules and see which one catches more. The number in the scene is the same as in the panel.'), '#/sim?d=3&f=panico&e=estorninho'],
    [tr('Ache o bando mais seguro', 'Find the safest group'), tr('Acelere para 10x, espere 1 minuto da simulação e troque a formação. A lista em Predadores mostra qual perdeu menos animais.', 'Speed up to 10x, wait 1 simulation minute and change the formation. The list in Predators shows which one lost fewer animals.'), '#/sim?d=2&f=bando&e=peixe&n=1500&p=3&x=2_1_0.6_4_3_0.2_perto'],
    [tr('Encha o céu', 'Fill the sky'), tr('Em Controles, suba a Quantidade aos poucos. Com a placa de vídeo dá para chegar a {n}.', 'In Controls, raise the Amount little by little. With the graphics card you can reach {n}.', { n: num(MAX_GPU) }), '#/sim?d=3&f=grupos&e=estorninho&n=50000'],
  ]
  const recursos = [
    [Search, tr('Lupa', 'Magnifier'), tr('Amplia um animal e mostra, em setas, o que cada regra pede a ele.', 'Magnifies one animal and shows, with arrows, what each rule asks of it.')],
    [Video, tr('Câmera que segue', 'Camera that follows'), tr('Acompanhe um animal por dentro do bando, em 2D ou 3D.', 'Travel with one animal inside the group, in 2D or 3D.')],
    [Gauge, tr('Velocidade', 'Speed'), tr('De 0,25x, para ver cada decisão, até 10x.', 'From 0.25x, to see every decision, up to 10x.')],
    [Eye, tr('Acessibilidade', 'Accessibility'), tr('Modo daltônico, mais contraste e menos movimento, no menu do topo.', 'Color blind mode, more contrast and less motion, in the top menu.')],
    [Keyboard, tr('Teclado e leitor de tela', 'Keyboard and screen reader'), tr('Tudo funciona sem mouse, e cada ação é anunciada.', 'Everything works without a mouse, and each action is announced.')],
    [Link2, tr('Link e imagem', 'Link and image'), tr('Copie um link com o seu bando ou salve a cena em PNG.', 'Copy a link with your group or save the scene as a PNG.')],
  ] as const
  const faq: [string, string][] = [
    [tr('De onde vem o nome?', 'Where does the name come from?'), tr('Craig Reynolds criou o modelo em 1986 e chamou cada ave simulada de boid, de “bird-oid object”: objeto parecido com um pássaro.', 'Craig Reynolds created the model in 1986 and called each simulated bird a boid, from “bird-oid object”: an object that looks like a bird.')],
    [tr('Os animais de verdade fazem isso?', 'Do real animals do this?'), tr('O modelo é uma simplificação. Ele mostra que regras locais bastam para criar um bando parecido, mas cada espécie tem sentidos e hábitos próprios.', 'The model is a simplification. It shows that local rules are enough to create a similar group, but each species has its own senses and habits.')],
    [tr('Onde se usa isso?', 'Where is it used?'), tr('Em cinema e jogos, para animar multidões e bandos, e no estudo de grupos de drones e robôs.', 'In films and games, to animate crowds and flocks, and in the study of drone and robot groups.')],
    [tr('Por que cada vez sai diferente?', 'Why is it different every time?'), tr('As posições iniciais são sorteadas. Pequenas diferenças no começo crescem e mudam o caminho do bando.', 'The starting positions are random. Small differences at the start grow and change the path of the group.')],
    [tr('Está lento. O que eu faço?', 'It is slow. What do I do?'), tr('Ligue a Quantidade automática em Controles. Se o seu navegador não dá acesso à placa de vídeo, a simulação usa o processador, com menos animais.', 'Turn on Automatic amount in Controls. If your browser does not give access to the graphics card, the simulation uses the processor, with fewer animals.')],
  ]

  return (
    <div className="guia">
      <header className="guia-intro">
        <h1>{tr('Como funciona um bando', 'How a flock works')}</h1>
        <p>
          {tr(
            'Não há chefe, nem plano, nem mapa. Cada animal olha para os poucos que estão perto e ajusta o próprio rumo muitas vezes por segundo. O bando é o resultado. Isso se chama emergência.',
            'There is no boss, no plan and no map. Each animal looks at the few that are close and adjusts its own course many times per second. The flock is the result. This is called emergence.',
          )}
        </p>
      </header>

      <Bloco titulo={tr('As três regras', 'The three rules')} vista={<MiniSim marcar="tudo" count={80} tamanho={1.8} velocidade={0.6} pausado={parado} regras={{ ...regras, raio: 0.2 }} label={tr('Cardume com um peixe em destaque e as setas das três regras', 'School with one highlighted fish and the arrows of the three rules')} />}>
        <p>{tr('O peixe em destaque só reage a quem está dentro do círculo dele. Cada seta é uma regra. Desligue uma e veja o que falta.', 'The highlighted fish only reacts to those inside its circle. Each arrow is a rule. Turn one off and see what is missing.')}</p>
        <div className="guia-chaves">
          {REGRAS.map(([k, c]) => {
            const [nome, frase] = REGRA[k]()
            return (
              <Chave key={k} className={`c-${c}`} ligada={ligadas[k]} dica={frase} aoMudar={() => setLigadas({ ...ligadas, [k]: !ligadas[k] })}>
                <i className="cor" aria-hidden="true" />{nome}
              </Chave>
            )
          })}
        </div>
        <p className="guia-dica" role="status">{efeito}</p>
      </Bloco>

      <Bloco inverso titulo={tr('O que cada um enxerga', 'What each one sees')} vista={<MiniSim marcar="visao" animal="estorninho" count={110} tamanho={1.7} velocidade={0.6} pausado={parado} regras={{ angulo, raio, volta: true }} label={tr('Revoada com o campo de visão de um estorninho', 'Flock with the field of view of one starling')} />}>
        <p>{tr('Quem está atrás fica num ponto cego. Com a visão bem estreita, cada um só segue quem está à frente, e o bando vira filas. Enxergando mais longe, os grupos se juntam.', 'Those behind are in a blind spot. With very narrow vision, each one only follows whoever is ahead, and the flock turns into lines. Seeing farther, the groups merge.')}</p>
        <Faixa nome={tr('Campo de visão', 'Field of view')} valor={angulo} min={60} max={360} passo={10} texto={`${num(angulo)}°`} aoMudar={setAngulo} />
        <Faixa nome={tr('Alcance da visão', 'Sight distance')} valor={raio} min={0.06} max={0.2} passo={0.01} texto={num(raio, 2)} aoMudar={setRaio} />
      </Bloco>

      <Bloco titulo={tr('Ordem e bagunça', 'Order and disorder')} vista={<MiniSim animal="dardo" count={220} pausado={parado} regras={{ alinhamento: 2.4, coesao: 0.4, raio: 0.16, ruido: acaso, volta: true }} aoMedir={setMedida} label={tr('Setas que se alinham ou se espalham conforme o acaso', 'Arrows that line up or scatter depending on randomness')} />}>
        <p>{tr('Ninguém segue as regras com perfeição. Um pouco de acaso deixa o bando vivo. Passando de certo ponto, a direção comum desaparece de repente.', 'Nobody follows the rules perfectly. A little randomness makes the flock feel alive. Past a certain point, the shared direction suddenly disappears.')}</p>
        <Faixa nome={tr('Acaso', 'Randomness')} valor={acaso} min={0} max={1} passo={0.05} texto={`${num(acaso * 100)}%`} aoMudar={setAcaso} />
        <p className="guia-ordem"><strong className="num">{num(medida.ordem * 100)}%</strong><span>{tr('de ordem', 'order')}. {estadoDoBando(medida)}.</span></p>
      </Bloco>

      <Bloco inverso titulo={tr('A fuga em conjunto', 'Escaping together')} vista={<MiniSim predador count={260} tamanho={1.2} pausado={parado} regras={{ coesao: 1.2, raio: 0.14 }} label={tr('Cardume fugindo de um predador', 'School fleeing from a predator')} />}>
        <p>{tr('Quem vê o predador vira na hora. Os vizinhos copiam a virada pelo alinhamento, e o susto atravessa o bando mais rápido do que o próprio predador.', 'Whoever sees the predator turns at once. The neighbors copy the turn through alignment, and the scare crosses the group faster than the predator itself.')}</p>
        <p className="guia-dica">{tr('Passe o cursor ou o dedo sobre a água: o predador é você.', 'Move the cursor or your finger over the water: the predator is you.')}</p>
      </Bloco>

      <Bloco titulo={tr('Como os predadores caçam', 'How the predators hunt')} vista={<MiniSim cacar={{ velocidade: rapidez, confusao }} count={200} tamanho={1.2} pausado={parado} regras={{ raio: 0.14 }} aoMedir={(m) => setCapturas(m.capturas)} label={tr('Predador perseguindo um cardume; cada captura abre um anel com −1', 'Predator chasing a school; each catch opens a ring with −1')} />}>
        <ol className="guia-caca">
          <li><strong>{tr('Escolhe.', 'It picks.')}</strong> {tr('Entre as presas que enxerga, vai na mais perto, na mais isolada ou em qualquer uma.', 'Among the prey it can see, it goes for the closest, the most isolated or any of them.')}</li>
          <li><strong>{tr('Persegue.', 'It chases.')}</strong> {tr('Corre atrás dela até o fôlego acabar. Se outra encostar na boca antes, serve.', 'It runs after it until its stamina ends. If another one touches its mouth first, that one will do.')}</li>
          <li><strong>{tr('Captura.', 'It catches.')}</strong> {tr('Um anel com −1 marca o lugar, e o animal sai do bando. Muitas vizinhas em volta confundem o predador, e o bote pode falhar.', 'A ring with −1 marks the spot, and the animal leaves the group. Many neighbors around confuse the predator, and the strike can fail.')}</li>
          <li><strong>{tr('Descansa.', 'It rests.')}</strong> {tr('Pegando ou desistindo, plana um pouco antes de caçar de novo.', 'After catching or giving up, it glides for a while before hunting again.')}</li>
        </ol>
        <Faixa nome={CACA.velocidade()[0]} valor={rapidez} min={1} max={3} passo={0.05} texto={CACA.velocidade()[2](rapidez)} aoMudar={setRapidez} />
        <Faixa nome={CACA.confusao()[0]} valor={confusao} min={0} max={1} passo={0.05} texto={CACA.confusao()[2](confusao)} aoMudar={setConfusao} />
        <p className="guia-ordem"><strong className="num">{num(capturas)}</strong><span>{tr('capturados', 'caught')}</span></p>
      </Bloco>

      <section className="guia-parte">
        <h2>{tr('Onde ver na natureza', 'Where to see it in nature')}</h2>
        <ul className="guia-natureza">
          {natureza.map(([a, texto]) => (
            <li key={a}>
              <span className="guia-animal" style={{ background: FUNDOS[ANIMAIS[a].ambiente] }}><Modelo animal={a} gira={!parado} /></span>
              <h3>{ANIMAL[a]().nome}</h3>
              <p>{texto}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="guia-parte">
        <h2>{tr('Experimente no simulador', 'Try it in the simulator')}</h2>
        <ol className="guia-tutoriais">
          {tutoriais.map(([t, texto, href]) => (
            <li key={href}><h3>{t}</h3><p>{texto}</p><a className="btn btn-fantasma" href={href} aria-label={`${tr('Abrir', 'Open')}: ${t}`}>{tr('Abrir', 'Open')}<ArrowRight className="ico" aria-hidden="true" /></a></li>
          ))}
        </ol>
      </section>

      <section className="guia-parte">
        <h2>{tr('O que o simulador tem', 'What the simulator has')}</h2>
        <ul className="guia-recursos">{recursos.map(([Icone, t, texto]) => <li key={t}><Icone className="ico" aria-hidden="true" /><h3>{t}</h3><p>{texto}</p></li>)}</ul>
      </section>

      <section className="guia-parte">
        <h2>{tr('Perguntas comuns', 'Common questions')}</h2>
        <div className="guia-faq">{faq.map(([q, r]) => <details key={q}><summary>{q}</summary><p>{r}</p></details>)}</div>
        <a className="btn btn-primario" href="#/sim">{tr('Abrir simulador', 'Open simulator')}<ArrowRight className="ico" aria-hidden="true" /></a>
      </section>
      <BotaoPausa className="guia-pausa" pausado={parado} aoMudar={setParado} />
    </div>
  )
}
