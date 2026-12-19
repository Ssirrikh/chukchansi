
//// wordsearch.js ////

// Writing-system-agnostic wordsearch puzzle game controller.

// To accomodate as many writing systems as possible, grid cells can contain
// one or more of any character. Front-end apps must standardize capitalization
// of words and alphabet to meet the needs of their target language.

// Website (C) 2026 Narayana "Kat" Adisasmito-Smith
// Text and images from this site may not be used as training data for AI.



//// HELPERS ////

// randomness
const randInt = (min,max) => Math.floor(Math.random() * (max-min+1)) + min;
// word operations (support letter arrays for multichar letters)
const copyAndSortLongShort = a => {
    if (!Array.isArray(a)) { console.error(`Expected array to deep copy and sort. Received ${typeof a}.`); return; }
    return a
        .map(word => (Array.isArray(word)) ? word.map(c => c) : word) // deep copy
        .sort((a,b) => b.length-a.length); // longest-to-shortest so short words don't block longer words
};
const wordEquality = (w1='',w2='',strict) => { // strict mode rejects string vs letter array with same linear characters
    // check strict mode, reduce letter arrays to strings if not
    if (!strict && Array.isArray(w1)) w1 = w1.join('');
    if (!strict && Array.isArray(w2)) w2 = w2.join('');
    // compare letter arrays
    if (Array.isArray(w1)) {
        if (!Array.isArray(w2)) return false;
        if (w1.length !== w2.length) return false;
        for (let i = 0; i < w1.length; i++) {
            if (w1[i] !== w2[i]) return false;
        }
        return true;
    // compare strings (or reduced letter arrays in non-strict mode)
    } else if (typeof w1 === 'string') {
        if (typeof w2 !== 'string') return false;
        if (w1 !== w2) return false;
        return true;
    // reject other data types
    } else {
        console.error(`Expected strings or arrays of strings. Recieved ${typeof w1}, ${typeof w2}.`);
        return false; // not string or letter array => invalid
    }
};



//// WORDSEARCH DATA ////

// word operations
const MODE_STRICT = true;
const MODE_NON_STRICT = false;

// alphabets
const ALPHABET_ENG = `ABCDEFGHIJKLMNOPQRSTUVWXYZ`;
// const ALPHABET_CHK = `ABCDEFGHIJKLMNOPSTUVWXY'ʔ`; // chukchansi adds glottals ['ʔ], and doesn't have [qrz]
const DEFAULT_EMPTY_CHAR = '.';
let EMPTY_CHAR = DEFAULT_EMPTY_CHAR; // indicates empty grid cell; must not be letter of target lang's alphabet

// directions encoded as [dr,dr] req'd to get to next cell
const DIR_U = Object.freeze([-1,0]); // bottom-to-top
const DIR_D = Object.freeze([1,0]); // top-to-bottom
const DIR_L = Object.freeze([0,-1]); // right-to-left
const DIR_R = Object.freeze([0,1]); // left-to-right
const DIR_LU = Object.freeze([-1,-1]); // bottom-right to top-left
const DIR_LD = Object.freeze([1,-1]); // top-right to bottom-left
const DIR_RU = Object.freeze([-1,1]); // bottom-left to top-right
const DIR_RD = Object.freeze([1,1]); // top-left to bottom-right
// difficulty decides which directions can be used
const DIRECTIONS_EASY = Object.freeze([
    DIR_R, DIR_D, // left-to-right or top-to-bottom
]);
const DIRECTIONS_MED = Object.freeze([
    DIR_R, DIR_D, // left-to-right or top-to-bottom
    DIR_LD, DIR_RD, // top-to-bottom diagonals
]);
const DIRECTIONS_HARD = Object.freeze([
    DIR_L, DIR_R, DIR_U, DIR_D, // any straight
    DIR_LU, DIR_RU, DIR_LD, DIR_RD, // any diagonal
]);
const DIRECTION_DESCRIPTIONS = [
    'left-to-right or top-to-bottom',
    'allows diagonal words',
    'words go any direction'
];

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
        // if selection on straight or diagonal, trace along it
        if (dr === 0 || dc === 0 || dr === dc) {
            let s = [];
            for (let i = 0; i <= Math.max(dr,dc); i++) {
                const r = r1 + i*sr;
                const c = c1 + i*sc;
                if (r < 0 || r >= this.settings.dim || c < 0 || c >= this.settings.dim) {
                    // console.log(`(${r},${c}) out of bounds`);
                    continue;
                } else {
                    // console.log(`(${r},${c}) -> "${this.cells[r][c]}"`);
                    s.push(this.cells[r][c]);
                }
            }
            return (s.some(c => c.length>1)) ? s : s.join(''); // return as letter array if multichar letter detected, else as string
        }
        // if not straight or diagonal, fail
        return '';
    }
    // placement
    tryPlaceWord (word='',validDirections=DIRECTIONS_HARD) { // accepts "chat" if all letters are monochar, or ["ch", "a", "t"] for multichar letters
        // validate input
        word = (Array.isArray(word)) ? word.map(c => String(c)) : String(word);
        if (word.length < 1) {
            console.warn(`Empty string is not a placeable word.`);
            return { success:false };
        }
        if (word.length > this.settings.dim) {
            console.warn(`Word "${word}" of length ${word.length} cannot be placed onto grid of size ${this.settings.dim}.`);
            return { success:false };
        }
        const t0_placeWord = performance.now();
        console.log(`ATTEMPTING TO PLACE "${word}"`);
        // create array of valid placements
        const maxPlacementCoord = this.settings.dim - word.length; // word of length n in row of size m (where n < m) => m-n valid start locations
        let validPlacements = [
            // {sr:0,sc:0, dr:1,dc:1} // start coord [sr,sc] + dir [dr,dc]
            // can store specific puzzle as ordered list of [word, sr,sc, dr,dc]
        ];
        for (let sr = 0; sr < this.settings.dim; sr++) { // word's starting row (sr)
            for (let sc = 0; sc < this.settings.dim; sc++) { // word's starting column (sc)
                for (let [dr,dc] of validDirections) { // direction specified as [delta r, delta c]
                    // exclude if word would go out of bounds
                    // if (dr < 0 && sr < word.length-1) {
                    //     console.log(`From (${sr},${sc}) in dir [${dr},${dc}] out-of-bounds left.`);
                    //     continue;}
                    // else if (dr > 0 && sr > maxPlacementCoord) {
                    //     console.log(`From (${sr},${sc}) in dir [${dr},${dc}] out-of-bounds right.`);
                    //     continue;}
                    // if (dc < 0 && sc < word.length-1) {
                    //     console.log(`From (${sr},${sc}) in dir [${dr},${dc}] out-of-bounds up.`);
                    //     continue;}
                    // else if (dc > 0 && sc > maxPlacementCoord) {
                    //     console.log(`From (${sr},${sc}) in dir [${dr},${dc}] out-of-bounds down.`);
                    //     continue;}
                    if (dr < 0 && sr < word.length-1) continue;
                    else if (dr > 0 && sr > maxPlacementCoord) continue;
                    if (dc < 0 && sc < word.length-1) continue;
                    else if (dc > 0 && sc > maxPlacementCoord) continue;
                    // exclude if word blocked by existing letter
                    let blocked = false;
                    for (let i = 0; i < word.length; i++) {
                        const lr = sr + i*dr;
                        const lc = sc + i*dc;
                        if (this.cells[lr][lc] !== EMPTY_CHAR && this.cells[lr][lc] !== word[i]) {
                            // console.log(`From (${sr},${sc}) in dir [${dr},${dc}] blocked by letter [${this.cells[lr][lc]}] at (${lr},${lc})`);
                            blocked = true;
                            break;
                        }
                    }
                    if (blocked) continue;
                    // else, mark placement as valid
                    // console.log(`VALID From (${sr},${sc}) in dir [${dr},${dc}]`);
                    validPlacements.push({ sr:sr, sc:sc, dr:dr, dc:dc });
                }
            }
        }
        // pick a random placement if one exists
        console.log(`Found ${validPlacements.length} valid placements for "${word}" in ${Math.round(performance.now()-t0_placeWord)} ms.`);
        if (validPlacements.length < 1) {
            console.warn(`No valid placement options for word "${word}".`);
            return { success:false };
        } else {
            const selection = randInt(0,validPlacements.length-1);
            const p = validPlacements[selection];
            console.log(`Selected placement ${selection}:`,p);
            for (let i = 0; i < word.length; i++) {
                const r = p.sr + i*p.dr;
                const c = p.sc + i*p.dc;
                this.cells[r][c] = word[i];
            }
            return { success:true, word:word, sr:p.sr, sc:p.sc, dr:p.dr, dc:p.dc };
        }
    }
    fillRemainderFrom (alphabet=ALPHABET_ENG) {
        // validate input
        alphabet = (Array.isArray(alphabet)) ? alphabet.map(c => String(c)) : String(alphabet);
        if (alphabet.length < 1) {
            console.error(`Grid must be filled with non-empty alphabet. Alphabet was [${alphabet}]`);
            return false;
        }
        for (let c of alphabet) {
            if (c === EMPTY_CHAR) {
                console.error(`Alphabet cannot contain EMPTY_CHAR [${EMPTY_CHAR}], set EMPTY_CHAR to a character not in your alphabet.`);
                return false;
            }
        }
        alphabet = [...new Set(alphabet)]; // enforce unique characters
        // fill
        for (let r = 0; r < this.settings.dim; r++) {
            for (let c = 0; c < this.settings.dim; c++) {
                if (this.cells[r][c] === EMPTY_CHAR) {
                    this.cells[r][c] = alphabet[ randInt(0,alphabet.length-1) ];
                }
            }
        }
        return true;
    }
    // DEBUG
    print () {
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
// dbg_gridCloneBefore.dbg_forcePlaceWord('smooth'.toUpperCase(), [0,0], DIR_R);
// dbg_gridCloneBefore.dbg_forcePlaceWord('hello'.toUpperCase(), [1,4], DIR_D);
// dbg_gridCloneBefore.dbg_forcePlaceWord('world'.toUpperCase(), [5,5], DIR_L);
// dbg_gridCloneBefore.print();
// let dbg_gridCloneAfter = dbg_gridCloneBefore.clone();
// dbg_gridCloneAfter.print();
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
// dbg_gridStringFrom.dbg_forcePlaceWord('smooth'.toUpperCase(), [0,0], DIR_R);
// dbg_gridStringFrom.dbg_forcePlaceWord('helped'.toUpperCase(), [0,5], DIR_D);
// dbg_gridStringFrom.dbg_forcePlaceWord('drafts'.toUpperCase(), [5,5], DIR_L);
// dbg_gridStringFrom.dbg_forcePlaceWord('smiths'.toUpperCase(), [5,0], DIR_U);
// dbg_gridStringFrom.dbg_forcePlaceWord('sealed'.toUpperCase(), [0,0], DIR_RD);
// dbg_gridStringFrom.dbg_forcePlaceWord('drench'.toUpperCase(), [5,0], DIR_RU);
// dbg_gridStringFrom.print();
// console.assert(dbg_gridStringFrom.stringFrom(0,0, 0,5) === 'smooth'.toUpperCase()); // horizontal, from min coords
// console.assert(dbg_gridStringFrom.stringFrom(5,5, 0,5) === 'depleh'.toUpperCase()); // vertical, from max coords
// console.assert(dbg_gridStringFrom.stringFrom(0,0, 5,5) === 'sealed'.toUpperCase()); // diagonal, positive dr, positive dc
// console.assert(dbg_gridStringFrom.stringFrom(5,5, 0,0) === 'delaes'.toUpperCase()); // diagonal, negative dr, negative dc
// console.assert(dbg_gridStringFrom.stringFrom(0,0, 2,3) === ''); // not on straight or diagonal
// console.assert(dbg_gridStringFrom.stringFrom(5,5, 5,7) === 'd'.toUpperCase()); // out of bounds right
// console.assert(dbg_gridStringFrom.stringFrom(5,5, 7,5) === 'd'.toUpperCase()); // out of bounds down
// console.assert(dbg_gridStringFrom.stringFrom(0,0, 0,-2) === 's'.toUpperCase()); // out of bounds left
// console.assert(dbg_gridStringFrom.stringFrom(0,0, -2,0) === 's'.toUpperCase()); // out of bounds up
// let dbg_gridStringMultichar = new WordsearchGrid(6);
// dbg_gridStringMultichar.dbg_forcePlaceWord(['ch','a','ch'], [0,0], DIR_R);
// dbg_gridStringMultichar.dbg_forcePlaceWord('cac', [5,0], DIR_R);
// dbg_gridStringMultichar.print();
// const dbg_stringMultichar = dbg_gridStringMultichar.stringFrom(0,0, 0,2);
// const dbg_stringMonochar = dbg_gridStringMultichar.stringFrom(5,0, 5,2);
// console.assert(Array.isArray(dbg_stringMultichar));
// console.assert(dbg_stringMultichar[0] === 'ch' && dbg_stringMultichar[1] === 'a' && dbg_stringMultichar[2] === 'ch');
// console.assert(typeof dbg_stringMonochar === 'string');
// console.assert(dbg_stringMonochar === 'cac');
// console.log(`PASS WordsearchGrid.stringFrom()`);

// // word placement
// console.log(`UNIT TESTING WordsearchGrid.tryPlaceWord()`);
// let dbg_gridStringPlacement = new WordsearchGrid(6);
// dbg_gridStringPlacement.tryPlaceWord(''.toUpperCase(),DIRECTIONS_MED); // empty string fails
// dbg_gridStringPlacement.tryPlaceWord('a'.toUpperCase(),DIRECTIONS_MED); // 1-long string succeeds
// dbg_gridStringPlacement.tryPlaceWord('smooth'.toUpperCase(),DIRECTIONS_MED); // grid-sized string succeeds
// dbg_gridStringPlacement.tryPlaceWord('oversized'.toUpperCase(),DIRECTIONS_MED); // oversized string fails
// dbg_gridStringPlacement.tryPlaceWord(234,DIRECTIONS_MED); // typecasting allows non-strings
// dbg_gridStringPlacement.print();
// let dbg_gridArrayPlacement = new WordsearchGrid(6);
// dbg_gridArrayPlacement.dbg_forcePlaceWord(['ch','a','ch','a','t','o'], [0,0], DIR_R);
// dbg_gridArrayPlacement.dbg_forcePlaceWord('xxxxx', [5,5], DIR_U); // block other straights
// dbg_gridArrayPlacement.tryPlaceWord(['ch','a','ch','a','t','e'],DIRECTIONS_HARD); // multichar letters, 2 valid placements
// console.assert(dbg_gridArrayPlacement.stringFrom(0,0, 0,2) === 'chach');
// dbg_gridArrayPlacement.print();
// let dbg_gridPlacementEasy = new WordsearchGrid(6);
// dbg_gridPlacementEasy.tryPlaceWord('smooth'.toUpperCase(),DIRECTIONS_EASY); // left-to-right + top-to-bottom => n+n possible placements of grid-length word on empty grid
// let dbg_gridPlacementMed = new WordsearchGrid(6);
// dbg_gridPlacementMed.tryPlaceWord('smooth'.toUpperCase(),DIRECTIONS_MED); // 2 straight + 2 diagonal => n+n+1+1 possible placements
// let dbg_gridPlacementHard = new WordsearchGrid(6);
// dbg_gridPlacementHard.tryPlaceWord('smooth'.toUpperCase(),DIRECTIONS_HARD); // 4 straight + 4 diagonal => 4*n + 4*1 possible placements
// let dbg_gridFull = new WordsearchGrid(6);
// dbg_gridFull.dbg_forcePlaceWord('smooth'.toUpperCase(), [0,0], DIR_R);
// dbg_gridFull.dbg_forcePlaceWord('smooth'.toUpperCase(), [1,0], DIR_R);
// dbg_gridFull.dbg_forcePlaceWord('smooth'.toUpperCase(), [2,0], DIR_R);
// dbg_gridFull.dbg_forcePlaceWord('smooth'.toUpperCase(), [3,0], DIR_R);
// dbg_gridFull.dbg_forcePlaceWord('smooth'.toUpperCase(), [4,0], DIR_R);
// dbg_gridFull.dbg_forcePlaceWord('smooth'.toUpperCase(), [5,0], DIR_R);
// dbg_gridFull.print();
// dbg_gridFull.tryPlaceWord('oooooo'.toUpperCase(),DIRECTIONS_HARD); // place word on full board if some full overlap is valid; 4 possible placements
// dbg_gridFull.tryPlaceWord('worlds'.toUpperCase(),DIRECTIONS_HARD); // reject word on full board if no overlap is valid
// console.log(`PASS WordsearchGrid.tryPlaceWord()`);

// // character fill
// console.log(`UNIT TESTING WordsearchGrid.fillRemainderFrom()`);
// let dbg_gridFillBefore = new WordsearchGrid(6);
// dbg_gridFillBefore.tryPlaceWord('smooth'.toUpperCase(),DIRECTIONS_MED);
// dbg_gridFillBefore.tryPlaceWord('hello'.toUpperCase(),DIRECTIONS_MED);
// dbg_gridFillBefore.tryPlaceWord('world'.toUpperCase(),DIRECTIONS_MED);
// dbg_gridFillBefore.print();
// let dbg_gridFillAfter = dbg_gridFillBefore.clone();
// console.assert( dbg_gridFillAfter.fillRemainderFrom(ALPHABET_CHK) ); // accept string alphabet
// dbg_gridFillAfter.print();
// for (let r = 0; r < 6; r++) {
//     for (let c = 0; c < 6; c++) {
//         if (dbg_gridFillBefore.cells[r][c] === EMPTY_CHAR) {
//             console.assert(dbg_gridFillAfter.cells[r][c] !== EMPTY_CHAR); // empty chars are filled
//         } else {
//             console.assert(dbg_gridFillAfter.cells[r][c] === dbg_gridFillBefore.cells[r][c]); // existing chars are unchanged
//         }
//     }
// }
// let dbg_gridFillLetterArray = new WordsearchGrid(6);
// dbg_gridFillLetterArray.tryPlaceWord('smooth'.toUpperCase(),DIRECTIONS_MED);
// dbg_gridFillLetterArray.tryPlaceWord('hello'.toUpperCase(),DIRECTIONS_MED);
// dbg_gridFillLetterArray.tryPlaceWord('world'.toUpperCase(),DIRECTIONS_MED);
// dbg_gridFillLetterArray.print();
// console.assert( !dbg_gridFillLetterArray.fillRemainderFrom('') ); // reject empty alphabet
// console.assert( !dbg_gridFillLetterArray.fillRemainderFrom(['a','b','c',EMPTY_CHAR]) ); // reject alphabet containing empty char
// console.assert( dbg_gridFillLetterArray.fillRemainderFrom(['ch','d','e','f']) ); // accept letter array alphabet
// console.log(`PASS WordsearchGrid.fillRemainderFrom()`);



//// WORDSEARCH GAME CONTROLLER ////

class WordsearchController {
    constructor () {
        // gamedata
        this.wordbank = []; // array of vocab words used in current puzzle
        this.wordIsFound = []; // bools coindexed to wordbank
        this.placements = []; // ordered record of words succesfully placed on grid {word:'', sr:0,sc:0, dr:0,sr:0}
        this.failedWords = []; // DEPRECATED contains words that couldn't be randomly placed
        // gamestate
        this.grid = null; // new WordsearchGrid(dim);
    }
    get dim () {
        return this.grid.settings.dim || 0;
    }
    print () { if (this.grid?.print) this.grid.print(); }
    // gamestate queries
    get numFound () {
        let n = 0;
        for (let i = 0; i < this.wordbank.length; i++) {
            if (this.wordIsFound[i]) n++;
        }
        return n;
    }
    get allFound () {
        return this.numFound === this.wordbank.length;
    }
    // gamestate interaction
    tryFindWord (r1,c1, r2,c2) {
        const s = this.grid.stringFrom(r1,c1, r2,c2);
        let foundMatch = false; // check every word for match => all duplicates found by first query
        for (let i = 0; i < this.wordbank.length; i++) {
            if (wordEquality(s,this.wordbank[i])) {
                this.wordIsFound[i] = true;
                foundMatch = true;
            }
        }
        return foundMatch; // true iff one or more matches found
    }
    newPuzzle (dim=11,wordbankRaw=[],alphabet=ALPHABET_ENG,dirs=DIRECTIONS_HARD) {
        // typecast wordbank (alphabet sterilized by WordsearchGrid.fillRemainderFrom())
        if (!Array.isArray(wordbankRaw)) {
            console.error(`Wordbank must be array of strings or letter arrays. Received ${typeof wordbankRaw}.`);
            return false;
        }
        const wordbank = wordbankRaw.map(word => (Array.isArray(word))
            ? word.map(c => String(c)) // letter array for multichar letters
            : String(word) // standard string for monochar letters
        );
        const wordbankSorted = copyAndSortLongShort(wordbank); // deep copy, then sort longest-to-shortest so short words don't block long words
        console.log(wordbankSorted);
        // reset puzzle
        this.wordbank = [];
        this.wordIsFound = [];
        this.placements = [];
        this.failedWords = []; // DEPRECATED
        this.grid = new WordsearchGrid(dim);
        // place words, and track failed placements
            // TODO: add backtracking to guarantee puzzle generation
        for (let word of wordbankSorted || []) {
            const res = this.grid.tryPlaceWord(word,dirs);
            if (res.success) {
                this.wordbank.push(word);
                this.wordIsFound.push(false);
                this.placements.push({ word:word, sr:res.sr,sc:res.sc, dr:res.dr,dc:res.dc });
            } else {
                this.failedWords.push(word);
            }
        }
        console.log(`Failed to place ${this.failedWords.length} words:`,this.failedWords);
        // fill in remaining cells with random letters
        this.grid.fillRemainderFrom(alphabet);
        return this.failedWords.length === 0;
    }
}



//// WORDSEARCH GAME CONTROLLER UNIT TESTS ////

// // sorting
// console.log(`UNIT TESTING sort-by-length`);
// const dbg_wordbank = ['hello','world','hi',['ch','a','ch'],'bye',['w','o','r','l','d','s']]; // sorted by length = [['w','o','r','l','d','s'],'hello','world',['ch','a','ch'],'bye','hi'];
// const dbg_wordbankSorted = copyAndSortLongShort(dbg_wordbank);
// console.log(dbg_wordbank);
// console.log(dbg_wordbankSorted);
// for (let i = 1; i < dbg_wordbankSorted.length; i++) {
//     console.assert(dbg_wordbankSorted[i-1].length >= dbg_wordbankSorted[i].length);
// }
// console.log(`PASS sort-by-length`);
// // word comparison
// console.log(`UNIT TESTING word comparison (string and letter array)`);
// console.assert( wordEquality(['ch','a','ch'],['ch','a','ch'], false) ); // pass letter array vs letter array, non-strict
// console.assert( wordEquality(['ch','a','ch'],['ch','a','ch'], true) ); // pass letter array vs letter array, strict
// console.assert( wordEquality('chach','chach', false) ); // pass string vs string, non-strict
// console.assert( wordEquality('chach','chach', true) ); // pass string vs string, strict
// console.assert( wordEquality(['ch','a','ch'],'chach', false) ); // pass letter array vs string, non-strict
// console.assert( !wordEquality(['ch','a','ch'],'chach', true) ); // fail letter array vs string, strict
// console.assert( wordEquality('chach',['ch','a','ch'], false) ); // pass string vs letter array, non-strict
// console.assert( !wordEquality('chach',['ch','a','ch'], true) ); // fail string vs letter array, strict
// console.log(`PASS word comparison (string and letter array)`);

// // puzzle generation and properties
// console.log(`UNIT TESTING puzzle gen and properties`);
// let dbg_wordsearchGen = new WordsearchController();
// console.assert( dbg_wordsearchGen.newPuzzle(6,dbg_wordbankSorted,ALPHABET_CHK,DIRECTIONS_HARD) );
// dbg_wordsearchGen.print();
// console.assert(dbg_wordsearchGen.dim === 6); // grid's dim property carries through
// for (let i = 0; i < Math.max(dbg_wordbankSorted.length,dbg_wordsearchGen.wordbank.length); i++) {
//     console.assert( wordEquality(dbg_wordbankSorted[i],dbg_wordsearchGen.wordbank[i]) ); // all words inserted in sorted order
// }
// for (let i = 0; i < Math.max(dbg_wordsearchGen.placements.length,dbg_wordsearchGen.wordbank.length); i++) {
//     console.assert( wordEquality(dbg_wordsearchGen.placements[i].word,dbg_wordsearchGen.wordbank[i]) ); // all words placed successfully
//     const r1 = dbg_wordsearchGen.placements[i].sr;
//     const c1 = dbg_wordsearchGen.placements[i].sc;
//     const r2 = dbg_wordsearchGen.placements[i].sr + (dbg_wordsearchGen.placements[i].word.length-1)*dbg_wordsearchGen.placements[i].dr;
//     const c2 = dbg_wordsearchGen.placements[i].sc + (dbg_wordsearchGen.placements[i].word.length-1)*dbg_wordsearchGen.placements[i].dc;
//     console.log(`expected "${dbg_wordsearchGen.wordbank[i]}", actual "${dbg_wordsearchGen.grid.stringFrom(r1,c1, r2,c2)}"`);
//     console.assert( wordEquality(dbg_wordsearchGen.grid.stringFrom(r1,c1, r2,c2), dbg_wordsearchGen.placements[i].word) ); // recorded placements are accurate
// }
// console.log(`PASS puzzle gen and properties`);

// // finding words
// console.log(`UNIT TESTING word finding`);
// const dbg_wordbankFind = ['hello', ['w','o','r','l','d'], ['ch','a','ch'], 'world'];
// let dbg_wordsearchFind = new WordsearchController();
// dbg_wordsearchFind.grid = new WordsearchGrid(6);
// for (let i = 0; i < dbg_wordbankFind.length; i++) {
//     dbg_wordsearchFind.wordbank.push(dbg_wordbankFind[i]);
//     dbg_wordsearchFind.wordIsFound.push(false);
//     dbg_wordsearchFind.placements.push({ word:dbg_wordbankFind[i], sr:i,sc:0, dr:DIR_R[0],dc:DIR_R[1] });
//     dbg_wordsearchFind.grid.dbg_forcePlaceWord(dbg_wordbankFind[i],[i,0], DIR_R);
// }
// console.assert( dbg_wordsearchFind.tryFindWord(0,0, 0,4) ); // find string
// console.assert(dbg_wordsearchFind.wordIsFound[0]); // string marked as found 
// console.assert( dbg_wordsearchFind.tryFindWord(1,0, 1,4) ); // find monochar letter array
// console.assert(dbg_wordsearchFind.wordIsFound[1]); // monochar letter array marked as found
// console.assert(dbg_wordsearchFind.wordIsFound[3]); // duplicate words found and marked as found
// console.assert( dbg_wordsearchFind.tryFindWord(2,0, 2,2) ); // find multichar letter array
// console.assert(dbg_wordsearchFind.wordIsFound[2]); // multichar letter array marked as found
// console.log(`PASS word finding`);

// // failed placement
// console.log(`UNIT TESTING gracefully fail impossible placements`);
// const dbg_wordbankFail = ['hello','world','chach','heads','smith','north']; // n+1 words of length n
// let dbg_wordsearchFail = new WordsearchController();
// console.assert( !dbg_wordsearchFail.newPuzzle(5,{},ALPHABET_ENG,DIRECTIONS_EASY) ); // hard-fail non-array wordbank
// console.assert( !dbg_wordsearchFail.newPuzzle(5,dbg_wordbankFail,ALPHABET_ENG,DIRECTIONS_EASY) ); // report unable to place all words
// console.assert(dbg_wordsearchFail.failedWords.length === 1); // only fail once board full
// console.assert( wordEquality(dbg_wordsearchFail.failedWords[0], dbg_wordbankFail[dbg_wordbankFail.length-1]) ); // correctly record failed word(s)
// console.log(`PASS gracefully fail impossible placements`);

// // gamestate (number found)
// console.log(`UNIT TESTING WordsearchController gamestate queries`);
// const dbg_wordbankGamestate = ['hello','world','chach','heads','smith']; // n words of length n, no duplicates
// let dbg_wordsearchGamestate = new WordsearchController();
// console.assert( dbg_wordsearchGamestate.newPuzzle(5,dbg_wordbankGamestate,ALPHABET_ENG,DIRECTIONS_EASY) ); // fill board
// for (let i = 0; i < dbg_wordsearchGamestate.placements.length; i++) {
//     console.assert(dbg_wordsearchGamestate.numFound === i);
//     console.assert(!dbg_wordsearchGamestate.allFound);
//     const r1 = dbg_wordsearchGamestate.placements[i].sr;
//     const c1 = dbg_wordsearchGamestate.placements[i].sc;
//     const r2 = dbg_wordsearchGamestate.placements[i].sr + (dbg_wordsearchGamestate.placements[i].word.length-1)*dbg_wordsearchGamestate.placements[i].dr;
//     const c2 = dbg_wordsearchGamestate.placements[i].sc + (dbg_wordsearchGamestate.placements[i].word.length-1)*dbg_wordsearchGamestate.placements[i].dc;
//     console.assert( dbg_wordsearchGamestate.tryFindWord(r1,c1, r2,c2) );
// }
// console.assert(dbg_wordsearchGamestate.numFound === dbg_wordbankGamestate.length);
// console.assert(dbg_wordsearchGamestate.allFound);
// const dbg_wordbankDupe = ['hello','world','hello'];
// const dbg_wordsearchDupe = new WordsearchController();
// dbg_wordsearchDupe.grid = new WordsearchGrid(5);
// for (let i = 0; i < dbg_wordbankDupe.length; i++) {
//     dbg_wordsearchDupe.wordbank.push(dbg_wordbankDupe[i]);
//     dbg_wordsearchDupe.wordIsFound.push(false);
//     dbg_wordsearchDupe.placements.push({ word:dbg_wordbankDupe[i], sr:i,sc:0, dr:DIR_R[0],dc:DIR_R[1] });
//     dbg_wordsearchDupe.grid.dbg_forcePlaceWord(dbg_wordbankDupe[i],[i,0], DIR_R);
// }
// console.assert(dbg_wordsearchDupe.numFound === 0);
// console.assert( dbg_wordsearchDupe.tryFindWord(0,0, 0,4) ); // single attempt at finding word
// console.assert(dbg_wordsearchDupe.numFound === 2); // both duplicates marked as found
// console.log(`PASS WordsearchController gamestate queries`);



///////////////////////////////////////
    
export default {
    // constants
    MODE_STRICT, MODE_NON_STRICT,
    ALPHABET_ENG,
    // empty char
    DEFAULT_EMPTY_CHAR,
    get EMPTY_CHAR () { return EMPTY_CHAR; },
    set EMPTY_CHAR (c) { EMPTY_CHAR = String(c); },
    // directions
    DIRECTIONS_EASY, DIRECTIONS_MED, DIRECTIONS_HARD,
    DIRECTION_DESCRIPTIONS,
    // classes
    WordsearchController
}