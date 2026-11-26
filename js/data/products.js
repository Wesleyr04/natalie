/**
 * Camada de dados — catálogo oficial de produtos da Nataliê.
 *
 * Auditoria de informações comerciais e técnicas:
 * - Árvores de Natal 1,80 m e 2,10 m: preços e disponibilidade confirmados por dados comerciais preexistentes.
 * - Guirlandas, Iluminação LED e Enfeites: características visuais e técnicas confirmadas pelas referências originais;
 *   preços e estoque pendentes de definição comercial (available: false, priceCents: null).
 * - Imagens secundárias restritas a fotos que representem efetivamente o mesmo produto.
 */

const UNSPLASH = 'https://images.unsplash.com/';

/** @typedef {{ id: string, label: string }} Category */

/** @type {ReadonlyArray<Category>} */
export const CATEGORIES = Object.freeze([
  Object.freeze({ id: 'todos', label: 'Todos os Produtos' }),
  Object.freeze({ id: 'arvores', label: 'Árvores de Natal' }),
  Object.freeze({ id: 'guirlandas', label: 'Guirlandas' }),
  Object.freeze({ id: 'iluminacao', label: 'Iluminação LED' }),
  Object.freeze({ id: 'enfeites', label: 'Enfeites e Decoração' }),
]);

/** Categoria que representa "sem filtro". */
export const ALL_CATEGORY_ID = 'todos';

/**
 * @typedef {Object} Product
 * @property {string} id
 * @property {string} name
 * @property {string} description
 * @property {string} [overview]        Descrição comercial baseada exclusivamente em dados confirmados.
 * @property {string} category
 * @property {number|null} priceCents   Preço "de" (centavos) ou null se pendente de confirmação comercial.
 * @property {number|null} promoCents   Preço promocional (centavos) ou null.
 * @property {boolean} available        Disponibilidade confirmada na loja.
 * @property {'CONFIRMED'|'PENDING'} priceStatus Status de validação do preço comercial.
 * @property {string} imageId           Identificador da foto principal no catálogo local.
 * @property {string} imageAlt          Texto alternativo descritivo.
 * @property {string[]} [secondaryImages] Imagens secundárias que representam efetivamente o mesmo produto.
 * @property {string} [dimensions]      Dimensões confirmadas pelas referências.
 * @property {string} [materials]       Materiais confirmados pelas referências.
 * @property {string} [colors]          Cores predominantes confirmadas.
 * @property {string} [packageContents] Conteúdo confirmado da embalagem.
 * @property {string} [usageRecommendations] Recomendações e cuidados de conservação.
 */

const raw = [
  {
    id: 'arv-pinheiro-180',
    name: 'Árvore de Natal Tradicional 1,80 m (850 Galhos)',
    description: 'Copa volumosa com 850 galhos, folhagem densa (+30% de volume) e base em ferro reforçado.',
    overview: 'Árvore de Natal tradicional com 1,80 m de altura e 850 galhos projetados para proporcionar máxima densidade visual (+30% de folhagem em comparação com modelos convencionais). Acompanha base de ferro articulada reforçada para sustentação estável da árvore e dos ornamentos.',
    category: 'arvores',
    priceCents: 89990,
    promoCents: 74990,
    available: true,
    priceStatus: 'CONFIRMED',
    imageId: '/assets/catalogo/arv-180-1.jpg',
    imageAlt: 'Árvore de Natal Tradicional de 1,80 m com 850 galhos e pé de ferro reforçado',
    secondaryImages: [
      '/assets/catalogo/arv-180-2.jpg',
      '/assets/catalogo/arv-180-3.jpg',
    ],
    dimensions: '1,80 m de altura; 850 galhos com folhagem volumosa (+30%)',
    materials: 'Galhos sintéticos verdes densos e base estrutural em ferro reforçado',
    colors: 'Verde pinheiro tradicional',
    packageContents: '1 Árvore de Natal de 1,80 m desmontável em seções com 850 galhos e 1 Base articulada em ferro reforçado',
    usageRecommendations: 'Uso em ambientes internos. Ao montar, abra os galhos em leque a partir da base para máximo preenchimento.',
  },
  {
    id: 'arv-pinheiro-210',
    name: 'Árvore de Natal Tradicional 2,10 m (1.150 Ramos)',
    description: 'Formato clássico imponente com 1.150 ramos densos, ideal para ambientes com pé-direito alto.',
    overview: 'Modelo tradicional imponente com 2,10 m de altura e 1.150 ramos densos, ideal para salas amplas, ambientes com pé-direito alto e espaços de destaque. Conta com suporte de ferro articulado com sapatas emborrachadas que oferecem firmeza e proteção ao piso.',
    category: 'arvores',
    priceCents: 129990,
    promoCents: null,
    available: true,
    priceStatus: 'CONFIRMED',
    imageId: '/assets/catalogo/arv-210-1.jpg',
    imageAlt: 'Árvore de Natal Tradicional de 2,10 m com 1.150 ramos e suporte de metal reforçado',
    secondaryImages: [
      '/assets/catalogo/arv-210-2.jpg',
      '/assets/catalogo/arv-210-3.jpg',
    ],
    dimensions: '2,10 m de altura; 1.150 ramos densos',
    materials: 'Folhagem sintética verde densa e suporte de ferro com sapatas emborrachadas',
    colors: 'Verde pinheiro tradicional',
    packageContents: '1 Árvore de Natal de 2,10 m com 1.150 ramos e 1 Suporte de ferro reforçado com ponteiras emborrachadas',
    usageRecommendations: 'Ambiente interno. Ao guardar, dobre os ramos suavemente junto à haste central e conserve em local seco.',
  },
  {
    id: 'guir-verde-tradicional',
    name: 'Guirlanda Natalina Pinheiro Verde Tradicional',
    description: 'Ramagem verde clássica de alta densidade sem adornos para recepção ou personalização.',
    overview: 'Guirlanda circular confeccionada com ramagem de pinheiro verde tradicional em formato clássico e densidade uniforme. Apresenta base estruturada e versátil, ideal tanto para uso tradicional minimalista quanto para personalização com laços e complementos.',
    category: 'guirlandas',
    priceCents: null,
    promoCents: null,
    available: true,
    priceStatus: 'PENDING',
    imageId: '/assets/catalogo/guir-verde-1.jpg',
    imageAlt: 'Guirlanda natalina de pinheiro verde clássico sem adornos',
    secondaryImages: [
      '/assets/catalogo/guir-verde-2.jpg',
      '/assets/catalogo/guir-verde-3.jpg',
    ],
    dimensions: 'Estrutura circular de tamanho tradicional para portas e paredes (medida exata pendente de medição de lote)',
    materials: 'Ramagem de pinheiro verde sintético montada sobre base circular aramada',
    colors: 'Verde pinheiro tradicional',
    packageContents: '1 Guirlanda natalina de pinheiro verde clássica',
    usageRecommendations: 'Ideal para portas de entrada, paredes ou sobre lareiras em áreas internas ou cobertas.',
  },
  {
    id: 'guir-luxo-dourada',
    name: 'Guirlanda Natalina Luxo com Lanterna e Flores Douradas',
    description: 'Composição decorada com lanterna central com vela, flores bico-de-papagaio douradas e esferas.',
    overview: 'Guirlanda decorativa de alta composição natalina. Combina lanterna central rústica com vela decorativa, flores bico-de-papagaio (poinsettias) em acabamento aveludado e glitter dourado, esferas natalinas reluzentes (brilhantes e foscas) e laço duplo volumoso estruturado.',
    category: 'guirlandas',
    priceCents: null,
    promoCents: null,
    available: true,
    priceStatus: 'PENDING',
    imageId: '/assets/catalogo/guir-luxo-1.jpg',
    imageAlt: 'Guirlanda natalina luxo dourada com lanterna decorativa e flores bico-de-papagaio',
    secondaryImages: [
      '/assets/catalogo/guir-luxo-2.jpg',
      '/assets/catalogo/guir-luxo-3.jpg',
    ],
    dimensions: 'Formato circular decorado encorpado com profundidade expandida',
    materials: 'Base de folhagem verde, flores natalinas douradas com glitter, esferas decoradas, fita aramada e lanterna central com vela',
    colors: 'Dourado, ouro champanhe e verde pinheiro',
    packageContents: '1 Guirlanda luxo decorada com lanterna central, flores douradas e laço montados',
    usageRecommendations: 'Peça pronta para uso. Conservar em local protegido de intempéries diretas para preservar os acabamentos.',
  },
  {
    id: 'led-200-quente-20m',
    name: 'Cordão de Luz 200 LEDs Luz Quente 20 m (Fio Verde)',
    description: '20 metros de extensão com 200 LEDs em luz quente e cabo verde escuro para camuflagem.',
    overview: 'Cordão de luz linear com 20 metros de comprimento e 200 lâmpadas LED em tonalidade branco quente suave. O cabo verde escuro proporciona camuflagem discreta entre os galhos de árvores de Natal e guirlandas, destacando os pontos luminosos.',
    category: 'iluminacao',
    priceCents: null,
    promoCents: null,
    available: true,
    priceStatus: 'PENDING',
    imageId: '/assets/catalogo/led-quente-1.jpg',
    imageAlt: 'Cordão de Luz 200 LEDs luz quente de 20 metros',
    secondaryImages: [
      '/assets/catalogo/led-quente-2.jpg',
      '/assets/catalogo/led-quente-3.jpg',
    ],
    dimensions: '20 metros de extensão; 200 lâmpadas LED',
    materials: 'Fiação flexível com isolamento verde escuro e lâmpadas LED integradas',
    colors: 'Luz Branco Quente (Warm White) e fio verde escuro',
    packageContents: '1 Cordão de luz com 20 metros e 200 LEDs com plugue de alimentação',
    usageRecommendations: 'Indicado para árvores de Natal, guirlandas e ambientes decorativos internos.',
  },
  {
    id: 'led-500-branco-50m',
    name: 'Cordão de Luz 500 LEDs Luz Branca 50 m',
    description: '50 metros contínuos com 500 LEDs de alto brilho em tonalidade branca pura.',
    overview: 'Cordão de luz com 50 metros de extensão contínua equipado com 500 LEDs de luz branca pura de alto brilho. Projetado para decorações de grande porte, como árvores imponentes, sacadas e contornos residenciais.',
    category: 'iluminacao',
    priceCents: null,
    promoCents: null,
    available: true,
    priceStatus: 'PENDING',
    imageId: '/assets/catalogo/led-branco-1.jpg',
    imageAlt: 'Cordão de Luz 500 LEDs luz branca pura de 50 metros',
    secondaryImages: [
      '/assets/catalogo/led-branco-2.jpg',
      '/assets/catalogo/led-branco-3.jpg',
    ],
    dimensions: '50 metros de comprimento; 500 lâmpadas LED',
    materials: 'Fiação com isolamento flexível e micro lâmpadas LED',
    colors: 'Luz Branca Pura (Cool White) com fiação discreta',
    packageContents: '1 Rolo de cordão de luz com 50 metros e 500 LEDs',
    usageRecommendations: 'Ao instalar, desenrole com cuidado ao longo da estrutura desejada para manter o espaçamento regular.',
  },
  {
    id: 'led-800-multicor-100m',
    name: 'Cordão de Luz 800 LEDs Multicor 100 m (8 Funções IP44)',
    description: '100 metros com 800 LEDs coloridos, 8 modos de iluminação programáveis e proteção IP44.',
    overview: 'Cordão de luz natalino de grande extensão com 100 metros e 800 LEDs multicoloridos. Possui caixa controladora integrada com 8 funções de efeitos luminosos selecionáveis e grau de proteção IP44 resistente a respingos d\'água.',
    category: 'iluminacao',
    priceCents: null,
    promoCents: null,
    available: true,
    priceStatus: 'PENDING',
    imageId: '/assets/catalogo/led-multicor-1.jpg',
    imageAlt: 'Cordão de Luz 800 LEDs multicor de 100 metros com 8 funções de iluminação e IP44',
    secondaryImages: [
      '/assets/catalogo/led-multicor-2.jpg',
      '/assets/catalogo/led-multicor-3.jpg',
    ],
    dimensions: '100 metros de extensão linear contínua; 800 lâmpadas LED',
    materials: 'Cabo flexível com vedação IP44 e controlador eletrônico com botão seletor de 8 funções',
    colors: 'Multicolor (lâmpadas coloridas em múltiplos tons)',
    packageContents: '1 Rolo de cordão de luz com 100 metros e 800 LEDs com caixa controladora de 8 funções',
    usageRecommendations: 'Grau de proteção IP44 contra respingos. O conector de alimentação deve permanecer abrigado de chuva direta.',
  },
  {
    id: 'dec-papainoel-escada',
    name: 'Papai Noel Decorativo na Escada',
    description: 'Figura clássica do Papai Noel em roupa de veludo subindo escada com corda e degraus de madeira.',
    overview: 'Enfeite natalino temático representando o Papai Noel em postura de escalada em escada articulada com corda e degraus de madeira. Veste traje tradicional vermelho de veludo com detalhes felpudos brancos, óculos redondos e saco de presentes verde nas costas.',
    category: 'enfeites',
    priceCents: null,
    promoCents: null,
    available: false,
    priceStatus: 'PENDING',
    imageId: '/assets/catalogo/papainoel-1.jpg',
    imageAlt: 'Papai Noel decorativo com roupa vermelha de veludo subindo escada de corda e madeira',
    secondaryImages: [
      '/assets/catalogo/papainoel-2.jpg',
      '/assets/catalogo/papainoel-3.jpg',
    ],
    dimensions: 'Escada articulada com figura do Papai Noel fixada (medidas em conformidade com o padrão visual)',
    materials: 'Tecido aveludado vermelho, detalhes felpudos sintéticos, degraus de madeira e cordame',
    colors: 'Vermelho, branco, verde e acabamento de madeira natural',
    packageContents: '1 Papai Noel decorativo montado em escada articulada com alça de fixação',
    usageRecommendations: 'Pendurar em janelas, varões de cortina, árvores ou sacadas internas pela alça superior.',
  },
  {
    id: 'dec-gnomos-par',
    name: 'Par de Gnomos Natalinos Escandinavos',
    description: 'Dupla de gnomos artesanais com gorros bordados em vermelho e verde, barbas fartas e pernas suspensas.',
    overview: 'Par de gnomos natalinos de inspiração escandinava (Tomte). O conjunto conta com duas figuras decorativas: uma com gorro e vestimenta vermelha com detalhes bordados de estrela e flocos de neve, e outra em verde musgo festivo. Ambos possuem longas barbas brancas e pernas compridas suspensas para apoio em bordas.',
    category: 'enfeites',
    priceCents: null,
    promoCents: null,
    available: true,
    priceStatus: 'PENDING',
    imageId: '/assets/catalogo/gnomos-1.jpg',
    imageAlt: 'Par de gnomos natalinos escandinavos sentados em vermelho e verde',
    secondaryImages: [
      '/assets/catalogo/gnomos-2.jpg',
      '/assets/catalogo/gnomos-3.jpg',
    ],
    dimensions: 'Par composto por 2 gnomos com gorros pontudos e pernas longas para apoio em bordas de prateleiras',
    materials: 'Tecido feltro, acabamento pelúcia macio e barbas em fibra sintética',
    colors: 'Vermelho, verde musgo, cinza e branco',
    packageContents: 'Conjunto com 2 gnomos decorativos natalinos (1 vermelho e 1 verde)',
    usageRecommendations: 'Posicionar sentados com pernas apoiadas na borda de móveis, estantes, aparadores ou consoles.',
  },
];

/** @type {ReadonlyArray<Readonly<Product>>} */
export const PRODUCTS = Object.freeze(raw.map((p) => Object.freeze({ ...p })));

/**
 * Monta a URL otimizada de uma imagem (suporta arquivos locais e Unsplash).
 * @param {string} imageId
 * @param {number} width
 * @param {number} [height]
 */
export function unsplashUrl(imageId, width, height) {
  if (
    typeof imageId === 'string' &&
    (imageId.startsWith('/') ||
      imageId.startsWith('./') ||
      imageId.startsWith('assets/') ||
      imageId.endsWith('.webp') ||
      imageId.endsWith('.png') ||
      imageId.endsWith('.jpg') ||
      imageId.endsWith('.svg'))
  ) {
    if (imageId.startsWith('/')) return imageId;
    if (imageId.startsWith('./')) return imageId.slice(1);
    return `/${imageId}`;
  }
  const params = new URLSearchParams({ w: String(width), auto: 'format', fit: 'crop', q: '80' });
  if (height) params.set('h', String(height));
  return `${UNSPLASH}${imageId}?${params.toString()}`;
}
