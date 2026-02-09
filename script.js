/* ========================================
   经典数独 - Game Logic
   ======================================== */
(function () {
    'use strict';

    // ---- Config ----
    const DIFFICULTY_MAP = {
        easy:   { label: '简单', clues: 38 },
        medium: { label: '中等', clues: 30 },
        hard:   { label: '困难', clues: 25 },
        expert: { label: '专家', clues: 20 }
    };
    const MAX_ERRORS = 3;
    const SCORE_CORRECT = 10;
    const SCORE_HINT = -5;

    // ---- State ----
    let solution = [];       // 9x9 solution
    let puzzle = [];         // 9x9 current board (0 = empty)
    let given = [];          // 9x9 boolean (true = pre-filled)
    let notes = [];          // 9x9 array of Set
    let history = [];        // undo stack
    let selectedRow = -1;
    let selectedCol = -1;
    let errors = 0;
    let score = 0;
    let hints = 1;
    let notesMode = false;
    let difficulty = 'easy';
    let timerSeconds = 0;
    let timerInterval = null;
    let paused = false;
    let gameActive = false;
    let puzzleId = 0;

    // ---- DOM refs ----
    const boardEl = document.getElementById('board');
    const numberBar = document.getElementById('number-bar');
    const infoDiff = document.getElementById('info-diff');
    const infoScore = document.getElementById('info-score');
    const infoErrors = document.getElementById('info-errors');
    const infoTime = document.getElementById('info-time');
    const notesLabel = document.getElementById('notes-label');
    const hintCount = document.getElementById('hint-count');
    const diffModal = document.getElementById('difficulty-modal');
    const gameoverModal = document.getElementById('gameover-modal');
    const gameoverTitle = document.getElementById('gameover-title');
    const gameoverMsg = document.getElementById('gameover-msg');
    const pauseModal = document.getElementById('pause-modal');

    // ---- Sudoku Generator (Backtracking) ----

    function shuffleArray(arr) {
        for (let i = arr.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [arr[i], arr[j]] = [arr[j], arr[i]];
        }
        return arr;
    }

    function isValid(board, row, col, num) {
        for (let i = 0; i < 9; i++) {
            if (board[row][i] === num) return false;
            if (board[i][col] === num) return false;
        }
        const br = Math.floor(row / 3) * 3;
        const bc = Math.floor(col / 3) * 3;
        for (let r = br; r < br + 3; r++)
            for (let c = bc; c < bc + 3; c++)
                if (board[r][c] === num) return false;
        return true;
    }

    function solveSudoku(board) {
        for (let r = 0; r < 9; r++) {
            for (let c = 0; c < 9; c++) {
                if (board[r][c] === 0) {
                    const nums = shuffleArray([1,2,3,4,5,6,7,8,9]);
                    for (const n of nums) {
                        if (isValid(board, r, c, n)) {
                            board[r][c] = n;
                            if (solveSudoku(board)) return true;
                            board[r][c] = 0;
                        }
                    }
                    return false;
                }
            }
        }
        return true;
    }

    function generatePuzzle(diff) {
        // Generate full solution
        const board = Array.from({length: 9}, () => Array(9).fill(0));
        solveSudoku(board);
        const sol = board.map(r => [...r]);

        // Remove cells
        const clues = DIFFICULTY_MAP[diff].clues;
        const totalRemove = 81 - clues;
        const positions = shuffleArray(
            Array.from({length: 81}, (_, i) => [Math.floor(i/9), i%9])
        );

        let removed = 0;
        for (const [r, c] of positions) {
            if (removed >= totalRemove) break;
            board[r][c] = 0;
            removed++;
        }

        return { solution: sol, puzzle: board.map(r => [...r]) };
    }

    // ---- Game Init ----

    function startGame(diff) {
        difficulty = diff;
        const gen = generatePuzzle(diff);
        solution = gen.solution;
        puzzle = gen.puzzle;
        given = puzzle.map(r => r.map(v => v !== 0));
        notes = Array.from({length: 9}, () => Array.from({length: 9}, () => new Set()));
        history = [];
        selectedRow = -1;
        selectedCol = -1;
        errors = 0;
        score = 0;
        hints = 1;
        notesMode = false;
        timerSeconds = 0;
        paused = false;
        gameActive = true;
        puzzleId = Math.floor(Math.random() * 9000) + 1000;

        diffModal.style.display = 'none';
        gameoverModal.style.display = 'none';
        pauseModal.style.display = 'none';

        updateNotesLabel();
        hintCount.textContent = hints;
        updateInfo();
        buildBoard();
        buildNumbers();
        startTimer();
    }

    // ---- Timer ----

    function startTimer() {
        clearInterval(timerInterval);
        timerInterval = setInterval(() => {
            if (!paused && gameActive) {
                timerSeconds++;
                updateTimeDisplay();
            }
        }, 1000);
    }

    function updateTimeDisplay() {
        const m = String(Math.floor(timerSeconds / 60)).padStart(2, '0');
        const s = String(timerSeconds % 60).padStart(2, '0');
        infoTime.textContent = `${m}:${s}`;
    }

    // ---- Info Updates ----

    function updateInfo() {
        infoDiff.textContent = `${DIFFICULTY_MAP[difficulty].label}-${puzzleId}`;
        infoScore.textContent = score;
        infoErrors.textContent = `${errors}/${MAX_ERRORS}`;
        updateTimeDisplay();
    }

    function updateNotesLabel() {
        notesLabel.textContent = `备注 ${notesMode ? 'on' : 'off'}`;
        document.getElementById('btn-notes').classList.toggle('active', notesMode);
    }

    // ---- Board Rendering ----

    function buildBoard() {
        boardEl.innerHTML = '';
        for (let r = 0; r < 9; r++) {
            for (let c = 0; c < 9; c++) {
                const cell = document.createElement('div');
                cell.className = 'cell';
                cell.dataset.row = r;
                cell.dataset.col = c;
                cell.addEventListener('click', () => selectCell(r, c));
                boardEl.appendChild(cell);
            }
        }
        renderBoard();
    }

    function renderBoard() {
        const cells = boardEl.querySelectorAll('.cell');
        cells.forEach(cell => {
            const r = +cell.dataset.row;
            const c = +cell.dataset.col;
            const val = puzzle[r][c];

            // Reset classes
            cell.className = 'cell';
            cell.dataset.row = r;
            cell.dataset.col = c;

            // Highlights
            if (selectedRow >= 0 && selectedCol >= 0) {
                if (r === selectedRow || c === selectedCol) cell.classList.add('highlight-rc');
                const sameBox = Math.floor(r/3) === Math.floor(selectedRow/3) &&
                                Math.floor(c/3) === Math.floor(selectedCol/3);
                if (sameBox) cell.classList.add('highlight-box');
                if (r === selectedRow && c === selectedCol) cell.classList.add('selected');
                // Highlight same number
                if (val !== 0 && puzzle[selectedRow][selectedCol] === val) {
                    cell.classList.add('same-number');
                }
            }

            if (given[r][c]) cell.classList.add('given');
            else if (val !== 0) cell.classList.add('user-input');

            // Error highlight
            if (!given[r][c] && val !== 0 && val !== solution[r][c]) {
                cell.classList.add('error-cell');
            }

            // Content
            cell.innerHTML = '';
            if (val !== 0) {
                cell.textContent = val;
            } else if (notes[r][c].size > 0) {
                const grid = document.createElement('div');
                grid.className = 'notes-grid';
                for (let n = 1; n <= 9; n++) {
                    const sp = document.createElement('span');
                    sp.textContent = notes[r][c].has(n) ? n : '';
                    grid.appendChild(sp);
                }
                cell.appendChild(grid);
            }
        });
        updateNumbers();
    }

    // ---- Cell Selection ----

    function selectCell(r, c) {
        if (!gameActive) return;
        selectedRow = r;
        selectedCol = c;
        renderBoard();
    }

    // ---- Number Input ----

    function buildNumbers() {
        numberBar.innerHTML = '';
        for (let n = 1; n <= 9; n++) {
            const btn = document.createElement('button');
            btn.className = 'num-btn';
            btn.innerHTML = `${n}<span class="remain"></span>`;
            btn.addEventListener('click', () => inputNumber(n));
            numberBar.appendChild(btn);
        }
        updateNumbers();
    }

    function updateNumbers() {
        const counts = Array(10).fill(0);
        for (let r = 0; r < 9; r++)
            for (let c = 0; c < 9; c++)
                if (puzzle[r][c] !== 0) counts[puzzle[r][c]]++;

        const btns = numberBar.querySelectorAll('.num-btn');
        btns.forEach((btn, i) => {
            const n = i + 1;
            const remain = 9 - counts[n];
            btn.querySelector('.remain').textContent = remain;
            btn.classList.toggle('completed', remain <= 0);
        });
    }

    function inputNumber(n) {
        if (!gameActive || selectedRow < 0 || selectedCol < 0) return;
        const r = selectedRow, c = selectedCol;
        if (given[r][c]) return;

        if (notesMode) {
            // Toggle note
            history.push({ type: 'note', r, c, notes: new Set(notes[r][c]), prevVal: puzzle[r][c] });
            if (notes[r][c].has(n)) notes[r][c].delete(n);
            else notes[r][c].add(n);
            if (puzzle[r][c] !== 0) puzzle[r][c] = 0; // Clear value when adding notes
            renderBoard();
            return;
        }

        // Normal input
        const prevVal = puzzle[r][c];
        const prevNotes = new Set(notes[r][c]);
        history.push({ type: 'input', r, c, prevVal, prevNotes });

        puzzle[r][c] = n;
        notes[r][c] = new Set(); // Clear notes

        if (n !== solution[r][c]) {
            errors++;
            updateInfo();
            if (errors >= MAX_ERRORS) {
                gameActive = false;
                clearInterval(timerInterval);
                renderBoard();
                setTimeout(() => showGameOver(false), 500);
                return;
            }
        } else {
            score += SCORE_CORRECT;
            // Remove this number from notes in same row/col/box
            removeNoteFromPeers(r, c, n);
            updateInfo();
            if (checkWin()) {
                gameActive = false;
                clearInterval(timerInterval);
                renderBoard();
                setTimeout(() => showGameOver(true), 500);
                return;
            }
        }
        renderBoard();
    }

    function removeNoteFromPeers(row, col, num) {
        for (let i = 0; i < 9; i++) {
            notes[row][i].delete(num);
            notes[i][col].delete(num);
        }
        const br = Math.floor(row / 3) * 3;
        const bc = Math.floor(col / 3) * 3;
        for (let r = br; r < br + 3; r++)
            for (let c = bc; c < bc + 3; c++)
                notes[r][c].delete(num);
    }

    function checkWin() {
        for (let r = 0; r < 9; r++)
            for (let c = 0; c < 9; c++)
                if (puzzle[r][c] !== solution[r][c]) return false;
        return true;
    }

    // ---- Actions ----

    function undo() {
        if (!gameActive || history.length === 0) return;
        const action = history.pop();
        if (action.type === 'input') {
            // If the current value is wrong, revert error count
            if (puzzle[action.r][action.c] !== solution[action.r][action.c] && puzzle[action.r][action.c] !== 0) {
                errors = Math.max(0, errors - 1);
            }
            // If the previous value was correct and we scored, revert score
            if (puzzle[action.r][action.c] === solution[action.r][action.c] && action.prevVal !== solution[action.r][action.c]) {
                score = Math.max(0, score - SCORE_CORRECT);
            }
            puzzle[action.r][action.c] = action.prevVal;
            notes[action.r][action.c] = action.prevNotes;
        } else if (action.type === 'note') {
            notes[action.r][action.c] = action.notes;
            puzzle[action.r][action.c] = action.prevVal;
        } else if (action.type === 'hint') {
            // Cannot undo hints
            return;
        }
        updateInfo();
        renderBoard();
    }

    function erase() {
        if (!gameActive || selectedRow < 0 || selectedCol < 0) return;
        const r = selectedRow, c = selectedCol;
        if (given[r][c]) return;
        if (puzzle[r][c] === 0 && notes[r][c].size === 0) return;

        const prevVal = puzzle[r][c];
        const prevNotes = new Set(notes[r][c]);
        history.push({ type: 'input', r, c, prevVal, prevNotes });

        // If erasing a wrong answer, revert error
        if (prevVal !== 0 && prevVal !== solution[r][c]) {
            errors = Math.max(0, errors - 1);
            updateInfo();
        }

        puzzle[r][c] = 0;
        notes[r][c] = new Set();
        renderBoard();
    }

    function toggleNotes() {
        notesMode = !notesMode;
        updateNotesLabel();
    }

    function useHint() {
        if (!gameActive || hints <= 0) return;
        // Find an empty cell to hint; prefer selected cell
        let r = selectedRow, c = selectedCol;
        if (r < 0 || c < 0 || given[r][c] || puzzle[r][c] === solution[r][c]) {
            // Find first empty cell
            let found = false;
            for (let i = 0; i < 9 && !found; i++)
                for (let j = 0; j < 9 && !found; j++)
                    if (puzzle[i][j] !== solution[i][j]) { r = i; c = j; found = true; }
            if (!found) return;
        }

        hints--;
        hintCount.textContent = hints;
        history.push({ type: 'hint', r, c, prevVal: puzzle[r][c], prevNotes: new Set(notes[r][c]) });

        puzzle[r][c] = solution[r][c];
        notes[r][c] = new Set();
        score += SCORE_HINT;
        if (score < 0) score = 0;
        removeNoteFromPeers(r, c, solution[r][c]);
        selectedRow = r;
        selectedCol = c;
        updateInfo();
        renderBoard();

        if (checkWin()) {
            gameActive = false;
            clearInterval(timerInterval);
            setTimeout(() => showGameOver(true), 500);
        }
    }

    // ---- Game Over ----

    function showGameOver(won) {
        gameoverModal.style.display = 'flex';
        if (won) {
            gameoverTitle.textContent = '🎉 恭喜通关！';
            gameoverMsg.textContent = `用时 ${infoTime.textContent}，得分 ${score}，错误 ${errors} 次`;
        } else {
            gameoverTitle.textContent = '😢 游戏结束';
            gameoverMsg.textContent = `错误次数已达上限（${MAX_ERRORS}次）`;
        }
    }

    // ---- Pause ----

    function togglePause() {
        if (!gameActive) return;
        paused = !paused;
        if (paused) {
            pauseModal.style.display = 'flex';
        } else {
            pauseModal.style.display = 'none';
        }
    }

    // ---- Event Bindings ----

    // Difficulty buttons
    document.querySelectorAll('.diff-btn[data-diff]').forEach(btn => {
        btn.addEventListener('click', () => startGame(btn.dataset.diff));
    });

    // Game over restart
    document.getElementById('gameover-btn').addEventListener('click', () => {
        gameoverModal.style.display = 'none';
        diffModal.style.display = 'flex';
    });

    // Back button
    document.getElementById('back-btn').addEventListener('click', () => {
        gameActive = false;
        clearInterval(timerInterval);
        diffModal.style.display = 'flex';
    });

    // Pause
    document.getElementById('pause-btn').addEventListener('click', togglePause);
    document.getElementById('resume-btn').addEventListener('click', togglePause);

    // Action buttons
    document.getElementById('btn-undo').addEventListener('click', undo);
    document.getElementById('btn-erase').addEventListener('click', erase);
    document.getElementById('btn-notes').addEventListener('click', toggleNotes);
    document.getElementById('btn-hint').addEventListener('click', useHint);
    document.getElementById('btn-ad').addEventListener('click', () => {
        // AD feature placeholder - could be used for rewarding extra hints
        alert('观看广告可获得额外提示机会（功能开发中）');
    });

    // Keyboard support
    document.addEventListener('keydown', (e) => {
        if (!gameActive) return;
        const n = parseInt(e.key);
        if (n >= 1 && n <= 9) {
            inputNumber(n);
            return;
        }
        if (e.key === 'Backspace' || e.key === 'Delete') {
            erase();
            return;
        }
        if (e.key === 'z' && (e.ctrlKey || e.metaKey)) {
            e.preventDefault();
            undo();
            return;
        }
        // Arrow keys
        if (e.key.startsWith('Arrow') && selectedRow >= 0) {
            e.preventDefault();
            let nr = selectedRow, nc = selectedCol;
            if (e.key === 'ArrowUp') nr = Math.max(0, nr - 1);
            if (e.key === 'ArrowDown') nr = Math.min(8, nr + 1);
            if (e.key === 'ArrowLeft') nc = Math.max(0, nc - 1);
            if (e.key === 'ArrowRight') nc = Math.min(8, nc + 1);
            selectCell(nr, nc);
        }
    });

    // ---- Show difficulty modal on load ----
    diffModal.style.display = 'flex';

})();
