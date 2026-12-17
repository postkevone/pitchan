const GODAN_SLOTS = {
  'う': { a: 'わ', i: 'い', u: 'う', e: 'え', o: 'お', onbin: 'っ', ya: 'や' },
  'く': { a: 'か', i: 'き', u: 'く', e: 'け', o: 'こ', onbin: 'い', ya: 'きゃ' },
  'ぐ': { a: 'が', i: 'ぎ', u: 'ぐ', e: 'げ', o: 'ご', onbin: 'い', ya: 'ぎゃ' },
  'す': { a: 'さ', i: 'し', u: 'す', e: 'せ', o: 'そ', onbin: 'し', ya: 'しゃ' },
  'つ': { a: 'た', i: 'ち', u: 'つ', e: 'て', o: 'と', onbin: 'っ', ya: 'ちゃ' },
  'ぬ': { a: 'な', i: 'に', u: 'ぬ', e: 'ね', o: 'の', onbin: 'ん', ya: 'にゃ' },
  'ぶ': { a: 'ば', i: 'び', u: 'ぶ', e: 'べ', o: 'ぼ', onbin: 'ん', ya: 'びゃ' },
  'む': { a: 'ま', i: 'み', u: 'む', e: 'め', o: 'も', onbin: 'ん', ya: 'みゃ' },
  'る': { a: 'ら', i: 'り', u: 'る', e: 'れ', o: 'ろ', onbin: 'っ', ya: 'りゃ' }
};

const GODAN_EXCEPTIONS = [
  {
    ending: 'う',
    termEndings: ['問う', '請う', '乞う', '恋う', '訪う', '厭う'],
    readings: ['とう', 'こう', 'いとう'],
    slot: 'onbin',
    kana: 'う'
  },
  {
    ending: 'く',
    termEndings: ['行く', '逝く', 'ていく', 'てゆく', 'でいく'],
    readings: ['いく', 'ゆく'],
    slot: 'onbin',
    kana: 'っ'
  },
  {
    ending: 'る',
    termEndings: ['なさる', 'くださる', '下さる', 'おっしゃる', '仰る', 'いらっしゃる', 'ござる', '御座る'],
    readings: [],
    slot: 'i',
    before: 'ま',
    kana: 'い'
  },
  {
    ending: 'る',
    termEndings: ['なさる', 'くださる', '下さる', 'おっしゃる', '仰る', 'いらっしゃる'],
    readings: [],
    slot: 'e',
    alone: true,
    kana: 'い'
  }
];
