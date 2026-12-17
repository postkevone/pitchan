const CONJUGATOR_CELL_EXCEPTIONS = [
  {
    type: 'ichidan',
    termEndings: ['くれる', '呉れる'],
    readings: [],
    row: 'ろ',
    column: 'plain',
    template: ''
  },
  {
    type: 'adjective',
    termEndings: [],
    readings: ['よい', 'ない'],
    row: 'そ',
    column: 'plain',
    template: 'さそ'
  },
  {
    type: 'adjective',
    termEndings: [],
    readings: ['よい', 'ない'],
    row: 'そう',
    column: 'plain',
    template: 'さそう'
  },
  {
    type: 'adjective',
    termEndings: [],
    readings: ['よい', 'ない'],
    row: 'そー',
    column: 'plain',
    template: 'さそー'
  },
  {
    type: 'adjective',
    termEndings: [],
    readings: ['よい', 'ない'],
    row: 'げ',
    column: 'plain',
    template: 'さげ'
  },
  {
    type: 'adjective',
    termEndings: [],
    readings: ['こい'],
    row: 'め',
    column: 'plain',
    template: 'いめ'
  },
  {
    type: 'adjective',
    termEndings: [],
    readings: ['おおきい'],
    row: 'かった',
    column: 'plain',
    drop: 5
  },
  {
    type: 'adjective',
    termEndings: [],
    readings: ['おおきい'],
    row: 'かったら',
    column: 'plain',
    drop: 6
  },
  {
    type: 'adjective',
    termEndings: [],
    readings: ['おおきい'],
    row: 'かったらば',
    column: 'plain',
    drop: 7
  },
  {
    type: 'adjective',
    termEndings: [],
    readings: ['おおきい'],
    row: 'かったり',
    column: 'plain',
    drop: 6
  },
  {
    type: 'adjective',
    termEndings: [],
    readings: ['おおきい'],
    row: 'き',
    column: 'plain',
    omit: true
  },
  {
    type: 'adjective',
    termEndings: [],
    readings: ['おおきい'],
    row: 'く',
    column: 'plain',
    drop: 3
  },
  {
    type: 'adjective',
    termEndings: [],
    readings: ['おおきい'],
    row: 'くて',
    column: 'plain',
    drop: 4
  },
  {
    type: 'adjective',
    termEndings: [],
    readings: ['おおきい'],
    row: 'けりゃ',
    column: 'plain',
    drop: 4
  },
  {
    type: 'adjective',
    termEndings: [],
    readings: ['おおきい'],
    row: 'きゃ',
    column: 'plain',
    drop: 3
  },
  {
    type: 'adjective',
    termEndings: [],
    readings: ['おおきい'],
    row: 'けれど',
    column: 'plain',
    drop: 5
  },
  {
    type: 'adjective',
    termEndings: [],
    readings: ['おおきい'],
    row: 'ければ',
    column: 'plain',
    drop: 5
  },
  {
    type: 'adjective',
    termEndings: [],
    readings: ['おおきい'],
    row: 'さ',
    column: 'plain',
    drop: 'H'
  },
  {
    type: 'adjective',
    termEndings: [],
    readings: ['おおきい'],
    row: 'み',
    column: 'plain',
    omit: true
  },
  {
    type: 'adjective',
    termEndings: [],
    readings: [],
    morae: 2,
    row: 'げ',
    column: 'plain',
    omit: true
  },
  {
    type: 'adjective',
    termEndings: [],
    readings: [],
    morae: 2,
    row: 'み',
    column: 'plain',
    omit: true
  },
  {
    type: 'adjective',
    termEndings: [],
    readings: [],
    morae: 2,
    row: 'め',
    column: 'plain',
    omit: true
  },
  {
    type: 'adjective',
    termEndings: [],
    readings: [],
    morae: 2,
    row: 'っぽい',
    column: 'plain',
    omit: true
  },
  {
    type: 'godan',
    termEndings: ['思う', '問う', '関わる', '拘わる', '関る'],
    readings: ['おもう', 'とう', 'かかわる'],
    row: 'ず',
    column: 'plain',
    drop: 2
  },
  {
    type: 'aru',
    termEndings: [],
    readings: ['ある'],
    row: 'ず',
    column: 'plain',
    term: '非ず'
  }
];

const CONJUGATOR_COLUMN_EXCEPTIONS = [
  {
    type: 'ichidan',
    mode: 'kifuku',
    termEndings: ['できる', '出来る'],
    readings: ['できる'],
    columns: ['plain'],
    auxiliaries: { chau: ['plain'] }
  }
];

const CONJUGATOR_AUXILIARY_STEM_EXCEPTIONS = [
  {
    type: 'sugiru',
    termEndings: [],
    readings: ['ない'],
    insert: 'さ'
  }
];

const CONJUGATOR_EXTRA_ROWS = [
  {
    type: 'godan',
    termEndings: ['なさる', 'くださる', '下さる', 'おっしゃる', '仰る', 'いらっしゃる'],
    readings: [],
    row: ['ませ', ['{i}ませ', 1, true]]
  }
];
