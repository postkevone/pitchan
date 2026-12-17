# `conjugator/` — the Conjugator

The Conjugator turns one verb or i-adjective into every conjugated form it can
take, with the pitch of each form. A verb is added once, through the Inflective
panel, and the panel's **Generate conjugations** button writes 食べない, 食べた,
食べさせられる and the rest into the database for it. An i-adjective works the
same way: 白い gives 白く, 白くて, 白かった. The **Conjugator** page, opened from
the extension popup between **Live Preview** and **Database Manager**, chooses
which forms exist, for every conjugated verb at once.

A generated conjugation is never deleted on its own. It can be switched ON or
OFF in the Database Manager, and its drop can be corrected (a *mora
override*). The database keeps both, so nothing the user changed is lost when
the Conjugator page adds or removes forms.

This document says "verb" for the word being conjugated. Unless a passage names
a verb type, it holds for i-adjectives too.

The pitch rules come from the spreadsheets in `conjugations_csv/`:
`verbs/` (one CSV per table), `adjectives/` (one table per example word of
each CSV) and `ちゃう/` (one CSV per mode for ちゃう, the 普通形 of ちゃう, ちまう and とく). They were converted once into the files under `rules/`, and those
files are the source of truth now. Editing them is described in Part 3.

The code files carry no comments. Everything explaining them lives here.

| File | What it holds |
|---|---|
| `registry.js` | The table registry, the columns of each type, the types (five for verbs, one for i-adjectives, one for 〜ちゃう・〜ちまう, one for 〜とく and one for イ形容詞＋過ぎる), the five auxiliaries and the forms each is built on, and the sixteen submenus with the rule that picks a table for a word |
| `godan-endings.js` | The 五段表: the kana a godan verb puts in each slot, and the exceptions |
| `cell-exceptions.js` | Exceptions that replace one cell's form or pitch for particular words, for any type (くれる → くれ, 良い → 良さそう, 無い → 無さそう, 思う → おも＼わず, 関わる → かかわ＼らず, ある → 非ず), the すぎる stems that take さ (無い → 無さすぎる), the げ み め っぽい forms 2-mora adjectives do not get (良い → 良さげ, 濃い → 濃いめ), and the verbs that get only some columns (Kifuku できる: 普通形 only) |
| `rules/*.js` | One file per table: the forms, their pitch and their default on/off |
| `engine.js` | Picking a table, building the forms, and generating entries. No DOM |
| `report.js` | The popup listing the forms that were skipped or added OFF, and the short message shown after {8}, compound downsteps and Apply |
| `panel.css` | The Inflective panel's conjugation controls, the skipped-forms popup and the short message |
| `conjugator.html` / `.js` / `.css` | The Conjugator page, with its Apply / Cancel bar and the confirmation dialog |

**Load order is a real constraint.** Every file is a plain script sharing one
global scope. `registry.js` creates `CONJUGATOR_TABLES`, which every rule file
writes into, so it comes first. Then `godan-endings.js`, the rule files,
`cell-exceptions.js` and `engine.js`. `report.js` can come anywhere after that. All of them load before
`content/inflective-editor.js`, which uses the engine to enable its buttons. The
engine itself uses `inflectiveUnits` from `inflective-editor.js` and `ACCENT_INFLECTIVE` from
`content/constants.js` (or `manager/helpers.js`), but only when called, so their
position does not matter.

Four places load these files, and all four must list the same scripts:
- `manifest.json` (video pages);
- `manager/manager.html`;
- `preview/preview.html`;
- `conjugator/conjugator.html`, which also loads the database files
  (`shards.js`, `word-store.js`, `conjugation-store.js`, `sentence-store.js`)
  and `content/constants.js` before them, for **Apply**, and `panel.css` for
  the message `report.js` shows.

---

# Part 1 — What the Conjugator does

*No programming knowledge needed for this part.*

## Generating conjugations from the Inflective panel

1. Add a verb. The Inflective panel opens.
2. Choose **Heiban** or **Kifuku** and type the **reading** in kana. Every form
   is built from the reading, so without one the conjugation buttons stay
   disabled. The exception is a term written only in kana (たべる, する,
   ウザい): the term is then used as the reading, and the field can stay empty.
   A term with kanji still needs the reading.
3. Click the mora the pitch drops after.
4. Under the preview, choose **Ichidan** or **Godan**, or one of the buttons
   that appear only for their own verb:
   - **Ichidan**, when the reading ends in る, with at least one kana before
     it.
   - **Godan**, when the reading ends in one of う く ぐ す つ ぬ ぶ む る, with
     at least one kana before it. A reading such as たかい or ねこ shows
     neither.
   - **Suru**, when the reading ends in する.
   - **Kuru**, for 来る and its compounds (持って来る), when the reading ends in
     くる. Kifuku mode only: there is no Heiban table for くる.
   - **Aru**, for ある, when the reading ends in ある. Kifuku mode only, for
     the same reason. It gives no negative: the negative of ある is ない, an
     adjective of its own. Add ない and conjugate it with **Adjective** to get
     なかった, なくて and the rest.
   - **Adjective**, for i-adjectives, when the reading ends in い. Heiban and
     Kifuku mode both. No verb's dictionary form ends in い, so it never shows
     for a verb.

   With a kana-only term and no reading, the reading checked is the term
   itself. With a kanji term and no reading, or a term or reading no type
   fits (ねこ, たかく, 食べ), the type buttons and **Generate conjugations**
   are not shown at all; they appear once both the term and the reading end
   in a u-row kana or い.
5. Click **Generate conjugations**. The verb is saved, exactly as **Save** would
   save it, and its conjugations are written next to it.

If the verb does not fit any table, Generate stays disabled. For example, a
Godan verb has to end in a u-row kana. A Kifuku verb's drop also has to be one
the tables describe (see *How a table is chosen*).

**一段, 五段, する and くる verbs also get 〜ちゃう, 〜ちまう and 〜とく**, each
with its own conjugations (食べちゃう → 食べちゃった, 食べちゃわない, …). They
are built on a て form of the verb, with て swapped for ちゃ / ちま / と, or で
for じゃ / じま / ど (読んで → 読んじゃう, 読んじまう, 読んどく). From there,
ちゃう and ちまう conjugate like a 五段 verb in う, and とく like one in く
(買っといて).

Which forms of the verb they are built on, and which of their own columns
each one gets:

| Built on | 〜ちゃう・〜ちまう | 〜とく |
|---|---|---|
| 普通形 (買って) | 普通形 and 可能形: 買っちゃう, 買っちゃえる | all six columns: 買っとく, 買っとける, 買っとかれる, 買っとかせる, 買っとかされる, 買っとかせられる |
| ないで of the 普通形 (買わないで) | — | 普通形 and 可能形: 買わないどく, 買わないどける |
| 受身形 (買われて; 一段 受身形・可能形, 食べられて) | 普通形: 買われちゃう | 普通形 and 可能形: 買われとく, 買われとける |
| 可能形 (買えて) and ら抜き可能形 (食べれて) | 普通形 without the 命令形 and 意志形 rows: 買えちゃう | — |
| 使役形 (買わせて) | 普通形: 買わせちゃう | 普通形 and 可能形: 買わせとく, 買わせとける |
| 短縮使役受身形 (買わされて) | 普通形: 買わされちゃう | 普通形 and 可能形: 買わされとく, 買わされとける |
| 使役受身形 (買わせられて) | 普通形: 買わせられちゃう | 普通形 and 可能形: 買わせられとく, 買わせられとける |
| 短縮使役形 (買わして) | — | — |

A verb type without one of these columns skips that row: する has no 可能形
or 短縮使役受身形, 一段 and くる have no 短縮使役受身形. 来る gets
来れちゃう from its 可能形.

Combinations that do not exist are left out:
- **A potential is a state, so it has no 命令形 or 意志形.** 買えちゃう and
  食べれちゃう do not get the え, よう, ろ, な, なさい, よ and たまえ rows
  (買えちゃえ, 買えちゃおう, 買えちゃいなさい…), the rows the verb's own
  可能形 column leaves out. The 可能形 column of 〜ちゃう and 〜とく
  (買っちゃえる, 買っとける) leaves them out the same way. 一段's 受身形・可能形
  column keeps them, since its forms are also passives (食べられちゃえ).
- **ておく cannot follow a potential** (買えておく), so 〜とく is not built on
  可能形 or ら抜き可能形.
- **The derived columns of 〜とく exist only on the plain verb**: 買っとかれる,
  but no 行かれとかれる or 買わせとかせる. The same holds for 〜ちゃう's
  可能形: 買っちゃえる, but no 買われちゃえる.

- **Heiban verb:** they conjugate like a Heiban 五段 verb, with the drops of
  the Heiban ちゃう and とく tables: 買っちゃう is flat, 買っちまえ＼ば,
  買っちゃいま＼す, 買っときま＼す, 買われちゃう. A form built on a て form
  that is not flat keeps that form's drop instead: かわな＼いで gives
  かわな＼いどく and かわな＼いどけた.
- **Kifuku verb:** every form keeps the drop of the て form it is built on:
  た＼べて gives た＼べちゃう and た＼べちまえば, たべら＼れて gives
  たべら＼れちゃう and たべら＼れとく.

〜ちゃう and 〜ちまう share one table on the Conjugator page, with columns of
their own: 〜ちゃう 普通形, 〜ちゃう 可能形, 〜ちまう 普通形 and 〜ちまう 可能形.
Each column's switches apply on every form its auxiliary is built on:
turning off ない in the 〜ちゃう 普通形 column leaves out 食べちゃわない,
食べられちゃわない and the rest, but keeps 食べちまわない. The same goes for
〜とく. Turning off the う row of a 普通形 column (the dictionary form,
食べちゃう or 食べちまう) leaves out every form of that auxiliary, so ちゃう
can be generated without ちまう, or the other way round. A dictionary form
(食べちゃう, 食べられちまう, 食べないどく…) that has a custom entry of the same
text is generated OFF, like any other form, and its conjugations are generated
all the same. ある and i-adjectives get none of them.

**I-adjectives get 〜すぎる and 〜過ぎる** instead, each with its own
conjugations (大きすぎる → 大きすぎた, 大きすぎない, 大きすぎて, …). They are
built on the adjective itself, with its い swapped for すぎ (大きい → 大きすぎる,
大き過ぎる), and conjugate like a Kifuku 一段 verb with the drop on ぎ
(すぎ＼る), in its 普通形 only: no 受身形・可能形, 使役形 or the rest. Every form
takes the drop of the table, counted from the end, whatever the adjective's
own accent, so Heiban 赤い gives あかすぎ＼る like Kifuku 白い gives
しろすぎ＼る. The one difference from the verb is the bare stem: すぎ and 過ぎ
(大きすぎ) are flat, where 食べ drops. ない is the exception: it takes さ
before すぎ (無い → 無さすぎる, 無さ過ぎる, なさすぎ＼る), see
`CONJUGATOR_AUXILIARY_STEM_EXCEPTIONS`.

They have their own table on the Conjugator page, **イ形容詞＋過ぎる**, with
one column for each spelling: すぎる 普通形 and 過ぎる 普通形. Their switches
work like ちゃう's: turning off ない in the すぎる column leaves out 大きすぎない
but keeps 大き過ぎない, and turning off the る row of a column (大きすぎる or
大き過ぎる) leaves out every form of that spelling. In the Database Manager they
are listed under 大きすぎる and 大き過ぎる, which come first under the adjective.

**Kifuku できる and 出来る get the 普通形 only** (できない, できた, できます…):
no 受身形・可能形, 使役形, 使役受身形 or ら抜き可能形, since できる is already a
potential. Of the auxiliaries they get 〜ちゃう and 〜ちまう in their 普通形
(できちゃう, できちゃった), but not ちゃえる and not 〜とく: ておく needs an
action done on purpose. Compounds ending in できる (理解できる) count too.
Heiban できる is not covered (see `CONJUGATOR_COLUMN_EXCEPTIONS`).

**Each generated form is a record of the conjugation store**
(`database/conjugation-store.js`), kept under its term and its verb. It has its
own term (食べない), its reading (たべない), its drop, and the Heiban flag when
the verb is Heiban. A record that is ON is drawn as an ordinary Inflective
word, including in subtitles on video pages. The verb itself gets one more
field, `conjugates`, the type it was conjugated as.

- **ON and OFF.** A record is created ON. Switched OFF (in the Database
  Manager, or with **OFF** in the video popup), it stays in the database but
  is not drawn.
- **Custom entries.** When the user has an entry of their own with the same
  text, the record is created OFF, and it cannot be switched ON until that
  entry is deleted. Writing a custom entry over a term switches its records
  OFF.
- **Conflicts.** Two verbs can give the same spelling (行った from 行く and 行う).
  Both records exist; the newest one that is ON is drawn. Switching it OFF
  draws the other.
- **A conjugation's drop cannot be changed.** In the Inflective popup a
  conjugation can only be set as an Atamadaka, Heiban or Odaka noun
  (`override`). To give a form another drop, switch it OFF and make a custom
  entry with the same text.

**A message at the bottom of the page says how many forms were generated**
("220 conjugations generated for 食べる"). It fades in, stays three seconds and
fades out, and it does not block anything under it.

**Forms that cannot be added are skipped, never overwritten.** After generating,
a popup lists every skipped form with the reason. It only appears when
something was skipped. The reasons are:

| Reason | What it means |
|---|---|
| Custom entry exists, added OFF | The user has an entry with that term. The form is generated, but OFF, and the entry is left alone. It counts as generated. |
| Already generated | The verb already has a record of that term, from an earlier Generate. It is left as it is, ON or OFF, noun setting included. |
| Duplicate of another conjugation | Two forms of this verb spell the same term with different pitches. The first one wins. Two forms that are the same word with the same pitch (くれ is both 呉れる's stem and its 命令形) are merged silently. |
| Drop out of range | The table puts the drop before the first mora of this verb. This happens with very short verbs on tables written for longer ones. |

The base form itself (食べる for 食べる) is never generated and never reported.

**Generating again is safe.** Running it on a verb that already has conjugations
adds only the forms that are missing. The ones already there are reported as
*Already generated*.

## Conjugations in the Database Manager

A verb with conjugations shows a **▸ N** button before its term. N counts
all of them, the conjugations of ちゃう, ちまう and とく included, OFF ones too.
The conjugations themselves are not listed until the button is clicked. It then
lists them under the verb, indented, the most seen first and then
alphabetically. Each row has an ON/OFF switch instead of Delete. The switch is
disabled while the conjugation is OFF and a custom entry of the same text
exists. Its drop is not edited: only its noun setting, in the Live Preview.

食べちゃう, 食べちまう, 食べとく and the others built the same way
(食べられちゃう, 食べないどく…) always come first, ordered among themselves
the same way; each counts its own occurrences plus those of its conjugations.
Each has a
**▸ N** button of its own, which lists its conjugations under it as a second
level, indented further. Closing the verb closes them too.

- The **row count** counts only the rows at the top level.
- **Search and filters** show a verb when the verb itself matches, or when any of
  its conjugations does, at either level. Searching 食べなかった or 食べちゃった
  finds 食べる.
- **Deleting the verb deletes its conjugations**, the conjugations of ちゃう,
  ちまう and とく included. The confirmation says how many. The same happens when a verb is deleted from
  the video popup, or with **Delete *n* conjugations** in the Inflective
  popup, which keeps the verb.
- The Toggles menu's **Conjugations toggled OFF** row filters the verbs that
  have a conjugation switched OFF, either one that **Can be turned ON** or one
  **Blocked by manual entry** (a custom entry with the same text exists), and its **Conjugations set as nouns** row those
  with a conjugation set as an Atamadaka, Heiban or Odaka noun. While one is
  on, opening a verb lists only the conjugations that match.

**Notes and symbols are shared by the whole family.** They are stored only on
the base form, the entry at the top of the `conjugationOf` chain (食べる), and
every conjugation shows them: 食べた, 食べちゃう, 食べさせといた. A note or
symbol added from a conjugation is saved on the base form, and removing one
from a conjugation removes it from the base form, so from all of them. The
same holds for conjugated Sets, whose base is the base-form Set (バカにする).
The compound downstep is the exception: each form has its own number, so it
stays on the form that carries it. See *Shared notes and symbols* in
`content/content.md`.

Editing a conjugation in the Inflective panel hides the conjugation buttons, since a
conjugation is not conjugated again. It also allows the drop on the last mora.
Forms such as 遊んで (flat) or 見なかろ＼ (drop on the last mora) are stored
that way, and the panel must not move their drop when they are opened.

## Conjugated Sets

A Set ending in a verb that already has conjugations (バカにする, whose する
has them), or in one of those conjugations (バカにした), can be conjugated as a
whole with the popup's **{8}** button: one Set per conjugation of the base
form, with the same split and the other pieces' overrides, under the
base-form Set, which is made when missing (see `content/content.MD`). Nothing is conjugated again: the verb's
own conjugation entries decide which Sets are made, so the switches of this
page apply through them. Only when the Set overrides the verb's piece is a
table read, to give each conjugated Set the conjugated override in the
override's mode.

## The Conjugator page

At the top are the types, 一段 五段 する くる ある 〜ちゃう・〜ちまう 〜とく イ形容詞 イ形容詞＋過ぎる,
then **Heiban** and **Kifuku**. A type is picked first, then a mode; くる and
ある have no Heiban, so Heiban is disabled for them. The page opens on Heiban
一段. The chosen type's table fills the rest of the
window and scrolls on its own:
- one row per conjugation (ない, て, ましょう, …);
- one column per derived verb, for example plain, passive, causative and
  causative-passive (for 〜ちゃう・〜ちまう: 普通形 and 可能形 of ちゃう, then
  of ちまう; for 〜とく:
  普通形, 可能形, 受身形, 使役形, 短縮使役受身形 and 使役受身形);
- in each cell, a switch and the example verb in that form: its term, and its
  reading coloured up to the drop the way the Inflective panel colours it. A flat
  form is coloured to the end.

**The switch decides whether that form exists**, for every conjugated verb and
for the next Generate. The switches of each submenu are independent: turning off
ない for Kifuku Ichidan does not touch Heiban Ichidan, or Kifuku Godan. **A
switch set differently from its default has an orange knob**, on or off.
Flipping the switch back to the default turns the knob back to its usual colour.

**Flipping a switch changes nothing yet.** The switch shows its new state with a
dashed orange outline, and **Cancel** and **Apply**, right of the mode
segments, become usable, followed by the number of pending changes. With
nothing pending both are shown disabled. Changes can be made in several
submenus before applying them together.
- **Cancel** puts every switch back as it was saved.
- **Apply** saves the switches and brings every conjugated verb (every word
  with `conjugates`) in line with them:
  - a form switched ON is generated for every verb that gets it, and created
    ON, or OFF where a custom entry of the same text exists. A verb that
    already has a record of that term keeps it as it is;
  - a form switched OFF is deleted from every verb that has it, OFF records
    and records set as nouns included. When something is going to be
    deleted, Apply asks first: "X conjugation entries will be deleted from the
    database." Cancelling the dialog leaves the changes pending.
  - A message at the bottom then says how many were added and deleted.
- Only the forms the changed switches decide are touched. A form switched off
  removes every form built on it: turning off う in the 〜ちゃう 普通形 column
  removes 食べちゃう and all its conjugations.

**The defaults are the `enabled` column of the CSVs.** Only the switches that
differ from the default are stored. So a default changed later in a rule file
takes effect for everyone who has not flipped that switch.

Each submenu shows one example verb:

| Submenu | Example | Table shown |
|---|---|---|
| Heiban Ichidan | 寝る | `ichidan-heiban` |
| Heiban Godan | 買う | `godan-heiban-a` |
| Heiban Suru | する | `suru-heiban` |
| Heiban Adjective | 赤い | `adjective-heiban-3` |
| Kifuku Ichidan | 食べる | `ichidan-kifuku-b` |
| Kifuku Godan | 歩く | `godan-kifuku-a` |
| Kifuku Suru | 愛する | `suru-kifuku` |
| Kifuku Kuru | 来る | `kuru` |
| Kifuku Aru | 有る | `aru` |
| Kifuku Adjective | 白い | `adjective-kifuku-3` |
| Heiban 〜ちゃう・〜ちまう | 買う (買っちゃう) | `chau-heiban` |
| Heiban 〜とく | 買う (買っとく) | `toku-heiban` |
| Kifuku 〜ちゃう・〜ちまう | 食べる (食べちゃう) | `chau-kifuku` |
| Kifuku 〜とく | 食べる (食べとく) | `toku-kifuku` |
| Heiban イ形容詞＋過ぎる | 赤い (赤すぎる) | `adjective-sugiru` |
| Kifuku イ形容詞＋過ぎる | 白い (白すぎる) | `adjective-sugiru` |

The 〜ちゃう・〜ちまう and 〜とく submenus show the forms built on the example
verb's 普通形 only (買っちゃう and 買っちまう, not 買われちゃう). Their switches
cover the other forms too, as described above. The two イ形容詞＋過ぎる
submenus show the same table; their switches are independent, like those of
every other pair of submenus.

A submenu can use more than one table, for example Kifuku Ichidan uses A, B and
S. The page shows the table the example verb uses (the table above). The rows
and switches are shared by all the submenu's tables, so one switch covers ない in
all three.

## How a table is chosen

The verb's ending is checked first:
- Ichidan verbs end in る.
- Godan verbs end in う く ぐ す つ ぬ ぶ む る.
- Suru verbs end in する.
- Kuru verbs end in くる.
- Aru verbs end in ある.
- Adjectives end in い, with at least one kana before it.

Then the submenu's tables are tried in the order `registry.js` lists them, and
the first that matches is used. "Drop" below means how many morae come after the
drop in the dictionary form: たべ＼る is 1, かんが＼える is 2.

| Submenu | Table | When |
|---|---|---|
| Heiban Ichidan | `ichidan-heiban` (一段_平板) | always |
| Heiban Godan | `godan-heiban-a` (五段 _平板A) | ends in う く す つ る |
| | `godan-heiban-b` (五段 _平板B) | ends in ぐ ぬ ぶ む |
| Heiban Suru | `suru-heiban` (平板する) | always |
| Heiban Adjective | `adjective-heiban-3` (平板, あかい) | up to 3 morae |
| | `adjective-heiban-4` (平板, やさしい) | 4+ morae |
| Kifuku Ichidan | `ichidan-kifuku-a` (一段_起伏A) | 2 morae, drop 1 (み＼る) |
| | `ichidan-kifuku-b` (一段_起伏B) | 3+ morae, drop 1 (たべ＼る) |
| | `ichidan-kifuku-s` (一段_起伏S) | 3+ morae, drop 2 (かんが＼える) |
| Kifuku Godan | `godan-kifuku-a` (五段_起伏A) | ends in う く す つ る, drop 1 |
| | `godan-kifuku-b` (五段_起伏B) | ends in ぐ ぬ ぶ む, drop 1 |
| | `godan-kifuku-s` (五段_起伏S) | ends in う く す つ る, 3+ morae, drop 2 (か＼えす) |
| Kifuku Suru | `suru-kifuku` (起伏する) | always |
| Kifuku Kuru | `kuru` (くる) | always |
| Kifuku Aru | `aru` (五段_起伏ある) | always |
| Kifuku Adjective | `adjective-kifuku-2` (起伏, こい) | 2 morae, drop 1 (こ＼い) |
| | `adjective-kifuku-3` (起伏, しろい) | 3 morae, drop 1 (しろ＼い) |
| | `adjective-kifuku-shii` (起伏, くわしい) | 4+ morae, reading ends in しい, drop 1 (くわし＼い) |
| | `adjective-kifuku-4` (起伏, みじかい) | 4+ morae, drop 1 (みじか＼い) |
| | `adjective-kifuku-s` (起伏S, おおい) | 3+ morae, drop 2 (お＼おい) |
| Heiban 〜ちゃう・〜ちまう | `chau-heiban` (平板_ちゃう) | the verb is Heiban 一段, 五段 or する |
| Heiban 〜とく | `toku-heiban` (平板_ちゃう) | the verb is Heiban 一段, 五段 or する |
| Kifuku 〜ちゃう・〜ちまう | `chau-kifuku` (起伏_ちゃう) | the verb is Kifuku 一段, 五段, する or くる |
| Kifuku 〜とく | `toku-kifuku` (起伏_ちゃう) | the verb is Kifuku 一段, 五段, する or くる |
| Heiban イ形容詞＋過ぎる | `adjective-sugiru` (一段_起伏B, 普通形) | the adjective is Heiban |
| Kifuku イ形容詞＋過ぎる | `adjective-sugiru` (一段_起伏B, 普通形) | the adjective is Kifuku |

The number in an adjective table's name is the mora count of the adjective it
was written for. The two Heiban tables differ only in the き row: あ＼かき, but
やさし＼き. In Kifuku, a 3-mora adjective moves its drop one mora back before
く, さ, かった and the rest (し＼ろく), which 2-mora and 4+-mora adjectives do
not (こ＼く, みじか＼く). `adjective-kifuku-2` and `adjective-kifuku-4` hold
the same drops today. They are separate files because the CSV lists them as
separate words, and so that one can be changed without the other.

A 4+-mora Kifuku adjective whose reading ends in しい, with drop 1, uses
`adjective-kifuku-shii` instead: its drop moves one mora back, off the し,
before き, きゃ, く, くて, さ, かった, かったら, かったらば, かったり, けりゃ,
けれど and ければ (くわし＼い, but くわ＼しかった, くわ＼しく, くわ＼しさ). The
other rows keep the drops of `adjective-kifuku-4`, and its cells hold the same
drops as `adjective-kifuku-3` today. A 3-mora しい adjective already moves
its drop with `adjective-kifuku-3` (お＼しかった), a drop-2 one already has it
before し (`adjective-kifuku-s`), and Heiban しい adjectives are unchanged.

A 2-mora adjective gets no げ, み, め or っぽい form (よげ, なみ, こめ,
よっぽい), Heiban or Kifuku, although those rows are on by default. The only
ones it gets are 良さげ / よさげ, 無さげ / なさげ and 濃いめ (see
`cell-exceptions.js`).

Three choices go beyond what the CSVs list:
- Heiban つ verbs use 平板A. つ forms the te-form like う and る (っ, unvoiced),
  and 平板A is the unvoiced table.
- Kifuku ぬ verbs use 起伏B, the voiced table, for the same reason.
- ぶ verbs (並ぶ, 選ぶ) are missing from the 五段表. They use 平板B and 起伏B,
  since ぶ forms the te-form like ぬ and む (んで, voiced). Their slots are
  ば び ぶ べ ぼ ん びゃ.

## How a form gets its term and its pitch

**The reading** is the verb's stem plus the cell's template.
- The stem is the reading minus its ending: たべ, か, べんきょう, もって, and
  しろ for 白い.
- A godan template names a slot such as `{a}` or `{onbin}`. The slot is filled
  from the 五段表 for the verb's ending (`{a}ない` gives かわない for 買う and
  かかない for 書く), and the exceptions are applied.

**The term** keeps the verb's kanji. The ending that the base term and its
reading share is found first: べる for 食べる/たべる. The new reading, minus the
part of the reading before that ending, is then put after the kanji: 食 + べない.
This also works for 来る, because く, き and こ are each one kana (来ない, 来て).
Adjectives are spelled the same way: 白 + かった, and 優 + しかった for 優しい,
which shares しい with its reading. For a term that shares no ending with its
reading, the reading is used as the term. One form is written with a kanji of
its own instead: ある, 有る and 在る all give 非ず for あらず (see
`cell-exceptions.js`).

**The drop** is counted in morae from the end of the form, as described in
*Rule files*. 'H' means the form is flat. The stored `mora` is the form's mora
count minus the drop, or the whole count when the form is flat.

**In Kifuku, the accent never falls on ん.** When the drop of a Kifuku form
would come right after ん or ン, it moves one mora to the left: 信じる
(しんじ＼る) gives し＼んじて, not しん＼じて, and か＼んじた for 感じる. The
forms built on it follow (し＼んじちゃう). Heiban forms and flat forms are left
as they are.

**ちゃう, ちまう and とく** start from one of the verb's own forms (a cell of
its table, exceptions applied: the て row of a column, or the ないで row of the
普通形): its last kana, て or で, is replaced by ちゃ / じゃ, ちま / じま or
と / ど, in the reading and in the term alike, so the kanji stay (食べられて →
食べられちゃ). The template is then filled from the 五段表 for う (ちゃう,
ちまう) or く (とく). In the Kifuku tables every drop is `'T'`: the form takes
the `mora` of the form it is built on, so the drop stays where that form has it
whatever comes after. A Heiban form built on a form that is not flat (the
ないで row, かわな＼いで) is treated the same way.

**すぎる and 過ぎる** start from the adjective's い row (白い): its い is
replaced by すぎ in the reading (しろすぎ) and by すぎ or 過ぎ in the term
(白すぎ, 白過ぎ), with さ before them for ない (なさすぎ, 無さ過ぎ). The templates are 一段 ones and need no slots. Their drops
are never `'T'` or taken from the adjective (`ownDrops`): each form has the
table's drop, in both modes.

---

# Part 2 — The files

## `registry.js`

| Name | What it holds |
|---|---|
| `CONJUGATOR_TABLES` | `{ tableId: rows }`, filled by the rule files |
| `CONJUGATOR_COLUMNS` | For each type, the columns in the order the rule files give them: `{ id, label }`. The id is part of the switch key; the label is the page's header. |
| `CONJUGATOR_TYPES` | `{ id, label, endings, showWhen?, exact?, auxiliaries?, auxiliary? }` for ichidan, godan, suru, kuru, aru, adjective, chau, toku and sugiru. `showWhen: { readingEndings }` shows the button only when the reading ends in one of them (see `conjugatorTypeShown`). Ichidan's are built from `CONJUGATOR_ICHIDAN_STEM_KANA`, every い-row and え-row kana, each followed by る (いる きる … りる, える ける … れる), plus katakana メ and レ for spellings such as ナメる and ぶちギレる: every 一段 verb ends in -iru or -eru (足りる, いる, 助ける, 食べる). `exact: { terms, reading }` (kuru: 来る くる read くる; aru: ある 有る 在る read ある) shows the button only for those exact terms with that reading. `auxiliaries` lists the auxiliary types the type also gets: `['chau', 'toku']` (ichidan, godan, suru, kuru) for ちゃう, ちまう and とく, `['sugiru']` (adjective) for すぎる and 過ぎる. `auxiliary: true` marks the three auxiliary types, chau (〜ちゃう・〜ちまう), toku (〜とく) and sugiru (イ形容詞＋過ぎる): they have no button in the panel and no toggle in the Manager, only a segment on the Conjugator page, and their `endings` are empty. |
| `CONJUGATOR_VERB_TYPES` | `CONJUGATOR_TYPES` without the auxiliary types. The panel's buttons and the Manager's **Has conjugations** toggles are built from it, in this order. |
| `CONJUGATOR_AUXILIARIES` | `{ id, label, type, te, termTe?, ending, keyPrefix, head, ownDrops? }` for ちゃう (`chau`), ちまう (`chimau`), とく (`toku`), すぎる (`sugiru`) and 過ぎる (`sugiruKanji`). `type` is the auxiliary type whose table and submenu it uses: chau for ちゃう and ちまう, toku for とく, sugiru for すぎる and 過ぎる. `label` heads its columns on the Conjugator page when its type has more than one auxiliary (〜ちゃう 普通形, 〜ちまう 普通形). `keyPrefix` goes before the column id in its switches' keys: empty for ちゃう, とく and すぎる, `chimau:` for ちまう and `kanji:` for 過ぎる, so ちまう's switches (`ない/chimau:plain`) are stored apart from ちゃう's (`ない/plain`) in the same submenu. `te` maps the last kana of the form it is built on to what replaces it (て → ちゃ, で → じゃ, い → すぎ). `termTe`, when given, does the same for the term only, so 過ぎる reads すぎ but is spelled 過ぎ. `ending` is the ending whose 五段 slots fill the templates (う, う, く; る for すぎる and 過ぎる, whose 一段 templates have no slots). `head` is the row of the 普通形 column that is the family's dictionary form: う for ちゃう, ちまう and とく, る for すぎる and 過ぎる. `ownDrops: true` (すぎる, 過ぎる) makes every form take its cell's drop instead of the drop of the form it is built on. The id is the `conjugationAux` stored on the generated entry. |
| `CONJUGATOR_AUXILIARY_BASES` | For each auxiliary type, the verb forms it is built on, in generation order: `{ row, column, columns?, omitRows? }`. `row` and `column` name the verb's cell (`て` / `passive` is 買われて; sugiru's `い` / `plain` is the adjective itself). `columns` lists the auxiliary's columns built on it, all of them when absent. `omitRows` lists the auxiliary rows left out. A verb whose table has no such cell (する has no `potential`) skips it. |
| `CONJUGATOR_IMPERATIVE_ROWS` | The 命令形 and 意志形 rows (え, よう, よー, ろ, な, なさい, よ, たまえ), left out of 〜ちゃう built on a potential. |
| `CONJUGATOR_CATEGORIES` | The sixteen submenus: `{ id, mode, type, example, tables }`. `example` is `{ term, reading, mora, type? }`, the verb the page previews; `type` is only on the auxiliary submenus, and names the table the example verb is conjugated with (買う as godan, 食べる as ichidan, 赤い and 白い as adjective). `heiban-sugiru` and `kifuku-sugiru` both use the one table `adjective-sugiru`. `tables` is the ordered list of `{ id, endings?, readingEndings?, minMorae?, maxMorae?, drop? }`; `readingEndings` matches when the reading ends in one of them (しい for `adjective-kifuku-shii`). |

- The `id` of a category is the key its switches are stored under. Renaming it
  forgets the switches stored for it.

---

## `godan-endings.js`

- `GODAN_SLOTS` — For each godan ending, the kana of the slots `a i u e o onbin ya`.
  - The slots follow the 五段表: a 未然, i 連用, u 終止, e 仮定/命令, o 意志, onbin
    (the て/た stem), ya (the contracted 〜ゃ conditional).
- `GODAN_EXCEPTIONS` — A list of `{ ending, termEndings, readings, slot, kana, before?, alone? }`.
  - The rule applies when the verb has that `ending` and either its **term ends
    with** one of `termEndings` or its **reading is exactly** one of `readings`.
    It then replaces `slot` with `kana`. With `before`, it does so only where the
    template continues with that text. With `alone: true`, only where the
    template is the slot and nothing else (`"{e}"`, the plain imperative).
  - The term is matched by its ending, so compounds are covered: 出て行く,
    連れて行く. The reading is matched exactly, so 憩う (いこう) is not caught
    by こう.
  - The rules are the CSV's exceptions, plus 訪う, 厭う and the 命令形 rule added
    later:
    - 問う 請う 乞う 恋う 訪う 厭う take う as their 音便 (問うた, 訪うて,
      厭うた). The kana readings とう, こう and いとう count too.
    - 行く (also いく, ゆく, 逝く and kana compounds ending in ていく/てゆく)
      takes っ (行って).
    - なさる くださる おっしゃる いらっしゃる ござる take い before ま (なさいます).
      `before: 'ま'` limits this to the ます-forms, so なさりたい keeps り.
    - なさる くださる おっしゃる いらっしゃる take い in the 命令形: なさい,
      ください, おっしゃい, いらっしゃい instead of なされ…. A godan table's
      命令形 is the plain cell of its **え row** (歩く → 歩け); the ろ row has no
      plain cell in godan. `alone: true` limits the rule to that cell, so
      いらっしゃれば and いらっしゃれる keep れ. ござる is not in this rule and
      keeps ござれ. The pitch is the え row's: いらっしゃ＼い.

---

## `cell-exceptions.js`

- `CONJUGATOR_CELL_EXCEPTIONS` — A list of
  `{ type, termEndings, readings, morae?, row, column, template?, termTemplate?, drop?, term?, omit? }`.
  - The rule applies to a verb of that `type` whose **term ends with** one of
    `termEndings`, whose **reading is exactly** one of `readings` (matched as
    in `GODAN_EXCEPTIONS`), or whose reading has exactly `morae` morae (counted
    with `inflectiveUnits`), and it changes the cell at `row` / `column`. It
    carries `omit`, a `template`, a `drop`, a `term`, or several of them:
    - With `omit: true`, the cell gives no form at all: it is not generated,
      not reported as skipped, and not used by `conjugatorCompoundDownsteps`.
    - With `template`, the cell takes it (and `termTemplate`, if given) in
      place of the rule file's. Without it, the cell keeps the rule file's
      template and term template.
    - With `drop`, the cell takes that pitch, written as in the rule files
      (morae after the drop, or `'H'`). Without it, the form keeps its row's
      pitch.
    - With `term`, the form is written exactly so, whatever the verb's own
      spelling. Nothing of the verb's term is kept and no slot is filled. The
      reading still comes from the template.
    - The default switch is always the rule file's.
  - When several rules match one cell, the first in the list is used. A rule
    for particular words therefore comes before a `morae` rule it is an
    exception to.
  - The rule is tied to the type, not to a table, so it holds whichever table
    the verb picks: 問う gets と＼わず whether it was added as Kifuku or as
    Heiban.
  - It works for every type, ichidan included, whose templates have no slots for
    `GODAN_EXCEPTIONS` to act on. Use it when an exception changes a whole
    form rather than one godan slot, or the pitch of one form.
  - The rules:
    - くれる / 呉れる (ichidan): the 命令形, row ろ, plain, is the bare stem —
      くれ / 呉れ, not くれろ. Matching the term's ending covers 〜てくれる
      (してくれ). 暮れる, also read くれる, ends in 暮れる, so it keeps 暮れろ.
      The other columns (呉れられろ…) and the よ row are unchanged.
    - よい and ない (adjective): the そ, そう and そー rows take さ before them —
      良さそ, 良さそう and 良さそー, 無さそ, 無さそう and 無さそー, not 良そう or 無そう. The pitch
      is the row's own, so よさそ＼う and なさそ＼う. Only the reading is
      matched, and exactly, so the kana and the kanji spellings are both
      covered (よい, 良い, ない, 無い) and nothing else is: a compound built on
      them is an adjective of its own and stays regular (仲良い → 仲良そう,
      少ない → 少なそう), as do つよい and あぶない. `termEndings` is empty
      for that reason.
    - よい and ない (adjective): the げ row takes さ before it — 良さげ and
      よさげ, 無さげ and なさげ, not 良げ or 無げ. The pitch is the row's own,
      flat. The reading is matched as for そう.
    - こい (adjective): the め row keeps the い — 濃いめ, not 濃め. The pitch is
      the row's own, flat. The reading is matched exactly, so 色濃い keeps
      色濃め; a kana-only こい gives こいめ.
    - おおきい (adjective): the past, conditional and adverbial rows drop
      after the first mora, where the table drops later: お＼おきかった,
      お＼おきかったら, お＼おきかったらば, お＼おきかったり, お＼おきく,
      お＼おきくて, お＼おきけりゃ, お＼おききゃ, お＼おきけれど, お＼おきければ. The さ
      row is flat: おおきさ￣. Only the drop changes, so each rule carries
      the drop that puts it after the first mora of that row's form. The き
      and み rows are omitted (大きき and 大きみ are not words). The reading
      is matched exactly, so 大きい and おおきい are covered and nothing else
      is.
    - Every 2-mora adjective (`morae: 2`): the げ, み, め and っぽい rows are
      omitted (よげ, なみ, こめ, いみ, よっぽい…). The two rules above come
      before these four, so 良さげ, 無さげ and 濃いめ are still generated. The
      other rows of よい, ない and こい (よみ, なめ, 濃み, 濃げ) are omitted.
    - 思う, 問う and 関わる / 拘わる / 関る / 拘る (godan): the ず row, plain, drops two
      morae from the end — おも＼わず, と＼わず and かかわ＼らず, where the
      tables give おもわ＼ず, とわ＼ず and かかわら＼ず (or flat とわず in
      Heiban). Only the pitch changes. ん and ぬ (思わぬ, 問わん) and the other
      columns (思われず, 問えず) keep the table's pitch. The term's ending
      covers compounds (物思う), and the readings おもう, とう and かかわる
      cover the kana spellings, which also catches other verbs read the same
      way (想う, 訪う, 係わる). 拘る is matched by its reading only, never by
      its spelling: read かかわる it gives 拘らず, かかわ＼らず, but read
      こだわる it is another verb and keeps the table's こだわら＼ず.
    - ある (aru): the ず row is written 非ず, read あらず with the table's
      pitch, あ＼らず. It replaces あらず, 有らず and 在らず, which are not
      generated. Only the reading is matched, and exactly, so ある, 有る and
      在る are all covered and a longer verb ending in ある is not (である
      keeps であらず). あらん and あらぬ keep the verb's spelling (有らぬ).
- `CONJUGATOR_COLUMN_EXCEPTIONS` — A list of
  `{ type, mode?, termEndings, readings, columns, auxiliaries }` for verbs
  that get only some columns.
  - The rule applies to a verb of that `type`, in that `mode` when one is
    given, whose **term ends with** one of `termEndings` or whose **reading
    is exactly** one of `readings`. The first rule that matches is used.
  - `columns` lists the verb's columns that are generated; the others give no
    form at all, as with `omit`. So the ちゃう and とく built on them are not
    made either.
  - `auxiliaries` maps an auxiliary type (`chau`, `toku`) to its columns that
    are generated. A type left out gets no family at all.
  - The rule: できる and 出来る (ichidan, Kifuku) keep `plain`, and of the
    auxiliaries only 〜ちゃう・〜ちまう `plain`. The term's ending covers
    compounds (理解できる) and the kana spelling; the reading covers 出来る
    written otherwise. A Heiban できる is conjugated in full.
- `CONJUGATOR_AUXILIARY_STEM_EXCEPTIONS` — A list of
  `{ type, termEndings, readings, insert }` for words whose auxiliary stem
  takes extra kana.
  - The rule applies to an auxiliary `type` (`sugiru`) built on a word whose
    **term ends with** one of `termEndings` or whose **reading is exactly**
    one of `readings`, as in `CONJUGATOR_CELL_EXCEPTIONS`. The first rule
    that matches is used.
  - `insert` goes between the word and the auxiliary, in both the reading
    and the term, in every form of every family of that type. The drops are
    the table's, counted from the end, so the pitch keeps its place on the
    auxiliary.
  - The rule: ない (adjective) takes さ before すぎる and 過ぎる — 無さすぎる,
    なさすぎる, 無さ過ぎる, なさ過ぎる, read なさすぎ＼る, not 無すぎる. Only
    the reading is matched, and exactly, as for そう, so 無い, 亡い and ない
    are covered and 少ない or つまらない stay regular (少なすぎる).
- `CONJUGATOR_EXTRA_ROWS` — A list of `{ type, termEndings, readings, row }`
  for rows that exist only for some verbs.
  - The rule applies to a verb of that `type` whose **term ends with** one of
    `termEndings` or whose **reading is exactly** one of `readings`, as in
    `CONJUGATOR_CELL_EXCEPTIONS`. Every matching rule adds its `row`.
  - `row` is written as a row of the rule files, `[key, cell, …]`, so its
    templates, drops and defaults are read the same way and cell exceptions
    and switches apply to it as to any other row. A column it gives no cell
    for gives no form.
  - No rule file has the row, and the Conjugator page shows the example
    verb's table, so the row is not on the page and its switch cannot be
    changed there. Its default is the one written here.
  - The rule: ませ, the polite imperative, plain only and on, for なさる,
    くださる, 下さる, おっしゃる, 仰る and いらっしゃる: なさいませ, くださいませ,
    下さいませ, おっしゃいませ, 仰いませ, いらっしゃいませ. The い comes from
    `GODAN_EXCEPTIONS` (い before ま). The drop is after ま
    (いらっしゃいま＼せ) in both modes. The term's ending covers compounds
    (ご覧なさいませ, お越しくださいませ). ござる is left out (ございませ is not
    an imperative), and so is every other verb: 食べませ, 買いませ, しませ
    and the ませ of the other columns and of ちゃう and とく do not exist, so
    the rule files no longer have a ませ row at all.

---

## `engine.js`

- `conjugatorType(type)` — The `CONJUGATOR_TYPES` entry, or null.

---

- `conjugatorCategory(type, heiban)` — The submenu for a type in a mode, or null.

---

- `conjugatorTypesFor(heiban)` — The verb types (`CONJUGATOR_VERB_TYPES`)
  that have a submenu in that mode.
  - The panel uses this, which is why Kuru disappears in Heiban mode without
    the panel naming it.

---

- `conjugatorTypeShown(typeDef, reading, term)` — Whether the panel shows a
  type's button for this verb.
  - **The term must end in the same kana** as one of the type's endings ends
    in: る for Ichidan, Suru and Kuru (食べる, 勉強する, 来る), a u-row kana
    for Godan, い for Adjective (高い), る for Aru. Only the last kana is
    compared, since the term's kanji stand for the rest (来る for くる). An
    empty term shows nothing. A term such as 食べ or 勉強 shows no type even
    with a reading that fits.
  - A type without `showWhen` (Godan) is shown only when the reading ends in
    one of its `endings` with at least one kana before it: う く ぐ す つ ぬ ぶ
    む る. No type is shown without a reading. Ichidan, Suru and Adjective have
    `showWhen: { readingEndings: [...] }`: the button appears only when the
    reading ends in one of them. For Ichidan that is an い-row or え-row kana
    followed by る: 食べる, 足りる and いる get it; 取る (とる), 分かる
    (わかる) and every する verb (勉強する, 愛する) do not. A 五段 verb that
    ends the same way, such as 帰る (かえる) or 走る (はしる), still gets both
    buttons, since the reading cannot tell them apart.
  - A type with `exact` (Kuru, Aru) is shown only when the term is one of
    `exact.terms` and the reading is `exact.reading`, so 来る but not
    持ってくる, 有る but not してある. The kana check above does not apply.
  - `reading` is the one `inflectiveReading` gives (`content/inflective-editor.js`), so a kana-only
    term counts as its own reading.
  - The Conjugator page does not use it. Its submenus are not about one verb.
- `conjugatorShownTypes(heiban, reading, term)` — The types whose buttons the
  Inflective popup shows. When the verb is one of the `exact` ones, only that
  type, if it has a submenu in this mode (so nothing in Heiban mode). Otherwise
  every type of `conjugatorTypesFor(heiban)` that `conjugatorTypeShown` passes.
- `conjugatorExactTypes(term)` — The ids of the `exact` types whose
  `exact.terms` include `term`, whatever the reading. The overlay uses it to
  tell that the last piece of a Set is 来る or ある.

---

- `conjugatorPickTable(type, reading, mora, heiban)` — `{ category, tableId, rows, ending, stem }`,
  or `{ error }` with a sentence saying why no table fits.
  - Ichidan, Godan and Adjective readings need at least one kana before the
    ending. する くる and ある are allowed on their own.
  - The drop is ignored in Heiban mode.
- `conjugatorTableMatches(match, ending, reading, count, drop)` — Whether one
  `tables` entry fits: its `endings`, `readingEndings`, `minMorae`,
  `maxMorae` and `drop`, each checked only when given.

---

- `conjugatorGodan(ending, term, reading)` — The slots for an ending, and the
  exceptions that apply to this verb.

---

- `conjugatorExpand(template, godan)` — Fills a template's `{slot}`s. With no
  godan argument, the template is returned as it is.

---

- `conjugatorSpeller(term, reading)` — A function turning a conjugated reading
  into a conjugated term, as described in Part 1.

---

- `conjugatorMora(reading, drop)` — The stored `mora` for a drop counted from
  the end. Uses `inflectiveUnits`, so small kana join the mora before them.
- `conjugatorKifukuMora(reading, mora)` — `mora` moved left, one mora at a
  time, while the mora it ends on is ん or ン (`CONJUGATOR_MORAIC_N`), so a
  Kifuku accent never sits on ん. It stops at the first mora. `conjugatorForms`
  runs it on every form of a Kifuku table whose drop is not `'H'`, and
  `conjugatorAuxiliaryFamily` on every form of a Kifuku verb's family whose
  drop is a number (`conjugatorFamilyMora`). A `'T'` drop takes the `mora` of
  the form the family is built on, which has already been moved.

---

- `conjugatorCellExceptions(type, term, reading)` — The
  `CONJUGATOR_CELL_EXCEPTIONS` that apply to this verb.
- `conjugatorColumnException(category, term, reading)` — The
  `CONJUGATOR_COLUMN_EXCEPTIONS` rule for this verb in the category's type
  and mode, or `null`.

---

- `conjugatorAuxiliaryInsert(auxType, term, reading)` — The `insert` of the
  first `CONJUGATOR_AUXILIARY_STEM_EXCEPTIONS` rule for that auxiliary type
  that matches the word, or an empty string.

---

- `conjugatorExtraRows(type, term, reading)` — The `row` of every
  `CONJUGATOR_EXTRA_ROWS` rule that matches the verb.
- `conjugatorForms(base, picked)` — Every cell of the table, as
  `{ key, row, column, reading, term, drop, mora, on }`.
  - A cell named by a cell exception uses the exception's template and drop
    where it gives them, and the cell's own for the rest. The default is
    always the cell's. An exception's `term` is used as the term as it is,
    without the speller.
  - A column the verb's `conjugatorColumnException` does not list is skipped.
  - The verb's `conjugatorExtraRows` follow the table's rows, in each column.
  - The order is column by column, top to bottom: every plain form, then every
    passive, and so on. Generated entries are numbered in this order through
    their creation time. The Manager does not list them in it: it sorts them
    by occurrences, then alphabetically.
  - `key` is `row/column`, for example `ない/plain`. This is the switch's key.
    An auxiliary's forms put its `keyPrefix` before the column
    (`ない/chimau:plain`); their `column` stays the table's column id.

---

- `conjugatorAuxiliaryForms(base, picked, verbForms)` — The families of ちゃう,
  ちまう and とく for a verb, or of すぎる and 過ぎる for an adjective, as a list
  of `{ aux, source, category, rows, forms }`; empty when the type has no
  `auxiliaries`. Only the auxiliaries whose `type` the type lists are used.
  - `picked` is the verb's own table and `verbForms` its forms
    (`conjugatorForms`).
  - One family per auxiliary and per entry of `CONJUGATOR_AUXILIARY_BASES` for
    its type (`source`), in that order: ちゃう on the 普通形, on the 受身形…,
    then ちまう, then とく. A source whose cell is missing, or does not end in
    a kana the auxiliary's `te` maps (て or で; い for すぎる), gives no family.
  - `category` is the auxiliary type's submenu in the verb's mode, whose id the
    switches are stored under; `rows` is its table. ちゃう and ちまう share
    theirs.
  - With a `conjugatorColumnException` for `base`, an auxiliary whose type it
    does not list gives no family, and the others are limited to the columns
    it lists for them.
- `conjugatorAuxiliaryFamily(aux, source, te, rows, allowed, kifuku, insert)` — The forms of one
  family, in the shape of `conjugatorForms` with one more field, `aux`. `te` is
  the verb's form named by `source`.
  - The order is column by column, top to bottom, over the columns
    `source.columns` and `allowed` (when given) both allow; rows in
    `source.omitRows` are left out.
  - The stems are `te`'s reading and term with the last kana replaced
    (`te`, and `termTe` for the term when the auxiliary has one), with
    `insert` before the replacement. `conjugatorAuxiliaryForms` passes the
    `conjugatorAuxiliaryInsert` of `base` (さ for ない: なさすぎ). Templates are filled with
    `conjugatorGodan(aux.ending, …)`; cell exceptions are not applied.
  - A drop of `CONJUGATOR_TE_DROP` (`'T'`) gives the form `te`'s `mora`. So
    does any drop when `te` is not flat (the Heiban ないで row), and the
    form's `drop` is then `'T'` too. Any other drop goes through
    `conjugatorMora`. An auxiliary with `ownDrops` always takes its cell's
    drop, so a Kifuku adjective's すぎる forms do not keep the adjective's drop.
- `conjugatorAllForms(base, picked)` — The verb's forms followed by the forms
  of all its families. Used by `conjugatorCompoundDownsteps` and
  `conjugatorSlotForms`.
- `CONJUGATOR_AUXILIARY_HEAD_COLUMN` — `'plain'`, the column of each family's
  dictionary form. Its row is the auxiliary's `head`: う for 食べちゃう,
  食べちまう, 食べないどく, る for 大きすぎる and 大き過ぎる. Its switch is
  `う/plain`, `う/chimau:plain` for ちまう, `る/plain` for すぎる and
  `る/kanji:plain` for 過ぎる.

---

- `conjugatorIsOn(form, overrides)` — The stored switch if there is one, else
  the rule's default.

---

- `conjugatorPlan(source, type, storedToggles)` — Every form the switches give
  the verb, whatever the database holds: `{ base, picked, forms, skipped }`, or
  `{ error, base, forms: [], skipped: [] }`.
  - `source` is the panel's result: `{ term, reading, mora, heiban }`. Its
    reading goes through `inflectiveReading` first (`base`), so a kana-only
    verb saved without a reading still gets conjugations.
  - Each form is `{ term, reading, mora, conjugationOf, conjugationType, conjugationAux? }`.
    `conjugationType` is the `type` the forms were generated with (`ichidan`,
    `godan`, …).
  - Then the families of ちゃう, ちまう and とく, or すぎる and 過ぎる
    (`conjugatorAuxiliaryForms`), each with the switches of its type's
    submenu. For each family:
    - Its `head` form of the 普通形 column (`CONJUGATOR_AUXILIARY_HEAD_COLUMN`)
      is the dictionary form. When that switch is off, the family and all its forms
      are left out.
    - The dictionary form gets `conjugationOf` the verb, `conjugationType` the
      verb's type and `conjugationAux` the auxiliary's id (`chau`, `chimau`,
      `toku`, `sugiru`, `sugiruKanji`), whatever form it is built on (食べられちゃう, 食べないどく).
    - Its other forms that are switched on get `conjugationOf` the dictionary
      form's term and `conjugationType: 'auxiliary'`.
    - When the dictionary form is out of range or a duplicate, none of its
      forms are planned.
  - `skipped` holds only *Drop out of range* and *Duplicate of another
    conjugation*. Two forms that are the same word with the same pitch are
    merged silently, as before. A form spelled like the verb itself is left
    out.
  - Pure, and it reads no database: the same switches always give the same
    forms. That is what lets **Apply** compare two sets of switches.

---

- `conjugatorRecord(form, base, created)` — The record stored for a planned
  form: `{ mora, date, modified, conjugationOf, conjugationType, conjugationAux?, reading?, heiban? }`.
  `reading` is left out when it is the term itself, which is every form of a
  kana-only verb (なって from なる). Everything that draws or compares an
  Inflective word reads it through `inflectiveReading`, which falls back to a
  kana-only term, so the copy would only double the stored text.

---

- `conjugatorGenerate(source, type, storedToggles, words, conj)` —
  `{ records, skipped }`, or `{ error, records: {}, skipped: [] }`.
  - The plan, checked against the stores. A form the verb already has a
    record of is skipped as *Already generated*. Every other form becomes a
    record (`conjugatorRecord`), OFF when `words` has the term, and then
    listed with the reason *Custom entry exists, added OFF* and `off: true`,
    which `ConjugationReport` counts apart from the skipped forms.
  - A form another verb also has (a conflict) is created ON like any other. It
    is the newest, so it is the one drawn.
  - Every record of one Generate gets the same `date` and `modified`. Dates
    only matter between verbs (the newest record of a conflict is the one
    drawn), and a shared date is stored once per verb (see the packed format
    in `database/database.md`).
  - Pure. It writes nothing; the caller stores `records` under the verb.

---

- `conjugatorSupportedBases(words)` — The verbs **Apply** works on: the
  Inflective entries with `conjugates` that are not conjugations themselves.

---

- `conjugatorApplyChanges(oldToggles, newToggles, words, conj)` —
  `{ add, remove }`, two lists of `{ term, base, record }`, for the Conjugator
  page's **Apply**.
  - For every supported verb, `conjugatorPlan` runs with the saved switches
    and with the new ones.
  - `remove`: the terms planned before and not now that the verb has a record
    of, ON or OFF, override or not.
  - `add`: the terms planned now and not before that the verb has no record
    of, as new records, OFF when `words` has the term.
  - Forms planned under both are not touched, so a record switched OFF or
    overridden by hand stays as it is.
  - Every new record of one Apply gets the same `date`, as in
    `conjugatorGenerate`.
  - Pure, like the rest of the engine.

---

- `conjugatorCompoundDownsteps(source, type, conj)` — `{ marks, missed }`: the
  compound downstep of a Heiban verb and of each conjugation it has, read off
  the **Kifuku** table.
  - `source` is `{ term, reading, mora }` with `mora` the Kifuku drop picked in
    the popup. The table is chosen with `conjugatorPickTable(type, reading,
    mora, false)`, whatever mode the verb is stored in.
  - `marks` is `{ term: mora }`. The verb takes `source.mora`. Each record of
    the verb (`conjugationRecordsOf`, so ちゃう, ちまう, とく and their forms
    too, OFF ones included) takes the `mora` of the Kifuku form with the same term and
    reading, the auxiliary Kifuku forms included; a conjugation stored without
    a reading is matched on its term alone.
  - `missed` lists the conjugations no form matched, in the shape
    `conjugatorGenerate` gives skipped forms, with the reason `No Kifuku form`.
    The Heiban and Kifuku tables do not hold exactly the same forms.
  - Nothing is generated: forms the verb has no entry for are ignored, and so
    are the switches. Like `conjugatorGenerate` it touches neither storage nor
    the DOM. On a table error it returns `{ error, marks: {}, missed: [] }`.
- `conjugatorChildren(db, base)` — The terms whose `conjugationOf` is `base`.
- `conjugatorDescendants(db, base)` — Its children, their children, and so on.
  One pass over `db` builds a map from parent to children, so it does not scan
  the database once per child. Records are not entries, so over the word store
  this finds the conjugated Sets of a Set; the records of a verb are found with
  `conjugationRecordsOf` (`database/conjugation-store.js`).
- `conjugatorDescendantsOfAll(db, bases)` — The same, for several bases at
  once, over one map: every descendant of any of them, the bases left out.
  `conjugatorDescendants` is this with one base. The content script keeps its
  own cached parent map over the word store instead
  (`PitchStorage.wordChildren`), since it asks on every change.

---

- `conjugatorTypeOf(db, children)` — The type `children` (a word's
  conjugations) were generated as, or `null`.
  - The first stored `conjugationType` among them decides, `'auxiliary'`
    excepted, since that is the type of a ちゃう form, not of the verb.
  - Used by the Manager's **Has conjugations** toggles for Sets. A verb
    carries its type as `conjugates`.

---

- `conjugatorBaseOf(db, word)` — The base form a conjugation belongs to,
  following `conjugationOf` up while the parent exists: しちゃった →
  しちゃう → する. A view entry of a record answers at once with its
  `conjugationBase`. A word that is not a conjugation is its own base; a loop
  gives `null`.

---

- `conjugatorSetVerb(db, setWord)` — `{ piece, verb, last }` when
  the Set can be conjugated, else `null`.
  - The entry must be a Set that is not itself a conjugation, and its last
    piece (`setPieces`, not the first piece) an Inflective entry. `last` is
    that piece's term and `verb` its base form (`conjugatorBaseOf`), which
    must be Inflective and have conjugations. The piece may be the base form
    itself or any conjugation of it.
  - `db` is the merged view, since the last piece may be a conjugation.
    "Has conjugations" is `conjugatorHasConjugations`: the verb carries
    `conjugates`, so nothing is scanned.
  - It decides whether the popup shows {8}, and which Sets the Manager's
    **None** toggle counts.

---

- `conjugatorSetConjugations(setWord, db, conj, stamp = Date.now())` —
  `{ entries, skipped }`, or `{ error, entries: {}, skipped: [] }`. Pure, like
  `conjugatorGenerate`.
  - `stamp` dates the Sets it makes: `stamp`, `stamp + 1`, … in the order they
    are made. The popup's {8} leaves it to the current time. The Manager's
    import passes the date the export stored for the family, and its export
    calls this to tell which conjugated Sets can be left out of the file (see
    *Conjugated Sets* in `manager/manager.MD`).
  - `root` is the base-form Set: the Set's text before the verb piece plus the
    base form (バカに + する). It is returned with the result, for the
    message. When the Set was started from a conjugation and `root` does not
    exist, it is made first, with the Set's split and overrides and the verb
    slot's override in its base form. It also takes the Set's note and
    symbols (`conjugatorHandOverShared`), which the Set's own copy then drops
    (`conjugatorDropShared`), keeping only its compound downstep: once the Set
    is a conjugation they are read from the base. An existing `root` Set is used as it is;
    an existing `root` that is not a Set stops everything as *Already in the
    database*.
  - For every record of the verb that is ON (`conjugatorShownRecords`, the
    records naming the verb before the 〜ちゃう forms naming their head), the
    term is the Set's text before the verb plus the
    descendant: バカに + した. The selected Set is one of them when it was
    started from a conjugation: it is not made again but attached, a copy of
    it with `conjugationOf`, `conjugationType` and `conjugationAux` added and
    a new `modified`.
  - The entry is a Set with the base Set's `delimiters` and a copy of its
    `overrides`, `conjugationOf` the Set made from the descendant's parent
    (the base Set for the verb's own conjugations, バカにしちゃう for
    バカにしちゃった), and `conjugationType` and `conjugationAux` taken from
    the descendant.
  - **The verb's slot.** With no active override there, it is left as it is,
    so the piece is drawn from the conjugation's own entry. With an active
    Inflective override, or one of accent 0 (Heiban mode), the forms are built
    once in that mode by `conjugatorSlotForms`, and each Set's slot gets
    `{ active: true, accent: 'Inflective', mora, reading?, heiban? }` from the
    form with the descendant's term (and reading). `reading` is left out when it
    is the slot's own text, as for a generated entry. A descendant with no such
    form, or one out of range, is skipped as *No form in the override's
    mode*. An override of any other accent is copied unchanged.
  - Skips: *Already generated* when the term is already a conjugation of the
    same parent, *Already in the database* when it is something else. A
    descendant whose parent Set was skipped as *Already in the database* or
    for having no form is left out without a line of its own.
- `conjugatorSlotForms(db, verb, last, override)` — The verb's forms, its own
  and its ちゃう ちまう とく ones, in the override's mode, with `{ heiban,
  mora, reading, forms }` (`mora` is the base form's own, the whole count in
  Heiban), or `{ error }`.
  - Heiban when the override is Heiban-mode Inflective or of accent 0, with
    the verb's reading.
  - Kifuku on the base form (`last === verb`): the override's drop and
    reading.
  - Kifuku on a conjugation: the override's drop belongs to the conjugation,
    so the base drop is searched for. The verb's own drop is tried first,
    then every drop from the last mora back; the first whose form for `last`
    has the override's drop wins. 食べる gives た＼べた from both たべ＼る and
    た＼べる, and the order picks たべ＼る. None fitting gives `{ error }`.
  - The type is the verb's `conjugates`.

---

- `conjugatorLoadToggles()` — A promise of the stored switches, `{}` when none.

---

## `report.js`

- `ConjugationReport` — Built on first use, like `NoteEditor`.
  - `show(base, generated, skipped)` opens it and returns a promise that settles
    when it closes.
  - Escape, Enter, the Close button or a click on the backdrop close it.
  - Its keydown listener runs in the capture phase and stops every key, so the
    page under it does not act on them. `isOpen` is checked by the video popup's
    shortcut handlers for the same reason.
- `conjugationReport` — The single instance.

---

- `ConjugationToast` — The message centred above the subtitles, or near the
  bottom of the page when there are none, built on first use.
  - `place()` runs on every `show`, once the text is set. It looks at every
    rendered, non-empty subtitle (`SUBTITLE_SELECTOR`) and the popup
    (`#ab-pitch-ui`).
    - Vertically, the toast's bottom is `CONJUGATION_TOAST_GAP` (10px) above
      the highest of them, so it covers neither the caption nor the open
      popup. It is never lower than `CONJUGATION_TOAST_BOTTOM` (32px), the
      place it has on pages with no subtitles (Manager, Conjugator), and never
      so high that it leaves the window.
    - Horizontally, it is centred on the subtitles (the middle between the
      leftmost left and the rightmost right edge), or on the page when there
      are none. The popup does not move it sideways. It is kept 10px inside
      both edges of the window.
    - The results go to `--ab-toast-bottom` and `--ab-toast-left`, which
      `panel.css` uses as `bottom` and `left`; the `translate(-50%)` centres
      the toast on that point.
    - It is measured only when shown, so a caption that moves or grows during
      the three seconds is not followed.
  - `show(message)` sets its text and adds `is-visible`. The caller writes the
    sentence, since the toast reports conjugated Sets, compound downsteps and
    the Conjugator page's Apply. The fade is a
    CSS transition on `opacity`. The class is removed and the layout read once
    before it is added again, so a second message restarts the fade instead of
    being skipped.
  - `CONJUGATION_TOAST_MS` (3000) is how long it stays before fading out.
  - It takes no clicks (`pointer-events: none`) and no keys, so it needs no
    `isOpen`.
  - Its `z-index` is one below the popup's and the editors' (`2147483646`).
    At the same level it would draw over them, since it is added to the page
    after them, and a menu opened while it is fading would sit under it. One
    level down, it only appears and disappears, and anything else that opens
    covers it.
    The Manager's dialogs sit at 100, so `manager.css` puts it at 99 there
    (`body > #ab-conj-toast`, since `panel.css` loads after `manager.css`).
  - Shown by `PitchUI.generateSetConjugations` ({8}),
    `PitchUI.applyCompoundDownsteps` and the Conjugator page's Apply. Generate,
    **Delete *n* conjugations**, **Delete entry** and Del show no message:
    each is one small write, done before a message could be read, and the
    Generate button already said how many it would make.
- `conjugationToast` — The single instance.

---

## `panel.css`

The Inflective panel's type buttons and Generate button, the
skipped-forms popup and the short message. It is one file linked by the manifest, the Manager and the
Live Preview, rather than a copy in `styles.css` and another in `manager.css`.

Colours are written out because the two places that load it do not share
variables. They match the panel buttons in both stylesheets: `#333` background,
`#555` border, `#aaa` text. **Delete *n* conjugations** (`is-danger` on the
Generate button) and **Delete entry** (`.ab-inflective-delete-entry`) take the
colours of the Manager's Delete button (`.btn.danger`): `#fa5252` border and
text, filled `#fa5252` with `#222` text on hover. The popup's overlay sits at the highest z-index so
it covers the video popup on a host page. Its panel reuses `.ab-note-panel`,
`.ab-note-title` and `.ab-note-actions`, which both stylesheets define.

---

## `conjugator.js`

- `conjPage` — The chosen mode and type, the switches as stored (`saved`) and
  as flipped on the page (`draft`), whether an Apply is running (`busy`), and
  the forms of the table on screen by key.
- `renderTypes()` / `renderModes()` — The two segmented controls. The user
  picks a type first, then a mode. The type control always shows every type of
  `CONJUGATOR_TYPES`, in its order (イ形容詞 and イ形容詞＋過ぎる last), the
  same order as the panel's buttons, which leave out the auxiliary types. The mode control always shows both modes, and a mode
  the chosen type has no category for is disabled (Heiban for くる and ある).
  Switching type keeps the mode when the new type has it, and otherwise takes
  the type's first mode in the order of `CONJUGATOR_MODES` (choosing くる
  while Heiban is chosen switches to Kifuku).
- `typeModes(type)` — The ids of the modes a type has a category for.
- `categoryTable(category)` — `{ rows, forms, columns }` for the submenu's
  example verb, or `null`. The example is conjugated with `conjugatorPickTable`
  and `conjugatorForms`, using `example.type` when it has one. `columns` is
  `{ key, label }`, `key` being what follows `row/` in a form's key.
  - For a verb type they are the type's columns.
  - For the 〜ちゃう・〜ちまう, 〜とく and イ形容詞＋過ぎる submenus the forms are
    those of the families of `conjugatorAuxiliaryForms` of that type built on
    the first entry of `CONJUGATOR_AUXILIARY_BASES` (the 普通形, or the
    adjective itself): ちゃう and ちまう, とく, or すぎる and 過ぎる. Each family gets the type's columns, keyed with its `keyPrefix`; with
    more than one family each label starts with the auxiliary's `label`
    (〜ちゃう 普通形 … 〜ちまう 可能形, すぎる 普通形 and 過ぎる 普通形). So the
    page shows 買っちゃう, 買っちまう / 食べとく / 白すぎる, 白過ぎる and the
    rest.
- `segmentHtml(name, value, label, checked, tone, disabled)` — One segment of
  a segmented control. With `tone`, the segment also carries the class
  `tone-<tone>`. `renderModes` passes the mode's id, so the two mode segments
  are `tone-heiban` and `tone-kifuku`. The type segments have no tone. With
  `disabled`, the radio is disabled and the segment cannot be chosen.
- **The type control and the mode control share a row**, the type control
  first, on the left. `.conj-header` is a row, and each control is as wide as
  its own segments: eight for the types and two for the modes.
- **Each mode segment is drawn in its tone's colour**, `--tone-heiban` or
  `--tone-kifuku`, the same tokens the readings in the table use: the text
  takes the colour and the border is `currentColor`. `.conj-modes` drops the
  shared frame of `.segmented` for that, and each segment has a whole border
  of its own, rounded on its outer side. The segment that is not chosen is at
  half opacity; the chosen one keeps the lighter background of every chosen
  segment. Keyboard focus brightens the segment as hovering does, because the
  white text the other segments use for it would hide the tone. A disabled
  mode segment is fainter still, at 0.2 opacity, does not brighten on hover
  and keeps the default cursor.
- **Every column is as wide as its widest cell, and no wider.** `.conj-table`
  has no width of its own, and nothing in a cell wraps, so the browser sizes
  each column to its content, the first column included: it follows the
  longest row key of the table on screen (たかったらば in a verb table,
  かったらば in an adjective one). No column has a set width.
  - The table's frame, `.conj-table-wrap`, is as wide as the table and no
    wider (`align-self: flex-start`), so a narrow table such as Adjective or
    Aru sits at the left with a frame of its own size.
  - `scrollbar-gutter: stable` keeps room for the frame's vertical scrollbar
    in that width. Without it the scrollbar would take its width from the
    table and the frame would scroll sideways by that much. A table short
    enough not to scroll (Adjective, in a tall window) shows that room as an
    empty strip at the right of the frame.
- `pitchNode(form, heiban)` — The reading split into morae, coloured as the
  panel colours them: the tone's colour up to the drop, white after it.
- `pageRows(rows)` — A table's rows in the order the page shows them: by
  their key, in Japanese dictionary order (`Intl.Collator('ja')`), so ざる,
  ず, そ, そう and た, たい, たかった. The rule file's own order is
  left as it is.
  - `CONJUGATOR_PAGE_SORT_AS` gives a key that is not plain kana the kana to
    sort it by:
    - `(ゃ)` sorts as や, and lands between ません and よ.
  - A key with no entry there sorts as it is written: one in brackets comes
    first, and one in kanji goes to the end.
  - `CONJUGATOR_PAGE_ROWS_FIRST` names the keys that are not sorted at all
    and head the table instead. It holds 語幹, the bare stem every other row
    of the table is built on. So 語幹 is the first row of the four Ichidan
    tables, the only ones that have it, ahead of the rows sorted by key,
    whatever rows the table has. Sorted as ごかん, its reading, it would
    depend on which rows come before ご.
  - Only the page is sorted. Generating still follows the rule file, and so
    does the order of a verb's conjugations in the Manager.
- `renderTable()` — Rebuilds the table for the current submenu, with its rows
  in the order of `pageRows`.
- **The page is at least `--page-min-width` (1726px) wide**, which is what
  the widest table needs, so no table's frame ever scrolls sideways. Below
  that the page keeps its layout and scrolls sideways as a whole instead of
  squeezing.
  - The widest table is Kifuku Godan, with seven columns of forms: 1676.125px
    for the table, 15px for the frame's scrollbar and 2px for its border make
    a frame of 1693.125px, and the page's padding adds 16px on each side.
    1726px is that sum rounded up.
  - The value is a measurement, taken in Chrome with the page's own font. It
    has to be measured again when a table gets wider: a new column, a longer
    column label or row key, a longer example verb in `registry.js`, or a
    change to the cells' padding or font size. Measure the frame of every
    submenu at a window wider than the page and take the largest. The others
    measured 1581px (Heiban Godan), 1342px (Kuru), 1215px and 1135px
    (Ichidan), 1024px and 896px (Suru), 306px (Aru) and 277px (Adjective).
  - The body is the scroll container (`html` and `body` at 100% height,
    `overflow: auto` on `body`), and the page fills the body's height rather
    than `100vh`. So the sideways scrollbar takes its height from the page, and
    does not push the page past the window and add a vertical scrollbar too.
- The page is exactly the window's height and the table's frame shrinks to fit,
  so only the table scrolls. The hidden checkboxes of the switches and the
  segmented controls are positioned inside their labels (`position: relative`
  on `.toggle` and `.segment`). Without that they are placed against the page
  and stretch it below the scrolling table. Those labels are positioned, so the
  sticky header cells carry `z-index: 2`. Without it the rows would be painted
  over the header as they scroll under it.
- `cellNode(form, on, modified, pending, heiban)` — One cell: the switch, the term and
  the coloured reading. A switch changed from its default puts `is-modified` on
  the cell's label, which colours the knob (`.toggle-face::after`) orange.
  The cell has no tooltip: the term and its reading are already written in it,
  and the orange knob is the whole of the "changed" mark. It is drawn in the knob
  instead of beside it, so it takes no width.
  A switch whose draft differs from the saved value puts `is-pending` on the
  label, drawn as a dashed orange outline around the face (`outline`, so it
  takes no width either).
- **The switch's face has a `width` as well as its `flex-basis`.** Firefox
  sizes a table column from the cell's minimum content width, and it takes a
  flex item's minimum width from `width`, not `flex-basis`. With only
  `flex: 0 0 34px`, the switch counted as its 2px border. In a table too wide
  for the window, every column is at its minimum, so the longest cells
  (かえなかったらば) ran about 32px into the next column.
- `withToggle(toggles, categoryId, key, value)` — A copy of `toggles` with one
  switch set, or removed when `value` is `undefined`. An emptied category is
  dropped. Nothing is changed in place, so `saved` and `draft` can share
  objects.
- `setToggle(category, form, on)` — Sets the switch in `draft`, or removes it
  when it matches the default. Nothing is stored.
- `pendingChanges()` — Every `{ id, key, value }` where `draft` and `saved`
  differ. Both only hold switches that differ from the default, so a key held
  by one and not the other is a real change.
- `render()` — `renderTable` and `renderActions`. `renderActions` fills
  "N pending changes" (`.conj-pending`, the last item of `.conj-actions`,
  which sits right after the mode segments) while there are any, and disables
  Cancel and Apply while `busy` or when nothing is pending. The bar is always
  shown. `.conj-btn` has the padding, border and font of `.segment`, so the
  buttons are the same size as the segments.
- `cancelChanges()` — `draft` back to `saved`.
- `applyChanges()` — Loads the word store, the conjugation store (as a store
  generating with the switches that are saved, `createConjugationStore`), the
  sentences and the counts fresh, runs `conjugatorApplyChanges(saved, draft,
  …)`, which generates every verb as it compares them, and asks `confirmRemoval` when something would be deleted. On OK it
  applies the records and writes, in one `storage.local.set`, the keys of the
  verbs it changed (`pitchVerbWrites`, packed against the draft's switches),
  `conjugatorToggles`, and the counts and
  sentence shards of the terms left with neither an entry nor a record. A verb
  left with no records has its key removed in a second call. `saved` takes the
  draft before the write, so the echo is recognised. `conjugationToast` then
  says how many were added and deleted. A cancelled dialog leaves everything
  pending.
- `confirmRemoval(remove)` — The dialog (`#conj-dialog`), resolving with the
  answer. Escape, Cancel or a click on the backdrop say no.
  - *Delete conjugations*, "X conjugation entries will be deleted from the
    database."
- The `chrome.storage.onChanged` listener follows another tab's change to the
  switches: `saved` takes it, and the pending changes are played again on top
  of it (`withToggle`), so they stay pending. It ignores the echo of this
  page's own write.

---

# Part 3 — Reference

## Rule files

Each file in `rules/` sets one table:

```js
CONJUGATOR_TABLES['ichidan-kifuku-b'] = [
  ["語幹", ["", 1, true], ["られ", 1, true], ["させ", 1, true], ["させられ", 1, true], ["れ", 1, true]],
  ["る", ["る", 1, true], ["られる", 1, true], ["させる", 1, true], ["させられる", 1, true], ["れる", 1, true]],
  ["て", ["て", 2, true], ["られて", 2, true], ["させて", 2, true], ["させられて", 2, true], ["れて", 2, true]],
  …
];
```

**A row** is `[key, cell, cell, …]`, with one cell per column of the type,
in the order of `CONJUGATOR_COLUMNS`.
- The key is the CSV's `conjugation` column. The CSV's blank rows became
  語幹 (ichidan), `(音便)` and `(ゃ)` (the others). 語幹 was `(stem)` until
  it was renamed, so a switch stored under `(stem)/…` no longer applies.
- **The row order is the order forms are generated in**, which sets their
  creation dates. Neither the Manager nor the Conjugator page lists them in
  it: the Manager sorts a verb's conjugations by occurrences, then
  alphabetically, and the page sorts the rows by key (see `pageRows`).

**A cell** is `[template, drop, on]`, `[template, drop, on, termTemplate]`, or
`null` when the form does not exist.
- `template` is what follows the stem in the reading:
  - Ichidan: `ない`, `られない`.
  - Godan: `{a}ない`, `{onbin}て`. Slots are listed under `godan-endings.js`.
  - Suru: the stem is the part before する, so the template replaces する:
    `しない`, `される`.
  - Kuru: the template replaces くる: `こない`, `きて`.
  - Aru: the template replaces ある: `あった`, `あります`. Aru has a single
    column, plain.
  - Adjective: the stem is the reading minus い, so the template replaces い:
    `く`, `かった`. The い row gives back the adjective itself, which is
    never generated. Adjective has a single column, plain.
  - 〜ちゃう・〜ちまう and 〜とく: the stem is the verb's form with its last
    kana replaced (たべちゃ, たべちま, たべと, たべられちゃ, たべないど), and
    the template is a godan one: `{a}ない`, `{onbin}て`, `{e}る`, `{a}れる`.
    One table holds ちゃう and ちまう alike.
  - イ形容詞＋過ぎる (`adjective-sugiru`): the stem is the adjective with い
    replaced by すぎ (しろすぎ), and the template is an ichidan one: `る`,
    `ない`. Its rows are taken from the 普通形 column of `ichidan-kifuku-b`
    (すぎ＼る is 3 morae, drop 1), with the same drops and defaults, except that
    its 語幹 row is flat (`'H'`), where 食べ drops. It keeps only the rows that
    make sense after an adjective: no volitional, imperative, desiderative or
    そう forms (すぎよう, すぎろ, すぎたい, すぎそう), and no ないで, なかった,
    ながら, つつ, まい, ざる and the like. One table holds すぎる and 過ぎる
    alike.
- `drop` is **the number of morae after the drop**, counted from the end. Small
  kana do not count on their own: ちゃ is one mora, っ and ん are one each. `0`
  puts the drop after the last mora. `'H'` means flat. `'T'`, used only in
  `chau-kifuku` and `toku-kifuku`, means the drop of the verb's form the
  auxiliary is built on.
- `on` is the default of the switch.
- `termTemplate` is only needed when the term is spelled differently from the
  reading. 過ぎる does not use it: its kanji comes from the auxiliary's
  `termTe`, so one table serves both spellings. The one use left:
  - `"{reading}"`: the term is the conjugated reading itself, in kana, and keeps
    none of the verb's kanji. It is for a form whose reading does not start
    like the verb's. Without it, the term would keep the kanji in place of the
    first kana, as 来る does (こない → 来ない). No table uses it today: the ない
    rows of `aru` did (有る's negative is ない, not 有い) until they were
    removed.

**Changing a pitch:** edit the drop in the cell. The page draws the result, so
the change can be checked there before generating anything.

**Adding a row:** add the same key to every table of that submenu, at the same
place in each. Kifuku Ichidan, for example, has three tables. A row missing from
one of them is simply not generated for verbs that use that table.

**Adding a column:** add a `{ id, label }` to `CONJUGATOR_COLUMNS` for the type,
and a cell to every row of every table of that type.

**Adding a table:** create the file, add its script tag in the four places listed
at the top, and add it to a category's `tables` in `registry.js`, in the place
its match rule should be tried.

**Adding a type:** add its columns to `CONJUGATOR_COLUMNS`, the type to
`CONJUGATOR_TYPES` and a category for each mode it has to
`CONJUGATOR_CATEGORIES`. The panel's button and the page's segment both come
from those lists, so neither `inflective-editor.js` nor `conjugator.js` has to
name a type. Adjective was added this way. A type with a category for only one
mode has the other mode disabled on the page.

## How the CSVs were converted

- `mark_position` in the CSVs counts **characters** after ＼ (ちゃ = 2). The rule
  files count **morae** instead (ちゃ = 1). Counting characters breaks when a
  verb's slot is a different length from the example verb's. 起伏A's ある＼きゃ
  has 2 characters after the drop, which on 会う would put the drop before あや.
  The drops were therefore read from the drawn `pitch_accent` column, which
  agrees with `mark_position` in every cell.
- Godan templates were found by removing the example verb's stem
  (か, ふさ, ある, およ, かえ) and matching the slot that starts the rest.
- Cells with no pitch (the bare あ-stem, the お-stem, 来い) became `null`.
  来い was later filled in by hand: the くる table's ろ row, 普通形, is
  `["こい", 1, true]`, 来い read こ＼い and on by default. Its other columns
  keep their own ろ forms (来られろ, 来させろ…).
- The ませ row was later removed from every table. The only ませ forms that
  exist are those of the honorific verbs, which `CONJUGATOR_EXTRA_ROWS` adds
  (see `cell-exceptions.js`).
- Two cells were corrected:
  - 一段_起伏A ちゃ: みち＼ゃ became み＼ちゃ (drop 1 mora).
  - 一段_平板 ますれば, ら抜き column: ねれま＼すれば became ねれます＼れば, like the
    other columns.
- After conversion, generating the CSV's example verb from each table gives back
  every cell of the CSV, form and pitch, apart from those two.
- The まい row was later removed from the five godan tables. It is still in
  the CSVs, and in the ichidan, する and くる tables.
- Three cells of `suru-heiban` were later corrected, in 平板する.csv and in the
  table alike: せん, せぬ and せず, plain column, went from flat to drop 1
  (せ＼ん, せ＼ぬ, せ＼ず). The other three columns of those rows stay flat
  (されん, させぬ, させられず).
- The ない and なく rows of `godan-heiban-a` and `godan-heiban-b` were later
  corrected, in 五段 _平板A.csv, 五段 _平板B.csv and in the tables alike: all
  seven columns went from drop 1 (かわな＼い, かわな＼く) to flat (かわない￣,
  かわなく￣), as in `ichidan-heiban` and `suru-heiban`. ないで, なくて,
  なかった and the other rows built on ない keep their drops (かわな＼いで,
  かわな＼くて).
- `aru.js` was converted later, from 五段_起伏ある.csv, the same way and with no
  corrections. Its ない-family cells, whose reading does not start with あ, got
  the `"{reading}"` term.
- The fifteen ない-family rows were later removed from `aru.js`: ない,
  ないで, なかった, なかったら, なかったらば, なく, なくて, なくちゃ,
  なければ, なけりゃ, なきゃ, なかろ, なかろう, なさそ and なさそう. ない is
  conjugated as an adjective instead, from its own entry. The rows whose form
  still starts with あ stay, whatever their key: ねば (あらねば), な (ありな),
  なさい (ありなさい) and ながら (ありながら). The rows are still in the
  CSV.
- One cell of `aru` was later corrected, in 五段_起伏ある.csv and in the table
  alike: あらず went from drop 1 (あら＼ず) to drop 2 (あ＼らず). あらん and
  あらぬ stay at drop 1.
- The six `adjective-*.js` files were converted later still, from
  `adjectives/` 平板.csv, 起伏.csv and 起伏S.csv, with no corrections.
  - A verb CSV has one column group per derived verb, which became the columns
    of one table. An adjective CSV has one column group per example word
    (あかい and やさしい, こい しろい and みじかい, おおい), each with its own
    pitch. So each group became a table of its own, with the single column
    plain.
  - The blank first row, the bare stem (あか), has no pitch and was left out.
  - Only けりゃ changes between characters and morae: あか＼けりゃ is 3
    characters after the drop and 2 morae.
  - Generating each example word from its table gives back every cell of the
    three CSVs.
  - The かろう row was later switched off by default, in the three CSVs and
    in the six tables alike (あかかろう, しろかろう, おおかろう). Its pitch
    is unchanged.
  - The かろう, き, かったらば and けれど rows were later switched back on by
    default in the six tables (the CSVs still have them off). Their pitches
    are unchanged.
  - The きゃ row (あか＼きゃ, し＼ろきゃ, な＼きゃ), the contraction of けりゃ,
    was later added to the six tables, not to the CSVs. Its drop is the
    けりゃ drop minus one, so the downstep stays on the same stem mora.
    `adjective-sugiru` got なきゃ the same way (赤すぎ＼なきゃ), one less
    than its なけりゃ.
  - `adjective-kifuku-shii` was added later, not from a CSV, for 4+-mora
    Kifuku adjectives ending in しい (くわ＼しかった).

- The two ちゃう files were converted later, from `ちゃう/` 平板_ちゃう.csv
  (example 買う) and 起伏_ちゃう.csv (example 食べる), into
  `auxiliary-heiban.js` and `auxiliary-kifuku.js`, with no corrections.
  - Each CSV holds ちゃう only. ちまう and とく get the same cells, as columns
    of their own.
  - Templates were found by removing かっちゃ / たべちゃ and matching the kana
    that starts the rest to a slot (わ {a}, い {i}, う {u}, え {e}, お {o},
    っ {onbin}, や {ya}). The blank や row became `(ゃ)`.
  - Rows with no pitch (あ, お, the bare っ, る, ろ, りゃ) were left out.
  - Heiban drops were read from `pitch_accent` and counted in morae. Every
    Kifuku cell's drop is after た (た＼べちゃう …), which became `'T'`.
  - Generating 買う and 食べる from the two tables gives back every pitched
    cell of both CSVs, form, pitch and default.
- The two tables were later split into `chau-heiban` / `chau-kifuku` (the
  ちゃう column) and `toku-heiban` / `toku-kifuku` (the とく column), and the
  columns the CSVs do not have were added to them: 可能形 for ちゃう; 可能形,
  受身形, 使役形, 短縮使役受身形 and 使役受身形 for とく. The ちまう column was
  dropped, since it held the ちゃう cells.
  - The new cells are those of the matching columns of `godan-heiban-a` and
    `godan-kifuku-a` (the う and く table): templates, defaults and Heiban
    drops. The rows those columns have and the CSV has not (あ, る, ちゃ, ろ,
    りゃ) were added for them, with no 普通形 cell.
  - Two Heiban rows follow the CSV instead of the 五段 table: ない and なく,
    whose 普通形 drops one mora (かっちゃわ＼ない, かっちゃわ＼なく) where
    the 五段 table is flat (かわない). The new columns take the same drop
    (かっちゃえな＼い, かっとかれな＼い). On a Heiban verb, ちゃう, ちまう
    and とく conjugate as Heiban 五段 verbs in their own right, and the
    compound drops before the last mora of ない and なく.
  - Every Kifuku cell is `'T'`, as in the CSV.
  - Switches stored under the old submenus (`heiban-auxiliary`,
    `kifuku-auxiliary`) no longer apply.
- Seven rows were later switched off by default in every verb table, in the
  CSVs and in the tables alike: たら, たり, なかったら, たかったら, ましたら,
  たまえ and ざる. Their pitch is unchanged. The adjective かったら and かったり
  rows stay on.
- Nearly every row was later switched on by default, in the CSVs and in the
  tables alike, which also undoes the previous bullet. Pitch is unchanged.
  - Every column is on except 短縮使役形 (買わしたら, こさしたら), which stays
    off as in every other row.
  - そ and そう are on in the adjective tables too (赤そ, 赤そう).
  - The only verb cells still off by default are the よ row (食べよ, 買えよ;
    する keeps せよ on) and the 可能形 cell of りゃ (買えりゃ, 来れりゃ). In the
    adjective tables, かろう, き, かったらば and けれど stay off.
- Four rows were later added to every table that has both a たい and a ない
  row (the verb, ちゃう and とく tables; not `aru`, the adjective tables or
  `adjective-sugiru`). They are not in the CSVs.
  - てえ and てぇ follow the たい row, ねえ and ねぇ follow the ない row. Each
    cell copies the source cell of its column, with たい or ない at the end of
    the template replaced (`{i}たい` → `{i}てえ`, `こない` → `こねえ`), and
    keeps its default.
  - てえ and ねえ keep the source's drop. てぇ and ねぇ are one mora, since
    small ぇ does not count on its own, so a number drop is one less to keep
    the drop in the same place: たべな＼い (2) → たべ＼ねぇ (1), たべた＼い
    (1) → たべてぇ＼ (0). `'H'` and `'T'` stay as they are.
- A ー row was later added after each of these rows, in every table that has
  it: そう, たかろう, たそう, たろう, なかろう, なさそう, なそう, ましたろう,
  ましょう, よう and かろう (the adjective tables). They are not in the CSVs.
  - The new row's key and each cell's template are the source's with the last
    う replaced by ー (そー, `{i}そー`; よー, `{o}ー` in the 五段, ちゃう and
    とく tables, so 買おー; こよー, しよー, あろー; `{onbin}だろー`).
  - Each cell keeps the source's drop and default. ー is a mora of its own,
    so the drop stays in the same place: たべよ＼う → たべよ＼ー, しろそ＼う →
    しろそ＼ー.
  - The one cell whose template does not end in う is the 短縮使役形 cell of
    the よう row of `kuru` (こさそ, off by default). Its よー cell is こさそー,
    drop 1, like the `{a}そー` cells of the 五段 tables.
- The たそう, たそ and たそー rows (食べたそう, 行きたそう: "looks like they
  want to") were later removed from every table that had them: the verb, ちゃう
  and とく tables and `aru`. たそう and たそ are still in the CSVs.
  - The same text has another reading whose pitch is different: the past
    form plus the hearsay そう (したそうだ, "I heard they did it"). In the
    ichidan, する and くる tables the two are spelled the same, since the past
    and the たい stem share their start (した / したい), so which pitch is right
    depends on the context, which the Conjugator cannot see.
  - Generated forms always win over the past + そう reading in a caption
    (したそう is one stored word, so it beats した / そう on pieces). With the
    rows gone, したそう reads as した + そう, and the たそう pitch is left to a
    note on the そう entry.
  - Forms already generated from these rows stay in the extension's storage
    until the next import: **Apply** only compares two sets of switches over
    the current tables, so it never sees them. An export made after the rows
    were removed writes them out as explicit records, but the import drops
    every record the current tables cannot produce, so any import clears them.
  - Conjugated Sets made from these forms (帰ってきたそう, 年を取りたそう) are
    dropped by an import whenever their verb form is gone from the imported
    conjugations. Sets the export left out are made again from the current
    tables, which have no such form; Sets written in the file are checked
    against the conjugations (`orphanConjugatedSets`, see
    `manager/manager.MD`). Any import drops both the forms and their Sets,
    whether the export was made before or after the rows were removed.

## Storage keys

| Key | Type | What it holds |
|---|---|---|
| `conjugatorToggles` | object | `{ categoryId: { "row/column": boolean } }`. Only switches that differ from the rule default. Written by the Conjugator page's **Apply**; read when Generate is clicked. |

Generated conjugations go in one `pitchForms_<verb>` key per verb, which holds
only how the verb's records differ from what these tables generate, and the
verb in `pitchDB_XX` carries `conjugates` (see `database/database.md`). So a
change to a table reaches every record nobody changed by hand on the next load.

## What the Conjugator does not do

- **Verbs outside the tables.** Irregular verbs not in the exception lists
  (`GODAN_EXCEPTIONS`, `CONJUGATOR_CELL_EXCEPTIONS`) come out regular. ある does too when conjugated as Godan; use the Aru button
  instead.
- **Godan S-type verbs ending in ぐ む ぬ** (drop 2, voiced). There is no table,
  and the panel says so.
- **する verbs shaped unlike 愛する.** `suru-kifuku` counts its drops from the end
  for 愛する (あいする). A する verb with a longer or shorter noun part and its own
  accent gets drops in the wrong place, or *Drop out of range* when the noun is
  too short.
- **Adjectives outside the tables.** いい comes out as いく and いかった; add
  よい instead. Na-adjectives have no table. A Kifuku adjective whose drop is 3
  or more morae from the end has none either.
- **It never deletes a single form.** A wrong one is switched OFF in the
  Manager, and a custom entry made in its place when its drop is wrong. Forms
  are only removed by
  switching their row off on the Conjugator page and applying, by **Delete *n*
  conjugations**, or by deleting the verb.

## If you change the Conjugator

- Keep the code comment-free and update this document instead.
- No tooltips. Nothing on this page carries a `title` attribute: the labels
  say what a control is, and this document says the rest. The extension keeps
  hover text for two things only, a word's note and a symbol's description,
  and neither is drawn here.
- Keep the four script lists identical.
- A switch's key is `row/column`, with the auxiliary's `keyPrefix` before the
  column for ちまう. Renaming a row key, a column id or a `keyPrefix` forgets
  the switches stored for it, which fall back to the default.
- `conjugatorGenerate` must stay free of storage and DOM. The video popup and
  the Manager store its result in different ways.
- `conjugatorPlan` and `conjugatorRecord` must stay deterministic for a given
  entry and toggles. The Manager's export leaves out every record they would
  build again and regenerates them on import (`manager/manager.md`,
  `export-format.js`).
