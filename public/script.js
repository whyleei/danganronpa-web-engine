import { decodeLin, decodeLinInstructionAt } from './formats/lin.js';
import { LinMachine } from './runtime/lin-machine.js';

export function showScript(container, bytes, onUpdate = () => {}) {
  const file = decodeLin(bytes), instructions = []; let pc = file.bytecodeOffset, stop;
  while (pc < file.bytecodeEnd && instructions.length < 24) {
    try { const ins = decodeLinInstructionAt(file, pc); instructions.push({ offset: `0x${pc.toString(16)}`, opcode: `0x${ins.opcode.toString(16)}`, operandBytes: ins.operands.length }); pc = ins.nextOffset; }
    catch (error) { stop = error.message; break; }
  }
  const title = document.createElement('p'); title.textContent = `LIN · 명령 ${file.bytecode.length} bytes / 텍스트 항목 ${file.texts.length}개`;
  const hint = document.createElement('p'); hint.className = 'hint'; hint.textContent = '원작의 명령 구조와 부분 실행부 확인입니다. 아래 실행은 모든 work/flag를 0으로 둔 진단 상태이며 원작 새 게임 상태나 실제 대사 재생을 뜻하지 않습니다.';
  const result = document.createElement('pre'); result.className = 'result';
  const vm = new LinMachine(file, { work: new Int32Array(48), flags: new Uint32Array(64), chaserSlots: new Uint16Array(2), nativeBoot: { mainFlags: 0, playerModelId: 0, sentinelByte: 0, modeByte: 0, auxiliaryByte: 0, counter0: 0, counter1: 0 } });
  const report = { textCount: file.texts.length, bytecodeBytes: file.bytecode.length, structuralPrefixCount: instructions.length, execution: vm.run(2048) };
  const nextUpdate = document.createElement('button'); nextUpdate.type = 'button'; nextUpdate.textContent = '다음 단계 확인';
  function update() {
    result.textContent = JSON.stringify({ structuralPrefix: instructions, structuralStop: stop ?? (pc === file.bytecodeEnd ? 'bytecode end' : '24 instruction display limit'), diagnosticExecution: report.execution, pc: vm.pc, nativeBoot: vm.nativeBoot }, null, 2);
    nextUpdate.hidden = report.execution.event.kind !== 'yield';
    onUpdate(report);
  }
  nextUpdate.addEventListener('click', () => { report.execution = vm.run(2048); update(); }); update();
  const section = document.createElement('div'); section.className = 'script-preview'; section.append(title, hint, nextUpdate, result); container.replaceChildren(section);
  return report;
}
