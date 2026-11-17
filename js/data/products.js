/**
 * Camada de dados — catálogo de produtos da Nataliê.
 *
 * Categorias refletem estritamente produtos físicos comercializados:
 * - Árvores de Natal
 * - Enfeites e Decoração
 * - Mesa Posta
 *
 * Observação: artigos de iluminação (LEDs, pisca-piscas) não são comercializados.
 * Preços em CENTAVOS (inteiros) para evitar erros de ponto flutuante.
 */

const UNSPLASH = 'https://images.unsplash.com/';

/** @typedef {{ id: string, label: string }} Category */

/** @type {ReadonlyArray<Category>} */
export const CATEGORIES = Object.freeze([
  Object.freeze({ id: 'todos', label: 'Todos' }),
  Object.freeze({ id: 'arvores', label: 'Árvores de Natal' }),
  Object.freeze({ id: 'enfeites', label: 'Enfeites e Decoração' }),
  Object.freeze({ id: 'mesa-posta', label: 'Mesa Posta' }),
]);

/** Categoria que representa "sem filtro". */
export const ALL_CATEGORY_ID = 'todos';

/**
 * @typedef {Object} Product
 * @property {string} id
 * @property {string} name
 * @property {string} description
 * @property {string} category
 * @property {number} priceCents        Preço "de" (centavos).
 * @property {number|null} promoCents   Preço promocional (centavos) ou null.
 * @property {boolean} available        Disponibilidade demonstrativa.
 * @property {string} imageId           Identificador da foto principal no Unsplash.
 * @property {string} imageAlt          Texto alternativo descritivo.
 * @property {string[]} [secondaryImages] Identificadores de imagens secundárias reais (apenas se existirem).
 * @property {string} [dimensions]      Dimensões reais do item (se existirem).
 * @property {string} [materials]       Materiais reais do item (se existirem).
 * @property {string} [colors]          Cores predominantes (se existirem).
 */

const raw = [
  {
    id: 'arv-pinheiro-nevado',
    name: 'Árvore Pinheiro Nevado 1,80 m',
    description: 'Galhos fartos com acabamento nevado e base metálica dobrável.',
    category: 'arvores',
    priceCents: 89990,
    promoCents: 74990,
    available: true,
    imageId: 'photo-1606830733744-0ad778449672',
    imageAlt: 'Árvore de Natal decorada com acabamento nevado em uma sala aconchegante',
    dimensions: '1,80 m de altura',
    materials: 'Galhos sintéticos densos com efeito nevado e base metálica articulada',
    colors: 'Verde com ponteiras brancas',
  },
  {
    id: 'arv-classica-verde',
    name: 'Árvore Clássica Verde 2,10 m',
    description: 'Formato cônico tradicional, ideal para salas com pé-direito alto.',
    category: 'arvores',
    priceCents: 129990,
    promoCents: null,
    available: true,
    imageId: 'photo-1543934638-bd2e138430c4',
    imageAlt: 'Galhos de pinheiro verde clássico com enfeites natalinos',
    dimensions: '2,10 m de altura',
    materials: 'Folhagem sintética durável em formato cônico e estrutura de aço',
    colors: 'Verde pinheiro tradicional',
  },
  {
    id: 'arv-esferas-douradas',
    name: 'Kit 12 Esferas Douradas Pintadas',
    description: 'Esferas com pintura em relevo e acabamento metálico acetinado.',
    category: 'enfeites',
    priceCents: 15990,
    promoCents: 12990,
    available: true,
    imageId: 'photo-1512474932049-78ac69ede12c',
    imageAlt: 'Esfera natalina dourada com motivos em relevo',
    dimensions: 'Kit com 12 esferas de 8 cm de diâmetro cada',
    materials: 'Polipropileno de alta durabilidade com acabamento metalizado',
    colors: 'Dourado acetinado',
  },
  {
    id: 'arv-meia-trico',
    name: 'Meia Natalina de Tricô',
    description: 'Tricô macio com barra felpuda, para pendurar na árvore ou na lareira.',
    category: 'enfeites',
    priceCents: 6990,
    promoCents: null,
    available: false,
    imageId: 'photo-1543589077-47d81606c1bf',
    imageAlt: 'Meia decorativa natalina em tricô vermelho e branco',
    dimensions: '45 cm de comprimento por 20 cm de largura',
    materials: 'Tricô acrílico macio com acabamento felpudo na barra',
    colors: 'Vermelho e branco',
  },
  {
    id: 'mesa-centro-natural',
    name: 'Arranjo de Centro de Mesa Natural',
    description: 'Ramos de pinheiro, eucalipto e frutos vermelhos em composição baixa.',
    category: 'mesa-posta',
    priceCents: 18990,
    promoCents: null,
    available: true,
    imageId: 'photo-1512389142860-9c449e58a543',
    imageAlt: 'Composição de ramos de pinheiro, eucalipto e frutos vermelhos sobre superfície clara',
    dimensions: 'Comprimento aproximado de 45 cm e perfil baixo para mesa',
    materials: 'Elementos botânicos desidratados e folhagens tratadas',
    colors: 'Verde floresta, eucalipto e vermelho rubi',
  },
  {
    id: 'mesa-kit-rustico',
    name: 'Kit Mesa Posta Rústica',
    description: 'Pinhas selecionadas, laranjas desidratadas e detalhes em vermelho para a ceia.',
    category: 'mesa-posta',
    priceCents: 24990,
    promoCents: 19990,
    available: true,
    imageId: 'photo-1545048702-79362596cdc9',
    imageAlt: 'Mesa posta com pinhas, laranjas secas e especiarias decorativas',
    dimensions: 'Conjunto com 24 peças decorativas variadas',
    materials: 'Pinhas naturais selecionadas, rodelas de laranja desidratada e canela em pau',
    colors: 'Tons amadeirados, terracota e laranja seco',
  },
  {
    id: 'mesa-trilho-frutos',
    name: 'Trilho de Mesa Frutos Vermelhos',
    description: 'Folhagem verde com frutos vermelhos e laço em cetim.',
    category: 'mesa-posta',
    priceCents: 13990,
    promoCents: null,
    available: true,
    imageId: 'photo-1511268011861-691ed210aae8',
    imageAlt: 'Guirlanda e trilho decorativo com frutos vermelhos e folhagens',
    dimensions: '1,40 m de comprimento por 25 cm de largura',
    materials: 'Ramos sintéticos flexíveis, bagas vermelhas resinadas e cetim',
    colors: 'Verde escuro e vermelho vibrante',
  },
];

/** @type {ReadonlyArray<Readonly<Product>>} */
export const PRODUCTS = Object.freeze(raw.map((p) => Object.freeze({ ...p })));

/**
 * Monta a URL otimizada de uma imagem do Unsplash.
 * @param {string} imageId
 * @param {number} width
 * @param {number} [height]
 */
export function unsplashUrl(imageId, width, height) {
  const params = new URLSearchParams({ w: String(width), auto: 'format', fit: 'crop', q: '80' });
  if (height) params.set('h', String(height));
  return `${UNSPLASH}${imageId}?${params.toString()}`;
}
