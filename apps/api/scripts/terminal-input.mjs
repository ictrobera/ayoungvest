// Keyboard input for the database helpers (D-389). One reader owns the terminal for the whole run,
// in raw mode, so nothing typed or pasted is ever echoed by the terminal or reaches the shell
// while the helper runs. Windows Terminal pastes often carry extra line breaks; they are handled:
//
// - empty lines (a bare Enter, or the line break at the end of a paste) are ignored;
// - after an answer, the rest of that paste (further lines) is dropped, and the caller is told;
// - input arriving while no question is open is dropped, never kept for the next question;
// - arrow keys and other escape sequences are ignored; Backspace and Ctrl+U edit; Ctrl+C cancels.

const SETTLE_MS = 250; // the tail of a paste that arrives just after its Enter is dropped too

export function createLineReader({ input, output, onCancel, now = () => Date.now() }) {
  let current = null; // { chars, echo, resolve }
  let quietUntil = 0;
  let droppedAfterEnter = false;
  let closed = false;

  function finish() {
    const { chars, resolve } = current;
    current = null;
    output.write('\n');
    quietUntil = now() + SETTLE_MS;
    resolve(chars.join(''));
  }

  function onData(chunk) {
    const chars = Array.from(String(chunk));
    for (let i = 0; i < chars.length; i += 1) {
      const c = chars[i];
      if (c === '\x03') {
        output.write('\n');
        close();
        onCancel?.();
        return;
      }
      if (!current || now() < quietUntil) continue; // no question open, or a paste's tail
      if (c === '\x1b') {
        // ESC [ ... final  or  ESC O x: skip the whole sequence (arrow keys and the like).
        if (chars[i + 1] === '[' || chars[i + 1] === 'O') {
          i += 2;
          while (i < chars.length && !/[A-Za-z~]/.test(chars[i])) i += 1;
        }
        continue;
      }
      if (c === '\r' || c === '\n') {
        if (current.chars.length === 0) continue; // extra line breaks
        const restHasText = chars.slice(i + 1).some((x) => x.trim() && x !== '\x1b');
        finish();
        if (restHasText) droppedAfterEnter = true;
        return; // the rest of this chunk belongs to no question
      }
      if (c === '\x7f' || c === '\b') {
        if (current.chars.length > 0) {
          current.chars.pop();
          if (current.echo) output.write('\b \b');
        }
        continue;
      }
      if (c === '\x15') {
        // Ctrl+U: start the answer again.
        if (current.echo) output.write('\b \b'.repeat(current.chars.length));
        current.chars = [];
        continue;
      }
      if (c < ' ') continue; // other control characters (Tab included)
      current.chars.push(c);
      if (current.echo) output.write(c);
    }
  }

  function close() {
    if (closed) return;
    closed = true;
    input.off('data', onData);
    input.setRawMode?.(false);
    input.pause();
  }

  input.setRawMode?.(true);
  input.setEncoding?.('utf8');
  input.on('data', onData);
  input.resume();

  return {
    /** Asks one question; resolves with the answer (never empty). echo: show what is typed. */
    read(question, { echo = false } = {}) {
      if (closed) return Promise.reject(new Error('the reader is closed'));
      droppedAfterEnter = false;
      output.write(question);
      return new Promise((resolve) => {
        current = { chars: [], echo, resolve };
      });
    },
    /** True when the last answer's paste had more lines after it (they were ignored). */
    droppedExtraLines: () => droppedAfterEnter,
    isClosed: () => closed,
    close,
  };
}
