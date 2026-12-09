
//// wordsearch.js ////

// Writing-system-agnostic wordsearch puzzle game controller.

// To accomodate as many writing systems as possible, grid cells can contain
// one or more of any character. Front-end apps must standardize capitalization
// of words and alphabet to meet the needs of their target language.

// Website (C) 2026 Narayana "Kat" Adisasmito-Smith
// Text and images from this site may not be used as training data for AI.



//// HELPERS ////

// CSS var manipulation
const CSSVars = {
    get : (k) => getComputedStyle(document.documentElement).getPropertyValue(k),
    set : (k,v) => document.documentElement.style.setProperty(k,v)
};
// randomness
const randInt = (min,max) => Math.floor(Math.random() * (max-min+1)) + min;



//// WORDSEARCH DATA ////

// alphabets
const ALPHABET_ENG = `ABCDEFGHIJKLMNOPQRSTUVWXYZ`;
const ALPHABET_CHK = `ABCDEFGHIJKLMNOPSTUVWXY'ʔ`; // chukchansi adds glottals ['ʔ], and doesn't have [qrz]
const DEFAULT_EMPTY_CHAR = '.';
let EMPTY_CHAR = DEFAULT_EMPTY_CHAR; // indicates empty grid cell; must not be letter of target lang's alphabet

// directions encoded as [dr,dr] req'd to get to next cell
const DIR_UP  = Object.freeze([-1,0]); // right to left
const DIR_DOWN = Object.freeze([1,0]); // left to right
const DIR_LEFT    = Object.freeze([0,-1]); // bottom to top
const DIR_RIGHT  = Object.freeze([0,1]); // top to bottom
const DIR_LEFT_UP    = Object.freeze([-1,-1]); // bottom-right to top-left
const DIR_LEFT_DOWN   = Object.freeze([1,-1]); // bottom-left to top-right
const DIR_RIGHT_UP  = Object.freeze([-1,1]); // top-right to bottom-left
const DIR_RIGHT_DOWN = Object.freeze([1,1]); // top-left to bottom-right
// difficulty decides which directions can be used
const DIRECTIONS_EASY = Object.freeze([
    DIR_RIGHT, DIR_DOWN, // left-to-right or top-to-bottom
]);
const DIRECTIONS_MED = Object.freeze([
    DIR_RIGHT, DIR_DOWN, // left-to-right or top-to-bottom
    DIR_LEFT_DOWN, DIR_RIGHT_DOWN, // top-to-bottom diagonals
]);
const DIRECTIONS_HARD = Object.freeze([
    DIR_LEFT, DIR_RIGHT, DIR_UP, DIR_DOWN, // any straight
    DIR_LEFT_UP, DIR_RIGHT_UP, DIR_LEFT_DOWN, DIR_RIGHT_DOWN, // any diagonal
]);
const DIRECTION_DESCRIPTIONS = [
    'left-to-right or top-to-bottom',
    'allows diagonal words',
    'words go any direction'
];

const WORDLEN_EASY = 7;
const WORDLEN_MED = 10;
const WORDLEN_HARD = 15;

const DIFFICULTY_EASY = 0;
const DIFFICULTY_MEDIUM = 1;
const DIFFICULTY_HARD = 2;

const MIN_SIDELEN = 11;



/////////////////////////////

//// WORDSEARCH GRID ////

class WordsearchGrid {
    constructor (dim=MIN_SIDELEN) {
        // validate grid dimensions
        dim = parseInt(dim);
        if (isNaN(dim)) {
            console.error(`"${dim}" is invalid dimension for wordsearch grid.`);
            return null;
        }
        if (dim < 1) {
            console.warn(`Grid dimensions cannot be smaller than 1. Set dim ${dim} -> 1.`);
            dim = 1;
        }
        // data
        this.settings = Object.freeze({ dim : dim });
        this.cells = [];
        // initialize grid cells with default empty char
        for (let r = 0; r < this.settings.dim; r++) {
            let row = [];
            for (let c = 0; c < this.settings.dim; c++) row.push(EMPTY_CHAR);
            this.cells.push(row);
        }
        console.log(this.cells);
    }
    clone () {
        let newGrid = new WordsearchGrid(this.settings.dim);
        for (let r = 0; r < this.settings.dim; r++) {
            for (let c = 0; c < this.settings.dim; c++){
                newGrid.cells[r][c] = this.cells[r][c];
            }
        }
        return newGrid;
    }
    // state queries
    stringFrom (r1Raw,c1Raw, r2Raw,c2Raw) {
        // validate coordinates
        const [r1,c1, r2,c2] = [parseInt(r1Raw),parseInt(c1Raw), parseInt(r2Raw),parseInt(c2Raw)];
        if (isNaN(r1) || isNaN(c1) || isNaN(r2) || isNaN(c2)) {
            console.error(`Invalid coordinate detected while reading string between (${r1Raw},${c1Raw}) and (${r2Raw},${c2Raw}).`);
            return '';
        }
        const dr = Math.abs(r2-r1); // delta row
        const dc = Math.abs(c2-c1); // delta col
        const sr = Math.sign(r2-r1); // sign of row
        const sc = Math.sign(c2-c1); // sign of col
        // console.log(`From (${r1},${c1}) to (${r2},${c2}): magnitude drdc(${dr},${dc}), sign drdc(${sr},${sc})`);
        // if selection on straight or diagonal, trace along it
        if (dr === 0 || dc === 0 || dr === dc) {
            let s = '';
            for (let i = 0; i <= Math.max(dr,dc); i++) {
                const r = r1 + i*sr;
                const c = c1 + i*sc;
                if (r < 0 || r >= this.settings.dim || c < 0 || c >= this.settings.dim) {
                    // console.log(`(${r},${c}) out of bounds`);
                } else {
                    // console.log(`(${r},${c}) -> "${this.cells[r][c]}"`);
                    s = `${s}${this.cells[r][c]}`;
                }
            }
            return s;
        }
        // if not straight or diagonal, fail
        return '';
    }
    // placement
    tryPlaceWord (word='',validDirections=DIRECTIONS_HARD) { // accepts "chat" if all letters are monochar, or ["ch", "a", "t"] for multichar letters
        // validate input
        if (Array.isArray(word)) {
            word = word.map(c => String(c));
        } else {
            word = String(word);
        }
        if (word.length < 1) {
            console.warn(`Empty string is not a placeable word.`);
            return false;
        }
        if (word.length > this.settings.dim) {
            console.warn(`Word "${word}" of length ${word.length} cannot be placed onto grid of size ${this.settings.dim}.`);
            return false;
        }
        const t0_placeWord = performance.now();
        console.log(`ATTEMPTING TO PLACE "${word}"`);
        // create array of valid placements
            // TODO: add backtracking
        const maxPlacementCoord = this.settings.dim - word.length; // word of length n in row of size m (where n < m) => m-n valid start locations
        let validPlacements = [
            // {sr:0,sc:0, dr:1,dc:1} // start coord [sr,sc] + dir [dr,dc]
            // can store entire puzzle as list of [word, sr,sc, dr,dc]
        ];
        for (let sr = 0; sr < this.settings.dim; sr++) { // word's starting row (sr)
            for (let sc = 0; sc < this.settings.dim; sc++) { // word's starting column (sc)
                for (let [dr,dc] of validDirections) { // direction specified as [delta r, delta c]
                    // exclude if word would go out of bounds
                    if (dr < 0 && sr < word.length-1) {
                        console.log(`From (${sr},${sc}) in dir [${dr},${dc}] out-of-bounds left.`);
                        continue;}
                    else if (dr > 0 && sr > maxPlacementCoord) {
                        console.log(`From (${sr},${sc}) in dir [${dr},${dc}] out-of-bounds right.`);
                        continue;}
                    if (dc < 0 && sc < word.length-1) {
                        console.log(`From (${sr},${sc}) in dir [${dr},${dc}] out-of-bounds up.`);
                        continue;}
                    else if (dc > 0 && sc > maxPlacementCoord) {
                        console.log(`From (${sr},${sc}) in dir [${dr},${dc}] out-of-bounds down.`);
                        continue;}
                    // if (dr < 0 && sr < word.length) continue;
                    // else if (dr > 0 && sr > maxPlacementCoord) continue;
                    // if (dc < 0 && sc < word.length) continue;
                    // else if (dc > 0 && sc > maxPlacementCoord) continue;
                    // exclude if word blocked by existing letter
                    let blocked = false;
                    for (let i = 0; i < word.length; i++) {
                        const lr = sr + i*dr;
                        const lc = sc + i*dc;
                        if (this.cells[lr][lc] !== EMPTY_CHAR && this.cells[lr][lc] !== word[i]) {
                            console.log(`From (${sr},${sc}) in dir [${dr},${dc}] blocked by letter [${this.cells[lr][lc]}] at (${lr},${lc})`);
                            blocked = true;
                            break;
                        }
                    }
                    if (blocked) continue;
                    // else, mark placement as valid
                    console.log(`VALID From (${sr},${sc}) in dir [${dr},${dc}]`);
                    validPlacements.push({ sr:sr, sc:sc, dr:dr, dc:dc });
                }
            }
        }
        // pick a random placement if one exists
        console.log(`Found ${validPlacements.length} valid placements for "${word}" in ${Math.round(performance.now()-t0_placeWord)} ms.`);
        if (validPlacements.length < 1) {
            console.warn(`No valid placement options for word "${word}".`);
            return false;
        } else {
            const selection = randInt(0,validPlacements.length-1);
            const p = validPlacements[selection];
            console.log(`Selected placement ${selection}:`,p);
            for (let i = 0; i < word.length; i++) {
                const r = p.sr + i*p.dr;
                const c = p.sc + i*p.dc;
                this.cells[r][c] = word[i];
            }
            return true;
        }
    }
    fillRemainderFrom (alphabet=ALPHABET_ENG) {
        alphabet = String(alphabet);
        if (alphabet.length < 1) {
            console.error(`Grid must be filled with a non-empty alphabet.`);
            return;
        }
        alphabet = [...new Set(alphabet)]; // enforce unique characters
        for (let r = 0; r < this.settings.dim; r++) {
            for (let c = 0; c < this.settings.dim; c++) {
                if (this.cells[r][c] === EMPTY_CHAR) {
                    this.cells[r][c] = alphabet[ randInt(0,alphabet.length-1) ];
                }
            }
        }
    }
    // DEBUG
    dbg_print () {
        let rowStrs = [];
        for (let row of this.cells) rowStrs.push(row.join(''));
        console.log(rowStrs.join('\n'));
    }
    dbg_fill () {
        this.cells = [];
        for (let r = 0; r < this.settings.dim; r++) {
            let row = [];
            for (let c = 0; c < this.settings.dim; c++) row.push(`[${r},${c}]`);
            this.cells.push(row);
        }
    }
    dbg_forcePlaceWord (word='',start=[0,0],dir=[1,0]) {
        for (let i = 0; i < word.length; i++) {
            const r = start[0] + i*dir[0];
            const c = start[1] + i*dir[1];
            if (r < 0 || r >= this.settings.dim || c < 0 || c >= this.settings.dim) {
                // console.log(`(${r},${c}) out of bounds`);
            } else {
                // console.log(`(${r},${c}) <- "${word[i]}"`);
                this.cells[r][c] = word[i];
            }
        }
    }
}

//// WORDSEARCH GRID UNIT TESTS ////

// // constructor, grid dimensions
// console.log(`UNIT TESTING WordsearchGrid constructor`);
// let dbg_gridNeg = new WordsearchGrid(-2); // warn, set dim to 1
// console.assert(dbg_gridNeg.settings.dim === 1);
// let dbg_gridZero = new WordsearchGrid(0); // warn, set dim to 1
// console.assert(dbg_gridZero.settings.dim === 1);
// let dbg_gridPos = new WordsearchGrid(2); // valid
// console.assert(dbg_gridPos.settings.dim === 2);
// let dbg_gridFloat = new WordsearchGrid(2.2); // apply parseInt() => truncate float
// console.assert(dbg_gridFloat.settings.dim === 2);
// let dbg_gridNonNum = new WordsearchGrid('test'); // fail
// console.log(dbg_gridNonNum);
// console.assert(!Array.isArray(dbg_gridNonNum.cells));
// console.log(`PASS WordsearchGrid constructor`);
// // cloning
// console.log(`UNIT TESTING WordsearchGrid.clone()`);
// let dbg_gridCloneBefore = new WordsearchGrid(6);
// dbg_gridCloneBefore.dbg_forcePlaceWord('smooth'.toUpperCase(), [0,0], DIR_RIGHT);
// dbg_gridCloneBefore.dbg_forcePlaceWord('hello'.toUpperCase(), [1,4], DIR_DOWN);
// dbg_gridCloneBefore.dbg_forcePlaceWord('world'.toUpperCase(), [5,5], DIR_LEFT);
// dbg_gridCloneBefore.dbg_print();
// let dbg_gridCloneAfter = dbg_gridCloneBefore.clone();
// dbg_gridCloneAfter.dbg_print();
// console.assert(dbg_gridCloneAfter.settings.dim === dbg_gridCloneBefore.settings.dim);
// for (let r = 0; r < dbg_gridCloneAfter.settings.dim; r++) {
//     for (let c = 0; c < dbg_gridCloneAfter.settings.dim; c++) {
//         console.assert(dbg_gridCloneAfter.cells[r][c] === dbg_gridCloneBefore.cells[r][c]);
//     }
// }
// console.log(`PASS WordsearchGrid.clone()`);

// // stringFrom
// console.log(`UNIT TESTING WordsearchGrid.stringFrom()`);
// let dbg_gridStringFrom = new WordsearchGrid(6);
// dbg_gridStringFrom.dbg_forcePlaceWord('smooth'.toUpperCase(), [0,0], DIR_RIGHT);
// dbg_gridStringFrom.dbg_forcePlaceWord('helped'.toUpperCase(), [0,5], DIR_DOWN);
// dbg_gridStringFrom.dbg_forcePlaceWord('drafts'.toUpperCase(), [5,5], DIR_LEFT);
// dbg_gridStringFrom.dbg_forcePlaceWord('smiths'.toUpperCase(), [5,0], DIR_UP);
// dbg_gridStringFrom.dbg_forcePlaceWord('sealed'.toUpperCase(), [0,0], DIR_RIGHT_DOWN);
// dbg_gridStringFrom.dbg_forcePlaceWord('drench'.toUpperCase(), [5,0], DIR_RIGHT_UP);
// dbg_gridStringFrom.dbg_print();
// console.assert(dbg_gridStringFrom.stringFrom(0,0, 0,5) === 'smooth'.toUpperCase()); // horizontal, from min coords
// console.assert(dbg_gridStringFrom.stringFrom(5,5, 0,5) === 'depleh'.toUpperCase()); // vertical, from max coords
// console.assert(dbg_gridStringFrom.stringFrom(0,0, 5,5) === 'sealed'.toUpperCase()); // diagonal, positive dr, positive dc
// console.assert(dbg_gridStringFrom.stringFrom(5,5, 0,0) === 'delaes'.toUpperCase()); // diagonal, negative dr, negative dc
// console.assert(dbg_gridStringFrom.stringFrom(0,0, 2,3) === ''); // not on straight or diagonal
// console.assert(dbg_gridStringFrom.stringFrom(5,5, 5,7) === 'd'.toUpperCase()); // out of bounds right
// console.assert(dbg_gridStringFrom.stringFrom(5,5, 7,5) === 'd'.toUpperCase()); // out of bounds down
// console.assert(dbg_gridStringFrom.stringFrom(0,0, 0,-2) === 's'.toUpperCase()); // out of bounds left
// console.assert(dbg_gridStringFrom.stringFrom(0,0, -2,0) === 's'.toUpperCase()); // out of bounds up
// console.log(`PASS WordsearchGrid.stringFrom()`);

// // word placement
// console.log(`UNIT TESTING WordsearchGrid.tryPlaceWord()`);
// let dbg_gridStringPlacement = new WordsearchGrid(6);
// dbg_gridStringPlacement.tryPlaceWord(''.toUpperCase(),DIRECTIONS_MED); // empty string fails
// dbg_gridStringPlacement.tryPlaceWord('a'.toUpperCase(),DIRECTIONS_MED); // 1-long string succeeds
// dbg_gridStringPlacement.tryPlaceWord('smooth'.toUpperCase(),DIRECTIONS_MED); // grid-sized string succeeds
// dbg_gridStringPlacement.tryPlaceWord('oversized'.toUpperCase(),DIRECTIONS_MED); // oversized string fails
// dbg_gridStringPlacement.tryPlaceWord(234,DIRECTIONS_MED); // typecasting allows non-strings
// dbg_gridStringPlacement.dbg_print();
// let dbg_gridArrayPlacement = new WordsearchGrid(6);
// dbg_gridArrayPlacement.dbg_forcePlaceWord(['ch','a','ch','a','t','o'], [0,0], DIR_RIGHT);
// dbg_gridArrayPlacement.dbg_forcePlaceWord('xxxxx', [5,5], DIR_UP); // block other straights
// dbg_gridArrayPlacement.tryPlaceWord(['ch','a','ch','a','t','e'],DIRECTIONS_HARD); // multichar letters, 2 valid placements
// console.assert(dbg_gridArrayPlacement.stringFrom(0,0, 0,2) === 'chach');
// dbg_gridArrayPlacement.dbg_print();
// let dbg_gridPlacementEasy = new WordsearchGrid(6);
// dbg_gridPlacementEasy.tryPlaceWord('smooth'.toUpperCase(),DIRECTIONS_EASY); // left-to-right + top-to-bottom => n+n possible placements of grid-length word on empty grid
// let dbg_gridPlacementMed = new WordsearchGrid(6);
// dbg_gridPlacementMed.tryPlaceWord('smooth'.toUpperCase(),DIRECTIONS_MED); // 2 straight + 2 diagonal => n+n+1+1 possible placements
// let dbg_gridPlacementHard = new WordsearchGrid(6);
// dbg_gridPlacementHard.tryPlaceWord('smooth'.toUpperCase(),DIRECTIONS_HARD); // 4 straight + 4 diagonal => 4*n + 4*1 possible placements
// let dbg_gridFull = new WordsearchGrid(6);
// dbg_gridFull.dbg_forcePlaceWord('smooth'.toUpperCase(), [0,0], DIR_RIGHT);
// dbg_gridFull.dbg_forcePlaceWord('smooth'.toUpperCase(), [1,0], DIR_RIGHT);
// dbg_gridFull.dbg_forcePlaceWord('smooth'.toUpperCase(), [2,0], DIR_RIGHT);
// dbg_gridFull.dbg_forcePlaceWord('smooth'.toUpperCase(), [3,0], DIR_RIGHT);
// dbg_gridFull.dbg_forcePlaceWord('smooth'.toUpperCase(), [4,0], DIR_RIGHT);
// dbg_gridFull.dbg_forcePlaceWord('smooth'.toUpperCase(), [5,0], DIR_RIGHT);
// dbg_gridFull.dbg_print();
// dbg_gridFull.tryPlaceWord('oooooo'.toUpperCase(),DIRECTIONS_HARD); // place word on full board if some full overlap is valid; 4 possible placements
// dbg_gridFull.tryPlaceWord('worlds'.toUpperCase(),DIRECTIONS_HARD); // reject word on full board if no overlap is valid
// console.log(`PASS WordsearchGrid.tryPlaceWord()`);

// // character fill
// console.log(`UNIT TESTING WordsearchGrid.fillRemainderFrom()`);
// let dbg_gridFillBefore = new WordsearchGrid(6);
// dbg_gridFillBefore.tryPlaceWord('smooth'.toUpperCase(),DIRECTIONS_MED);
// dbg_gridFillBefore.tryPlaceWord('hello'.toUpperCase(),DIRECTIONS_MED);
// dbg_gridFillBefore.tryPlaceWord('world'.toUpperCase(),DIRECTIONS_MED);
// dbg_gridFillBefore.dbg_print();
// let dbg_gridFillAfter = dbg_gridFillBefore.clone();
// dbg_gridFillAfter.fillRemainderFrom(ALPHABET_CHK);
// dbg_gridFillAfter.dbg_print();
// for (let r = 0; r < 6; r++) {
//     for (let c = 0; c < 6; c++) {
//         if (dbg_gridFillBefore.cells[r][c] === EMPTY_CHAR) {
//             console.assert(dbg_gridFillAfter.cells[r][c] !== EMPTY_CHAR); // empty chars are filled
//         } else {
//             console.assert(dbg_gridFillAfter.cells[r][c] === dbg_gridFillBefore.cells[r][c]); // existing chars are unchanged
//         }
//     }
// }
// console.log(`PASS WordsearchGrid.fillRemainderFrom()`);



//// WORDSEARCH GAME CONTROLLER ////

class WordsearchController {
    constructor () {
        // gamedata
        this.wordbank = []; // array of vocab words used in current puzzle
        this.wordIsFound = []; // coindexed to wordbank; true if word already found, else false
        this.failedWords = []; // DEPRECATED contains words that couldn't be randomly placed
        // gamestate
        this.settings = {
            gridsize : MIN_SIDELEN,
            minWordLen : 3,
            maxWordlen : 10,
            directions : DIRECTIONS_HARD
        };
        this.grid = new WordsearchGrid(this.settings.gridSize);
    }
    // gamestate queries
    numFound () {
        let n = 0;
        for (let i = 0; i < this.wordbank.length; i++) {
            if (this.wordIsFound[i]) n++;
        }
        return n;
    }
    allFound () {
        return this.numFound() === this.wordbank.length;
    }
    // gamestate interaction
    tryFindWord (r1,c1, r2,c2) {
        const s = this.grid.stringFrom(r1,c1, r2,c2);
        for (let i = 0; i < this.wordbank; i++) {
            if (s === this.wordbank[i]) {
                this.wordIsFound[i] = true;
                return true;
            }
        }
        return false;
    }
    generateFrom (wordbank=[],alphabet=ALPHABET_ENG) {
        // typecast wordbank (alphabet sterilized by WordsearchGrid.fillRemainderFrom())
        if (!Array.isArray(wordbank)) {
            console.error(`Wordbank must be array of strings or char arrays. Received ${typeof wordbank}.`);
            return;
        }
        wordbank = wordbank.map(word => {
            if (Array.isArray(word)) {
                return word.map(c => String(c)); // char array for multichar letters
            } else {
                return String(word); // standard string for monochar letters
            }
        });
        // reset puzzle
        // TODO: determine gridsize for new puzzle
        this.grid = new WordsearchGrid(this.settings.gridSize);
        this.failedWords = [];
        // place words, and track failed placements
        wordbank.sort((a,b) => b.length-a.length); // sort longest-to-shortest so randomly-placed short words don't block longer words
        for (let word of wordbank ?? []) {
            if (!this.grid.tryPlaceWord(word,this.settings.directions)) {
                this.failedWords.push(word);
            }
        }
        this.failedWords = [...Set(this.failedWords)]; // remove duplicate failed words
        console.log(`Failed to place ${this.failedWords.length} words:`,this.failedWords);
        // fill in remaining cells with random letters
        this.grid.fillRemainderFrom(alphabet);
        this.grid.dbg_print();
    }
}



///////////////////////////////////////////////



// // gamestate controller
// let controller = {
//     // constants and settings
//     MIN_SIDELEN : 11,
//     // MIN_SIDELEN : 10,
//     minWordlen : 3,
//     maxWordlen : 10,
//     directions : DIRECTIONS_HARD,

//     // word data
//     wordbank : [], // actual wordbank, set by newGame(targetWordlist); may be diff than target if unable to place all words
//     wordData : [], // gamestate data linked to words; coindexed with wordbank
//     failedWords : [], // empty unless algorithm can't place a word after 1000 attempts
//     numFound : () => {
//         let n = 0;
//         for (let word of controller.wordData)
//             if (word.found)
//                 n++;
//         return n;
//     },
//     allFound : () => controller.numFound() == controller.wordData.length,

//     // gamestate interaction
//     newGameSettings : {
//         vocab : 0, // id of vocab list within bank
//         type : '', // which bank of vocab lists to select from (ie "story","grammar",etc)
//         gridsize : 11, // sidelength of grid
//         difficulty : 1 // 0=easy, 1=medium, 2=hard
//     },
//     applyNewGameSettings : () => {
//         console.log(`getVocabById( ${controller.newGameSettings.vocab}, ${controller.newGameSettings.type}, ${controller.minWordlen}, ${controller.maxWordlen} )`);
//         let wordbank = getVocabById(
//             controller.newGameSettings.vocab, controller.newGameSettings.type,
//             controller.minWordlen, controller.maxWordlen
//         );
//         if (wordbank && wordbank.length > 0) {
//             controller.wordbank = wordbank;
//             document.getElementById('settings-info-vocab').innerHTML = (controller.newGameSettings.type == 'rand')
//                 ? Object.keys(vocabCurated['story'])[controller.newGameSettings.vocab]
//                 : Object.keys(vocabCurated[controller.newGameSettings.type])[controller.newGameSettings.vocab];
//         } else {
//             console.error(`ERR No vocab list of id ${controller.newGameSettings.vocab} exists in vocab bank "${controller.newGameSettings.type}".`);
//         }
//         // if (controller.newGameSettings.type === 'vocab') {
//         //     // controller.wordbank = storyVocabWordlists[Object.keys(storyVocabWordlists)[controller.newGameSettings.vocab]];
//         //     document.getElementById('settings-info-vocab').innerHTML = Object.keys(storyVocabWordlists)[controller.newGameSettings.vocab];
//         // } else if (controller.newGameSettings.type === 'rand') {
//         //     controller.wordbank = storyRandomWordlists[Object.keys(storyRandomWordlists)[controller.newGameSettings.vocab]];
//         //     document.getElementById('settings-info-vocab').innerHTML = Object.keys(storyRandomWordlists)[controller.newGameSettings.vocab];
//         // } else if (controller.newGameSettings.type === 'grammar') {
//         //     controller.wordbank = vocabWordlists[Object.keys(vocabWordlists)[controller.newGameSettings.vocab]];
//         //     document.getElementById('settings-info-vocab').innerHTML = Object.keys(vocabWordlists)[controller.newGameSettings.vocab];
//         // } else {
//         //     console.log(`vocab list ${controller.newGameSettings.vocab}`);
//         // }
//         controller.maxWordlen = controller.newGameSettings.gridsize - 1;
//         document.getElementById('settings-info-grid').innerHTML = `${controller.newGameSettings.gridsize} x ${controller.newGameSettings.gridsize}`;
//         CSSVars.set('--wordsearch-grid-size', controller.newGameSettings.gridsize);
//         controller.directions = [DIRECTIONS_EASY, DIRECTIONS_MED, DIRECTIONS_HARD][controller.newGameSettings.difficulty];
//         document.getElementById('settings-info-difficulty').innerHTML = `${['Easy','Medium','Hard'][controller.newGameSettings.difficulty]} (${DIRECTION_DESCRIPTIONS[controller.newGameSettings.difficulty]})`;
//     },
//     newGame : () => {
//         // clear any in-progress user inputs
//         moveEnd();
//         // clear previous game's caterpillars
//         for (let word of controller.wordData) {
//             if (wordsearchContainer.contains(word.caterpillar)) {
//                 wordsearchContainer.removeChild(word.caterpillar);
//             }
//         }
//         // reset word data
//         controller.wordData = [];
//         for (let i = 0; i < controller.wordbank.length; i++) {
//             controller.wordData.push({
//                 found : false,
//                 caterpillar : document.createElement('div')
//             });
//             controller.wordData[i].caterpillar.classList.add('caterpillar');
//         }
//         // gen new wordsearch
//         getWordsearch(controller.newGameSettings.gridsize, controller.wordbank);
//         // initial render
//         renderWordsearch(controller.grid);
//         // update difficulty
//         settingsDifficultyLabel.innerHTML = `${['Easy','Medium','Hard'][controller.newGameSettings.difficulty]}`;
//     },

//     // gamestate
//     grid : [], // current game board
//     stringFrom : (r1,c1,r2,c2) => {
//         const dr = Math.abs(r2-r1);
//         const dc = Math.abs(c2-c1);
//         let s = '';
//         if (dr == 0) { // vertical
//             if (c2 > c1) {
//                 for (let c = c1; c <= c2; c++) s = s + controller.grid[r1][c]; // left-to-right
//             } else {
//                 for (let c = c1; c >= c2; c--) s = s + controller.grid[r1][c]; // right-to-left
//             }
//         } else if (dc == 0) { // horizontal
//             if (r2 > r1) {
//                 for (let r = r1; r <= r2; r++) s = s + controller.grid[r][c1]; // top-to-bottom
//             } else {
//                 for (let r = r1; r >= r2; r--) s = s + controller.grid[r][c1]; // bottom-to-top
//             }
//         } else if (dr == dc) { // diagonal
//             if (r2 > r1) {
//                 if (c2 > c1) {
//                     for (let delta = 0; delta <= dr; delta++) s = s + controller.grid[r1+delta][c1+delta]; // top-left to bot-right
//                 } else {
//                     for (let delta = 0; delta <= dr; delta++) s = s + controller.grid[r1+delta][c1-delta]; // top-right to bot-left
//                 }
//             } else {
//                 if (c2 > c1) {
//                     for (let delta = 0; delta <= dr; delta++) s = s + controller.grid[r1-delta][c1+delta]; // bot-left to top-right
//                 } else {
//                     for (let delta = 0; delta <= dr; delta++) s = s + controller.grid[r1-delta][c1-delta]; // bot-right to top-left
//                 }
//             }
//         } else {
//             console.log(`FAIL Coords do not give valid string.`);
//             // return undefined;
//         }
//         // console.log(s);
//         return s;
//     }
// };
