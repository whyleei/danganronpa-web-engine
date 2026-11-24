import type {DialogueHost, DialogueInput} from './dialogue-host.ts';

export type DialoguePanelOptions = {
  label?: string;
  revealLabel?: string;
  advanceLabel?: string;
  speakerLabel?(id: number): string;
};

/** Renders the shared dialogue state. UI events supply one edge to the next
 * simulation step. The panel owns neither a script context nor a clock. */
export class DialoguePanel {
  readonly element: HTMLElement;
  private readonly host: DialogueHost;
  private readonly speaker: HTMLElement;
  private readonly line: HTMLParagraphElement;
  private readonly announcement: HTMLParagraphElement;
  private readonly action: HTMLButtonElement;
  private readonly options: DialoguePanelOptions;
  private revision = -1;
  private input: {revision: number; edge: DialogueInput} | undefined;

  constructor(container: HTMLElement, host: DialogueHost, options: DialoguePanelOptions = {}) {
    const document = container.ownerDocument;
    this.host = host;
    this.options = options;
    this.element = document.createElement('section');
    this.element.className = 'lin-dialogue-panel';
    this.element.setAttribute('aria-label', options.label ?? '대화');

    this.speaker = document.createElement('strong');
    this.speaker.className = 'lin-dialogue-speaker';
    this.line = document.createElement('p');
    this.line.className = 'lin-dialogue-line';
    this.announcement = document.createElement('p');
    this.announcement.className = 'lin-dialogue-announcement';
    this.announcement.setAttribute('role', 'status');
    this.announcement.setAttribute('aria-atomic', 'true');
    this.action = document.createElement('button');
    this.action.type = 'button';
    this.action.addEventListener('click', this.acceptInput);
    this.element.append(this.speaker, this.line, this.announcement, this.action);
    container.append(this.element);
    this.render();
  }

  private acceptInput = () => {
    if (!this.host.visible || this.revision !== this.host.revision) return;
    if (this.host.revealing) this.input = {revision: this.revision, edge: {forceReveal: true}};
    else if (this.host.canAdvance) this.input = {revision: this.revision, edge: {advance: true}};
  };

  takeInput(): DialogueInput {
    const input = this.input;
    this.input = undefined;
    return input?.revision === this.host.revision ? input.edge : {};
  }

  render() {
    const host = this.host;
    if (this.revision === host.revision) return;
    this.revision = host.revision;
    this.element.hidden = !host.visible;
    const speakerId = host.visibleSpeakerId;
    const speaker = speakerId >= 0 ? this.options.speakerLabel?.(speakerId) ?? String(speakerId) : '';
    this.speaker.textContent = speaker;
    this.speaker.hidden = !speaker;
    const document = this.element.ownerDocument;
    const runs = host.visible ? host.runs.map(run => {
      const span = document.createElement('span');
      span.dataset.color = run.color;
      span.textContent = run.text;
      return span;
    }) : [];
    this.line.replaceChildren(...runs);
    const announcement = host.visible && !host.revealing ? host.text : '';
    if (this.announcement.textContent !== announcement) this.announcement.textContent = announcement;
    this.action.disabled = !host.visible || (!host.revealing && !host.canAdvance);
    this.action.textContent = host.revealing
      ? this.options.revealLabel ?? '문장 전체 보기'
      : this.options.advanceLabel ?? '계속';
  }

  dispose() {
    this.action.removeEventListener('click', this.acceptInput);
    this.input = undefined;
    this.element.remove();
  }
}
