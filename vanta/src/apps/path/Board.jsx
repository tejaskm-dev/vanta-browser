// Shared interactive keypad board used by both Player and Creator modes.
// Applies Echo Weaver's column-aware plate silhouettes: TL chamfer | rounded | BR chamfer.
import { cellKey } from './model.js';
import { TileGlyph, BoardOverlay, BOARD_CELL, BOARD_GAP, BOARD_PAD } from './TileGlyph.jsx';
import { buttonSrc } from './assets.js';

export function computeTilePx(puzzle) {
  const maxDim = Math.max(puzzle.cols, puzzle.rows + (puzzle.footerCols?.length ? 1 : 0));
  if (maxDim <= 3) return 88;
  if (maxDim === 4) return 76;
  if (maxDim === 5) return 66;
  if (maxDim === 6) return 56;
  return 48;
}

export function columnVariant(cols, c, isFooter = false) {
  if (isFooter) return 'full';
  if (c === 0) return 'tl';
  if (c === cols - 1) return 'br';
  return 'full';
}

export function Board({
  puzzle,
  mode = 'play',
  skin = 'vanta',
  seqIds = [],
  brokenAt = -1,
  selectedId = null,
  showNumbers = false,
  showTracks = false,
  showExits = false,
  pulseStart = false,
  trace = null,
  highlightPath = null,
  disabled = false,
  onTileClick,
  onBack,
  onSubmit,
  onClear,
  onToggleExit = null,
}) {
  const tilePx = computeTilePx(puzzle);
  const scale = tilePx / BOARD_CELL;
  const gapPx = BOARD_GAP * scale;
  const padPx = BOARD_PAD * scale;
  const footer = puzzle.footerCols || [];
  const hasFooter = footer.length > 0;
  const totalRows = puzzle.rows + (hasFooter ? 1 : 0);

  const inlineActionsInFooter = hasFooter
    && mode === 'play'
    && !footer.includes(0)
    && !footer.includes(puzzle.cols - 1)
    && puzzle.cols >= 3;

  const seqSet = new Map();
  seqIds.forEach((id, i) => {
    if (!seqSet.has(id)) seqSet.set(id, i);
  });

  const gridStyle = {
    gridTemplateColumns: `repeat(${puzzle.cols}, ${tilePx}px)`,
    gridTemplateRows: `repeat(${totalRows}, ${tilePx}px)`,
    '--kp-tile': `${tilePx}px`,
    '--kp-gap': `${gapPx}px`,
    '--kp-pad': `${padPx}px`,
  };

  const items = [];
  for (let r = 0; r < puzzle.rows; r++) {
    for (let c = 0; c < puzzle.cols; c++) {
      const id = cellKey(r, c);
      const cell = puzzle.cells[id];
      const idx = seqSet.has(id) ? seqSet.get(id) : -1;
      const isBad = brokenAt >= 0 && seqIds[brokenAt] === id;
      items.push(
        <button
          key={id}
          type="button"
          className={`mz-key ${mode === 'create' ? 'is-creator' : ''}`}
          style={{ gridColumn: c + 1, gridRow: r + 1 }}
          disabled={mode === 'play' && disabled}
          aria-label={`Key ${cell.code}${cell.kind === 'start' ? ' (Start)' : cell.kind === 'blank' ? ' (Blank)' : cell.kind === 'broken' ? ' (Broken)' : ''}`}
          onClick={e => onTileClick?.(id, e)}
        >
          <TileGlyph
            cell={cell}
            size={tilePx}
            skin={skin}
            variant={columnVariant(puzzle.cols, c, false)}
            showNumber={showNumbers}
            selected={selectedId === id}
            pulseStart={pulseStart && cell.kind === 'start'}
            inSeq={idx >= 0}
            seqIndex={idx}
            badStep={isBad}
          />
        </button>,
      );
    }
  }

  const backBtn = (key, style) => (
    <button
      key={key}
      type="button"
      className="mz-act is-art"
      style={style}
      disabled={disabled || !seqIds.length}
      aria-label="Backspace"
      title="Backspace"
      onClick={onBack}
    >
      <img src={buttonSrc(skin, 'back')} alt="" className="mz-act-img base" draggable={false} />
      <img src={buttonSrc(skin, 'back-hover')} alt="" className="mz-act-img hov" draggable={false} />
    </button>
  );

  const submitBtn = (key, style) => (
    <button
      key={key}
      type="button"
      className="mz-act submit is-art"
      style={style}
      disabled={disabled || !seqIds.length}
      aria-label="Submit passkey"
      title="Submit (Enter)"
      onClick={onSubmit}
    >
      <img src={buttonSrc(skin, 'submit')} alt="" className="mz-act-img base" draggable={false} />
      <img src={buttonSrc(skin, 'submit-hover')} alt="" className="mz-act-img hov" draggable={false} />
    </button>
  );

  if (hasFooter) {
    if (inlineActionsInFooter) items.push(backBtn('act-back', { gridColumn: 1, gridRow: puzzle.rows + 1 }));
    for (const c of footer) {
      const id = cellKey(puzzle.rows, c);
      const cell = puzzle.cells[id];
      const idx = seqSet.has(id) ? seqSet.get(id) : -1;
      const isBad = brokenAt >= 0 && seqIds[brokenAt] === id;
      items.push(
        <button
          key={id}
          type="button"
          className={`mz-key ${mode === 'create' ? 'is-creator' : ''}`}
          style={{ gridColumn: c + 1, gridRow: puzzle.rows + 1 }}
          disabled={mode === 'play' && disabled}
          aria-label={`Key ${cell.code}${cell.kind === 'start' ? ' (Start)' : cell.kind === 'blank' ? ' (Blank)' : cell.kind === 'broken' ? ' (Broken)' : ''}`}
          onClick={e => onTileClick?.(id, e)}
        >
          <TileGlyph
            cell={cell}
            size={tilePx}
            skin={skin}
            variant={columnVariant(puzzle.cols, c, true)}
            showNumber={showNumbers}
            selected={selectedId === id}
            pulseStart={pulseStart && cell.kind === 'start'}
            inSeq={idx >= 0}
            seqIndex={idx}
            badStep={isBad}
          />
        </button>,
      );
    }
    if (inlineActionsInFooter) items.push(submitBtn('act-sub', { gridColumn: puzzle.cols, gridRow: puzzle.rows + 1 }));
  }

  return (
    <>
      <div className="mz-board-wrap">
        <div className="mz-board-grid" style={gridStyle}>{items}</div>
        <BoardOverlay
          puzzle={puzzle}
          skin={skin}
          showTracks={showTracks}
          showExits={showExits}
          trace={trace}
          highlightPath={highlightPath}
          onToggleExit={onToggleExit}
        />
      </div>

      {mode === 'play' && !inlineActionsInFooter && (
        <div className="mz-action-row-inline">
          {backBtn('act-back-inline')}
          <button type="button" className="mz-btn" disabled={disabled || !seqIds.length} onClick={onClear}>Clear</button>
          {submitBtn('act-sub-inline')}
        </div>
      )}
    </>
  );
}
