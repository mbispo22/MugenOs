import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
import { codeFolding, foldGutter, foldKeymap, HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import { Compartment, EditorState } from '@codemirror/state';
import { drawSelection, EditorView, highlightActiveLine, highlightActiveLineGutter, keymap, lineNumbers } from '@codemirror/view';
import { tags } from '@lezer/highlight';

const theme = EditorView.theme({
  '&': { height: '100%', color: 'var(--fg-default)', fontSize: '14px' },
  '&.cm-focused': { outline: 'none' },
  '.cm-scroller': { fontFamily: 'var(--font-mono)', lineHeight: '1.6' },
  '.cm-content': { padding: '16px 0', caretColor: 'var(--accent)' },
  '.cm-line': { padding: '0 16px 0 8px' },
  '.cm-cursor': { borderLeftColor: 'var(--accent)' },
  '.cm-gutters': { border: '0', backgroundColor: 'var(--bg-canvas)', color: 'var(--fg-subtle)' },
  '.cm-lineNumbers .cm-gutterElement': { minWidth: '44px', padding: '0 4px 0 8px' },
  '.cm-foldGutter .cm-gutterElement': { width: '16px', cursor: 'pointer' },
  '.cm-activeLine, .cm-activeLineGutter': { backgroundColor: 'transparent' },
  '&.cm-focused .cm-activeLine': { backgroundColor: 'var(--bg-hover)' },
  '&.cm-focused .cm-activeLineGutter': { color: 'var(--fg-default)' },
  '&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground': { backgroundColor: 'var(--accent-subtle)' },
  '.cm-foldPlaceholder': { border: '0', backgroundColor: 'var(--bg-muted)', color: 'var(--fg-muted)', padding: '0 6px' }
}, { dark: true });

const colors = HighlightStyle.define([
  { tag: tags.heading, color: '#fff', fontWeight: '700' },
  { tag: tags.strong, fontWeight: '700' },
  { tag: tags.emphasis, fontStyle: 'italic' },
  { tag: tags.strikethrough, textDecoration: 'line-through' },
  { tag: [tags.link, tags.url], color: 'var(--fg-soft)', textDecoration: 'underline' },
  { tag: tags.monospace, color: 'var(--fg-soft)' },
  { tag: tags.atom, color: 'var(--fg-default)' },
  { tag: tags.quote, color: 'var(--fg-muted)' },
  { tag: [tags.processingInstruction, tags.contentSeparator], color: 'var(--fg-subtle)' }
]);

/** Área de texto com números de linha, cores do Markdown e seções que recolhem. */
export class CodeEditor {
  private view: EditorView;
  private locked = new Compartment();
  private onInput: () => void;

  constructor(parent: HTMLElement, root: ShadowRoot, onInput: () => void) {
    this.onInput = onInput;
    this.view = new EditorView({ parent, root, state: this.createState('', true) });
  }

  get text(): string {
    return this.view.state.doc.toString();
  }

  get scroller(): HTMLElement {
    return this.view.scrollDOM;
  }

  /** Um estado novo por arquivo, para o Ctrl+Z não trazer o texto do arquivo anterior. */
  open(text: string, isLocked: boolean) {
    this.view.setState(this.createState(text, isLocked));
  }

  lock(isLocked: boolean) {
    this.view.dispatch({ effects: this.locked.reconfigure(this.lockExtension(isLocked)) });
  }

  focus() {
    this.view.focus();
  }

  /** Para continuar um texto de onde ele parou. */
  focusEnd() {
    this.view.dispatch({ selection: { anchor: this.view.state.doc.length }, scrollIntoView: true });
    this.view.focus();
  }

  private createState(doc: string, isLocked: boolean): EditorState {
    return EditorState.create({
      doc,
      extensions: [
        lineNumbers(), highlightActiveLineGutter(), foldGutter(), codeFolding(), history(), drawSelection(),
        highlightActiveLine(), EditorView.lineWrapping, theme, syntaxHighlighting(colors),
        markdown({ base: markdownLanguage }),
        keymap.of([...defaultKeymap, ...historyKeymap, ...foldKeymap, indentWithTab]),
        EditorView.contentAttributes.of({ 'aria-label': 'Conteúdo do arquivo' }),
        EditorState.phrases.of({
          'Fold line': 'Recolher seção', 'Unfold line': 'Abrir seção',
          'folded code': 'seção recolhida', 'unfold': 'abrir'
        }),
        this.locked.of(this.lockExtension(isLocked)),
        EditorView.updateListener.of(update => { if (update.docChanged) this.onInput(); })
      ]
    });
  }

  private lockExtension(isLocked: boolean) {
    return [EditorState.readOnly.of(isLocked), EditorView.editable.of(!isLocked)];
  }
}
