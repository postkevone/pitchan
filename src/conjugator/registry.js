const CONJUGATOR_TABLES = {};

const CONJUGATOR_COLUMNS = {
  ichidan: [
    { id: 'plain', label: '普通形' },
    { id: 'passive', label: '受身形・可能形' },
    { id: 'causative', label: '使役形' },
    { id: 'causativePassive', label: '使役受身形' },
    { id: 'potential', label: 'ら抜き可能形' }
  ],
  godan: [
    { id: 'plain', label: '普通形' },
    { id: 'potential', label: '可能形' },
    { id: 'passive', label: '受身形' },
    { id: 'causative', label: '使役形' },
    { id: 'shortCausativePassive', label: '短縮使役受身形' },
    { id: 'causativePassive', label: '使役受身形' },
    { id: 'shortCausative', label: '短縮使役形' }
  ],
  suru: [
    { id: 'plain', label: '普通形' },
    { id: 'passive', label: '受身形' },
    { id: 'causative', label: '使役形' },
    { id: 'causativePassive', label: '使役受身形' }
  ],
  kuru: [
    { id: 'plain', label: '普通形' },
    { id: 'potential', label: '可能形' },
    { id: 'passive', label: '受身形' },
    { id: 'causative', label: '使役形' },
    { id: 'causativePassive', label: '使役受身形' },
    { id: 'shortCausative', label: '短縮使役形' }
  ],
  aru: [
    { id: 'plain', label: '普通形' }
  ],
  adjective: [
    { id: 'plain', label: '普通形' }
  ],
  chau: [
    { id: 'plain', label: '普通形' },
    { id: 'potential', label: '可能形' }
  ],
  toku: [
    { id: 'plain', label: '普通形' },
    { id: 'potential', label: '可能形' },
    { id: 'passive', label: '受身形' },
    { id: 'causative', label: '使役形' },
    { id: 'shortCausativePassive', label: '短縮使役受身形' },
    { id: 'causativePassive', label: '使役受身形' }
  ],
  sugiru: [
    { id: 'plain', label: '普通形' }
  ]
};

const CONJUGATOR_AUXILIARIES = [
  { id: 'chau', label: 'ちゃう', type: 'chau', te: { 'て': 'ちゃ', 'で': 'じゃ' }, ending: 'う', keyPrefix: '', head: 'う' },
  { id: 'chimau', label: 'ちまう', type: 'chau', te: { 'て': 'ちま', 'で': 'じま' }, ending: 'う', keyPrefix: 'chimau:', head: 'う' },
  { id: 'toku', label: 'とく', type: 'toku', te: { 'て': 'と', 'で': 'ど' }, ending: 'く', keyPrefix: '', head: 'う' },
  {
    id: 'sugiru', label: 'すぎる', type: 'sugiru', te: { 'い': 'すぎ' }, ending: 'る', keyPrefix: '', head: 'る',
    ownDrops: true
  },
  {
    id: 'sugiruKanji', label: '過ぎる', type: 'sugiru', te: { 'い': 'すぎ' }, termTe: { 'い': '過ぎ' }, ending: 'る',
    keyPrefix: 'kanji:', head: 'る', ownDrops: true
  }
];

const CONJUGATOR_IMPERATIVE_ROWS = ['え', 'よう', 'よー', 'ろ', 'な', 'なさい', 'よ', 'たまえ'];

const CONJUGATOR_AUXILIARY_BASES = {
  chau: [
    { row: 'て', column: 'plain' },
    { row: 'て', column: 'passive', columns: ['plain'] },
    { row: 'て', column: 'potential', columns: ['plain'], omitRows: CONJUGATOR_IMPERATIVE_ROWS },
    { row: 'て', column: 'causative', columns: ['plain'] },
    { row: 'て', column: 'shortCausativePassive', columns: ['plain'] },
    { row: 'て', column: 'causativePassive', columns: ['plain'] }
  ],
  toku: [
    { row: 'て', column: 'plain' },
    { row: 'ないで', column: 'plain', columns: ['plain', 'potential'] },
    { row: 'て', column: 'passive', columns: ['plain', 'potential'] },
    { row: 'て', column: 'causative', columns: ['plain', 'potential'] },
    { row: 'て', column: 'shortCausativePassive', columns: ['plain', 'potential'] },
    { row: 'て', column: 'causativePassive', columns: ['plain', 'potential'] }
  ],
  sugiru: [
    { row: 'い', column: 'plain' }
  ]
};

const CONJUGATOR_ICHIDAN_STEM_KANA = 'いきぎしじちぢにひびぴみりえけげせぜてでねへべぺめれメレ';

const CONJUGATOR_TYPES = [
  {
    id: 'ichidan', label: '一段', endings: ['る'],
    showWhen: { readingEndings: [...CONJUGATOR_ICHIDAN_STEM_KANA].map(kana => kana + 'る') },
    auxiliaries: ['chau', 'toku']
  },
  {
    id: 'godan', label: '五段', endings: ['う', 'く', 'ぐ', 'す', 'つ', 'ぬ', 'ぶ', 'む', 'る'],
    auxiliaries: ['chau', 'toku']
  },
  { id: 'suru', label: 'する', endings: ['する'], showWhen: { readingEndings: ['する'] }, auxiliaries: ['chau', 'toku'] },
  {
    id: 'kuru', label: 'くる', endings: ['くる'], exact: { terms: ['来る', 'くる'], reading: 'くる' },
    auxiliaries: ['chau', 'toku']
  },
  { id: 'aru', label: 'ある', endings: ['ある'], exact: { terms: ['ある', '有る', '在る'], reading: 'ある' } },
  { id: 'chau', label: 'ちゃう・ちまう', endings: [], auxiliary: true },
  { id: 'toku', label: 'とく', endings: [], auxiliary: true },
  { id: 'adjective', label: 'イ形容詞', endings: ['い'], showWhen: { readingEndings: ['い'] }, auxiliaries: ['sugiru'] },
  { id: 'sugiru', label: 'イ形容詞＋過ぎる', endings: [], auxiliary: true }
];

const CONJUGATOR_VERB_TYPES = CONJUGATOR_TYPES.filter(type => !type.auxiliary);

const CONJUGATOR_CATEGORIES = [
  {
    id: 'heiban-ichidan',
    mode: 'heiban',
    type: 'ichidan',
    example: { term: '寝る', reading: 'ねる', mora: 2 },
    tables: [
      { id: 'ichidan-heiban' }
    ]
  },
  {
    id: 'heiban-godan',
    mode: 'heiban',
    type: 'godan',
    example: { term: '買う', reading: 'かう', mora: 2 },
    tables: [
      { id: 'godan-heiban-a', endings: ['う', 'く', 'す', 'つ', 'る'] },
      { id: 'godan-heiban-b', endings: ['ぐ', 'ぬ', 'ぶ', 'む'] }
    ]
  },
  {
    id: 'heiban-suru',
    mode: 'heiban',
    type: 'suru',
    example: { term: 'する', reading: 'する', mora: 2 },
    tables: [
      { id: 'suru-heiban' }
    ]
  },
  {
    id: 'heiban-adjective',
    mode: 'heiban',
    type: 'adjective',
    example: { term: '赤い', reading: 'あかい', mora: 3 },
    tables: [
      { id: 'adjective-heiban-3', maxMorae: 3 },
      { id: 'adjective-heiban-4', minMorae: 4 }
    ]
  },
  {
    id: 'heiban-chau',
    mode: 'heiban',
    type: 'chau',
    example: { term: '買う', reading: 'かう', mora: 2, type: 'godan' },
    tables: [
      { id: 'chau-heiban' }
    ]
  },
  {
    id: 'heiban-toku',
    mode: 'heiban',
    type: 'toku',
    example: { term: '買う', reading: 'かう', mora: 2, type: 'godan' },
    tables: [
      { id: 'toku-heiban' }
    ]
  },
  {
    id: 'heiban-sugiru',
    mode: 'heiban',
    type: 'sugiru',
    example: { term: '赤い', reading: 'あかい', mora: 3, type: 'adjective' },
    tables: [
      { id: 'adjective-sugiru' }
    ]
  },
  {
    id: 'kifuku-ichidan',
    mode: 'kifuku',
    type: 'ichidan',
    example: { term: '食べる', reading: 'たべる', mora: 2 },
    tables: [
      { id: 'ichidan-kifuku-a', maxMorae: 2, drop: 1 },
      { id: 'ichidan-kifuku-b', minMorae: 3, drop: 1 },
      { id: 'ichidan-kifuku-s', minMorae: 3, drop: 2 }
    ]
  },
  {
    id: 'kifuku-godan',
    mode: 'kifuku',
    type: 'godan',
    example: { term: '歩く', reading: 'あるく', mora: 2 },
    tables: [
      { id: 'godan-kifuku-a', endings: ['う', 'く', 'す', 'つ', 'る'], drop: 1 },
      { id: 'godan-kifuku-b', endings: ['ぐ', 'ぬ', 'ぶ', 'む'], drop: 1 },
      { id: 'godan-kifuku-s', endings: ['う', 'く', 'す', 'つ', 'る'], minMorae: 3, drop: 2 }
    ]
  },
  {
    id: 'kifuku-suru',
    mode: 'kifuku',
    type: 'suru',
    example: { term: '愛する', reading: 'あいする', mora: 3 },
    tables: [
      { id: 'suru-kifuku' }
    ]
  },
  {
    id: 'kifuku-kuru',
    mode: 'kifuku',
    type: 'kuru',
    example: { term: '来る', reading: 'くる', mora: 1 },
    tables: [
      { id: 'kuru' }
    ]
  },
  {
    id: 'kifuku-aru',
    mode: 'kifuku',
    type: 'aru',
    example: { term: '有る', reading: 'ある', mora: 1 },
    tables: [
      { id: 'aru' }
    ]
  },
  {
    id: 'kifuku-adjective',
    mode: 'kifuku',
    type: 'adjective',
    example: { term: '白い', reading: 'しろい', mora: 2 },
    tables: [
      { id: 'adjective-kifuku-2', maxMorae: 2, drop: 1 },
      { id: 'adjective-kifuku-3', minMorae: 3, maxMorae: 3, drop: 1 },
      { id: 'adjective-kifuku-shii', minMorae: 4, drop: 1, readingEndings: ['しい'] },
      { id: 'adjective-kifuku-4', minMorae: 4, drop: 1 },
      { id: 'adjective-kifuku-s', minMorae: 3, drop: 2 }
    ]
  },
  {
    id: 'kifuku-chau',
    mode: 'kifuku',
    type: 'chau',
    example: { term: '食べる', reading: 'たべる', mora: 2, type: 'ichidan' },
    tables: [
      { id: 'chau-kifuku' }
    ]
  },
  {
    id: 'kifuku-toku',
    mode: 'kifuku',
    type: 'toku',
    example: { term: '食べる', reading: 'たべる', mora: 2, type: 'ichidan' },
    tables: [
      { id: 'toku-kifuku' }
    ]
  },
  {
    id: 'kifuku-sugiru',
    mode: 'kifuku',
    type: 'sugiru',
    example: { term: '白い', reading: 'しろい', mora: 2, type: 'adjective' },
    tables: [
      { id: 'adjective-sugiru' }
    ]
  }
];
