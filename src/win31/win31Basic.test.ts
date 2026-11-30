import { describe, expect, test } from 'vitest';
import { BasError, Basic, fmtNumber } from './win31Basic';
import { TextScreen } from './win31Screen';

function run(src: string, input: string[] = [], keys: string[] = []): { out: string; screen: TextScreen; sounds: number[]; slept: number } {
  const screen = new TextScreen();
  const sounds: number[] = [];
  let slept = 0;
  const b = new Basic(src, { screen, rnd: () => 0.25, now: () => new Date(1994, 5, 14, 10, 2, 3), sound: (f) => sounds.push(Math.round(f)) });
  b.keys.push(...keys);
  let steps = 0;
  for (const w of b.run()) {
    if (++steps > 200000) throw new Error('runaway');
    if (w.kind === 'line') {
      const line = input.shift();
      if (line === undefined) throw new Error('no more input');
      b.inputLine = line;
      screen.write(line + '\n');
    } else if (w.kind === 'sleep') slept += w.sec;
  }
  return { out: screen.getText().replace(/\n+$/, ''), screen, sounds, slept };
}
const out = (src: string, input: string[] = []) => run(src, input).out;
const error = (src: string): BasError => {
  try {
    run(src);
  } catch (e) {
    if (e instanceof BasError) return e;
    throw e;
  }
  throw new Error('no error');
};

describe('QBasic interpreter', () => {
  test('PRINT shows numbers with a leading and a trailing space', () => {
    expect(fmtNumber(5)).toBe(' 5');
    expect(fmtNumber(-5)).toBe('-5');
    expect(fmtNumber(0.5)).toBe(' .5');
    expect(fmtNumber(1 / 3)).toBe(' .3333333');
    expect(out('PRINT 1; 2; -3\nPRINT "A"; "B"\n? 2 + 3 * 4')).toBe(' 1  2 -3\nAB\n 14');
  });

  test('commas move to the next 14-column zone and a trailing semicolon stays on the line', () => {
    expect(out('PRINT "A", "B"\nPRINT "X";\nPRINT "Y"')).toBe('A             B\nXY');
  });

  test('arithmetic follows QBasic precedence', () => {
    expect(out('PRINT 2 ^ 3 ^ 2; 7 \\ 2; 7 MOD 3; -2 ^ 2; 10 / 4')).toBe(' 64  3  1 -4  2.5');
    expect(out('PRINT 1 = 1; 1 > 2; NOT 0; 5 AND 3; 5 OR 3')).toBe('-1  0 -1  1  7');
  });

  test('FOR, STEP and nested loops', () => {
    expect(out('FOR I = 1 TO 3\nPRINT I;\nNEXT I')).toBe(' 1  2  3');
    expect(out('FOR I = 10 TO 1 STEP -4: PRINT I;: NEXT')).toBe(' 10  6  2');
    expect(out('FOR I = 5 TO 1: PRINT "never": NEXT\nPRINT "done"')).toBe('done');
    expect(out('FOR A = 1 TO 2\nFOR B = 1 TO 2\nPRINT A * 10 + B;\nNEXT B, A')).toBe(' 11  12  21  22');
  });

  test('IF on one line and as a block, with ELSEIF and ELSE', () => {
    expect(out('X = 5\nIF X > 3 THEN PRINT "big" ELSE PRINT "small"\nIF X < 3 THEN PRINT "no": PRINT "no"\nPRINT "end"')).toBe('big\nend');
    const src = 'IF X = 1 THEN\nPRINT "one"\nELSEIF X = 2 THEN\nPRINT "two"\nIF 1 THEN\nPRINT "nested"\nEND IF\nELSE\nPRINT "many"\nEND IF\nPRINT "."';
    expect(out('X = 1\n' + src)).toBe('one\n.');
    expect(out('X = 2\n' + src)).toBe('two\nnested\n.');
    expect(out('X = 9\n' + src)).toBe('many\n.');
  });

  test('GOTO, GOSUB and line numbers', () => {
    expect(out('10 I = I + 1\n20 IF I < 3 THEN GOTO 10\n30 PRINT I\n40 GOSUB Show\n50 END\nShow:\nPRINT "sub"\nRETURN')).toBe(' 3\nsub');
    expect(out('IF 1 THEN 30\nPRINT "skipped"\n30 PRINT "here"')).toBe('here');
  });

  test('WHILE, DO loops and EXIT', () => {
    expect(out('WHILE N < 3\nN = N + 1\nWEND\nPRINT N')).toBe(' 3');
    expect(out('DO\nN = N + 1\nLOOP UNTIL N = 4\nPRINT N')).toBe(' 4');
    expect(out('DO WHILE N < 2\nN = N + 1\nLOOP\nPRINT N')).toBe(' 2');
    expect(out('DO\nN = N + 1\nIF N = 5 THEN EXIT DO\nLOOP\nFOR I = 1 TO 9\nIF I = 2 THEN EXIT FOR\nNEXT\nPRINT N; I')).toBe(' 5  2');
  });

  test('strings and their functions', () => {
    expect(out('A$ = "Frutiger"\nPRINT LEFT$(A$, 3); "|"; RIGHT$(A$, 2); "|"; MID$(A$, 2, 3); "|"; LEN(A$); UCASE$("x") + CHR$(66); ASC("A"); VAL("12.5abc"); INSTR(A$, "ti")')).toBe('Fru|er|rut| 8 XB 65  12.5  4');
    expect(out('PRINT STR$(7); STRING$(3, "*"); SPACE$(2); "|"')).toBe(' 7***  |');
  });

  test('INPUT reads numbers and strings and asks again for a bad number', () => {
    expect(out('INPUT "Name"; N$\nINPUT "Age: ", A\nPRINT N$; A + 1', ['Ada', 'x', '36'])).toBe('Name? Ada\nAge: x\nRedo from start\nAge: 36\nAda 37');
    expect(out('INPUT A, B\nPRINT A + B', ['2, 3'])).toBe('? 2, 3\n 5');
  });

  test('arrays, DATA and SWAP', () => {
    expect(out('DIM A(3)\nFOR I = 0 TO 3: READ A(I): NEXT\nSWAP A(0), A(3)\nPRINT A(0); A(3)\nDATA 4, 5, 6, -7')).toBe('-7  4');
    expect(out('DIM G(2, 2)\nG(1, 2) = 9\nPRINT G(1, 2); G(2, 1)')).toBe(' 9  0');
  });

  test('SELECT CASE', () => {
    const src = 'SELECT CASE X\nCASE 1\nPRINT "one"\nCASE 2, 3\nPRINT "few"\nCASE IS > 10\nPRINT "lots"\nCASE 4 TO 6\nPRINT "some"\nCASE ELSE\nPRINT "?"\nEND SELECT';
    expect(['1', '3', '50', '5', '8'].map((x) => out(`X = ${x}\n${src}`))).toEqual(['one', 'few', 'lots', 'some', '?']);
  });

  test('SUB and FUNCTION', () => {
    expect(out('DECLARE SUB Hi (n$)\nHi "Ada"\nCALL Hi("Bob")\nPRINT Twice(4)\nEND\nSUB Hi (n$)\nPRINT "Hi "; n$\nEND SUB\nFUNCTION Twice (x)\nTwice = x * 2\nEND FUNCTION')).toBe('Hi Ada\nHi Bob\n 8');
    expect(out('PRINT Fact(5)\nFUNCTION Fact (n)\nIF n <= 1 THEN\nFact = 1\nELSE\nFact = n * Fact(n - 1)\nEND IF\nEND FUNCTION')).toBe(' 120');
  });

  test('LOCATE, COLOR and CLS write to the text screen', () => {
    const r = run('CLS\nCOLOR 14, 1\nLOCATE 5, 10\nPRINT "Hi"');
    expect(r.screen.getLine(4)).toBe('         Hi');
    expect(r.screen.attrs[4 * 80 + 9]).toBe(0x1e);
  });

  test('graphics statements draw into the picture of the screen mode', () => {
    const r = run('SCREEN 12\nLINE (0, 0)-(10, 0), 4\nPSET (5, 5), 2\nLINE (20, 20)-(30, 30), 3, BF\nCIRCLE (100, 100), 10, 14\nPRINT POINT(5, 0); POINT(5, 5); POINT(25, 25); POINT(90, 100)');
    expect(r.screen.pic?.w).toBe(640);
    expect(r.out).toBe(' 4  2  3  14');
  });

  test('SOUND, BEEP, PLAY and SLEEP', () => {
    const r = run('SOUND 440, 18.2\nBEEP\nPLAY "O3 L4 C D"\nSLEEP 2');
    expect(r.sounds).toEqual([440, 800, 131, 147]);
    expect(r.slept).toBeCloseTo(1 + 1 + 2, 1);
  });

  test('INKEY$ takes waiting keys', () => {
    expect(run('A$ = INKEY$\nB$ = INKEY$\nPRINT A$; "|"; B$; "|"', [], ['x']).out).toBe('x||');
  });

  test('errors name the line they happened on', () => {
    expect(error('PRINT 1\nPRINT 1 / 0')).toMatchObject({ message: 'Division by zero', line: 1 });
    expect(error('A$ = 5').message).toBe('Type mismatch');
    expect(error('DIM A(2)\nA(3) = 1').message).toBe('Subscript out of range');
    expect(error('NEXT').message).toBe('NEXT without FOR');
    expect(error('GOTO Nowhere').message).toBe('Label not defined');
    expect(error('RETURN').message).toBe('RETURN without GOSUB');
    expect(error('READ A').message).toBe('Out of DATA');
    expect(error('PRINT SQR(-1)').message).toBe('Illegal function call');
    expect(error('PRINT 1 +').message).toBe('Syntax error');
  });
});
