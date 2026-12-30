// Passagens da página inicial e do Despertador. Ficam aqui para funcionar sem internet.

import { settingsStore } from './settings-store.ts';

export interface Passage {
  text: string;
  reference: string;
}

export const BIBLE_CREDIT = 'As passagens são da Bíblia Livre, de Diego Santos, Mario Sérgio e Marco Teles, com a licença Creative Commons Atribuição 3.0 Brasil (creativecommons.org/licenses/by/3.0/br).';

/** Texto copiado do arquivo original, em ebible.org (porbr2018). */
const PASSAGES: Passage[] = [
  { text: 'Deus é nosso refúgio e fortaleza, um socorro bem presente na angústia.', reference: 'Salmo 46:1' },
  { text: 'Não andeis, pois, ansiosos pelo dia de amanhã, porque o amanhã se preocupará consigo mesmo. Basta a cada dia o seu mal.', reference: 'Mateus 6:34' },
  { text: 'Mas os que confiam no SENHOR renovarão as forças, subirão com asas como águias; correrão, e não se cansarão; caminharão, e não se fatigarão.', reference: 'Isaías 40:31' },
  { text: 'Confia no SENHOR com todo o teu coração, e não te apoies no teu próprio entendimento. Reconhece-o em todos os teus caminhos, e ele endireitará as tuas veredas.', reference: 'Provérbios 3:5-6' },
  { text: 'Alegrai-vos sempre. Orai sem cessar. Agradecei em tudo, pois essa é a vontade de Deus em Cristo Jesus para vós mesmos.', reference: '1 Tessalonicenses 5:16-18' },
  { text: 'O amigo ama em todo tempo, e o irmão nasce para a adversidade.', reference: 'Provérbios 17:17' },
  { text: 'Tua palavra é lâmpada para os meus pés e luz para o meu caminho.', reference: 'Salmo 119:105' },
  { text: 'Ponho o SENHOR continuamente diante de mim; porque ele está à minha direita, não serei abalado.', reference: 'Salmo 16:8' },
  { text: 'Minha alma espera somente em Deus; dele vem a minha salvação.', reference: 'Salmo 62:1' },
  { text: 'Bendize ao SENHOR, ó minha alma; e não te esqueças de nenhum de seus benefícios.', reference: 'Salmo 103:2' },
  { text: 'Tu és meu refúgio e meu escudo; espero em tua palavra.', reference: 'Salmo 119:114' },
  { text: 'Então, que diremos acerca dessas coisas? Se Deus é por nós, quem será contra nós?', reference: 'Romanos 8:31' },
  { text: 'E a luz brilha nas trevas; e as trevas não a compreenderam.', reference: 'João 1:5' },
  { text: 'Nós o amamos, porque ele nos amou primeiro.', reference: '1 João 4:19' },
  { text: 'O nome do SENHOR é uma torre forte; o justo correrá até ele, e ficará seguro.', reference: 'Provérbios 18:10' },
  { text: 'Acima de tudo o que se deve guardar, guarda o teu coração; porque dele procedem as fontes da vida.', reference: 'Provérbios 4:23' },
  { text: 'O SENHOR está perto dos quebrantados de coração, e salva os contritos de espírito.', reference: 'Salmo 34:18' },
  { text: 'Cria em mim um coração puro, ó Deus; e renova dentro de mim um espírito firme.', reference: 'Salmo 51:10' },
  { text: 'A paz eu vos deixo, minha paz eu vos dou; não dou como o mundo dá. Não se perturbe o vosso coração, nem tenha medo.', reference: 'João 14:27' },
  { text: 'Buscai ao SENHOR enquanto se pode achar; invocai-o enquanto ele está perto.', reference: 'Isaías 55:6' },
  { text: 'Tu me farás ver o caminho da vida; em tua presença há fartura de alegrias; delícias estão à tua direita para sempre.', reference: 'Salmo 16:11' },
  { text: 'Os que semeiam com lágrimas colherão com júbilo.', reference: 'Salmo 126:5' },
  { text: 'O SENHOR é bom, é fortaleza no dia da angústia; ele conhece os que nele confiam.', reference: 'Naum 1:7' },
  { text: 'Este é o dia que o SENHOR fez; jubilemos e nos alegremos nele.', reference: 'Salmo 118:24' },
  { text: 'Minha carne e meu coração podem se consumir, mas Deus é a fortaleza do meu coração, e minha porção para sempre.', reference: 'Salmo 73:26' },
  { text: 'Faze-me ouvir tua leal bondade pela manhã, pois em ti confio; faze-me saber o caminho que devo seguir, porque a ti elevo minha alma.', reference: 'Salmo 143:8' },
  { text: 'O SENHOR está perto de todos os que o invocam, de todos os que o invocam com sinceridade.', reference: 'Salmo 145:18' },
  { text: 'Ora, a fé é a certeza das coisas que se esperam, e a prova das coisas que não se veem.', reference: 'Hebreus 11:1' },
  { text: 'Pois o SENHOR é bom, seu leal amor dura para sempre; e sua fidelidade de geração em geração.', reference: 'Salmo 100:5' },
  { text: 'Vede como é bom e agradável que os irmãos vivam em união!', reference: 'Salmo 133:1' },
  { text: 'Não temas, porque eu estou contigo; não te assombres, porque eu sou teu Deus. Eu te fortaleço, te ajudo, e te sustento com a minha mão direita de justiça.', reference: 'Isaías 41:10' },
  { text: 'Ele dá força ao cansado, e multiplica as forças daquele que não tem vigor.', reference: 'Isaías 40:29' },
  { text: 'Agrada-te no SENHOR, e ele te concederá os desejos de teu coração.', reference: 'Salmo 37:4' },
  { text: 'Toda boa dádiva e todo dom perfeito vem do alto, e desce do Pai das luzes, em quem não há mudança nem sombra de variação.', reference: 'Tiago 1:17' },
  { text: 'Mesmo assim eu me alegrarei no SENHOR, terei prazer no Deus de minha salvação.', reference: 'Habacuque 3:18' },
  { text: 'O ódio desperta brigas; mas o amor cobre todas as transgressões.', reference: 'Provérbios 10:12' },
  { text: 'Pois Deus não nos deu espírito de medo; mas sim de força, de amor, e de moderação.', reference: '2 Timóteo 1:7' },
  { text: 'Alegrai-vos na esperança. Sede pacientes na aflição. Perseverai na oração.', reference: 'Romanos 12:12' },
  { text: 'Ensina-nos a contar nossos dias, de maneira que alcancemos um coração sábio.', reference: 'Salmo 90:12' },
  { text: 'Busquei ao SENHOR, e ele me respondeu, e me livrou de todos os meus temores.', reference: 'Salmo 34:4' },
  { text: 'Vinde a mim todos vós que estais cansados e sobrecarregados, e eu vos farei descansar.', reference: 'Mateus 11:28' },
  { text: 'Os céus declaram a glória de Deus; e o firmamento anuncia a obra de suas mãos.', reference: 'Salmo 19:1' },
  { text: 'Jesus Cristo é o mesmo ontem, hoje, e eternamente.', reference: 'Hebreus 13:8' },
  { text: 'Posso todas as coisas em Cristo que me fortalece.', reference: 'Filipenses 4:13' },
  { text: 'Levanto meus olhos aos montes. De onde virá meu socorro? Meu socorro vem do SENHOR, que fez o céu e a terra.', reference: 'Salmo 121:1-2' },
  { text: 'É pelas leais bondades do SENHOR que não somos consumidos, porque suas misericórdias não têm fim. Elas se renovam a cada manhã; grande é tua fidelidade.', reference: 'Lamentações 3:22-23' },
  { text: 'Porque onde estiver vosso tesouro, ali estará também vosso coração.', reference: 'Mateus 6:21' },
  { text: 'Mas buscai primeiramente o reino de Deus e sua justiça, e todas essas coisas vos serão acrescentadas.', reference: 'Mateus 6:33' },
  { text: 'O coração do homem planeja seu caminho, mas é o SENHOR que dirige seus passos.', reference: 'Provérbios 16:9' },
  { text: 'O SENHOR te abençoe, e te guarde: Faça resplandecer o SENHOR seu rosto sobre ti, e tenha de ti misericórdia: O SENHOR levante a ti seu rosto, e ponha em ti paz.', reference: 'Números 6:24-26' },
  { text: 'Para todas as coisas há um tempo determinado, e todo propósito abaixo do céu tem o seu tempo.', reference: 'Eclesiastes 3:1' },
  { text: 'Entrega tua carga sobre o SENHOR, e ele te sustentará; ele jamais permitirá que o justo venha a cair.', reference: 'Salmo 55:22' },
  { text: 'Alegrai-vos sempre no Senhor. Volto a dizer: alegrai-vos.', reference: 'Filipenses 4:4' },
  { text: 'Confia tuas obras ao SENHOR, e teus pensamentos serão firmados.', reference: 'Provérbios 16:3' },
  { text: 'Vós sois a luz do mundo; não se pode esconder uma cidade fundada sobre o monte.', reference: 'Mateus 5:14' },
  { text: 'O SENHOR é meu pastor, nada me faltará.', reference: 'Salmo 23:1' },
  { text: 'Não sejas vencido pelo mal, mas vence o mal com o bem.', reference: 'Romanos 12:21' },
  { text: 'A resposta suave desvia o furor, mas a palavra pesada faz a ira aumentar.', reference: 'Provérbios 15:1' },
  { text: 'E agora continuam a fé, a esperança, e o amor, estes três; porém o maior destes é o amor.', reference: '1 Coríntios 13:13' },
  { text: 'Quando eu temer, confiarei em ti.', reference: 'Salmo 56:3' },
  { text: 'Todas as vossas coisas sejam feitas em amor.', reference: '1 Coríntios 16:14' },
  { text: 'O SENHOR guardará tua saída e tua entrada, desde agora e para sempre.', reference: 'Salmo 121:8' },
  { text: 'Por fim, meus irmãos, fortalecei-vos no Senhor e na força do seu poder.', reference: 'Efésios 6:10' },
  { text: 'O SENHOR é minha luz e minha salvação; a quem temerei? O SENHOR é a força da minha vida; de quem terei medo?', reference: 'Salmo 27:1' },
  { text: 'Ainda que eu ande pelo vale da sombra da morte, não temerei mal algum, porque tu estás comigo; tua vara e teu cajado me confortam.', reference: 'Salmo 23:4' },
  { text: 'Grandes coisas o SENHOR fez a nós; por isso estamos alegres.', reference: 'Salmo 126:3' },
  { text: 'Porém não cansemos de fazer o bem, pois no tempo devido colheremos, se não desistirmos.', reference: 'Gálatas 6:9' },
  { text: 'Eu te instruirei, e te ensinarei o caminho que deves seguir; eu te aconselharei com meus olhos sobre ti.', reference: 'Salmo 32:8' },
  { text: 'Clama a mim, e eu te responderei; e te direi coisas grandes e difíceis que tu não conheces.', reference: 'Jeremias 33:3' },
  { text: 'Aquietai-vos, e sabei que eu sou Deus; serei exaltado entre as nações; serei exaltado sobre a terra.', reference: 'Salmo 46:10' },
  { text: 'E acima de tudo isto, revesti-vos do amor, que é o vínculo da perfeição.', reference: 'Colossenses 3:14' },
  { text: 'Experimentai e vede que o SENHOR é bom; bem-aventurado é o homem que nele confia.', reference: 'Salmo 34:8' },
  { text: 'Espera no SENHOR, encoraja-te, e que teu coração seja fortalecido; espera, pois, no SENHOR.', reference: 'Salmo 27:14' },
  { text: 'Olha que te mando que te esforces e sejas valente: não temas nem desmaies, porque o SENHOR teu Deus será contigo onde quer que fores.', reference: 'Josué 1:9' },
  { text: 'Aquele que habita no esconderijo do Altíssimo descansa à sombra do Todo-Poderoso.', reference: 'Salmo 91:1' },
  { text: 'Tu guardarás em completa paz aquele que tem firme entendimento, pois ele confia em ti.', reference: 'Isaías 26:3' }
];

/** A passagem desta hora, na ordem da lista. A mesma hora dá sempre a mesma passagem. */
export function passageOfHour(now: Date): Passage {
  const hour = Math.floor((now.getTime() / 60_000 - now.getTimezoneOffset()) / 60);
  return PASSAGES[hour % PASSAGES.length];
}

/** Abrir a janela pelo ícone ao lado do relógio vale como abrir o app: vem outra passagem. */
export function forgetOpeningPassage() {
  sessionStorage.removeItem('mugenPassage-opening');
}

/**
 * A passagem deste lugar nesta abertura do app, e se é a primeira vez que ela aparece.
 * Cada lugar tem a sua, guardada só até o app fechar, para não mudar ao trocar de página.
 */
export function drawPassage(place: 'opening' | 'clock'): { passage: Passage; first: boolean } {
  const key = `mugenPassage-${place}`;
  const current = sessionStorage.getItem(key);
  if (current !== null) return { passage: PASSAGES[Number(current)], first: false };
  // Em ordem, para nenhuma se repetir antes de todas aparecerem
  const next = (settingsStore.passage + 1) % PASSAGES.length;
  sessionStorage.setItem(key, String(next));
  settingsStore.setPassage(next).catch(console.warn);
  return { passage: PASSAGES[next], first: true };
}
